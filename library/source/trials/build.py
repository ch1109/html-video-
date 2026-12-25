"""随库提供的换题试做：六个库各拿一条做法，换一个完全不同的题材再做一次（S34 W07）。

    .venv/bin/python library/source/trials/build.py [--sheet 目录]

带 --sheet 只出联系表给人核对，不改库。不带时导出成片到 library/trials/，并写 library/catalog/trials.json。
结论由 AI 对着逐帧画面写在 CASES 里，只算“AI 核对”，不会让规则变成已验证。
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT))
from tools import _cache, look_media, look_samples as smp, look_trials as tr, research as rs  # noqa: E402

OUT = ROOT / "library/trials"
AT = "2026-12-25T10:40:00Z"
HTML = {"name": "HTML 逐帧导出", "version": "Chromium"}
# 每条：条目、用途、文件名、题材、怎么来的、秒数、必须守住的条件、看到了什么
CASES = [
    {"entry": "V01-09", "target": "image", "media": ("S039", "一只狐狸站在森林深处"), "topic": "狐狸站在森林深处", "tool": {"name": "Gemini 生图"}, "hard": ["画面里没有留下小车站的东西"],
     "note": "两张图用同一段画法说明，只换了画面内容。每张只画了一次，构图由它自己定"},
    {"entry": "X01-05", "target": "video", "sample": "S196", "name": "x01-05-tea", "seconds": 9, "topic": "查一种茶", "tool": HTML, "hard": ["没有留下原来的词", "结果里的字都看得清"], "note": "9 个词全都带“茶”字",
     "params": {"query": "茶", "words": "茶叶产地\n泡茶水温\n红茶\n抹茶粉\n功夫茶具\n早茶点心\n茶马古道\n白茶存放\n茶园"}},
    {"entry": "X01-05", "target": "video", "sample": "S196", "name": "x01-05-tea-2", "seconds": 9, "topic": "查一种茶", "tool": HTML, "hard": ["没有留下原来的词", "结果里的字都看得清"], "retry": "x01-05-tea", "note": "9 个词里只留 5 个带“茶”字，和样片自带的例子一样多",
     "params": {"query": "茶", "words": "茶叶产地\n泡茶水温\n紫砂壶\n红茶\n山泉水\n功夫茶具\n竹筛\n茶马古道\n陶罐"}},
    {"entry": "M01-03", "target": "video", "page": "busy.html", "name": "m01-03-busy", "seconds": 4, "topic": "这周真的忙翻了", "tool": HTML, "hard": ["整句话最后完整可读"],
     "note": "照规则重新做的一段，没有用原来样例的代码"},
    {"entry": "M02-11", "target": "video", "sample": "S222", "name": "m02-11-rain", "seconds": 8, "topic": "雨停之前先别急着走", "tool": HTML, "hard": ["没有留下原来的字"],
     "params": {"title": "雨停之前/先别急着走", "key": "雨", "body": "屋檐下的人都在看天。再等五分钟，路灯就亮了。", "by": "天气"}},
    {"entry": "M03-02", "target": "video", "page": "porthole.html", "name": "m03-02-porthole", "seconds": 5, "topic": "从船舱的圆窗到海面", "tool": HTML, "hard": ["没有出现收音机和舞台"],
     "note": "照规则重新画的一段，没有用原来样例的代码"},
    {"entry": "D01-01", "target": "edit", "page": "stamp.html", "name": "d01-01-stamp", "seconds": 4, "topic": "在文件上盖章", "tool": HTML, "hard": ["印只盖一次"],
     "note": "第 1.4 秒换近景，章落纸是第 1.56 秒"},
]
VERDICTS = json.loads((HERE / "verdicts.json").read_text("utf-8")) if (HERE / "verdicts.json").is_file() else {}


def page(c: dict, d: Path) -> Path:
    if c.get("page"):
        return HERE / c["page"]
    smp.write_page(ROOT, c["sample"], d, params=c["params"], width=1920, height=1080, duration=c["seconds"])
    return d / "index.html"


def sheet(c: dict, out: Path) -> None:
    with tempfile.TemporaryDirectory(prefix="trial-") as tmp:
        d, n = Path(tmp), 12
        times = ",".join(f"{c['seconds'] * (i + 0.5) / n:.3f}" for i in range(n))
        smp._export(page(c, d / "page"), ["--snapshots", str(d / "s"), "--times", times, "--width", "1920", "--height", "1080"])
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-pattern_type", "glob", "-i", str(d / "s/*.png"), "-vf", "scale=640:-2,tile=3x4", "-frames:v", "1", str(out / f"{c['name']}.jpg")], check=True)


def film(c: dict) -> None:
    with tempfile.TemporaryDirectory(prefix="trial-") as tmp:
        d = Path(tmp)
        smp._export(page(c, d / "page"), ["--out", str(d / "out.mp4"), "--workers", "2", "--width", "1920", "--height", "1080", "--duration", str(c["seconds"]), "--fps", "30"])
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(d / "out.mp4"), "-vf", "scale=1280:720:flags=lanczos", "-c:v", "libx264", "-crf", "21", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(OUT / f"{c['name']}.mp4")], check=True)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(c["seconds"] * 0.7), "-i", str(OUT / f"{c['name']}.mp4"), "-frames:v", "1", "-q:v", "3", str(OUT / f"{c['name']}.jpg")], check=True)


def record(n: int, c: dict) -> dict:
    ids = {x.get("name"): f"TR-00000000-{i:02}" for i, x in enumerate(CASES, 1)}
    sub = tr.subject(ROOT, c["entry"])
    if c.get("media"):
        aid, topic = c["media"]
        x = next(i for i in look_media.items(ROOT, aid) if i["subject"] == topic)
        files = [{"id": "i1", "kind": "image", "name": x["file"], "url": f"/files/library/media/{aid}/{x['file']}", "width": x["width"], "height": x["height"]}]
        prompt = x.get("prompt", "")
    else:
        files, prompt = [{"id": "i1", "kind": "video", "name": f"{c['name']}.mp4", "url": f"/files/library/trials/{c['name']}.mp4", "posterUrl": f"/files/library/trials/{c['name']}.jpg", "width": 1280, "height": 720, "durationMs": int(c["seconds"] * 1000)}], ""
    checks, v = tr._checks(sub, c["hard"]), VERDICTS[c.get("name") or c["entry"]]
    done = {"by": "agent", "at": AT, "results": dict(zip([x["id"] for x in checks], v["results"])), "fails": v.get("fails", []), "note": v["note"]}
    return {"id": f"TR-00000000-{n:02}", "owner": "", "shared": True, "by": "agent", "at": AT, "base": sub["base"], "ref": sub["ref"], "rules": sub["rules"], "sha": sub["sha"], "ruleText": sub["core"], "target": c["target"], "kind": "swap",
            "tool": {"name": "", "version": "", "params": "", "seed": "", **c["tool"]}, "inputs": {"topic": c["topic"], "text": "", **tr._measured(files)}, "source": "", "prompt": prompt, "note": c.get("note", ""), "files": files, "retryOf": ids.get(c.get("retry"), ""), "attempt": 2 if c.get("retry") else 1,
            "checks": checks, "review": None, "aiReview": {**done, "verdict": tr.verdict(checks, done["results"])}}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sheet", type=Path)
    a = ap.parse_args()
    made = [c for c in CASES if not c.get("media")]
    with ThreadPoolExecutor(3) as pool:
        if a.sheet:
            a.sheet.mkdir(parents=True, exist_ok=True)
            list(pool.map(lambda c: sheet(c, a.sheet), made))
            return
        OUT.mkdir(exist_ok=True)
        list(pool.map(film, [c for c in made if not (OUT / f"{c['name']}.mp4").is_file()]))
    rs.write(ROOT / "library/catalog/trials.json", {"note": "随库提供的换题试做。由 AI 对着逐帧画面核对，没有经人看过。重新生成：library/source/trials/build.py", "items": [record(n, c) for n, c in enumerate(CASES, 1)]})


if __name__ == "__main__":
    main()
