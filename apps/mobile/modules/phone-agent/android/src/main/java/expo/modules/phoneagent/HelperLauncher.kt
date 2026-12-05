package expo.modules.phoneagent

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import rikka.shizuku.Shizuku
import rikka.shizuku.ShizukuProvider

/**
 * Starts the shell audio helper through Shizuku (uid 2000), the same commands
 * scripts/start-audio-bridge.py sends over ADB, so no computer is needed after reboot.
 */
object HelperLauncher {
    fun state(context: Context): String = when {
        runCatching { context.packageManager.getPackageInfo(ShizukuProvider.MANAGER_APPLICATION_ID, 0) }.isFailure -> "missing"
        !Shizuku.pingBinder() -> "stopped"
        Shizuku.isPreV11() -> "outdated"
        Shizuku.checkSelfPermission() != PackageManager.PERMISSION_GRANTED -> "permission"
        else -> "ready"
    }

    fun requestPermission() { if (Shizuku.pingBinder() && !Shizuku.isPreV11()) Shizuku.requestPermission(7301) }

    fun running(): Boolean = exec("pgrep -x linekeeper_audio").trim().isNotEmpty()

    /** Starts the helper unless it is already running. Must not run on the main thread. */
    @Synchronized fun ensure(context: Context): String {
        check(state(context) == "ready") { "Shizuku is not ready" }
        check(java.io.File(context.filesDir, "bridge-token").exists()) { "Save configuration in the app first" }
        if (running()) return "Audio helper running"
        val apk = context.applicationInfo.sourceDir
        val tmp = "/data/local/tmp"
        exec(
            "cp '$apk' $tmp/linekeeper.apk && " +
                "content read --uri content://${context.packageName}.bootstrap/token > $tmp/linekeeper-token && chmod 600 $tmp/linekeeper-token && " +
                "(CLASSPATH=$tmp/linekeeper.apk setsid app_process /system/bin --nice-name=linekeeper_audio expo.modules.phoneagent.ShellAudio " +
                "< $tmp/linekeeper-token > $tmp/linekeeper-audio.log 2>&1 &); sleep 1; rm -f $tmp/linekeeper-token"
        )
        Thread.sleep(500)
        check(running()) { "Audio helper did not start; see $tmp/linekeeper-audio.log" }
        return "Audio helper started"
    }

    private fun exec(script: String): String {
        // newProcess is private in API 13; reflection is the documented interim route for shell commands.
        val method = Shizuku::class.java.getDeclaredMethod("newProcess", Array<String>::class.java, Array<String>::class.java, String::class.java)
        method.isAccessible = true
        val process = method.invoke(null, arrayOf("sh", "-c", script), null, null) as Process
        val out = process.inputStream.bufferedReader().readText()
        process.waitFor()
        return out
    }
}

/** Shizuku delivers its binder here when it starts (including after reboot); restart helper and agent then. */
class HelperShizukuProvider : ShizukuProvider() {
    override fun onCreate(): Boolean {
        val c = context!!.applicationContext
        Shizuku.addBinderReceivedListenerSticky {
            if (!Store.enabled(c)) return@addBinderReceivedListenerSticky
            Thread {
                runCatching { Store.status(c, HelperLauncher.ensure(c)) }
                    .onFailure { Store.status(c, "Audio helper: ${it.message}") }
                if (AgentService.instance == null)
                    runCatching { c.startForegroundService(Intent(c, AgentService::class.java)) }
            }.start()
        }
        return super.onCreate()
    }
}
