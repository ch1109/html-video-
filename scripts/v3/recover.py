from films import *
import traceback

def recover(keys):
    for key in keys:
        try:
            p=artwork(key);cfg=load(p/'project.json');v=cfg['exports'][-1]['version'];print(key,v,cfg['status'],flush=True)
            if cfg['status']!='awaiting_review':continue
            if not (Q/(key+'-'+v+'-proof.json')).exists():verify(key)
        except Exception:traceback.print_exc()
