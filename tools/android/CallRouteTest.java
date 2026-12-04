import android.content.Context;
import android.content.ContextWrapper;
import android.app.Application;
import android.content.AttributionSource;
import android.content.pm.ApplicationInfo;
import android.media.*;
import android.os.Looper;
import java.io.*;
public class CallRouteTest {
 public static void main(String[] args) throws Exception {
  Context shell=install();
  AudioRecord rec=null;AudioTrack track=null;
  AudioManager audio=(AudioManager)AudioManager.class.getDeclaredConstructor(Context.class).newInstance(shell);
  boolean savedMute=audio.isMicrophoneMute();
  try {
   AudioRecord.Builder rb=new AudioRecord.Builder().setContext(shell).setAudioSource(MediaRecorder.AudioSource.VOICE_DOWNLINK)
    .setAudioFormat(new AudioFormat.Builder().setSampleRate(16000).setEncoding(2).setChannelMask(AudioFormat.CHANNEL_IN_MONO).build()).setBufferSizeInBytes(6400);
   rec=rb.build();if(args.length>1 && args[1].equals("probe")){System.out.println("DOWNLINK_INITIALIZATION_PASSED="+(rec.getState()==1));return;}System.out.println("DOWNLINK_INITIALIZED="+(rec.getState()==1));
   if(rec.getState()!=1)throw new Exception("Downlink initialization failed");
   java.lang.reflect.Method m=AudioManager.class.getDeclaredMethod("getDevicesStatic",int.class);m.setAccessible(true);
   AudioDeviceInfo telephony=null;
   for(AudioDeviceInfo d:(AudioDeviceInfo[])m.invoke(null,AudioManager.GET_DEVICES_OUTPUTS))if(d.getType()==AudioDeviceInfo.TYPE_TELEPHONY)telephony=d;
   if(telephony==null)throw new Exception("No telephony output");
   track=new AudioTrack.Builder().setContext(shell).setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
    .setAudioFormat(new AudioFormat.Builder().setSampleRate(48000).setEncoding(2).setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).build()).setTransferMode(AudioTrack.MODE_STREAM).setBufferSizeInBytes(19200).build();
   System.out.println("PREFERRED_TELEPHONY="+track.setPreferredDevice(telephony));
   final AudioRecord capture=rec;
   Thread worker=new Thread(()->{try{byte[] data=new byte[640];long until=System.currentTimeMillis()+20000;long square=0,count=0;int peak=0;
    while(System.currentTimeMillis()<until){int n=capture.read(data,0,data.length);if(n<=0)break;for(int i=0;i+1<n;i+=2){int sample=(short)((data[i]&255)|(data[i+1]<<8));square+=(long)sample*sample;count++;peak=Math.max(peak,Math.abs(sample));}}
    System.out.println("DOWNLINK_SAMPLES="+count+" RMS="+(count>0?(int)Math.sqrt(square/count):0)+" PEAK="+peak);
   }catch(Exception e){System.out.println("DOWNLINK_ERROR="+e.getMessage());}});
   audio.setMicrophoneMute(true);
   System.out.println("PHYSICAL_MIC_MUTED="+audio.isMicrophoneMute());
   rec.startRecording();worker.start();track.play();
   byte[] pcm=java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(args[0]));int offset=0;
   while(offset<pcm.length){int n=track.write(pcm,offset,Math.min(19200,pcm.length-offset));if(n<=0)throw new Exception("Uplink write failed: "+n);offset+=n;}
   System.out.println("ACTUAL_OUTPUT_TYPE="+(track.getRoutedDevice()==null?-1:track.getRoutedDevice().getType()));
   worker.join(21000);
  } catch(Exception e) {System.out.println("ROUTE_TEST_ERROR="+e);e.printStackTrace();}
  finally {audio.setMicrophoneMute(savedMute);System.out.println("PHYSICAL_MIC_RESTORED="+audio.isMicrophoneMute());if(rec!=null){try{rec.stop();}catch(Exception e){}rec.release();}if(track!=null){try{track.stop();}catch(Exception e){}track.release();}System.exit(0);}
 }
 static java.lang.reflect.Field field(Class<?> c,String name)throws Exception {java.lang.reflect.Field f=c.getDeclaredField(name);f.setAccessible(true);return f;}
 static Context install() throws Exception {
  Looper.prepareMainLooper();Class<?> at=Class.forName("android.app.ActivityThread");
  Object thread=at.getMethod("currentActivityThread").invoke(null);
  if(thread==null){java.lang.reflect.Constructor<?> c=at.getDeclaredConstructor();c.setAccessible(true);thread=c.newInstance();field(at,"sCurrentActivityThread").set(null,thread);field(at,"mSystemThread").setBoolean(thread,true);}
  Class<?> cc=Class.forName("android.app.ConfigurationController");
  java.lang.reflect.Constructor<?> ctor=cc.getDeclaredConstructor(Class.forName("android.app.ActivityThreadInternal"));ctor.setAccessible(true);
  field(at,"mConfigurationController").set(thread,ctor.newInstance(thread));
  Context system=(Context)at.getDeclaredMethod("getSystemContext").invoke(thread);
  Context shell=new ShellContext(system);
  if(at.getMethod("currentApplication").invoke(null)==null){
   if(field(at,"mBoundApplication").get(thread)==null){Class<?> bindClass=Class.forName("android.app.ActivityThread$AppBindData");java.lang.reflect.Constructor<?> bc=bindClass.getDeclaredConstructor();bc.setAccessible(true);Object bind=bc.newInstance();ApplicationInfo info=new ApplicationInfo();info.packageName="com.android.shell";field(bindClass,"appInfo").set(bind,info);field(at,"mBoundApplication").set(thread,bind);}
   Application app=new Application();field(ContextWrapper.class,"mBase").set(app,shell);field(at,"mInitialApplication").set(thread,app);
  }
  return shell;
 }
 static class ShellContext extends ContextWrapper {
  ShellContext(Context c){super(c);}
  public String getPackageName(){return "com.android.shell";}
  public String getOpPackageName(){return "com.android.shell";}
  public AttributionSource getAttributionSource(){return new AttributionSource.Builder(2000).setPackageName("com.android.shell").build();}
  public Context getApplicationContext(){return this;}
 }

}
