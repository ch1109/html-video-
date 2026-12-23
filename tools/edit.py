"""Frame based editing. A revision becomes visible only after timeline.json is replaced."""

from __future__ import annotations

import copy
import hashlib
import os
import json
import math
import re
import shutil
import sys
import uuid
from datetime import datetime
from pathlib import Path

from tools import edit_media as media
from tools import project_meta, edit_recovery
from tools._atomic import write_json as write
from tools._fingerprint import file_sha256
from tools import _workspace as api
from tools.workbench_feedback import project_lock

Error = api.WorkbenchError
NUMBERS = {
    "x": (-50000, 50000),
    "y": (-50000, 50000),
    "scale": (0.01, 20),
    "rotation": (-36000, 36000),
    "opacity": (0, 1),
    "volume": (0, 1),
    "fontSize": (1, 3000),
    "width": (1, 30000),
    "height": (1, 30000),
    "crop": (0, 49),
    "blur": (0, 100),
    "strength": (0, 1),
}
FIELDS = set(NUMBERS) | set(
    "id kind track name start duration offset src text color font fontSrc muted locked fieldLocks keyframes visualRanges gainRanges fadeIn fadeOut animation shape sceneId shotId params cue canvasSrc group".split()
)


CATALOG = json.loads((Path(__file__).resolve().parents[1]/"workbench/editor/motion.json").read_text())
EFFECT_FIELDS = set("transition transitionFrames transitionMode enter exit loopMotion enterFrames exitFrames period fx strength ease curve damping stiffness animation fadeIn fadeOut blur".split())
FIELDS.update(EFFECT_FIELDS | set("previous data keyword graphic titleStyle".split()))


def validate_motion(c):
    require(c.get('transitionMode','hold') in ('motion','hold'))
    for k, group in [("transition","transition"),("enter","enter"),("exit","exit"),("loopMotion","loop"),("graphic","graphic"),("titleStyle","title"),("fx","fx")]:
        require(c.get(k,"none")=="none" or c[k] in CATALOG[group],f"未知效果 {k}")
    for k in ("enterFrames","exitFrames","period","transitionFrames"):
        if k in c: integer(c[k], 2 if k=='transitionFrames' else 1, 36000)
    for k in ("keyword","data","previous"):
        require(isinstance(c.get(k,''),str) and len(c.get(k,''))<=500)
    require(c.get('ease','linear') in ('linear','in','out','smooth','spring','bezier'))
    for k,hi in [('damping',100),('stiffness',1000)]:
        if k in c: integer(c[k],1,hi)
    if 'curve' in c:
        a=c['curve']; require(isinstance(a,list) and len(a)==4 and all(type(n) in (float,int) and 0<=n<=1 for n in a),'控制点应为 0 至 1')
    if 'strength' in c: numeric('strength',c['strength'])
    require(c.get('animation','none') in ('none','rise','zoom','pulse','wipe'))
    for k in ('fadeIn','fadeOut'):
        if k in c: integer(c[k])
    if 'blur' in c: numeric('blur',c['blur'])


def presets(root,action,a):
    folder=api.safe_resolve(root,'media/edit-presets')
    if action=='effects':
        return {'catalog':CATALOG,'shared':[read(f) for f in sorted(folder.glob('*.json')) if not f.is_symlink()]}
    patch=a['patch'];name=a['name'].strip()
    require(isinstance(patch,dict) and bool(patch) and set(patch)<=EFFECT_FIELDS and 0<len(name)<=40,'请提供名称和有效的效果参数')
    validate_motion(patch)
    item=dict(name=name,id=uuid.uuid4().hex,patch=patch)
    write(folder/(item['id']+'.json'),item)
    return item


def require(cond, msg="剪辑参数无效"):
    if not cond:
        raise Error("EDIT_INVALID", msg)


def integer(n, lo=0, hi=100000000):
    require(type(n) is int and lo <= n <= hi, f"需要 {lo} 至 {hi} 之间的整数帧或序号")
    return n



def read(path):
    return json.loads(path.read_text())


def writable(p):
    api._ensure_writable(p)
    if project_meta.load_cfg(p).get("status") == "approved":
        raise Error("EDIT_APPROVED", "已验收，请复制后编辑", 409)


def get(p, init=False):
    path = api.safe_resolve(p, "edit/timeline.json")
    cfg = project_meta.load_cfg(p)
    keep = init and not project_meta.readonly_reason(p) and cfg.get("status") != "approved"
    if path.exists():
        t = read(path)
        # Content is unchanged, so the revision and the export fingerprint stay the same.
        if keep and media.pin_canvas(p, t, legacy=True):
            media.save_canvas(p, t, migrated=True)
            write(path, t)
        return t
    require(cfg, "找不到项目")
    t = media.seed(p, cfg)
    if keep:
        store(p, t)
    return t


def store(p, t):
    """First write of a seeded timeline."""
    media.pin_canvas(p, t)
    media.save_canvas(p, t)
    write(api.safe_resolve(p, "edit/timeline.json"), t)


def snapshot(t):
    return {k: v for k, v in t.items() if k not in ("history", "undo", "redo")}


def historical(p, t, r):
    integer(r, 0, t["revision"])
    doc = (
        copy.deepcopy(snapshot(t))
        if r == t["revision"]
        else read(api.safe_resolve(p, f"edit/history/{r}.json"))
    )
    media.pin_canvas(p, doc, legacy=True)
    return doc


def index(items):
    return {c["id"]: c for c in items}


def numeric(k, n):
    require(
        k in NUMBERS
        and type(n) in (float, int)
        and math.isfinite(n)
        and NUMBERS[k][0] <= n <= NUMBERS[k][1],
        f"{k} 超出有效范围",
    )


LOCK_FIELDS = {
    'text': ('text', 'params'),
    'position': ('x', 'y'),
    'timing': ('start', 'duration', 'offset'),
    'volume': ('volume', 'muted', 'gainRanges', 'fadeIn', 'fadeOut'),
}
VISUAL_KEYS = {'x', 'y', 'opacity', 'scale'}


def validate_layers(c):
    locks = c.get('fieldLocks', [])
    require(isinstance(locks, list) and all(k in LOCK_FIELDS for k in locks)
            and len(locks) == len(set(locks)), '属性锁无效')
    ranges = c.get('visualRanges', {})
    require(isinstance(ranges, dict) and set(ranges) <= VISUAL_KEYS)
    if ranges:
        require(c['kind'] not in ('audio', 'pending'), '需要可见画面片段')
    for k, spans in ranges.items():
        require(isinstance(spans, list))
        end = 0
        for r in spans:
            require(isinstance(r, dict) and set(r) == {'start','end','value'})
            start = integer(r['start'], end, c['duration'] - 1)
            end = integer(r['end'], start + 1, c['duration'])
            numeric(k, r['value'])


def check_fields(x, y, old, new, human):
    locks = x.get('fieldLocks', [])
    if not human and locks != y.get('fieldLocks', []):
        raise Error('EDIT_LOCKED', '属性锁由用户管理', 409)
    for group in locks:
        fields = LOCK_FIELDS[group]
        changed = not y or x['kind'] != y.get('kind') or any(x.get(k) != y.get(k) for k in fields)
        for k in fields:
            for layer in ('keyframes', 'visualRanges'):
                changed |= x.get(layer, {}).get(k) != y.get(layer, {}).get(k)
            if len(x.get('keyframes', {}).get(k, [])) > 1:
                changed |= any(x.get(prop) != y.get(prop) for prop in ('ease','curve','damping','stiffness'))
        if group == 'volume' and y:
            changed |= any(bool(old[x['track']].get(k)) != bool(new[y['track']].get(k)) for k in ('muted','hidden'))
        if changed:
            label = {'text':'文字','position':'位置','timing':'时间','volume':'音量'}[group]
            raise Error('EDIT_LOCKED', f"片段 {x['id']} 的{label}已锁定", 409)


def visual_edit(c, op):
    lo = integer(op['start'], c['start'], c['start'] + c['duration'] - 1) - c['start']
    hi = integer(op['end'], c['start'] + lo + 1, c['start'] + c['duration']) - c['start']
    values = op['values']
    require(isinstance(values, dict) and values and set(values) <= VISUAL_KEYS, '需要指定区间画面属性')
    require(c['kind'] not in ('audio','pending'))
    ranges = c.setdefault('visualRanges', {})
    for k, value in values.items():
        spans = []
        for r in ranges.get(k, []):
            if r['start'] < lo:
                spans.append(dict(r, end=min(r['end'], lo)))
            if r['end'] > hi:
                spans.append(dict(r, start=max(r['start'], hi)))
        if value is not None:
            numeric(k, value)
            spans.append(dict(start=lo, end=hi, value=value))
        if spans:
            ranges[k] = sorted(spans, key=lambda r: r['start'])
        else:
            ranges.pop(k, None)
    if not ranges:
        c.pop('visualRanges', None)


def validate(p, t):
    tracks = index(t["tracks"])
    require(
        set(tracks) == set(media.TRACKS) and len(tracks) == len(t["tracks"]), "轨道无效"
    )
    for k in ("width", "height", "fps"):
        integer(t[k], 1)
    require(
        t["background"] == "transparent"
        or re.fullmatch(r"#[A-Fa-f0-9]{6}", t["background"])
    )
    require(len(index(t["clips"])) == len(t["clips"]), "片段 ID 重复")
    items=index(t['clips'])
    for c in t["clips"]:
        validate_motion(c)
        validate_layers(c)
        if c.get('transition','none')!='none':
            prev=items.get(c.get('previous'))
            require(prev and prev['track']==c['track'] and prev['start']+prev['duration']==c['start'] and all(x['kind'] not in ('audio','pending') for x in (c,prev)), '转场需要同轨相邻的两个画面，请先移除转场或对齐剪辑点')
            integer(c['transitionFrames'],2,min(prev['duration'],c['duration']))
        require(not (set(c) - FIELDS), f"未知属性 {set(c) - FIELDS}")
        require(
            re.fullmatch(r"[A-Za-z0-9_-]{1,100}", c["id"]) and c["track"] in tracks,
            "片段 ID 或轨道无效",
        )
        require(
            c["kind"]
            in ("video", "image", "canvas", "audio", "shape", "text", "pending"),
            "片段类型无效",
        )
        require("start" in c and "offset" in c, "片段需要起始帧和素材入点")
        for k in ("start", "duration", "offset", "fadeIn", "fadeOut", "cue"):
            integer(c.get(k, 0), int(k == "duration"))
        if "gainRanges" in c:
            require(c["kind"] in ("audio", "video") and isinstance(c["gainRanges"], list), "区间音量仅适用于音视频")
            last_end = 0
            for span in c["gainRanges"]:
                require(isinstance(span, dict) and set(span) in ({"start", "end", "gain"}, {"start", "end", "gain", "ramp"}))
                start = integer(span["start"], last_end, c["duration"] - 1)
                last_end = integer(span["end"], start + 1, c["duration"])
                numeric("volume", span["gain"])
                if "ramp" in span:
                    ramp = span["ramp"]
                    require(isinstance(ramp, dict) and set(ramp) == {"start", "end", "frames", "left", "right"})
                    integer(ramp["start"], -100000000, start)
                    integer(ramp["end"], last_end, 200000000)
                    integer(ramp["frames"], 1, min(3, (ramp["end"] - ramp["start"] - 1) // 2))
                    for side in ("left", "right"):
                        numeric("volume", ramp[side])
                        require(ramp[side] <= 1)
        if "params" in c:
            require(
                c["kind"] == "canvas" and isinstance(c["params"], dict), "镜头参数无效"
            )
        for k in ("muted", "locked"):
            require(type(c.get(k, False)) is bool)
        for k in ("name", "font", "text", "group", "sceneId", "shotId"):
            require(isinstance(c.get(k, ""), (str, type(None))))
        for k in set(c) & NUMBERS.keys():
            numeric(k, c[k])
        require(
            re.fullmatch(r"#[0-9a-fA-F]{6}", c.get("color", "#ffffff")), "颜色格式错误"
        )
        require(c.get("animation", "none") in ("none", "rise", "zoom", "pulse", "wipe"))
        require(c.get("shape", "circle") in ("circle", "rect", "line"))
        require(isinstance(c.get("keyframes", {}), dict))
        for k, points in c.get("keyframes", {}).items():
            require(isinstance(points, list))
            last = -100000001
            for point in points:
                last = integer(point["frame"], last + 1)
                numeric(k, point["value"])
        if c["kind"] in ("video", "image", "audio"):
            require(c.get("src"), "片段缺少素材引用")
        for key in ("src", "fontSrc"):
            if key not in c:
                continue
            f = media.source(p, c[key])
            typ = media.kind(f)
            require(
                (typ == "font")
                if key == "fontSrc"
                else typ == c["kind"]
                or (typ == "video" and c["kind"] in ("audio", "canvas")),
                "素材类型不匹配",
            )
            if key == "src" and typ in ("audio", "video") and f.exists():
                info = media.meta(f)
                require(c["kind"] != "audio" or info["audio"], "视频没有音轨")
                require(
                    c["offset"] + c["duration"]
                    <= round(info["seconds"] * t["fps"]) + 1,
                    "片段超过素材时长",
                )
        require("canvasSrc" not in c or c["kind"] == "canvas", "只有独立动画可以固定画布版本")
        if c["kind"] == "canvas":
            _, cues = media.canvas(p, c.get("canvasSrc"))
            require(c.get("cue", -1) in range(len(cues)), "找不到动画镜头")
            begin = sum(q["frames"] for q in cues[: c["cue"]])
            require(
                begin <= c["offset"]
                and c["offset"] + c["duration"] <= begin + cues[c["cue"]]["frames"],
                "裁剪超出动画镜头范围",
            )
            require(
                all(
                    isinstance(v, str) and isinstance(cues[c["cue"]].get(k), str)
                    for k, v in c["params"].items()
                ),
                "只能调整公开的动画字段",
            )
    t["duration"] = max(
        [c["start"] + c["duration"] for c in t["clips"]] or [t["fps"] * 5]
    )


def refs(t):
    return {c[k] for c in t["clips"] for k in ("src", "fontSrc") if k in c}


def missing(p, t):
    return sorted(r for r in refs(t) if not media.source(p, r).is_file())


def check_locks(before, after, human):
    old, new = index(before["tracks"]), index(after["tracks"])
    a, b = index(before["clips"]), index(after["clips"])

    def protected(x, y):
        if not x.get("locked"):
            return False
        return x != y and not (
            human
            and not y.get("locked")
            and {k: v for k, v in x.items() if k != "locked"}
            == {k: v for k, v in y.items() if k != "locked"}
        )

    for i, x in old.items():
        if protected(x, new.get(i)) or (
            x.get("locked") and list(old).index(i) != list(new).index(i)
        ):
            raise Error("EDIT_LOCKED", f"{x['name']}轨已锁定", 409)
    for i in a.keys() | b.keys():
        x, y = a.get(i, {}), b.get(i, {})
        check_fields(x, y, old, new, human)
        if protected(x, y) or (
            x != y and any(old.get(c.get("track"), {}).get("locked") for c in (x, y))
        ):
            raise Error("EDIT_LOCKED", f"片段 {i} 或所在轨道已锁定", 409)
        if x.get("locked") and any(
            old[x["track"]].get(k) != new[x["track"]].get(k)
            for k in ("hidden", "muted")
        ):
            raise Error("EDIT_LOCKED", f"片段 {i} 已锁定", 409)
    if not human and any(
        c.get("locked") and not index(before[k]).get(c["id"], {}).get("locked")
        for k in ("tracks", "clips")
        for c in after[k]
    ):
        raise Error("EDIT_LOCKED", "锁定由用户管理", 409)


def crop_ranges(c, start, end):
    """Keep half-open ranges in clip-local coordinates when the clip is cut."""
    for key, spans in list(c.get('visualRanges', {}).items()):
        kept = [dict(r, start=max(start,r['start'])-start, end=min(end,r['end'])-start)
                for r in spans if r['end'] > start and r['start'] < end]
        if kept:
            c['visualRanges'][key] = kept
        else:
            del c['visualRanges'][key]
    if not c.get('visualRanges'):
        c.pop('visualRanges', None)
    ranges = []
    for r in c.get("gainRanges", []):
        if r["end"] <= start or r["start"] >= end:
            continue
        part = dict(r, start=max(start, r["start"]) - start, end=min(end, r["end"]) - start)
        # Keep original ramp coordinates even if a cut lands inside a fade.
        if "ramp" in r:
            ramp = r["ramp"]
            part["ramp"] = dict(ramp, start=ramp["start"] - start, end=ramp["end"] - start)
        ranges.append(part)
    if ranges:
        c["gainRanges"] = ranges
    else:
        c.pop("gainRanges", None)


def gain_at(c, frame):
    for span in c.get("gainRanges", []):
        if span["start"] <= frame < span["end"]:
            target = span["gain"]
            if ramp := span.get("ramp"):
                for side, distance in (("left", frame - ramp["start"]), ("right", ramp["end"] - 1 - frame)):
                    if distance < ramp["frames"]:
                        return target + (ramp[side] - target) * (ramp["frames"] - distance) / (ramp["frames"] + 1)
            return target
    return 1


def set_gain(c, op):
    require(c["kind"] in ("audio", "video"), "区间音量仅适用于音视频")
    limit = c["start"] + c["duration"]
    start = integer(op["start"], c["start"], limit - 1)
    end = integer(op["end"], start + 1, limit)
    numeric("volume", op["gain"])
    lo, hi = start - c["start"], end - c["start"]
    frames = min(integer(op.get("rampFrames", 0), 0, 3), (hi - lo - 1) // 2)
    spans = []
    for r in c.get("gainRanges", []):
        if r["start"] < lo:
            spans.append(dict(r, end=min(lo, r["end"])))
        if r["end"] > hi:
            spans.append(dict(r, start=max(hi, r["start"])))
    if op["gain"] != 1:
        span = dict(start=lo, end=hi, gain=op["gain"])
        if frames:
            span["ramp"] = dict(start=lo, end=hi, frames=frames,
                                left=gain_at(c, lo - 1), right=gain_at(c, hi))
        spans.append(span)
    merged = []
    for r in sorted(spans, key=lambda item: item["start"]):
        if (merged and "ramp" not in r and "ramp" not in merged[-1]
                and merged[-1]["end"] == r["start"] and merged[-1]["gain"] == r["gain"]):
            merged[-1]["end"] = r["end"]
        else:
            merged.append(r)
    if merged:
        c["gainRanges"] = merged
    else:
        c.pop("gainRanges", None)


def shift_keys(c, delta):
    # Translate the original knots, including those outside the visible window.
    # A new knot at the cut would restart the easing curve on the right.
    for points in c.get("keyframes", {}).values():
        for point in points:
            point["frame"] -= delta


def ripple_shift(t, target, selected):
    tracks = index(t["tracks"])
    require(isinstance(selected, list) and target["track"] in selected
            and all(isinstance(k, str) and k in tracks for k in selected)
            and len(set(selected)) == len(selected), "请选择包含当前轨道的有效轨道列表")
    for key in selected:
        if tracks[key].get("locked"):
            raise Error("EDIT_LOCKED", f"{tracks[key]['name']}轨已锁定", 409)
    end = target["start"] + target["duration"]
    following = []
    for clip in t["clips"]:
        if clip is target or clip["track"] not in selected:
            continue
        if clip["start"] + clip["duration"] <= target["start"]:
            continue
        name = tracks[clip["track"]]["name"]
        if clip.get("locked"):
            raise Error("EDIT_LOCKED", f"{name}轨的片段 {clip['id']} 已锁定", 409)
        require(clip["start"] >= end, f"{name}轨有片段与删除区间重叠，请先调整或取消勾选该轨")
        following.append(clip)
    for clip in following:
        clip["start"] -= target["duration"]


def edit_audio_pair(t, c, o):
    clips = t['clips']
    if o['op'] == 'moveLinked':
        require(c.get('group'), '请先关联片段')
        delta = integer(o['start']) - c['start']
        members = [x for x in clips if x.get('group') == c['group']]
        require(len(members) > 1, '找不到关联片段')
        for x in members:
            x['start'] = integer(x['start'] + delta)
        return
    require(c['kind'] == 'video', '请选择视频片段')
    if o['op'] == 'detachAudio':
        require(not c.get('muted'), '视频已静音，请核对已有音轨')
        tracks = index(t['tracks'])
        target = o.get('track', 'voice')
        require(target in ('voice','music','sfx'), '请选择音频轨道')
        require(not any(tracks[k].get(flag) for k in (target,c['track']) for flag in ('muted','hidden')),
                '源轨或目标轨已静音或隐藏')
        sound = {k: copy.deepcopy(c[k]) for k in ('src','offset','duration','start','volume','fadeIn','fadeOut',
                 'gainRanges','ease','curve','stiffness','damping') if k in c}
        if 'volume' in c.get('keyframes', {}):
            sound['keyframes'] = dict(volume=copy.deepcopy(c['keyframes']['volume']))
        sound.update(id=o.get('newId') or uuid.uuid4().hex, kind='audio', track=target,
                     name=(c.get('name') or c['id']) + ' · 原声')
        c['muted'] = True
        clips.append(sound)
        return
    audio = index(clips)[o['audioId']]
    require(c.get('muted') and audio['kind'] == 'audio' and
            all(audio.get(k) == c.get(k) for k in ('src','offset','duration')),
            '请选择同源、入点和时长一致的原声，画面须静音')
    if o['op'] == 'unlinkAudio':
        require(c.get('group') and audio.get('group') == c['group'], '音画未关联')
        audio.pop('group')
        if not any(x is not c and x.get('group') == c['group'] for x in clips):
            c.pop('group')
    else:
        require(not audio.get('group'), '请先解除原声的现有关联')
        require(not any(x['kind'] == 'audio' and x.get('group') and x['group'] == c.get('group')
                        and x.get('src') == c.get('src') for x in clips), '该画面已关联同源原声')
        c['group'] = audio['group'] = c.get('group') or uuid.uuid4().hex
        audio['start'] = c['start']


def edit_captions(t, o, human):
    items = index(t['clips'])
    def caption(key):
        c = items[key]
        require(c['kind'] == 'text' and c['track'] == 'caption', '请选择独立字幕')
        return c
    if o['op'] == 'captions':
        ids = o['ids']
        style = o.get('style', {})
        delta = integer(o.get('delta', 0), -100000000)
        require(isinstance(ids,list) and ids and len(set(ids)) == len(ids), '请选择不重复的字幕')
        require(isinstance(style,dict) and set(style) <= {'font','fontSize','color','x','y','titleStyle'}
                and (style or delta), '需要平移帧数或字幕样式')
        for key in ids:
            c = caption(key)
            require(not any(c.get('keyframes',{}).get(k) or c.get('visualRanges',{}).get(k) for k in style),
                    '所选属性已有关键帧或区间覆盖，请单独核对')
            operation(t,dict(op='update',id=key,patch=dict(style,start=integer(c['start']+delta))),human)
        return
    c = caption(o['id'])
    if o['op'] == 'splitCaption':
        text = c['text']
        at = integer(o['index'], 1, len(text)-1)
        require(text[:at].strip() and text[at:].strip(), '请在两段文字之间拆分')
        right = o.get('newId') or uuid.uuid4().hex
        operation(t,dict(op='split',id=c['id'],frame=o['frame'],newId=right),human)
        c['text'] = text[:at]
        index(t['clips'])[right]['text'] = text[at:]
        return
    other = caption(o['nextId'])
    require(c['start']+c['duration'] == other['start'], '只能合并首尾相接的字幕')
    require(not any(x.get('previous') == other['id'] for x in t['clips']), '请先移除相邻转场')
    for x in (c, other):
        require(not any(x.get(k) for k in ('keyframes','visualRanges','previous','transitionFrames')),
                '字幕含曲线、区间覆盖或转场，请先单独核对')
    require(not any(x['id'] not in (c['id'], other['id']) and x['track'] == 'caption'
                    and x['start'] < other['start'] + other['duration'] and x['start'] + x['duration'] > c['start']
                    for x in t['clips']), '字幕区间存在重叠，请先核对')
    require(not c.get('fadeOut') and not other.get('fadeIn'), '请先移除接缝处的淡入淡出')
    ignored = {'id','name','text','duration','start','offset','fadeIn','fadeOut','shotId','sceneId'}
    require(all(c.get(k) == other.get(k) for k in (c.keys() | other.keys()) - ignored), '请先统一字幕样式和关联')
    c['text'] += other['text']
    c['duration'] += other['duration']
    c['fadeOut'] = other.get('fadeOut',0)
    t['clips'].remove(other)


def operation(t, o, human):
    op = o["op"]
    clips = t["clips"]
    tracks = t["tracks"]
    cid = o.get("id")
    patch = o.get("patch", {})
    require(isinstance(patch, dict) and "id" not in patch)
    if not human and ("locked" in patch or "fieldLocks" in patch):
        raise Error("EDIT_LOCKED", "锁定由用户管理", 409)
    if op in ("captions", "splitCaption", "mergeCaption"):
        return edit_captions(t, o, human)
    if op == "track":
        tr = index(tracks)[cid]
        require(
            set(patch) <= set(("muted", "hidden", "locked"))
            and all(type(v) is bool for v in patch.values())
        )
        tr.update(patch)
        if "index" in o:
            tracks.remove(tr)
            tracks.insert(integer(o["index"], 0, len(tracks)), tr)
        return
    if op == "add":
        c = dict(offset=0) | o["clip"]
        c.setdefault("id", uuid.uuid4().hex)
        require(c["id"] not in index(clips), "片段 ID 重复")
        clips.append(c)
        return
    c = index(clips)[cid]
    if c.get("locked") and not (
        human and op == "update" and patch == {"locked": False}
    ):
        raise Error("EDIT_LOCKED", f"片段 {cid} 已锁定", 409)
    if op in ("detachAudio", "linkAudio", "unlinkAudio", "moveLinked"):
        return edit_audio_pair(t, c, o)
    if op == "rangeVisual":
        visual_edit(c, o)
    elif op == "rangeGain":
        set_gain(c, o)
    elif op in ("delete", "rippleDelete"):
        if op == "rippleDelete":
            ripple_shift(t, c, o.get("tracks"))
        for neighbor in clips:
            if neighbor.get('previous')==cid:
                for k in ('transition','transitionFrames','transitionMode','previous'): neighbor.pop(k,None)
        clips.remove(c)
    elif op == "split":
        at = integer(o["frame"], c["start"] + 1, c["start"] + c["duration"] - 1)
        delta = at - c["start"]
        right = copy.deepcopy(c)
        right.update(
            id=o.get("newId") or uuid.uuid4().hex,
            start=at,
            offset=c["offset"] + delta,
            duration=c["duration"] - delta,
            fadeIn=0,
        )
        for k in ('transition','transitionFrames','transitionMode','previous'): right.pop(k,None)
        for neighbor in clips:
            if neighbor.get('previous')==cid: neighbor['previous']=right['id']
        crop_ranges(right, delta, c["duration"])
        crop_ranges(c, 0, delta)
        shift_keys(right, delta)
        c.update(duration=delta, fadeOut=0)
        clips.insert(clips.index(c) + 1, right)
    elif op == "move":
        c.update(start=integer(o["start"]), track=o.get("track", c["track"]))
    elif op == "trim":
        lo = o.get("start", c["start"])
        delta = lo - c["start"]
        end = o.get("end", c["start"] + c["duration"])
        crop_ranges(c, delta, end - c["start"])
        shift_keys(c, delta)
        c.update(
            start=lo,
            duration=end - lo,
            offset=max(0, c["offset"] + delta)
            if c["kind"] in ("image", "text", "shape", "pending")
            else c["offset"] + delta,
        )
    elif op == "update":
        if "font" in patch and "fontSrc" not in patch:
            c.pop("fontSrc", None)
        if "params" in patch:
            patch = {**patch, "params": {**c.get("params", {}), **patch["params"]}}
        if "kind" in patch and c["kind"] != patch["kind"]:
            if patch["kind"] not in ("audio", "video"):
                c.pop("gainRanges", None)
            for k in ("cue", "params", "canvasSrc", "text", "fontSrc", "shape", "src"):
                c.pop(k, None)
        c.update(patch)
        if patch.get('transition')=='none':
            for k in ('transition','transitionFrames','transitionMode','previous'): c.pop(k,None)
    else:
        raise Error("EDIT_INVALID", f"未知操作 {op}")


def active_scope(p):
    path = api.safe_resolve(p, "edit/ai-scope.json")
    return read(path) if path.is_file() else None


def selection(p, t, args):
    """Describe a half-open timeline interval without changing the AI handoff."""
    rev = t["revision"]
    if "revision" in args and integer(args["revision"]) != rev:
        raise Error("EDIT_CONFLICT", "工程已更新，请重新读取选区", 409, dict(revision=rev))
    lo = integer(args["start"], 0, t["duration"] - 1)
    hi = integer(args["end"], lo + 1, t["duration"])
    tracks = index(t["tracks"])
    items = index(t["clips"])

    def locked(clip):
        return bool(clip.get("locked") or tracks[clip["track"]].get("locked"))

    clips = []
    for clip in t["clips"]:
        start = clip["start"]
        first, last = max(lo, start), min(hi, start + clip["duration"])
        if first >= last:
            continue
        track = tracks[clip["track"]]
        # Original curves retain off-clip anchors. Only visible points get
        # timeline coordinates in selectedKeys, including after a split.
        keys = {}
        for name, points in clip.get("keyframes", {}).items():
            visible = [dict(pt, frame=start + pt["frame"]) for pt in points
                       if first <= start + pt["frame"] < last]
            if visible:
                keys[name] = visible
        clips.append(dict(clip, overlap=dict(start=first, end=last), selectedKeys=keys,
                          effectiveLocked=locked(clip),
                          effectiveMuted=bool(track.get("hidden") or track.get("muted") or clip.get("muted"))))

    # Editing an outgoing clip also affects the incoming transition, even
    # when that transition starts exactly at the selection's exclusive end.
    selected = {c["id"] for c in clips}
    transitions = []
    for c in t["clips"]:
        prev = c.get("previous")
        if not prev or not c.get("transitionFrames") or c.get("transition", "none") == "none":
            continue
        if c["id"] not in selected and prev not in selected:
            continue
        end = c["start"] + c["transitionFrames"]
        transitions.append(dict(previous=prev, id=c["id"], start=c["start"], end=end,
                                transition=c["transition"], transitionMode=c.get("transitionMode", "hold"),
                                overlaps=c["start"] < hi and end > lo,
                                effectiveLocked=locked(c) or locked(items[prev])))
    return dict(revision=rev, fps=t["fps"], duration=t["duration"], start=lo, end=hi,
                aiScope=active_scope(p), tracks=t["tracks"], clips=clips, transitions=transitions)


def source_change(p, t, cfg):
    # Only replace references that can be mapped without flattening manual layers.
    latest = (cfg.get("exports") or [{}])[-1]
    if not latest.get("path") or (latest.get("render") or {}).get("engine") == "remotion-edit":
        return None
    prefix = f"projects/{p.name}/exports/"
    current = f"projects/{p.name}/{latest['path']}"
    # Canvas pictures come from the pinned page and are upgraded shot by shot.
    clips = [c for c in t["clips"] if c["kind"] != "canvas"]
    old = sorted({c["src"] for c in clips if (c.get("src") or "").startswith(prefix) and c["src"] != current})
    if not old or t.get("keptSource") == current:
        return None
    return dict(old=old, src=current, version=latest.get("version"),
                ids=[c["id"] for c in clips if c.get("src") in old])


def field_changes(before, after):
    rows = []
    for group in ("clips", "tracks"):
        left, right = index(before[group]), index(after[group])
        defaults = {"x": 0, "y": 0, "volume": 1, "gainRanges": [], "muted": False}
        for ident in sorted(left.keys() | right.keys()):
            a, b = left.get(ident, {}), right.get(ident, {})
            if a == b:
                continue
            def fields(item):
                if not item:
                    return {}
                result = {k: v for k, v in item.items() if k not in ("id", "keyframes")}
                if group == "clips":
                    for k, v in defaults.items():
                        result.setdefault(k, v)
                result.update({"keyframes." + k: v for k, v in item.get("keyframes", {}).items()})
                return result
            x, y = fields(a), fields(b)
            for key in sorted(x.keys() | y.keys()):
                if x.get(key) != y.get(key):
                    rows.append(dict(group=group, id=ident, field=key, before=x.get(key), after=y.get(key)))
        if group == "tracks" and list(left) != list(right):
            rows.append(dict(group=group, id="*", field="order", before=list(left), after=list(right)))
    return rows


def revision_pair(p, t, target):
    integer(target, 1, t["revision"])
    try:
        return historical(p, t, target - 1), historical(p, t, target)
    except FileNotFoundError as exc:
        raise Error("EDIT_INVALID", "缺少修订快照，无法比较或回退") from exc


def revert_ai(p, t, new, target):
    before, after = revision_pair(p, t, target)
    require(any(e["revision"] == target and e["source"] == "ai" and e.get("action") == "apply"
                for e in t["history"]), "只能回退 AI 提交的剪辑批次")
    a, b, live = (index(doc["clips"]) for doc in (before, after, t))
    changed = {i for i in a.keys() | b.keys() if a.get(i) != b.get(i)}
    later = {i for e in t["history"] if e["revision"] > target for i in e["ids"]}
    affected = changed | {c["track"] for c in before["clips"] + after["clips"] if c["id"] in changed}
    affected.update(c["id"] for c in t["clips"] if c.get("previous") in changed)
    conflicts = (affected & later) | {i for i in changed if live.get(i) != b.get(i)}
    if before["tracks"] != after["tracks"]:
        # Track order, visibility and sound can affect later clips without changing their IDs.
        conflicts.update(later)
        new["tracks"] = before["tracks"]
    if conflicts:
        raise Error("EDIT_CONFLICT", "后续修改与该批次冲突，未回退", 409,
                    dict(revision=t["revision"], ids=sorted(conflicts)))
    # Preserve later layers. Restore deleted layers alongside their original siblings.
    inserts = {}
    anchor = None
    for ident in a:
        if ident in changed and ident not in b:
            inserts.setdefault(anchor, []).append(a[ident])
        elif ident in live:
            anchor = ident
    clips = inserts.get(None, [])
    for c in new["clips"]:
        ident = c["id"]
        if ident in changed and ident not in a:
            continue
        clips.append(a[ident] if ident in changed else c)
        clips.extend(inserts.get(ident, []))
    new["clips"] = clips


def plan_summary(t, new, event, ops, diff, trdiff, affected, neighbors):
    old, cur = index(t["clips"]), index(new["clips"])
    impact = {
        "delete": sorted(old.keys() - cur.keys()),
        "rippleDelete": sorted({o["id"] for o in ops if o["op"] == "rippleDelete"}),
        "track": sorted(trdiff),
        "adjacentTransition": sorted({c["id"] for c in neighbors}),
    }
    for reason, fields in {
        "timing": ("start", "duration", "offset", "track"),
        "source": ("kind", "src", "cue", "canvasSrc"),
        "transition": ("previous", "transition", "transitionFrames", "transitionMode"),
        "mute": ("muted",),
    }.items():
        impact[reason] = sorted(i for i in diff & old.keys() & cur.keys()
                                if any(old[i].get(k) != cur[i].get(k) for k in fields))
    return dict(revision=t["revision"], rollbackRevision=t["revision"], durationAfter=new["duration"],
                changes=field_changes(t, new), ids=event["ids"], start=event["start"], end=event["end"],
                affectedClips=sorted({c["id"] for c in affected + neighbors}),
                highImpact={k: v for k, v in impact.items() if v})


def upgrade_canvas(p, t, o):
    c = index(t["clips"])[o["id"]]
    live = media.live_canvas(p)
    require(c["kind"] == "canvas" and c.get("canvasSrc"), "请选择独立动画片段")
    require("src" not in o or o["src"] == live, "动画源文件又有变化，请刷新后核对")
    require(c["canvasSrc"] != live, f"片段 {c['id']} 已是最新画面")
    status, reason, patch = media.canvas_upgrade(p, t, c)
    if status == "locked":
        raise Error("EDIT_LOCKED", f"片段 {c['id']} 未更新：{reason}", 409)
    require(patch, f"片段 {c['id']} 未更新：{reason}")
    c.update(patch)


def commit(p, t, action, a, human, *, dry_run=False):
    writable(p)
    rev = t["revision"]
    if integer(a["revision"]) != rev:
        changed = sorted(
            {i for e in t["history"] if e["revision"] > a["revision"] for i in e["ids"]}
        )
        raise Error(
            "EDIT_CONFLICT",
            "工程已更新，未覆盖其他人的修改",
            409,
            dict(revision=rev, ids=changed),
        )
    if not human and (bound := active_scope(p)):
        if action != "apply" or bound["revision"] != rev or a.get("scope") != bound["scope"]:
            raise Error("EDIT_OUT_OF_SCOPE", "请按用户交接的修订和范围提交，或请用户重新指定范围", 409, bound)
    t = copy.deepcopy(t)
    migrated = media.pin_canvas(p, t, legacy=True)
    new = copy.deepcopy(t)
    ops = []
    if action == "source" and human:
        change = source_change(p, t, project_meta.load_cfg(p))
        require(change and change["src"] == a.get("src"), "来源已变化，请刷新")
        if a.get("keep") is True:
            new["keptSource"] = change["src"]
        else:
            require(len(change["old"]) == 1, "有多个旧来源，请逐段替换")
            require(media.source(p, change["src"]).is_file(), "新版成片不存在，请先恢复")
            for clip in new["clips"]:
                if clip["id"] in change["ids"]:
                    require(clip["kind"] in ("video", "audio"), "请逐段核对后替换")
                    operation(new, dict(op="update", id=clip["id"], patch=dict(src=change["src"])), human)
            new.pop("keptSource", None)
    elif action == "revertai" and human:
        target = a["target"]
        revert_ai(p, t, new, target)
    elif action == "apply":
        ops = a["operations"]
        require(isinstance(ops, list) and 0 < len(ops) <= 1000, "需要一批剪辑操作")
        for o in ops:
            if o['op'] == 'detachAudio':
                src = media.source(p, index(new['clips'])[o['id']]['src'])
                require(src.is_file() and media.meta(src)['audio'], '源文件缺失或没有音轨')
            if o['op'] == 'upgradeCanvas':
                upgrade_canvas(p, new, o)
            else:
                operation(new, o, human)
        media.pin_canvas(p, new)
    else:
        if action == "restore":
            target = a["target"]
        else:
            require(new[action], "没有可撤销或重做的操作")
            target = new[action].pop()
            new["undo" if action == "redo" else "redo"].append(rev)
        new.pop("keptSource", None)
        new.update(historical(p, t, target))
    before=index(t['clips'])
    for x in new['clips']:
        old=before.get(x['id'],{})
        if any(x.get(k)!=old.get(k) for k in ('transition','previous','transitionFrames','transitionMode')) and any(before.get(i,{}).get('locked') for i in (x.get('previous'),old.get('previous'))):
            raise Error('EDIT_LOCKED','相邻镜头已锁定',409)
    check_locks(t, new, human)
    validate(p, new)
    if action in ("apply", "restore", "source", "revertai"):
        new["undo"].append(rev)
        new["redo"] = []
    old, cur = index(t["clips"]), index(new["clips"])
    diff = {i for i in old.keys() | cur.keys() if old.get(i) != cur.get(i)}
    trdiff = {
        k
        for k, v in index(t["tracks"]).items()
        if v != index(new["tracks"])[k]
        or list(index(t["tracks"])).index(k) != list(index(new["tracks"])).index(k)
    }
    # A mixed batch still needs whole-clip permission for any non-local edit.
    local_ops = [o for o in ops if o['op'] in ('rangeGain', 'rangeVisual')]
    local_only = {o['id'] for o in local_ops} - {o.get('id') for o in ops if o['op'] not in ('rangeGain','rangeVisual')}
    for cid in list(local_only):
        if (cid not in old or cid not in cur or
                any(old[cid].get(k) != cur[cid].get(k) for k in
                    (old[cid].keys() | cur[cid].keys()) - {'gainRanges','visualRanges'})):
            local_only.remove(cid)
    whole = diff - local_only
    affected = [
        c for c in t["clips"] + new["clips"] if c["id"] in whole or c["track"] in trdiff
    ]
    affected.extend(dict(id=o["id"], start=o["start"], duration=o["end"] - o["start"]) for o in local_ops)
    event = dict(
        revision=rev + 1,
        source="human" if human else "ai",
        at=datetime.now().isoformat(timespec="seconds"),
        note=str(
            a.get("note")
            or {
                "source": "保留原素材" if a.get("keep") else "更新来源成片",
                "undo": "撤销",
                "redo": "重做",
                "restore": "恢复历史版本",
                "revertai": f"回退 AI 第 {a.get('target')} 次修订",
                "apply": "调整剪辑",
            }[action]
        )[:500],
        action=action,
        ids=sorted(diff | trdiff),
        start=min((c["start"] for c in affected), default=0),
        end=max((c["start"] + c["duration"] for c in affected), default=t["duration"]),
    )
    neighbors = [c for c in t["clips"] + new["clips"]
                 if c.get("previous") in whole and c.get("transitionFrames")]
    if action == "apply" and "scope" in a:
        scope = a["scope"]
        require(isinstance(scope, dict), "需要剪辑授权范围")
        lo = integer(scope["start"], 0, t["duration"] - 1)
        hi = integer(scope["end"], lo + 1, t["duration"])
        # Include the incoming transition of every changed outgoing clip.
        outside = {c["id"] for c in affected if c["start"] < lo or c["start"] + c["duration"] > hi}
        outside.update(c["id"] for c in neighbors if c["start"] < lo or c["start"] + c["transitionFrames"] > hi)
        if outside or (trdiff and (lo or hi != t["duration"])):
            raise Error("EDIT_OUT_OF_SCOPE", "改动超出指定范围，请先确认是否扩大范围", 409,
                        dict(ids=sorted(outside | trdiff), start=lo, end=hi))
        event["scope"] = dict(start=lo, end=hi)
    if dry_run:
        return plan_summary(t, new, event, ops, diff, trdiff, affected, neighbors)
    new["revision"] = rev + 1
    new["history"].append(event)
    media.save_canvas(p, t, migrated=migrated)
    media.save_canvas(p, new)
    write(api.safe_resolve(p, f"edit/history/{rev}.json"), snapshot(t))
    write(
        api.safe_resolve(p, f"edit/history/{rev + 1}.ops.json"),
        dict(event=event, operations=ops, target=None if ops or action == "source" else target),
    )
    write(api.safe_resolve(p, "edit/timeline.json"), new)
    return new


def clone(root, p, t, a):
    pid = api.validate_ident(a["newProjectId"])
    require(not missing(p, t), "缺少素材，请先补齐后复制")
    from tools.workbench_api import clone_project_api  # 复制工程属于工作台业务，用到时才加载

    clone_project_api(root, p.name, a)
    dest = root / "projects" / pid
    doc = copy.deepcopy(snapshot(t))
    doc.update(revision=0, history=[], undo=[], redo=[])
    for c in doc["clips"]:
        for key in ("src", "fontSrc"):
            if key not in c or c[key].startswith("media/"):
                continue
            src = media.source(p, c[key])
            rel = src.relative_to(p)
            if rel.parts[0] == "exports":
                rel = Path("edit/imports/original") / src.name
            f = api.safe_resolve(dest, str(rel))
            f.parent.mkdir(parents=True, exist_ok=True)
            if not f.exists():
                shutil.copy2(src, f)
            c[key] = media.reference(dest, f)
    media.pin_canvas(p, doc, legacy=True)
    media.save_canvas(dest, doc, source=p)
    write(dest / "edit/timeline.json", doc)
    if (p / "edit/markers.json").is_file():
        shutil.copy2(p / "edit/markers.json", dest / "edit/markers.json")
    return {"projectId": pid}


def markers(p):
    """Notes on the ruler. Kept beside the timeline, so they never change a revision or a render."""
    f = p / "edit/markers.json"
    if not f.is_file():
        return []
    try:
        rows = read(f)["items"]
        return sorted(({"frame": int(x["frame"]), "name": str(x["name"])} for x in rows), key=lambda x: x["frame"])
    except (OSError, ValueError, KeyError, TypeError):
        raise Error("EDIT_MARKERS", "时间线标记文件无法读取，请检查 edit/markers.json", 409) from None


def change_markers(p, a):
    """Change only the named frames, so two windows can add markers without replacing each other's."""
    api._ensure_writable(p)
    items = {x["frame"]: x["name"] for x in markers(p)}
    for frame in a.get("remove") or []:
        items.pop(integer(frame), None)
    for x in a.get("set") or []:
        name = x["name"].strip()
        require(0 < len(name) <= 60, "标记名称需要 1 至 60 个字")
        frame = integer(x["frame"])
        if not (a.get("keep") and frame in items):
            items[frame] = name
    require(len(items) <= 500, "最多保存 500 个时间线标记")
    f = api.safe_resolve(p, "edit/markers.json")
    f.parent.mkdir(exist_ok=True)
    write(f, {"items": [{"frame": k, "name": v} for k, v in sorted(items.items())]})
    return {"markers": markers(p)}


def dispatch(root, pid, action, a, *, human=False, jobs=None):
    p = api.safe_resolve(root, f"projects/{api.validate_ident(pid)}")
    if not p.is_dir() or p.parent != root.resolve() / "projects" or p.name != pid:
        raise Error("PROJECT_NOT_FOUND", "找不到项目", 404)
    try:
        require(isinstance(a, dict))
        if action in ('effects','publish'):
            return presets(root,action,a)
        if action == "media":
            return media.prepare(p, a["src"], a["mode"])
        if action == 'usage':
            from tools import edit_usage
            return edit_usage.lookup(root,a['assetId'],pid if a.get('currentOnly') else None)
        if action == "assets":
            return {"assets": media.catalog(p)}
        with project_lock(p):
            t = get(p, init=action == "open")
            cfg = project_meta.load_cfg(p)
            if action in ('storage', 'relinkcheck', 'relink'):
                try:
                    if action == 'storage':
                        return edit_recovery.storage(p, refs(t))
                    require(integer(a['revision']) == t['revision'], '修订已变化，请刷新')
                    plan = edit_recovery.plan(p, missing(p, t))
                    if action == 'relinkcheck':
                        return plan
                    writable(p)
                    if not human and active_scope(p):
                        raise Error('EDIT_OUT_OF_SCOPE', '当前交接范围不允许恢复项目文件', 409)
                    require(plan['ready'] and a['items'] == plan['items'], '素材或摘要已变化，请重新核对')
                    edit_recovery.restore(p, plan['items'])
                    return {'restored': len(plan['items'])}
                except OSError as exc:
                    raise Error('EDIT_MEDIA', f'素材读取或恢复失败，请检查文件和空间 {exc}') from exc
            if action == "scope" and human:
                writable(p)
                require(a["revision"] == t["revision"], "修订已变化，请刷新")
                current = active_scope(p)
                if a.get("expectedScope") != current:
                    raise Error("EDIT_SCOPE_CHANGED", "其他窗口已调整 AI 范围，请核对后重试", 409,
                                dict(aiScope=current))
                bound = None
                if a.get("clear") is not True:
                    start = integer(a["start"], 0, t["duration"] - 1)
                    end = integer(a["end"], start + 1, t["duration"])
                    bound = dict(revision=t["revision"], scope=dict(start=start, end=end))
                write(api.safe_resolve(p, "edit/ai-scope.json"), bound)
                return {"aiScope": bound}
            if action == "markers":
                return change_markers(p, a)
            if action == "history":
                return {"revision": t["revision"], "history": t["history"]}
            if action == "diff":
                return dict(target=a["target"], changes=field_changes(*revision_pair(p, t, a["target"])))
            if action == "plan":
                # Always simulate AI permissions, including requests from the workbench.
                return commit(p, t, "apply", a, human=False, dry_run=True)
            if action == "selection":
                return selection(p, t, a)
            if action == "locate":
                from tools import edit_locate
                if a.get("kind") is None:
                    return edit_locate.place(p, t, a.get("version"), integer(a["frame"]), a.get("back") is True)
                return edit_locate.locate(p, t, a["version"], integer(a["frame"]), a["kind"])
            if action == "issues":
                from tools import edit_locate
                return {"revision": t["revision"], "issues": edit_locate.layout_issues(p, t)}
            if action == "inspect":
                frame = integer(a["frame"], 0, t["duration"] - 1)
                return dict(
                    revision=t["revision"],
                    frame=frame,
                    tracks=t["tracks"],
                    clips=[
                        c
                        for c in t["clips"]
                        if c["start"] <= frame < c["start"] + c["duration"]
                    ],
                )
            if action == "variant":
                from tools import edit_variant
                api._ensure_writable(p)
                edit_variant.plan(p, a["version"], a["kind"])  # Refuse before starting a job.
                cmd = [sys.executable, str(Path(__file__).with_name("edit_variant.py")), str(p), a["version"], a["kind"]]
                return jobs.start_command("edit_variant", pid, cmd, timeout_sec=3600)
            if action == "clone":
                return clone(root, p, t, a)
            if action == "separate":
                writable(p)
                if not human and active_scope(p):
                    raise Error("EDIT_OUT_OF_SCOPE", "拆分场景会修改整片，请先由用户解除范围限制", 409)
                require(
                    integer(a["revision"]) == t["revision"]
                    and cfg.get("engine") == "remotion",
                    "仅支持当前 Remotion 修订",
                )
                cmd = [
                    sys.executable,
                    str(Path(__file__).with_name("edit_scenes.py")),
                    str(p),
                    str(t["revision"]),
                    "human" if human else "ai",
                ]
            elif action in ("render", "preview"):
                writable(p)
                require(
                    integer(a["revision"]) == t["revision"],
                    "修订号已变化，请刷新后重试",
                )
                start = integer(a.get("start", 0), 0, t["duration"] - 1)
                end = integer(a.get("end", t["duration"]), start + 1, t["duration"])
                require(action == "preview" or (start == 0 and end == t["duration"]))
                if not (p / "edit/timeline.json").exists():
                    store(p, t)
            else:
                if action in ("apply", "restore", "undo", "redo") or (human and action in ("source", "revertai")):
                    t = commit(p, t, action, a, human)
                elif action not in ("get", "open"):
                    raise Error("EDIT_INVALID", "未知剪辑指令")
                elif "target" in a:
                    t = historical(p, t, a["target"])
                elif (
                    a.get("since") == t["revision"]
                    and not cfg.get("status") == "approved"
                ):
                    return dict(
                        revision=t["revision"], unchanged=True, missing=missing(p, t),
                        aiScope=active_scope(p), sourceChange=source_change(p, t, cfg),
                        canvasChange=media.canvas_change(p, t), markers=markers(p),
                    )
                result = dict(
                    timeline=t,
                    aiScope=active_scope(p),
                    sourceChange=source_change(p, t, cfg),
                    canvasChange=media.canvas_change(p, t),
                    engine=cfg.get("engine"),
                    title=cfg.get("title", pid),
                    approved=cfg.get("status") == "approved",
                    readonly=project_meta.readonly_reason(p),
                    missing=missing(p, t),
                    markers=markers(p),
                )
                if human and any(c["kind"] == "canvas" for c in t["clips"]):
                    result.update(media.canvas_props(p, t, strict=False))
                return result
        if action != "separate":
            cmd = [
                sys.executable,
                str(Path(__file__).with_name("edit_render.py")),
                str(p),
                action,
                str(t["revision"]),
                str(start),
                str(end),
            ]
        return jobs.start_command("edit_" + action, pid, cmd, timeout_sec=3600)
    except (ValueError, TypeError, KeyError, IndexError, AttributeError) as exc:
        raise Error("EDIT_INVALID", f"剪辑参数或文件无效 {exc}") from exc


def upload(root, pid, name, data, *, source="", purpose="", license="unknown", supplement=False, tags=""):
    p = api.safe_resolve(root, f"projects/{api.validate_ident(pid)}")
    name = Path(name).name
    require(
        p.name == pid
        and p.parent == root.resolve() / "projects"
        and media.kind(name)
        and 0 < len(data) <= api.MAX_UPLOAD_BYTES,
        "无效的文件或类型",
    )
    with project_lock(p):
        writable(p)
        require(all(isinstance(v, str) and len(v) <= 500 for v in (source, purpose)),
                f"{name} 的来源和用途各限 500 字")
        require(license in media.UPLOAD_LICENSES, f"{name} 的授权类型无效")
        require(isinstance(tags,str) and len(tags)<=500, '标签总长度不能超过 500 字')
        labels = list(dict.fromkeys(t.strip() for t in re.split('[,，]',tags) if t.strip()))
        require(len(labels)<=20 and all(len(t)<=40 for t in labels), '最多 20 个标签，每个不超过 40 字')
        fields = dict(source=source.strip(), purpose=purpose.strip(), license=license)
        if license == "commercial-ok":
            require(fields["source"] and fields["purpose"], f"{name} 标为可商用前，请填写来源和用途")
        registry = api.safe_resolve(p, "assets/assets.json")
        try:
            doc = read(registry) if registry.exists() else {"assets": []}
        except (OSError, ValueError) as exc:
            raise Error("EDIT_MEDIA", f"{name} 未导入，素材登记表无法读取") from exc
        require(isinstance(doc, dict) and isinstance(doc.get("assets"), list)
                and all(isinstance(x, dict) for x in doc["assets"]), f"{name} 未导入，素材登记表格式无效")
        digest = hashlib.sha256(data).hexdigest()
        cfg = project_meta.load_cfg(p)
        for row in doc["assets"]:
            if row.get("provider") != "edit-upload" or row.get("sha256") != digest:
                continue
            require(isinstance(row.get("path"), str) and row["path"].startswith("edit/imports/"),
                    f"{name} 的原登记路径无效")
            old = api.safe_resolve(p, row["path"])
            require(old.is_file() and file_sha256(old) == digest, f"{old.name} 已丢失或改变，请先恢复原件")
            original = row.copy()
            if supplement is True and row.get("license") == "unknown":
                require(all(not row.get(k) or row[k] == fields[k] for k in ("source", "purpose")),
                        f"{old.name} 已有来源或用途与本次不同，未覆盖")
                row.update(fields)
            require(all(row.get(k) == v for k, v in fields.items()),
                    f"{name} 与 {old.name} 内容相同但登记不同，未覆盖原授权")
            if labels:
                row['tags'] = list(dict.fromkeys(row.get('tags',[])+labels))
                require(len(row['tags'])<=20, '合并后超过 20 个标签')
            if not media.thumbnail_path(p,media.reference(p,old)).is_file():
                media.describe_import(p,old,row)
            if row != original:
                write(registry,doc)
            return media.import_item(p, old, row, cfg)
        require(not supplement, f"{name} 没有匹配的待确认文件，请核对原件")
        uid = uuid.uuid4().hex
        dest = api.safe_resolve(p, "edit/imports/" + uid[:8] + "-" + name)
        row = dict(id="AST-" + uid, path=dest.relative_to(p).as_posix(), type=media.kind(name),
                   provider="edit-upload", originalName=name, sha256=digest, tags=labels, **fields)
        doc["assets"].append(row)
        dest.parent.mkdir(parents=True, exist_ok=True)
        with dest.open("xb") as f:
            try:
                f.write(data)
                f.flush()
                os.fsync(f.fileno())
                media.describe_import(p,dest,row)
                write(registry, doc)
            except Exception:
                dest.unlink(missing_ok=True)
                raise
        return media.import_item(p, dest, row, cfg)


def build_ui():
    import subprocess

    from tools._privacy import node_offline_env

    root = Path(__file__).resolve().parents[1]
    src = root / "workbench/editor"
    out = src / "build/app.js"
    if out.exists() and all(
        f.stat().st_mtime_ns < out.stat().st_mtime_ns for f in [*src.glob("*.ts*"),src / "motion.json"]
    ):
        return
    subprocess.run(
        [
            str(root / "node_modules/.bin/esbuild"),
            str(src / "app.tsx"),
            "--bundle",
            "--minify",
            "--jsx=automatic",
            "--outfile=" + str(out),
        ],
        env=node_offline_env(),
        check=True,
    )
