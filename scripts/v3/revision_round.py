from evidence_v3 import *
from recover import recover
import importlib,traceback
for key in ['route','ledger','swarm','iris','tide','pulse']:
    if not (Q/(key+'.json')).exists():continue
    p=artwork(key);cfg=load(p/'project.json');print(key,cfg['status'],len(cfg['exports']),flush=True)
    if cfg['status']!='awaiting_review':continue
    try:
        cite(key)
        if key in ('route','ledger','swarm','iris') and len(cfg['exports'])==1 and (Q/(key+'-interruption.log')).is_file():
            recover([key]);importlib.import_module('do_'+key)
    except Exception:traceback.print_exc()
control()