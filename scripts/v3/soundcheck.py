from films import *
from tools._privacy import privacy_env

def extract():
    rows=[];parts=[]
    for key in ['ledger','route']:
        p=artwork(key);ts=load(p/'plan/audio-timestamps.json');cc=ts['contentCheck'];v,sr=sf.read(p/'inputs/voice-tts.wav');assert sr==48000
        for diff,span in zip(cc['diffs'],cc['diffTokenRanges']):
            idx=span[0];at=ts['tokens'][idx]['start'];start=max(0,at-1.35);end=min(len(v)/sr,at+1.65);line=next((x['text'] for x in load(p/'plan/voice-lines.json') if x['start']-.2<=at<=x['end']+.2),'');rows.append((key,round(sum(map(len,parts))/sr,2),round(at,2),line,diff['script'],diff['transcript']));parts.extend([v[int(start*sr):int(end*sr)],np.zeros(16800)])
    sf.write(Q/'listen.wav',np.concatenate(parts),48000);save(Q/'listen.json',rows);print('voice alerts',rows)
    (Q/'listen.md').write_text('# 转写差异复听\n\n[原声摘录](listen.wav) · 不含背景音乐，依次保留上下文。\n\n| 作品 | 摘录起点 | 原片位置 | 台词 | 脚本 | 转写 |\n|---|---:|---:|---|---|---|\n'+'\n'.join('| '+' | '.join(map(str,row))+' |' for row in rows)+'\n')

def status():
    for k in ['tide','iris','pulse','route','ledger','swarm']:
        if not (Q/(k+'.json')).exists():continue
        cfg=load(artwork(k)/'project.json');e=cfg['exports'];print(k,cfg['status'],len(e),e[-1]['render'].get('segments') if e else '',(Q/(k+'-interruption.log')).exists());report=artwork(k)/'checks/output.json'
        if report.is_file():print([(x['name'],x['state'],str(x['value'])[:100]) for x in load(report)['checks'] if x['name']=='loudness' or x['state']=='needs-review'])
    if (Q/'control.json').exists():print('control',load(Q/'control.json'))
if __name__=='__main__':status();extract()