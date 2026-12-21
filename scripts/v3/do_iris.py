from films import *
shots=[dict(title=s,frames=180,line='光的刻度') for s in ['环形切削纹','镜圈归正','叶片呼吸','微光落版']]
score('iris','光的刻度','虚构镜头概念片。沿金属刻纹进入光圈，十一片叶片缓慢开合，再退到完整镜身。',shots)
if len(load(artwork('iris')/'project.json')['exports'])==1:revise('iris',3,dict(line='让光，慢一点。'),'最后六秒改为一句邀请，保留镜圈运动与音乐。')
