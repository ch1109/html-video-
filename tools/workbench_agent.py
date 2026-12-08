#!/usr/bin/env python3
"""工作台 Agent 修订（S6-W1 T2.2）：批注 → 本机 Claude Code 非交互修订 → 新版本 → 修订报告。

确定性的部分都由本模块完成，模型只负责修改和看图：
- 发起前：并发锁、项目状态切到 revising、批注 → in_progress、git 快照；
- 运行中：`claude -p` 在 dontAsk 权限模式下只放行白名单工具；stream-json 翻译成人能读的日志；
- 结束后：对比 git 快照找出改动（项目外的改动标 needs-attention，不回滚）、识别新导出版本、
  读取 Agent 报告、更新批注状态（最多到 fixed）、写修订报告和花费账本。

权限规则写法已在 T1.1 用真实调用实测（见 specs/S6-workbench/design.md §2）。
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

from tools import project_state, workbench_feedback as fb
from tools.engines import registry as engine_registry
from tools.workbench_jobs import JobStore

CLAUDE_BIN_ENV = "WORKBENCH_CLAUDE_BIN"
DEFAULT_BUDGET_USD = 5.0
MAX_BUDGET_USD = 50.0
PY = ".venv/bin/python"
# revise：渲染后需再次修改时回到 revising 并失效相关缓存（只写本项目），否则 Agent 无法二次渲染迭代
STUDIO_SUBCOMMANDS = ("status", "plan", "assemble", "preview", "check", "libs", "render", "revise", "draft-storyboard", "first-cut")
# 项目级 skill（.claude/skills/<name>/SKILL.md）：Agent 只放行这些名字的 Skill 调用（S7-G 实测 --setting-sources project 可加载）
PROJECT_SKILLS = ("remotion-avs", "avs-motion-craft", "avs-style-library", "avs-reanimate", "avs-3d", "avs-talking-head")
# S8 第三方动效 skill 的中文路由（vendor 原文在 third_party/skills/，只经路由用 Read 打开）
# S10-T5：内置 Agent 经同一个 MCP 服务（tools/mcp_server.py）使用工具箱、质检结论、抽帧、SRT；只开本项目的 read/project 级
MCP_SERVER_NAME = "avs"
MCP_LEVELS = ("read", "project")
MCP_HINT = (
    "- 还可以用 MCP 工具 `mcp__avs__*`（只限本项目，参数里 projectId 填本项目）：`toolbox_run`（抠像/超分/Blender/Manim/EffectCraft，"
    "长任务，返回 jobId 后用 `job_get` 轮询）、`project_qc_explain`（质检结论与跳帧时间）、`project_frames`（按秒抽帧看画面）、"
    "`project_export_srt`、`feedback_list`。批注状态、交付、封面仍由工作台管理；批准、确认批注是用户决策，不提供。"
)


# 内置 Agent 的修订/首版流程里，批注状态、交付、封面、项目元数据由工作台自己管理，只放行「补能力」与「看结果」的操作
MCP_AGENT_OPS = ("toolbox.run", "toolbox.list", "job.get", "job.list", "project.qc_explain", "project.frames",
                 "project.export_srt", "project.get", "project.pipeline", "project.status", "feedback.list",
                 "revision.list", "revision.get", "style.list", "recipe.list", "media.search", "reference.list",
                 "promote.compat")


def mcp_tool_names() -> list[str]:
    from tools import ops_registry  # 延迟导入：注册表依赖 workbench_api，而 workbench_api 导入本模块
    visible = {o.id for o in ops_registry.visible_ops(MCP_LEVELS, scoped=True)}
    missing = set(MCP_AGENT_OPS) - visible
    assert not missing, f"MCP_AGENT_OPS 中有注册表里不可见的操作：{missing}"
    return [f"mcp__{MCP_SERVER_NAME}__{op.replace('.', '_')}" for op in MCP_AGENT_OPS]


def mcp_config(project_id: str) -> str:
    return json.dumps({"mcpServers": {MCP_SERVER_NAME: {
        "command": PY,
        "args": ["tools/mcp_server.py", "--scope-project", project_id, "--levels", ",".join(MCP_LEVELS),
                 "--caller", "workbench-agent"],
    }}}, ensure_ascii=False)


CRAFT_SKILLS_HINT = (
    "- 动效与审美参考 skill（用 Skill 工具调用，按需读取，**均须遵守 third_party/skills/RULES.md**）："
    "`avs-motion-craft`（动效节奏、缓动、转场、去 AI 味自检）、`avs-style-library`（风格与片型库）、"
    "`avs-reanimate`（参考动画逐帧复刻）、`avs-3d`（three.js / Blender / Manim）、`avs-talking-head`（口播剪辑）。"
    "其中 vendor 的安装、渲染、联网、云端配音步骤一律不适用。"
)
MODEL_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._\-\[\]]{0,63}$")
REV_RE = re.compile(r"^REV-(\d{3,})$")
FC_RE = re.compile(r"^FC-(\d{3,})$")
OUTCOMES = frozenset({"fixed", "not_fixed"})
WRITE_JOB_ACTIONS = frozenset({
    "plan",
    "assemble",
    "preview",
    "check",
    "render",
    "revise",
    "tts_preview",
    "align_audio",
    "audio_mix",
    "first_cut",
    "agent_revise",
    "agent_first_cut",
})


class AgentError(Exception):
    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


def _read_json(p: Path) -> Any:
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def _write_json(p: Path, data: Any) -> None:
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(p.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, p)


# ---------------------------------------------------------------- 命令构建
def find_claude_bin(env: dict[str, str] | None = None) -> str:
    env = os.environ if env is None else env
    cands = [env.get(CLAUDE_BIN_ENV), str(Path.home() / ".claude" / "local" / "claude"), shutil.which("claude")]
    for c in cands:
        if c and Path(c).is_file() and os.access(c, os.X_OK):
            return c
    raise AgentError("AGENT_UNAVAILABLE", f"找不到 Claude Code 命令行；可用环境变量 {CLAUDE_BIN_ENV} 指定路径", 503)


def _fmt_check_value(name: str, value: Any) -> str:
    if isinstance(value, list) and value and all(isinstance(v, dict) and "startFrame" in v for v in value):
        return "、".join(f"F{v['startFrame']}–{v['endFrame']}（{v.get('sec', 0):.2f}s）" for v in value)
    if value is None:
        return ""
    text = json.dumps(value, ensure_ascii=False) if isinstance(value, (dict, list)) else str(value)
    return text if len(text) <= 80 else text[:77] + "…"


def output_check_summary(proj_dir: Path, version: str | None) -> dict[str, Any] | None:
    """读取渲染后写出的成片终检（checks/output.json），并用 sha256 核对它是否对应新版本。

    没有报告时返回 None（不臆断）；对不上时 matched=False。只摘出 needs-review / fail 项供审片人留意——
    Agent 的「check 通过」常指渲染前的 studio check，成片终检的提醒必须单独呈现。
    """
    if not version:
        return None
    data = _read_json(proj_dir / "checks" / "output.json")
    video = proj_dir / "exports" / f"{version}.mp4"
    if not isinstance(data, dict) or not data.get("checks") or not video.is_file():
        return None
    h = hashlib.sha256()
    with video.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    matched = (data.get("metrics") or {}).get("sha256") == h.hexdigest()
    issues = []
    if matched:
        for c in data["checks"]:
            if isinstance(c, dict) and c.get("state") in ("needs-review", "fail"):
                val = _fmt_check_value(str(c.get("name")), c.get("value"))
                issues.append({"name": c.get("name"), "state": c.get("state"),
                               "text": f"{c.get('name')}{' ' + val if val else ''}"})
    return {"status": data.get("status"), "matched": matched, "issues": issues}


def user_default_model(home: Path | None = None) -> str | None:
    """读取用户级 Claude Code 设置中的 model（只取这一项）。

    Agent 以 `--setting-sources project` 运行（不加载用户 hooks/插件），用户设置里的默认模型
    因此不会生效；这里显式读出来再传 `--model`，保证「跟随你的默认模型」名副其实。
    """
    p = (home or Path.home()) / ".claude" / "settings.json"
    data = _read_json(p)
    model = data.get("model") if isinstance(data, dict) else None
    return model if isinstance(model, str) and MODEL_RE.match(model) else None


def allowed_tools(project_id: str) -> list[str]:
    proj = f"projects/{project_id}"
    tools = ["Read", "Glob", "Grep", f"Edit(./{proj}/**)", f"Write(./{proj}/**)"]
    tools += [f"Bash({PY} tools/studio.py {sub} --project {proj}:*)" for sub in STUDIO_SUBCOMMANDS]
    tools += [f"Bash({PY} tools/workbench_frames.py --project {proj}:*)", "Bash(ffprobe:*)"]
    tools += [f"Skill({name})" for name in PROJECT_SKILLS]
    tools += mcp_tool_names()
    return tools


def engine_section(cfg: dict[str, Any] | None) -> list[str]:
    """按项目引擎追加的提示段（来自引擎注册表的 agent_brief）；没有 brief 的引擎不追加，保持原提示不变。"""
    try:
        brief = engine_registry.for_project(cfg).agent_brief
    except engine_registry.UnknownEngine:
        return []
    return ["", "## 渲染引擎说明", brief] if brief else []


def build_command(
    claude_bin: str,
    prompt: str,
    project_id: str,
    *,
    session_id: str,
    resume: bool = False,
    model: str | None = None,
    budget_usd: float = DEFAULT_BUDGET_USD,
) -> list[str]:
    cmd = [
        claude_bin, "-p", prompt,
        "--output-format", "stream-json", "--verbose",
        "--permission-mode", "dontAsk",
        "--strict-mcp-config",
        "--setting-sources", "project",
        "--max-budget-usd", f"{budget_usd:.2f}",
    ]
    if model:
        cmd += ["--model", model]
    cmd += ["--resume", session_id] if resume else ["--session-id", session_id]
    cmd += ["--mcp-config", mcp_config(project_id)]
    cmd += ["--allowedTools", *allowed_tools(project_id)]
    return cmd


def _describe_item(it: dict[str, Any]) -> list[str]:
    loc = f"@{float(it.get('timeSec') or 0):.2f}s (F{it.get('frame', 0)})"
    scope = "/".join(x for x in (it.get("sceneId"), it.get("shotId")) if x) or "整片"
    sev = "必改" if it.get("severity") == "must" else "建议"
    lines = [f"- [{it.get('id')}][{sev}][{it.get('category', '质感')}] {loc} · {scope}：{it.get('comment')}"]
    notes = [h.get("note") for h in it.get("history") or [] if h.get("to") == "reopened" and h.get("note")]
    if notes:
        lines.append(f"  - 用户退回说明（最新）：{notes[-1]}")
    return lines


def build_prompt(
    project_id: str,
    items: list[dict[str, Any]],
    revision_id: str,
    *,
    from_version: str | None,
    auto_render: bool,
    resume_note: str | None = None,
    cfg: dict[str, Any] | None = None,
) -> str:
    proj = f"projects/{project_id}"
    times = ",".join(f"{float(it.get('timeSec') or 0):.2f}" for it in items)
    head = (
        f"用户对上一轮修订提出了补充意见，请在同一会话中继续修订（本轮编号 {revision_id}）。\n补充说明：{resume_note}\n"
        if resume_note
        else f"你在 AI Video Studio 仓库中，以工作台「Agent 修订」模式工作，修订编号 {revision_id}。\n"
    )
    out = [
        head,
        "## 边界（硬约束）",
        f"- 只修改 `{proj}/` 内的文件；不得改动 styles/、scenes/、golden-examples/、system/ 和其他项目（权限规则也会拦截）。",
        "- 遵守 AGENTS.md 与 system/workflows/revise-video.md：局部修订，不做无关大改；不改动已批准风格与共享配方。",
        "- 不要把项目或批注标为 approved / verified；批注状态由工作台根据你的报告更新，最终由用户确认。",
        "- 工作台已把项目切到 revising 状态并记录原因，你不需要再改项目状态。",
        "",
        "## 工具权限（照此使用，否则会白白被拒）",
        "- 查看文件、列目录、搜索：只用 Read / Glob / Grep，**不要**用 Bash 的 cd、ls、cat、head、find、管道。",
        f"- Bash **只**放行下列命令（必须从仓库根直接以这个开头，不要加 cd 前缀）：`{PY} tools/studio.py "
        f"{{status|plan|assemble|preview|check|libs|render|revise}} --project {proj} …`、`{PY} tools/workbench_frames.py --project {proj} …`、`ffprobe …`。",
        "- 某条命令被拒绝**只说明那条命令不在白名单**，不代表 Bash 不可用；改用上面的写法重试，不要因此放弃修改或渲染。",
        CRAFT_SKILLS_HINT,
        MCP_HINT,
        *engine_section(cfg),
        "",
        f"## 待处理批注（基于成片 {from_version or '（暂无导出）'}）",
    ]
    for it in items:
        out += _describe_item(it)
    out += ["", "## 做法",
            f"1. 读 `{proj}/project.json`、`{proj}/plan/storyboard.json` 和相关工程文件，定位每条批注对应的实现。",
            f"2. 修改后运行 `{PY} tools/studio.py check --project {proj}`，直到通过。"]
    if auto_render:
        out += [
            f"3. 运行 `{PY} tools/studio.py render --project {proj} --changes \"{revision_id}：<一句话摘要>\"` 导出新版本；"
            f"render 会对成片做终检并写入 `{proj}/checks/output.json`，读它，其中 needs-review / fail 项若与批注相关须继续修，"
            "无关的也要在报告 notes 里如实列出（不要只说 check 通过）。",
            f"4. 运行 `{PY} tools/workbench_frames.py --project {proj} --times {times}"
            + (f" --compare {from_version}" if from_version else "")
            + f" --around 6 --tag {revision_id}` 抽取对照帧（上排旧版、下排新版），用 Read 逐张看图，"
            "确认问题确实解决、没有引入新问题。",
            f"5. 没解决或引入了新问题就继续改：render 后项目处于 awaiting_review，**先运行** `{PY} tools/studio.py revise --project {proj} "
            f"--kind scene_text --scene <SCxx> --reason \"{revision_id} 自查迭代：<原因>\"`（不加 --execute）回到修订状态，"
            "再改、check、render、抽帧；直到满意或判断无法在本项目内解决。不要带着自己已发现的缺陷交付。",
        ]
    else:
        out += ["3. 本次**不要**运行 render；只完成修改与 check，报告中 checkedFrames 留空。"]
    out += [
        "",
        "## 收尾（必须）",
        f"写 `{proj}/review/revisions/{revision_id}.agent.json`，格式：",
        '{"results": [{"feedbackId": "FB-001", "outcome": "fixed 或 not_fixed", '
        '"summary": "做了什么 / 为什么没修好", "checkedFrames": [90, 96, 102]}], "notes": "其他需要用户知道的事"}',
        "每条批注都要有一条结果；没修好的必须如实写 not_fixed。最后用一两句话总结本轮修订。",
    ]
    return "\n".join(out)


def _engine_supports(engine: str, key: str) -> bool:
    try:
        return bool(engine_registry.get(engine).supports.get(key))
    except engine_registry.UnknownEngine:
        return False


def build_first_cut_prompt(
    project_id: str,
    cfg: dict[str, Any],
    script_text: str,
    note: str | None = None,
    auto_render: bool = True,
) -> str:
    """构建「Agent 首版导演」非交互指令：严格限定只写本项目并走 studio 生产链路。"""
    proj = f"projects/{project_id}"
    title = str(cfg.get("title") or project_id)
    engine = str(cfg.get("engine") or "hyperframes")
    driver = str(cfg.get("timingDriver") or "speech")
    delivery = cfg.get("delivery") or {}
    width = delivery.get("width", 1080)
    height = delivery.get("height", 1920)
    fps = delivery.get("fps", 30)
    audio_policy = delivery.get("audio", "required" if driver == "speech" else "none")
    style_ref = cfg.get("styleRef") or "（项目本地 style/tokens.json）"

    out = [
        f"你在 AI Video Studio 仓库中，以工作台「Agent 首版导演（agent_first_cut）」模式工作，目标是为项目 `{project_id}` 完成从脚本到首版成片的制作。",
        "",
        "## 边界（硬约束）",
        f"- 遵守 AGENTS.md：只修改 `{proj}/**` 内的文件；严禁改动 `styles/`、`scenes/`、`golden-examples/`、`system/` 和其他项目（权限规则也会拦截）。",
        "- 不要把项目标为 `approved`；首版导出后交由工作台审片签收。",
        "- 工作台已将项目切到 `revising` 状态保护并发，请按标准命令推进 plan / assemble / check / render。",
        "",
        "## 工具权限（照此使用，否则会白白被拒）",
        "- 查看文件、列目录、搜索：只用 Read / Glob / Grep，**不要**用 Bash 的 cd、ls、cat、head、find、管道。",
        f"- Bash **只**放行下列命令（必须从仓库根直接以这个开头，不要加 cd 前缀）：`{PY} tools/studio.py "
        f"{{status|plan|assemble|preview|check|libs|render|revise|draft-storyboard|first-cut}} --project {proj} …`、`{PY} tools/workbench_frames.py --project {proj} …`、`ffprobe …`。",
        "- 某条命令被拒绝**只说明那条命令不在白名单**，不代表 Bash 不可用；改用上面的写法重试。",
        CRAFT_SKILLS_HINT,
        MCP_HINT,
        *engine_section(cfg),
        "",
        "## 项目概况",
        f"- 标题：{title} ｜ 渲染引擎：{engine} ｜ 时序驱动：{driver} ｜ 音频策略：{audio_policy}",
        f"- 画幅：{width}×{height} @{fps}fps ｜ 风格：{style_ref}",
        "",
        "## 脚本文案",
        script_text.strip() if script_text and script_text.strip() else "（暂无脚本文案，请结合项目标题与现有素材规划分镜）",
    ]
    if note and note.strip():
        out += ["", "## 导演附言", note.strip()]
    out += [
        "",
        "## 做法",
        f"1. 读 `{proj}/project.json`、`{proj}/inputs/`、`{proj}/plan/storyboard.json`（若存在）与 `scenes/*/manifest.json`，明确可用配方与风格约束。",
        f"2. 若缺少分镜或需要重拟，按需运行 `{PY} tools/studio.py draft-storyboard --project {proj}` 或写入合规的 `{proj}/plan/storyboard.json`（`recipeRef`/`params` 仅写在 Scene 级）。",
        f"3. 依次运行 `{PY} tools/studio.py plan --project {proj}`"
        + (f" 与 `{PY} tools/studio.py assemble --project {proj}`" if _engine_supports(engine, "assemble") else "")
        + f"，再运行 `{PY} tools/studio.py check --project {proj}`，直到全部门禁通过。",
    ]
    if auto_render:
        out += [
            f"4. 运行 `{PY} tools/studio.py render --project {proj} --changes \"agent_first_cut：首版成片\"` 导出首版；"
            f"随后检查 `{proj}/checks/output.json` 并用 `{PY} tools/workbench_frames.py --project {proj} --times 0.5,2.0 --tag first-cut` 抽帧看图复验；"
            f"若发现问题可先运行 `{PY} tools/studio.py revise --project {proj} --kind scene_text --reason \"首版自查迭代\"` 修复后重导。",
        ]
    else:
        out += ["4. 本次**不要**运行 render；完成分镜、装配与 check 后即可汇报结果。"]
    out += ["", "## 收尾", "最后用一两句话总结首版分镜结构、所选配方、检查结论与导出版本（如有）。"]
    return "\n".join(out)


# ---------------------------------------------------------------- 流式日志翻译
def _short(text: str, n: int = 160) -> str:
    text = " ".join(str(text).split())
    return text if len(text) <= n else text[: n - 1] + "…"


class StreamTranslator:
    """把 stream-json 逐行翻译成人能读的步骤，同时原样保存原始流并收集结果元数据。"""

    def __init__(self, root: Path, raw_path: Path):
        self.root_prefix = str(root.resolve()) + "/"
        self.raw_path = raw_path
        self.session_id: str | None = None
        self.model: str | None = None
        self.cost_usd: float | None = None
        self.duration_ms: int | None = None
        self.num_turns: int | None = None
        self.result_subtype: str | None = None
        self.is_error: bool | None = None
        self.denials = 0
        self.final_text = ""

    def _rel(self, text: str) -> str:
        return str(text).replace(self.root_prefix, "")

    def _tool_line(self, name: str, inp: dict[str, Any]) -> str:
        path = self._rel(inp.get("file_path") or inp.get("path") or "")
        if name == "Read":
            return f"读取 {path}"
        if name in ("Edit", "MultiEdit"):
            return f"编辑 {path}"
        if name == "Write":
            return f"写入 {path}"
        if name == "Bash":
            return f"运行 {_short(self._rel(inp.get('command', '')), 200)}"
        if name in ("Glob", "Grep"):
            return f"搜索 {_short(inp.get('pattern', ''), 80)}"
        return f"调用 {name}"

    def __call__(self, raw: str) -> str | None:
        with self.raw_path.open("a", encoding="utf-8") as fh:
            fh.write(raw if raw.endswith("\n") else raw + "\n")
        try:
            ev = json.loads(raw)
        except json.JSONDecodeError:
            return raw if raw.strip() else None
        if not isinstance(ev, dict):
            return None
        t, sub = ev.get("type"), ev.get("subtype")
        if t == "system" and sub == "init":
            self.session_id = ev.get("session_id") or self.session_id
            self.model = ev.get("model") or self.model
            return f"▶ Agent 已启动（模型 {self.model or '默认'}）\n"
        if t == "system" and sub == "permission_denied":
            self.denials += 1
            return "  ↳ 被权限规则拒绝\n"
        if t == "assistant":
            lines = []
            for c in (ev.get("message") or {}).get("content") or []:
                if c.get("type") == "tool_use":
                    lines.append("· " + self._tool_line(str(c.get("name")), c.get("input") or {}))
                elif c.get("type") == "text" and str(c.get("text") or "").strip():
                    lines.append("说明：" + _short(self._rel(c["text"]), 300))
            return "\n".join(lines) + "\n" if lines else None
        if t == "user":
            lines = []
            for c in (ev.get("message") or {}).get("content") or []:
                if isinstance(c, dict) and c.get("type") == "tool_result" and c.get("is_error"):
                    body = c.get("content")
                    body = body if isinstance(body, str) else json.dumps(body, ensure_ascii=False)
                    if "denied" not in body:
                        lines.append("  ↳ 失败：" + _short(self._rel(body), 200))
            return "\n".join(lines) + "\n" if lines else None
        if t == "result":
            self.session_id = ev.get("session_id") or self.session_id
            self.cost_usd = ev.get("total_cost_usd")
            self.duration_ms = ev.get("duration_ms")
            self.num_turns = ev.get("num_turns")
            self.result_subtype = sub
            self.is_error = bool(ev.get("is_error"))
            self.final_text = str(ev.get("result") or "")
            cost = f"${self.cost_usd:.2f}" if isinstance(self.cost_usd, (int, float)) else "未知"
            secs = f"{self.duration_ms / 1000:.0f}s" if isinstance(self.duration_ms, (int, float)) else "未知"
            verdict = "失败" if self.is_error else "完成"
            return f"■ Agent {verdict}（{sub}）· 花费 {cost} · 用时 {secs} · {self.num_turns or '?'} 轮\n"
        return None


# ---------------------------------------------------------------- git 快照与版本
def git_snapshot(root: Path) -> dict[str, int | None] | None:
    """返回工作区所有改动/未跟踪文件 → mtime_ns；不是 git 仓库时返回 None。"""
    cp = subprocess.run(["git", "-C", str(root), "status", "--porcelain", "-z", "--untracked-files=all"],
                        capture_output=True)
    if cp.returncode != 0:
        return None
    out: dict[str, int | None] = {}
    parts = cp.stdout.decode("utf-8", errors="replace").split("\0")
    i = 0
    while i < len(parts):
        entry = parts[i]
        i += 1
        if len(entry) < 4:
            continue
        code, path = entry[:2], entry[3:]
        if code[0] in "RC":
            i += 1  # 重命名/复制的下一段是原路径
        f = root / path
        out[path] = f.stat().st_mtime_ns if f.exists() else None
    return out


def changed_paths(before: dict[str, int | None], after: dict[str, int | None]) -> list[str]:
    return sorted(p for p, m in after.items() if p not in before or before[p] != m)


def export_versions(proj_dir: Path) -> list[str]:
    cfg = _read_json(proj_dir / "project.json") or {}
    return [str(e.get("version")) for e in cfg.get("exports") or [] if e.get("version")]


def next_revision_id(proj_dir: Path) -> str:
    rev_dir = proj_dir / "review" / "revisions"
    nums = [0]
    if rev_dir.is_dir():
        for p in rev_dir.glob("REV-*.json"):
            m = REV_RE.match(p.name.split(".")[0])
            if m:
                nums.append(int(m.group(1)))
    return f"REV-{max(nums) + 1:03d}"


def next_first_cut_id(proj_dir: Path) -> str:
    ledger = _read_json(proj_dir / "runs" / "effort-ledger.json")
    nums = [0]
    if isinstance(ledger, dict):
        for entry in ledger.get("agentRevisions") or []:
            if isinstance(entry, dict):
                m = FC_RE.match(str(entry.get("revisionId") or ""))
                if m:
                    nums.append(int(m.group(1)))
    return f"FC-{max(nums) + 1:03d}"


def list_revisions(proj_dir: Path) -> list[dict[str, Any]]:
    rev_dir = proj_dir / "review" / "revisions"
    if not rev_dir.is_dir():
        return []
    out = []
    for p in sorted(rev_dir.glob("REV-*.json")):
        if p.name.endswith(".agent.json"):
            continue
        data = _read_json(p)
        if isinstance(data, dict):
            out.append(data)
    return out


def read_revision(proj_dir: Path, revision_id: str) -> dict[str, Any]:
    if not REV_RE.match(revision_id):
        raise AgentError("INVALID_REVISION_ID", f"非法修订编号：{revision_id}")
    data = _read_json(proj_dir / "review" / "revisions" / f"{revision_id}.json")
    if not isinstance(data, dict):
        raise AgentError("REVISION_NOT_FOUND", f"未找到修订：{revision_id}", 404)
    return data


def _load_agent_report(path: Path, ids: list[str]) -> tuple[dict[str, dict[str, Any]], str | None, list[str]]:
    data = _read_json(path)
    if not isinstance(data, dict) or not isinstance(data.get("results"), list):
        return {}, None, ["Agent 没有提交有效的修订报告"]
    results: dict[str, dict[str, Any]] = {}
    warnings = []
    for r in data["results"]:
        if not isinstance(r, dict):
            continue
        fid = r.get("feedbackId")
        if fid not in ids:
            continue
        if r.get("outcome") not in OUTCOMES:
            warnings.append(f"{fid} 的 outcome 不合法：{r.get('outcome')!r}")
            continue
        frames = [int(x) for x in r.get("checkedFrames") or [] if isinstance(x, (int, float))]
        results[fid] = {"feedbackId": fid, "outcome": r["outcome"],
                        "summary": _short(r.get("summary") or "", 600), "checkedFrames": frames}
    missing = [fid for fid in ids if fid not in results]
    if missing:
        warnings.append("报告缺少这些批注的结果：" + "、".join(missing))
    notes = data.get("notes")
    return results, (_short(notes, 1000) if notes else None), warnings


def _append_ledger(proj_dir: Path, entry: dict[str, Any]) -> None:
    p = proj_dir / "runs" / "effort-ledger.json"
    ledger = _read_json(p)
    if not isinstance(ledger, dict):
        ledger = {"version": 1}
    ledger.setdefault("agentRevisions", []).append(entry)
    _write_json(p, ledger)


# ---------------------------------------------------------------- 一次修订
class RevisionRun:
    """一次 Agent 修订的完整生命周期；由 JobStore 子进程线程回调驱动。"""

    def __init__(self, root: Path, store: JobStore, project_id: str, payload: dict[str, Any],
                 *, claude_bin: str | None = None):
        self.root = root
        self.store = store
        self.pid = project_id
        self.proj_dir = root / "projects" / project_id
        self.payload = payload
        self.claude_bin = claude_bin

    # ---- 校验与发起 ----
    def _params(self) -> None:
        p = self.payload
        try:
            budget = float(p.get("budgetUsd") if p.get("budgetUsd") not in (None, "") else DEFAULT_BUDGET_USD)
        except (TypeError, ValueError) as exc:
            raise AgentError("INVALID_BUDGET", "预算必须是数字（美元）") from exc
        if not (0 < budget <= MAX_BUDGET_USD):
            raise AgentError("INVALID_BUDGET", f"预算须在 0–{MAX_BUDGET_USD:.0f} 美元之间")
        model = str(p.get("model") or "").strip() or None
        if model and not MODEL_RE.match(model):
            raise AgentError("INVALID_MODEL", f"非法模型名：{model}")
        model = model or user_default_model()
        self.budget = budget
        self.model = model
        self.auto_render = p.get("autoRender", True) is not False
        self.resume_from = str(p.get("resumeRevisionId") or "").strip() or None
        self.resume_note = str(p.get("note") or "").strip() or None
        self.status_before: str | None = None

    def _select_items(self, items: list[dict[str, Any]]) -> list[dict[str, Any]]:
        ids = self.payload.get("feedbackIds")
        if ids:
            if not isinstance(ids, list) or not all(isinstance(x, str) for x in ids):
                raise AgentError("INVALID_FEEDBACK_IDS", "feedbackIds 必须是字符串数组")
            chosen = []
            for fid in dict.fromkeys(ids):
                try:
                    it = fb.find(items, fid)
                except fb.FeedbackError as exc:
                    raise AgentError(exc.code, str(exc), exc.status) from exc
                if it["status"] not in fb.PENDING:
                    raise AgentError("FEEDBACK_NOT_PENDING", f"{fid} 当前为 {it['status']}，不能交给修订", 409)
                chosen.append(it)
            return chosen
        chosen = [it for it in items if it["status"] in fb.PENDING]
        if not chosen:
            raise AgentError("NO_PENDING_FEEDBACK", "没有待处理的批注")
        return chosen

    def start(self) -> dict[str, Any]:
        with fb.project_lock(self.proj_dir):
            cfg = _read_json(self.proj_dir / "project.json")
            if not isinstance(cfg, dict):
                raise AgentError("UNSUPPORTED_PROJECT", "该项目没有 project.json，不走 studio 生产链路，暂不支持 Agent 修订")
            if cfg.get("status") == "approved":
                raise AgentError("PROJECT_APPROVED", "已批准的项目不能直接修订；请先复制为新项目再改", 409)
            running = self.store.find_running(lambda j: j.get("action") == "agent_revise" and j.get("projectId") == self.pid)
            if running:
                raise AgentError("REVISION_RUNNING", f"该项目已有进行中的修订任务 {running['id']}", 409)
            running_other = self.store.find_running(
                lambda j: j.get("projectId") == self.pid and (j.get("action") in WRITE_JOB_ACTIONS or j.get("write"))
            )
            if running_other:
                raise AgentError(
                    "PROJECT_JOB_RUNNING",
                    f"项目 {self.pid} 已有运行中的 {running_other.get('action')} 任务 ({running_other['id']})",
                    409,
                )
            self._params()
            claude_bin = self.claude_bin or find_claude_bin()

            session_id = str(uuid.uuid4())
            resume = False
            if self.resume_from:
                prev = read_revision(self.proj_dir, self.resume_from)
                if not prev.get("sessionId"):
                    raise AgentError("RESUME_UNAVAILABLE", f"{self.resume_from} 没有可继续的会话")
                session_id, resume = prev["sessionId"], True

            items = fb.load(self.proj_dir)
            chosen = self._select_items(items)
            self.ids = [it["id"] for it in chosen]
            self.rev_id = next_revision_id(self.proj_dir)
            versions = export_versions(self.proj_dir)
            self.versions_before = set(versions)
            self.from_version = versions[-1] if versions else None

            self.status_before = cfg.get("status")
            adv = project_state.advance(self.proj_dir, "revising",
                                        note=f"工作台 Agent 修订 {self.rev_id}：{'、'.join(self.ids)}")
            if adv.issues:
                raise AgentError("STATE_CHANGE_FAILED", adv.issues[0]["message"], 409)
            for it in chosen:
                fb.transition(it, "in_progress", by="agent", revision_id=self.rev_id)
            fb.save(self.proj_dir, items)

            try:
                return self._launch(claude_bin, chosen, session_id, resume)
            except Exception:
                items = fb.load(self.proj_dir)
                for it in items:
                    if it["id"] in self.ids and it["status"] == "in_progress":
                        fb.transition(it, fb.status_before_in_progress(it), by="agent",
                                      revision_id=self.rev_id, note="发起修订失败，已回滚")
                fb.save(self.proj_dir, items)
                if self.status_before in project_state.ORDER:
                    # 尚未启动子进程、工程零改动，直接还原启动前状态并留存审计轨迹
                    cur_cfg = _read_json(self.proj_dir / "project.json")
                    if isinstance(cur_cfg, dict) and cur_cfg.get("status") == "revising":
                        cur_cfg["status"] = self.status_before
                        cur_cfg.setdefault("statusHistory", []).append({
                            "status": self.status_before,
                            "at": _now(),
                            "note": f"修订 {self.rev_id} 启动失败，已回滚状态",
                        })
                        _write_json(self.proj_dir / "project.json", cur_cfg)
                if getattr(self, "report", None):
                    self.report["status"] = "failed"
                    self.report["finishedAt"] = _now()
                    _write_json(self.proj_dir / "review" / "revisions" / f"{self.rev_id}.json", self.report)
                raise

    def _launch(self, claude_bin: str, chosen: list[dict[str, Any]], session_id: str, resume: bool) -> dict[str, Any]:
        self.snapshot_before = git_snapshot(self.root)
        prompt = build_prompt(self.pid, chosen, self.rev_id, from_version=self.from_version,
                              auto_render=self.auto_render, resume_note=self.resume_note if resume else None,
                              cfg=_read_json(self.proj_dir / "project.json"))
        cmd = build_command(claude_bin, prompt, self.pid, session_id=session_id, resume=resume,
                            model=self.model, budget_usd=self.budget)

        self.job_id = f"JOB-{datetime.now().strftime('%H%M%S')}-{uuid.uuid4().hex[:6]}"
        self.started_at = _now()
        self.session_id = session_id
        self.report = {
            "id": self.rev_id, "projectId": self.pid, "jobId": self.job_id, "status": "running",
            "startedAt": self.started_at, "finishedAt": None, "model": self.model, "sessionId": session_id,
            "resumedFrom": self.resume_from, "feedbackIds": self.ids, "autoRender": self.auto_render,
            "budgetUsd": self.budget, "fromVersion": self.from_version, "toVersion": None,
        }
        _write_json(self.proj_dir / "review" / "revisions" / f"{self.rev_id}.json", self.report)

        self.translator = StreamTranslator(self.root, self.store.dir / f"{self.job_id}.stream.jsonl")
        job = {
            "id": self.job_id, "action": "agent_revise", "projectId": self.pid, "status": "running",
            "startedAt": self.started_at, "finishedAt": None, "exitCode": None,
            "revisionId": self.rev_id, "feedbackIds": self.ids, "model": self.model or "默认",
            "budgetUsd": self.budget, "autoRender": self.auto_render, "sessionId": session_id,
            "logs": (f"Agent 修订 {self.rev_id} 已发起：{'、'.join(self.ids)}"
                     f"（{'继续 ' + self.resume_from + ' 的会话' if resume else '新会话'}，预算 ${self.budget:.2f}）\n"),
        }
        job = self.store.add(job)
        self.store.spawn(self.job_id, cmd, cwd=self.root, on_line=self.translator, on_exit=self.finish, timeout_sec=900.0)
        return job

    # ---- 收尾 ----
    def finish(self, rc: int, cancelled: bool) -> dict[str, Any]:
        tr = self.translator
        prefix = f"projects/{self.pid}/"
        after = git_snapshot(self.root)
        warnings: list[str] = []
        if self.snapshot_before is None or after is None:
            changed, outside = [], []
            warnings.append("无法读取 git 状态，未能核对改动范围")
        else:
            changed_all = changed_paths(self.snapshot_before, after)
            changed = [p for p in changed_all if p.startswith(prefix)]
            outside = [p for p in changed_all if not p.startswith(prefix) and not p.startswith(".workbench/")]

        new_versions = [v for v in export_versions(self.proj_dir) if v not in self.versions_before]
        to_version = new_versions[-1] if new_versions else None
        results, notes, rep_warn = _load_agent_report(
            self.proj_dir / "review" / "revisions" / f"{self.rev_id}.agent.json", self.ids)
        warnings += rep_warn
        failed = (rc != 0) or bool(tr.is_error)
        work_changes = [c for c in changed if not c.startswith(prefix + "review/")]
        untouched = not work_changes and not to_version and self.snapshot_before is not None and after is not None
        if untouched and self.status_before in project_state.ORDER:
            # 工程与成片都没变：确认原状态自身门禁仍成立后还原发起前状态，免得停在 revising 误导用户
            cur_cfg = _read_json(self.proj_dir / "project.json")
            if isinstance(cur_cfg, dict) and not project_state._gate(self.proj_dir, self.status_before, cur_cfg):
                cur_cfg["status"] = self.status_before
                cur_cfg.setdefault("statusHistory", []).append({
                    "status": self.status_before,
                    "at": _now(),
                    "note": f"修订 {self.rev_id} 未改动工程，恢复发起前状态",
                })
                _write_json(self.proj_dir / "project.json", cur_cfg)
        if untouched and not cancelled and not failed:
            warnings.append("Agent 没有改动任何工程文件（各条结论见批注说明）")
        elif self.auto_render and not to_version and not cancelled and not failed:
            warnings.append("没有导出新版本")
        if tr.denials:
            warnings.append(f"Agent 有 {tr.denials} 次操作被权限规则拒绝")
        output_check = output_check_summary(self.proj_dir, to_version)
        if output_check and not output_check["matched"]:
            warnings.append(f"成片终检报告不对应 {to_version}（渲染后可能未重新终检）")
        elif output_check and output_check["issues"]:
            fails = [i for i in output_check["issues"] if i["state"] == "fail"]
            label = "未通过" if fails else "需人工复核"
            warnings.append(f"成片终检{label}：" + "；".join(i["text"] for i in output_check["issues"]))

        with fb.project_lock(self.proj_dir):
            items = fb.load(self.proj_dir)
            for fid in self.ids:
                try:
                    it = fb.find(items, fid)
                except fb.FeedbackError:
                    continue
                if it["status"] != "in_progress":
                    continue
                r = results.get(fid)
                ok = (r and r["outcome"] == "fixed" and not cancelled and not failed
                      and (to_version or not self.auto_render))
                if ok:
                    note = r["summary"] or None
                    if not self.auto_render:
                        note = ("（未渲染新版本）" + (note or "")).strip()
                    fb.transition(it, "fixed", by="agent", version=to_version, revision_id=self.rev_id, note=note)
                else:
                    if cancelled:
                        reason = "任务被取消"
                    elif failed:
                        reason = f"任务失败（{tr.result_subtype or f'退出码 {rc}'}）"
                    elif r and r["outcome"] == "not_fixed":
                        reason = "未能修好：" + (r["summary"] or "未说明原因")
                    elif not r:
                        reason = "Agent 没有提交这条批注的结果"
                    else:
                        reason = "没有导出新版本"
                    fb.transition(it, fb.status_before_in_progress(it), by="agent",
                                  revision_id=self.rev_id, note=reason)
            fb.save(self.proj_dir, items)

        if cancelled:
            status = "cancelled"
        elif failed:
            status = "failed"
        elif outside:
            status = "needs-attention"
        elif warnings:
            status = "done-with-warnings"
        else:
            status = "done"

        wall = (datetime.now() - datetime.fromisoformat(self.started_at)).total_seconds()
        self.report.update({
            "status": status, "finishedAt": _now(), "toVersion": to_version,
            "model": tr.model or self.model, "sessionId": tr.session_id or self.session_id,
            "changedFiles": changed, "outsideChanges": outside,
            "results": [results.get(fid) or {"feedbackId": fid, "outcome": "not_fixed",
                                             "summary": "Agent 没有提交这条批注的结果", "checkedFrames": []}
                        for fid in self.ids],
            "agentNotes": notes, "agentSummary": _short(tr.final_text, 1500) if tr.final_text else None,
            "warnings": warnings, "permissionDenials": tr.denials, "outputCheck": output_check,
            "costUsd": tr.cost_usd if isinstance(tr.cost_usd, (int, float)) else "unknown",
            "wallSec": round(wall, 1), "numTurns": tr.num_turns,
            "reportSource": "agent" if results else "workbench-fallback",
            "exitCode": rc,
        })
        _write_json(self.proj_dir / "review" / "revisions" / f"{self.rev_id}.json", self.report)
        _append_ledger(self.proj_dir, {
            "revisionId": self.rev_id, "at": self.report["finishedAt"], "status": status,
            "model": self.report["model"], "costUsd": self.report["costUsd"], "wallSec": self.report["wallSec"],
            "feedbackIds": self.ids, "toVersion": to_version,
        })

        summary = [f"\n修订 {self.rev_id} 结束：{status}"]
        if to_version:
            summary.append(f"新版本 {self.from_version or '—'} → {to_version}")
        for r in self.report["results"]:
            summary.append(f"  {r['feedbackId']}：{'已修复，待你确认' if r['outcome'] == 'fixed' else '未修好'}")
        for w in warnings:
            summary.append(f"  ⚠ {w}")
        if outside:
            summary.append("  ⚠ 项目目录之外出现了改动（可能来自并发会话，已保留未回滚）：" + "、".join(outside[:10]))
        self.store.append_log(self.job_id, "\n".join(summary) + "\n")
        return {"status": status, "revisionId": self.rev_id, "toVersion": to_version,
                "costUsd": self.report["costUsd"], "outsideChanges": outside, "warnings": warnings,
                "sessionId": self.report["sessionId"]}


def _read_script_for_prompt(proj_dir: Path) -> str:
    for cand in (proj_dir / "inputs" / "script.txt", proj_dir / "inputs" / "script.md", proj_dir / "script.txt"):
        if cand.is_file():
            try:
                return cand.read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
    return ""


class FirstCutAgentRun:
    """一次 Agent 首版导演（agent_first_cut）的完整生命周期；由 JobStore 子进程线程回调驱动。"""

    def __init__(self, root: Path, store: JobStore, project_id: str, payload: dict[str, Any],
                 *, claude_bin: str | None = None):
        self.root = root
        self.store = store
        self.pid = project_id
        self.proj_dir = root / "projects" / project_id
        self.payload = payload
        self.claude_bin = claude_bin

    def _params(self) -> None:
        p = self.payload
        try:
            budget = float(p.get("budgetUsd") if p.get("budgetUsd") not in (None, "") else DEFAULT_BUDGET_USD)
        except (TypeError, ValueError) as exc:
            raise AgentError("INVALID_BUDGET", "预算必须是数字（美元）") from exc
        if not (0 < budget <= MAX_BUDGET_USD):
            raise AgentError("INVALID_BUDGET", f"预算须在 0–{MAX_BUDGET_USD:.0f} 美元之间")
        model = str(p.get("model") or "").strip() or None
        if model and not MODEL_RE.match(model):
            raise AgentError("INVALID_MODEL", f"非法模型名：{model}")
        model = model or user_default_model()
        self.budget = budget
        self.model = model
        self.auto_render = p.get("autoRender", True) is not False
        self.note = str(p.get("note") or "").strip() or None
        self.status_before: str | None = None

    def start(self) -> dict[str, Any]:
        with fb.project_lock(self.proj_dir):
            cfg = _read_json(self.proj_dir / "project.json")
            if not isinstance(cfg, dict):
                raise AgentError("UNSUPPORTED_PROJECT", "该项目没有 project.json，暂不支持 Agent 首版导演")
            if cfg.get("status") == "approved":
                raise AgentError("PROJECT_APPROVED", "已批准的项目不能直接重跑首版；请先复制为新项目再改", 409)
            running = self.store.find_running(
                lambda j: j.get("projectId") == self.pid and (j.get("action") in WRITE_JOB_ACTIONS or j.get("write"))
            )
            if running:
                raise AgentError(
                    "PROJECT_JOB_RUNNING",
                    f"项目 {self.pid} 已有运行中的 {running.get('action')} 任务 ({running['id']})",
                    409,
                )
            self._params()
            claude_bin = self.claude_bin or find_claude_bin()

            self.run_id = next_first_cut_id(self.proj_dir)
            versions = export_versions(self.proj_dir)
            self.versions_before = set(versions)
            self.from_version = versions[-1] if versions else None
            self.status_before = cfg.get("status")
            script_text = _read_script_for_prompt(self.proj_dir)

            adv = project_state.advance(
                self.proj_dir,
                "revising",
                note=f"工作台 Agent 首版导演 {self.run_id}",
            )
            if adv.issues:
                raise AgentError("STATE_CHANGE_FAILED", adv.issues[0]["message"], 409)

            try:
                return self._launch(claude_bin, cfg, script_text)
            except Exception:
                if self.status_before in project_state.ORDER:
                    cur_cfg = _read_json(self.proj_dir / "project.json")
                    if isinstance(cur_cfg, dict) and cur_cfg.get("status") == "revising":
                        cur_cfg["status"] = self.status_before
                        cur_cfg.setdefault("statusHistory", []).append({
                            "status": self.status_before,
                            "at": _now(),
                            "note": f"首版导演 {self.run_id} 启动失败，已回滚状态",
                        })
                        _write_json(self.proj_dir / "project.json", cur_cfg)
                raise

    def _launch(self, claude_bin: str, cfg: dict[str, Any], script_text: str) -> dict[str, Any]:
        self.snapshot_before = git_snapshot(self.root)
        prompt = build_first_cut_prompt(
            self.pid,
            cfg,
            script_text,
            note=self.note,
            auto_render=self.auto_render,
        )
        session_id = str(uuid.uuid4())
        cmd = build_command(
            claude_bin,
            prompt,
            self.pid,
            session_id=session_id,
            model=self.model,
            budget_usd=self.budget,
        )

        self.job_id = f"JOB-{datetime.now().strftime('%H%M%S')}-{uuid.uuid4().hex[:6]}"
        self.started_at = _now()
        self.session_id = session_id
        self.translator = StreamTranslator(self.root, self.store.dir / f"{self.job_id}.stream.jsonl")
        job = {
            "id": self.job_id,
            "action": "agent_first_cut",
            "projectId": self.pid,
            "status": "running",
            "startedAt": self.started_at,
            "finishedAt": None,
            "exitCode": None,
            "revisionId": self.run_id,
            "model": self.model or "默认",
            "budgetUsd": self.budget,
            "autoRender": self.auto_render,
            "sessionId": session_id,
            "statusBefore": self.status_before,
            "logs": f"Agent 首版导演 {self.run_id} 已发起（预算 ${self.budget:.2f}）\n",
        }
        job = self.store.add(job)
        self.store.spawn(self.job_id, cmd, cwd=self.root, on_line=self.translator, on_exit=self.finish, timeout_sec=1800.0)
        return job

    def finish(self, rc: int, cancelled: bool) -> dict[str, Any]:
        tr = self.translator
        prefix = f"projects/{self.pid}/"
        after = git_snapshot(self.root)
        warnings: list[str] = []
        if self.snapshot_before is None or after is None:
            changed, outside = [], []
            warnings.append("无法读取 git 状态，未能核对改动范围")
        else:
            changed_all = changed_paths(self.snapshot_before, after)
            changed = [p for p in changed_all if p.startswith(prefix)]
            outside = [p for p in changed_all if not p.startswith(prefix) and not p.startswith(".workbench/")]

        new_versions = [v for v in export_versions(self.proj_dir) if v not in self.versions_before]
        to_version = new_versions[-1] if new_versions else None
        failed = (rc != 0) or bool(tr.is_error)
        work_changes = [c for c in changed if not c.startswith(prefix + "review/") and not c.startswith(prefix + "runs/")]
        untouched = not work_changes and not to_version and self.snapshot_before is not None and after is not None
        if untouched and self.status_before in project_state.ORDER:
            cur_cfg = _read_json(self.proj_dir / "project.json")
            if isinstance(cur_cfg, dict) and cur_cfg.get("status") == "revising" and not project_state._gate(self.proj_dir, self.status_before, cur_cfg):
                cur_cfg["status"] = self.status_before
                cur_cfg.setdefault("statusHistory", []).append({
                    "status": self.status_before,
                    "at": _now(),
                    "note": f"首版导演 {self.run_id} 未改动工程，恢复发起前状态",
                })
                _write_json(self.proj_dir / "project.json", cur_cfg)

        if untouched and not cancelled and not failed:
            warnings.append("Agent 没有改动任何工程文件")
        elif self.auto_render and not to_version and not cancelled and not failed:
            warnings.append("没有导出新版本")
        if tr.denials:
            warnings.append(f"Agent 有 {tr.denials} 次操作被权限规则拒绝")
        output_check = output_check_summary(self.proj_dir, to_version)
        if output_check and not output_check["matched"]:
            warnings.append(f"成片终检报告不对应 {to_version}（渲染后可能未重新终检）")
        elif output_check and output_check["issues"]:
            fails = [i for i in output_check["issues"] if i["state"] == "fail"]
            label = "未通过" if fails else "需人工复核"
            warnings.append(f"成片终检{label}：" + "；".join(i["text"] for i in output_check["issues"]))

        if cancelled:
            status = "cancelled"
        elif failed:
            status = "failed"
        elif outside:
            status = "needs-attention"
        elif warnings:
            status = "done-with-warnings"
        else:
            status = "done"

        finished_at = _now()
        wall = round((datetime.now() - datetime.fromisoformat(self.started_at)).total_seconds(), 1)
        cost_val: float | str = tr.cost_usd if isinstance(tr.cost_usd, (int, float)) else "unknown"
        model_used = tr.model or self.model
        session_used = tr.session_id or self.session_id

        _append_ledger(self.proj_dir, {
            "revisionId": self.run_id,
            "action": "agent_first_cut",
            "jobId": self.job_id,
            "at": finished_at,
            "startedAt": self.started_at,
            "finishedAt": finished_at,
            "status": status,
            "model": model_used,
            "costUsd": cost_val,
            "wallSec": wall,
            "fromVersion": self.from_version,
            "toVersion": to_version,
            "outsideChanges": outside,
            "changedFiles": changed,
            "feedbackIds": [],
        })

        summary = [f"\n首版导演 {self.run_id} 结束：{status}"]
        if to_version:
            summary.append(f"新版本 {self.from_version or '—'} → {to_version}")
        for w in warnings:
            summary.append(f"  ⚠ {w}")
        if outside:
            summary.append("  ⚠ 项目目录之外出现了改动（已保留未回滚）：" + "、".join(outside[:10]))
        self.store.append_log(self.job_id, "\n".join(summary) + "\n")
        return {
            "status": status,
            "revisionId": self.run_id,
            "toVersion": to_version,
            "costUsd": cost_val,
            "wallSec": wall,
            "outsideChanges": outside,
            "changedFiles": changed,
            "warnings": warnings,
            "permissionDenials": tr.denials,
            "outputCheck": output_check,
            "sessionId": session_used,
            "model": model_used,
        }


def _restore_revising_status(proj_dir: Path, note: str, fallback_status: str | None = None) -> None:
    cfg = _read_json(proj_dir / "project.json")
    if not isinstance(cfg, dict) or cfg.get("status") != "revising":
        return
    prev_order = next(
        (h.get("status") for h in reversed(cfg.get("statusHistory") or [])
         if h.get("status") in project_state.ORDER),
        None,
    )
    if not prev_order and fallback_status in project_state.ORDER:
        prev_order = fallback_status
    if prev_order and not project_state._gate(proj_dir, prev_order, cfg):
        cfg["status"] = prev_order
        cfg.setdefault("statusHistory", []).append({
            "status": prev_order,
            "at": _now(),
            "note": note,
        })
        _write_json(proj_dir / "project.json", cfg)


def recover_interrupted(root: Path, store: JobStore) -> int:
    """工作台重启后：把被中断的 Agent 修订/首版任务所锁定的批注与项目状态恢复。"""
    recovered = 0
    for job in store.list(limit=10_000):
        action = job.get("action")
        if action not in ("agent_revise", "agent_first_cut") or job.get("status") != "interrupted" or job.get("recovered"):
            continue
        pid, rev_id = str(job.get("projectId") or ""), str(job.get("revisionId") or "")
        proj_dir = root / "projects" / pid
        if pid and proj_dir.is_dir():
            with fb.project_lock(proj_dir):
                if action == "agent_revise":
                    items = fb.load(proj_dir)
                    changed = False
                    for it in items:
                        if it["status"] == "in_progress" and it.get("revisionId") == rev_id:
                            fb.transition(it, fb.status_before_in_progress(it), by="agent", revision_id=rev_id,
                                          note="工作台重启导致修订中断")
                            changed = True
                    if changed:
                        fb.save(proj_dir, items)
                    rev_path = proj_dir / "review" / "revisions" / f"{rev_id}.json"
                    rep = _read_json(rev_path)
                    if isinstance(rep, dict) and rep.get("status") == "running":
                        rep.update({"status": "interrupted", "finishedAt": job.get("finishedAt") or _now()})
                        _write_json(rev_path, rep)
                    _restore_revising_status(
                        proj_dir,
                        f"工作台重启中断 {rev_id}，恢复中断前状态",
                        fallback_status=job.get("statusBefore"),
                    )
                else:
                    _restore_revising_status(
                        proj_dir,
                        f"工作台重启中断首版导演 {rev_id}，恢复中断前状态",
                        fallback_status=job.get("statusBefore"),
                    )
        store.update(job["id"], recovered=True)
        recovered += 1
    return recovered


def inbox(root: Path) -> list[dict[str, Any]]:
    """跨项目汇总待用户确认（fixed）的批注。"""
    out = []
    pdir = root / "projects"
    if not pdir.is_dir():
        return out
    for proj in sorted(pdir.iterdir()):
        if not proj.is_dir():
            continue
        fixed = [it for it in fb.load(proj) if it["status"] == "fixed"]
        if fixed:
            out.append({"projectId": proj.name, "count": len(fixed),
                        "items": [{"id": it["id"], "timeSec": it.get("timeSec"), "comment": it.get("comment"),
                                   "fixedIn": it.get("fixedIn"), "revisionId": it.get("revisionId")} for it in fixed]})
    return out
