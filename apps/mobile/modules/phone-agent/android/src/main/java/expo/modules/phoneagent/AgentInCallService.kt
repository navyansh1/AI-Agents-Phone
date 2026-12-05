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
    override fun onDestroy() { ringer.stop(); instance=null; super.onDestroy() }
    private val callbacks = mutableMapOf<Call, Call.Callback>()
    private val ringer by lazy { Ringer(this) }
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
                if(state!=Call.STATE_RINGING) ringer.stop()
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
        if(current===call) { current=null; ringer.stop() }
        getSystemService(NotificationManager::class.java).cancel(201)
        CallActivity.refresh?.invoke(); super.onCallRemoved(call)
    }
    override fun onBringToForeground(showDialpad: Boolean) { current?.let { showCall(it,true) } }
    fun silenceRinger() = ringer.stop()
    /**
     * Lights the screen and rings only when a call needs the owner. Calls the AI handles itself
     * (its own outgoing calls, auto-answered incoming calls) stay dark and silent with a quiet notification.
     * DialSonic declares IN_CALL_SERVICE_RINGING, so Telecom never rings on its own.
     */
    private fun showCall(call: Call, force: Boolean = false) {
        val quiet=!force && AgentService.instance?.handlesItself(call)==true
        val intent=Intent(this,CallActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val manager=getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel("calls","Phone calls",NotificationManager.IMPORTANCE_HIGH).apply { setSound(null,null) })
        manager.createNotificationChannel(NotificationChannel("handled","Calls DialSonic is handling",NotificationManager.IMPORTANCE_LOW))
        val pending=PendingIntent.getActivity(this,201,intent,PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val ringing=call.state==Call.STATE_RINGING
        val builder=Notification.Builder(this,if(quiet) "handled" else "calls").setSmallIcon(android.R.drawable.sym_call_incoming)
            .setContentTitle(if(quiet) "DialSonic is on a call" else if(ringing) "Incoming call" else "Ongoing call")
            .setContentText((call.details.handle?.schemeSpecificPart ?: "Unknown number")+if(quiet) " · tap to listen in" else "")
            .setColor(0xfff3d6b0.toInt()).setCategory(Notification.CATEGORY_CALL).setOngoing(true).setContentIntent(pending)
        if(ringing && !quiet) { builder.setFullScreenIntent(pending,true); ringer.start() }
        manager.notify(201,builder.build())
        if(!ringing && !quiet && (force || CallActivity.refresh==null)) runCatching { startActivity(intent) }
    }
}

/** Default ringtone and vibration for calls that need the owner; follows the phone's ring/vibrate/silent mode. */
class Ringer(private val c: Context) {
    private var tone: android.media.Ringtone? = null
    private var vibrating = false
    fun start() {
        if(tone!=null || vibrating) return
        val mode=c.getSystemService(android.media.AudioManager::class.java).ringerMode
        if(mode==android.media.AudioManager.RINGER_MODE_SILENT) return
        if(mode==android.media.AudioManager.RINGER_MODE_NORMAL) runCatching {
            val uri=android.media.RingtoneManager.getActualDefaultRingtoneUri(c,android.media.RingtoneManager.TYPE_RINGTONE) ?: return@runCatching
            tone=android.media.RingtoneManager.getRingtone(c,uri)?.apply {
                audioAttributes=android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
                if(Build.VERSION.SDK_INT>=28) isLooping=true
                play()
            }
        }
        runCatching {
            val v=if(Build.VERSION.SDK_INT>=31) c.getSystemService(VibratorManager::class.java).defaultVibrator else @Suppress("DEPRECATION") c.getSystemService(Vibrator::class.java)
            v.vibrate(VibrationEffect.createWaveform(longArrayOf(0,800,1200),0)); vibrating=true
        }
    }
    fun stop() {
        runCatching { tone?.stop() }; tone=null
        if(vibrating) runCatching {
            val v=if(Build.VERSION.SDK_INT>=31) c.getSystemService(VibratorManager::class.java).defaultVibrator else @Suppress("DEPRECATION") c.getSystemService(Vibrator::class.java)
            v.cancel()
        }
        vibrating=false
    }
}

/** Plum/cream call screen: caller, live status and timer, round actions; keypad on demand. */
class CallActivity : Activity() {
    companion object { var refresh: (() -> Unit)? = null }
    private val plum=0xff241e28.toInt(); private val cream=0xfffaf5f0.toInt(); private val muted=0xffcfc3c8.toInt()
    private val peach=0xfff3d6b0.toInt(); private val chip=0xff332734.toInt(); private val rose=0xffd0584c.toInt()
    private lateinit var root: LinearLayout
    private lateinit var status: TextView
    private var keypad=false
    private val ticker=Handler(Looper.getMainLooper())
    private val tick=object: Runnable { override fun run() { updateStatus(); ticker.postDelayed(this,1000) } }
    private fun dp(v: Int)=(v*resources.displayMetrics.density).toInt()
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        if(Build.VERSION.SDK_INT>=27) { setShowWhenLocked(true); setTurnScreenOn(true) }
        window.statusBarColor=plum; window.navigationBarColor=plum
        root=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL; gravity=Gravity.CENTER_HORIZONTAL; setBackgroundColor(plum) }
        if(Build.VERSION.SDK_INT>=30) root.setOnApplyWindowInsetsListener { v, insets ->
            val b=insets.getInsets(WindowInsets.Type.systemBars()); v.setPadding(dp(24),b.top+dp(20),dp(24),b.bottom+dp(28)); insets
        } else { root.fitsSystemWindows=true; root.setPadding(dp(24),dp(20),dp(24),dp(28)) }
        setContentView(root); refresh={runOnUiThread { render() }}; render()
    }
    override fun onResume() { super.onResume(); ticker.post(tick) }
    override fun onPause() { ticker.removeCallbacks(tick); super.onPause() }
    private fun label(value: String,size: Float,color: Int,bold: Boolean=false) = TextView(this).apply {
        text=value; textSize=size; setTextColor(color); gravity=Gravity.CENTER
        typeface=android.graphics.Typeface.create(if(bold) "sans-serif-medium" else "sans-serif",android.graphics.Typeface.NORMAL)
    }
    private fun round(fill: Int,size: Int=dp(68)) = android.graphics.drawable.GradientDrawable().apply { shape=android.graphics.drawable.GradientDrawable.OVAL; setColor(fill); setSize(size,size) }
    /** Round action with an icon and a caption underneath. */
    private fun action(icon: Int,caption: String,fill: Int,tint: Int,rotate: Float=0f,onTap: () -> Unit) = LinearLayout(this).apply {
        orientation=LinearLayout.VERTICAL; gravity=Gravity.CENTER_HORIZONTAL
        addView(ImageView(this@CallActivity).apply {
            setImageResource(icon); setColorFilter(tint); rotation=rotate; background=round(fill)
            scaleType=ImageView.ScaleType.CENTER; contentDescription=caption
            layoutParams=LinearLayout.LayoutParams(dp(68),dp(68)); setOnClickListener { onTap() }
        })
        addView(label(caption,13f,muted).apply { setPadding(0,dp(8),0,0) })
        layoutParams=LinearLayout.LayoutParams(0,-2,1f)
    }
    private fun spacer() = View(this).apply { layoutParams=LinearLayout.LayoutParams(1,0,1f) }
    private fun updateStatus() {
        val call=AgentInCallService.current ?: return
        if(!::status.isInitialized) return
        val agent=AgentService.instance
        val secs=if(call.state==Call.STATE_ACTIVE) ((System.currentTimeMillis()-call.details.connectTimeMillis)/1000).coerceAtLeast(0) else 0
        val clock="%d:%02d".format(secs/60,secs%60)
        status.text=when {
            call.state==Call.STATE_RINGING -> "Incoming call"
            call.state==Call.STATE_DIALING || call.state==Call.STATE_CONNECTING -> "Calling…"
            call.state==Call.STATE_HOLDING -> "On hold · $clock"
            agent?.aiLive()==true -> (if(agent.ownerOnCall()) "Your assistant is listening" else "DialSonic is talking")+" · $clock"
            else -> "You're on the call · $clock"
        }
    }
    private fun render() {
        root.removeAllViews()
        val call=AgentInCallService.current
        if(call==null || call.state==Call.STATE_DISCONNECTED) { finish(); return }
        val agent=AgentService.instance
        val number=call.details.handle?.schemeSpecificPart ?: "Unknown caller"
        root.addView(label("DialSonic",15f,peach,true).apply { letterSpacing=0.12f })
        root.addView(spacer())
        root.addView(ImageView(this).apply {
            setImageResource(android.R.drawable.sym_action_call); setColorFilter(plum); scaleType=ImageView.ScaleType.CENTER
            background=android.graphics.drawable.GradientDrawable(android.graphics.drawable.GradientDrawable.Orientation.TL_BR,
                intArrayOf(0xfff6d5a3.toInt(),0xffe5b09a.toInt(),0xffcfabc8.toInt())).apply { shape=android.graphics.drawable.GradientDrawable.OVAL }
            layoutParams=LinearLayout.LayoutParams(dp(112),dp(112)).apply { bottomMargin=dp(24) }
        })
        root.addView(label(number,32f,cream,true))
        if(agent?.ownerOnCall()==true) root.addView(label("You (owner)",14f,peach).apply { setPadding(0,dp(6),0,0) })
        status=label("",16f,muted).apply { setPadding(0,dp(10),0,0) }
        root.addView(status); updateStatus()
        root.addView(spacer())
        if(keypad && call.state==Call.STATE_ACTIVE) root.addView(keys(call))
        val row=LinearLayout(this).apply { orientation=LinearLayout.HORIZONTAL; gravity=Gravity.CENTER; layoutParams=LinearLayout.LayoutParams(-1,-2).apply { topMargin=dp(20) } }
        if(call.state==Call.STATE_RINGING) {
            row.addView(action(android.R.drawable.sym_action_call,"Decline",rose,cream,135f) { AgentInCallService.instance?.silenceRinger(); call.reject(false,null) })
            row.addView(action(android.R.drawable.sym_action_call,"Answer",peach,plum) { AgentInCallService.instance?.silenceRinger(); call.answer(VideoProfile.STATE_AUDIO_ONLY); render() })
        } else {
            row.addView(action(android.R.drawable.ic_dialog_dialer,if(keypad) "Hide keys" else "Keypad",chip,cream) { keypad=!keypad; render() })
            if(agent?.aiLive()==true) row.addView(action(android.R.drawable.ic_btn_speak_now,"Take over",chip,cream) { agent.takeover(); render() })
            row.addView(action(android.R.drawable.sym_action_call,"End",rose,cream,135f) { call.disconnect() })
        }
        root.addView(row)
    }
    /** 3×4 DTMF keypad for menus (IVR). */
    private fun keys(call: Call) = GridLayout(this).apply {
        columnCount=3; layoutParams=LinearLayout.LayoutParams(-2,-2).apply { gravity=Gravity.CENTER_HORIZONTAL }
        for(k in "123456789*0#") addView(label(k.toString(),26f,cream).apply {
            background=round(chip,dp(64)); gravity=Gravity.CENTER
            layoutParams=GridLayout.LayoutParams().apply { width=dp(64); height=dp(64); setMargins(dp(10),dp(6),dp(10),dp(6)) }
            setOnClickListener { call.playDtmfTone(k); ticker.postDelayed({ call.stopDtmfTone() },180) }
        })
    }
    override fun onDestroy() { refresh=null; ticker.removeCallbacksAndMessages(null); super.onDestroy() }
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
