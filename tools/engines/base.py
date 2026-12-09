"""引擎规格：每个渲染引擎声明自己的指纹、门禁、预览、检查、渲染与工作台元数据。"""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

from tools._contract import Result

# make_snapshots(p, snap_dir, res) -> None：本引擎无法自动生成（须预先提供）；False：生成失败（已写 issue）；True：成功
SnapshotFn = Callable[[Path, Path, Result], "bool | None"]
# check(p, proj, root, res) -> 是否可以推进到 checked
CheckFn = Callable[[Path, dict, Path, Result], bool]
# render(p, proj, out_rel, quality, log, res, t0) -> (fingerprint, render_meta, wall_sec) 或 None（已写 issue）
RenderFn = Callable[[Path, dict, str, str, Path, Result, float], "tuple[str, dict[str, Any], float] | None"]


@dataclass(frozen=True)
class EngineSpec:
    id: str
    label: str
    description: str
    fingerprint: Callable[[Path], str]
    gate_implemented: Callable[[Path, dict], list[str]]
    gate_checked: Callable[[Path, dict], list[str]]
    make_snapshots: SnapshotFn
    check: CheckFn
    render: RenderFn
    # recipes：分镜可绑定 scenes/ 配方；assemble：需要 studio.py assemble 装配工程
    supports: dict[str, bool] = field(default_factory=dict)
    studio_label: str | None = None
    # emit_timing 的输出位置（.js → window.TIMING；.ts → export const TIMING）
    timing_file: str = "composition/timing.js"
    # studio.py init 时生成引擎骨架（可选）：scaffold(p, proj, root) -> Result
    scaffold: "Callable[[Path, dict, Path], Result] | None" = None
    # studio.py assemble 的引擎实现（可选；为 None 时走 tools/assemble.py 的配方装配）
    assemble: "Callable[[Path, Path], Result] | None" = None
    # 工作台「打开 Studio」：studio(p, port) -> (argv 子命令, cwd)；None 表示不提供
    studio: "Callable[[Path, int], tuple[list[str], Path]] | None" = None
    # 给 Agent 的引擎说明（可编辑目录、禁止手改的生成物等），按需拼进提示词
    agent_brief: str = ""
    # 克隆项目时随项目带走的作品源文件/目录（相对项目根；作品渲染所依赖的全部源文件）；
    # clone_skip 为其中不带走的构建/缓存目录名（隐藏条目与符号链接一律不带）
    clone_sources: tuple[str, ...] = ()
    clone_skip: frozenset[str] = frozenset({"node_modules", "__pycache__"})
    # 记录的指纹是否与当前工程一致（可选；缺省为与 fingerprint(p) 相等）。引擎升级指纹算法时用它认可旧记录
    fingerprint_matches: "Callable[[Path, str | None], bool] | None" = None

    def matches_fingerprint(self, p: Path, recorded: str | None) -> bool:
        if self.fingerprint_matches is not None:
            return self.fingerprint_matches(p, recorded)
        return bool(recorded) and recorded == self.fingerprint(p)

    def public(self) -> dict[str, Any]:
        return {"id": self.id, "label": self.label, "description": self.description,
                "supports": dict(self.supports), "studioLabel": self.studio_label}
