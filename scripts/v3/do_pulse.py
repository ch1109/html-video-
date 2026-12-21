from films import *
shots=[dict(title=s,frames=120,word='BEAT') for s in ['一声','回响','重拍','离心','余波','一拍之间']]
score('pulse','一拍之间','原作节拍驱动的红黑版画，圆环、声波与铅字交替，一分钟一百二十拍。',shots)
if len(load(artwork('pulse')/'project.json')['exports'])==1:revise('pulse',2,dict(word='PULSE'),'第三段铅字与末尾片名呼应，保留其他段落和鼓点。')
