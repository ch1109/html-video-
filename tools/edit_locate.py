"""Trace a quality finding of an exported version back to a clip in the current timeline. Read-only."""
import math

from tools import edit, export_manifest, project_meta

SOUND = {"peak", "level", "click", "silence", "edge-silence"}
PICTURE = {"black", "freeze", "missing", "duplicate", "blank-run", "static-run", "first-frame"}


def exported(p, t, version):
    """The timeline a version was rendered from, or None when it did not come from the editor."""
    record = next((e for e in project_meta.load_cfg(p).get("exports") or [] if e.get("version") == version), None)
    edit.require(record, f"找不到版本 {version}")
    if (record.get("render") or {}).get("engine") != "remotion-edit":
        return None
    if record.get("contentFingerprint"):
        return export_manifest.load(p, record)["timeline"]
    return edit.historical(p, t, record["render"]["editRevision"])


def candidates(t, frame, kind):
    tracks = edit.index(t["tracks"])
    # True peak is measured in 100 ms blocks, so the block may start just before the clip does.
    # A jump at a cut can come from the clip that just ended as well as the one that starts.
    begin = frame - 1 if kind in ("level", "click") else frame
    end = frame + (math.ceil(t["fps"] / 10) if kind == "peak" else 1)
    found = []
    for c in t["clips"]:
        track = tracks[c["track"]]
        if track.get("hidden") or c["start"] >= end or c["start"] + c["duration"] <= begin:
            continue
        if kind in SOUND:
            if c["kind"] in ("audio", "video") and not (c.get("muted") or track.get("muted")):
                found.append(c)
        elif c["track"] == "video" and c["kind"] != "audio":
            found.append(c)
    return found


def locate(p, t, version, frame, kind):
    edit.require(kind in SOUND | PICTURE, "未知问题类型")
    source = exported(p, t, version)
    result = dict(version=version, frame=min(frame, t["duration"] - 1), clipId=None, track=None, note="")
    if source is None:
        return dict(result, note="这一版不是从剪辑台导出的，只能定位时间")
    edit.integer(frame, 0, source["duration"] - 1)
    found = candidates(source, frame, kind)
    if not found:
        where = "没有正在发声的片段" if kind in SOUND else "画面轨没有片段"
        return dict(result, note=f"第 {frame} 帧{where}，请核对是否留了空隙")
    if len(found) > 1:
        names = "、".join(c.get("name") or c["id"] for c in found[:4])
        return dict(result, note=f"这里涉及 {len(found)} 个片段（{names}），无法确定是哪一个，请逐个核对")
    old = found[0]
    now = edit.index(t["clips"]).get(old["id"])
    if not now:
        return dict(result, note=f"「{old.get('name') or old['id']}」在这一版之后已被删除，只定位时间")
    result.update(clipId=now["id"], track=now["track"])
    frame = min(frame, old["start"] + old["duration"] - 1) if kind in ("level", "click") else frame
    result["frame"] = frame
    if any(old.get(k) != now.get(k) for k in ("start", "duration", "offset")):
        # Follow the same source frame when the clip was moved or trimmed later.
        at = now["start"] + frame - old["start"] + old["offset"] - now["offset"]
        inside = now["start"] <= at < now["start"] + now["duration"]
        result.update(frame=at if inside else now["start"],
                      note=f"片段在这一版之后有调整，原位置是第 {frame} 帧" if inside
                      else "出问题的部分已被剪掉，已定位到片段开头")
    return result


def layout_issues(p, t):
    """Text layout failures recorded by the last export attempt of this revision."""
    report = edit.api.safe_resolve(p, f"edit/checks/{t['revision']}.json")
    if not report.is_file():
        return []
    rows = ((edit.read(report).get("metrics") or {}).get("layout") or {}).get("failures") or []
    clips = edit.index(t["clips"])
    return [dict(id=r["id"], frame=r["frame"], end=r["end"], track=r["track"], reason=r["reason"],
                 name=clips[r["id"]].get("name") or clips[r["id"]].get("text") or r["id"])
            for r in rows if r["id"] in clips]
