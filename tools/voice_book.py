"""本地配音历史。按内容保存原音，逐句时间只绑定到对应录音。"""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import tempfile
from pathlib import Path

from tools import project_meta, voice_prepare
from tools._fingerprint import file_sha256


def _read(path: Path) -> dict:
    if path.is_symlink():
        return {}
    try:
        obj = json.loads(path.read_text(encoding="utf-8"))
        return obj if isinstance(obj, dict) else {}
    except (ValueError, OSError):
        return {}


def _directory(project: Path) -> Path:
    folder = project / "inputs" / "takes"
    if folder.resolve() != project.resolve() / "inputs" / "takes":
        raise ValueError("录音历史目录不能使用符号链接")
    return folder


def archive(project: Path, src: Path, alignment: dict | None = None) -> Path:
    """原件与逐句时间分开存。归档版本不参与自动选音，重复导入相同文件不重复存。"""
    if not src.resolve().is_relative_to(project.resolve()) or src.suffix.lower() not in voice_prepare.AUDIO_EXTS:
        raise ValueError("只接受项目内的配音")
    folder = _directory(project)
    folder.mkdir(parents=True, exist_ok=True)
    digest = file_sha256(src)
    dst = folder / (digest + src.suffix.lower())
    if dst.is_symlink() or (dst.exists() and file_sha256(dst) != digest):
        raise ValueError("录音历史与原件不符，请检查备份")
    if not dst.exists():
        with tempfile.NamedTemporaryFile(dir=folder, delete=False) as tmp:
            temp = Path(tmp.name)
        try:
            shutil.copyfile(src, temp)
            if file_sha256(temp) != digest:
                raise ValueError("归档时录音已发生变化")
            os.replace(temp, dst)
        finally:
            temp.unlink(missing_ok=True)
    if alignment and alignment.get("audioSha256") == digest:
        meta = {k: alignment.get(k) for k in ("audioSha256", "scriptSha256", "sentences", "audioDurationSec",
                                              "coverage", "diffs", "diffTokenRanges", "contentCheck", "pauseAgreement")}
        meta["name"] = src.name
        with tempfile.NamedTemporaryFile(dir=folder, mode="w", encoding="utf-8", delete=False) as tmp:
            json.dump(meta, tmp, ensure_ascii=False)
        os.replace(tmp.name, dst.with_suffix(".json"))
    return dst


def script_hash(text: str) -> str:
    return hashlib.sha256(text.strip().encode()).hexdigest()


def describe(project: Path, current: Path | None) -> dict:
    folder = _directory(project)
    _, script = project_meta.find_script(project)
    digest = script_hash(script)
    live = _read(project / "plan" / "audio-timestamps.json")
    uploaded, tts = voice_prepare.classify(project)
    history = sorted((p for p in folder.glob("*") if not p.is_symlink() and p.is_file()
                      and p.suffix in voice_prepare.AUDIO_EXTS), key=lambda p: p.stat().st_mtime_ns, reverse=True)
    seen, tracks, warnings = set(), [], []
    for path in [current, *history, *uploaded, *tts]:
        if not path or not path.is_file() or not path.resolve().is_relative_to(project.resolve()):
            continue
        sha = file_sha256(path)
        if path.parent == folder and path.stem != sha:
            warnings.append("一份历史录音校验失败，已跳过。")
            continue
        if sha in seen:
            continue
        seen.add(sha)
        data = live if live.get("audioSha256") == sha else _read(folder / (sha + ".json"))
        if data.get("audioSha256") != sha:
            data = {}
        # 老项目没有内容校验值。只给未覆盖过的占位音提供明确标注的参考时间。
        legacy = (not data and not live.get("audioSha256") and path in tts and
                  Path(str(live.get("audio"))).name == path.name and
                  (project / "plan/audio-timestamps.json").stat().st_mtime_ns >= path.stat().st_mtime_ns)
        if legacy:
            data = live
        sentences = []
        for row in data.get("sentences") or []:
            if not isinstance(row, dict) or not isinstance(row.get("text"), str):
                continue
            try:
                start, end = float(row["start"]), float(row["end"])
            except (KeyError, TypeError, ValueError):
                continue
            if 0 <= start < end < 86400:
                sentences.append({"text": row["text"], "start": start, "end": end,
                                  "tokenRange": row.get("tokenRange"), "differences": []})
        check = data.get("contentCheck") or data
        diffs = check.get("diffs") or []
        spans = check.get("diffTokenRanges") or []
        for i, diff in enumerate(diffs):
            original = diff.get("script")
            if i < len(spans):
                start, end = spans[i]
                for row in sentences:
                    lo, hi = row["tokenRange"] or (0, 0)
                    if lo < end and hi > start:
                        row["differences"].append(diff)
            elif original:
                # 旧版只给出了字面差异，重复字不能据此确定位置。
                hits = [s for s in sentences if original in s["text"]]
                if len(hits) == 1:
                    hits[0]["differences"].append(diff)
        rel = path.relative_to(project).as_posix()
        tracks.append({"sha256": sha, "current": path == current, "path": rel,
                       "name": data.get("name") or ("原始录音" if path.parent == folder else path.name),
                       "url": f"/files/projects/{project.name}/{rel}?v={sha[:12]}",
                       "alignment": "legacy" if legacy else "verified" if sentences else "missing",
                       "scriptMatches": data["scriptSha256"] == digest if data.get("scriptSha256") else None,
                       "durationSec": data.get("audioDurationSec"), "coverage": data.get("coverage"),
                       "diffs": diffs[:50], "diffCount": len(diffs), "sentences": sentences})
    base = next((t for t in tracks if t["current"]), None)
    if base and base["alignment"] == "missing":
        warnings.append("当前配音缺少可核验的逐句时间，请重新对齐口播。")
    if base and base["scriptMatches"] is False:
        warnings.append("脚本已修改，当前录音的逐句时间对应旧稿。")
    if base:
        for track in tracks:
            if track is base or "verified" != track["alignment"] or base["alignment"] != "verified":
                continue
            # 同一句重复出现时仅在整稿相同且顺序一致时配对，避免错位。
            a, b = base["sentences"], track["sentences"]
            same = [s["text"] for s in a] == [s["text"] for s in b]
            for i, prev in enumerate(b):
                matches = [j for j, s in enumerate(a) if s["text"] == prev["text"]]
                if not same and (len(matches) != 1 or sum(s["text"] == prev["text"] for s in b) != 1):
                    continue
                j = i if same else matches[0]
                prev.update(currentIndex=j, startShiftMs=round((a[j]["start"] - prev["start"]) * 1000),
                            endShiftMs=round((a[j]["end"] - prev["end"]) * 1000))
    return {"projectId": project.name, "tracks": tracks, "warnings": warnings}
