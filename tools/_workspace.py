"""工作区基础校验：业务错误、编号、路径边界、只读判断。不依赖工作台接口层，剪辑核心可单独使用。"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from tools import project_meta

VALID_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$")
FORBIDDEN_TOP_PARTS = frozenset({
    ".git",
    ".venv",
    ".venv-logs",
    ".venv-whisperx",
    "node_modules",
    "__pycache__",
    ".pytest_cache",
})
MAX_UPLOAD_BYTES = 500 * 1024 * 1024  # 500 MB


class WorkbenchError(Exception):
    """工作台可预期业务/校验/权限异常，附带 HTTP 状态码与错误码。"""

    def __init__(self, code: str, message: str, status: int = 400, details: Any = None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
        self.details = details

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {"ok": False, "code": self.code, "error": self.message}
        if self.details is not None:
            out["details"] = self.details
        return out


def validate_ident(value: str, label: str = "ID") -> str:
    if not isinstance(value, str) or not VALID_ID_RE.match(value):
        raise WorkbenchError("INVALID_ID", f"非法 {label}：{value!r}（仅允许字母数字与 . _ -）", 400)
    return value


def safe_resolve(root: Path, rel_path: str) -> Path:
    """将相对路径安全解析到 root 下，阻断目录穿越、符号链接逃逸与敏感内部目录。"""
    if not isinstance(rel_path, str) or not rel_path.strip():
        raise WorkbenchError("PATH_OUT_OF_BOUNDS", "空路径不允许访问", 403)
    raw = rel_path.strip().replace("\\", "/")
    if raw.startswith("/") or raw.startswith("~"):
        raise WorkbenchError("PATH_OUT_OF_BOUNDS", f"禁止绝对路径：{rel_path}", 403)
    rel_obj = Path(raw)
    if ".." in rel_obj.parts:
        raise WorkbenchError("PATH_OUT_OF_BOUNDS", f"禁止路径穿越：{rel_path}", 403)
    if any(
        part in FORBIDDEN_TOP_PARTS or (part.startswith(".") and part not in (".", ""))
        for part in rel_obj.parts
    ):
        raise WorkbenchError("PATH_OUT_OF_BOUNDS", f"禁止访问内部或隐藏路径：{rel_path}", 403)

    root_resolved = root.resolve()
    target = (root_resolved / rel_obj).resolve()
    if target != root_resolved and not target.is_relative_to(root_resolved):
        raise WorkbenchError("PATH_OUT_OF_BOUNDS", f"路径越界：{rel_path}", 403)
    rel_resolved = target.relative_to(root_resolved)
    if any(
        part in FORBIDDEN_TOP_PARTS or (part.startswith(".") and part not in (".", ""))
        for part in rel_resolved.parts
    ):
        raise WorkbenchError("PATH_OUT_OF_BOUNDS", f"符号链接指向禁止路径：{rel_path}", 403)
    if rel_resolved.parts and rel_resolved.parts[0].casefold() == "research":  # 私人研究室只走自己的地址，那里会查归属和授权
        raise WorkbenchError("PATH_OUT_OF_BOUNDS", f"禁止访问：{rel_path}", 403)
    return target


def _read_json_safe(path: Path) -> Any:
    if not path.is_file():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def _ensure_writable(proj_dir: Path) -> None:
    """S14-T1.2：归档项目与无 project.json 的导演手工项目，工作台一律只读。"""
    reason = project_meta.readonly_reason(proj_dir)
    if reason:
        raise WorkbenchError("PROJECT_READONLY", reason, 409)


def export_versions(proj_dir: Path) -> list[str]:
    cfg = _read_json_safe(proj_dir / "project.json")
    return [str(e.get("version")) for e in (cfg or {}).get("exports") or [] if isinstance(e, dict) and e.get("version")]
