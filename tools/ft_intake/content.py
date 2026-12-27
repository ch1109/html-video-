"""内容类交付校验与导入：story、cut_camera（联检 measure_cuts）、page、layout_compare、grade_notes、template_meta、works。"""
from __future__ import annotations

import hashlib
import json
import subprocess
from pathlib import Path
from typing import Any, Callable

from tools import look_library as lib, look_media as media, look_pages as pages
from tools.ft_intake.common import (
    CAMERA_ZH_MAP,
    LookError,
    SLUG_RE,
    URL_RE,
    _atomic_write_text,
    _check_done_marker,
    _check_text_safety,
    _digest,
    _import_page_field_batch,
    _read_json_file,
    _safe_file,
    _save_ledger,
    _strings,
    _track_write,
    count_vars,
    load_ledger,
)

CUT_DEVIATION_WARN_SEC = 0.15


# ---------------------------------------------------------------- 4. T10 同一件事两种讲法

def scan_story(root: Path, folder: Path, *, task_id: str = "") -> dict[str, Any]:
    """校验 T10 两种讲法（条目.json），严格检查字数上限、事实 100% 守恒与 >=2 个【变量】。"""
    bad = _check_done_marker(folder)
    warn: list[str] = []

    d, err = _read_json_file(folder, "条目.json")
    if err or d is None:
        bad.append(err or "无法读取 条目.json")
        return {"kind": "story", "task": task_id, "ok": False, "bad": bad, "warn": warn, "items": []}

    tid = task_id or str(d.get("任务") or "").strip()
    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    rows = d.get("条目")
    if not isinstance(rows, list) or not rows:
        bad.append("条目.json 里缺少非空「条目」列表")
        return {"kind": "story", "task": tid, "ok": False, "bad": bad, "warn": warn, "items": []}

    all_ids = set(lib.all_ids(root))
    seen_ids: set[str] = set()
    seen_topics: set[str] = set()
    parsed: list[dict[str, Any]] = []

    for idx, row in enumerate(rows, 1):
        ibad: list[str] = []
        if not isinstance(row, dict):
            bad.append(f"第 {idx} 条格式不对")
            continue
        aid = str(row.get("编号") or "").strip()
        if not aid or aid not in all_ids:
            ibad.append(f"编号不在仓库中：{aid or '空'}")
        elif aid in seen_ids:
            ibad.append(f"同一交付中编号重复：{aid}")
        else:
            seen_ids.add(aid)

        topic = str(row.get("题目") or "").strip()
        if not topic:
            ibad.append("缺少「题目」")
        elif len(topic) > 40:
            ibad.append(f"「题目」超过 40 字（当前 {len(topic)} 字）")
        elif topic in seen_topics:
            ibad.append(f"不同条目的题目重复：「{topic}」")
        else:
            seen_topics.add(topic)

        facts_raw = row.get("事实")
        fact_ids: list[str] = []
        facts_out: list[dict[str, str]] = []
        if not isinstance(facts_raw, list) or len(facts_raw) < 2:
            ibad.append("「事实」至少需要 2 条（建议 4–6 条）")
        else:
            for fi, f in enumerate(facts_raw, 1):
                if not isinstance(f, dict):
                    ibad.append(f"第 {fi} 条事实格式不对")
                    continue
                fid = str(f.get("id") or "").strip()
                ftext = str(f.get("内容") or "").strip()
                if not SLUG_RE.fullmatch(fid):
                    ibad.append(f"事实 id「{fid}」必须是英文小写和短横线")
                elif fid in fact_ids:
                    ibad.append(f"事实 id 重复：{fid}")
                else:
                    fact_ids.append(fid)
                if not ftext or len(ftext) > 80:
                    ibad.append(f"事实「{fid or fi}」内容必填且 <=80 字")
                else:
                    facts_out.append({"id": fid, "text": ftext})

        fact_set = set(fact_ids)
        vers_raw = row.get("讲法")
        versions_out: list[dict[str, Any]] = []
        if not isinstance(vers_raw, list) or len(vers_raw) < 2:
            ibad.append("「讲法」至少需要 2 种")
        else:
            seen_vid: set[str] = set()
            for vi, v in enumerate(vers_raw, 1):
                if not isinstance(v, dict):
                    ibad.append(f"第 {vi} 种讲法格式不对")
                    continue
                vid = str(v.get("id") or "").strip()
                vname = str(v.get("名称") or "").strip()
                vline = str(v.get("一句话") or "").strip()
                if not SLUG_RE.fullmatch(vid) or vid in seen_vid:
                    ibad.append(f"讲法 id 不合法或重复：{vid}")
                else:
                    seen_vid.add(vid)
                if not vname or len(vname) > 16:
                    ibad.append(f"讲法「{vid or vi}」名称必填且 <=16 字")
                if not vline or len(vline) > 80:
                    ibad.append(f"讲法「{vname or vi}」一句话必填且 <=80 字")

                steps = v.get("步骤")
                beats_out: list[dict[str, str]] = []
                used_facts: set[str] = set()
                if not isinstance(steps, list) or not steps:
                    ibad.append(f"讲法「{vname or vi}」缺少步骤")
                else:
                    for si, st in enumerate(steps, 1):
                        if not isinstance(st, dict):
                            ibad.append(f"讲法「{vname or vi}」第 {si} 步格式不对")
                            continue
                        sfact = str(st.get("事实") or "").strip()
                        srole = str(st.get("作用") or "").strip()
                        ssay = str(st.get("怎么说") or "").strip()
                        if not sfact or sfact not in fact_set:
                            ibad.append(f"讲法「{vname or vi}」第 {si} 步引用了未列出的事实：{sfact or '空'}")
                        else:
                            used_facts.add(sfact)
                        if not srole or len(srole) > 20:
                            ibad.append(f"讲法「{vname or vi}」第 {si} 步「作用」必填且 <=20 字")
                        if not ssay or len(ssay) > 100:
                            ibad.append(f"讲法「{vname or vi}」第 {si} 步「怎么说」必填且 <=100 字")
                        beats_out.append({"fact": sfact, "role": srole, "say": ssay})
                    if fact_set and used_facts != fact_set:
                        miss = sorted(fact_set - used_facts)
                        ibad.append(f"讲法「{vname or vi}」与事实清单不一致，漏讲事实：{'、'.join(miss)}")
                versions_out.append({"id": vid, "title": vname, "line": vline, "beats": beats_out})

        prompt = str(row.get("通用提示词") or "").strip()
        if count_vars(prompt) < 2:
            ibad.append("「通用提示词」至少需要 2 个【变量】")

        parsed.append({
            "id": aid, "bad": ibad,
            "story": {"topic": topic, "facts": facts_out, "versions": versions_out},
            "generalPromptZh": prompt, "raw": row,
        })
        if ibad:
            bad.append(f"{aid or f'第{idx}条'}：{'；'.join(ibad)}")

    return {"kind": "story", "task": tid, "ok": not bad, "bad": bad, "warn": warn, "items": parsed}


def _merge_page_fields(root: Path, aid: str, patch: dict[str, Any], source_key: str) -> tuple[dict[str, Any], list[str]]:
    """增量合并 library/pages/<aid>.json：只填补空缺字段，绝不覆盖已有非空字段。"""
    cur = dict(pages.load(root, aid) or {})
    if not cur:
        cur = {"v": 1, "id": aid}
    skipped: list[str] = []
    merged = dict(cur)
    for k, v in patch.items():
        if v is None:
            continue
        if merged.get(k) and merged.get("sourceKey") != source_key:
            skipped.append(k)
            continue
        merged[k] = v
    merged["sourceKey"] = merged.get("sourceKey") or source_key
    return merged, skipped


def import_story(root: Path, folder: Path, *, task_id: str = "") -> list[dict[str, Any]]:
    """把校验通过的两种讲法增量合并写入 library/pages/<id>.json（保留既有字段不覆盖，幂等 + 可撤回）。"""
    res = scan_story(root, folder, task_id=task_id)
    if not res["ok"]:
        raise LookError("NOT_READY", f"两种讲法校验未通过：{'；'.join(res['bad'])}")
    tid = res["task"] or "T10"
    led = load_ledger(root)
    results: list[dict[str, Any]] = []

    for item in res["items"]:
        aid = item["id"]
        key = f"{tid}/{aid}"
        digest = _digest({"story": item["story"], "generalPromptZh": item["generalPromptZh"]})
        if old := led["items"].get(key):
            if old.get("digest") == digest:
                results.append({"id": aid, "key": key, "done": True, "same": True, "why": "与已导入内容一致，已跳过"})
                continue
            results.append({"id": aid, "key": key, "done": False, "same": False, "why": "已导入过不同版本，请先 rollback"})
            continue

        cur = pages.load(root, aid)
        if cur and cur.get("story") and cur.get("sourceKey") != key:
            results.append({"id": aid, "key": key, "done": False, "same": False, "why": "该条目已有非本任务写入的 story，不覆盖"})
            continue

        rel = f"library/pages/{aid}.json"

        def _do() -> list[str]:
            merged, skipped = _merge_page_fields(
                root, aid, {"story": item["story"], "generalPromptZh": item["generalPromptZh"]}, key,
            )
            cleaned = pages.clean(root, merged)
            cleaned["by"] = cur.get("by") or "ft-intake"
            cleaned["at"] = lib.now()
            _atomic_write_text(Path(root) / rel, json.dumps(cleaned, ensure_ascii=False, indent=1) + "\n")
            return skipped

        with lib.lock(root):
            skipped, files = _track_write(root, tid, [rel], _do)
            led["items"][key] = {"task": tid, "kind": "story", "id": aid, "digest": digest, "files": files, "at": lib.now()}
            led["tasks"][tid] = {"state": "accepted", "kind": "story", "at": lib.now()}
            _save_ledger(root, led)
        results.append({"id": aid, "key": key, "done": True, "same": False, "skipped": skipped, "why": ""})
    return results


# ---------------------------------------------------------------- 5. M4/T06 切点与机位（联检 measure_cuts）

def _resolve_media_duration(root: Path, aid: str, media_ref: str = "") -> tuple[str, float | None]:
    """解析目标条目的主视频媒体引用及其时长（秒）。"""
    if media_ref:
        info = pages._media(root, media_ref)
        return media_ref, (info.get("duration") if info else None)
    cur = pages.load(root, aid)
    if cur and cur.get("cases"):
        mref = cur["cases"][0].get("media") or ""
        info = pages._media(root, mref) if mref else None
        return mref, (info.get("duration") if info else None)
    if m := pages._media(root, f"sample:{aid}"):
        return f"sample:{aid}", m.get("duration")
    for x in media.view(root, aid):
        if x["type"] == "video" and not x["missing"]:
            return f"file:{aid}/{x['file']}", x.get("seconds")
    return "", None


def _normalize_camera_kind(raw: Any) -> str:
    s = str(raw or "").strip()
    return s if s in pages.CAMERAS else CAMERA_ZH_MAP.get(s, "")


def _is_num(val: Any) -> bool:
    return isinstance(val, (int, float)) and not isinstance(val, bool)


def verify_cut_with_measure(
    root: Path,
    aid: str,
    reported_cuts: dict[str, Any] | None,
    *,
    probe_fn: Callable[[Path], dict[str, Any]] | None = None,
    measure_fn: Callable[[Path, str], dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """调用 tools/measure_cuts.py 联检报告切点与真实音视频元数据。

    - 若条目无真实视频文件或切点为 na，则平滑跳过（skipped=True，无错误）。
    - 校验 hasAudio 诚实性：实测无音轨却标 hasAudio=true 或提供 sound 切点时报硬错。
    - 校验切点时间是否超出实测媒体时长（at / cuts / sound）。
    - 若提供 measure_fn 或返回实测切点列表，当偏差 > 0.15s 或切点数不一致时给出告警。
    """
    skipped_res = {
        "checked": False, "skipped": True, "reason": "", "mediaPath": "",
        "meta": None, "bad": [], "warn": [], "measuredCuts": [],
    }
    if not isinstance(reported_cuts, dict) or reported_cuts.get("kind") == "na":
        return skipped_res | {"reason": "不适用切点（na）或未提供切点"}

    from tools import measure_cuts as mc  # 延迟导入避免顶层依赖 numpy/ffprobe

    try:
        every = lib.load_all(root)
        asset_obj = every.get(aid)
        if not asset_obj:
            return skipped_res | {"reason": f"仓库中未找到资产：{aid}"}
        loc = mc.locate_asset_media(root, aid, asset_obj, lib.samples(root))
    except (LookError, OSError, KeyError, ValueError):
        return skipped_res | {"reason": "未定位到可用媒体"}

    vpath = loc.get("videoPath")
    if not vpath or not Path(vpath).is_file():
        return skipped_res | {"reason": "未找到真实视频文件"}
    vpath = Path(vpath)

    bad: list[str] = []
    warn: list[str] = []
    actual_probe = probe_fn or mc.probe_media
    try:
        meta = actual_probe(vpath)
    except (OSError, subprocess.SubprocessError, ValueError) as e:
        if probe_fn is not None:
            raise
        return skipped_res | {"mediaPath": str(vpath), "reason": f"媒体探测不可用，已跳过实测：{e}"}

    actual_audio = bool(meta.get("hasAudio"))
    actual_dur = float(meta.get("duration") or 0.0)

    # 1. hasAudio 诚实性校验
    rep_has_audio = reported_cuts.get("hasAudio")
    rep_sound = reported_cuts.get("sound")
    if not actual_audio:
        if rep_has_audio is True:
            bad.append("实测视频无音轨，但标注 hasAudio=true（禁止虚构音轨）")
        if rep_sound is not None:
            bad.append(f"实测视频无音轨，但标注了声音切点 sound={rep_sound}（禁止虚构音频先行切点）")

    # 2. 切点时间越界校验（对照实测真实媒体时长）
    if actual_dur > 0:
        at_val = reported_cuts.get("at")
        if _is_num(at_val) and not (0 < float(at_val) < actual_dur):
            bad.append(f"画面切点 at={at_val} 超出实测媒体时长（0 < t < {actual_dur:.2f}s）")
        cuts_raw = reported_cuts.get("cuts")
        if isinstance(cuts_raw, list):
            for ct in cuts_raw:
                if _is_num(ct) and not (0 < float(ct) < actual_dur):
                    bad.append(f"多切点 cuts 中的 {ct} 超出实测媒体时长（0 < t < {actual_dur:.2f}s）")
        if _is_num(rep_sound) and not (0 < float(rep_sound) < actual_dur):
            bad.append(f"声音切点 sound={rep_sound} 超出实测媒体时长（0 < t < {actual_dur:.2f}s）")

    # 3. 实测切点偏差告警（仅在提供 measure_fn 时触发，避免批量 scan 阻塞解码）
    measured_cuts: list[float] = []
    if measure_fn is not None:
        mres = measure_fn(root, aid)
        if isinstance(mres, dict):
            raw_mc = mres.get("fusedCuts")
            if raw_mc is None:
                raw_mc = (mres.get("video") or {}).get("videoCuts")
            if raw_mc is None:
                sug = mres.get("suggestion") or {}
                raw_mc = sug.get("cuts") or ([sug["at"]] if _is_num(sug.get("at")) else [])
            measured_cuts = [float(x) for x in (raw_mc or []) if _is_num(x)]
        elif isinstance(mres, list):
            measured_cuts = [float(x) for x in mres if _is_num(x)]

        rep_times: list[float] = []
        cuts_list = reported_cuts.get("cuts")
        if isinstance(cuts_list, list) and cuts_list:
            rep_times = [float(x) for x in cuts_list if _is_num(x)]
        elif _is_num(reported_cuts.get("at")):
            rep_times = [float(reported_cuts["at"])]

        if measured_cuts and rep_times:
            if len(rep_times) != len(measured_cuts):
                warn.append(f"报告切点数（{len(rep_times)}）与实测切点数（{len(measured_cuts)}）不一致（实测：{measured_cuts}）")
            for rt in rep_times:
                mt = min(measured_cuts, key=lambda x: abs(x - rt))
                delta = abs(rt - mt)
                if delta > CUT_DEVIATION_WARN_SEC:
                    warn.append(f"报告切点 {rt:.2f}s 与实测最近切点 {mt:.2f}s 偏差 {delta:.2f}s（超过 ±{CUT_DEVIATION_WARN_SEC:.2f}s）")

    return {
        "checked": True, "skipped": False, "reason": "", "mediaPath": str(vpath),
        "meta": meta, "bad": bad, "warn": warn, "measuredCuts": measured_cuts,
    }


def scan_cut_camera(
    root: Path,
    folder: Path,
    *,
    task_id: str = "",
    probe_fn: Callable[[Path], dict[str, Any]] | None = None,
    measure_fn: Callable[[Path, str], dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """校验 M4 切点（兼容 sound: null、hasAudio、cuts 多切点、na 与 measure_cuts 联检）与 T06 机位批量标注。"""
    bad = _check_done_marker(folder)
    warn: list[str] = []

    d, err = _read_json_file(folder, "条目.json")
    if err or d is None:
        bad.append(err or "无法读取 条目.json")
        return {"kind": "cut_camera", "task": task_id, "ok": False, "bad": bad, "warn": warn, "items": []}

    tid = task_id or str(d.get("任务") or "").strip()
    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    rows = d.get("条目")
    if not isinstance(rows, list) or not rows:
        bad.append("条目.json 里缺少非空「条目」列表")
        return {"kind": "cut_camera", "task": tid, "ok": False, "bad": bad, "warn": warn, "items": []}

    all_ids = set(lib.all_ids(root))
    parsed: list[dict[str, Any]] = []

    for idx, row in enumerate(rows, 1):
        ibad: list[str] = []
        if not isinstance(row, dict):
            bad.append(f"第 {idx} 条格式不对")
            continue
        aid = str(row.get("编号") or row.get("id") or "").strip()
        if not aid or aid not in all_ids:
            ibad.append(f"编号不在仓库中：{aid or '空'}")
            bad.append(f"第 {idx} 条：{ibad[-1]}")
            continue

        mref = str(row.get("画面") or row.get("media") or "").strip()
        resolved_ref, dur = _resolve_media_duration(root, aid, mref)
        if mref and not pages._media(root, mref):
            ibad.append(f"画面引用不存在：{mref}")
        if _is_num(row.get("片长")) and row["片长"] > 0:
            dur = float(row["片长"])

        cut_raw = row.get("切点") if "切点" in row else row.get("cut")
        cam_raw = row.get("机位") if "机位" in row else row.get("camera")
        if cut_raw is None and cam_raw is None:
            ibad.append("至少需要提供「切点」或「机位」之一")

        cut_out: dict[str, Any] | None = None
        if cut_raw is not None:
            if not isinstance(cut_raw, dict):
                ibad.append("切点格式必须是对象")
            else:
                ckind = str(cut_raw.get("kind") or cut_raw.get("类型") or "single").strip()
                if ckind not in ("single", "rhythm", "na"):
                    ibad.append(f"切点类型只允许 single/rhythm/na（收到：{ckind}）")
                note = str(cut_raw.get("note") or cut_raw.get("说明") or "").strip()
                if not note or len(note) > 120:
                    ibad.append("切点说明必填且 <=120 字")
                has_audio = cut_raw.get("hasAudio")
                if has_audio is not None and not isinstance(has_audio, bool):
                    ibad.append("hasAudio 必须是布尔值")

                at = cut_raw.get("at") if "at" in cut_raw else cut_raw.get("画面切点")
                sound = cut_raw.get("sound") if "sound" in cut_raw else cut_raw.get("声音切点")
                cuts_list = cut_raw.get("cuts") if "cuts" in cut_raw else cut_raw.get("多切点")

                if ckind == "na":
                    if at is not None or cuts_list or sound is not None:
                        ibad.append("标为不适用切点（na），不能同时写切点秒数（at/cuts/sound）")
                    cut_out = {
                        "kind": "na", "at": None, "sound": None,
                        "hasAudio": bool(has_audio) if has_audio is not None else False, "note": note,
                    }
                else:
                    limit = dur if (dur is not None and dur > 0) else 1e9
                    if has_audio is False and sound is not None:
                        ibad.append("无音轨（hasAudio=false）禁止虚构声音切点 sound")
                    if sound is not None and (not _is_num(sound) or not (0 < float(sound) < limit)):
                        ibad.append(f"声音切点 sound={sound} 不合法或超出片长范围（0 < sound < {limit:g}）")

                    if ckind == "rhythm":
                        if not isinstance(cuts_list, list) or len(cuts_list) < 2:
                            ibad.append("节奏多切点（rhythm）必填 cuts 且至少需要 2 个严格递增的秒数")
                        else:
                            prev = 0.0
                            for ct in cuts_list:
                                if not _is_num(ct) or not (prev < float(ct) < limit):
                                    ibad.append(f"多切点 cuts={cuts_list} 须严格递增且全部在片长内（0 < t < {limit:g}）")
                                    break
                                prev = float(ct)
                        if at is None and isinstance(cuts_list, list) and cuts_list and _is_num(cuts_list[0]):
                            at = cuts_list[0]
                        if not _is_num(at) or not (0 < float(at) < limit):
                            ibad.append(f"画面切点 at={at} 不合法或超出片长范围（0 < at < {limit:g}）")
                    else:
                        if not _is_num(at) or not (0 < float(at) < limit):
                            ibad.append(f"画面切点 at={at} 不合法或超出片长范围（0 < at < {limit:g}）")
                        if cuts_list is not None:
                            if not isinstance(cuts_list, list) or not cuts_list:
                                ibad.append("多切点 cuts 必须是非空数字列表")
                            else:
                                prev = 0.0
                                for ct in cuts_list:
                                    if not _is_num(ct) or not (prev < float(ct) < limit):
                                        ibad.append(f"多切点 cuts={cuts_list} 须严格递增且全部在片长内（0 < t < {limit:g}）")
                                        break
                                    prev = float(ct)

                    cut_out = {
                        "at": round(float(at), 3) if _is_num(at) else None,
                        "sound": round(float(sound), 3) if _is_num(sound) else None,
                        "note": note,
                        **({"kind": ckind} if ckind != "single" or "kind" in cut_raw or "类型" in cut_raw else {}),
                        **({"hasAudio": has_audio} if has_audio is not None else {}),
                        **({"cuts": [round(float(x), 3) for x in cuts_list]} if isinstance(cuts_list, list) and cuts_list and not ibad else {}),
                    }

                    # 自动联动 tools/measure_cuts.py 校验真实媒体音轨与时长（无真实视频时平滑跳过）
                    mv = verify_cut_with_measure(root, aid, cut_out, probe_fn=probe_fn, measure_fn=measure_fn)
                    ibad.extend(mv["bad"])
                    warn.extend(f"{aid}：{w}" for w in mv["warn"])

        cam_out: dict[str, Any] | None = None
        if cam_raw is not None:
            if not isinstance(cam_raw, dict):
                ibad.append("机位格式必须是对象")
            else:
                ck = _normalize_camera_kind(cam_raw.get("kind") or cam_raw.get("类型"))
                if not ck:
                    ibad.append(f"机位类型不在允许枚举中：{', '.join(pages.CAMERAS)}")
                cnote = str(cam_raw.get("note") or cam_raw.get("说明") or "").strip()
                if not cnote or len(cnote) > 120:
                    ibad.append("机位说明必填且 <=120 字")
                moving = cam_raw.get("moving") if "moving" in cam_raw else cam_raw.get("起止秒")
                cam_obj: dict[str, Any] = {"kind": ck, "note": cnote}
                if moving is not None:
                    if (
                        not isinstance(moving, list) or len(moving) != 2
                        or not all(_is_num(x) for x in moving)
                        or not (0 <= float(moving[0]) < float(moving[1]))
                        or (dur is not None and dur > 0 and float(moving[1]) > dur + 0.05)
                    ):
                        ibad.append(f"机位起止秒数 moving={moving} 不合法或超出片长")
                    else:
                        cam_obj["moving"] = [round(float(moving[0]), 3), round(float(moving[1]), 3)]
                cam_out = cam_obj

        parsed.append({
            "id": aid, "media": resolved_ref,
            "caseId": str(row.get("caseId") or row.get("案例编号") or "").strip(),
            "cut": cut_out, "camera": cam_out, "bad": ibad,
        })
        if ibad:
            bad.append(f"{aid}：{'；'.join(ibad)}")

    return {"kind": "cut_camera", "task": tid, "ok": not bad, "bad": bad, "warn": warn, "items": parsed}


def import_cut_camera(root: Path, folder: Path, *, task_id: str = "") -> list[dict[str, Any]]:
    """增量合并切点与机位标注到 library/pages/<id>.json（不覆盖既有非空字段，幂等 + 可撤回）。"""
    res = scan_cut_camera(root, folder, task_id=task_id)
    if not res["ok"]:
        raise LookError("NOT_READY", f"切点/机位校验未通过：{'；'.join(res['bad'])}")
    tid = res["task"] or "M4"
    led = load_ledger(root)
    results: list[dict[str, Any]] = []

    for item in res["items"]:
        aid = item["id"]
        key = f"{tid}/{aid}"
        digest = _digest({"media": item["media"], "cut": item["cut"], "camera": item["camera"]})
        if old := led["items"].get(key):
            if old.get("digest") == digest:
                results.append({"id": aid, "key": key, "done": True, "same": True, "why": "与已导入内容一致，已跳过"})
                continue
            results.append({"id": aid, "key": key, "done": False, "same": False, "why": "已导入过不同版本，请先 rollback"})
            continue

        rel = f"library/pages/{aid}.json"

        def _do() -> list[str]:
            cur = dict(pages.load(root, aid) or {"v": 1, "id": aid})
            skipped: list[str] = []
            if item["camera"]:
                if cur.get("camera") and cur.get("sourceKey") != key:
                    skipped.append("camera")
                else:
                    cur["camera"] = item["camera"]
            if item["cut"]:
                cases = [dict(c) for c in (cur.get("cases") or [])]
                target_case = next((c for c in cases if c.get("id") == item["caseId"]), None) if item["caseId"] else None
                if target_case is None and cases:
                    target_case = cases[0]
                if target_case is None:
                    if not item["media"]:
                        raise LookError("NO_MEDIA", f"{aid} 缺少可挂载切点的画面引用")
                    target_case = {"id": "main", "media": item["media"], "title": lib.get(root, aid)["name"][:40], "segments": [], "traits": []}
                    cases.append(target_case)
                if target_case.get("cut") and cur.get("sourceKey") != key:
                    skipped.append("cut")
                else:
                    target_case["cut"] = item["cut"]
                cur["cases"] = cases
            cur["sourceKey"] = cur.get("sourceKey") or key
            cur["by"] = cur.get("by") or "ft-intake"
            cur["at"] = lib.now()
            cur = pages.clean(root, cur) | {"by": cur["by"], "at": cur["at"]}
            _atomic_write_text(Path(root) / rel, json.dumps(cur, ensure_ascii=False, indent=1) + "\n")
            return skipped

        with lib.lock(root):
            skipped, files = _track_write(root, tid, [rel], _do)
            led["items"][key] = {"task": tid, "kind": "cut_camera", "id": aid, "digest": digest, "files": files, "at": lib.now()}
            led["tasks"][tid] = {"state": "accepted", "kind": "cut_camera", "at": lib.now()}
            _save_ledger(root, led)
        results.append({"id": aid, "key": key, "done": True, "same": False, "skipped": skipped, "why": ""})
    return results


# ---------------------------------------------------------------- 6A. kit/3 新详情文案

KIT3_KEYS = {
    "编号", "定义", "看点", "为什么有效", "适合", "不适合", "怎么做", "容易做错",
    "通用提示词", "动效提示词", "英文提示词", "在哪看到的", "有没有试过", "没做到的",
}


def scan_page(root: Path, folder: Path, *, task_id: str = "") -> dict[str, Any]:
    """校验 kit/3 新详情文案（条目.json）：新中文键名、>=2 个【变量】、无套话空话与案例混入。"""
    bad = _check_done_marker(folder)
    warn: list[str] = []

    d, err = _read_json_file(folder, "条目.json")
    if err or d is None:
        bad.append(err or "无法读取 条目.json")
        return {"kind": "page", "task": task_id, "ok": False, "bad": bad, "warn": warn, "items": []}

    tid = task_id or str(d.get("任务") or "").strip()
    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    rows = d.get("条目")
    if not isinstance(rows, list) or not rows:
        bad.append("条目.json 里缺少非空「条目」列表")
        return {"kind": "page", "task": tid, "ok": False, "bad": bad, "warn": warn, "items": []}

    all_ids = set(lib.all_ids(root))
    parsed: list[dict[str, Any]] = []
    for idx, row in enumerate(rows, 1):
        ibad: list[str] = []
        if not isinstance(row, dict):
            bad.append(f"第 {idx} 条格式不对")
            continue
        if odd := set(row) - KIT3_KEYS:
            warn.append(f"第 {idx} 条包含未定义键将被忽略：{'、'.join(sorted(odd))}")
        aid = str(row.get("编号") or "").strip()
        if not aid or aid not in all_ids:
            ibad.append(f"编号不在仓库中：{aid or '空'}")

        defn = str(row.get("定义") or "").strip()
        if not defn or len(defn) > 200:
            ibad.append("「定义」必填且 <=200 字")

        traits_raw = row.get("看点")
        core_traits: list[dict[str, str]] = []
        if not isinstance(traits_raw, list) or not (3 <= len(traits_raw) <= 5):
            ibad.append("「看点」必须为 3–5 条")
        else:
            for ti, tr in enumerate(traits_raw, 1):
                if isinstance(tr, dict):
                    lb = str(tr.get("名") or tr.get("短名") or tr.get("label") or "").strip()
                    tx = str(tr.get("说明") or tr.get("text") or "").strip()
                elif isinstance(tr, str) and "：" in tr:
                    lb, tx = [x.strip() for x in tr.split("：", 1)]
                else:
                    lb, tx = "", ""
                if not lb or len(lb) > 12 or not tx or len(tx) > 80:
                    ibad.append(f"第 {ti} 条看点须含短名(<=12字)与说明(<=80字)")
                else:
                    core_traits.append({"label": lb, "text": tx})

        why = str(row.get("为什么有效") or "").strip()
        if len(why) < 8 or len(why) > 400:
            ibad.append("「为什么有效」必填（8–400 字）")

        fit = row.get("适合")
        if not isinstance(fit, list) or not (3 <= len(fit) <= 6) or any(not str(x).strip() or len(str(x).strip()) > 40 for x in fit):
            ibad.append("「适合」必须为 3–6 个具体场合（每条 <=40 字）")

        unfit_raw = row.get("不适合")
        unfit = "；".join(str(x).strip() for x in unfit_raw if str(x).strip()) if isinstance(unfit_raw, list) else str(unfit_raw or "").strip()
        if len(unfit) < 6 or len(unfit) > 120:
            ibad.append("「不适合」必填至少一种并写明后果（6–120 字）")

        how = row.get("怎么做")
        if not isinstance(how, list) or not (3 <= len(how) <= 8) or any(not str(x).strip() or len(str(x).strip()) > 200 for x in how):
            ibad.append("「怎么做」必须为 3–8 步（每步 <=200 字）")

        pitfalls = row.get("容易做错")
        if not isinstance(pitfalls, list) or not (3 <= len(pitfalls) <= 6) or any(not str(x).strip() or len(str(x).strip()) > 160 for x in pitfalls):
            ibad.append("「容易做错」必须为 3–6 条（每条 <=160 字）")

        prompt = str(row.get("通用提示词") or "").strip()
        if count_vars(prompt) < 2:
            ibad.append("「通用提示词」至少需要 2 个【变量】")

        where_seen = row.get("在哪看到的")
        if not any(len(s.strip()) >= 4 for s in _strings(where_seen)):
            ibad.append("「在哪看到的」必填，须写明每个看点在画面的具体位置")

        patch = {
            "definition": defn, "coreTraits": core_traits, "whyItWorks": why,
            "fitTasks": [str(x).strip() for x in fit] if isinstance(fit, list) else [],
            "fitLimit": unfit,
            "howToMake": [str(x).strip() for x in how] if isinstance(how, list) else [],
            "commonPitfalls": [str(x).strip() for x in pitfalls] if isinstance(pitfalls, list) else [],
            "generalPromptZh": prompt,
            **({"generalMotionZh": str(row["动效提示词"]).strip()} if str(row.get("动效提示词") or "").strip() else {}),
            **({"generalPromptEn": str(row["英文提示词"]).strip()} if str(row.get("英文提示词") or "").strip() else {}),
        }
        parsed.append({"id": aid, "bad": ibad, "patch": patch, "raw": row})
        if ibad:
            bad.append(f"{aid or f'第{idx}条'}：{'；'.join(ibad)}")

    return {"kind": "page", "task": tid, "ok": not bad, "bad": bad, "warn": warn, "items": parsed}


def import_page(root: Path, folder: Path, *, task_id: str = "") -> list[dict[str, Any]]:
    """增量合并 kit/3 详情文案到 library/pages/<id>.json（保留既有字段不覆盖，幂等 + 可撤回）。"""
    res = scan_page(root, folder, task_id=task_id)
    if not res["ok"]:
        raise LookError("NOT_READY", f"详情文案校验未通过：{'；'.join(res['bad'])}")
    tid = res["task"] or "P"
    led = load_ledger(root)
    results: list[dict[str, Any]] = []

    for item in res["items"]:
        aid = item["id"]
        key = f"{tid}/{aid}"
        digest = _digest(item["patch"])
        if old := led["items"].get(key):
            if old.get("digest") == digest:
                results.append({"id": aid, "key": key, "done": True, "same": True, "why": "与已导入内容一致，已跳过"})
                continue
            results.append({"id": aid, "key": key, "done": False, "same": False, "why": "已导入过不同版本，请先 rollback"})
            continue

        rel = f"library/pages/{aid}.json"

        def _do() -> list[str]:
            cur = pages.load(root, aid)
            merged, skipped = _merge_page_fields(root, aid, item["patch"], key)
            cleaned = pages.clean(root, merged)
            cleaned["by"] = (cur or {}).get("by") or "ft-intake"
            cleaned["at"] = lib.now()
            _atomic_write_text(Path(root) / rel, json.dumps(cleaned, ensure_ascii=False, indent=1) + "\n")
            return skipped

        with lib.lock(root):
            skipped, files = _track_write(root, tid, [rel], _do)
            led["items"][key] = {"task": tid, "kind": "page", "id": aid, "digest": digest, "files": files, "at": lib.now()}
            led["tasks"][tid] = {"state": "accepted", "kind": "page", "at": lib.now()}
            _save_ledger(root, led)
        results.append({"id": aid, "key": key, "done": True, "same": False, "skipped": skipped, "why": ""})
    return results


# ---------------------------------------------------------------- 6C. T02 版式对照 / 6D. T05 调色观测 / 6E. T12 模板元数据

def _scan_simple_page_field(
    root: Path,
    folder: Path,
    *,
    task_id: str,
    kind: str,
    field: str,
    validator: Callable[[dict[str, Any], str, Any], Any],
) -> dict[str, Any]:
    bad = _check_done_marker(folder)
    warn: list[str] = []
    d, err = _read_json_file(folder, "条目.json")
    if err or d is None:
        bad.append(err or "无法读取 条目.json")
        return {"kind": kind, "task": task_id, "ok": False, "bad": bad, "warn": warn, "items": []}

    tid = task_id or str(d.get("任务") or "").strip()
    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    rows = d.get("条目")
    if not isinstance(rows, list) or not rows:
        bad.append("条目.json 里缺少非空「条目」列表")
        return {"kind": kind, "task": tid, "ok": False, "bad": bad, "warn": warn, "items": []}

    all_ids = set(lib.all_ids(root))
    parsed: list[dict[str, Any]] = []
    for idx, row in enumerate(rows, 1):
        ibad: list[str] = []
        if not isinstance(row, dict):
            bad.append(f"第 {idx} 条格式不对")
            continue
        aid = str(row.get("编号") or "").strip()
        if not aid or aid not in all_ids:
            ibad.append(f"编号不在仓库中：{aid or '空'}")
        raw_val = row.get(field)
        cleaned_val = None
        if not raw_val:
            ibad.append(f"缺少 {field} 字段")
        else:
            cleaned_val = validator(row, aid, ibad)
        parsed.append({"id": aid, "bad": ibad, field: cleaned_val})
        if ibad:
            bad.append(f"{aid or f'第{idx}条'}：{'；'.join(ibad)}")
    return {"kind": kind, "task": tid, "ok": not bad, "bad": bad, "warn": warn, "items": parsed}


def scan_layout_compare(root: Path, folder: Path, *, task_id: str = "") -> dict[str, Any]:
    """校验 T02 版式对照（layoutCompare）：复用 pages._layout_compare 并强制 longTitle >= 24 字。"""
    def _val(row: dict[str, Any], aid: str, ibad: list[str]) -> Any:
        try:
            lc = pages._layout_compare(row["layoutCompare"])
            if len(lc["content"]["longTitle"]) < 24:
                ibad.append(f"layoutCompare.content.longTitle 长度须 >= 24 字（当前 {len(lc['content']['longTitle'])} 字）")
            return lc
        except LookError as e:
            ibad.append(f"layoutCompare 校验失败：{e.message}")
            return None

    return _scan_simple_page_field(root, folder, task_id=task_id, kind="layout_compare", field="layoutCompare", validator=_val)


def import_layout_compare(root: Path, folder: Path, *, task_id: str = "") -> list[dict[str, Any]]:
    """幂等写入 T02 版式对照到 library/pages/<id>.json（保留既有字段，支持快照撤回）。"""
    return _import_page_field_batch(
        root, folder, task_id=task_id, scan_fn=scan_layout_compare,
        default_tid="T02", kind="layout_compare", field="layoutCompare", err_prefix="版式对照校验未通过",
    )


def scan_grade_notes(root: Path, folder: Path, *, task_id: str = "") -> dict[str, Any]:
    """校验 T05-notes 调色观测说明：复用 pages._grade_notes 并检查文本安全。"""
    def _val(row: dict[str, Any], aid: str, ibad: list[str]) -> Any:
        try:
            return pages._grade_notes(row["gradeNotes"])
        except LookError as e:
            ibad.append(f"gradeNotes 校验失败：{e.message}")
            return None

    return _scan_simple_page_field(root, folder, task_id=task_id, kind="grade_notes", field="gradeNotes", validator=_val)


def import_grade_notes(root: Path, folder: Path, *, task_id: str = "") -> list[dict[str, Any]]:
    """幂等增量合并 gradeNotes 到 library/pages/<id>.json（保留既有字段不覆盖，支持 rollback）。"""
    return _import_page_field_batch(
        root, folder, task_id=task_id, scan_fn=scan_grade_notes,
        default_tid="T05-notes", kind="grade_notes", field="gradeNotes", err_prefix="调色观测校验未通过",
    )


def scan_template_meta(root: Path, folder: Path, *, task_id: str = "") -> dict[str, Any]:
    """校验 T12-meta 模板元数据：目标须有 live 样片且 slots[].key 真实存在于 sample.params 且无重复。"""
    all_ids = set(lib.all_ids(root))
    smp_map = lib.samples(root)

    def _val(row: dict[str, Any], aid: str, ibad: list[str]) -> Any:
        sample = smp_map.get(aid)
        if aid in all_ids and not sample:
            ibad.append(f"{aid} 没有对应的 live 样片")
        try:
            tm = pages._template_meta(row["templateMeta"])
            if sample:
                param_keys = {str(p.get("key") or "") for p in (sample.get("params") or [])}
                seen_keys: set[str] = set()
                for s in tm["slots"]:
                    sk = s["key"]
                    if sk in seen_keys:
                        ibad.append(f"slots[].key 重复：{sk}")
                    elif sk not in param_keys:
                        ibad.append(f"slots[].key 不在样片 params 中：{sk}")
                    seen_keys.add(sk)
            return tm
        except LookError as e:
            ibad.append(f"templateMeta 校验失败：{e.message}")
            return None

    return _scan_simple_page_field(root, folder, task_id=task_id, kind="template_meta", field="templateMeta", validator=_val)


def import_template_meta(root: Path, folder: Path, *, task_id: str = "") -> list[dict[str, Any]]:
    """幂等增量合并 templateMeta 到 library/pages/<id>.json（保留既有字段不覆盖，支持 rollback）。"""
    return _import_page_field_batch(
        root, folder, task_id=task_id, scan_fn=scan_template_meta,
        default_tid="T12-meta", kind="template_meta", field="templateMeta", err_prefix="模板元数据校验未通过",
    )


# ---------------------------------------------------------------- 6F. T08 真实作品（works）

def scan_works(root: Path, folder: Path, *, task_id: str = "") -> dict[str, Any]:
    """校验 T08 真实作品中文交付包（对齐 T08-1/交付/条目.json），支持截图查重与 look_works.clean 校验。"""
    from tools import look_works as works
    bad = _check_done_marker(folder)
    warn: list[str] = []

    d, err = _read_json_file(folder, "条目.json")
    if err or d is None:
        bad.append(err or "无法读取 条目.json")
        return {"kind": "works", "task": task_id, "ok": False, "bad": bad, "warn": warn, "items": []}

    tid = task_id or str(d.get("任务") or "").strip()
    tb, tw = _check_text_safety(d)
    bad += tb
    warn += tw

    rows = d.get("作品")
    if not isinstance(rows, list) or not rows:
        bad.append("条目.json 里缺少非空「作品」列表")
        return {"kind": "works", "task": tid, "ok": False, "bad": bad, "warn": warn, "items": []}

    kind_map = {v: k for k, v in works.KINDS.items()}
    seen_map = {v: k for k, v in works.SEEN.items()}
    dim_map = {v: k for k, v in lib.DIMS.items()}
    shot_shas: dict[str, str] = {}
    parsed: list[dict[str, Any]] = []

    for idx, row in enumerate(rows, 1):
        ibad: list[str] = []
        if not isinstance(row, dict):
            bad.append(f"第 {idx} 件作品格式不对")
            continue
        title = str(row.get("片名") or "").strip()
        url = str(row.get("链接") or "").strip()
        if not title:
            ibad.append("缺少片名")
        if not URL_RE.fullmatch(url):
            ibad.append(f"链接格式不合法：{url or '空'}")

        raw_kinds = row.get("类型") or []
        kinds: list[str] = []
        if not isinstance(raw_kinds, list):
            ibad.append("类型须为列表")
        else:
            for rk in raw_kinds:
                if rk in works.KINDS:
                    kinds.append(rk)
                elif rk in kind_map:
                    kinds.append(kind_map[rk])
                else:
                    ibad.append(f"不认识的作品类型：{rk}")

        seen_raw = str(row.get("怎么看的") or "").strip()
        seen = seen_raw if seen_raw in works.SEEN else seen_map.get(seen_raw, "")
        if seen_raw and not seen:
            ibad.append(f"不认识的观看方式：{seen_raw}")

        heat_rows = []
        for h in row.get("热度") or []:
            if not isinstance(h, dict):
                ibad.append("热度项须为对象")
                continue
            heat_rows.append({
                "metric": h.get("指标"), "value": h.get("数值"),
                "at": h.get("看到的日期") or "", "basis": h.get("在哪看到") or "", "url": url,
            })

        clips = []
        for cidx, c in enumerate(row.get("片段") or [], 1):
            if not isinstance(c, dict):
                ibad.append(f"第 {cidx} 段格式不对")
                continue
            dims: list[str] = []
            for dm in c.get("维度") or []:
                if dm in lib.DIMS:
                    dims.append(dm)
                elif dm in dim_map:
                    dims.append(dim_map[dm])
                else:
                    ibad.append(f"第 {cidx} 段维度不认识：{dm}")
            for sn in c.get("截图") or []:
                sf, serr = _safe_file(folder, str(sn), 20_000_000)
                if serr or sf is None:
                    ibad.append(serr or f"缺少截图：{sn}")
                    continue
                sha = hashlib.sha256(sf.read_bytes()).hexdigest()
                if prev := shot_shas.get(sha):
                    ibad.append(f"截图重复（{sn} 与 {prev} 字节完全一致）")
                else:
                    shot_shas[sha] = str(sn)
            clips.append({
                "from": c.get("从"), "to": c.get("到"), "title": c.get("看哪里") or "",
                "see": c.get("看到了什么") or "", "why": c.get("为什么好") or "",
                "how": c.get("怎么做") or "", "refs": list(c.get("对应编号") or []), "dims": dims,
            })

        work_raw: dict[str, Any] = {
            "title": title, "author": str(row.get("作者") or "").strip(),
            "links": [{"url": url}] if url else [], "kinds": kinds,
            "published": str(row.get("发布日期") or "").strip(), "seconds": row.get("片长秒"),
            "seen": seen, "access": "ok" if seen == "page" else "",
            "say": str(row.get("讲了什么") or "").strip(), "take": str(row.get("最值得学") or "").strip(),
            "limits": str(row.get("不足") or "").strip(), "tools": str(row.get("用了什么工具") or "").strip(),
            "heat": heat_rows, "clips": clips, "sourceKey": f"{tid}/{idx:02d}",
        }
        cleaned = None
        if not ibad:
            try:
                cleaned = works.clean(root, work_raw)
                old, why = works.twin(root, cleaned)
                if old:
                    warn.append(f"{title[:20]} 与既有作品 {old['id']} 重复（{why}），导入时将合并")
            except LookError as e:
                ibad.append(e.message)

        parsed.append({"id": title[:24] or f"work-{idx}", "bad": ibad, "raw": work_raw, "cleaned": cleaned, "index": idx})
        if ibad:
            bad.append(f"{title[:24] or f'第{idx}件'}：{'；'.join(ibad)}")

    return {"kind": "works", "task": tid, "ok": not bad, "bad": bad, "warn": warn, "items": parsed}


def import_works(root: Path, folder: Path, *, task_id: str = "") -> list[dict[str, Any]]:
    """幂等导入 T08 真实作品到 library/works/WK-*.json（支持快照撤回）。"""
    from tools import look_works as works
    res = scan_works(root, folder, task_id=task_id)
    if not res["ok"]:
        raise LookError("NOT_READY", f"作品校验未通过：{'；'.join(res['bad'])}")
    tid = res["task"] or "T08"
    led = load_ledger(root)
    results: list[dict[str, Any]] = []
    for item in res["items"]:
        idx = item["index"]
        key = f"{tid}/w{idx:02d}"
        digest = _digest(item["raw"])
        if old := led["items"].get(key):
            if old.get("digest") == digest:
                results.append({"id": old.get("id") or key, "key": key, "done": True, "same": True, "why": "与已导入内容一致，已跳过"})
                continue
            results.append({"id": old.get("id") or key, "key": key, "done": False, "same": False, "why": "已导入过不同版本，请先 rollback"})
            continue

        def _do() -> dict[str, Any]:
            return works.save(root, item["raw"], by="ft-intake")

        with lib.lock(root):
            saved, files = _track_write(root, tid, ["library/works"], _do)
            led["items"][key] = {"task": tid, "kind": "works", "id": saved["id"], "digest": digest, "files": files, "at": lib.now()}
            led["tasks"][tid] = {"state": "accepted", "kind": "works", "at": lib.now()}
            _save_ledger(root, led)
        results.append({"id": saved["id"], "key": key, "done": True, "same": False, "why": ""})
    return results
