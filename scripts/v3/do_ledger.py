from voice_films import *
key='ledger';shots=load(Q/'ledger-boards.json');p=artwork(key)
if not load(p/'project.json')['exports']:
    install(key,shots);render(key,'从一百杯咖啡的收入算到收支平衡，配音由本机合成。')
if len(load(p/'project.json')['exports'])==1:revise(key,9,dict(formula='每天 300 元  ÷  每杯 4 元'),'提前给出收支平衡的除式，让观众在揭晓前有时间心算。')