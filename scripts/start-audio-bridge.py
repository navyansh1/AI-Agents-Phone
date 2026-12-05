"""Start the experimental audio helper on a USB-debugging authorized Android phone.
No root, reboot, unlock, permission grant or real call is performed by this script.
Restart the helper after every phone reboot or APK update.
"""
import subprocess, tempfile, pathlib, time, sys, os, shlex
PACKAGE='com.navy.phoneagent'
ADB=['adb','-P',os.environ.get('ADB_SERVER_PORT','5037')]
def adb(*args,**kwargs): return subprocess.check_output([*ADB,*args],**kwargs)
try:
    devices=adb('devices',text=True).splitlines()[1:]
    ready=[x.split()[0] for x in devices if x.strip().endswith('\tdevice')]
    if len(ready)!=1: sys.exit('Connect exactly one phone, enable USB debugging, and accept the authorization prompt.')
    token=adb('shell','content','read','--uri','content://'+PACKAGE+'.bootstrap/token',text=True).strip()
    if len(token)<64: sys.exit('Open the installed app and save configuration first.')
    path=adb('shell','pm','path',PACKAGE,text=True).splitlines()[0].removeprefix('package:').strip()
    # Shell-only provider bootstrap works in an ordinary non-debuggable release APK.
    adb('shell','cp',path,'/data/local/tmp/linekeeper.apk')
    with tempfile.TemporaryDirectory() as tmp:
        p=pathlib.Path(tmp)/'token'; p.write_text(token+'\n'); p.chmod(0o600)
        adb('push',str(p),'/data/local/tmp/linekeeper-token',stderr=subprocess.DEVNULL)
    adb('shell','chmod','600','/data/local/tmp/linekeeper-token')
    # Replace only our helper, never another app process.
    subprocess.run([*ADB,'shell','pkill','-f','[l]inekeeper_audio'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    cmd='CLASSPATH=/data/local/tmp/linekeeper.apk app_process /system/bin --nice-name=linekeeper_audio expo.modules.phoneagent.ShellAudio < /data/local/tmp/linekeeper-token > /data/local/tmp/linekeeper-audio.log 2>&1 &'
    adb('shell',cmd)
    time.sleep(1)
    adb('shell','rm','-f','/data/local/tmp/linekeeper-token')
    print('Helper launch requested. In the app tap Check ADB audio helper. This does not prove two-way SIM audio.')
except subprocess.CalledProcessError:
    sys.exit('ADB setup failed. Ensure the Linekeeper APK is installed, open it, save configuration, and authorize USB debugging.')
