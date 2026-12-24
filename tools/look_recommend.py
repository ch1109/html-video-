"""风格检索与推荐（S30）。本机规则推理：意图、属性、否定词、可行性。不调用大模型，也不假装理解了没认出的部分。

Agent 可以把自己理解出的意图结构化后传入 `intent`，走同一套打分。
"""
from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from tools import look_library as lib

MOODS: dict[str, tuple[str, ...]] = {
    "克制": ("克制", "极简", "简约", "简洁", "干净", "留白", "低调"), "高级": ("高级", "质感", "精致", "高端", "奢", "考究"),
    "年轻": ("年轻", "新鲜", "潮", "现代", "时髦"), "活泼": ("活泼", "轻快", "俏皮", "明亮", "欢快"),
    "温暖": ("温暖", "暖", "亲切", "温馨", "柔和"), "冷静": ("冷静", "理性", "清晰", "专业"),
    "科技": ("科技", "未来", "赛博", "数码", "智能"), "怀旧": ("怀旧", "复古", "老式", "老旧", "老派", "老照片", "老电影", "年代感", "胶片"),
    "东方": ("东方", "国风", "中式", "传统", "水墨", "古典"), "手作": ("手作", "手绘", "手工", "纸", "质朴"),
    "戏剧": ("戏剧", "张力", "震撼", "冲击", "电影感", "大气"), "神秘": ("神秘", "悬疑", "暗黑", "诡"),
    "梦幻": ("梦幻", "唯美", "浪漫", "诗意"), "权威": ("权威", "严谨", "可信", "官方", "正式", "庄重"),
    "有趣": ("有趣", "幽默", "好玩", "搞怪", "搞笑", "趣味"), "杂志": ("杂志", "编辑", "排版", "刊物", "版面"),
    "治愈": ("治愈", "放松", "安静", "舒缓", "平静"), "热烈": ("热烈", "热血", "激情", "燃", "热闹"),
    "前卫": ("前卫", "先锋", "实验", "大胆", "个性"),
}
CONTENTS: dict[str, tuple[str, ...]] = {
    "政策": ("政策", "法规", "条文", "条例", "法律", "公文", "文件", "新规", "监管", "合规", "解读", "合同", "条款", "协议"),
    "数据": ("数据", "税率", "成本", "金额", "对比两", "图表", "统计", "比例", "增长", "排名", "业绩", "报表", "财报"),
    "产品": ("产品", "新品", "发布", "硬件", "功能"), "软件": ("软件", "app", "界面", "saas", "系统", "工具", "网站", "ai产品"),
    "教学": ("教学", "步骤", "流程", "怎么办理", "教程", "课程", "讲解", "知识", "培训", "学习"), "人物": ("人物", "采访", "访谈", "纪录", "创始人", "口述"),
    "旅行": ("旅行", "旅游", "出差", "vlog", "行程", "探店"), "品牌": ("品牌", "理念", "形象", "企业文化"),
    "观点": ("观点", "口播", "评论", "金句", "演讲"), "故事": ("故事", "剧情", "短剧", "寓言", "回忆"),
    "音乐": ("音乐", "歌", "专辑", "播客", "演出"), "节日": ("节日", "春节", "新年", "中秋", "圣诞", "祝福", "婚礼"),
    "文化": ("文化", "历史", "文博", "艺术", "展览", "非遗", "人文"), "科普": ("科普", "科学", "原理", "医学", "天文", "地理", "怎么发生", "为什么会", "月食", "日食"),
    "商业": ("商业", "招商", "营销", "电商", "促销", "公司", "汇报", "财务", "跨境"), "自然": ("自然", "环保", "植物", "动物", "节气"),
    "游戏": ("游戏",), "城市": ("城市", "街区", "建筑"), "时尚": ("时尚", "穿搭", "美妆"), "美食": ("美食", "餐饮", "咖啡", "茶", "食品"),
    "片头": ("片头", "开场", "预告"),
}
# 可被否定的手法。左边是概念，右边是资产文字里代表它的词；识别用户否定与资产特征共用一张表
CONCEPTS: dict[str, tuple[str, ...]] = {
    "翻页": ("翻页", "翻面", "翻转", "翻动", "折页", "折缝", "逐页", "书页", "翻书", "立体书"), "闪烁": ("闪烁", "频闪", "高频切换", "快闪", "闪动", "闪白"),
    "故障": ("故障", "撕裂", "错位通道", "通道错位"), "霓虹": ("霓虹",), "粒子": ("粒子", "光点", "万千光点"), "三维": ("三维", "3d", "立体", "体素"),
    "渐变": ("渐变",), "弹跳": ("弹跳", "回弹", "弹性"), "卡通": ("卡通", "萌", "像素", "漫画"), "手绘": ("手绘", "蜡笔", "铅笔", "涂鸦"),
    "旋转": ("旋转",), "打字机": ("打字", "逐行输出", "光标"), "撞色": ("撞色", "高饱和", "红黄"), "玻璃": ("玻璃", "磨砂"), "水墨": ("水墨", "墨迹", "墨色"),
    "滚动": ("滚动", "纵向接力", "视差"), "拼贴": ("拼贴", "撕纸", "贴纸", "剪报"), "黑底": ("黑底", "纯黑", "暗色", "深色底", "黑场"), "网格": ("网格",),
    "人物": ("人偶", "立绘", "角色"), "散落": ("落字", "落在", "散落", "碰撞", "重力"),
}
# 用户点名想看到的画面。左边是说法，右边两组：用户会怎么说、资产文字里怎么写。用双字词，免得“海报”“上海”误中
SUBJECTS: dict[str, tuple[tuple[str, ...], tuple[str, ...]]] = {
    "星空": (("星空", "星星", "银河", "星河", "宇宙", "太空"), ("星空", "星河", "星球", "宇宙", "太空", "银河")),
    "海洋": (("海洋", "大海", "深海", "海底", "海边", "海浪"), ("深海", "海洋", "水母", "海浪", "冰川")),
    "水面": (("湖", "水面", "涟漪", "池塘", "河流", "溪"), ("湖", "涟漪", "水面", "锦鲤", "静水", "倒映")),
    "雨": (("下雨", "雨天", "雨夜", "雨声", "雨滴"), ("雨滴", "雨夜")), "雪": (("下雪", "雪天", "雪景", "落雪", "雪山", "滑雪"), ("落雪", "雪中", "滑雪", "雪花")),
    "森林": (("森林", "树林", "大树", "树木"), ("森林", "树冠", "树木", "枝条", "生长之树")), "花草": (("花草", "鲜花", "花朵", "花园", "樱花", "草原", "草地"), ("花园", "樱花", "花瓣", "草原", "蒲公英", "苔藓", "花叶", "草浪")),
    "天空": (("天空", "云海", "云朵", "日出", "日落", "夕阳", "晚霞"), ("云海", "云层", "日出", "蓝天", "极光", "夕阳", "落日")),
    "沙漠": (("沙漠", "沙丘"), ("沙丘", "流沙")), "夜晚": (("夜晚", "夜色", "夜空", "深夜", "萤火虫"), ("夜", "萤火虫", "天灯", "星空", "星河")),
    "房间": (("房间", "小屋", "室内", "家里"), ("房间", "小屋", "窗景", "剖屋")),
    "风景": (("风景", "景色", "山水", "大自然"), ("云海", "草原", "湖泊", "沙丘", "森林", "海洋", "深海", "星河", "极光", "樱花", "山水", "田园")),
}
SPOKEN = {"翻页": ("翻页", "翻书", "翻面", "翻转"), "三维": ("三维", "3d", "立体"), "卡通": ("卡通", "幼稚", "低幼", "像素", "漫画"),
          "闪烁": ("闪", "频闪"), "撞色": ("撞色", "花哨", "艳"), "弹跳": ("弹跳", "弹来弹去", "q弹"), "粒子": ("粒子",), "黑底": ("黑底", "太暗", "暗色", "深色")}
# “不要沉闷”这类否定落在气质和类别上
AVOID_FEEL = {
    "沉闷": {"formality": 3, "energy": 1, "moods": ("年轻", "杂志", "戏剧")}, "传统": {"names": ("S072", "S080", "S064"), "moods": ("年轻", "前卫")},
    "企业宣传片": {"names": ("S064", "S072", "S080", "S075")}, "企业": {"names": ("S064", "S072", "S080")}, "ppt": {"names": ("S072", "S080")},
    "老套": {"names": ("S064", "S072", "S080", "S070"), "moods": ("前卫", "年轻")}, "吵": {"maxEnergy": 2}, "快": {"maxEnergy": 2}, "拥挤": {"maxDensity": 2},
    "复杂": {"maxDensity": 2}, "严肃": {"maxFormality": 2}, "可爱": {"names": (), "avoidMoods": ("活泼",)}, "冷": {"avoidMoods": ("冷静", "科技")},
}
NEGATION = re.compile(r"(?:不要|不想要|不想|不用|别用|别|避免|拒绝|去掉|禁止|不能有|不能|没有|不喜欢|无需|少用)([^，。；！？,.;!?\n]{1,24})")
KEEP = {
    "quote": (("原文", "引文", "出处", "逐字", "条文原句", "原句"), "保留原文与出处"), "voice": (("口播", "配音", "人声"), "以口播为主"),
    "footage": (("实拍", "素材", "照片", "视频素材"), "有实拍素材"), "bilingual": (("双语", "中英", "英文字幕"), "中英双语"),
}
QUOTE_STYLES = {"S203": 3.0, "S184": 2.0, "S029": 0.8, "S236": 0.4, "S071": 0.8}
OFFLINE = {"Blender", "Live2D", "Spine", "DragonBones", "CesiumJS", "Spline (@splinetool/runtime)", "Rive", "PlayCanvas", "Babylon.js"}
_FACETS: dict[tuple[str, int], dict[str, dict[str, Any]]] = {}


def facets(root: Path) -> dict[str, dict[str, Any]]:
    f = lib.base(root) / "facets.txt"
    if not f.is_file():
        return {}
    key = (str(f), f.stat().st_mtime_ns)
    if key not in _FACETS:
        out = {}
        for line in f.read_text(encoding="utf-8").splitlines():
            if not line.strip() or line.startswith("#"):
                continue
            i, moods, density, energy, formality, contents = line.split()
            out[i] = {"moods": moods.split(","), "density": int(density), "energy": int(energy), "formality": int(formality),
                      "contents": contents.split(","), "basis": "ai"}
        _FACETS.clear()
        _FACETS[key] = out
    return _FACETS[key]


def concepts_in(text: str) -> set[str]:
    t = text.lower()
    return {c for c, words in CONCEPTS.items() if any(w in t for w in words)}


def asset_text(a: dict[str, Any]) -> str:
    return " ".join(str(a.get(k) or "") for k in ("name", "visual", "action", "constraint", "category", "use", "role"))


# 风格名字里会直接出现、但不属于上面几张表的说法
NAMED = ("体育", "赛事", "像素", "赛博", "敦煌", "剪纸", "皮影", "黑板", "木偶", "黏土", "毛毡", "乐高", "积木", "万圣", "情人节", "毕业", "地图", "漫画", "绘本", "水彩", "油画", "素描")


def named_words(text: str) -> list[str]:
    """用户说的词若正好在风格名字里，是最直接的线索。只认已知词，不拿任意字去碰。"""
    known = {w for table in (MOODS, CONTENTS, CONCEPTS) for ws in table.values() for w in ws} | set(NAMED)
    return sorted(w for w in known if len(w) > 1 and w in text)


def _subjects(text: str, side: int) -> list[str]:
    return [k for k, pair in SUBJECTS.items() if any(w in text for w in pair[side])]


def asset_concepts(a: dict[str, Any]) -> set[str]:
    out = concepts_in(" ".join(str(a.get(k) or "") for k in ("name", "visual", "action")))
    if set(a.get("tech") or []) & {"Three.js", "Blender", "React Three Fiber"}:
        out.add("三维")
    return out


def parse(text: str) -> dict[str, Any]:
    """一句话 → 结构化意图。没认出的词原样返回，不猜。"""
    low = text.lower().strip()
    avoid_c, avoid_feel, avoid_s, spans = set(), [], [], []
    for m in NEGATION.finditer(low):
        phrase = m[1]
        hit = concepts_in(phrase) | {c for c, ws in SPOKEN.items() if any(w in phrase for w in ws)}
        feel = [k for k in AVOID_FEEL if k in phrase]
        subj = _subjects(phrase, 0)
        avoid_s += subj
        if hit or feel or subj:
            avoid_c |= hit
            avoid_feel += feel
            spans.append(m.span())
        elif words := [k for k, ws in MOODS.items() if any(w in phrase for w in ws)]:
            avoid_feel += [f"气质:{w}" for w in words]
            spans.append(m.span())
    rest = low
    for a, b in reversed(spans):
        rest = rest[:a] + " " + rest[b:]
    moods = [k for k, ws in MOODS.items() if any(w in rest for w in ws)]
    contents = [k for k, ws in CONTENTS.items() if any(w in rest for w in ws)]
    keep = [k for k, (ws, _) in KEEP.items() if any(w in rest for w in ws)]
    subjects = [k for k in _subjects(rest, 0) if k not in avoid_s]
    aspect = "9:16" if re.search(r"竖屏|竖版|9[:：]16|手机", rest) else "16:9" if re.search(r"横屏|横版|16[:：]9", rest) else ""
    ids = re.findall(r"\b[se]\d{3}\b", rest)
    return {"text": text, "contents": contents, "moods": moods, "words": named_words(rest), "subjects": subjects, "avoidSubjects": list(dict.fromkeys(avoid_s)), "keep": keep, "avoid": sorted(avoid_c), "avoidFeel": list(dict.fromkeys(avoid_feel)),
            "aspect": aspect, "ids": [i.upper() for i in ids], "understood": bool(moods or contents or subjects or avoid_s or named_words(rest) or keep or avoid_c or avoid_feel or ids)}


def _clean_intent(raw: dict[str, Any]) -> dict[str, Any]:
    out = {"text": str(raw.get("text") or "")[:500], "aspect": raw.get("aspect") or "", "ids": raw.get("ids") or [], "understood": True}
    for k, allowed in (("contents", CONTENTS), ("moods", MOODS), ("subjects", SUBJECTS), ("avoidSubjects", SUBJECTS), ("keep", KEEP), ("avoid", CONCEPTS)):
        v = raw.get(k) or []
        if not isinstance(v, list) or (bad := [x for x in v if x not in allowed]):
            raise lib.LookError("INVALID_INTENT", f"{k} 只能取：{'、'.join(allowed)}" + (f"；不认识 {'、'.join(map(str, bad))}" if isinstance(v, list) else ""))
        out[k] = v
    out["words"] = named_words(out["text"]) if not (out["avoid"] or out["avoidSubjects"] or raw.get("avoidFeel")) else []
    out["avoidFeel"] = [str(x) for x in raw.get("avoidFeel") or []]
    return out


def _cost(a: dict[str, Any], has_sample: bool) -> tuple[str, float, str]:
    if has_sample:
        return "低", 1.2, "已有可运行样片，可直接换文案试演"
    tech = set(a.get("tech") or [])
    if "Blender" in tech or tech and tech <= OFFLINE:
        return "高", -0.8, "要先离线渲染三维画面，改一次重渲一次"
    if tech & {"Three.js", "React Three Fiber", "OGL", "regl", "Curtains.js", "@react-three/postprocessing"}:
        return "中高", -0.3, "要写三维或着色器画面"
    if a.get("category") == "实拍与剪辑":
        return "中", -0.4, "效果取决于你有没有合适的实拍素材"
    return "中", 0.0, "用网页图形即可制作，还没有现成样片"


def recommend(root: Path, text: str = "", *, intent: dict[str, Any] | None = None, count: int = 3) -> dict[str, Any]:
    it = _clean_intent(intent) if intent else parse(text)
    if not it["understood"]:
        return {"intent": it, "items": [], "message": "没认出内容、气质或要避开的东西。可以写清是什么内容、想要什么感觉、不要什么。"}
    fx, smp = facets(root), lib.samples(root)
    assets = {i: a for i, a in lib.load_all(root).items() if a["kind"] == "style"}
    ban_names, ban_moods, caps, bonus = set(), set(), {"energy": 3, "density": 3, "formality": 3}, set()
    for w in it["avoidFeel"]:
        if w.startswith("气质:"):
            ban_moods.add(w[3:])
            continue
        r = AVOID_FEEL.get(w) or {}
        ban_names |= set(r.get("names") or ())
        ban_moods |= set(r.get("avoidMoods") or ())
        bonus |= set(r.get("moods") or ())
        for k in caps:
            caps[k] = min(caps[k], r.get("max" + k.capitalize(), 3))
    rows, blocked = [], 0
    floor = 1.5 if it["contents"] else 1.0  # 没说内容时，对上一种感觉（1.3 分）就值得看
    for i, a in assets.items():
        f = {**(fx.get(i) or {"moods": [], "density": 2, "energy": 2, "formality": 2, "contents": []})}
        tags = [t for t in a.get("tags") or []]
        f["moods"] = list(dict.fromkeys([*f["moods"], *[t for t in tags if t in MOODS]]))
        f["contents"] = list(dict.fromkeys([*f["contents"], *[t for t in tags if t in CONTENTS]]))
        own, seen = asset_concepts(a), set(_subjects(f"{a['name']} {a.get('visual') or ''}", 1))
        for e in a.get("effects") or []:
            own |= asset_concepts(lib.get(root, e))
        # 点名要“像素”、只是不要“漫画”时，同属一个概念的像素风格不该一起排除
        clash = {k for k in own & set(it["avoid"]) if not any(w in CONCEPTS[k] and w in a["name"] for w in it["words"])}
        if clash or seen & set(it["avoidSubjects"]) or i in ban_names or ban_moods & set(f["moods"]) or any(f[k] > caps[k] for k in caps):
            blocked += 1
            continue
        c, m = set(it["contents"]) & set(f["contents"]), set(it["moods"]) & set(f["moods"])
        score = 2.4 * len(c) - (1.6 if it["contents"] and not c else 0) + 1.3 * len(m) + 0.5 * len(bonus & set(f["moods"]))
        shown = [k for k in it["subjects"] if k in seen]
        score += 1.8 * len(shown)
        if "沉闷" in it["avoidFeel"] and f["energy"] == 1:
            score -= 0.8
        why = [f"画面里就有{'、'.join(shown)}"] if shown else []
        if name := [w for w in it["words"] if w in a["name"].lower()]:
            score += 2.6 if c else 4 + (1.6 if it["contents"] else 0)  # 点名的画风，不因内容标签没写到而扣分
            why.insert(0, f"本来就是“{name[0]}”风格")
        if c:
            why.append(f"适合{'、'.join(sorted(c))}内容")
        if m:
            why.append(f"气质对得上：{'、'.join(sorted(m))}")
        if "quote" in it["keep"]:
            q = QUOTE_STYLES.get(i, 0)
            score += q
            if q >= 2:
                why.append("原文和出处一直留在画面里")
        if "bilingual" in it["keep"] and i == "S182":
            score += 3
            why.append("专为中英双行设计")
        if "footage" in it["keep"] and a.get("category") == "实拍与剪辑":
            score += 1.5
            why.append("围绕实拍素材组织画面")
        if "voice" in it["keep"] and i in ("S180", "S234", "S222", "S236"):
            score += 1.2
            why.append("动作跟着口播重音走")
        cost, plus, cost_note = _cost(a, i in smp)
        m_aspects = (smp.get(i) or {}).get("aspects")
        cond = []
        if it["aspect"] and m_aspects and it["aspect"] not in m_aspects:
            cond.append(f"现有样片没有 {it['aspect']} 版式，要重新排")
        cond += ((a.get("spec") or {}).get("limits") or [])[:2]
        if a.get("category") == "实拍与剪辑":
            cond.append("需要自备实拍素材")
        if i in it["ids"]:
            score += 10
            why.insert(0, "你点名的编号")
        if score > floor and why:
            rows.append({"id": i, "score": score + plus, "asset": a, "facets": f, "why": why, "cost": cost, "costNote": cost_note, "conditions": cond})
    rows.sort(key=lambda r: (-r["score"], r["id"]))
    picked: list[dict[str, Any]] = []
    while rows and len(picked) < count:
        def value(r):  # 与已选的越像，扣得越多：三个方向要真的不一样
            near = 0.0
            for p in picked:
                near = max(near, 1.6 * (r["asset"]["category"] == p["asset"]["category"]) + 0.5 * len(set(r["facets"]["moods"]) & set(p["facets"]["moods"]))
                           + 0.4 * (r["facets"]["energy"] == p["facets"]["energy"]) + 0.3 * (r["facets"]["density"] == p["facets"]["density"]))
            return r["score"] - near
        best = max(rows, key=value)
        rows.remove(best)
        picked.append(best)
    items = []
    for r in picked:
        a, f = r["asset"], r["facets"]
        risk = []
        if "权威" in f["moods"] and "年轻" in it["moods"] and "年轻" not in f["moods"]:
            risk.append("偏稳重，要靠字号对比和节奏把年轻感做出来")
        if "政策" in it["contents"] and f["formality"] == 1:
            risk.append("气质较随意，放原文时容易显得不可信")
        if f["density"] == 1 and "数据" in it["contents"]:
            risk.append("画面很空，数据多时要拆成几镜")
        if not (a.get("spec") or {}).get("dims"):
            risk.append("目前只有一句话描述，细节要靠 Agent 判断，先出小样再定")
        diff = {1: "节奏慢，停得久", 2: "节奏适中", 3: "节奏快，动作多"}[f["energy"]] + "；" + {1: "一次只放一句话", 2: "图文各半", 3: "信息密"}[f["density"]]
        items.append({"id": a["id"], "revision": a["revision"], "name": a["name"], "visual": a.get("visual"), "why": r["why"], "difference": diff, "conditions": r["conditions"],
                      "risks": risk, "cost": r["cost"], "costNote": r["costNote"], "hasSample": a["id"] in smp, "effects": a.get("effects") or [],
                      "score": round(r["score"], 2), "basis": "属性由 AI 推断"})
    heard = [f"内容：{'、'.join(it['contents'])}"] * bool(it["contents"]) + [f"感觉：{'、'.join(it['moods'])}"] * bool(it["moods"]) + [f"画面：{'、'.join(it['subjects'])}"] * bool(it["subjects"]) + [KEEP[k][1] for k in it["keep"]] \
        + [f"不要：{'、'.join([*it['avoid'], *it['avoidSubjects'], *[w.removeprefix('气质:') for w in it['avoidFeel']]])}"] * bool(it["avoid"] or it["avoidSubjects"] or it["avoidFeel"])
    return {"intent": it, "heard": heard, "excluded": blocked, "items": items,
            "message": "" if items else "按这些条件没有合适的，试着去掉一两个限制。" if it["contents"] or it["moods"] or it["subjects"] or it["words"] or it["keep"] else "只听到了不要什么。再补一句是什么内容，或想要什么感觉。"}


def similar(root: Path, aid: str, count: int = 6) -> list[dict[str, Any]]:
    fx, all_ = facets(root), lib.load_all(root)
    me, a = fx.get(aid), all_.get(aid)
    if not a:
        raise lib.LookError("ASSET_NOT_FOUND", f"没有找到 {aid}", 404)
    out = []
    for i, b in all_.items():
        if i == aid or b["kind"] != a["kind"]:
            continue
        s = 0.8 * len(set(a.get("tech") or []) & set(b.get("tech") or [])) + 1.2 * len(asset_concepts(a) & asset_concepts(b))
        if me and (f := fx.get(i)):
            s += len(set(me["moods"]) & set(f["moods"])) + 0.8 * len(set(me["contents"]) & set(f["contents"])) + 0.4 * (me["energy"] == f["energy"])
        if s > 0.9:
            out.append((s, i))
    out.sort(key=lambda x: (-x[0], x[1]))
    return [{"id": i, "name": all_[i]["name"], "score": round(s, 2)} for s, i in out[:count]]


def search(root: Path, q: str = "", *, kind: str = "", category: str = "", mood: str = "", content: str = "", tech: str = "", state: str = "",
           ids: list[str] | None = None) -> list[dict[str, Any]]:
    """编号直达优先，其次名称，再次全文；技术名可反查，动效与风格互查。"""
    fx, smp, sk = facets(root), lib.samples(root), lib.sketch_index(root)
    q = q.strip().lower()
    terms = [t for t in re.split(r"[\s,，、]+", q) if t]
    moods = {k for k, ws in MOODS.items() if q and any(w in q for w in ws)}
    contents = {k for k, ws in CONTENTS.items() if q and any(w in q for w in ws)}
    rows = []
    for i, a in lib.load_all(root).items():
        f = fx.get(i) or {}
        tags = a.get("tags") or []
        if kind and a["kind"] != kind or category and a.get("category") != category or ids is not None and i not in ids:
            continue
        if mood and mood not in [*f.get("moods", []), *tags] or content and content not in [*f.get("contents", []), *tags]:
            continue
        if tech and tech not in (a.get("tech") or []) and a.get("name") != tech:
            continue
        st = lib.states(root, a, smp, sk)
        if state and not st.get(state):
            continue
        score = 0.0
        if terms:
            name, body = a["name"].lower(), " ".join([asset_text(a), *(a.get("tech") or []), *tags]).lower()
            for t in terms:
                score += 100 if t == i.lower() else 40 if t == name else 14 if t in name else 5 if t in body else 0
            score += 3 * len(moods & set(f.get("moods", []))) + 3 * len(contents & set(f.get("contents", [])))
            if not score:
                continue
        rows.append((score + 2 * st["previewable"] + st["specified"], a, f, st))
    rows.sort(key=lambda r: (-r[0], "SET".index(r[1]["id"][0]), int(r[1]["id"][1:])))
    return [{"id": a["id"], "kind": a["kind"], "revision": a["revision"], "name": a["name"], "category": a.get("category", ""),
             "line": a.get("visual") or a.get("action") or a.get("role") or "", "use": a.get("use", ""), "tech": a.get("tech") or [],
             "effects": a.get("effects") or [], "exampleStyle": a.get("exampleStyle", ""), "tags": a.get("tags") or [], "facets": f, "states": st} for _, a, f, st in rows]
