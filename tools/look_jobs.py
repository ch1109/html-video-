"""派给外部模型的内容任务（S35、S36）：找作品、做专题、查开源项目、做样片、写详情页、词条考据、标特征。

词条和组合案例的补图走原来的“图片风格补图”，由 `next_pictures` 从考据结果写出任务。

派出、总表、返工、审核页的外壳在 `tools/look_intake.py`，这里管每种任务自己的事：写任务单、查交付、入库、撤回。

- 任务从缺口来：`look_slots.gaps` 排好先后，`next_batch` 取前几条写进 `library/production/queue.json`。
- 交付一律当数据。文字里夹带代码或指令就停下；代码先查写法，再断网运行。
- 入库前给要动的文件拍底，撤回时照底还原；入库后又被改过的不硬撤，写明原因。
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import subprocess
from collections import Counter
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any, Callable

from tools import look_atlas as atlas, look_front as front, look_library as lib, look_media as media, look_pages as pages, look_samples as smp, look_slots as slots, look_taxonomy as tax, look_traits as traits, look_works as works, open_source as osrc
from tools._privacy import privacy_env
from tools.look_prompts import VAGUE

ROOT = Path(__file__).resolve().parents[1]
AG, GEM = "Antigravity", "Gemini"
# pack：一个窗口连做几个。form：标明走这里，不走图片和 HTML 那一套
TYPES = {
    "works": {"name": "找真实作品", "form": "works", "who": AG, "pack": 2},
    "topic": {"name": "做专题", "form": "topic", "who": AG, "pack": 1},
    "source": {"name": "查开源项目", "form": "source", "who": AG, "pack": 2},
    "sample": {"name": "做实际应用样片", "form": "sample", "who": AG, "pack": 2},
    "page": {"name": "写详情页", "form": "page", "who": GEM, "pack": 3},
    "term": {"name": "词条考据", "form": "term", "who": AG, "pack": 2},
    "mark": {"name": "给图标特征", "form": "mark", "who": GEM, "pack": 2},
}
STEPS = {
    "works": "找作品：先搜，再逐个打开看完整片。边看边暂停，记下起止秒和画面里真的出现了什么。每段截两张小图。没有打开看过的不写，找不满就少交。",
    "topic": "做专题：先看够作品，再写规律。每条规律都要指到某件作品的第几秒，并找一个不成立的例子。",
    "source": "查开源项目：先看授权和安装脚本，再决定要不要运行。授权看不明白就写“不明”，不猜。",
    "sample": "做样片：先看懂样片套件里的示例，写完用「预览.py」在横版、竖版各看一遍，再换长文案和短文案看。",
    "page": "写详情页：先看「参考」里的画面和任务里给的资料，再写。只写看得见、说得准的，不写放到哪条都成立的话。",
    "term": "词条考据：先打开来源读完，再下结论。每个词先问“遮住名字只看画面，能不能和最像的那个分出来”，分不出就写别名或变体。没有打开过的网页不写进来源。",
    "mark": "标特征：一张一张打开看，只选一种，写出画面里凭什么这样选。",
}
TRIAL = 2  # 新类型先试两个，有一个合格了才放量
FROZEN = ("S207", "S201", "S196", "S211", "S213")  # 规格和样片不动的几条
SHOT_MAX, CODE_MAX, ASSET_MAX = 1_500_000, 200_000, 3_000_000
LICENCE_STATE = {"MIT": "clear", "Apache-2.0": "clear", "BSD": "clear", "CC0-1.0": "clear", "OFL-1.1": "clear", "CC-BY-4.0": "credit", "CC-BY-SA": "terms", "MPL-2.0": "terms", "GPL": "terms", "AGPL-3.0": "terms", "CC-BY-NC": "noncommercial"}
KIND, RIGHT, PART, DIM = ({v: k for k, v in d.items()} for d in (works.KINDS, osrc.RIGHTS, osrc.PARTS, lib.DIMS))
ANSWER = {v: k for k, v in front.ASKS.items()}


def _bad(text: str) -> lib.LookError:
    return lib.LookError("INVALID_INPUT", text, 400)


# ---------------------------------------------------------------- 缺口变成任务

def queue(root: Path) -> dict[str, Any]:
    d = lib.read_json(lib.base(root) / "production/queue.json", {}) or {}
    return {"batches": d.get("batches") or {}, "tasks": d.get("tasks") or []}


def leads(root: Path) -> dict[str, Any]:
    return lib.read_json(lib.base(root) / "production/leads.json", {}) or {}


def _wants(root: Path, kind: str) -> list[dict[str, Any]]:
    """这种任务现在该做哪些，按先后排好。"""
    if kind == "topic":
        return [{"target": d["id"], "name": d["title"]} for d in front.shipped(root) if not d.get("retired") and front.lack(front.load(root, d["id"]))]
    if kind == "source":
        return [{"target": x["id"], "name": x["name"]} for x in leads(root).get("sources") or []]
    if kind == "term":  # 同一小类放在一起考据，才分得清谁和谁是一回事。先试一个边界清楚的、一个最容易写虚的
        d, first = atlas.load(root), {"B01": 0, "J02": 1}
        order = {s["id"]: (first.get(s["id"], 2), n) for n, s in enumerate(d["subs"])}
        return [{"target": t["id"], "name": t["name"], "sub": t["sub"]} for t in sorted((t for t in d["terms"] if t["state"] == "raw"), key=lambda t: order[t["sub"]])]
    if kind == "mark":
        w, have = traits.words(root).get("image") or {}, traits.feel(root)
        return [{"target": i, "name": lib.get(root, i)["name"]} for i in w.get("items") or {} if not have.get(i, {}).get("shape") and _same_topic(root, i)]
    own, out = lib.samples(root), []
    for g in slots.gaps(root, need=kind):
        if kind == "sample" and (g["id"] in FROZEN or g["lib"][:1] in ("A", "X") or g["kind"] == "style" and g["id"] in own):
            continue  # 声音和案例没有画面可演；已有样片的风格要改规格，由本方处理
        if g["id"] not in {x["target"] for x in out}:
            out.append({"target": g["id"], "name": g["name"]})
    return out


def _same_topic(root: Path, aid: str) -> Path | None:
    """这件作品的同题图（小车站）。标特征、比较画法都只看它。"""
    x = next((x for x in media.view(root, aid) if x["type"] == "image" and x.get("subject") == traits.words(root)["image"]["subject"] and not x["missing"]), None)
    return Path(root) / x["url"].removeprefix("/files/").split("?")[0] if x else None


def _packs(kind: str, rows: list[dict[str, Any]], count: int) -> list[list[dict[str, Any]]]:
    if kind != "term":
        each = {"topic": 1, "sample": 1, "source": 1, "mark": 24}.get(kind, 2)
        return [rows[i:i + each] for i in range(0, min(len(rows), count * each), each)]
    by: dict[str, list[dict[str, Any]]] = {}
    for x in rows:
        by.setdefault(x["sub"], []).append(x)
    parts = []
    for v in by.values():  # 一个任务最多 15 个词，多的平均分
        n = -(-len(v) // 15)
        size = -(-len(v) // n)
        parts.append([v[i:i + size] for i in range(0, len(v), size)])
    if count <= TRIAL:  # 试产时每个小类只取第一份，好同时看到两种难度
        return [p[0] for p in parts][:count]
    out: list[list[dict[str, Any]]] = []
    for x in (x for p in parts for x in p):  # 同一大类里零碎的小类拼在一起，少开几个任务
        if out and out[-1][0]["sub"][0] == x[0]["sub"][0] and len(out[-1]) + len(x) <= 15:
            out[-1] += x
        else:
            out.append(list(x))
    return out[:count]


def next_batch(root: Path, kind: str, count: int, state: dict[str, Any]) -> str:
    """取最该补的几条，写成下一批。还没试产通过的类型一次最多两个任务。"""
    from tools import look_intake as intake
    if kind not in TYPES:
        raise _bad(f"任务只有这几种：{'、'.join(TYPES)}")
    mine = [t for t in intake.plan(root)["tasks"] if t["type"] == kind]
    done = {t["id"] for t in mine if (state.get(t["id"]) or {}).get("state") in ("accepted", "partial")}
    if not done:
        if mine:
            raise lib.LookError("TRIAL_FIRST", f"「{TYPES[kind]['name']}」还在试产：{'、'.join(t['id'] for t in mine)}。有一个合格了再派新的", 409)
        count = min(count, TRIAL)
    busy = {x["target"] for t in mine if t["id"] not in done or kind in ("source", "sample", "page", "mark") for x in t["items"]}
    rows = [x for x in _wants(root, kind) if x["target"] not in busy]
    packs = _packs(kind, rows, count)
    names = {s["id"]: s["name"] for s in atlas.load(root).get("subs") or []}
    if not packs:
        raise lib.LookError("NOTHING_LEFT", f"「{TYPES[kind]['name']}」现在没有要补的", 404)
    q = queue(root)
    n = str(max(map(int, intake.plan(root)["batches"])) + 1)
    q["batches"][n] = {"name": TYPES[kind]["name"] + ("" if done else "（试产）"), "priority": "高", "open": True}
    for i, items in enumerate(packs, 1):
        q["tasks"].append({"id": f"G{n}{i:02}", "batch": int(n), "type": kind, "lib": "", "title": re.sub(r"[\\/:*?\"<>|\s]+", " ", "、".join(dict.fromkeys(names[x["sub"]] for x in items)) if kind == "term" else f"造型 {len(items)} 张" if kind == "mark" else "、".join(x["name"] for x in items)).strip()[:40], "goal": GOAL[kind], "items": items, "who": TYPES[kind]["who"]})
    lib._cache._atomic_write_json(lib.base(root) / "production/queue.json", q)
    return n


GOAL = {
    "works": "找到真实作品里用到这个做法的几秒，让人看到它在成片里是什么样",
    "topic": "看一批近期的好作品，写出有画面依据的共同规律、反例，以及换成自己的题材怎么做",
    "source": "找到能拿来用的开源项目，查清授权，跑起来看过，写明哪一部分值得改造",
    "sample": "把这个做法放进一个真实的画面里，做成可以换文案、横竖都能用的样片",
    "page": "把这一条写到新手能看懂、能照着做，并且知道它和相近做法差在哪",
    "term": "判断每个词站不站得住，写出看得见的特征、最像的是谁、差在哪，附上真的读过的来源",
    "mark": "看图判断每张画的造型属于哪一种，让用户能按造型找到它",
}


# ---------------------------------------------------------------- 任务单

def _about(root: Path, a: dict[str, Any]) -> list[str]:
    """把库里已有的说明给对方，免得它重新猜。"""
    s = a.get("spec") or {}
    rows = [("一句话", s.get("oneLine") or lib.line(a)), ("通俗说明", s.get("plain")), ("识别特征", s.get("core")), ("为什么用它", s.get("why") or s.get("principle")), ("常见叫法", [*(s.get("aliases") or []), (s.get("en") or {}).get("name")]), ("最容易做错", s.get("mistakes")), ("不适合", s.get("unfit"))]
    out = []
    for k, v in rows:
        v = "；".join(str(x) for x in v if x) if isinstance(v, list) else v
        if v:
            out.append(f"- {k}：" + re.sub(r"\{t:([\d.]+)\}", r"第 \1 秒", str(v)))  # 规格里的时间标记换成人话
    return out


def pictures(root: Path, aid: str) -> list[dict[str, Any]]:
    """这一条手上有的画面。写详情页时只能从这里挑。"""
    a = lib.get(root, aid)
    return [c for c in pages._auto(root, a, set(), works.by_ref(root).get(aid, [])) if c.get("media")]


def _item(root: Path, kind: str, x: dict[str, Any], n: int) -> list[str]:
    if kind == "topic":
        d = front.load(root, x["target"])
        L = [f"### 研究问题：{d.get('question') or d['title']}", f"看完能得到：{d.get('gain', '')}。", "", "**每件作品都要看清**：", *[f"- {v}" for v in d.get("look") or []], "", f"**收**：{d.get('accept', '')}", f"**不收**：{d.get('reject', '')}", f"**在哪找**：{d.get('range', '')}"]
        if d["works"]:
            L += ["", "**库里已经有的**（没看过画面的，请补看并标片段；链接照抄，系统会认出是同一件）：", *[f"- 《{w['title']}》{w['author']}：{w['links'][0]['url']}" for w in d["works"] if w.get("links")]]
        L += ["", "**还差**：", *[f"- {v}" for v in front.lack(d)]]
        if more := (leads(root).get("topics") or {}).get(x["target"]):
            L += ["", "**可以先看的线索**（没有核实过，不合适就不用）：", *[f"- {v}" for v in more]]
        return L
    if kind == "source":
        d = next(v for v in leads(root)["sources"] if v["id"] == x["target"])
        have = [r["url"] for r in osrc.rows(root)]
        return [f"### 方向：{d['name']}", d["say"], "", f"**值得要的样子**：{d['want']}", f"**不要**：{d['skip']}", f"**可以这样搜**：{'；'.join(d['search'])}", "**数量**：先列 5 个候选比较，只深入研究最好的 1–2 个，交这 1–2 个。", "", "**已经研究过，不用再交**：", *[f"- {u}" for u in have]]
    if kind == "term":
        t = atlas.term(root, x["target"])
        ax_name = atlas.axes_of(root, t["field"])[t["axis"]]["name"]
        return [f"- {n}. **{t['name']}**" + (f"（{t['en']}）" if t.get("en") else "") + f"：编号 `{t['id']}`，小类 `{t['sub']}`，暂归「{ax_name}」"]
    if kind == "mark":
        return [f"- {n}. 编号 `{x['target']}`，看「参考/{x['target']}」这张图"]
    a = lib.get(root, x["target"])
    L = [f"### {n}. {a['name']}（编号 {a['id']}）", *_about(root, a)]
    if kind == "works":
        L += [f"- **找几件**：{'2 件，不同作者，每件至少标 1 段' if a['kind'] == 'style' else '1–2 件，每件至少标 1 段'}。名称是本库自己起的，网上不一定这么叫，照识别特征找。"]
    if kind == "sample":
        L += [f"- **交付编号**：`{sample_id(root, a['id'])}`。文件夹名、`manifest.json` 的 `id`、`sample.js` 第一行的编号都用它。"]
        if note := slots.grades(root).get(a["id"]):
            L += [f"- **现在的样片差在哪**：{note[1]}。这次要让人一眼看出它在真实画面里有什么用。"]
        L += [f"- **标题**：写这支样片演的是什么，不写“{a['name']}”。"]
    if kind == "page":
        L += ["", "可以用的画面（“画面”只能照抄左边的代号，对应的图在「参考」里。会动的画面给的是 8 格拼图，从左到右、从上到下，每格相隔八分之一时长）：", *[f"- `{c['media']}`：{c['title']}{'，' + c['storyNote'] if c.get('storyNote') else ''}（{c['originName'] if c.get('originName') else slots.ORIGINS[c['origin']]}{'，' + str(c['duration']) + ' 秒' if c.get('duration') else ''}）" for c in pictures(root, a["id"])]]
        near = pages.near(root, a, set(), 6)
        L += ["", "可以拿来比的相近条目：", *[f"- {c['styleId']} {c['styleName']}：{c['diffSummary']}" for c in near]] if near else []
    return L


def sample_id(root: Path, aid: str) -> str:
    """没有样片的风格直接补上；别的都挂成第二个样片，原来的原理演示留着。"""
    own = lib.samples(root).get(aid)
    if aid[0] == "S" and (not own or own.get("sourceKey")):
        return aid
    have = lib.shows(root, aid)
    return next(f"{aid}-{n}" for n in range(2, 10) if f"{aid}-{n}" not in have or have[f"{aid}-{n}"].get("sourceKey"))


def example(kind: str, root: Path, t: dict[str, Any]) -> dict[str, Any]:
    x = t["items"][0]["target"]
    clip = {"从": 12.5, "到": 16, "看哪里": "十个字以内的小标题", "看到了什么": "……", "为什么好": "……", "怎么做": "……", "对应编号": [x if kind == "works" else "E008"], "维度": ["运动规律"], "截图": [f"{t['id']}-1-1-a.jpg", f"{t['id']}-1-1-b.jpg"]}
    work = {"片名": "……", "作者": "……", "链接": "https://……", "类型": ["无真人出镜"], "发布日期": "2026-11-03", "片长秒": 96, "怎么看的": "看过画面", "讲了什么": "……", "最值得学": "……", "不足": "……", "用了什么工具": "作者没写就填“没有说明”",
            "热度": [{"指标": "播放", "数值": 120000, "看到的日期": "2026-12-26", "在哪看到": "作品页标题下方"}], "片段": [clip]}
    if kind == "works":
        return {"任务": t["id"], "作品": [work], "没做到的": ""}
    if kind == "topic":
        return {"任务": t["id"], "作品": [work], "规律": [{"一句话": "……", "依据": {"片名一": "第 12.5 秒：……", "片名二": "第 3 秒：……", "片名三": "第 40 秒：……"}, "反例": [{"作品": "片名四", "为什么": "第 8 秒：……"}], "什么时候不成立": "……"}],
                "回答": {v: [{"回答": "……", "作品": ["片名一"], "对应编号": ["E008"], "可以这样对 AI 说": "……【我的题材】……"}] for v in front.ASKS.values()}, "没做到的": ""}
    if kind == "source":
        return {"任务": t["id"], "候选": [{"地址": "https://github.com/……", "为什么不选": "……"}], "项目": [{"名称": "……", "地址": "https://github.com/作者/仓库", "提交号": "40 位完整提交号", "类型": ["E"], "做什么用": "……", "最值得学": "……", "授权": [{"哪部分": "代码", "结论": "已核实可商用", "原文": "MIT License ……", "出处": "LICENSE"}],
                "授权全文": f"{t['id']}-1-授权.txt", "依赖": ["……"], "限制": ["……"], "安装时会跑什么": "没有 / 写明哪个文件哪条命令", "安全": "……", "怎么跑的": "……", "跑出来的画面": [{"效果": "……", "代码文件": "src/……", "截图": f"{t['id']}-1-1.jpg", "看到了什么": "……"}], "接下来怎么改造": "……"}], "没做到的": ""}
    if kind == "sample":
        sid = sample_id(root, x)
        return {"任务": t["id"], "样片": [{"编号": sid, "演的是什么": "……", "看完要明白": "……", "自查": {"横版没有字被切掉": "是 / 否，在第几秒看的", "竖版重新排过，不是裁横版": "……", "每个文案都换成最长也放得下": "……", "同一秒画两次一样": "……", "遮住标题也看得出这个做法有什么用": "……"}}], "没做到的": ""}
    if kind == "term":
        w = atlas.term(root, x)
        ax_name = atlas.axes_of(root, w["field"])[w["axis"]]["name"]
        return {"任务": t["id"], "词条": [{"编号": x, "名称": w["name"], "结论": "独立 / 变体 / 别名 / 移到别的领域 / 证据不足", "归到": "变体和别名写本名，移走写领域名，其他留空", "小类": w["sub"], "维度": ax_name, "英文名": "……", "别名": ["……"], "一句话": "……", "看得见的特征": ["……", "……", "……"],
                "容易混": [{"词": "……", "差在哪": "……"}], "年代地域": "……", "来源": [{"标题": "……", "链接": "https://……", "它怎么说": "……"}, {"标题": "……", "链接": "https://……", "它怎么说": "……"}], "理由": "结论不是“独立”时必须写"}], "没做到的": ""}
    if kind == "mark":
        return {"任务": t["id"], "标注": [{"编号": x, "造型": " / ".join(v["name"] for v in _shape(root)), "看到了什么": "……"}], "没做到的": ""}
    ref = next((c["media"] for c in pictures(root, x)), "sample:……")
    return {"任务": t["id"], "详情页": [{"编号": x, "英文名": "……", "一句话定义": "……", "看点": [{"名": "看构图", "说明": "……"}, {"名": "看颜色", "说明": "……"}, {"名": "看动作", "说明": "……"}], "适合": ["……", "……", "……"], "不适合": "……", "为什么有效": "……", "怎么做": ["……", "……", "……"], "常见错误": ["……", "……"],
            "通用提示词": "……【主题】……【卖点】……", "动态要求": "……", "英文提示词": "……[TOPIC]……", "案例": [{"画面": ref, "标题": "……", "短名": "……", "说明": "……", "关键段": [{"从": 0, "到": 1.5, "发生什么": "……"}], "特点": [{"维度": "色彩", "名": "……", "说明": "……"}]}],
            "相近": [{"编号": "从上面给的里面挑", "差在哪": "……"}], "对照": [{"标题": "……", "画面一": ref, "画面二": "……", "只变了什么": "……", "差别": ["……"]}]}], "没做到的": ""}


def _shape(root: Path) -> list[dict[str, Any]]:
    return next(d["values"] for d in traits.dims(root, "image") if d["id"] == "shape")


def text(root: Path, t: dict[str, Any], paste: bool, where: str) -> str:
    tpl, kind = lib.base(root) / "production/templates", TYPES[t["type"]]
    read = lambda f: (tpl / f"{f}.md").read_text("utf-8").strip().replace("{任务}", t["id"]).replace("{目录}", where).replace("{维度}", "、".join(lib.DIMS.values()))  # noqa: E731
    field = kind["who"] == AG
    L = [read("head-field" if field else "head-paste" if paste else "head"), f"\n# {t['id']} {t['title']}\n", f"**要做的**：{t['goal']}。\n"]
    for n, x in enumerate(t["items"], 1):
        L += [*_item(root, t["type"], x, n), *([] if kind in ("term", "mark") else [""])]
    if kind == "term":
        L += ["", "小类：" + "；".join(f"`{s['id']}` {s['name']}" for s in atlas.load(root)["subs"]) + "。", "领域：" + "、".join(f["name"] for f in atlas.fields(root)) + "。"]
    if kind == "mark":
        L += ["", "只能选这几种：", *[f"- **{v['name']}**：{v['say']}" for v in _shape(root)]]
    L += [""] if kind in ("term", "mark") else []
    L += ["## 这类内容怎么做\n", read(f"job-{t['type']}"), "\n## 条目.json 的格式\n", "照这个结构写，键名不要改。“……”换成真实内容；没有的写成空，不要编。\n", "```json", json.dumps(example(t["type"], root, t), ensure_ascii=False, indent=2), "```", "\n" + read("tail-field" if field else "tail-paste" if paste else "tail")]
    return "\n".join(L) + "\n"


def attach(root: Path, t: dict[str, Any], d: Path) -> None:
    """任务文件夹里另外放的东西：写详情页给参考图，做样片给一块试作的地方。"""
    if TYPES[t["type"]]["who"] == AG:
        (d / "试作").mkdir(exist_ok=True)
    for x in t["items"] if t["type"] == "mark" else []:
        if src := _same_topic(root, x["target"]):
            shutil.copyfile(src, d / "参考" / f"{x['target']}{src.suffix}")
    for x in t["items"] if t["type"] in ("page", "sample") else []:
        for c in pictures(root, x["target"]):
            url = c.get("videoUrl") or c.get("imageUrl") or c.get("posterUrl") or ""
            src = Path(root) / url.removeprefix("/files/")
            if not url.startswith("/files/library/") or not src.is_file():
                continue
            out = d / "参考" / (x["target"] + "_" + re.sub(r"[^0-9A-Za-z_-]+", "-", Path(c["media"].split(":", 1)[1]).with_suffix("").as_posix().replace("/", "-")))
            if src.suffix in (".webm", ".mp4"):
                sec = media.probe(src).get("seconds") or 8
                subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-vf", f"fps={8 / sec:.4f}:start_time=0,scale=480:-2,tile=4x2:padding=6:color=white", "-frames:v", "1", "-q:v", "4", f"{out}.jpg"], check=False, timeout=60)
            else:
                shutil.copyfile(src, f"{out}{src.suffix}")


def _glossary(root: Path, pub: Path) -> None:
    """全部词条的名单。考据时“容易混”“归到”都从这里挑。"""
    d, L = atlas.load(root), ["# 图片风格词表\n", "“容易混”和“归到”里写的词，要和这里一字不差。后面有说明的已经考据过，可以拿来对照。\n"]
    for s in d.get("subs") or []:
        L += [f"\n## {s['id']} {s['name']}\n", *[f"- {t['name']}" + (f"：{t['say']}" if t.get("say") else f"（{atlas.STATES[t['state']]}）" if t["state"] != "raw" else "") for t in d["terms"] if t["sub"] == s["id"]]]
    if d:
        (pub / "图片风格词表.md").write_text("\n".join(L) + "\n", "utf-8")


def kit(root: Path, pub: Path) -> None:
    """给 Antigravity 的公共资料：样片套件、词表和可用资产表。"""
    _glossary(root, pub)
    src, box = lib.base(root), pub / "样片套件"
    if not (src / "production/sample-kit").is_dir():
        return
    shutil.copytree(src / "production/sample-kit", box, dirs_exist_ok=True)
    for f in ("runtime.js", "draw.js", "gl.js", "three.min.js", "stage.html"):
        if (src / "samples/_runtime" / f).is_file():
            shutil.copyfile(src / "samples/_runtime" / f, box / f)
    for f in ("manifest.json", "sample.js"):
        if (src / "samples/S002" / f).is_file():
            (box / "示例/S002").mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src / "samples/S002" / f, box / "示例/S002" / f)
    (box / "fonts").mkdir(exist_ok=True)
    for f in ("NotoSansSC-Regular.otf", "NotoSansSC-Black.otf"):
        if (ROOT / "media/fonts" / f).is_file() and not (box / "fonts" / f).is_file():
            shutil.copyfile(ROOT / "media/fonts" / f, box / "fonts" / f)
    every, L = lib.load_all(root), ["# 能直接用的资产\n", "“对应编号”从这里挑。对不上就留空，不要硬套。\n"]
    for i, m in lib.samples(root).items():
        if i in every:
            L.append(f"- {i} {every[i]['name']}：{lib.line(every[i])}")
    (pub / "可用资产.md").write_text("\n".join(L) + "\n", "utf-8")


# ---------------------------------------------------------------- 查交付

def _sec(v: Any) -> Any:
    """秒数。写成 1:05 的也认。"""
    if isinstance(v, str) and (m := re.fullmatch(r"\s*(?:(\d+):)?(\d+(?:\.\d+)?)\s*秒?\s*", v)):
        return int(m[1] or 0) * 60 + float(m[2])
    return v


def _words(row: Any, skip: tuple[str, ...] = ()) -> tuple[list[str], list[str]]:
    from tools import look_intake as intake
    rows = [x for k, v in (row.items() if isinstance(row, dict) else []) if k not in skip for x in intake._strings(v)]
    bad = []
    if any(intake.CODE.search(x) for x in rows):
        bad.append("文字里夹了代码或指令，已停止导入这一条")
    if any("……" in re.sub(r"“[^”]*”", "", x) for x in rows):
        bad.append("还留着模板里的“……”")
    if hit := [w for w in intake.FLUFF if any(w in x for x in rows)]:
        bad.append(f"空话：{'、'.join(hit)}，要换成看得见的描述")
    return bad, rows


def _row(name: str, target: str, row: Any, bad: list[str], warn: list[str], **more: Any) -> dict[str, Any]:
    return {"name": name, "target": target, "bad": list(dict.fromkeys(bad)), "warn": list(dict.fromkeys(warn)), "files": [], "row": row, **more}


def _shot(folder: Path, name: Any) -> tuple[Path | None, str]:
    from tools import look_intake as intake
    f = intake._safe(folder, name)
    if not f:
        return None, f"缺截图 {str(name)[:60]}"
    if f.suffix.lower() not in (".jpg", ".jpeg", ".png", ".webp") or f.stat().st_size > SHOT_MAX:
        return None, f"{f.name} 要是 1.5 MB 以内的图片"
    try:
        info = media.probe(f)
    except (lib.LookError, subprocess.TimeoutExpired, ValueError):
        return None, f"{f.name} 打不开"
    return (f, "") if info["type"] == "image" and info["width"] >= 320 else (None, f"{f.name} 太小或不是图片")


def _work(root: Path, folder: Path, r: dict[str, Any], marks: list[tuple[int, str]]) -> dict[str, Any]:
    """一件作品：换成作品库的写法，再查时间码、截图和重复。"""
    from tools import look_intake as intake
    name = str(r.get("片名") or "没写片名").strip()
    bad, _ = _words(r)
    warn, shots = [], []
    clips = []
    for n, c in enumerate(r.get("片段") or [], 1):
        if not isinstance(c, dict):
            bad.append(f"第 {n} 段写法不对")
            continue
        see = str(c.get("看到了什么") or "")
        if len(see) < 12:
            bad.append(f"第 {n} 段没说出具体画面")
        if lost := [d for d in c.get("维度") or [] if d not in DIM]:
            bad.append(f"第 {n} 段的维度不认识：{'、'.join(map(str, lost))}")
        pics = c.get("截图") if isinstance(c.get("截图"), list) else []
        if len(pics) < 2:
            bad.append(f"第 {n} 段要附两张截图")
        own = []
        for p in pics[:4]:
            f, why = _shot(folder, p)
            if not f:
                bad.append(f"第 {n} 段：{why}")
                continue
            shots.append({"path": str(f), "clip": n})
            h = intake._hash(f)
            if h is not None:
                if same := next((k for x, k in marks if x == h), ""):
                    bad.append(f"第 {n} 段：{f.name} 和另一段的 {same} 是同一张图")
                own.append((h, f.name))
        if len({h for h, _ in own}) < len(own):
            warn.append(f"第 {n} 段两张截图一样，看看这几秒是不是真的没变化")
        marks += own
        clips.append({"from": _sec(c.get("从")), "to": _sec(c.get("到")), "title": c.get("看哪里"), "see": see, "why": c.get("为什么好"), "how": c.get("怎么做") or "", "refs": c.get("对应编号") or [], "dims": [DIM[d] for d in c.get("维度") or [] if d in DIM]})
    if len(clips) > 2 and all(isinstance(c["from"], (int, float)) and c["from"] % 5 == 0 for c in clips):
        warn.append("时间码都是整五秒，重点抽查")
    url = str(r.get("链接") or "")
    raw = {"title": name, "author": str(r.get("作者") or ""), "published": str(r.get("发布日期") or ""), "seconds": _sec(r.get("片长秒")), "kinds": [KIND.get(k, k) for k in r.get("类型") or []], "links": [{"url": u, "why": ""} for u in [url, *(r.get("其他链接") or [])]],
           "say": r.get("讲了什么") or "", "take": r.get("最值得学") or "", "limits": r.get("不足") or "", "tools": r.get("用了什么工具") or "", "seen": "page" if str(r.get("怎么看的") or "").startswith("看过画面") else "text", "access": "ok", "clips": clips,
           "heat": [{"metric": h.get("指标"), "value": h.get("数值"), "at": h.get("看到的日期"), "basis": h.get("在哪看到"), "window": h.get("时间窗") or "累计", "url": url} for h in r.get("热度") or [] if isinstance(h, dict)]}
    clean = None
    try:
        clean = works.clean(root, raw)
        if not works.watch(clean):
            bad.append("这个链接不是视频平台上的作品页")
        elif not clean["seconds"]:
            bad.append("没写片长，时间码没法核对")
        if not clean["clips"]:
            warn.append("没有标片段，只能当线索，不会出现在页面上")
        if not clean["heat"]:
            warn.append("没有热度数字，不会进热门")
        got, why = works.twin(root, clean)
        if got:
            warn.append(f"库里已有 {got['id']}《{got['title']}》（{why}），会并进去")
        warn += [f"片段 {c['id']}：{c['title']}，到 {works.player(url, c['from'])['src'] if works.player(url) else url} 第 {c['from']:g} 秒核对" for c in clean["clips"]]
    except (lib.LookError, AttributeError, TypeError) as e:
        bad.append(getattr(e, "message", "写法不对，读不出来"))
    return _row(name, "", r, bad, warn, shots=shots, raw=raw, kind="works")


def _scan_works(root: Path, work: Path, t: dict[str, Any], folder: Path, d: dict[str, Any]) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    rows = [x for x in d.get("作品") or [] if isinstance(x, dict)]
    marks: list[tuple[int, str]] = []
    out = [_work(root, folder, r, marks) for r in rows]
    names = [x["name"] for x in out]
    bad = [f"有两件都叫《{n}》，片名要能分清" for n in {n for n in names if names.count(n) > 1}] + ([] if rows else ["一件作品都没交"])
    warn = []
    if t["type"] == "works":
        ok = [i for x in out if not x["bad"] for c in x["raw"]["clips"] for i in c["refs"]]
        warn += [f"{x['name']}（{x['target']}）还没有对应的片段" for x in t["items"] if x["target"] not in ok]
    return out, bad, warn


STAMP = re.compile(r"(\d+(?:\.\d+)?)\s*秒|(\d+):(\d{2})")


def _scan_topic(root: Path, work: Path, t: dict[str, Any], folder: Path, d: dict[str, Any]) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    from tools import look_catalog as cat
    out, bad, warn = _scan_works(root, work, t, folder, d)
    good = {x["name"]: x for x in out if not x["bad"]}
    body = {"规律": d.get("规律") or [], "回答": d.get("回答") or {}}
    b, _ = _words(body)
    known = set(lib.all_ids(root)) | set(cat.entries(root))

    def points(title: str, why: Any, what: str) -> None:
        if title not in good:
            b.append(f"{what}引用的《{title}》没有合格交付")
            return
        secs = [float(m[1]) if m[1] else int(m[2]) * 60 + int(m[3]) for m in STAMP.finditer(str(why))]
        if not secs:
            b.append(f"{what}引用《{title}》时没写第几秒")
        elif max(secs) > (_sec(good[title]["row"].get("片长秒")) or 0):
            b.append(f"{what}引用《{title}》的秒数超过片长")

    claims, answers = [], {}
    for n, c in enumerate(body["规律"], 1):
        c = c if isinstance(c, dict) else {}
        for k, v in (c.get("依据") or {}).items():
            points(k, v, f"规律 {n} ")
        for x in c.get("反例") or []:
            points(x.get("作品"), x.get("为什么"), f"规律 {n} 的反例")
        if len(c.get("依据") or {}) < front.MIN_CREATORS:
            warn.append(f"规律 {n} 的依据不到 {front.MIN_CREATORS} 件，只会标成待核实")
        claims.append({"text": c.get("一句话"), "points": c.get("依据") or {}, "against": [{"work": x.get("作品"), "why": x.get("为什么")} for x in c.get("反例") or []], "note": c.get("什么时候不成立") or ""})
    for k, rows in body["回答"].items():
        if k not in ANSWER:
            b.append(f"不认识的问题：{str(k)[:30]}")
            continue
        for x in rows or []:
            if lost := [w for w in x.get("作品") or [] if w not in good]:
                b.append(f"「{k}」引用的作品没有合格交付：{'、'.join(lost)}")
            if lost := [i for i in x.get("对应编号") or [] if i not in known]:
                b.append(f"「{k}」的编号不存在：{'、'.join(map(str, lost))}")
            answers.setdefault(ANSWER[k], []).append({"text": x.get("回答"), "works": x.get("作品") or [], "refs": x.get("对应编号") or [], "ask": x.get("可以这样对 AI 说") or ""})
    if not claims:
        b.append("没有写规律")
    people = {front._key(x["row"].get("作者")) for x in good.values()}
    if len(good) < front.MIN_WORKS or len(people) < front.MIN_CREATORS:
        warn.append(f"合格作品 {len(good)} 件、作者 {len(people)} 位，专题至少要 {front.MIN_WORKS} 件、{front.MIN_CREATORS} 位")
    out.append(_row(t["items"][0]["name"], t["items"][0]["target"], body, b, [], claims=claims, answers=answers, kind="topic"))
    return out, bad, warn


def _scan_source(root: Path, work: Path, t: dict[str, Any], folder: Path, d: dict[str, Any]) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    from tools import look_intake as intake
    out = []
    order = list(osrc.RIGHTS)
    for r in [x for x in d.get("项目") or [] if isinstance(x, dict)]:
        bad, _ = _words(r)
        warn, shots, parts = [], [], []
        rights = [{"part": PART.get(x.get("哪部分"), x.get("哪部分")), "state": RIGHT.get(x.get("结论"), x.get("结论")), "what": x.get("原文"), "from": x.get("出处"), **({"apart": True} if x.get("没有使用") is True else {})} for x in r.get("授权") or [] if isinstance(x, dict)]
        code = next((x for x in rights if x["part"] == "code"), None)
        full = intake._safe(folder, r.get("授权全文"))
        if not code:
            bad.append("没写代码的授权")
        elif osrc.rights({"rights": rights}) == "unknown":
            bad.append("授权不明，不能入库")
        elif code["state"] in osrc.REUSABLE:
            kind = osrc.licence_kind("LICENSE", full.read_text("utf-8", "replace")[:200_000]) if full else ""
            if not full:
                bad.append("没附授权全文")
            elif kind not in LICENCE_STATE:
                bad.append("程序认不出附来的授权全文，要由本方看过再定")
            elif order.index(code["state"]) < order.index(LICENCE_STATE[kind]):
                bad.append(f"授权写宽了：全文是 {kind}，应该是「{osrc.RIGHTS[LICENCE_STATE[kind]]}」")
        for n, x in enumerate(r.get("跑出来的画面") or [], 1):
            f, why = _shot(folder, x.get("截图"))
            if not f or not str(x.get("看到了什么") or "").strip() or not x.get("效果"):
                bad.append(why or f"第 {n} 个画面没写效果名或看到了什么")
                continue
            shots.append({"path": str(f), "clip": n})
            parts.append({"name": str(x["效果"])[:60], "file": str(x.get("代码文件") or "")[:200], "shot": str(f), "saw": str(x["看到了什么"])[:300]})
        if not parts:
            warn.append("没有跑出来的画面，只登记来源和授权")
        elif not str(r.get("安装时会跑什么") or "").strip():
            bad.append("没写安装时会自动跑什么")
        raw = {"name": r.get("名称"), "url": r.get("地址"), "commit": r.get("提交号"), "types": r.get("类型") or [], "use": r.get("做什么用"), "value": r.get("最值得学"), "safety": "；".join(str(r[k]) for k in ("安全", "安装时会跑什么") if r.get(k)), "next": r.get("接下来怎么改造"), "rights": rights, "deps": r.get("依赖") or [], "limits": r.get("限制") or []}
        if not osrc.REPO.fullmatch(str(raw["url"] or "")):
            bad.append("地址要写 GitHub 仓库首页")
        if not osrc.COMMIT.fullmatch(str(raw["commit"] or "")):
            bad.append("提交号要写完整的 40 位")
        if not raw["types"] or set(raw["types"]) - set(osrc.TYPES):
            bad.append(f"类型只认 {'、'.join(osrc.TYPES)}")
        if any(x["part"] not in osrc.PARTS or x["state"] not in osrc.RIGHTS or not x["what"] or not x["from"] for x in rights):
            bad.append("授权每一条都要写清：哪部分、结论、原文、出处")
        if any(x["url"].lower() == str(raw["url"]).rstrip("/").lower() for x in osrc.rows(root)):
            warn.append("这个仓库已经登记过，会更新原来那条")
        out.append(_row(str(r.get("名称") or "没写名称"), "", r, bad, warn, shots=shots, raw=raw, parts=parts, kind="source"))
    return out, [] if out else ["一个项目都没交"], []


# ---------------------------------------------------------------- 样片：先查写法，再断网运行

SAMPLE_KEYS = {"id", "title", "duration", "poster", "aspects", "tech", "vendor", "note", "fit", "unfit", "params", "source"}


def _manifest(root: Path, sid: str, folder: Path, m: dict[str, Any]) -> tuple[dict[str, Any], list[str]]:
    """把交来的清单换成库里的写法。多出来的字段一律不要。"""
    bad = [f"manifest.json 里不认识：{'、'.join(sorted(odd))}"] if (odd := set(m) - SAMPLE_KEYS) else []
    if m.get("id") != sid:
        bad.append(f"编号要写成 {sid}")
    dur = m.get("duration")
    if type(dur) not in (int, float) or not 3 <= dur <= 20:
        return {}, [*bad, "duration 写 3 到 20 秒"]
    if type(m.get("poster")) not in (int, float) or not 0 <= m["poster"] < dur:
        bad.append("poster 写最能代表这支样片的那一秒")
    if not {"16:9", "9:16"} <= set(m.get("aspects") or []) or set(m.get("aspects") or []) - set(smp.SIZES):
        bad.append("横版和竖版都要做")
    if lost := set(m.get("vendor") or []) - {"draw", "gl", "three"}:
        bad.append(f"只能用套件里的公用脚本，没有 {'、'.join(sorted(map(str, lost)))}")
    if any(not str(m.get(k) or "").strip() for k in ("title", "note", "fit", "unfit")):
        bad.append("title、note、fit、unfit 都要写")
    params, seen = [], set()
    for p in m.get("params") or []:
        kind, key = p.get("type"), str(p.get("key") or "")
        if not re.fullmatch(r"[a-zA-Z][a-zA-Z0-9]{0,30}", key) or key in seen or not p.get("label") or kind not in ("text", "number", "color", "choice", "image"):
            bad.append(f"可调项 {key or '没写 key'} 写法不对")
            continue
        seen.add(key)
        row = {k: p[k] for k in ("key", "label", "type", "role", "max", "min", "step", "options", "default") if k in p}
        if kind == "text" and (type(p.get("max")) is not int or not 2 <= p["max"] <= 200):
            bad.append(f"「{p['label']}」要写 max，最多几个字")
        if kind == "number" and any(type(p.get(k)) not in (int, float) for k in ("min", "max", "default")):
            bad.append(f"「{p['label']}」要写 min、max、default")
        if kind == "choice" and not p.get("options"):
            bad.append(f"「{p['label']}」没有选项")
        if kind == "image":
            f = folder / str(p.get("file") or "")
            if f.parent != folder / "assets" or not f.is_file() or f.is_symlink() or f.suffix not in (".webp", ".jpg", ".png"):
                bad.append(f"「{p['label']}」的默认图要放在 assets/ 里")
                continue
            row |= {"file": f"library/samples/{sid}/assets/{f.name}", "role": p.get("role") or "media", "default": ""}
        params.append(row)
    if not any(p["type"] in ("text", "image") for p in params):
        bad.append("至少要有一项能换的文案或图片")
    src = m.get("source") or {}
    if src.get("open"):
        try:
            if osrc.rights(osrc.load(root, src["open"])) not in osrc.REUSABLE:
                bad.append(f"{src['open']} 的授权不允许改造使用")
        except lib.LookError:
            bad.append(f"{src['open']} 还没登记，先交“查开源项目”")
    out = {"id": sid, "title": str(m.get("title"))[:40], "kind": lib.KINDS and next(k for k, v in lib.KINDS.items() if v == sid[0]), "effect": False, "uses": [], "vendor": m.get("vendor") or [], "duration": dur, "poster": m.get("poster"), "mode": "live", "seekable": True, "aspects": m.get("aspects") or [], "tech": [str(x)[:30] for x in m.get("tech") or []][:6],
           "grade": "applied", **{k: str(m.get(k) or "")[:200] for k in ("note", "fit", "unfit")}, "params": params, "by": AG, **({"source": {k: str(src[k])[:300] for k in ("open", "file", "commit", "author", "license", "changed") if src.get(k)}} if src.get("open") else {})}
    try:
        smp.clean_params({**out, "params": [p for p in params if p["type"] != "image"]}, {})
    except (lib.LookError, KeyError, TypeError) as e:
        bad.append(getattr(e, "message", "可调项写法不对"))
    return out, bad


def _long(p: dict[str, Any]) -> str:
    return ("把每一件小事都讲清楚再往前走" * 20)[: p["max"]]


def stage(work: Path, sid: str, folder: Path, m: dict[str, Any], root: Path) -> tuple[Path, dict[str, Any]]:
    """在审核目录里搭一个只有这支样片的小库，断网跑：横竖两版、最长和最短文案。源码没变就用上次的结果。"""
    files = sorted(f for f in folder.rglob("*") if f.is_file() and not f.name.startswith("."))
    sha = hashlib.sha256(b"".join(str(f.relative_to(folder)).encode() + f.read_bytes() for f in files) + json.dumps(m, sort_keys=True).encode()).hexdigest()[:10]
    box = work / "审核结果/样片" / f"{sid}-{sha}"
    note = box / "结果.json"
    if note.is_file():
        return box, lib.read_json(note, {}) or {}
    own = box / "library/samples" / sid
    own.mkdir(parents=True, exist_ok=True)
    shutil.copytree(lib.base(root) / "samples/_runtime", box / "library/samples/_runtime", dirs_exist_ok=True)
    shutil.copyfile(folder / "sample.js", own / "sample.js")
    if (folder / "assets").is_dir():
        shutil.copytree(folder / "assets", own / "assets", dirs_exist_ok=True)
    (own / "manifest.json").write_text(json.dumps(m, ensure_ascii=False, indent=1), "utf-8")
    texts = [p for p in m["params"] if p["type"] == "text"]
    sets = {"原样": {}, "最长文案": {p["key"]: _long(p) for p in texts}, "最短文案": {p["key"]: "好的" for p in texts}}
    jobs = []
    for aspect in ("16:9", "9:16"):
        w, h = smp.SIZES[aspect]
        for name, params in sets.items():
            if params or name == "原样":
                page = box / f"{len(jobs)}.html"
                page.write_text(smp.html(box, sid, params=params, width=w, height=h, fonts="/fonts/", assets="/assets/"), "utf-8")
                jobs.append({"name": f"{'横版' if w > h else '竖版'}{name}", "page": page.name, "w": w, "h": h, "seconds": m["duration"], "out": f"{len(jobs)}.jpg"})
    (box / "jobs.json").write_text(json.dumps({"fonts": str(ROOT / "media/fonts"), "assets": str(own / "assets"), "jobs": jobs}, ensure_ascii=False), "utf-8")
    try:
        r = subprocess.run(["node", str(ROOT / "tools/look_sample_try.mjs"), str(box / "jobs.json")], capture_output=True, text=True, timeout=300, env=privacy_env())
        got = json.loads((r.stdout.strip().splitlines() or ["{}"])[-1])
    except (subprocess.TimeoutExpired, ValueError):
        got = {}
    if got:
        note.write_text(json.dumps(got, ensure_ascii=False), "utf-8")
    return box, got


def _scan_sample(root: Path, work: Path, t: dict[str, Any], folder: Path, d: dict[str, Any]) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    from tools import look_intake as intake
    rows, out = {str(x.get("编号")): x for x in d.get("样片") or [] if isinstance(x, dict)}, []
    for x in t["items"]:
        sid = sample_id(root, x["target"])
        r, src = rows.get(sid) or {}, folder / sid
        bad, _ = _words(r) if r else (["没写这支样片的说明"], [])
        warn: list[str] = []
        shots: list[dict[str, Any]] = []
        m: dict[str, Any] = {}
        js, mf = src / "sample.js", src / "manifest.json"
        inside = [f for f in src.rglob("*") if not f.name.startswith(".")] if src.is_dir() and not src.is_symlink() else []
        if any(f.is_symlink() for f in inside) or not js.is_file() or not mf.is_file():
            out.append(_row(x["name"], x["target"], r, [*bad, f"{sid}/ 里要有 manifest.json 和 sample.js"], warn, shots=[], kind="sample"))
            continue
        if odd := [str(f.relative_to(src)) for f in inside if f.is_file() and f not in (js, mf) and not (f.parent == src / "assets" and f.suffix in (".webp", ".jpg", ".png"))]:
            bad.append(f"多余的文件：{'、'.join(odd[:8])}")
        if js.stat().st_size > CODE_MAX or sum(f.stat().st_size for f in inside if f.is_file()) > ASSET_MAX + CODE_MAX:
            bad.append("代码超过 200 KB，或图片合计超过 3 MB")
        code = js.read_text("utf-8", "replace")
        plain = re.sub(r"/\*.*?\*/|(?<![:\"'])//[^\n]*", "", code, flags=re.S)
        if hit := sorted({h[0].strip() for h in intake.BANNED.finditer(code)}):
            bad.append(f"用了不许用的写法，没有运行：{'、'.join(hit)}")
        elif hit := sorted({h[0].strip() for h in intake.UNSTEADY.finditer(plain)}):
            bad.append(f"用了不稳定的写法：{'、'.join(hit)}。画面只能由 seek(t) 决定")
        if not re.search(rf"AVSLook\.sample\(\s*[\"']{re.escape(sid)}[\"']", plain):
            bad.append(f"sample.js 要用 AVSLook.sample(\"{sid}\", …) 登记")
        try:
            m, b = _manifest(root, sid, src, json.loads(mf.read_text("utf-8-sig")))
            bad += b
            texts, _ = _words(m, skip=("source",))
            bad += texts
        except (ValueError, AttributeError):
            bad.append("manifest.json 读不了")
        if not bad:
            box, got = stage(work, sid, src, m, root)
            bad += [f"{p}" for p in got.get("problems") or []] if got else ["跑不起来，可能卡死"]
            shots = [{"path": str(box / j["out"]), "clip": j["name"]} for j in got.get("shots") or [] if (box / j["out"]).is_file()]
        if miss := [k for k, v in (r.get("自查") or {}).items() if not str(v).strip().startswith("是")]:
            warn.append(f"自查没写“是”的：{'；'.join(miss)}")
        warn.append(f"看完要明白：{str(r.get('看完要明白') or '没写')[:200]}")
        out.append(_row(x["name"], x["target"], r, bad, warn, shots=shots, manifest=m, sid=sid, src=str(src), kind="sample"))
    return out, [], []


# ---------------------------------------------------------------- 详情页

def _scan_page(root: Path, work: Path, t: dict[str, Any], folder: Path, d: dict[str, Any]) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    rows, out = {str(x.get("编号")): x for x in d.get("详情页") or [] if isinstance(x, dict)}, []
    for x in t["items"]:
        aid, r = x["target"], rows.get(x["target"])
        if r is None:
            out.append(_row(x["name"], aid, {}, ["没交"], [], kind="page"))
            continue
        bad, texts = _words(r)
        warn: list[str] = []
        if hit := sorted({m[0] for s in texts for m in VAGUE.finditer(s)}):
            bad.append(f"空泛说法：{'、'.join(hit)}，要换成看得见的描述")
        for k, lo in (("看点", 3), ("适合", 2), ("怎么做", 3), ("常见错误", 2)):
            if len(r.get(k) or []) < lo:
                bad.append(f"「{k}」至少 {lo} 条")
        for k in ("一句话定义", "为什么有效", "通用提示词"):
            if len(str(r.get(k) or "")) < 12:
                bad.append(f"「{k}」没写或太短")
        if "【" not in str(r.get("通用提示词") or ""):
            bad.append("「通用提示词」里没有【变量】，换不了题材")
        have = {c["media"]: c for c in pictures(root, aid)}
        cases, near, compare, ids = [], [], [], {}
        def case(ref: Any, n: str, c: dict[str, Any]) -> dict[str, Any]:
            return {"id": n, "media": str(ref or ""), "title": c.get("标题") or (have.get(ref) or {}).get("title"), "shortTitle": str(c.get("短名") or (have.get(ref) or {}).get("shortTitle") or "")[:12], "storyNote": c.get("说明") or "",
                    "segments": [{"start": _sec(s.get("从")), "end": _sec(s.get("到")), "label": s.get("发生什么")} for s in c.get("关键段") or []], "traits": [{"dim": DIM.get(v.get("维度")), "label": v.get("名"), "value": v.get("说明"), "scope": ""} for v in c.get("特点") or []]}
        for n, c in enumerate(r.get("案例") or [], 1):
            if c.get("画面") not in have:
                bad.append(f"案例 {n} 的画面不在给的清单里：{str(c.get('画面'))[:60]}")
                continue
            ids[c["画面"]] = f"case-{n}"
            cases.append(case(c["画面"], f"case-{n}", c))
            end, dur = max([_sec(s.get("到")) or 0 for s in c.get("关键段") or []], default=0), have[c["画面"]].get("duration")
            if dur and end > dur + 0.05:
                bad.append(f"案例 {n} 的关键段超过画面时长 {dur:g} 秒")
        # 定义要对整个做法成立，不能是某一支样片的剧情
        story = {w for c in have.values() for w in [c["title"]] if len(w) >= 3 and w != lib.get(root, aid)["name"]} | {str(p.get("default")) for m in (lib.samples(root).get(aid) or {},) for p in m.get("params") or [] if p["type"] == "text" and len(str(p.get("default") or "")) >= 4}
        core = " ".join([str(r.get("一句话定义") or ""), *[str(v.get("说明") or "") for v in r.get("看点") or [] if isinstance(v, dict)], str(r.get("通用提示词") or "")])
        if hit := [w for w in story if w in core]:
            bad.append(f"把某个案例的内容写进了定义、看点或提示词：{'、'.join(hit[:4])}")
        for c in r.get("相近") or []:
            try:
                pic = pages._picture(root, str(c.get("编号")))
                b = lib.get(root, str(c.get("编号")))
            except lib.LookError:
                bad.append(f"相近条目不存在：{str(c.get('编号'))[:20]}")
                continue
            ref = next((v["media"] for v in pictures(root, b["id"]) if v["media"]), "") if pic else ""
            if ref:
                near.append({"id": f"near-{b['id'].lower()}", "media": ref, "styleId": b["id"], "title": b["name"], "shortTitle": b["name"][:12], "diffSummary": c.get("差在哪")})
        for n, c in enumerate(r.get("对照") or [], 1):
            a, z = c.get("画面一"), c.get("画面二")
            if not {a, z} <= set(have) or a == z:
                bad.append(f"对照 {n} 的两张画面要从清单里挑，不能相同")
                continue
            if not str(c.get("只变了什么") or "").strip():
                bad.append(f"对照 {n} 没写只变了什么")
            for ref in (a, z):
                if ref not in ids:
                    ids[ref] = f"case-{len(ids) + 1}"
                    cases.append(case(ref, ids[ref], {}))
            p, q = have[a], have[z]
            same = p["mediaType"] == q["mediaType"] == "image" and (p.get("width"), p.get("height")) == (q.get("width"), q.get("height"))
            compare.append({"id": f"pair-{n}", "title": str(c.get("标题") or "看哪里不一样")[:20], "subtitle": f"只变{str(c.get('只变了什么') or '')}"[:40], "defaultA": ids[a], "defaultB": ids[z], "aligned": same, "diffPoints": c.get("差别") or []})
            warn.append(f"对照 {n} 说只变了“{c.get('只变了什么')}”，对图核实")
        raw = {"id": aid, "enName": r.get("英文名"), "definition": r.get("一句话定义"), "coreTraits": [{"label": v.get("名"), "text": v.get("说明")} for v in r.get("看点") or [] if isinstance(v, dict)], "fitTasks": r.get("适合") or [], "fitLimit": r.get("不适合"), "whyItWorks": r.get("为什么有效"), "howToMake": r.get("怎么做") or [], "commonPitfalls": r.get("常见错误") or [],
               "generalPromptZh": r.get("通用提示词"), "generalMotionZh": r.get("动态要求"), "generalPromptEn": r.get("英文提示词"), "cases": cases, "nearStyles": near, "comparisons": compare}
        try:
            pages.clean(root, raw)
        except (lib.LookError, AttributeError, TypeError, KeyError) as e:
            bad.append(getattr(e, "message", "写法不对，读不出来"))
        old = pages.load(root, aid)
        if old and not str(old.get("sourceKey") or "").startswith("G"):
            bad.append("这一条已经有人写过，不覆盖")
        out.append(_row(x["name"], aid, r, bad, warn, raw=raw, kind="page"))
    return out, [], []


# ---------------------------------------------------------------- 词条和特征

LEGACY_F01_AXIS_ALIASES = {
    "流派": "school",
    "媒介": "medium",
    "形态": "form",
    "造型语言": "shape",
    "技法": "craft",
    "气质": "mood",
    "地域": "culture",
    "时代": "era",
    "视觉特性": "tech",
}


def _scan_term(root: Path, work: Path, t: dict[str, Any], folder: Path, d: dict[str, Any]) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    given, every = {str(x.get("编号")): x for x in d.get("词条") or []}, atlas.terms(root)
    by, state = {w["name"]: i for i, w in every.items()}, {v: k for k, v in atlas.STATES.items()}
    dest = {f["name"]: f["id"] for f in atlas.fields(root)}
    axes_by_field = {f["id"]: {a["name"]: k for k, a in atlas.axes_of(root, f["id"]).items()} for f in atlas.fields(root) if f.get("atlas")}
    if "01" in axes_by_field:
        axes_by_field["01"] = {**LEGACY_F01_AXIS_ALIASES, **axes_by_field["01"]}
    used, out = Counter(str(s.get("链接")) for r in given.values() for s in r.get("来源") or [] if isinstance(s, dict)), []
    for x in t["items"]:
        wid, r = x["target"], given.get(x["target"])
        if r is None:
            out.append(_row(x["name"], wid, {}, ["没交"], [], kind="term"))
            continue
        bad, texts = _words(r)
        warn: list[str] = []
        if hit := sorted({m[0] for k in ("一句话", "看得见的特征") for s in [r.get(k)] if s for m in VAGUE.finditer(str(s))}):
            bad.append(f"空泛说法：{'、'.join(hit)}，要换成看得见的描述")
        if r.get("名称") != x["name"]:
            bad.append(f"名称和编号对不上，{wid} 是「{x['name']}」")
        st, to = state.get(str(r.get("结论")), ""), str(r.get("归到") or "").strip()
        field_id = (every.get(wid) or {}).get("field") or "01"
        axis = axes_by_field.get(field_id) or {a["name"]: k for k, a in atlas.axes_of(root, field_id).items()}
        if field_id == "01":
            axis = {**LEGACY_F01_AXIS_ALIASES, **axis}
        raw = {"state": st, "sub": str(r.get("小类") or ""), "axis": axis.get(str(r.get("维度")), ""), "en": str(r.get("英文名") or "").strip(), "aliases": [str(v).strip() for v in r.get("别名") or [] if str(v).strip()], "say": str(r.get("一句话") or "").strip(),
               "signs": [str(v).strip() for v in r.get("看得见的特征") or [] if str(v).strip()][:5], "near": [{"id": by.get(str(n.get("词"))) or "", "name": str(n.get("词")), "diff": str(n.get("差在哪") or "").strip()} for n in r.get("容易混") or []][:2],
               "from": str(r.get("年代地域") or "").strip().replace("不确定", ""), "sources": [{"title": str(s.get("标题") or "")[:120], "url": str(s.get("链接") or "").strip(), "says": str(s.get("它怎么说") or "").strip()} for s in r.get("来源") or []], "why": str(r.get("理由") or "").strip()}
        if st in ("alias", "variant"):
            raw["to"] = by.get(to, "")
        if st == "moved":
            raw["dest"] = dest.get(to, "")
        if st not in ("own", "variant"):  # 并走、移走和存疑的不留特征，免得被当成考据过的拿去用
            raw |= {"say": "", "signs": [], "near": []}
        if len(raw["say"]) > 80:
            bad.append("「一句话」太长，60 字以内")
        bad += atlas.clean(root, wid, raw)
        raw["near"] = [{"id": n["id"], "diff": n["diff"]} for n in raw["near"]]
        if near := atlas.alike(root, wid, raw):
            warn.append(f"说明和这几个很像，可能是同一个：{'、'.join(near[:4])}")
        if many := [u for u in {s["url"] for s in raw["sources"]} if used[u] > 3]:
            warn.append(f"同一个网页撑了 {max(used[u] for u in many)} 个词，核对它是不是真的都讲到了")
        warn += [f"来源要打开核对：{s['url']}（对方说：{s['says'][:60]}）" for s in raw["sources"]]
        out.append(_row(x["name"], wid, r, bad, warn, raw=raw, kind="term"))
    says = {i["target"]: i["raw"]["say"] for i in out if i.get("raw") and i["raw"]["say"]}
    for i in out:
        if twin := [every[w]["name"] for w, s in says.items() if w != i["target"] and i["target"] in says and SequenceMatcher(None, says[i["target"]], s).ratio() > 0.7]:
            i["warn"].append(f"和这份里的 {'、'.join(twin)} 说得几乎一样")
        if (raw := i.get("raw")) and raw["state"] in ("alias", "variant") and (o := next((v for v in out if v["target"] == raw.get("to") and v.get("raw")), None)) and o["raw"]["state"] in ("alias", "moved"):
            i["bad"].append(f"「{o['name']}」在这份里也被并走或移走了，两个词不能互相指")
    return out, [], [f"清单外的不导入：{'、'.join(gone)}"] if (gone := sorted(set(given) - {x["target"] for x in t["items"]})) else []


def _scan_mark(root: Path, work: Path, t: dict[str, Any], folder: Path, d: dict[str, Any]) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    given, names, out = {str(x.get("编号")): x for x in d.get("标注") or []}, {v["name"]: v["id"] for v in _shape(root)}, []
    for x in t["items"]:
        r = given.get(x["target"])
        bad, _ = _words(r) if r else (["没交"], [])
        if r and str(r.get("造型") or "").strip() not in names:
            bad.append(f"造型只能是：{'、'.join(names)}" if r.get("造型") else f"对方分不出来：{str(r.get('看到了什么'))[:80]}")
        if r and len(str(r.get("看到了什么") or "")) < 8:
            bad.append("没写凭什么这样选")
        out.append(_row(x["name"], x["target"], r or {}, bad, [], raw={"shape": names.get(str((r or {}).get("造型") or "").strip(), "")}, kind="mark", shots=[]))
    n = Counter(i["raw"]["shape"] for i in out if i["raw"]["shape"])
    return out, [], [f"{k} 占了 {v} 张，核对是不是没认真分" for k, v in n.items() if v > 0.7 * len(out) and len(out) > 5]


# ---------------------------------------------------------------- 词条和组合案例的补图

# 大类 → 图片风格库原来的二级分类。只为让新图在旧入口里也找得到
OLD_SUB = {"A": "绘画", "B": "绘画", "C": "插画", "D": "动漫", "E": "手工", "F": "概念设计", "G": "写实摄影", "H": "3D", "I": "绘画", "J": "复古", "K": "数字艺术", "L": "手工"}
SCENE = "山脚下的小车站，一个人提着旧箱子等车，长椅上坐着一只猫，远处有山"
FRAME = "横版 16:9。画面里不要出现任何文字、标志、水印、名人或真实品牌。"


def _picture_wants(root: Path) -> list[dict[str, Any]]:
    """组合案例最先，其次是组合用到的词，再让每个小类至少有两张，最后是其余。仅针对图片风格领域 01；没考据的不画。"""
    all_terms = atlas.terms(root)
    every = {i: t for i, t in all_terms.items() if t.get("field") == "01"}
    have = atlas.linked(root)
    ready = lambda t: t["state"] in ("own", "variant") and t.get("signs")  # noqa: E731
    out = [
        {"combo": c["id"], "name": c["name"]}
        for c in atlas.combos(root)
        if c.get("role") != "demo" and all(ready(all_terms[p["id"]]) for p in atlas._parts(root, c) if p["id"] in all_terms)
    ]
    used = {p["id"] for c in atlas.combos(root) for p in atlas._parts(root, c) if p["id"] in every}
    demo = lambda i: any(x["role"] == "demo" for x in have.get(i, []))  # noqa: E731
    full = Counter(t["sub"] for i, t in every.items() if demo(i))
    rows = [t for i, t in every.items() if ready(t) and not demo(i)]
    seen: Counter[str] = Counter()
    keyed = []
    for t in rows:
        need = t["id"] not in used and full[t["sub"]] + seen[t["sub"]] < 2
        seen[t["sub"]] += need
        keyed.append((0 if t["id"] in used else 1 if need else 2, t["id"], t))
    return out + [{"term": i, "name": t["name"]} for _, i, t in sorted(keyed, key=lambda k: k[:2])]


def _picture_item(root: Path, x: dict[str, Any]) -> dict[str, Any]:
    all_terms = atlas.terms(root)
    every = {i: t for i, t in all_terms.items() if t.get("field") == "01"}
    if "combo" in x:
        c = next(c for c in atlas.combos(root) if c["id"] == x["combo"])
        combo_parts = atlas._parts(root, c)
        parts = [all_terms[p["id"]] for p in combo_parts if p["id"] in all_terms]
        # 仅对 SEE-* 特征引用调用 traits.rule，避免把跨域 W 词条（如领域 05 的 W0897）误当特征抛错
        see = [traits.rule(root, p["id"])["items"][0]["keep"] for p in combo_parts if p["id"] not in all_terms and traits.REF.fullmatch(p["id"])]
        base_group = next((t["sub"][0] for t in parts if t.get("field") == "01" and t.get("sub")), "A")
        signs, sub, say = [s for t in parts for s in (t.get("signs") or [])[:2]], OLD_SUB.get(base_group, "绘画"), c["say"]
        look, trap = "".join([say, *[f"{t['name']}：{'，'.join((t.get('signs') or [])[:2])}。" for t in parts], *see]), "只做到其中一样，别的没合进去。几样要在同一张画里同时看得出"
    else:
        t = every[x["term"]]
        signs, sub, say = t["signs"], OLD_SUB[t["sub"][0]], t["say"]
        look, n = f"{t['name']}{'（' + t['en'] + '）' if t.get('en') else ''}。{say.rstrip('。')}。{'；'.join(signs)}。", t["near"][0]
        near_name = every[n["id"]]["name"] if n.get("id") in every else str(n.get("name") or "")
        trap = f"画成了「{near_name}」。{n['diff']}"
    return {**x, "sub": sub, "say": say, "check": signs, "trap": trap, "feel": True, "files": [{"key": "a", "role": "example", "ext": "png", "subject": traits.words(root)["image"]["subject"], "ratio": "16:9", "prompt": f"{look}画面内容：{SCENE}。{FRAME}"}]}


def next_pictures(root: Path, count: int) -> str:
    """把考据好的词变成补图任务，每个任务 3 张。同一题目、同一画幅，好并排比较。"""
    from tools import look_intake as intake
    state = intake.ledger(root)["tasks"]
    busy = {i.get("term") or i.get("combo") for t in intake.plan(root)["tasks"] if (state.get(t["id"]) or {}).get("state") != "accepted" for i in t["items"]}
    rows = [x for x in _picture_wants(root) if (x.get("term") or x.get("combo")) not in busy][:count * 3]
    if not rows:
        raise lib.LookError("NOTHING_LEFT", "没有可以画的：考据过的词都有图了，或者还没有考据过的词", 404)
    q, n = queue(root), str(max(map(int, intake.plan(root)["batches"])) + 1)
    q["batches"][n] = {"name": "图片风格补图", "priority": "高", "open": True}
    for k in range(0, len(rows), 3):
        items = [_picture_item(root, x) for x in rows[k:k + 3]]
        q["tasks"].append({"id": f"G{n}{k // 3 + 1:02}", "batch": int(n), "type": "style-image", "lib": "V01", "title": re.sub(r"[\\/:*?\"<>|\s]+", " ", "、".join(i["name"] for i in items))[:40], "goal": "同一个题目换画法，每条一张，让人一眼看出这种画法的特征。并把详情写完整", "items": items})
    lib._cache._atomic_write_json(lib.base(root) / "production/queue.json", q)
    return n


def drawn(root: Path, it: dict[str, Any], aid: str, row: dict[str, Any]) -> None:
    """补图入库后，连到词条或组合，并记下看图特征。"""
    if it.get("term"):
        atlas.link(root, it["term"], aid, "demo", it["say"])
    if it.get("combo"):
        atlas.show(root, it["combo"], aid)
    vals, given = {}, row.get("看图特征") or {}
    for d in traits.dims(root, "image"):
        vals |= {d["id"]: v["id"] for v in d["values"] if v["name"] == str(given.get(d["name"]) or "").strip()}
    if vals:
        traits.mark(root, aid, vals)


SCAN: dict[str, Callable[..., Any]] = {"works": _scan_works, "topic": _scan_topic, "source": _scan_source, "sample": _scan_sample, "page": _scan_page, "term": _scan_term, "mark": _scan_mark}
LIST = {"works": "作品", "topic": "作品", "source": "项目", "sample": "样片", "page": "详情页", "term": "词条", "mark": "标注"}


def scan(root: Path, work: Path, t: dict[str, Any], folder: Path, d: dict[str, Any]) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    try:
        rows, bad, warn = SCAN[t["type"]](root, work, t, folder, d)
    except (AttributeError, TypeError, KeyError, ValueError) as e:
        return [], [f"条目.json 的写法和任务单对不上：{type(e).__name__}"], []
    if str(d.get("没做到的") or "").strip():
        warn = [*warn, f"对方说明：{str(d['没做到的'])[:300]}"]
    return rows, bad, warn


# ---------------------------------------------------------------- 入库和撤回

def _files(root: Path, rels: list[str]) -> dict[str, bytes]:
    out = {}
    for rel in rels:
        p = Path(root) / rel
        for f in [p] if p.is_file() else sorted(x for x in p.rglob("*") if x.is_file()) if p.is_dir() else []:
            out[str(f.relative_to(root))] = f.read_bytes()
    return out


def _track(root: Path, keep: Path, rels: list[str], do: Callable[[], str]) -> tuple[str, list[dict[str, str]]]:
    """做一次入库，记下哪些文件变了、原来是什么。中途出错就照底还原。"""
    before = _files(root, rels)

    def diff() -> dict[str, bytes]:
        after = _files(root, rels)
        return {k: after.get(k, b"") for k in {*before, *after} if before.get(k) != after.get(k)}
    try:
        got = do()
    except BaseException:
        for rel in diff():
            if rel in before:
                (Path(root) / rel).write_bytes(before[rel])
            else:
                (Path(root) / rel).unlink(missing_ok=True)
        raise
    rows = []
    for rel, now in sorted(diff().items()):
        row = {"path": rel, "sha": hashlib.sha256(now).hexdigest(), "before": ""}
        if rel in before:
            old = keep / rel
            old.parent.mkdir(parents=True, exist_ok=True)
            old.write_bytes(before[rel])
            row["before"] = str(old.relative_to(root))
        rows.append(row)
    return got, rows


def undo(root: Path, x: dict[str, Any]) -> str:
    """照底还原。返回空表示撤了；否则是撤不了的原因。"""
    if x.get("kind") == "term":  # 几百个词在同一个文件里，只还原这一个，不动别的
        return atlas.restore(root, x["id"], x["before"], x["after"])
    if x.get("kind") == "mark":
        traits.mark(root, x["id"], {"shape": x["before"]})
        return ""
    from tools import look_intake as intake
    now = {f["path"]: Path(root) / f["path"] for f in x["files"]}
    if any(not p.is_file() or hashlib.sha256(p.read_bytes()).hexdigest() != f["sha"] for f, p in zip(x["files"], now.values())):
        return "入库以后又被改过，先处理后来的改动"
    if x.get("kind") == "sample" and intake._cited(root, x["id"]):
        return "有作品或配方在用"
    for f in x["files"]:
        p = Path(root) / f["path"]
        if f["before"]:
            shutil.copyfile(Path(root) / f["before"], p)
        else:
            p.unlink()
            if p.parent.name != "library" and not any(p.parent.iterdir()):
                p.parent.rmdir()
    return ""


def put(root: Path, work: Path, t: dict[str, Any], i: dict[str, Any], key: str, saw: str, ids: dict[str, str]) -> dict[str, Any]:
    """一条入库。返回要写进台账的内容。ids 是同一份交付里已经入库的作品：片名 → 编号。"""
    keep = lib.base(root) / "production/rolled-back" / f"{t['id']}-{re.sub(r'[^0-9]', '', lib.now())[:14]}"
    who, kind = TYPES[t["type"]]["who"], i["kind"]
    if kind == "term":
        old = {k: v for k, v in atlas.term(root, i["target"]).items() if k != "field"}
        new = atlas.save(root, i["target"], {**i["raw"], "sourceKey": key, "checked": {"by": "本方抽查", "at": lib.now()[:10], "how": saw}})
        return {"id": i["target"], "kind": kind, "files": [], "before": old, "after": new, "saw": saw}
    if kind == "mark":
        old = traits.feel(root).get(i["target"], {}).get("shape", "")
        traits.mark(root, i["target"], i["raw"])
        return {"id": i["target"], "kind": kind, "files": [], "before": old, "saw": saw}
    if kind == "works":
        rels = ["library/works"]

        def do() -> str:
            return works.save(root, {**i["raw"], "sourceKey": key, "checked": {"by": "本方抽查", "at": lib.now()[:10], "how": saw}}, by=who)["id"]
    elif kind == "topic":
        rels = [f"library/front/{i['target']}.json"]

        def do() -> str:
            return front.publish(root, i["target"], ids, i["claims"], i["answers"])
    elif kind == "source":
        rels = ["library/open"]

        def do() -> str:
            v = osrc.save(root, {**i["raw"], "sourceKey": key, "checked": {"at": lib.now()[:10], "how": saw}}, by=who)
            for n, p in enumerate(i["parts"], 1):
                osrc.add_run(root, v["id"], p["name"], p["file"], Path(p["shot"]), f"{t['id'].lower()}-{n}.jpg", p["saw"])
            return v["id"]
    elif kind == "sample":
        sid = i["sid"]
        rels = [f"library/samples/{sid}", f"library/evidence/{sid}.json"]

        def do() -> str:
            dst, src = lib.base(root) / "samples" / sid, Path(i["src"])
            dst.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src / "sample.js", dst / "sample.js")
            if (src / "assets").is_dir():
                shutil.copytree(src / "assets", dst / "assets", dirs_exist_ok=True)
            lib._cache._atomic_write_json(dst / "manifest.json", {**i["manifest"], "sourceKey": key})
            smp.loops(root, [sid])
            if not (got := smp.verify(root, sid))["pass"]:
                raise lib.LookError("EXPORT_FAILED", f"导出的画面和预览对不上，差 {got['offShare']:.2%}", 500)
            return sid
    else:
        rels = [f"library/pages/{i['target']}.json"]

        def do() -> str:
            return pages.save(root, {**i["raw"], "sourceKey": key}, by=who)["id"]
    aid, files = _track(root, keep, rels, do)
    return {"id": aid, "kind": kind, "files": files, "saw": saw}


def shots_html(i: dict[str, Any], src: Callable[[Path], str], e: Callable[[Any], str]) -> str:
    return "".join(f'<figure><img src="{src(Path(s["path"]))}"><figcaption>{e("第 " + str(s["clip"]) + " 段" if isinstance(s["clip"], int) else s["clip"])}，{e(Path(s["path"]).name)}</figcaption></figure>' for s in i.get("shots") or [])
