"""步骤级输入指纹缓存与 Scene 局部依赖失效传播（S3-T1，R1.3 / AT-08 / AT-21）。

所有缓存记录保存在 `<project>/runs/cache-index.json`（原子写入），
确保局部修改单镜文本或素材时，不失效上游音轨、对齐与未受影响 Scene 缓存。
"""
from __future__ import annotations

import hashlib
import json
import os
import secrets
from datetime import datetime
from pathlib import Path
from typing import Any

from tools._fingerprint import file_sha256

CACHE_REL = Path("runs/cache-index.json")
VALID_CHANGE_KINDS = {"scene_text", "shot_asset", "duration_or_audio", "style_tokens"}


def hash_payload(data: Any) -> str:
    """对任意可 JSON 序列化的数据计算确定性 sha256 摘要。"""
    encoded = json.dumps(data, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return "sha256:" + hashlib.sha256(encoded).hexdigest()


def step_input_hash(
    *,
    files: list[str | Path] | tuple[str | Path, ...] = (),
    params: dict[str, Any] | None = None,
    extras: dict[str, Any] | None = None,
) -> str:
    """结合输入文件哈希（缺失记 MISSING）、参数与额外上下文计算步骤输入指纹。"""
    file_entries = []
    for item in files:
        p = Path(item)
        digest = file_sha256(p) if p.is_file() else "MISSING"
        file_entries.append({"path": p.as_posix(), "sha256": digest})
    return hash_payload({"files": file_entries, "params": params or {}, "extras": extras or {}})


def _atomic_write_json(path: Path, data: dict[str, Any]) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.parent / f".{path.name}.{secrets.token_hex(4)}.tmp"
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)
    return path


def load_cache(project: str | Path) -> dict[str, Any]:
    """读取项目步骤缓存索引；不存在时返回空结构。"""
    p = Path(project) / CACHE_REL
    if not p.exists():
        return {"version": 1, "steps": {}}
    return json.loads(p.read_text(encoding="utf-8"))


def save_cache(project: str | Path, data: dict[str, Any]) -> Path:
    """原子落盘 `<project>/runs/cache-index.json`。"""
    return _atomic_write_json(Path(project) / CACHE_REL, data)


def _norm_output_rel(project: Path, out: str | Path) -> tuple[str, Path]:
    proj_abs = project.resolve()
    p = Path(out)
    cand = p.resolve() if p.is_absolute() else (Path.cwd() / p).resolve()
    try:
        return cand.relative_to(proj_abs).as_posix(), cand
    except ValueError:
        full = (proj_abs / p).resolve()
        return full.relative_to(proj_abs).as_posix(), full


def record_step(
    project: str | Path,
    step_key: str,
    input_hash: str,
    outputs: list[str | Path] | tuple[str | Path, ...],
    *,
    meta: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """记录步骤执行结果与产物文件哈希，并标记为 valid=True。"""
    proj_path = Path(project)
    cache = load_cache(proj_path)
    out_records = []
    for out in outputs:
        rel, full = _norm_output_rel(proj_path, out)
        out_records.append({
            "path": rel,
            "sha256": file_sha256(full) if full.is_file() else "MISSING",
        })
    entry = {
        "inputHash": input_hash,
        "outputs": out_records,
        "valid": True,
        "meta": meta or {},
        "updatedAt": datetime.now().isoformat(timespec="seconds"),
    }
    cache.setdefault("steps", {})[step_key] = entry
    save_cache(proj_path, cache)
    return entry


def is_hit(project: str | Path, step_key: str, input_hash: str) -> tuple[bool, str]:
    """严格判定缓存是否命中：记录存在、valid=True、inputHash 一致且所有产物磁盘哈希未变。"""
    proj_path = Path(project)
    entry = load_cache(proj_path).get("steps", {}).get(step_key)
    if not entry:
        return False, "missing_entry"
    if entry.get("valid") is not True:
        return False, "invalidated"
    if entry.get("inputHash") != input_hash:
        return False, "input_changed"
    for out in entry.get("outputs", []):
        full = proj_path / out["path"]
        if not full.is_file():
            return False, "output_missing"
        if file_sha256(full) != out.get("sha256"):
            return False, "output_modified"
    return True, "hit"


def compute_invalidation(
    change_kind: str,
    *,
    scene_id: str | None = None,
    shot_id: str | None = None,
    asset_id: str | None = None,
    storyboard: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """按变更类型计算最小失效步骤列表与必须保留的上游步骤集合。"""
    if change_kind not in VALID_CHANGE_KINDS:
        raise ValueError(f"未知变更类型: {change_kind!r}")

    downstream = ["assemble", "preview", "check", "render", "output_check"]
    all_scenes = [sc["sceneId"] for sc in (storyboard or {}).get("scenes", []) if "sceneId" in sc]

    if change_kind == "scene_text":
        if not scene_id:
            raise ValueError("scene_text 变更须提供 scene_id")
        affected = [scene_id]
        inv = [f"scene:{scene_id}", *downstream]
        preserved = ["align", "emit_timing", "audio_mix", "assets_acquire"]
        preserved.extend(f"scene:{sid}" for sid in all_scenes if sid != scene_id)
        return {
            "changeKind": change_kind,
            "affectedScenes": affected,
            "invalidatedSteps": inv,
            "preservedSteps": preserved,
        }

    if change_kind == "shot_asset":
        if not scene_id:
            raise ValueError("shot_asset 变更须提供 scene_id")
        affected = [scene_id]
        inv = []
        if asset_id:
            inv.append(f"asset_inspect:{asset_id}")
        if shot_id:
            inv.append(f"shot:{shot_id}")
        inv.extend([f"scene:{scene_id}", *downstream])
        preserved = ["align", "emit_timing", "audio_mix", "unrelated_assets"]
        preserved.extend(f"scene:{sid}" for sid in all_scenes if sid != scene_id)
        return {
            "changeKind": change_kind,
            "affectedScenes": affected,
            "invalidatedSteps": inv,
            "preservedSteps": preserved,
        }

    if change_kind == "duration_or_audio":
        if scene_id and all_scenes and scene_id in all_scenes:
            idx = all_scenes.index(scene_id)
            affected = all_scenes[idx:]
            untouched = all_scenes[:idx]
        else:
            affected = list(all_scenes) if all_scenes else ([scene_id] if scene_id else [])
            untouched = []
        inv = ["align", "emit_timing", "audio_mix", *(f"scene:{sid}" for sid in affected), *downstream]
        preserved = ["media_library", "historical_exports"]
        preserved.extend(f"scene:{sid}" for sid in untouched)
        return {
            "changeKind": change_kind,
            "affectedScenes": affected,
            "invalidatedSteps": inv,
            "preservedSteps": preserved,
        }

    # style_tokens
    affected = list(all_scenes)
    inv = ["compile_tokens", "tokens_lint", *(f"scene:{sid}" for sid in affected), *downstream]
    preserved = ["align", "emit_timing", "audio_mix", "assets_acquire", "historical_exports"]
    return {
        "changeKind": change_kind,
        "affectedScenes": affected,
        "invalidatedSteps": inv,
        "preservedSteps": preserved,
    }


def invalidate_steps(project: str | Path, step_keys: list[str] | tuple[str, ...]) -> list[str]:
    """将指定步骤键在 cache-index.json 中标记为 valid=False，返回实际被失效的键名。"""
    proj_path = Path(project)
    cache = load_cache(proj_path)
    steps = cache.get("steps", {})
    changed: list[str] = []
    for key in step_keys:
        if key in steps and steps[key].get("valid") is not False:
            steps[key]["valid"] = False
            steps[key]["invalidatedAt"] = datetime.now().isoformat(timespec="seconds")
            changed.append(key)
    if changed:
        save_cache(proj_path, cache)
    return changed
