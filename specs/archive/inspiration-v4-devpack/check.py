"""Offline document and fixture checks only. No production writes."""
from pathlib import Path
import csv,json,re,copy
p=Path(__file__).resolve().parent
def read(f):return json.loads((p/f).read_text(encoding='utf8'))
def require(ok,msg):
 if not ok: raise ValueError(msg)
s=next(p.glob('*v4.0.md')).read_text(encoding='utf8')
cat=read('catalog.json')
libs=cat['libraries']
ids=set()
require(len(set(l['id'] for l in libs))==len(libs)==34,'library count')
for l in libs:
 for e in l['entries']:
  key=e['id']
  require(key not in ids and key.startswith(l['id']+'-'),'id '+key)
  ids.add(key)
  require(len(l['facets'])==3 and set(e['selected'])==set(l['facets']),'facets')
  row='|'.join([key+' '+e['name'],*[e['selected'][f] for f in l['facets']],e['rule'],e['example']])
  require(row in s,key)
require(len(ids)==393 and len(cat['tasks'])==12,'count')
for t in cat['tasks']:require(t['ids'] and set(t['ids'])<=ids,'task refs')
for table,k,n in [('work','W',11),('acceptance','T',64)]:
 with (p/(table+'.csv')).open(encoding='utf-8-sig') as f:rows=list(csv.reader(f))[1:]
 require([r[0] for r in rows]==[k+str(i+1).zfill(2) for i in range(n)],k)
 for i,r in enumerate(rows):
  require('|'.join(r[:4 if k=='W' else 3]) in s,r[0])
  if k=='W' and r[2]!='无': require(set(r[2].split(','))<={x[0] for x in rows[:i]},'dependency')
print('PASS 34 libraries / 393 entries / 1179 values / 12 task references sets / 11 work items / 64 acceptance rows')
task,result=read('examples/task.json'),read('examples/result.json')
def validate(t,r):
 for key in ['taskId','sourceId','revision','schema','attempt']:require(r[key]==t[key],key)
 durations={i['id']:i['durationMs'] for i in t['inputs']}
 for f in t['focus']:require(0<=f['startMs']<f['endMs']<=durations[f['inputId']],'time')
 for e in r['evidence']:require(e['focusId'] in {f['id'] for f in t['focus']},'focus')
 for v in r['rules']:
  require(v['basis'] and set(v['basis'])<={e['id'] for e in r['evidence']},'basis')
  require(set(t['exclude'])<=set(v['exclude']),'exclude')
 require(set(t['targets'])=={o['target'] for o in r['outputs']},'target')
 for o in r['outputs']:require(o['ruleIds'] and set(o['ruleIds'])<={v['id'] for v in r['rules']},'rule')
validate(task,result)
for err in ('revision','time','basis','exclude','rule'):
 t,r=copy.deepcopy(task),copy.deepcopy(result)
 if err=='revision':r['revision']=1
 if err=='time':t['focus'][0]['endMs']=10001
 if err=='basis':r['rules'][0]['basis']=[]
 if err=='exclude':r['rules'][0]['exclude']=[]
 if err=='rule':r['outputs'][0]['ruleIds']=['ghost']
 try:validate(t,r)
 except ValueError as exc:require(str(exc)==err,'unexpected rejection')
 else:raise ValueError('accepted '+err)
# Model the receipt order only, without connecting to a service.
receipts={}
def submit(key,payload,current):
 if key in receipts:
  return 'replay' if receipts[key]==payload else 'conflict'
 if payload['revision']!=current:return 'stale'
 receipts[key]=copy.deepcopy(payload)
 return 'accepted'
require([submit('a',result,2),submit('a',result,3),submit('a',dict(result,summary='changed'),2),submit('b',result,3)]==['accepted','replay','conflict','stale'],'receipt')
print('PASS example pair, five negative fixtures and mock receipt replay/conflict/stale. Product tests NOT run.')
