"""项目路径约定：project.json 可用 tokensPath（相对仓库根）引用共享的风格 tokens，缺省为项目内 style/tokens.json。

S1 复刻的三个项目共用同一份候选 tokens（R5.4），不复制，避免分叉。
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def tokens_path(project: str | Path, root: str | Path = ROOT) -> Path:
    project, root = Path(project), Path(root).resolve()
    meta = project / "project.json"
    rel = json.loads(meta.read_text(encoding="utf-8")).get("tokensPath") if meta.exists() else None
    if not rel:
        return project / "style" / "tokens.json"
    path = (root / rel).resolve()
    if not path.is_relative_to(root):
        raise ValueError(f"tokensPath 必须位于仓库内: {rel}")
    return path
