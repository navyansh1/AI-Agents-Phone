"""Configure the dedicated Firebase project using the selected gcloud account. No token is written."""
import json, subprocess, time, urllib.request, urllib.error
from pathlib import Path
PROJECT='linekeeper-navy-20261205'
ACCOUNT='navyvibrance@gmail.com'
token=subprocess.check_output(['gcloud','auth','print-access-token','--account='+ACCOUNT],text=True).strip()
def api(method, url, body=None):
    data=None if body is None else json.dumps(body).encode()
    req=urllib.request.Request(url,data=data,method=method,headers={'Authorization':'Bearer '+token,'Content-Type':'application/json','x-goog-user-project':PROJECT})
    try:
        with urllib.request.urlopen(req, timeout=60) as r: return json.load(r) if r.status != 204 else {}
    except urllib.error.HTTPError as e:
        message=e.read().decode()
        if e.code==409: return {'exists':True}
        raise RuntimeError(f'{method} {url}: {e.code} {message}') from None
op=api('POST',f'https://firebase.googleapis.com/v1beta1/projects/{PROJECT}:addFirebase',{})
if op.get('name'):
    for _ in range(60):
        result=api('GET','https://firebase.googleapis.com/v1beta1/'+op['name'])
        if result.get('done'):
            if result.get('error'): raise RuntimeError(result['error'])
            break
        time.sleep(2)
for service in ['firestore.googleapis.com','identitytoolkit.googleapis.com','firebaserules.googleapis.com','firebasehosting.googleapis.com']:
    op=api('POST',f'https://serviceusage.googleapis.com/v1/projects/{PROJECT}/services/{service}:enable',{})
    print('Enabled',service,flush=True)
    time.sleep(2)
api('POST',f'https://firestore.googleapis.com/v1/projects/{PROJECT}/databases?databaseId=(default)',{'type':'FIRESTORE_NATIVE','locationId':'asia-south1'})

apps=api('GET',f'https://firebase.googleapis.com/v1beta1/projects/{PROJECT}/webApps').get('apps',[])
web=apps[0] if apps else api('POST',f'https://firebase.googleapis.com/v1beta1/projects/{PROJECT}/webApps',{'displayName':'Linekeeper Dashboard'})
if web.get('name','').startswith('operations/'):
    while True:
        r=api('GET','https://firebase.googleapis.com/v1beta1/'+web['name'])
        if r.get('done'):
            if r.get('error'): raise RuntimeError(r['error'])
            web=r['response']; break
        time.sleep(1)
sdk=api('GET',f'https://firebase.googleapis.com/v1beta1/projects/{PROJECT}/webApps/{web["appId"]}/config')
public={k:v for k,v in sdk.items() if k in ['authDomain','projectId','appId','messagingSenderId','storageBucket']}
Path('config/firebase.json').write_text(json.dumps(public,indent=2)+'\n')
local=Path('config/firebase.local.json')
if not local.exists():
    local.write_text(json.dumps({**public,'apiKey':sdk['apiKey']},indent=2)+'\n')
    local.chmod(0o600)
android=api('GET',f'https://firebase.googleapis.com/v1beta1/projects/{PROJECT}/androidApps').get('apps',[])
if not android:
    android=api('POST',f'https://firebase.googleapis.com/v1beta1/projects/{PROJECT}/androidApps',{'displayName':'Linekeeper Android','packageName':'com.navy.phoneagent'})
    while android.get('name','').startswith('operations/'):
        r=api('GET','https://firebase.googleapis.com/v1beta1/'+android['name'])
        if r.get('done'):
            if r.get('error'): raise RuntimeError(r['error'])
            android=r['response']; break
        time.sleep(1)
else: android=android[0]
Path('config/android-firebase.json').write_text(json.dumps({'appId':android['appId']},indent=2)+'\n')
api('POST',f'https://firebasehosting.googleapis.com/v1beta1/projects/{PROJECT}/sites?siteId={PROJECT}',{'type':'DEFAULT_SITE'})
Path('.firebaserc').write_text(json.dumps({'projects':{'default':PROJECT}},indent=2)+'\n')
try:
    api('POST',f'https://identitytoolkit.googleapis.com/v2/projects/{PROJECT}/identityPlatform:initializeAuth',{})
    api('PATCH',f'https://identitytoolkit.googleapis.com/admin/v2/projects/{PROJECT}/config?updateMask=signIn.email.enabled,signIn.email.passwordRequired',{'signIn':{'email':{'enabled':True,'passwordRequired':True}}})
    print('Email/password authentication enabled',flush=True)
except RuntimeError as e:
    print('Authentication setup needs Firebase Console:',e,flush=True)
print('Firebase ready:',PROJECT,flush=True)
