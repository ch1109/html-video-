from gallery import *
from tools._fingerprint import file_sha256
from soundcheck import status
p=artwork('ledger');cfg=load(p/'project.json');assert cfg['status']=='awaiting_review'
if len(cfg['exports'])==2:
    page('ledger',load(p/'plan/canvas-shots.json'));render('ledger','把整笔账拆成收款、扣材料、扣固定开销三个动作，再留时间看当天结余。')
