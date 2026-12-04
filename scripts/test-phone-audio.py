"""Run only after compiling/pushing CallRouteTest and its PCM greeting as documented.
Makes a real call to the explicitly supplied E.164 number and always requests hangup.
"""
import argparse,subprocess,re,time,os
p=argparse.ArgumentParser();p.add_argument('--number',required=True);p.add_argument('--serial',required=True);p.add_argument('--port',default=os.environ.get('ADB_SERVER_PORT','5037'));a=p.parse_args()
if not re.fullmatch(r'\+[1-9][0-9]{7,14}',a.number):p.error('Supply a complete E.164 phone number')
cmd=['adb','-P',a.port,'-s',a.serial,'shell']
try:
 subprocess.run(cmd+['am','start','-a','android.intent.action.CALL','-d','tel:'+a.number],check=True)
 for _ in range(23):
  state=subprocess.check_output(cmd+['dumpsys','telecom'],text=True).split('mCallAudioManager:')[0]
  if re.search(r'state[=:]\s*ACTIVE',state):
   print('Telecom ACTIVE. Running digital audio route test.',flush=True)
   subprocess.run(cmd+['CLASSPATH=/data/local/tmp/linekeeper-route-test.dex app_process /system/bin CallRouteTest /data/local/tmp/linekeeper-greeting.pcm'],timeout=30,check=True)
   break
  time.sleep(2)
 else: print('No answered call within 46 seconds. Audio test skipped.',flush=True)
finally:
 subprocess.run(cmd+['input','keyevent','KEYCODE_ENDCALL'],capture_output=True)
 print('Test call ended.',flush=True)
