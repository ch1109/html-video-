from gallery import *
from soundcheck import status
from tools import workbench_feedback as fb
from tools._fingerprint import file_sha256
status()
for key,*_ in films:
    p=artwork(key);cfg=load(p/'project.json');print(key,[(e['version'],(p/e['path']).stat().st_size,e['sha256']==file_sha256(p/e['path'])) for e in cfg['exports']]);assert len({e['version'] for e in cfg['exports']})==len(cfg['exports']);assert all(e['sha256']==file_sha256(p/e['path']) for e in cfg['exports'])
assert all(len(load(artwork(k)/'project.json')['exports'])>=2 and load(artwork(k)/'project.json')['status']=='awaiting_review' for k,*_ in films)
proof=build();import sheets
measured('gallery-browser',['node','scripts/v3/screen.mjs'])
