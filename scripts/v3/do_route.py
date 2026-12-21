from voice_films import *
key='route';shots=load(Q/'route-boards.json');p=artwork(key)
if not load(p/'project.json')['exports']:
    install(key,shots);render(key,'冷灰纸面上的信封和钴蓝流线串起六道工序，配音由本机合成。')
if len(load(p/'project.json')['exports'])==1:revise(key,3,dict(metric='车门合上   →   烤箱打开'),'用方向箭头标出两段声音的衔接。')