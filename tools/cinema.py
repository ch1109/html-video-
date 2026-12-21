"""三维摄影棚。只按已有脚本与镜头信息给出道具建议，不推断未知数值。"""
from __future__ import annotations

import re
from tools import scenography

SETS = {
    "loupe": ("档案放大镜", "把两个对象叠在一起，沿关键行检查差异。"),
    "folio": ("合同与封蜡", "纸页对齐后再落印，突出核对过程。"),
    "scale": ("黄铜天平", "两端先偏移再收稳，让观众看清权衡关系。"),
    "thread": ("线索与图钉", "沿口播次序串起相关物件，末尾收紧线索。"),
    "dates": ("双台历", "两本台历先后翻页，比较原文中的时长。"),
    "chain": ("金属链环", "镜头贴近中心链环，再拉开看清环扣。"),
    "compass": ("航海罗盘", "沿刻度推近，指针越过目标再回稳。"),
    "orbit": ("行星仪", "用不同轨道和遮挡关系表现周期与尺度。"),
}
WORLDS = {
    "archive": {"name":"暗房铜器","note":"深绿刻度与暖铜反光，突出证物和核对动作。"},
    "scroll": {"name":"朱日山水","note":"纸色留白、层山与朱日，留意浅色道具边缘。"},
    "atlas": {"name":"深蓝星图","note":"星轨与冷银材质，留意细线和轨道重叠。"},
}
WORLD_CUES = {
    "scroll":r"山水|水墨|山川|江南|古诗|诗词|节气|书法|古镇|宣纸|故宫|山河|国风",
    "atlas":r"太空|星空|星系|行星|星球|宇宙|航天|地球|引力|太阳系|天文|卫星|星轨",
    "archive":r"合同|协议|证据|审计|发票|档案|留痕|验收|账单|核验|凭证",
}


def world_advice(rows):
    """每镜每方向只取最强的一条依据，重复台词不增加权重。"""
    evidence = {key: [] for key in WORLD_CUES}
    for i, row in enumerate(rows):
        if row.get("gap"):
            continue
        fields = [("画面意图",row.get("intent") or "",3),("镜名",row["title"],2),
                  ("台词","".join(x["text"] for x in row["lines"]),1)]
        for key, pattern in WORLD_CUES.items():
            for label, part, weight in fields:
                if match := re.search(pattern, part):
                    evidence[key].append(dict(shot=i+1,source=label,word=match.group(),weight=weight))
                    break
    scores = {k:sum(item["weight"] for item in hits) for k,hits in evidence.items()}
    winners = [k for k,v in scores.items() if v and v==max(scores.values())]
    choice = winners[0] if len(winners)==1 else None
    if choice:
        hit = max(evidence[choice],key=lambda item:item["weight"])
        reason = f'第 {hit["shot"]} 镜{hit["source"]}提到「{hit["word"]}」，全片有 {len(evidence[choice])} 镜相关。'
    else:
        reason = "多种题材线索相当，建议同帧比较。" if winners else "题材线索不足，建议同帧比较。"
    return dict(world=choice,reason=reason,evidence=evidence)


LIGHTS = {"amber": "暖金侧光", "moon": "冷月轮廓光", "window": "窗边日光"}
VIEWS = {"sweep": "斜向推近", "top": "正俯视", "still": "固定机位"}
RULES = (
    ("dates",r"天数|日期|日历|台历|[一二三四五六七八九十两半0-9]个?月|(?:天|周).{0,6}(?:天|周)|工期|耗时"),
    ("chain",r"证据链|供应链|链环|链条|锁链|闭环"),
    ("thread",r"留痕|线索|追踪|溯源|交付物|串联"),
    ("scale",r"权衡|天平|轻重|实质|利弊|公平|平衡|取舍"),
    ("loupe",r"对不上|核验|查验|差异|检查|调查|细节|侦探|寻找|真相"),
    ("folio",r"合同|发票|票据|文件|协议|账单|签字|文书|凭证"),
    ("compass",r"导航|航线|探索|出发|旅|地图|方向|路线|海洋|远方|航海|路径"),
    ("orbit",r"地球|周期|时间|循环|行星|星空|恒星|宇宙|天文|太阳|轨道|引力|尺度"),
)
DURATION = re.compile(r"(?:[零〇一二三四五六七八九十百千万两半]+|\d+(?:\.\d+)?)(?:个)?(?:小时|分钟|星期|工作日|天|周|月|年|秒)")


def proposal(row, previous=None):
    title = row["title"]
    lines = "".join(x["text"] for x in row["lines"])
    candidates = {}
    for label, part in (("镜名", title), ("画面意图", row.get("intent") or ""), ("台词", lines)):
        for prop, pattern in RULES:
            if match := re.search(pattern, part):
                candidates.setdefault(prop, f"{label}中的「{match.group()}」")
    # 明确的镜名优先。无指定物件时，才用其他原文线索减少连续重复。
    first = next(iter(candidates), "orbit")
    prop = first
    if first == previous and len(candidates)>1 and not candidates[first].startswith("镜名"):
        prop = list(candidates)[1]
    reason = candidates.get(prop, "缺少明确物件，先试抽象轨道，请核对")
    if prop != first:
        reason += "，换个物件承接上一镜"
    durations = []
    for part in (title,lines):
        matches = list(dict.fromkeys(DURATION.findall(part)))
        if len(matches)>=2:
            durations = matches
            break
    marks = sorted({x["frame"] for x in row["cues"] if row["startFrame"] <= x["frame"] < row["endFrameExclusive"]})
    return {"prop":prop, "reason":reason, "alternatives":[k for k in candidates if k!=prop],
            "values":durations if len(durations)==2 else [], "contract":"合同" in title+lines, "marks":marks,
            "records":all(x in title+lines for x in ("邮件","交付物","验收"))}


def light_plan(prop, space="bare"):
    if space=="harbor":
        return {"spot":.54,"contact":.44,"reason":"给桥面和水面留出反光余量"}
    if space=="vault":
        return {"spot":.72,"contact":.61,"reason":"压暗舱门边缘，突出扣合动作"}
    if prop in ("dates","thread"):
        return {"spot":.33,"contact":.38,"reason":"保持多处文字同时可读"}
    if prop in ("folio","loupe"):
        return {"spot":.46,"contact":.43,"reason":"保留纸面纹理，分开纸页与桌面"}
    return {"spot":.74,"contact":.59,"reason":"收暗周边，让金属轮廓承接重音"}


def lens(config):
    if not isinstance(config,dict) or set(config)-{"start","end","aperture","grade","zoom","spot","contact"}:
        raise ValueError("摄影参数无效")
    result={"start":[0,0,.7],"end":[0,0,.7],"zoom":1,"aperture":.55,"grade":0,"spot":0,"contact":0,**config}
    if not all(scenography.vector(result[k]) for k in ("start","end")):
        raise ValueError("焦点需要三个坐标，范围为正负 5")
    for k,lo,hi in (("zoom",.8,1.45),("aperture",0,1),("grade",-1,1),("spot",0,1),("contact",0,1)):
        if type(result[k]) not in (float,int) or not lo<=result[k]<=hi:
            raise ValueError("请检查景别、虚化强度、色调和光影强度")
    return result


def settings(raw, shots):
    if not isinstance(raw,dict) or set(raw) - {"props","light","view","scenes","lenses","world","spaces"}:
        raise ValueError("摄影棚设置无效")
    light, view = raw.get("light","amber"), raw.get("view","sweep")
    if not isinstance(light,str) or light not in LIGHTS or not isinstance(view,str) or view not in VIEWS:
        raise ValueError("请选择已有光位与机位")
    props = raw.get("props",{})
    if not isinstance(props,dict) or any(not isinstance(k,str) or not re.fullmatch(r"0|[1-9]\d{0,5}",k)
        or int(k)>=len(shots) or shots[int(k)].get("gap") or not isinstance(v,str) or v not in SETS
        for k,v in props.items()):
        raise ValueError("镜头或道具不存在")
    config={"light":light,"view":view,"props":props}
    if "world" in raw:
        if not isinstance(raw["world"],str) or raw["world"] not in WORLDS:
            raise ValueError("请选择已有美术风格")
        config["world"]=raw["world"]
    if "spaces" in raw:
        spaces=raw["spaces"]
        if not isinstance(spaces,dict) or any(
                not isinstance(k,str) or not re.fullmatch(r"0|[1-9]\d{0,5}",k)
                or int(k)>=len(shots) or shots[int(k)].get("gap")
                or not isinstance(v,str) or v not in scenography.SPACES for k,v in spaces.items()):
            raise ValueError("请核对镜头和场景空间")
        config["spaces"]=spaces
    if "scenes" in raw:
        config["scenes"]=scenography.validate(raw["scenes"],shots)
    if "lenses" in raw:
        lenses=raw["lenses"]
        if not isinstance(lenses,dict) or any(not isinstance(k,str) or not re.fullmatch(r"0|[1-9]\d{0,5}",k)
                or int(k)>=len(shots) or shots[int(k)].get("gap") for k in lenses):
            raise ValueError("摄影镜头不存在")
        config["lenses"]={k:lens(v) for k,v in lenses.items()}
    return config


def annotate(rows, saved):
    config = settings({k:v for k,v in saved.items() if k!="scenes"},rows) if isinstance(saved,dict) else settings(saved,rows)
    designs={}
    previous = last_prop = None
    for i,row in enumerate(rows):
        if row.get("gap"):
            previous = last_prop = None
            continue
        shot = proposal(row,previous)
        shot["suggested"] = shot["prop"]
        shot["prop"] = config["props"].get(str(i),shot["prop"])
        shot.update(space=config.get("spaces",{}).get(str(i),"bare"),world=config.get("world","archive"),light=config["light"],view=config["view"])
        # 手动换道具不改动下一镜的自动建议，确保试拍和保存使用相同画面。
        shot["repeat"] = shot["prop"] == last_prop
        previous, last_prop = shot["suggested"], shot["prop"]
        row["studio"] = shot
        design=scenography.design(row)
        if design:
            designs[str(i)]=design
    config=settings(saved,rows)
    for k,item in config.get("lenses",{}).items():
        rows[int(k)]["studio"]["lens"]=item
    for k,scene in config.get("scenes",{}).items():
        rows[int(k)]["studio"]["scene"]=scene
    return {"sets":{k:{"name":v[0],"action":v[1]} for k,v in SETS.items()},
            "spaces":{k:{"name":v[0],"action":v[1]} for k,v in scenography.SPACES.items()},
            "lightPlans":{k:light_plan(k) for k in SETS},
            "spaceLights":{k:light_plan(None,k) for k in ("harbor","vault")},
            "spacePlan":scenography.space_plan(rows),"worlds":WORLDS,"advice":world_advice(rows),"designs":designs,"lights":LIGHTS,"views":VIEWS,"settings":config}
