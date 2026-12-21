from session import *
from tools.prepare_local import prepare
import tempfile,shutil

def go():
    with tempfile.TemporaryDirectory(dir=Q) as tmp:
        p=Path(tmp).resolve();src=p/'sample.mp4';shutil.copyfile(Q/'speech.mp4',src);rows=[]
        for kind in ['thumbnail','rgba','voice']:
            def run():
                t=time.perf_counter();v=prepare(p,src,kind,attribution='原创试拍');return v,round(time.perf_counter()-t,5)
            a,first=run();b,repeat=run();assert not a['cacheHit'] and b['cacheHit'] and a['hash']==b['hash']
            Path(b['path']).write_bytes(b'corrupt');fresh,_=run();assert not fresh['cacheHit'] and fresh['hash']==b['hash'];rows.append(dict(kind=kind,cold=first,warm=repeat))
        duplicate=p/'duplicate.mp4';shutil.copyfile(src,duplicate);assert len(prepare(p,duplicate,'thumbnail')['sources'])==2
        assert not prepare(p,duplicate,'thumbnail',width=488)['cacheHit'];save(Q/'material.json',rows);print(rows)
