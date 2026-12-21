from session import *
keys=['tide','pulse','iris','swarm','ledger','route']
for key in keys:
    if not (Q/(key+'.json')).exists():continue
    t=load(Q/(key+'.json'));p=Path('projects')/t['projectId'];cfg=load(p/'project.json');print(key,p.name,cfg['status'],[(e['version'],e['render']['wallSec'],e['render'].get('segments',{}).get('reused')) for e in cfg.get('exports',[])])
    for f in sorted(Q.glob(key+'-v*-review.log')):
        d=load(f)['metrics']['result'];print(f.name,[(k,d.get(k)) for k in ('version','verdict','errors','warnings','timelineMatched')])
    if (Q/(key+'-interruption.log')).exists():print((Q/(key+'-interruption.log')).read_text()[-1000:])
    if (Q/(key+'-align.log')).exists():
        m=json.JSONDecoder().raw_decode((Q/(key+'-align.log')).read_text())[0]['metrics'];print({k:str(v)[:660] for k,v in m.items() if 'diff' in k.lower() or 'content' in k.lower() or 'transcript' in k.lower()});print(m.keys())
    if (p/'checks/output.json').is_file():print('check',[(x['name'],str(x['value'])[:80]) for x in load(p/'checks/output.json')['checks'] if x['state'] not in ('pass','not-applicable','na')][:5])
