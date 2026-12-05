#!/usr/bin/env python3
"""S1 复刻项目准备：按 project.json 的 tokensPath 编译共享 tokens，复制 GSAP、风格 kit 与口播到 composition/。
kit 来源为 tokens 同目录的 kit/（风格包的实现候选），复制品不得在项目内手改。

用法：.venv/bin/python scripts/s1_prepare.py --project projects/PROJECT-S1-REPRO-A
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from tools._project import tokens_path  # noqa: E402
from tools.compile_tokens import build  # noqa: E402

GSAP = ROOT / "projects/PROJECT-S0-SMOKE/composition/assets/vendor/gsap-3.15.0.min.js"
KIT_FILES = ("kit.css", "kit.js", "art.js", "grain.png")


def _sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def register_assets(project: Path, meta: dict) -> None:
    """登记占位素材（T5.2）：全部本地程序生成或系统 TTS，不含原片画面、真人肖像与角标（R4.3）。"""
    tts = meta["audio"]["tts"]
    assets = [
        {"id": "AST-s1-art", "type": "code-svg", "path": "composition/kit/art.js", "sha256": _sha(project / "composition/kit/art.js"),
         "provider": "procedural", "source": "self-generated",
         "generator": "STYLE-001 kit/art.js：无脸中性人物剪影、简化金属物件、静物与空间示意（SVG，原创）",
         "license": "commercial-ok", "status": "placeholder",
         "gap": "无真实摄影抠像与写实金属质感，是复刻的已知素材缺口"},
        {"id": "AST-s1-grain", "type": "image", "path": "composition/kit/grain.png", "sha256": _sha(project / "composition/kit/grain.png"),
         "provider": "procedural", "source": "self-generated", "generator": "ffmpeg geq 随机灰度噪声 540×960",
         "license": "commercial-ok", "status": "verified"},
        {"id": "AST-s1-voice-tts", "type": "audio", "path": meta["audio"]["voice"], "sha256": _sha(project / meta["audio"]["voice"]),
         "provider": "local-tts", "source": f"macOS say -v {tts['voice']} -r {tts['rate']} → tools/tts_preview.py（48 kHz 立体声，两遍 loudnorm I=-16:TP=-1.5）",
         "license": "restricted", "licenseNote": "系统 TTS 占位，仅预览，不作正式配音", "status": "verified"},
    ]
    (project / "assets").mkdir(exist_ok=True)
    (project / "assets/assets.json").write_text(json.dumps({"assets": assets}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def prepare(project: Path) -> dict:
    tp = tokens_path(project)
    comp = project / "composition"
    res = build(tp, comp)
    if res.final_status() == "fail":
        return {"status": "fail", "issues": res.issues}
    kit_src = tp.parent / "kit"
    (comp / "kit").mkdir(parents=True, exist_ok=True)
    (comp / "compositions").mkdir(parents=True, exist_ok=True)
    (comp / "assets" / "vendor").mkdir(parents=True, exist_ok=True)
    for name in KIT_FILES:
        shutil.copyfile(kit_src / name, comp / "kit" / name)
    shutil.copyfile(kit_src / "captions.html", comp / "compositions" / "captions.html")
    shutil.copyfile(GSAP, comp / "assets" / "vendor" / GSAP.name)
    meta = json.loads((project / "project.json").read_text(encoding="utf-8"))
    voice = project / meta["audio"]["voice"]
    shutil.copyfile(voice, comp / "assets" / "voice-tts.wav")
    register_assets(project, meta)
    return {"status": "pass", "tokens": str(tp.relative_to(ROOT)), "kit": str(kit_src.relative_to(ROOT))}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--project", required=True)
    out = prepare(Path(ap.parse_args().project))
    print(json.dumps(out, ensure_ascii=False))
    return 0 if out["status"] == "pass" else 1


if __name__ == "__main__":
    sys.exit(main())
