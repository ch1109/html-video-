from films import *
shots=[dict(title=s,frames=192,color='#47c7dd') for s in ['尘埃成结','结中生翼','振翅旋转','旋涡成星','归于夜空']]
score('swarm','万物成形','三千六百颗光点保持各自身份，从尘埃收束为结、蝶翼、旋涡和星球，最终回到夜空。',shots)
if len(load(artwork('swarm')/'project.json')['exports'])==1:revise('swarm',2,dict(color='#889af8'),'第三段的冷青光点转为蓝紫，突出蝶翼化作旋涡的瞬间。')