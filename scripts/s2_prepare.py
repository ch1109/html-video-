#!/usr/bin/env python3
"""S2 迁移与演进项目准备：编译共享 tokens，复制 GSAP、风格 kit、口播与 AI 金属素材到 composition/，并登记 assets.json。

用法：.venv/bin/python scripts/s2_prepare.py --project projects/PROJECT-S2-MIG-1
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
    """登记项目资产（含 AI 生成金属隐喻图、程序化 kit、TTS 口播、混音与 SFX 引用）。"""
    tts = (meta.get("audio") or {}).get("tts") or {"voice": "Tingting", "rate": 245}
    assets = [
        {
            "id": "AST-s2-art",
            "type": "code-svg",
            "path": "composition/kit/art.js",
            "sha256": _sha(project / "composition/kit/art.js"),
            "provider": "procedural",
            "source": "self-generated",
            "generator": "STYLE-001 kit/art.js（SVG 程序图形）",
            "license": "commercial-ok",
            "status": "verified",
        },
        {
            "id": "AST-s2-grain",
            "type": "image",
            "path": "composition/kit/grain.png",
            "sha256": _sha(project / "composition/kit/grain.png"),
            "provider": "procedural",
            "source": "self-generated",
            "generator": "ffmpeg geq 随机灰度噪声 540×960",
            "license": "commercial-ok",
            "status": "verified",
        },
    ]

    voice_rel = (meta.get("audio") or {}).get("voice", "inputs/voice-tts.wav")
    if (project / voice_rel).exists():
        assets.append({
            "id": "AST-s2-voice-tts",
            "type": "audio",
            "path": voice_rel,
            "sha256": _sha(project / voice_rel),
            "provider": "local-tts",
            "source": f"macOS say -v {tts['voice']} -r {tts['rate']} → tools/tts_preview.py（48 kHz 立体声，两遍 loudnorm I=-16:TP=-1.5）",
            "license": "restricted",
            "licenseNote": "系统 TTS 占位，仅预览，不作正式配音",
            "status": "verified",
        })

    mix_rel = "composition/assets/mix.wav"
    if (project / mix_rel).exists():
        assets.append({
            "id": "AST-s2-mix",
            "type": "audio",
            "path": mix_rel,
            "sha256": _sha(project / mix_rel),
            "provider": "procedural",
            "source": "tools/audio_mix.py（TTS 口播 + media/sfx 帧级混音，两遍 loudnorm I=-16:TP=-1.5）",
            "license": "restricted",
            "licenseNote": "含 TTS 占位口播",
            "status": "verified",
        })

    props_manifest = project / "assets/props/manifest.json"
    if props_manifest.exists():
        items = json.loads(props_manifest.read_text(encoding="utf-8")).get("props", [])
        for it in items:
            rel = f"assets/props/{it['filename']}"
            fpath = project / rel
            if not fpath.exists():
                raise FileNotFoundError(f"AI 生成素材缺失: {fpath}")
            assets.append({
                "id": it["id"],
                "type": "image",
                "path": rel,
                "sha256": _sha(fpath),
                "provider": it.get("provider", "antigravity-image-generator"),
                "prompt": it.get("prompt", ""),
                "purpose": it.get("purpose", ""),
                "license": it.get("license", "commercial-ok"),
                "status": "verified",
            })

    sb_path = project / "plan/storyboard.json"
    if sb_path.exists():
        sb = json.loads(sb_path.read_text(encoding="utf-8"))
        sounds = sorted({
            c["sound"]
            for sc in sb.get("scenes", [])
            for c in (sc.get("sfxCues", []) + [x for sh in sc.get("shots", []) for x in sh.get("sfxCues", [])])
            if c.get("sound")
        })
        for snd in sounds:
            sfx_meta = ROOT / "media/sfx" / f"{snd}.meta.json"
            sfx_wav = ROOT / "media/sfx" / f"{snd}.wav"
            if sfx_meta.exists() and sfx_wav.exists():
                m = json.loads(sfx_meta.read_text(encoding="utf-8"))
                dst_wav = project / "composition/assets/sfx" / f"{snd}.wav"
                dst_wav.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(sfx_wav, dst_wav)
                assets.append({
                    "id": m["id"],
                    "type": "sfx",
                    "path": f"composition/assets/sfx/{snd}.wav",
                    "sha256": m["sha256"],
                    "provider": "procedural",
                    "source": m["source"],
                    "license": m["license"],
                    "status": "verified",
                })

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

    props_src = project / "assets/props"
    if props_src.is_dir():
        props_dst = comp / "assets/props"
        props_dst.mkdir(parents=True, exist_ok=True)
        for png in sorted(props_src.glob("*.png")):
            shutil.copyfile(png, props_dst / png.name)

    meta = json.loads((project / "project.json").read_text(encoding="utf-8"))
    voice = project / (meta.get("audio") or {}).get("voice", "inputs/voice-tts.wav")
    if voice.exists():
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
