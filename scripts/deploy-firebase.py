"""Deploy owner-scoped rules, command index and static dashboard through official REST APIs.
Uses the user's selected gcloud account; access token is never persisted or printed.
"""
import json,subprocess,urllib.request,urllib.error,gzip,hashlib,time
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
PROJECT=json.loads(Path('.firebaserc').read_text())['projects']['default']
HOSTING=json.loads(Path('firebase.json').read_text())['hosting']
SITE=HOSTING.get('site',PROJECT)
runtime=Path('apps/dashboard/dist/firebase-config.json')
if not runtime.exists() or not json.loads(runtime.read_text()).get('apiKey'):
 raise SystemExit('Build with a local Firebase runtime configuration before deploying.')
TOKEN=subprocess.check_output(['gcloud','auth','print-access-token','--account=navyvibrance@gmail.com'],text=True).strip()
def api(method,url,data=None,raw=False):
 body=data if raw else None if data is None else json.dumps(data).encode()
 req=urllib.request.Request(url,data=body,method=method,headers={'Authorization':'Bearer '+TOKEN,'Content-Type':'application/octet-stream' if raw else 'application/json','x-goog-user-project':PROJECT})
 try:
  with urllib.request.urlopen(req,timeout=60) as r:
   text=r.read();return json.loads(text) if text else {}
 except urllib.error.HTTPError as e:
  raise RuntimeError(f'{method} {url}: {e.code} {e.read().decode()[:1500]}') from None
rules=api('POST',f'https://firebaserules.googleapis.com/v1/projects/{PROJECT}/rulesets',{'source':{'files':[{'name':'firestore.rules','content':Path('firebase/firestore.rules').read_text()}]}})
release={'name':f'projects/{PROJECT}/releases/cloud.firestore','rulesetName':rules['name']}
try: api('PATCH',f'https://firebaserules.googleapis.com/v1/{release["name"]}',{'release':release,'updateMask':'rulesetName'})
except RuntimeError as e:
 if '404' not in str(e):raise
 api('POST',f'https://firebaserules.googleapis.com/v1/projects/{PROJECT}/releases',release)
print('Deployed owner-scoped Firestore rules',flush=True)
for index in json.loads(Path('firebase/firestore.indexes.json').read_text())['indexes']:
 try:api('POST',f'https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/collectionGroups/{index["collectionGroup"]}/indexes',{'queryScope':index['queryScope'],'fields':index['fields']})
 except RuntimeError as e:
  if '409' not in str(e):raise
for o in json.loads(Path('firebase/firestore.indexes.json').read_text()).get('fieldOverrides',[]):
 try:api('PATCH',f'https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/collectionGroups/{o["collectionGroup"]}/fields/{o["fieldPath"]}?updateMask=indexConfig',{'indexConfig':{'indexes':[{'queryScope':i['queryScope'],'fields':[{'fieldPath':o['fieldPath'],'order':i['order']}]} for i in o['indexes']]}})
 except RuntimeError as e:
  if '409' not in str(e):raise
print('Command index requested',flush=True)
root=Path('apps/dashboard/dist');files={};uploads={}
for path in root.rglob('*'):
 if path.is_file():
  compressed=gzip.compress(path.read_bytes(),mtime=0);sha=hashlib.sha256(compressed).hexdigest()
  files['/'+path.relative_to(root).as_posix()]=sha;uploads[sha]=compressed
config=HOSTING
version=api('POST',f'https://firebasehosting.googleapis.com/v1beta1/sites/{SITE}/versions',{'config':{'rewrites':[{'glob':r['source'],'path':r['destination']} for r in config['rewrites']],'headers':[{'glob':r['source'],'headers':{h['key']:h['value'] for h in r['headers']}} for r in config['headers']]}})['name']
pop=api('POST',f'https://firebasehosting.googleapis.com/v1beta1/{version}:populateFiles',{'files':files})
def upload(sha):api('POST',pop['uploadUrl']+'/'+sha,uploads[sha],True)
with ThreadPoolExecutor(max_workers=3) as pool:list(pool.map(upload,pop.get('uploadRequiredHashes',[])))
api('PATCH',f'https://firebasehosting.googleapis.com/v1beta1/{version}?update_mask=status',{'status':'FINALIZED'})
r=api('POST',f'https://firebasehosting.googleapis.com/v1beta1/sites/{SITE}/releases?versionName={version}',{})
print('Deployed https://'+SITE+'.web.app',flush=True)
Path('artifacts/firebase-deployment.json').write_text(json.dumps({'url':'https://'+SITE+'.web.app','version':version,'release':r.get('name')},indent=2)+'\n')
