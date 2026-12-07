"""渲染引擎注册表：CLI、门禁、工作台与 Agent 提示词统一从这里取引擎能力，不再各处写死 if engine == ...。"""
from __future__ import annotations

from typing import Any

from tools.engines import html_director, hyperframes, remotion
from tools.engines.base import EngineSpec

DEFAULT = "hyperframes"
_ENGINES: dict[str, EngineSpec] = {s.id: s for s in (hyperframes.SPEC, html_director.SPEC, remotion.SPEC)}


class UnknownEngine(ValueError):
    code = "UNKNOWN_ENGINE"


def ids() -> list[str]:
    return list(_ENGINES)


def get(engine_id: str | None) -> EngineSpec:
    """None / 空串 → 默认 hyperframes（与 project.json 缺省 engine 的历史行为一致）。"""
    key = engine_id or DEFAULT
    if key not in _ENGINES:
        raise UnknownEngine(f"未知渲染引擎：{key}（可选：{', '.join(_ENGINES)}）")
    return _ENGINES[key]


def for_project(proj: dict[str, Any] | None) -> EngineSpec:
    return get((proj or {}).get("engine"))


def public_list() -> list[dict[str, Any]]:
    return [s.public() for s in _ENGINES.values()]
