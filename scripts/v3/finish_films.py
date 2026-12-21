from evidence_v3 import *
from soundcheck import status
from recover import recover
import importlib,traceback

def refine():
    p=artwork('route');cfg=load(p/'project.json')
    if cfg['status']=='awaiting_review' and len(cfg['exports'])==2:
        page('route',load(p/'plan/canvas-shots.json'));render('route','编辑逐个圈出夜班与城市，圈词、笔迹和交接随这句话分段推进。')
    for key in ('swarm','ledger','pulse','iris','route','tide'):
        if not (Q/(key+'.json')).exists():continue
        p=artwork(key);cfg=load(p/'project.json');print(key,cfg['status'],len(cfg['exports']),flush=True)
        if cfg['status']!='awaiting_review':continue
        try:
            cite(key)
            if len(cfg['exports'])==1 and key!='tide' and (Q/(key+'-interruption.log')).is_file():
                recover([key]);importlib.import_module('do_'+key)
        except Exception:traceback.print_exc()
    status()
