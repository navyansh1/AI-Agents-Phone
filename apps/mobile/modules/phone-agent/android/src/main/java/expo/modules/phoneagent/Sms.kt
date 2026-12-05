package expo.modules.phoneagent

import android.content.Context
import android.os.Build
import android.telephony.SmsManager

/** Sends a text from the configured SIM, splitting long messages into parts. */
object Sms {
    fun send(c: Context, to: String, text: String) {
        val base = if (Build.VERSION.SDK_INT >= 31) c.getSystemService(SmsManager::class.java) else @Suppress("DEPRECATION") SmsManager.getDefault()
        val subs = c.getSystemService(android.telephony.SubscriptionManager::class.java)
        val slot = Store.config(c).optInt("simAccount", 0)
        val subId = runCatching { subs.activeSubscriptionInfoList?.getOrNull(slot)?.subscriptionId }.getOrNull()
        val manager = if (subId != null) base.createForSubscriptionId(subId) else base
        val parts = manager.divideMessage(text)
        if (parts.size > 1) manager.sendMultipartTextMessage(to, null, parts, null, null) else manager.sendTextMessage(to, null, text, null, null)
    }
}
