package expo.modules.phoneagent

import android.Manifest
import android.app.role.RoleManager
import android.app.NotificationManager
import android.content.Intent
import android.os.Build
import android.os.PowerManager
import android.net.Uri
import android.provider.Settings
import android.telecom.TelecomManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

class PhoneAgentModule : Module() {
    private val context get() = appContext.reactContext ?: error("App is not ready")
    override fun definition() = ModuleDefinition {
        Name("PhoneAgent")
        AsyncFunction("configure") { json: String ->
            val cfg = JSONObject(json)
            require(cfg.optString("deviceId").matches(Regex("[a-zA-Z0-9_-]{1,64}"))) { "Device ID must use letters, digits, - or _" }

            require(cfg.optString("allowlist").split(',').filter { it.isNotBlank() }.all { it.trim().matches(Regex("\\+[1-9][0-9]{7,14}")) }) { "Use E.164 numbers in the allowlist" }
            val previous=Store.config(context)
            for (name in listOf("qualifiedBuild", "optOuts", "allowPhoneControl", "anonymous")) if(previous.has(name)) cfg.put(name,previous.get(name))
            // The login is owned by signIn/signUp/signInAnonymously; settings saves never change it.
            if(previous.has("email") || previous.optBoolean("anonymous")) { cfg.put("email", previous.optString("email")); if(previous.has("password")) cfg.put("password",previous.get("password")) }
            for (name in listOf("password", "geminiKey")) if(cfg.optString(name).isBlank() && previous.has(name)) cfg.put(name,previous.get(name))
            require(cfg.optInt("startHour") in 0..23 && cfg.optInt("endHour") in 1..24 && cfg.optInt("startHour")<cfg.optInt("endHour")) { "Invalid calling hours" }
            require(cfg.optInt("dailyLimit") in 1..100) { "Daily limit must be 1–100" }
            Store.save(context, cfg.toString())
            AgentService.instance?.reloadConfig()
            Store.token(context)
            "Saved on device"
        }
        AsyncFunction("settings") {
            val c=Store.config(context)
            c.remove("password"); c.remove("geminiKey"); c.remove("optOuts"); c.remove("qualifiedBuild")
            c.toString()
        }
        AsyncFunction("status") {
            val c = context
            val tm = c.getSystemService(TelecomManager::class.java)
            JSONObject().put("defaultDialer", tm.defaultDialerPackage == c.packageName)
                .put("batteryUnrestricted", c.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(c.packageName))
                .put("notifications", c.getSystemService(NotificationManager::class.java).areNotificationsEnabled())
                .put("fullScreenIntent", Build.VERSION.SDK_INT < 34 || c.getSystemService(NotificationManager::class.java).canUseFullScreenIntent())
                .put("callActive", AgentInCallService.current != null)
                .put("service", AgentService.instance != null)
                .put("qualified", Store.config(c).optString("qualifiedBuild") == Build.FINGERPRINT)
                .put("hasKey", Store.config(c).optString("geminiKey").isNotBlank())
                .put("message", c.getSharedPreferences("agent", 0).getString("status", "Not started"))
                .put("model", Build.MANUFACTURER + " " + Build.MODEL).toString()
        }
        AsyncFunction("requestDialer") {
            val activity = appContext.currentActivity ?: error("Open the app first")
            val intent = if (Build.VERSION.SDK_INT >= 29) activity.getSystemService(RoleManager::class.java).createRequestRoleIntent(RoleManager.ROLE_DIALER)
                else Intent(TelecomManager.ACTION_CHANGE_DEFAULT_DIALER).putExtra(TelecomManager.EXTRA_CHANGE_DEFAULT_DIALER_PACKAGE_NAME, activity.packageName)
            activity.startActivityForResult(intent, 4242)
        }
        AsyncFunction("batterySettings") {
            val activity = appContext.currentActivity ?: error("Open the app first")
            val direct = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${activity.packageName}"))
            runCatching { activity.startActivity(direct) }.onFailure { activity.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) }
            Unit
        }
        AsyncFunction("fullScreenSettings") {
            val activity = appContext.currentActivity ?: error("Open the app first")
            if (Build.VERSION.SDK_INT >= 34) activity.startActivity(Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:${activity.packageName}")))
            else activity.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${activity.packageName}")))
        }
        AsyncFunction("notificationSettings") {
            val activity = appContext.currentActivity ?: error("Open the app first")
            activity.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, activity.packageName))
        }
        AsyncFunction("start") {
            check(context.getSystemService(TelecomManager::class.java).defaultDialerPackage == context.packageName) { "Set DialSonic as default phone app first" }
            check(context.checkSelfPermission(Manifest.permission.CALL_PHONE) == 0) { "Grant phone permissions first" }
            check(Store.config(context).optString("geminiKey").isNotBlank()) { "Add your Gemini key first" }
            Store.enabled(context, true)
            context.startForegroundService(Intent(context, AgentService::class.java))
            Unit // ComponentName cannot cross the JS bridge
        }
        // Generic owner-scoped data access: new screens ship by OTA without native changes.
        AsyncFunction("workspaceQuery") { path: String, orderBy: String?, descending: Boolean, limit: Int, field: String?, value: String? ->
            Workspace.query(context, path, orderBy, descending, limit, field, value)
        }
        AsyncFunction("idToken") { Workspace.idToken(context) }
        AsyncFunction("account") { Workspace.account(context) }
        AsyncFunction("signIn") { email: String, password: String -> Workspace.signIn(context, email, password) }
        AsyncFunction("signUp") { email: String, password: String -> Workspace.signUp(context, email, password) }
        AsyncFunction("signInAnonymously") { Workspace.signInAnonymously(context) }
        AsyncFunction("signOut") {
            // Stop the agent, end the Firebase session and forget the login; the Gemini key and settings stay.
            Store.enabled(context, false); context.stopService(Intent(context, AgentService::class.java))
            Workspace.signOut(context)
            val cfg = Store.config(context); cfg.remove("email"); cfg.remove("password"); cfg.remove("anonymous"); Store.save(context, cfg.toString())
            Unit
        }
        // Ask DialSonic and the knowledge base, run on the phone (no server).
        AsyncFunction("assistantAsk") { text: String, location: String? ->
            Workspace.brain(context).assistant(text, Store.config(context).optString("deviceId"), location ?: "").toString()
        }
        AsyncFunction("assistantHistory") { JSONObject().put("messages", Workspace.brain(context).history()).toString() }
        AsyncFunction("assistantClear") { Workspace.brain(context).clearChat(); "{\"messages\":[]}" }
        AsyncFunction("kbSavePrompt") { prompt: String -> Workspace.brain(context).savePrompt(prompt).toString() }
        AsyncFunction("kbAddFile") { name: String, mime: String, base64: String, text: String? -> Workspace.brain(context).addFile(name, mime, base64, text).toString() }
        AsyncFunction("kbRemoveFile") { id: String -> Workspace.brain(context).removeFile(id).toString() }
        AsyncFunction("workspaceGet") { path: String -> Workspace.get(context, path) }
        AsyncFunction("workspaceAdd") { path: String, json: String -> Workspace.add(context, path, json) }
        AsyncFunction("workspaceUpdate") { path: String, json: String -> Workspace.update(context, path, json) }
        AsyncFunction("workspaceDelete") { path: String -> Workspace.delete(context, path) }
        // Owner-only switch for remote phone control; deliberately not settable via remote "settings" commands.
        AsyncFunction("phoneControl") { Store.config(context).optBoolean("allowPhoneControl") }
        AsyncFunction("setPhoneControl") { allowed: Boolean ->
            val c = Store.config(context); c.put("allowPhoneControl", allowed); Store.save(context, c.toString())
            AgentService.instance?.reloadConfig()
        }
        AsyncFunction("helperState") { AdbShell.state(context) }
        AsyncFunction("startPairing") { AdbShell.startPairing(context) }
        AsyncFunction("startHelper") { AdbShell.ensure(context) }
        AsyncFunction("stop") { Store.enabled(context, false); context.stopService(Intent(context, AgentService::class.java)) }
        AsyncFunction("qualify") { remoteHeard: Boolean, agentHeard: Boolean ->
            check(remoteHeard && agentHeard) { "Both directions must pass" }
            val c = Store.config(context)
            c.put("qualifiedBuild", Build.FINGERPRINT)
            Store.save(context, c.toString())
            AgentService.instance?.reloadConfig()
            "Qualified for this OS build. Re-test after updates."
        }
        AsyncFunction("probe") {
            val c = context
            Thread {
                runCatching { Bridge(c).probe() }.onSuccess { Store.status(c, it) }
                    .onFailure { Store.status(c, "Bridge unavailable: ${it.message}") }
            }.start()
        }
        AsyncFunction("placeProbeCall") { number: String ->
            require(number.matches(Regex("\\+[1-9][0-9]{7,14}"))) { "Use an E.164 number" }
            val cfg = Store.config(context)
            check(cfg.optString("allowlist").split(',').map { it.trim() }.contains(number)) { "Add the test number to the allowlist first" }
            android.os.Handler(android.os.Looper.getMainLooper()).post { runCatching { AgentService.instance?.dial(number, "Hardware qualification. Identify yourself as an AI test assistant. Ask the tester to say the word mango. Repeat what you heard.", true)
                ?: error("Start the agent first") }.onFailure { Store.status(context, it.message ?: "Test call failed") } }
        }
    }
}
