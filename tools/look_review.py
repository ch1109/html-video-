"""成片与风格要求的核对（S30）。

机器只回答能客观判定的项：通过 / 偏差 / 无法判断。审美项只列问题，由看片的人填写，
模型不给分，也不代填。用户写下的偏差可以变成对资产的修改建议，仍须用户采纳才生效。
"""
from __future__ import annotations

import hashlib
import json
import subprocess
from pathlib import Path
from typing import Any

from tools import _cache, look_library as lib, look_resolve as look

LookError = lib.LookError
NEAR = 46          # RGB 欧氏距离，约等于肉眼看着仍是同一种颜色
PALETTE_PASS = 0.6  # 六成以上像素贴近选定色板算通过；经验值，结果里会一并给出实测比例


def _sha(path: Path) -> str | None:
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None


def baseline(project: Path) -> dict[str, Any]:
    """应用选择时记下锁定项的原样，之后才能判断有没有被改动。"""
    script = next((s for r in ("inputs/script.txt", "script.txt") if (s := _sha(project / r))), None)
    voice = next((s for r in ("audio/final_mix.wav", "audio/narration.wav", "inputs/audio.wav") if (s := _sha(project / r))), None)
    return {"copy": script, "audio": voice, "duration": look.timeline(project)["total"]}


def _export(project: Path, version: str | None) -> dict[str, Any]:
    rows = (lib.read_json(project / "project.json", {}) or {}).get("exports") or []
    row = next((e for e in reversed(rows) if version in (None, "", e.get("version"))), None)
    if not row:
        raise LookError("VERSION_NOT_FOUND", "还没有这一版成片", 404)
    return row


def _palette_share(video: Path, colors: list[str], start: float, end: float) -> float | None:
    """在作用区间内均匀取 6 帧，统计贴近色板的像素比例。"""
    base = [tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in colors]
    # “压暗”是常用处理：色板颜色叠上色板里最深的那一色，仍算同一套色
    dark = min(base, key=sum)
    rgb = base + [tuple(a + (d - a) * k for a, d in zip(c, dark)) for c in base if c != dark for k in (0.25, 0.5)]
    near = total = 0
    for k in range(6):
        t = start + (end - start) * (k + 0.5) / 6
        cp = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", str(video), "-frames:v", "1", "-vf", "scale=64:64",
                             "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, timeout=60)
        px = cp.stdout
        for i in range(0, len(px) - 2, 3):
            total += 1
            near += any((px[i] - r) ** 2 + (px[i + 1] - g) ** 2 + (px[i + 2] - b) ** 2 <= NEAR ** 2 for r, g, b in rgb)
    return near / total if total else None


def evaluate(root: Path, project: Path, version: str | None = None) -> dict[str, Any]:
    cur = look.current(project)
    if not cur:
        raise LookError("NO_LOOK", "这部作品还没有选风格", 404)
    exp = _export(project, version)
    res = look.resolve(root, project, cur["selection"])
    fps, total = res["timeline"]["fps"], res["timeline"]["total"]
    rows: list[dict[str, str]] = []

    def add(name: str, result: str, detail: str) -> None:
        rows.append({"name": name, "result": result, "detail": detail})

    stamp = exp.get("look") or {}
    if not stamp:
        add("成片对应的选择", "unknown", "这一版导出时还没有记录风格选择")
    elif stamp.get("sha") == cur["sha"]:
        add("成片对应的选择", "pass", f"按第 {cur['revision']} 版选择制作")
    else:
        add("成片对应的选择", "fail", f"成片用的是第 {stamp.get('revision')} 版选择，现在是第 {cur['revision']} 版")
    add("Agent 读过要求", "pass" if stamp.get("acknowledged") else "fail", "导出前有读取回执" if stamp.get("acknowledged") else "没有读取回执")

    page = project / "output_video.html"
    html = page.read_text(encoding="utf-8", errors="replace") if page.is_file() else ""
    for ref in dict.fromkeys(s["effect"]["asset"] for s in res["segments"] if s["effect"]):
        aid = ref.split("@")[0]
        name = next(u["name"] for u in res["used"] if u["ref"] == ref)
        if f"effects.{aid}" in html:
            add(f"动效「{name}」", "pass", "画面工程调用了这个动效模块")
        else:
            add(f"动效「{name}」", "unknown", "没有调用现成模块，可能是另行实现，请看片确认")

    was, now = cur.get("baseline") or {}, baseline(project)
    for k in cur["selection"]["locks"]:
        d = k["dim"]
        if d in ("copy", "audio", "duration"):
            if was.get(d) is None:
                add(f"锁定{look.LOCKS[d]}", "unknown", "应用选择时还没有这项内容，无法对照")
            else:
                same = was[d] == now[d]
                add(f"锁定{look.LOCKS[d]}", "pass" if same else "fail", "与应用选择时一致" if same else "和应用选择时不一样了")
        elif not k.get("asset"):
            add(f"锁定{look.LOCKS[d]}", "unknown", "需要看片对照上一版")

    video = project / exp["path"]
    for s in res["segments"]:
        c = s["dims"].get("color")
        pal = (lib.get(root, *_split(c["asset"])).get("spec") or {}).get("palette") if c and c["asset"] else None
        if not pal or not video.is_file():
            continue
        a, b = s["start"] / fps, (s["end"] or total or s["start"] + 5 * fps) / fps
        share = _palette_share(video, pal, a, b)
        if share is not None:
            add(f"{a:.1f}–{b:.1f} 秒的色彩", "pass" if share >= PALETTE_PASS else "fail",
                f"{share:.0%} 的画面贴近「{c['name']}」的色板（六成以上算通过，深浅渐变和照片会拉低这个数）")
    asks = [{"asset": u["ref"], "name": u["name"], "question": q}
            for u in res["used"] for q in (lib.get(root, *_split(u["ref"])).get("spec") or {}).get("judge") or []]
    asks.append({"asset": None, "name": "整体", "question": "风格是否服务于内容，而不是抢戏"})
    answers = [r for r in lib.read_json(look._dir(project) / "reviews.json", []) or [] if r["version"] == exp["version"]]
    return {"version": exp["version"], "rules": rows, "questions": asks, "answers": answers,
            "note": "左栏由程序核对；右栏只能由看过片子的人判断。"}


def _split(ref: str) -> tuple[str, int]:
    aid, rev = ref.split("@")
    return aid, int(rev)


def answer(root: Path, project: Path, body: dict[str, Any]) -> dict[str, Any]:
    """看片人的判断。verdict=off 且写了说明时，同时生成一条对该资产的修改建议。"""
    from tools import workbench_feedback
    exp = _export(project, body.get("version"))
    verdict, note = body.get("verdict"), str(body.get("note") or "").strip()
    if verdict not in ("ok", "off") or not str(body.get("question") or "").strip():
        raise LookError("INVALID_PARAM", "请选择符合或有偏差")
    if verdict == "off" and not note:
        raise LookError("INVALID_PARAM", "有偏差时请写一句哪里不对")
    row = {"at": lib.now(), "version": exp["version"], "asset": body.get("asset"), "question": str(body["question"])[:300], "verdict": verdict, "note": note[:600]}
    if verdict == "off" and body.get("asset") and body.get("suggest"):
        aid, _ = _split(body["asset"])
        spec = lib.get(root, aid).get("spec") or {}
        prop = lib.propose(root, aid, {"spec": {**spec, "avoid": [*(spec.get("avoid") or []), note[:600]]}}, by="user",
                           reason=f"看片反馈：{note}", evidence={"project": project.name, "version": exp["version"]})
        row["proposal"] = prop["id"]
    path = look._dir(project) / "reviews.json"
    with workbench_feedback.project_lock(project):
        _cache._atomic_write_json(path, [*(lib.read_json(path, []) or []), row])
    return row
