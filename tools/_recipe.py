"""标准化场景配方与审美范例校验共享纯函数（S3-T1，供 scripts/validate_recipes.py 与 tools/assemble.py 复用）。"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent

ALLOWED_RECIPE_STATUS = {"draft", "validated", "approved"}
ALLOWED_EXAMPLE_STATUS = {"draft", "validated", "approved"}
ALLOWED_MODES = {
    "reference-only",
    "study",
    "migration-faithful",
    "migration-evolve",
    "original",
}
REQUIRED_MANIFEST_KEYS = {
    "id",
    "version",
    "status",
    "motionLevel",
    "capabilityKind",
    "semanticTags",
    "compatibleStyles",
    "aspectRatios",
    "durationFrames",
    "entry",
    "paramsSchema",
    "output",
    "previewRef",
}
REQUIRED_GEX_KEYS = {
    "id",
    "status",
    "styleRef",
    "semanticTags",
    "displayMode",
    "referenceRef",
    "timeRange",
    "previewRef",
    "processFrames",
    "visualReason",
    "recipeRefs",
    "params",
    "applicability",
    "counterexample",
    "approval",
}


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def load_manifest(recipe_dir: Path) -> dict[str, Any]:
    """读取单个配方目录下的 manifest.json。"""
    return read_json(recipe_dir / "manifest.json")


ARCHIVE_MANIFEST = ".archive.json"


def is_candidate_dir(recipe_dir: Path) -> bool:
    """候选版本目录形如 scenes/<SCN-id>/candidates/<版本>/（S11-T2.3）。"""
    return recipe_dir.parent.name == "candidates"


def is_archive_dir(recipe_dir: Path) -> bool:
    """已晋升前的旧批准版本归档在 scenes/<SCN-id>/versions/<版本>/，只读（S11-T2.4）。"""
    return recipe_dir.parent.name == "versions"


def recipe_id_of_dir(recipe_dir: Path) -> str:
    return recipe_dir.parent.parent.name if (is_candidate_dir(recipe_dir) or is_archive_dir(recipe_dir)) else recipe_dir.name


def file_digests(recipe_dir: Path) -> dict[str, str]:
    """配方包内文件的 sha256（不含归档清单自身与子版本目录）。"""
    out: dict[str, str] = {}
    for f in sorted(recipe_dir.rglob("*")):
        rel = f.relative_to(recipe_dir).as_posix()
        if not f.is_file() or rel == ARCHIVE_MANIFEST or rel.split("/")[0] in ("candidates", "versions") \
                or f.name == ".DS_Store":
            continue
        out[rel] = hashlib.sha256(f.read_bytes()).hexdigest()
    return out


def resolve_recipe_dir(root: Path, recipe_ref: str) -> Path | None:
    """把 `SCN-x` 或 `SCN-x@版本` 解析到配方目录。

    不写版本或版本与主目录一致 → 主目录（当前批准版本）；
    否则依次找归档 `scenes/<id>/versions/<版本>/`（晋升前的旧批准版本）与候选 `scenes/<id>/candidates/<版本>/`。
    都没有返回 None，不再静默退回主目录。
    """
    rid, _, ver = str(recipe_ref).partition("@")
    main = Path(root) / "scenes" / rid
    if not (main / "manifest.json").is_file():
        return None
    if not ver or str(read_json(main / "manifest.json").get("version")) == ver:
        return main
    for sub in ("versions", "candidates"):
        d = main / sub / ver
        if (d / "manifest.json").is_file():
            return d
    return None


def validate_params(params: Any, schema: dict[str, Any], prefix: str = "params") -> list[str]:
    """按 JSON Schema 子集校验配方参数（类型、枚举、长度、数值范围、附加字段、嵌套数组）。"""
    errors: list[str] = []
    expected_type = schema.get("type")

    if expected_type == "object":
        if not isinstance(params, dict):
            return [f"{prefix}: 应为 object"]
        for req in schema.get("required", []):
            if req not in params:
                errors.append(f"{prefix}.{req}: 缺少必填字段")
        props = schema.get("properties", {})
        if schema.get("additionalProperties") is False:
            for key in params:
                if key not in props:
                    errors.append(f"{prefix}.{key}: 不允许的未定义字段")
        for key, val in params.items():
            if key in props:
                errors.extend(validate_params(val, props[key], f"{prefix}.{key}"))
        return errors

    if expected_type == "array":
        if not isinstance(params, list):
            return [f"{prefix}: 应为 array"]
        if "minItems" in schema and len(params) < schema["minItems"]:
            errors.append(f"{prefix}: 长度 {len(params)} < minItems({schema['minItems']})")
        if "maxItems" in schema and len(params) > schema["maxItems"]:
            errors.append(f"{prefix}: 长度 {len(params)} > maxItems({schema['maxItems']})")
        item_schema = schema.get("items")
        if isinstance(item_schema, dict):
            for idx, item in enumerate(params):
                errors.extend(validate_params(item, item_schema, f"{prefix}[{idx}]"))
        return errors

    if expected_type == "string":
        if not isinstance(params, str):
            return [f"{prefix}: 应为 string"]
        if "minLength" in schema and len(params) < schema["minLength"]:
            errors.append(f"{prefix}: 长度 {len(params)} < minLength({schema['minLength']})")
        if "maxLength" in schema and len(params) > schema["maxLength"]:
            errors.append(f"{prefix}: 长度 {len(params)} > maxLength({schema['maxLength']})")
    elif expected_type == "integer":
        if isinstance(params, bool) or not isinstance(params, int):
            return [f"{prefix}: 应为 integer"]
        if "minimum" in schema and params < schema["minimum"]:
            errors.append(f"{prefix}: {params} < minimum({schema['minimum']})")
        if "maximum" in schema and params > schema["maximum"]:
            errors.append(f"{prefix}: {params} > maximum({schema['maximum']})")
    elif expected_type == "number":
        if isinstance(params, bool) or not isinstance(params, (int, float)):
            return [f"{prefix}: 应为 number"]
        if "minimum" in schema and params < schema["minimum"]:
            errors.append(f"{prefix}: {params} < minimum({schema['minimum']})")
        if "maximum" in schema and params > schema["maximum"]:
            errors.append(f"{prefix}: {params} > maximum({schema['maximum']})")
    elif expected_type == "boolean":
        if not isinstance(params, bool):
            return [f"{prefix}: 应为 boolean"]

    if "enum" in schema and params not in schema["enum"]:
        errors.append(f"{prefix}: 值 {params!r} 不在枚举 {schema['enum']} 内")
    return errors


def validate_manifest(recipe_dir: Path, root: Path = ROOT) -> list[str]:
    """校验单个 scenes/<SCN-id>/ 配方包的清单契约、入口、文档及边界样例。"""
    errors: list[str] = []
    manifest_path = recipe_dir / "manifest.json"
    if not manifest_path.exists():
        return [f"{recipe_dir.name}: 缺少 manifest.json"]
    try:
        manifest = read_json(manifest_path)
    except (OSError, json.JSONDecodeError) as exc:
        return [f"{recipe_dir.name}: manifest.json 解析失败 ({exc})"]

    missing = sorted(REQUIRED_MANIFEST_KEYS - set(manifest.keys()))
    if missing:
        errors.append(f"{recipe_dir.name}: 缺少必填键 {missing}")
    if manifest.get("id") != recipe_id_of_dir(recipe_dir):
        errors.append(f"{recipe_dir.name}: id ({manifest.get('id')}) 应与目录名一致")
    if is_candidate_dir(recipe_dir):
        if str(manifest.get("version")) != recipe_dir.name:
            errors.append(f"{recipe_id_of_dir(recipe_dir)}@{recipe_dir.name}: 候选目录名须等于 version（{manifest.get('version')}）")
        if manifest.get("status") == "approved":
            errors.append(f"{recipe_id_of_dir(recipe_dir)}@{recipe_dir.name}: 候选版本不能自标 approved，晋升须用户批准")
    if is_archive_dir(recipe_dir):
        tag = f"{recipe_id_of_dir(recipe_dir)}@{recipe_dir.name}"
        if str(manifest.get("version")) != recipe_dir.name:
            errors.append(f"{tag}: 归档目录名须等于 version（{manifest.get('version')}）")
        sealed = (read_json(recipe_dir / ARCHIVE_MANIFEST) if (recipe_dir / ARCHIVE_MANIFEST).is_file() else {}) or {}
        if not sealed.get("files"):
            errors.append(f"{tag}: 归档缺少 {ARCHIVE_MANIFEST} 校验清单")
        elif sealed["files"] != file_digests(recipe_dir):
            errors.append(f"{tag}: 归档文件与 {ARCHIVE_MANIFEST} 的 sha256 不一致（归档只读，不得修改）")
    if manifest.get("status") not in ALLOWED_RECIPE_STATUS:
        errors.append(f"{recipe_dir.name}: 非法 status {manifest.get('status')}")

    entry = recipe_dir / str(manifest.get("entry", ""))
    if not entry.exists():
        errors.append(f"{recipe_dir.name}: 入口文件不存在 {entry.name}")
    if not (recipe_dir / "README.md").exists():
        errors.append(f"{recipe_dir.name}: 缺少 README.md")

    prev = manifest.get("previewRef")
    if not prev or not (root / str(prev)).exists():
        errors.append(f"{recipe_dir.name}: previewRef 路径不存在 ({prev})")

    schema = manifest.get("paramsSchema") or {}
    for ex_name in ("short.json", "long.json"):
        ex_path = recipe_dir / "examples" / ex_name
        if not ex_path.exists():
            errors.append(f"{recipe_dir.name}: 缺少边界样例 examples/{ex_name}")
            continue
        try:
            ex_data = read_json(ex_path)
            errors.extend(validate_params(ex_data, schema, prefix=f"{recipe_dir.name}/{ex_name}"))
        except (OSError, json.JSONDecodeError) as exc:
            errors.append(f"{recipe_dir.name}/examples/{ex_name}: JSON 无效 ({exc})")
    return errors


def validate_golden_examples(index_path: Path, root: Path = ROOT) -> list[str]:
    """校验 golden-examples/index.json 字段规范、真实路径引用与防伪造审批守卫。"""
    errors: list[str] = []
    if not index_path.exists():
        return [f"缺少 {index_path}"]
    try:
        data = read_json(index_path)
    except (OSError, json.JSONDecodeError) as exc:
        return [f"golden-examples/index.json 解析失败 ({exc})"]

    examples = data.get("examples")
    if not isinstance(examples, list) or not examples:
        return ["golden-examples/index.json: examples[] 不能为空"]

    seen_ids: set[str] = set()
    for ex in examples:
        ex_id = str(ex.get("id", "<unknown>"))
        if ex_id in seen_ids:
            errors.append(f"{ex_id}: 范例 ID 重复")
        seen_ids.add(ex_id)
        missing = sorted(REQUIRED_GEX_KEYS - set(ex.keys()))
        if missing:
            errors.append(f"{ex_id}: 缺少字段 {missing}")
        if ex.get("status") not in ALLOWED_EXAMPLE_STATUS:
            errors.append(f"{ex_id}: 非法 status {ex.get('status')}")
        if ex.get("status") == "approved" and not ex.get("approval"):
            errors.append(f"{ex_id}: 无真实 approval 时禁止标记为 approved")
        if ex.get("category") and ex.get("category") not in ALLOWED_MODES:
            errors.append(f"{ex_id}: 非法 category {ex.get('category')}")

        for path_key in ("referenceRef", "previewRef", "processFrames"):
            val = ex.get(path_key)
            if val and not (root / str(val)).exists():
                errors.append(f"{ex_id}: {path_key} 路径不存在 ({val})")

        for rref in ex.get("recipeRefs") or []:
            rid = str(rref).split("@")[0]
            if not (root / "scenes" / rid / "manifest.json").exists():
                errors.append(f"{ex_id}: recipeRef {rref} 在 scenes/ 中不存在")
    return errors
