"""贴纸小票的配乐与音效。乐句编排来自 mgaudio 的 explainer 配方（MIT），音效落点全部取自样片自己的时间表。"""
import json
import sys

import mgaudio as mg
from mgaudio import filters as F, recipes, samples, sfx

Q, out = json.loads(sys.argv[1]), sys.argv[2]
*N, LEFT = Q.get('counts') or [7, 7, 6, 4, 2, 2]  # 每项支出和剩余各几枚硬币；换了账目由 open_audio 传进来
COINS, SHOWN = sum(N) + LEFT, LEFT if LEFT <= 12 else 0
m = recipes.explainer(duration=30, bpm=120, key='D', drop=Q['spend'][0], outro=Q['slam'], music_level=-20)
S = m.sfx
note = lambda t, i=0: m.form.chord_at(t)[i % len(m.form.chord_at(t))] + 12
hit = m.track('hit', group='sfx', level=-7)


def slap(at, gain=0, pan=0, seed=0):
    S(sfx.sticker_slap(seed=seed), at=at, gain=gain, pan=pan)
    hit.add(samples.hit('slapstick', vel=.85, rr=seed % 4, maxdur=.4), at=at, gain=gain - 7, pan=pan)


# 一、标题：杯子拍下，硬币一枚枚落格
S(sfx.swish(dur=.24, seed=1), at=.12, gain=-12, pan=.3)
slap(Q['hero'], -2, .3, 1)
for i, t in enumerate((Q['line1'], Q['line2'])):
    S(sfx.swish(dur=.26, seed=2 + i), at=t + .12, gain=-11, pan=-.3)
S(sfx.pen('marker', dur=.32, seed=4), at=Q['mark'] + .1, gain=-10, pan=-.1)
a, b = Q['slots']
for i in range(COINS):
    S(sfx.click('wood'), at=a + (b - a) * i / (COINS - 1), gain=-19 + 6 * i / (COINS - 1), pan=-.6 + .8 * (i % 14) / 13)
slap(Q['tag'], -5, .5, 5)
S(sfx.ding(note=note(Q['tag'], 2)), at=Q['tag'], gain=-13, pan=.4)
# 运镜
for k, (x, y) in enumerate((Q['toB'], Q['toC'], Q['toD'], Q['toE'])):
    S(sfx.whoosh(dur=y - x + .2, kind='swish', peak=.45, seed=20 + k), at=x + (y - x) * .42, gain=-7)
    S(sfx.paper('slide', dur=.3, seed=30 + k), at=x + (y - x) * .42, gain=-13)
# 二、拆开
for i, t in enumerate(Q['parts'][:len(N)]):
    p = [-.45, .45, -.45, .45, 0][i]
    slap(t, -4, p, 10 + i)
    S(sfx.blip(note=note(t, i), kind='sine'), at=t + .2, gain=-12, pan=p)
S(sfx.ding(note=note(Q['sum'], 1)), at=Q['sum'], gain=-12, pan=.4)
S(sfx.sticker_peel(dur=.22), at=Q['peel'], gain=-8)
for i in range(len(N)):
    S(sfx.click('soft'), at=Q['rows'] + .12 + i * .06, gain=-10, pan=.4)
# 三、一枚一枚花掉：每组一次翻面，越往后越轻，最后两枚亮起来
for g, t in enumerate(Q['spend'][:len(N)]):
    S(sfx.click('hard'), at=t, gain=-6, pan=-.2)
    for j in range(N[g]):
        S(sfx.tick('hi'), at=t + j * min(.06, .42 / N[g]), gain=-14 + j * .6, pan=-.5 + .1 * j)
    S(sfx.blip(note=note(t, g) - 12, kind='sine'), at=t, gain=-10, pan=.35)
for j in range(min(LEFT, 12)):
    S(sfx.coin(), at=Q['left'] + j * .09 + .4, gain=min(-3, -9 + 2 * j), pan=-.1)
S(sfx.ding(note=note(Q['left'], 2) + 12, dur=1.4), at=Q['left'], gain=-8)
# 四、排成图表
S(sfx.sticker_peel(dur=.2), at=Q['lift'] + .06, gain=-9)
for k, n in enumerate([*N, LEFT]):
    for j in range(n):
        S(sfx.click('wood'), at=Q['lift'] + .82 + k * .07 + j * .028, gain=-15, pan=-.4 + .1 * j)
S(sfx.pen('marker', dur=.6, seed=60), at=Q['ring'] + .1, gain=-7, pan=-.2)
S(sfx.pop('mouth', pitch=1.1), at=Q['ring'] + .5, gain=-10)
# 五、算一个月
S(sfx.sticker_peel(dur=.16), at=Q['pill'], gain=-7)
slap(Q['land'], -4, -.4, 40)
for t in (Q['times'], Q['equals']):
    S(sfx.pop('bubble'), at=t, gain=-9, pan=-.1)
a, b = Q['days']
for i in range(30):
    S(sfx.stamp('seal', seed=70 + i % 5) if i % 10 == 9 else sfx.click('switch'), at=a + (b - a) * (1 - (1 - i / 29) ** 1.5), gain=-14 + 5 * i / 29, pan=-.5 + .1 * (i % 10))
S(sfx.ding(note=note(b, 0) + 12), at=b, gain=-6)
# 六、拉远，结论拍在桌上
S(sfx.whoosh(dur=1.0, kind='air', direction=0, peak=.4, seed=90), at=Q['toEnd'][0] + .38, gain=-3)
S(sfx.riser(dur=.9, kind='hybrid', end='cut'), at=Q['slam'] - .1, gain=-11)
S(sfx.impact(kind='punch'), at=Q['slam'], gain=0)
S(sfx.boom(dur=1.3), at=Q['slam'], gain=-6)
slap(Q['slam'], 0, 0, 91)
for j in range(SHOWN):
    S(sfx.coin(), at=Q['slam'] + .38 + j * .13, gain=-7, pan=.45)
s = Q['slam']
m.group('music').automate('gain', [(0, 0), (Q['toEnd'][0] - .1, 0), (Q['toEnd'][0] + .2, -6), (s - .12, -6), (s - .1, -40), (s - .004, -40), (s, 0), (30, 0)])
m['sfx'].insert(lambda x: F.eq(x, [('hs', 2500, 1.5)]))
m.export(out, tp=-1.5, lufs=-15)
print(json.dumps(mg.hit_alignment(out, [Q['hero'], Q['parts'][0], Q['parts'][2], Q['spend'][0], Q['slam']]), default=str))
