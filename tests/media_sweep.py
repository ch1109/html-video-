"""逐条核对库里能看的东西是否真的打得开（S34，T03）。用法：.venv/bin/python tests/media_sweep.py [输出.json]

查三类：完整样片（页面能取、封面和短片能解码）、示例图片视频音频（能解码）、技术示例（源码取得到、提示词可复制）。缺的逐条列出。
"""
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from tools import look_api as api, look_library as lib, look_media as media, look_prompts as prompts, look_samples as smp  # noqa: E402


def opens(p: Path) -> str:
    if not p.is_file():
        return "文件不在"
    r = subprocess.run(["ffprobe", "-v", "error", "-protocol_whitelist", "file", "-show_entries", "stream=codec_type", "-of", "csv=p=0", str(p)], capture_output=True, text=True, timeout=30)
    return "" if r.returncode == 0 and r.stdout.strip() else "解不开"


def main() -> int:
    every, jobs, bad = lib.load_all(ROOT), [], []
    counts = {"样片": 0, "示例文件": 0, "动态示意": 0, "技术示例": 0, "能复制提示词": 0}
    for aid in lib.samples(ROOT):
        counts["样片"] += 1
        d = ROOT / "library/samples" / aid
        jobs += [(aid, d / n) for n in ("poster.jpg", "loop.webm")]
        if len(smp.html(ROOT, aid)) < 500:
            bad.append([aid, "样片页面是空的"])
    index, made = lib.sketch_index(ROOT), lib.samples(ROOT)
    for aid, a in every.items():
        for f in media.view(ROOT, aid):
            counts["示例文件"] += 1
            jobs.append((aid, ROOT / f["url"].removeprefix("/files/")))
        if (k := lib.sketch(ROOT, a, index, made)) and k.get("loop"):
            counts["动态示意"] += 1
            jobs.append((aid, ROOT / k["loop"].split("?")[0].removeprefix("/files/")))
        for demo in lib.tech_demos(ROOT, a):
            counts["技术示例"] += 1
            if not api.demo_source(ROOT, demo["id"]).strip():
                bad.append([demo["id"], "没有源码"])
        if prompts.make(ROOT, aid, "main")["text"].strip():
            counts["能复制提示词"] += 1
        else:
            bad.append([aid, "提示词是空的"])
    once = list(dict.fromkeys(jobs))
    with ThreadPoolExecutor(8) as pool:
        bad += [[aid, f"{p.name} {why}"] for (aid, p), why in zip(once, pool.map(lambda x: opens(x[1]), once)) if why]
    out = {"条目": len(every), **counts, "核对的文件": len(once), "有问题": bad}
    print(json.dumps(out, ensure_ascii=False, indent=1))
    if len(sys.argv) > 1:
        Path(sys.argv[1]).write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    return bool(bad)


if __name__ == "__main__":
    raise SystemExit(main())
