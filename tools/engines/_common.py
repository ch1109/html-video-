"""引擎模块共用的小工具（与 project_state 原实现一致，放在这里避免循环 import）。"""
from __future__ import annotations

import json
from pathlib import Path


def read_json(p: Path) -> dict | None:
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def need(p: Path, *rels: str) -> list[str]:
    return [f"ARTIFACT_MISSING:{r}" for r in rels if not (p / r).exists()]
