package expo.modules.phoneagent

import android.content.Context
import android.media.*
import android.os.Build
import android.util.Base64
import org.json.JSONObject
import java.net.ServerSocket
import java.net.InetAddress
import java.net.Socket
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.atomic.AtomicBoolean

/** Experimental shell-UID audio route. Never falls back to speaker or microphone. */
object ShellAudio {
    private val busy = AtomicBoolean(false)
    @JvmStatic fun main(args: Array<String>) {
        check(android.os.Process.myUid() == 2000) { "Launch with ADB shell; root not required" }
        val token = System.`in`.bufferedReader().readLine()?.trim() ?: error("Token required on stdin")
        require(token.length >= 64)
        val context = ShellRuntime.install()
        val server = ServerSocket(18765, 4, InetAddress.getByName("127.0.0.1"))
        while (true) {
            val s = server.accept()
            Thread { s.use { serve(it, token, context) } }.start()
        }
    }
    private fun serve(s: Socket, token: String, context: Context) {
        s.soTimeout = 15000
        val reader = s.getInputStream().bufferedReader()
        val writer = s.getOutputStream().bufferedWriter()
        fun send(o: JSONObject) = synchronized(writer) { writer.write(o.toString()+"\n"); writer.flush() }
        var rec: AudioRecord? = null; var track: AudioTrack? = null
        val running = AtomicBoolean(false)
        val queue = ArrayBlockingQueue<ByteArray>(80)
        val workers = mutableListOf<Thread>()
        var ownsAudio = false
        var manager: AudioManager? = null
        var previousMicMute: Boolean? = null
        var shutdownHook: Thread? = null
        try {
            val first = reader.readLine() ?: return
            require(first.length < 4096)
            val request = JSONObject(first)
            if (!java.security.MessageDigest.isEqual(request.optString("token").toByteArray(), token.toByteArray())) return
            if (request.optString("op") == "ping") { send(JSONObject().put("ok", true).put("uid", android.os.Process.myUid())); return }
            check(request.optString("op") == "audio")
            check(busy.compareAndSet(false, true)) { "Another audio session is active" }; ownsAudio = true
            // Samsung's physical microphone causes an echo path during digital uplink injection.
            // The remote voice still comes from VOICE_DOWNLINK. Restore the local mic on every exit.
            val am = AudioManager::class.java.getDeclaredConstructor(Context::class.java)
                .apply { isAccessible = true }.newInstance(context)
            manager = am
            val originalMute = am.isMicrophoneMute
            previousMicMute = originalMute
            shutdownHook = Thread { runCatching { am.isMicrophoneMute = originalMute } }
                .also { Runtime.getRuntime().addShutdownHook(it) }
            am.isMicrophoneMute = true
            val recordBuilder = AudioRecord.Builder().setAudioSource(MediaRecorder.AudioSource.VOICE_DOWNLINK)
                .setAudioFormat(format(16000, AudioFormat.CHANNEL_IN_MONO))
                .setBufferSizeInBytes(maxOf(6400, AudioRecord.getMinBufferSize(16000, AudioFormat.CHANNEL_IN_MONO, 2)))
            if (Build.VERSION.SDK_INT >= 31) recordBuilder.setContext(context)
            val r = recordBuilder.build(); rec = r
            check(r.state == AudioRecord.STATE_INITIALIZED) { "VOICE_DOWNLINK unavailable on this firmware" }
            val tb = AudioTrack.Builder().setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                .setAudioFormat(format(48000, AudioFormat.CHANNEL_OUT_STEREO)).setTransferMode(AudioTrack.MODE_STREAM)
                .setBufferSizeInBytes(maxOf(19200, AudioTrack.getMinBufferSize(48000, AudioFormat.CHANNEL_OUT_STEREO, 2)))
            if (Build.VERSION.SDK_INT >= 34) tb.setContext(context)
            val t = tb.build(); track = t
            val method = AudioManager::class.java.getDeclaredMethod("getDevicesStatic", Int::class.javaPrimitiveType).apply { isAccessible = true }
            @Suppress("UNCHECKED_CAST") val devices = method.invoke(null, AudioManager.GET_DEVICES_OUTPUTS) as Array<AudioDeviceInfo>
            val telephony = devices.firstOrNull { it.type == AudioDeviceInfo.TYPE_TELEPHONY } ?: error("No TELEPHONY output on this firmware")
            check(t.setPreferredDevice(telephony)) { "TELEPHONY route rejected" }
            r.startRecording(); t.play(); running.set(true)
            workers += Thread {
                try {
                    val frame = ByteArray(640)
                    while (running.get()) {
                        val n = r.read(frame, 0, frame.size)
                        check(n > 0) { "Downlink read failed: $n" }
                        send(JSONObject().put("audio", Base64.encodeToString(frame, 0, n, Base64.NO_WRAP)))
                    }
                } catch (_: Exception) { running.set(false); runCatching { s.close() } }
            }.apply { start() }
            workers += Thread {
                try {
                    while (running.get()) {
                        val bytes = queue.poll(1, java.util.concurrent.TimeUnit.SECONDS) ?: continue
                        var offset = 0
                        while (offset < bytes.size && running.get()) {
                            val n = t.write(bytes, offset, bytes.size-offset)
                            check(n > 0) { "Uplink write failed: $n" }; offset += n
                        }
                        val route = t.routedDevice
                        check(route != null && route.type == AudioDeviceInfo.TYPE_TELEPHONY) { "Audio was not routed to the SIM uplink; stopping" }
                    }
                } catch (e: Exception) { runCatching { send(JSONObject().put("error", e.message)) }; running.set(false); runCatching { s.close() } }
            }.apply { start() }
            send(JSONObject().put("ready", true))
            while (running.get()) {
                val line = reader.readLine() ?: break
                require(line.length < 262144) { "Oversize audio frame" }
                val msg = JSONObject(line)
                if (msg.optBoolean("clear")) { queue.clear(); t.pause(); t.flush(); t.play() }
                if (msg.has("audio")) check(queue.offer(uplinkPcm(Base64.decode(msg.getString("audio"), Base64.NO_WRAP)))) { "Audio backlog limit reached" }
            }
        } catch (e: Exception) { runCatching { send(JSONObject().put("error", e.message ?: "Audio route failed")) } }
        finally {
            running.set(false)
            runCatching { rec?.stop() }; runCatching { track?.stop() }
            workers.forEach { it.interrupt(); it.join(1000) }
            rec?.release(); track?.release()
            previousMicMute?.let { muted -> runCatching { manager?.isMicrophoneMute = muted } }
            shutdownHook?.let { runCatching { Runtime.getRuntime().removeShutdownHook(it) } }
            if (ownsAudio) busy.set(false)
        }
    }
    // Gemini emits 24 kHz mono PCM16. Samsung incall_music_uplink advertises 48 kHz stereo.
    // Duplicate each PCM sample into L/R and two frames: exact 2x rate conversion, bounded chunks.
    internal fun uplinkPcm(mono: ByteArray): ByteArray {
        require(mono.size % 2 == 0) { "PCM16 must have complete samples" }
        return ByteArray(mono.size * 4).also { out ->
            var dest=0
            for (src in mono.indices step 2) repeat(4) {
                out[dest++]=mono[src]; out[dest++]=mono[src+1]
            }
        }
    }
    private fun format(rate: Int, channel: Int) = AudioFormat.Builder().setSampleRate(rate).setChannelMask(channel).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build()
}
