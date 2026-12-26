#!/usr/bin/env python3
"""把领域现状写成能直接发出去的任务书，并生成总任务表。只读灵感库数据，只写本目录。

用法（在仓库根目录）：.venv/bin/python specs/S38-outsourcing/build.py
产出：3-fields.md 里的现状表（标记之间）、tasks.csv、send/ 里的任务书。数据变了就重跑一次再发。
"""
from __future__ import annotations

import csv
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT))
from tools import look_library as lib, look_pages as pages, look_taxonomy as tax, look_traits as traits  # noqa: E402

# 波次、核心词条预计数、用户来找什么、待检验的维度、专门要解决的问题、统一样例题目
FIELDS = {
    "02": (4, "35–50", "信息多的时候怎么排得清楚又好看；想要某种海报感；一组数据该用哪种图", "版面骨架、设计流派、读图任务、载体、识别系统", "“平面设计”“信息图”“品牌图形”性质不同：一个是样子，一个是读图任务，一个是整套系统。判断要不要分三个入口，不要硬凑成一套维度", "同一份内容（标题、三条信息、一张图、一个数字）换不同版式"),
    "03": (3, "25–35", "主体放哪；画面太满或太空；横版改竖版怎么摆", "视线路径、主体位置、空间层次、留白、多画面关系、画幅适配", "现有“网格”与平面设计的网格重叠；“俯拍平铺”与摄影的“正顶俯拍”重叠", "同一个场景、同一组物件，只换摆法；每张附一张标出视线和主体的示意"),
    "04": (4, "30–40", "标题用什么感觉的字；中英文怎么配；重点字怎么突出", "文字的任务、字体气质、强调手段、排布方式、读屏条件", "“字幕”“花字”在本领域和“视频包装”里各有一份。静止时字长什么样归这里，字怎么动归“动效”，字幕条承担什么功能归“包装”，要验证这条线分不分得开", "同一句长中文、同一句中英混排、同一组数字，换字体和排布"),
    "05": (3, "30–45", "想要某种颜色感觉；怎么配不脏；想要纸、玻璃、金属的手感", "配色关系、颜色承担的作用、表面质感", "颜色和材质是两件事，判断要不要做成两套可以同时选的维度。和“灯光调色”（后期怎么调）、“三维”（渲染材质）、“图片风格”（笔触颗粒）分清", "同一个静物，一组只换配色，一组只换表面"),
    "06": (5, "30–40", "产品怎么拆开看；做个小沙盘；场景里放什么能说明人物", "造型方式、材质表现、空间展示方式、场景叙事作用", "“场景与美术指导”现在没有自己的内容，只借用了别处的个别样例，而且它说的是现场布置，和建模渲染差别很大，判断是否该独立。静态渲染的观感已归“图片风格”", "同一个产品和同一间屋子，换造型、材质、展示方式"),
    "07": (2, "50–70", "元素怎么进来、怎么强调、怎么退场；想要弹、沉、丝滑的感觉；界面怎么给反馈", "动的是什么、怎么变、快慢曲线、几个元素怎么配合、什么触发、整体手感", "内容最多，且单个动作、整片手感、界面交互三类混在一起。已有一份动作特征词典（方向、快慢等），先检验它够不够用，不要另起一套", "同一行字、同一个图标、同一张卡片，换动作；界面类用同一个小任务"),
    "08": (5, "25–40", "不想拍真人，用什么方式演；角色怎么走、怎么说话才自然", "制作方式（逐帧、定格、剪纸、骨骼等）、表演原则、动作阶段", "领域名叫“动画艺术与表现形式”，现在的 10 个条目却全是角色表演，制作方式几乎空白，有几条散在“动态设计风格”里。先定清楚这个领域到底收什么", "同一个角色完成同一个动作：发现、拿起、放下"),
    "09": (1, "35–45", "两段怎么接才顺；我这两段素材能不能用；想要一个不俗的转场", "靠什么接上（形状、方向、颜色、动作、声音、遮挡）、画面怎么换过去、素材要满足什么、用多久、起什么叙事作用", "91 条里 60 条来自同一个开源合集，名字多、作用相近。要判断哪些只是参数不同，哪些真的不一样。直接切、靠剪点接的归“剪辑”", "同一组前后画面（两张静图、两段同向移动、两段反向移动）"),
    "10": (3, "30–45", "画面里加雾、光、雨；把东西去掉；做旧、故障效果", "处理任务、作用在哪一层、模拟什么现象、什么成像介质", "现有 34 条里有不少是“云海日出”“锦鲤池”这样的整幅景色，不是对画面做的处理。先逐条判断该留还是该移走，否则会按“处理前后”去补一堆用不上的图", "同一张实拍质感的底图，处理前和处理后各一张"),
    "11": (2, "45–60", "拍得有压迫感；镜头怎么动才有理由；两个人说话怎么拍", "景别、角度、焦段与景深、机位怎么动、为什么动、人物站位与机位覆盖", "“分镜与现场调度”没有自己的内容，只借用了别处的样例。分清机位动、焦点动、主体动。静态构图归“构图”，剪点归“剪辑”", "同一个房间、同一个人、同一张桌子，只换机位或运动"),
    "12": (3, "35–45", "想要电影感；人脸怎么打光；几个镜头颜色对不上", "光从哪来、光硬还是软、明暗比例、光的理由、调色目标、修正任务", "“调色”在灯光和调色两个库里各有一份。现场打的光和后期调的色要分开；修正（对齐）和风格化（做味道）也要分开", "同一张脸、同一个静物、同一机位，只换光；同一镜头只换调色"),
    "13": (2, "35–50", "什么时候切；怎么剪得紧；怎么留白；声音先进还是画面先进", "凭什么切、两段素材的关系、时间怎么处理、声画谁先、快慢走向", "“节奏剪辑”和“节奏设计”重叠。看得见的画面过渡归“转场”。每个词必须能说出切在哪、凭什么", "同一组素材剪两版，只移动切点"),
    "14": (4, "35–45", "片头怎么做；人名条、地图、进度怎么放；一套栏目怎么统一", "部件的功能、出现在哪、什么时候更新、节目类型", "一条内容既是部件又是动效又是字体，按功能收，不按样子收。和“字体”“信息图”“动效”的分工要写成可判断的规则", "同一期节目的五个部件：片头、章节、人名、数据、片尾"),
    "15": (4, "25–35", "整条片子什么调子；想做成某种节目；一支片怎么从头到尾统一", "节目形态、靠什么统一、怎么分段、信息密度", "行业、平台、时长不能当风格。“动态设计风格”里有些其实是整片风格。每个词都要能举出两件真实作品，举不出就不收", "同一份 60 秒脚本的开头、中段、结尾三个画面"),
    "16": (5, "25–35", "用代码能做出什么画面；数据、声音怎么变成图形", "生成规则、靠什么驱动、怎么渲染、能控制到什么程度", "这个领域现在没有自己的库，内容散在动效、特效、图片风格，另有 70 条技术索引。先判断它是独立内容，还是把别处的内容按“怎么生成”再排一遍的入口", "同一种规则，改三档参数，看样子怎么变"),
    "17": (4, "50–70", "配什么音乐；这个动作该是什么声；人声盖不住背景；口播什么语气", "声音是什么、起什么作用、时间上怎么走、和画面怎么对、要解决的问题", "音乐、音效、人声、修音是四种不同的需求，判断维度是否要分开。不能照搬图片的看图特征。音乐流派名字多，用户多半说的是感觉", "同一段 8 秒画面换声音；同一句话换说法；同一段录音处理前后"),
    "18": (1, "40–55", "开头怎么抓人；内容怎么排；同一件事换个讲法；不知道拍什么", "信息先后、靠什么推着人往下看、怎么证明、每句话的任务、选题从哪来", "只有叙事结构有内容，脚本和选题一条都没有。选题、结构、措辞是三层，同一条片子会同时用到，要能一起选。没有画面，证明方法和其他领域完全不同", "同一组事实写成两种讲法，事实不增不减"),
}
SIZE = {"小": "一个对话窗口能做完", "中": "两到四个窗口", "大": "五个窗口以上，要分批"}


def load() -> dict:
    cat, place = json.loads((ROOT / "library/catalog/2.1.json").read_text("utf-8")), defaultdict(list)
    for a in lib.load_all(ROOT).values():
        if a["kind"] != "tech":
            place[tax.place(ROOT, a)["lib"]].append((a, tax.place(ROOT, a)["sub"]))
    links = defaultdict(set)
    for x in (ROOT / "library/catalog/links.txt").read_text("utf-8").splitlines():
        p = x.split()
        if len(p) > 2 and not x.startswith("#"):
            links[p[0]].add((p[1], p[2]))
    fields = json.loads((ROOT / "library/taxonomy.json").read_text("utf-8"))["fields"]
    return {"libs": {x["id"]: x for x in cat["libraries"]}, "entries": cat["entries"], "place": place, "links": links, "fields": {f["id"]: f for f in fields}, "tax": tax.libs(ROOT)}


def entry_state(d: dict, eid: str) -> str:
    roles = {r for _, r in d["links"].get(eid, ())}
    return "有示范" if "demo" in roles else "只有相近" if roles else "没有样例"


def stats(d: dict, fid: str) -> dict:
    libs = d["fields"][fid]["libs"]
    ents = [e for e in d["entries"] if e["lib"] in libs]
    return {"assets": sum(len(d["place"][k]) for k in libs), "entries": len(ents), **Counter(entry_state(d, e["id"]) for e in ents)}


def named(d: dict, text: str) -> str:
    """把库代号换成名字，对方看不懂 V03 这种写法。"""
    return re.sub(r"[A-Z]\d{2}(?!-)", lambda m: f"“{d['tax'][m[0]]['name']}”" if m[0] in d["tax"] else m[0], text)


def packet(d: dict, fid: str) -> str:
    """这个领域现在有什么。对方看不到仓库，全部写在任务书里。"""
    out = []
    if not d["fields"][fid]["libs"]:
        out.append("这个领域现在没有自己的专业库。下面是散在别处、和“用代码生成”最相关的内容，供你判断：\n")
        pick = [(k, {"M02": ("生成", "流体", "实验"), "M04": ("着色器",), "M01": ("粒子", "声音驱动")}[k]) for k in ("M02", "M04", "M01")]
        for k, subs in pick:
            out += [f"- {a['id']} {a['name']}（现在在“{d['tax'][k]['name']} / {s}”）：{lib.line(a)}" for a, s in d["place"][k] if s in subs]
        tech = [a for a in lib.load_all(ROOT).values() if a["kind"] == "tech"]
        out.append("\n技术索引（只说明有哪些工具，不是分类词条）：" + "、".join(a["name"] for a in tech))
        return "\n".join(out)
    for k in d["fields"][fid]["libs"]:
        x, t = d["libs"][k], d["tax"][k]
        out += [f"### {k} {t['name']}", f"- 现有子类：{'、'.join(t['subs'])}", f"- 旧边界说明：{named(d, x.get('boundary') or '无')}", "- 旧的筛选项（草案，没有验证过）：" + "；".join(f"{f['name']}（{'、'.join(f['values'])}）" for f in x["facets"])]
        out.append("- 做法条目（名称是草案，编号不能改）：")
        out += [f"  - {e['id']} {e['name']}：{e['rule']}。[{entry_state(d, e['id'])}]" for e in d["entries"] if e["lib"] == k]
        rows = d["place"][k]
        out.append(f"- 现有内容 {len(rows)} 条：" if rows else "- 现有内容：0 条")
        out += [f"  - {a['id']} {a['name']}（子类：{s or '没填'}）：{lib.line(a)}" for a, s in sorted(rows, key=lambda r: r[0]["id"])]
        out.append("")
    if fid == "07":
        out.append("### 已有的动作特征词典\n")
        out += [f"- {x['name']}：" + "；".join(f"{v['name']}（{v['say']}）" for v in x["values"]) for x in traits.words(ROOT)["motion"]["dims"]]
    return "\n".join(out)


def write_send(d: dict) -> None:
    kit = HERE / "kit"
    common, tail = (kit / "0-common.md").read_text("utf-8").strip(), (kit / "9-finish.md").read_text("utf-8").strip()
    every = "、".join(f["name"] for f in d["fields"].values())
    for fid, (wave, size, ask, dims, issue, sample) in FIELDS.items():
        name = d["fields"][fid]["name"]
        body = (kit / "1-field-research.md").read_text("utf-8").strip()
        for k, v in {"{任务}": f"F{fid}-1", "{领域}": name, "{问法}": ask, "{维度}": dims, "{难题}": issue, "{样例}": sample, "{全部领域}": every, "{现状}": packet(d, fid)}.items():
            body = body.replace(k, v)
        (HERE / "send" / f"F{fid}-1_{name}_领域研究.md").write_text(f"{common}\n\n{body}\n\n{tail.replace('{任务}', f'F{fid}-1')}\n", "utf-8")
    done = {i for i, p in pages.load_all(ROOT).items() if p.get("story")}
    rows = sorted((a for a, _ in d["place"]["D03"] if a["id"] not in done), key=lambda a: a["id"])
    parts = [rows[:4], rows[4:16], rows[16:]]
    for n, part in enumerate(parts, 1):
        info = []
        for a in part:
            s = a.get("spec") or {}
            info.append(f"### {a['id']} {a['name']}\n- 一句话：{s.get('oneLine') or lib.line(a)}\n- 识别特征：{'；'.join(s.get('core') or [])}\n- 容易做错：{'；'.join(s.get('mistakes') or [])}\n- 不适合：{'；'.join(s.get('unfit') or [])}")
        body = (kit / "2-story.md").read_text("utf-8").strip().replace("{任务}", f"T10-{n}").replace("{条目}", "\n\n".join(info)).replace("{数量}", str(len(part)))
        (HERE / "send" / f"T10-{n}_同一件事两种讲法_{len(part)}条.md").write_text(f"{common}\n\n{body}\n\n{tail.replace('{任务}', f'T10-{n}')}\n", "utf-8")


HEAD = ["编号", "方向", "领域或看法", "任务", "优先级", "波次", "状态", "已有成果", "要补什么", "输入资料", "交付物与格式", "存放位置", "规模", "前置", "可并行", "适合谁做", "验收与返工", "需要你决定"]


def table(d: dict) -> list[list[str]]:
    rows = []
    for fid, (wave, size, *_rest) in sorted(FIELDS.items(), key=lambda x: (x[1][0], x[0])):
        f, s = d["fields"][fid], stats(d, fid)
        have = f"内容 {s['assets']} 条；做法条目 {s['entries']} 个，其中有示范 {s.get('有示范', 0)}、只有相近 {s.get('只有相近', 0)}、没有样例 {s.get('没有样例', 0)}"
        pri, base = "高" if wave <= 2 else "中" if wave <= 4 else "低", f"生产目录/任务/F{fid}_{f['name']}/"
        rows += [
            [f"F{fid}-1", "分类", f["name"], "领域研究：边界、维度、小类、12–20 个锚点词", pri, str(wave), "尚未开始", have, "分类方案和依据", f"send/F{fid}-1（已写好）", "研究.json、说明.md", base + "1/交付/", "中", "波次 2 起要等波次 1 总结", "同一波次内可以", "能上网查资料的模型", "见 6 号文件“领域研究”验收表；锚点词有一个来源是编的，整份退回", "分类方案，逐个领域确认"],
            [f"F{fid}-2", "分类", f["name"], f"词条考据，补到 {size} 个", pri, str(wave), "尚未开始", "锚点词", "其余词条的特征、易混、来源", "确认过的方案", "条目.json（同词条考据格式）", base + "2/交付/", "大", f"F{fid}-1 确认；M2", "按小类拆开并行", "能上网查资料的模型", "每批抽 20% 逐个打开来源；说不出和最像的词差在哪就退回", "合并、移走的清单"],
            [f"F{fid}-3", "分类", f["name"], f"现有内容重新归类（{s['assets']} 条内容、{s['entries']} 个条目）", pri, str(wave), "尚未开始", "旧子类", "每条归哪、凭什么、拿不准的单列", "确认过的方案、内容清单和画面", "归类.json", base + "3/交付/", "小" if s["assets"] < 40 else "中", f"F{fid}-2 至少做完锚点小类；M2", "两个模型各做一份，互不看", "能看图、看视频的模型，两个不同的", "两份一致率不到 80% 先改规则，不改答案", "两份不一致、且我也拿不准的"],
            [f"F{fid}-4", "分类", f["name"], "补缺失内容和样例", pri, str(wave), "尚未开始", "现有样例", "没有样例的词条，先补核心的", "归类结果、缺口清单", "按对应看法的交付格式", base + "4/交付/", "大", f"F{fid}-3；对应看法的试做合格", "可以", "按素材类型选", "见 4 号文件对应看法", "补多少条为止"],
            [f"F{fid}-5", "分类", f["name"], "找得到、分得清的盲测", pri, str(wave), "尚未开始", "无", "20 句大白话、10 组易混辨认", "只给领域说明，不给方案", "盲测.json", base + "5/交付/", "小", "题目在 F-2 之前写好，F-3 之后跑", "可以", "没参与过该领域的模型", "前五条命中 16/20；易混辨认对 8/10", "没达标时先上线还是先改"],
        ]
    rows += list(csv.reader((HERE / "tasks-fixed.csv").read_text("utf-8").splitlines()))
    return rows


def main() -> None:
    d = load()
    write_send(d)
    rows = table(d)
    assert all(len(r) == len(HEAD) for r in rows), [r[0] for r in rows if len(r) != len(HEAD)]
    assert len({r[0] for r in rows}) == len(rows)
    with (HERE / "tasks.csv").open("w", encoding="utf-8-sig", newline="") as f:
        csv.writer(f).writerows([HEAD, *rows])
    lines = ["| 领域 | 现有内容 | 做法条目 | 有示范 | 只有相近 | 没有样例 | 波次 | 核心词条预计 |", "|---|---|---|---|---|---|---|---|"]
    for fid, x in FIELDS.items():
        s = stats(d, fid)
        lines.append(f"| {fid} {d['fields'][fid]['name']} | {s['assets']} | {s['entries']} | {s.get('有示范', 0)} | {s.get('只有相近', 0)} | {s.get('没有样例', 0)} | {x[0]} | {x[1]} |")
    lines += ["", "| 领域 | 用户来找什么 | 待检验的维度（不是结论） | 专门要解决的问题 | 统一样例题目 |", "|---|---|---|---|---|"]
    lines += [f"| {fid} {d['fields'][fid]['name']} | {x[2]} | {x[3]} | {x[4]} | {x[5]} |" for fid, x in FIELDS.items()]
    doc = HERE / "3-fields.md"
    a, rest = doc.read_text("utf-8").split("<!-- 现状开始 -->")
    doc.write_text(f"{a}<!-- 现状开始 -->\n" + "\n".join(lines) + "\n<!-- 现状结束 -->" + rest.split("<!-- 现状结束 -->")[1], "utf-8")
    print(len(rows), Counter(r[6] for r in rows), len(list((HERE / "send").glob("*.md"))))


if __name__ == "__main__":
    main()
