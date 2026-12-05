package expo.modules.phoneagent

import android.app.*
import android.content.*
import android.os.*
import android.telecom.*
import android.view.*
import android.widget.*

class AgentInCallService : InCallService() {
    companion object { var current: Call? = null; var instance: AgentInCallService? = null }
    override fun onCreate() { super.onCreate(); instance=this }
    override fun onDestroy() { instance=null; super.onDestroy() }
    private val callbacks = mutableMapOf<Call, Call.Callback>()
    override fun onCallAdded(call: Call) {
        super.onCallAdded(call)
        val agent=AgentService.instance
        if(current != null && agent?.expectingHandoff==true && call.state!=Call.STATE_RINGING) {
            // Our own outgoing leg to the owner; tracked separately from the caller.
            call.registerCallback(object: Call.Callback() { override fun onStateChanged(c: Call,state: Int) { agent.handoffChanged(c) } })
            agent.handoffAdded(call); return
        }
        // A merged conference shows up as its own Call; it is ours, never a new caller.
        if(current != null && call.details.hasProperty(Call.Details.PROPERTY_CONFERENCE)) return
        if(current != null) { call.reject(false,null); return }
        current=call
        // The agent may have been killed or never restarted after reboot; the call itself is allowed to bring it back.
        if(AgentService.instance==null && Store.enabled(this)) runCatching { startForegroundService(Intent(this,AgentService::class.java)) }
            .onFailure { Store.status(this,"Could not start agent for incoming call: ${it.message}") }
        val callback=object: Call.Callback() {
            override fun onStateChanged(c: Call,state: Int) {
                AgentService.instance?.changed(c); CallActivity.refresh?.invoke()
                if(c===current && state==Call.STATE_ACTIVE) showCall(c)
            }
        }
        callbacks[call]=callback; call.registerCallback(callback)
        AgentService.instance?.added(call)
        showCall(call)
    }
    override fun onCallRemoved(call: Call) {
        callbacks.remove(call)?.let { call.unregisterCallback(it) }
        AgentService.instance?.removed(call)
        if(current===call) current=null
        getSystemService(NotificationManager::class.java).cancel(201)
        CallActivity.refresh?.invoke(); super.onCallRemoved(call)
    }
    override fun onBringToForeground(showDialpad: Boolean) { current?.let { showCall(it,true) } }
    /** Lights the screen only when a call needs the owner; calls the AI handles itself get a quiet notification. */
    private fun showCall(call: Call, force: Boolean = false) {
        val quiet=!force && AgentService.instance?.handlesItself(call)==true
        val intent=Intent(this,CallActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val manager=getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel("calls","Phone calls",NotificationManager.IMPORTANCE_HIGH))
        manager.createNotificationChannel(NotificationChannel("handled","Calls DialSonic is handling",NotificationManager.IMPORTANCE_LOW))
        val pending=PendingIntent.getActivity(this,201,intent,PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val ringing=call.state==Call.STATE_RINGING
        val builder=Notification.Builder(this,if(quiet) "handled" else "calls").setSmallIcon(android.R.drawable.sym_call_incoming)
            .setContentTitle(if(quiet) "DialSonic is on a call" else if(ringing) "Incoming call" else "Ongoing call")
            .setContentText((call.details.handle?.schemeSpecificPart ?: "Unknown number")+if(quiet) " · tap to listen in" else "")
            .setCategory(Notification.CATEGORY_CALL).setOngoing(true).setContentIntent(pending)
        if(ringing && !quiet) builder.setFullScreenIntent(pending,true)
        manager.notify(201,builder.build())
        if(!ringing && !quiet && (force || CallActivity.refresh==null)) runCatching { startActivity(intent) }
    }
}

class CallActivity : Activity() {
    companion object { var refresh: (() -> Unit)? = null }
    private lateinit var root: LinearLayout
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        if(Build.VERSION.SDK_INT>=27) { setShowWhenLocked(true); setTurnScreenOn(true) }
        root=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL; setPadding(40,90,40,40); setBackgroundColor(0xff241e28.toInt()) }
        setContentView(root); refresh={runOnUiThread { render() }}; render()
    }
    private fun render() {
        root.removeAllViews()
        val call=AgentInCallService.current
        if(call==null || call.state==Call.STATE_DISCONNECTED) { finish(); return }
        fun text(value: String,size: Float) = root.addView(TextView(this).apply { text=value; textSize=size; setTextColor(0xfffaf5f0.toInt()); setPadding(0,20,0,20) })
        fun button(label: String, action: () -> Unit) = root.addView(Button(this).apply { text=label; setTextColor(0xfff3d6b0.toInt()); isAllCaps=false
            background=android.graphics.drawable.GradientDrawable().apply { setColor(0xff332734.toInt()); setStroke(2,0xffbdaab9.toInt()); cornerRadius=60f }
            layoutParams=LinearLayout.LayoutParams(-1,-2).apply { topMargin=18 }; setOnClickListener { action() } })
        text("DIALSONIC",18f); text(call.details.handle?.schemeSpecificPart ?: "Unknown caller",30f)
        text(if(call.state==Call.STATE_RINGING) "Incoming call" else "Call in progress",18f)
        if(call.state==Call.STATE_RINGING) button("Answer") { call.answer(VideoProfile.STATE_AUDIO_ONLY); render() }
        button("End call") { if(call.state==Call.STATE_RINGING) call.reject(false,null) else call.disconnect() }
        button("Human takeover — stop AI") { AgentService.instance?.takeover(); text("AI disconnected. You can speak on this call.",16f) }
        val digits=EditText(this).apply { hint="IVR digit"; inputType=android.text.InputType.TYPE_CLASS_PHONE; setTextColor(0xfffaf5f0.toInt()); setHintTextColor(0xffeee6df.toInt()) }
        root.addView(digits)
        button("Send keypad digit") { digits.text.toString().lastOrNull()?.takeIf { it in "0123456789*#" }?.let { call.playDtmfTone(it); Handler(Looper.getMainLooper()).postDelayed({call.stopDtmfTone()},180) } }
    }
    override fun onDestroy() { refresh=null; super.onDestroy() }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context,intent: Intent) {
        if(!Store.enabled(context)) return
        // Restart the audio helper over Wireless debugging once Wi-Fi is up; the job then starts the agent.
        if(AdbShell.paired(context)) { AdbShell.scheduleRestart(context); return }
        // Android 15+ disallows starting a phoneCall FGS from BOOT_COMPLETED; there the next incoming call restarts the agent.
        if(Build.VERSION.SDK_INT<35 && runCatching { context.startForegroundService(Intent(context,AgentService::class.java)) }.isSuccess) return
        val manager=context.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel("agent","Phone agent",NotificationManager.IMPORTANCE_DEFAULT))
        val open=PendingIntent.getActivity(context,302,context.packageManager.getLaunchIntentForPackage(context.packageName),PendingIntent.FLAG_IMMUTABLE)
        manager.notify(302,Notification.Builder(context,"agent").setSmallIcon(android.R.drawable.sym_call_incoming)
            .setContentTitle("Restart DialSonic after reboot").setContentText("The ADB audio helper stopped. Reconnect it and open DialSonic; incoming calls restart the agent.").setContentIntent(open).setAutoCancel(true).build())
    }
}
