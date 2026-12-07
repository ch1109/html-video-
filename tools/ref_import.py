#!/usr/bin/env python3
"""参考片导入（PRD REF-01/02/03，S1 R1）：建立 references/REF-xxx/ 档案并写 source.json。

- 原片**移动**到 <ref>/source/ref.<ext>，仓库内只存一份（*.mp4 不入 git）。
- 目标已存在：sha256 相同视为幂等（只重新核验，保留人工登记的 nonOriginal 等字段）；不同则拒绝。
- 可访问性：完整解码、音轨、恒定帧率；不完整时 accessibility=incomplete，按「资料不足」处理。
- 授权默认 study-only（仅本地学习）；非原作元素（角标/平台 UI/黑边）由人工登记到 nonOriginal[]。
用法：ref_import.py --ref references/REF-001 [--src inbox/x.mp4] [--note 文本] [--usage 文本]
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
from datetime import datetime
from fractions import Fraction
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools._contract import Check, Result  # noqa: E402
from tools._fingerprint import file_sha256  # noqa: E402
from tools._media import audio_stream, decode_errors, fps_of, frame_count, probe, video_stream  # noqa: E402

KEEP_FIELDS = ("nonOriginal", "note", "usage", "origin", "importedAt")


def _spec(path: Path) -> tuple[dict, dict, bool]:
    info = probe(path)
    v, a = video_stream(info) or {}, audio_stream(info)
    avg = v.get("avg_frame_rate", "0/1")
    cfr = avg in ("0/0", v.get("r_frame_rate")) or abs(float(Fraction(avg)) - fps_of(v)) < 0.01
    video = {"width": v.get("width"), "height": v.get("height"), "fps": round(fps_of(v), 3),
             "frames": frame_count(info), "codec": v.get("codec_name"),
             "duration": round(float(info.get("format", {}).get("duration") or 0), 3)}
    audio = ({"present": True, "codec": a.get("codec_name"), "sampleRate": int(a.get("sample_rate") or 0),
              "channels": a.get("channels")} if a else {"present": False})
    return video, audio, cfr


def import_ref(src: str | Path | None, ref: str | Path, note: str | None = None,
               usage: str = "S1 标杆风格研究：拆解、复刻校准、候选风格") -> Result:
    ref = Path(ref)
    res = Result(tool="ref_import")
    existing = sorted((ref / "source").glob("ref.*")) if (ref / "source").is_dir() else []
    dest = existing[0] if existing else None
    if src is not None and Path(src).exists():
        src = Path(src)
        if dest is not None:
            if src.resolve() == dest.resolve():
                pass  # 同一路径原地重导入：跳过删除与移动
            elif file_sha256(src) != file_sha256(dest):
                res.add_issue("ARTIFACT_CONFLICT", f"{dest} 已存在且内容不同，拒绝覆盖", location=str(src))
                return res
            else:
                src.unlink()  # 不同路径的重复副本：档案中只保留一份
        else:
            dest = ref / "source" / f"ref{src.suffix.lower()}"
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(src), dest)
    if dest is None:
        res.add_issue("ARTIFACT_MISSING", "参考片不存在，档案中也没有原片", location=str(src))
        return res

    video, audio, cfr = _spec(dest)
    err = decode_errors(dest)
    res.add_check(Check("decode", "fail" if err else "pass", None, err[-500:] or "完整解码 0 错误"))
    res.add_check(Check("audio-present", "pass" if audio["present"] else "needs-review", audio["present"],
                        None if audio["present"] else "无音轨：声音维度标 unknown"))
    res.add_check(Check("constant-frame-rate", "pass" if cfr else "needs-review", cfr,
                        None if cfr else "可变帧率：时间码按秒记录，帧号仅供参考"))

    old = {}
    if (ref / "source.json").exists():
        old = json.loads((ref / "source.json").read_text(encoding="utf-8"))
    meta = {
        "id": ref.name,
        "path": str(dest.relative_to(ref)),
        "originalName": old.get("originalName") or (Path(src).name if src else dest.name),
        "sha256": file_sha256(dest),
        "video": video,
        "audio": audio,
        "accessibility": "incomplete" if err else "complete",
        "license": "study-only",
        "licenseNote": "仅本地学习：不复用原片画面、真人、物件、角标；含原片画面的对照不对外发布",
        "origin": "unknown",
        "usage": usage,
        "note": note,
        "nonOriginal": [],
        "importedAt": datetime.now().isoformat(timespec="seconds"),
    }
    meta.update({k: old[k] for k in KEEP_FIELDS if k in old and (k != "note" or note is None)})
    (ref / "source.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    res.artifacts += [str(dest), str(ref / "source.json")]
    res.metrics.update(sha256=meta["sha256"], duration=video["duration"], frames=video["frames"])
    res.nextAction = "登记 nonOriginal 后运行 ref_analyze" if not err else "资料不足：只做有依据的局部分析"
    return res


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ref", required=True)
    ap.add_argument("--src")
    ap.add_argument("--note")
    ap.add_argument("--usage", default="S1 标杆风格研究：拆解、复刻校准、候选风格")
    a = ap.parse_args(argv)
    return import_ref(a.src, a.ref, a.note, a.usage).emit()


if __name__ == "__main__":
    sys.exit(main())
