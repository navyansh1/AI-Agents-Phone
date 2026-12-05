package expo.modules.phoneagent

import android.app.*
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.*
import android.os.Build
import android.provider.Settings
import io.github.muntashirakon.adb.AbsAdbConnectionManager
import io.github.muntashirakon.adb.android.AdbMdns
import org.bouncycastle.asn1.x500.X500Name
import org.bouncycastle.cert.jcajce.JcaX509CertificateConverter
import org.bouncycastle.cert.jcajce.JcaX509v3CertificateBuilder
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder
import java.io.File
import java.math.BigInteger
import java.net.InetAddress
import java.security.*
import java.security.cert.Certificate
import java.security.cert.CertificateFactory
import java.security.spec.PKCS8EncodedKeySpec
import java.util.Date
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Shell (uid 2000) access without a computer: DialSonic pairs once with the phone's own
 * Wireless debugging, then launches the audio helper over that session. Same commands as
 * scripts/start-audio-bridge.py sends from a computer.
 */
object AdbShell {
    private const val TMP = "/data/local/tmp"
    private const val WIFI_ADB = "adb_wifi_enabled"

    private class Manager(dir: File) : AbsAdbConnectionManager() {
        private val key: PrivateKey
        private val cert: Certificate
        init {
            setApi(Build.VERSION.SDK_INT)
            val keyFile = File(dir, "adb-key"); val certFile = File(dir, "adb-cert")
            if (keyFile.exists() && certFile.exists()) {
                key = KeyFactory.getInstance("RSA").generatePrivate(PKCS8EncodedKeySpec(keyFile.readBytes()))
                cert = CertificateFactory.getInstance("X.509").generateCertificate(certFile.inputStream())
            } else {
                val pair = KeyPairGenerator.getInstance("RSA").apply { initialize(2048) }.generateKeyPair()
                val name = X500Name("CN=DialSonic")
                val now = System.currentTimeMillis()
                val holder = JcaX509v3CertificateBuilder(name, BigInteger.valueOf(now), Date(now - 86400000L),
                    Date(now + 20L * 365 * 86400000L), name, pair.public).build(JcaContentSignerBuilder("SHA256withRSA").build(pair.private))
                key = pair.private
                cert = JcaX509CertificateConverter().getCertificate(holder)
                keyFile.writeBytes(key.encoded); certFile.writeBytes(cert.encoded)
            }
        }
        override fun getPrivateKey() = key
        override fun getCertificate() = cert
        override fun getDeviceName() = "DialSonic"
    }

    @Volatile private var manager: AbsAdbConnectionManager? = null
    private fun manager(c: Context) = manager ?: synchronized(this) {
        manager ?: Manager(c.applicationContext.filesDir).also { manager = it }
    }

    private fun prefs(c: Context) = c.getSharedPreferences("agent", 0)
    fun paired(c: Context) = prefs(c).getBoolean("adbPaired", false)
    private fun canToggle(c: Context) = c.checkSelfPermission("android.permission.WRITE_SECURE_SETTINGS") == 0
    private fun wirelessOn(c: Context) = Settings.Global.getInt(c.contentResolver, WIFI_ADB, 0) == 1
    private fun setWireless(c: Context, on: Boolean) { if (canToggle(c)) runCatching { Settings.Global.putInt(c.contentResolver, WIFI_ADB, if (on) 1 else 0) } }

    /** unpaired: one-time pairing needed · ready: DialSonic can start the helper by itself. */
    fun state(c: Context): String = when {
        !paired(c) -> "unpaired"
        !canToggle(c) && !wirelessOn(c) -> "off"
        else -> "ready"
    }

    private fun discover(c: Context, type: String, seconds: Long): Pair<InetAddress, Int> {
        var found: Pair<InetAddress, Int>? = null
        val latch = CountDownLatch(1)
        val mdns = AdbMdns(c, type) { host, port -> if (host != null && port > 0) { found = host to port; latch.countDown() } }
        mdns.start()
        try { latch.await(seconds, TimeUnit.SECONDS) } finally { mdns.stop() }
        return found ?: error(if (type == AdbMdns.SERVICE_TYPE_TLS_PAIRING) "Pairing screen not found. Keep “Pair device with pairing code” open." else "Wireless debugging not found. Turn it on and stay on Wi-Fi.")
    }

    @Synchronized fun pair(c: Context, code: String): String {
        val (host, port) = discover(c, AdbMdns.SERVICE_TYPE_TLS_PAIRING, 20)
        check(manager(c).pair(host.hostAddress, port, code.trim())) { "Pairing failed. Check the code and try again." }
        prefs(c).edit().putBoolean("adbPaired", true).apply()
        // Lets DialSonic turn Wireless debugging back on after reboot without the owner.
        runCatching { exec(c, "pm grant ${c.packageName} android.permission.WRITE_SECURE_SETTINGS") }
        return "Paired. DialSonic can now start its audio helper by itself."
    }

    @Volatile private var turnOffAfter = false
    /** Ends the ADB session; switches Wireless debugging off only if DialSonic switched it on. */
    private fun close(c: Context) {
        runCatching { manager(c).disconnect() }
        if (turnOffAfter && canToggle(c)) setWireless(c, false)
        turnOffAfter = false
    }

    @Synchronized private fun connect(c: Context) {
        val m = manager(c)
        if (m.isConnected) return
        check(paired(c)) { "Pair Wireless debugging in Settings first" }
        // Remember whether the owner had it on, so closing the session restores that instead of always turning it off.
        if (!wirelessOn(c)) { turnOffAfter = true; setWireless(c, true) }
        val (host, port) = discover(c, AdbMdns.SERVICE_TYPE_TLS_CONNECT, 25)
        check(m.connect(host.hostAddress, port)) { "Could not connect to Wireless debugging" }
    }

    fun exec(c: Context, command: String): String {
        connect(c)
        manager(c).openStream("shell:$command").use { stream ->
            // AdbInputStream throws "Stream closed." at end of output; AdbStream.read returns -1.
            val out = java.io.ByteArrayOutputStream(); val buf = ByteArray(8192)
            while (true) {
                val n = try { stream.read(buf, 0, buf.size) } catch (e: java.io.IOException) { if (stream.isClosed) -1 else throw e }
                if (n < 0) break
                out.write(buf, 0, n)
            }
            return out.toString(Charsets.UTF_8.name())
        }
    }

    // The process comm is "main"; match the --nice-name in its command line ([l] avoids matching this shell).
    /** One-off shell command for owner-enabled phone control; closes the session afterwards. */
    @Synchronized fun run(c: Context, command: String): String = try { exec(c, command) } finally {
        close(c)
    }

    /** Hands a command to Termux (Python, Node, PDF/Excel tools) via its documented RUN_COMMAND service. */
    fun termux(c: Context, command: String, workdir: String?) {
        check(runCatching { c.packageManager.getPackageInfo("com.termux", 0) }.isSuccess) { "Install Termux from F-Droid first" }
        c.startService(Intent().setClassName("com.termux", "com.termux.app.RunCommandService").setAction("com.termux.RUN_COMMAND")
            .putExtra("com.termux.RUN_COMMAND_PATH", "/data/data/com.termux/files/usr/bin/bash")
            .putExtra("com.termux.RUN_COMMAND_ARGUMENTS", arrayOf("-lc", command))
            .putExtra("com.termux.RUN_COMMAND_WORKDIR", workdir ?: "/data/data/com.termux/files/home")
            .putExtra("com.termux.RUN_COMMAND_BACKGROUND", true))
    }

    fun running(c: Context) = exec(c, "pgrep -f '[l]inekeeper_audio'").trim().isNotEmpty()

    /** Starts the helper unless running. Blocking; never call on the main thread. */
    @Synchronized fun ensure(c: Context): String {
        check(File(c.filesDir, "bridge-token").exists()) { "Save configuration in the app first" }
        try {
            if (running(c)) {
                // A helper left over from a reinstall holds a stale token: replace it if it rejects ours.
                if (runCatching { Bridge(c).probe() }.isSuccess) return "Audio helper running"
                exec(c, "pkill -f '[l]inekeeper_audio'"); Thread.sleep(500)
            }
            exec(c, "cp '${c.applicationInfo.sourceDir}' $TMP/linekeeper.apk && " +
                "content read --uri content://${c.packageName}.bootstrap/token > $TMP/linekeeper-token && chmod 600 $TMP/linekeeper-token && " +
                "(CLASSPATH=$TMP/linekeeper.apk setsid app_process /system/bin --nice-name=linekeeper_audio expo.modules.phoneagent.ShellAudio " +
                "< $TMP/linekeeper-token > $TMP/linekeeper-audio.log 2>&1 &); sleep 1; rm -f $TMP/linekeeper-token")
            Thread.sleep(500)
            check(running(c)) { "Audio helper did not start; see $TMP/linekeeper-audio.log" }
            return "Audio helper started"
        } finally {
            // The helper keeps running on its own; close the debugging session again.
            close(c)
        }
    }

    // One-time pairing: the code is typed into a notification so the pairing screen stays open.
    const val PAIR_CHANNEL = "pairing"
    fun startPairing(c: Context) {
        val manager = c.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel(PAIR_CHANNEL, "Audio helper pairing", NotificationManager.IMPORTANCE_HIGH))
        val input = RemoteInput.Builder("code").setLabel("6-digit pairing code").build()
        val reply = PendingIntent.getBroadcast(c, 401, Intent(c, PairingReceiver::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE)
        manager.notify(401, Notification.Builder(c, PAIR_CHANNEL).setSmallIcon(android.R.drawable.ic_lock_lock)
            .setContentTitle("Enter Wireless debugging code")
            .setContentText("Tap “Pair device with pairing code”, then type the code here.")
            .addAction(Notification.Action.Builder(null, "Enter code", reply).addRemoteInput(input).build()).build())
        val settings = Intent("android.settings.APPLICATION_DEVELOPMENT_SETTINGS").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { c.startActivity(settings) }
    }

    fun scheduleRestart(c: Context) {
        c.getSystemService(JobScheduler::class.java).schedule(JobInfo.Builder(402, ComponentName(c, HelperJob::class.java))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_UNMETERED)
            .setBackoffCriteria(30000, JobInfo.BACKOFF_POLICY_EXPONENTIAL).build())
    }
}

class PairingReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val code = RemoteInput.getResultsFromIntent(intent)?.getCharSequence("code")?.toString() ?: return
        val pending = goAsync(); val c = context.applicationContext
        Thread {
            val text = runCatching { AdbShell.pair(c, code) + " " + AdbShell.ensure(c) }.getOrElse { it.message ?: "Pairing failed" }
            Store.status(c, text)
            c.getSystemService(NotificationManager::class.java).notify(401, Notification.Builder(c, AdbShell.PAIR_CHANNEL)
                .setSmallIcon(android.R.drawable.ic_lock_lock).setContentTitle("DialSonic audio helper").setContentText(text).setAutoCancel(true).build())
            pending.finish()
        }.start()
    }
}

/** After reboot (or a helper crash): reconnect over Wi-Fi, start the helper, then the agent. */
class HelperJob : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        val c = applicationContext
        Thread {
            val ok = runCatching { Store.status(c, AdbShell.ensure(c)) }.onFailure { Store.status(c, "Audio helper: ${it.message}") }.isSuccess
            if (ok && Store.enabled(c) && AgentService.instance == null)
                runCatching { c.startForegroundService(Intent(c, AgentService::class.java)) }
            jobFinished(params, !ok)
        }.start()
        return true
    }
    override fun onStopJob(params: JobParameters) = true
}
