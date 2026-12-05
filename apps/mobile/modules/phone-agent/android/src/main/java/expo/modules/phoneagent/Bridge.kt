package expo.modules.phoneagent

import android.content.Context
import android.net.LocalSocket
import org.json.JSONObject
import java.net.Socket

class Bridge(private val context: Context) {
    @Volatile private var socket: Socket? = null
    private var writer: java.io.BufferedWriter? = null
    fun probe(): String {
        Socket().use { s ->
            s.connect(java.net.InetSocketAddress("127.0.0.1", 18765), 2000); s.soTimeout = 3000
            val w = s.getOutputStream().bufferedWriter()
            w.write(JSONObject().put("token", Store.token(context)).put("op", "ping").toString()+"\n"); w.flush()
            val reply = JSONObject(s.getInputStream().bufferedReader().readLine() ?: error("No helper reply"))
            check(reply.optBoolean("ok")) { reply.optString("error") }
            return "ADB helper reachable (UID ${reply.optInt("uid")}). A real call must still pass both audio directions."
        }
    }
    fun start(onAudio: (String) -> Unit, onError: (String) -> Unit) {
        Thread {
            runCatching {
                val s = Socket().also { socket = it }
                s.connect(java.net.InetSocketAddress("127.0.0.1", 18765), 3000)
                s.soTimeout = 15000
                writer = s.getOutputStream().bufferedWriter()
                send(JSONObject().put("token", Store.token(context)).put("op", "audio"))
                // The helper drops a session after 15 s without writes. While the caller talks and the AI
                // listens nothing is played, so keep the session alive from its own thread (not the main loop).
                Thread {
                    while (socket === s && !s.isClosed) {
                        runCatching { Thread.sleep(3000) }
                        if (socket === s) runCatching { send(JSONObject().put("keepalive", true)) }
                    }
                }.apply { isDaemon = true; name = "bridge-keepalive" }.start()
                val reader = s.getInputStream().bufferedReader()
                while (!s.isClosed) {
                    val line = reader.readLine() ?: error("Audio helper disconnected")
                    val msg = JSONObject(line)
                    if (msg.has("error")) error(msg.getString("error"))
                    msg.optString("audio").takeIf { it.isNotEmpty() }?.let(onAudio)
                }
            }.onFailure { if (socket != null) onError(it.message ?: "Audio bridge failed") }
        }.start()
    }
    @Synchronized private fun send(obj: JSONObject) { writer?.let { it.write(obj.toString()+"\n"); it.flush() } }
    fun play(data: String) = send(JSONObject().put("audio", data))
    fun keepAlive() { runCatching { send(JSONObject().put("keepalive", true)) } }
    fun clear() = send(JSONObject().put("clear", true))
    fun close() { val s = socket; socket = null; runCatching { s?.close() }; writer = null }
}
