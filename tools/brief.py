#!/usr/bin/env python3
"""开工上下文包（S11-T1）：一次调用拿到做视频任务需要的上下文摘要。

全部从仓库现有文件即时生成，不维护手写副本；每节附原文路径，需要细节时再展开读。
用法：
    .venv/bin/python tools/brief.py [--query "任务描述"] [--project PROJECT-ID] [--max-chars 8000]
    .venv/bin/python tools/ops.py call studio.brief --json '{"query": "…"}'
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any, Callable

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from tools import look_library, look_taste, media_ingest, taste, workbench_feedback as fb  # noqa: E402
from tools import style_plates  # noqa: E402

DEFAULT_MAX_CHARS = 8000
_SPLIT = re.compile(r"[\s,，。；;、:：!！?？/|()（）「」“”\"'《》]+")


# 导演指引的阅读提示：放在开头，任何 focus 都带，不参与截断（S33）
DIRECTOR_DOC = "system/standards/master-director.md"
DIRECTOR_HINTS = {
    "full": "正式新片开工通读一次，先定导演意图再选技术；出片后按第十三至十五章自查。",
    "sketch": "小样先读开头说明和二、三、五、七章；正式新片通读，出片后按第十三至十五章自查。",
    "revise": "返修先读开头说明和第十三章，再读与意见相关的一章（文字六、运动七、镜头九、声音十）；只改用户圈定的范围。",
}


# 先用现成的，再决定原创什么。细则和授权规则在这份标准里
SOURCING = ("先找现成的（`system/standards/resource-sourcing.md`）：①用户自己的资产和旧作品 ②已入库的开源资源 `resource.search`，4 级以上能直接用 "
            "③库外有没有更好的 ④改文案、画幅、配色能不能满足 ⑤哪些必须原创 ⑥比质量、成本、稳定性和授权，用 `task.note` 记一句选择理由。")


def _read_json(p: Path) -> Any:
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def _clip(text: str, n: int) -> str:
    text = re.sub(r"\s+", " ", str(text or "")).strip()
    return text if len(text) <= n else text[: n - 1] + "…"


def query_terms(query: str | None) -> list[str]:
    """任务描述 → 关键词（含离线同义词扩展，与素材检索共用一套词典）。"""
    if not query:
        return []
    words = [w.lower() for w in _SPLIT.split(query) if len(w) >= 2]
    return list(dict.fromkeys(words + media_ingest._expand_semantic_terms(words)))


def _hits(terms: list[str], *texts: Any) -> int:
    hay = " ".join(str(t).lower() for t in texts if t)
    return sum(1 for t in terms if t in hay)


# ---------------------------------------------------------------- 各节

def sec_taste(root: Path, terms: list[str], project_id: str | None = None) -> list[str]:
    """汇总授权范围内的用户偏好与已确认案例。待处理意见仅进入项目返修流程。"""
    out = ["## 用户审美红线与偏好", "来源：`quality/LESSONS.md`、各项目 `projects/<ID>/review/feedback.json`（仅取本项目或同风格已确认案例）"]
    text = (root / "quality" / "LESSONS.md").read_text(encoding="utf-8") if (root / "quality" / "LESSONS.md").is_file() else ""
    for m in re.finditer(r"^\| (AP-\d+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$", text, re.M):
        out.append(f"- {m.group(1)} {m.group(2).strip()}：{_clip(m.group(4), 44)}")
    for m in re.finditer(r"^- \*\*用户反馈\*\*：(.+)$", text, re.M):
        out.append(f"- 用户原话：{_clip(m.group(1), 80)}")
    try:
        prefs, examples = taste.lessons(root, project_id, terms)
    except (ValueError, OSError):
        prefs, examples = [], []
        out.append("- 用户保存的偏好暂时无法读取，请检查本地偏好文件。")
    if prefs:
        out.append("### 用户主动记下的偏好（仅作审美参考，本次需求优先）")
        prefs.sort(key=lambda p: (p["scope"] == "project", _hits(terms, p["category"], p["note"])), reverse=True)
        for p in prefs[:12]:
            direction = "保留" if p["direction"] == "keep" else "避免"
            out.append(f'- {p["category"]} · {direction} · {p["note"]}（{p["projectId"]} {p["version"]} {p["timeSec"]} 秒）')
        if len(prefs) > 12:
            out.append("- 其他偏好见 studio.preferences。")
    try:
        likes = look_taste.active(root, project_id or "")
    except (look_library.LookError, ValueError, OSError):
        likes = {"on": False}
    if likes["on"] and likes["items"]:
        out.append("### 用户在灵感库里记下的喜好（没有明确要求时才参考，本次需求和作品里的硬要求优先）")
        out += [f"- {look_taste.say(r)}（{look_taste.SCOPES[r['scope']]}）" for r in likes["items"][:12]]
    if examples:
        out.append('### 已由用户确认的修改案例（可参考，不能据此推定长期偏好）')
        for row in examples:
            out.append(f"- {row['projectId']} {row['before']} → {row['after']} · {row['timeSec']} 秒：{_clip(row['note'],80)} / {_clip(row['change'],80)}")
    return out


def sec_styles(root: Path, terms: list[str]) -> list[str]:
    idx = _read_json(root / "system" / "registry" / "index.json") or {}
    out = ["## 风格", "来源：`system/registry/index.json` 与各版本 `design.md`。approved = L5 可直接用；candidate 须标注为候选，不得当作已批准风格交付"]
    styles = idx.get("styles") or []
    styles = sorted(styles, key=lambda s: (s.get("status") != "approved", s.get("ref", "")))
    plates = []
    for s in styles:
        design = root / str(s.get("path")) / "design.md"
        if plate := style_plates.metadata(design.parent):
            label = f'{plate["index"]:02} {plate["name"]}'
            plates.append(label)
            if not any(plate["name"] in term or s["ref"].lower().split("@")[0] in term
                       or re.search(rf'(?<!\d)0?{plate["index"]}号', term) for term in terms):
                continue
        title, ident = s.get("ref"), ""
        if design.is_file():
            lines = design.read_text(encoding="utf-8").splitlines()
            title = next((ln.lstrip("# ").strip() for ln in lines if ln.startswith("# ")), title)
            if s.get("status") == "approved":  # 候选只列一行，避免与正式版重复占篇幅
                bullets = [ln for ln in lines if ln.startswith("- **")][:3]
                ident = "；".join(_clip(re.sub(r"\*\*", "", b[2:]), 56) for b in bullets)
        out.append(f"- `{s.get('path')}` {s.get('ref')}［{s.get('status')}］{_clip(title, 40)}" + (f"：{ident}" if ident else ""))
    if plates:
        out.append("- 集锦试用风格供用户点选。task.create / project.create 的 styleRef 可填集锦编号或名称。"
                   "30 号为暗房审片台票据变体。用对应 design.md 和项目 style/plate.js 迁移到新稿。")
        out.append("、".join(sorted(plates)))
    return out


def _param_summary(schema: dict[str, Any]) -> str:
    props, req = schema.get("properties") or {}, set(schema.get("required") or [])
    parts = []
    for k, v in props.items():
        t = v.get("type", "?")
        if "enum" in v:
            t = "|".join(map(str, v["enum"]))[:30]
        elif t == "string" and v.get("maxLength"):
            t = f"str≤{v['maxLength']}"
        elif t == "number" and "minimum" in v:
            t = f"{v['minimum']}~{v.get('maximum')}"
        parts.append(f"{k}{'' if k in req else '?'}:{t}")
    return ", ".join(parts)


def sec_recipes(root: Path, terms: list[str]) -> list[str]:
    idx = _read_json(root / "system" / "registry" / "index.json") or {}
    out = ["## 场景配方（scenes/）", "来源：各 `scenes/<ID>/manifest.json`；参数后缀 ? 表示可选。契约见 `system/standards/recipe-contract.md`"]
    rows = []
    for r in idx.get("recipes") or []:
        mf = _read_json(root / str(r.get("path")) / "manifest.json") or {}
        score = _hits(terms, r.get("ref"), " ".join(r.get("semanticTags") or []))
        rows.append((-score, r.get("ref", ""), r, mf))
    for _, _, r, mf in sorted(rows):
        dur = mf.get("durationFrames") or {}
        out.append(
            f"- `{r.get('path')}`［{r.get('status')}·{r.get('motionLevel')}］"
            f"{','.join((r.get('semanticTags') or [])[:4])}｜{','.join(s.split('@')[0] + '@' + s.split('@')[1] for s in mf.get('compatibleStyles') or [] if '@' in s)}"
            f"｜{','.join(mf.get('aspectRatios') or [])}｜{dur.get('min')}–{dur.get('max')}帧"
            f"｜{_param_summary(mf.get('paramsSchema') or {})}"
        )
        for cmf_path in sorted((root / str(r.get("path")) / "candidates").glob("*/manifest.json")):
            cmf = _read_json(cmf_path) or {}
            out.append(
                f"  - 候选 `{r.get('ref', '').split('@')[0]}@{cmf.get('version')}`［{cmf.get('status')}，未经用户批准，交付须注明］"
                f"{_clip(cmf.get('changeNote'), 60)}；分镜 recipeRef 写这个版本号即用候选"
            )
    return out


def sec_examples(root: Path, terms: list[str]) -> list[str]:
    data = _read_json(root / "golden-examples" / "index.json") or {}
    out = ["## 优秀范例", "来源：`golden-examples/index.json`。approved 为用户批准的标杆；validated 只作历史参考"]
    rows = sorted(data.get("examples") or [], key=lambda e: (-_hits(terms, e.get("semanticTags"), e.get("displayMode")), e.get("id", "")))
    for e in [e for e in rows if e.get("status") == "approved"]:
        prev = e.get("previewRef")
        prev_s = f" 预览 `{prev}`" if prev and (root / prev).exists() else ""
        out.append(f"- {e.get('id')} {e.get('styleRef')} · {e.get('displayMode')}：{_clip(e.get('visualReason'), 70)}{prev_s}")
    rest = [f"{e.get('id')}（{e.get('displayMode')}）" for e in rows if e.get("status") != "approved"]
    if rest:
        out.append(f"- 历史参考（validated，未经用户批准）：{'、'.join(rest)}")
    return out


def sec_media(root: Path, terms: list[str]) -> list[str]:
    cat = root / "media" / "catalog.json"
    assets = (_read_json(cat) or {}).get("assets") or []
    out = ["## 素材库", f"来源：`media/catalog.json`（共 {len(assets)} 条）。检索用操作 media.search；新素材先放 `inbox/` 再导入"]
    if terms:
        hits = media_ingest.search_local_catalog(cat, keywords=terms, commercial_only=False)
        out.append(f"- 与任务相关：{len(hits)} 条" + ("" if hits else "（素材库没有匹配项，需要用户补充或另行获取）"))
        shown = hits
    else:
        shown = assets
    for a in shown[:15]:
        out.append(f"- {a.get('id')}［{a.get('type')}·{a.get('license')}］`{a.get('path')}` 标签 {','.join(a.get('tags') or [])}")
    return out


def sec_engines(root: Path, terms: list[str]) -> list[str]:
    from tools import workbench_api as api  # 延迟导入：只在生成本节时加载重依赖

    eng = api.list_engines()
    out = ["## 引擎与本机工具", "来源：`tools/engines/`、`system/toolbox/`；工具经操作 toolbox.run 在断网沙箱运行"]
    for e in eng.get("engines") or []:
        default = "（默认）" if e.get("id") == eng.get("default") else ""
        out.append(f"- 引擎 {e.get('id')}{default}：{e.get('description')}")
    out += [  # S11-T3 卡点 T3-K1~K3：导演直写要点，免得翻 tools/ 源码
        "- 导演直写（html-director）要点：切引擎用 `project.update_meta` 的 engine 字段（勿手改 project.json）；未设 audio.mix 时渲染自动找 assets/audio/ 或 composition/assets/ 下的 mix.wav；页面写在 projects/<id>/output_video.html，"
        "须暴露 `window.seekTo(t)` 与 `window.__ready`，画面只由 seekTo 决定；`project.preview` 会按分镜每幕中点自动截图（契约见 `tools/engines/html_director.py` 开头）；"
        "导出器以项目目录为站点根，只能引用项目内文件",
        "- 字体与 GSAP：跑一次 `project.assemble` 会把风格 tokens、字体、gsap 编进项目的 composition 目录，导演页面按"
        " composition/assets/fonts/… 与 composition/assets/vendor/gsap-*.min.js 引用；动效库另见 `tools/vendor_libs.py`",
        "- 句级时间：对齐后 plan/audio-timestamps.json 的 `sentences[]`（startFrame / endFrameExclusive）；配音、对齐、音效混音"
        "都用现成操作 project.tts_local（本机 AI 配音，未安装时退回 project.tts_preview 占位）/ align_audio / audio_mix"
        "（音效写分镜 sfxCues），无需自写脚本；用户上传配音先 project.voice_prepare（派生响度归一版、核对脚本，原件不改）；"
        "多音字、英文缩写的读法写 inputs/pronounce.json",
        "- STYLE-002 导演直写标杆：`projects/PROJECT-M3-DIRECTOR/output_video.html`",
        "- 输出格式（S12）：要叠在剪辑软件里的花字、标题条、人名条、角标，建项目时设 alpha（或 `project.update_meta` 的 alpha），"
        "render 会产出 ProRes 4444 透明母版 exports/vNNN.mov + 预览底色上的审片 MP4；网页作品可用 `project.export_html_package` 导出双击即播的单文件 HTML",
    ]
    tb = api.get_toolbox(root)
    ready = [f"{r.get('id')}（{r.get('label')}）" for r in tb.get("runners") or [] if r.get("installed")]
    if ready:
        out.append(f"- 已就绪工具：{'、'.join(ready)}")
    return out


def sec_reading(root: Path, terms: list[str]) -> list[str]:
    """按需阅读索引：直接取 DOCUMENTATION 的专项规范导航表。"""
    doc = root / "system" / "DOCUMENTATION.md"
    out = ["## 按需展开阅读", "生产主流程 `system/workflows/produce-video.md`；修订 `system/workflows/revise-video.md`"]
    text = doc.read_text(encoding="utf-8") if doc.is_file() else ""
    for m in re.finditer(r"^\| `([^`]+)` \| ([^|]+) \| ([^|]+) \|$", text, re.M):
        if (root / m.group(1)).exists():
            out.append(f"- `{m.group(1)}`：{m.group(2).strip()}")
    return out


ALPHA_RULES = ("- **透明项目创作约束**（S12，成片会叠在任意画面上）：根节点和全屏层不铺底色、不铺满屏纹理或暗角（渲染前检查会以 "
               "ALPHA_OPAQUE 拦下）；阴影、发光、局部半透明衬底可以用；文字对比度按「可能叠在亮底也可能叠在暗底」设计（描边、投影或衬底）；"
               "对比度检查只在预览底色上近似评估；交付前必须看 checks/alpha-sheet-vNNN.png 三底联系表，确认边缘没有黑边或白边")


def sec_look(root: Path, project_id: str) -> str:
    from tools import look_library, look_resolve
    project = root / "projects" / project_id
    if not look_resolve.current(project):
        return ""
    try:
        return look_resolve.context(root, project)["text"]
    except look_library.LookError as exc:
        return f"# 视觉创作指令\n风格选择暂时用不了：{exc.message}。请用户在「创作灵感库」里重新确认，不要沿用旧要求。"


def sec_project(root: Path, project_id: str) -> list[str]:
    from tools import qc_explain, workbench_api as api

    proj = root / "projects" / project_id
    out = [f"## 项目现状 {project_id}", f"来源：`projects/{project_id}/project.json`"]
    pl = api.get_project_pipeline(root, project_id)
    steps = " → ".join(f"{s.get('label')}[{s.get('state')}]" for s in pl.get("steps") or [])
    out.append(f"- 状态 {pl.get('status')}｜引擎 {pl.get('engine')}｜{steps}")
    cfg = _read_json(proj / "project.json") or {}
    if (proj / "review/art-direction.json").is_file():
        try:
            art = api.animatic_api(root, project_id)["art"]
            name = art["routes"].get(art["route"], {}).get("name", "节奏示意")
            if art["route"]=="cinema":
                studio = art["studio"]
                settings = studio["settings"]
                name = f'三维摄影棚 · {studio["worlds"][settings.get("world","archive")]["name"]} · {studio["lights"][settings["light"]]} · {studio["views"][settings["view"]]}'
                out.append("- 优先核对各镜 studio 的道具、原文依据和动作点。空间建议见 art.studio.spacePlan，已选空间见 studio.settings.spaces。可用 project.art_frames 的 cinema 试拍，不改用户选择。")
            if art["stale"]:
                out.append("- 工程有变化，旧选稿待重新核对，请勿直接沿用。")
            else:
                out.append(f'- 用户选择的预演方向「{name}」，说明「{_clip(art["note"], 400)}」。'
                           f'用 project.animatic 查看逐镜主词、动作点和衔接建议，正式制作须独立设计。')
                if art.get("links") and art["route"] != "board":
                    links = [f'第 {j["frame"]} 帧{art["modes"][j["mode"]]}' for j in art["joins"] if j["mode"] != "cut"]
                    out.append(f'- 已选连续衔接 {len(links)} 处，其他分界保留硬切。{_clip("、".join(links), 180)}。另做试修副本时检查原动作点。')
        except api.WorkbenchError:
            out.append("- 选稿暂时无法核对，请检查工程。")
    if cfg.get("styleRef") and (proj / "style/plate.js").is_file():
        out.append(f"- 选定集锦 {cfg['styleRef']}，先读项目 style/design.md，打开 style/preview.html 试字。"
                   "竖屏可用 SCN-style-plate 或在导演页引入 style/plate.js 调用 drawPlate。")
    if ((cfg.get("delivery") or {}).get("alpha")) is True:
        out.append(ALPHA_RULES)
    if (proj / "project.json").is_file():
        out += [f"- {ln}" for ln in qc_explain.summary_lines(qc_explain.explain(proj))[:6]]
    from tools import tasks as task_tool
    linked = [t for t in task_tool.list_tasks(root) if t.get("projectId") == project_id and t.get("status") in task_tool.OPEN]
    for t in linked[:1]:
        out.append(f"- 任务 {t['id']}（{t.get('status')}）：{task_tool.first_step_text(t)}")
    pending = [it for it in fb.load(proj) if not it.get("draft") and it.get("status") in fb.PENDING]
    if pending:
        out.append(f"- 待处理批注 {len(pending)} 条：" + "；".join(_clip(f"{it['id']} {it.get('comment')}", 40) for it in pending[:5]))
    return out


SECTIONS: list[tuple[str, Callable[[Path, list[str]], list[str]]]] = [
    ("taste", sec_taste), ("styles", sec_styles), ("media", sec_media), ("engines", sec_engines),
    ("reading", sec_reading), ("examples", sec_examples), ("recipes", sec_recipes),
]


def build(root: Path = ROOT, *, query: str | None = None, project_id: str | None = None,
          focus: str = "full", max_chars: int = DEFAULT_MAX_CHARS) -> dict[str, Any]:
    terms = query_terms(query)
    head = ["# 开工上下文包（tools/brief.py 即时生成）",
            "先看这里，再按每节给出的路径展开原文。规则以 `AGENTS.md` 为准；本包只是摘要。"]
    if query:
        head.append(f"任务：{_clip(query, 200)}")
    head.append(f"导演指引 `{DIRECTOR_DOC}`：{DIRECTOR_HINTS[focus]}")
    if focus != "revise":
        head.append(SOURCING)
    blocks: list[tuple[str, list[str]]] = []
    chosen = sec_look(root, project_id) if project_id else ""
    if chosen:
        head.append("\n" + chosen)  # 用户选定的画面要求：任何 focus 都带，不参与截断
        max_chars += len(chosen)
    if project_id:
        blocks.append(("project", sec_project(root, project_id)))
    sections = SECTIONS
    if focus in ("sketch", "revise"):
        head.append("先试最能说明想法的一段，按需要展开素材、风格或工具。" if focus == "sketch" else
                    "先核对意见指向的原版，再按改动范围检查画面与音轨。")
        sections = [(name, fn) for name, fn in SECTIONS if name == "taste" or (focus == "sketch" and name == "media")]
    blocks += [(name, sec_taste(root, terms, project_id) if name == "taste" else fn(root, terms)) for name, fn in sections]

    if focus != "full":
        # Preserve explicit choices, omit generic lessons from quick takes.
        blocks = [(name, [ln for ln in lines if not ln.startswith("- AP-")] if name == "taste" else lines) for name, lines in blocks]
    budget = max_chars - len("\n".join(head)) - 2 - 120  # 预留「已省略」提示行
    parts, truncated, omitted = [], [], []
    for name, lines in blocks:
        text = "\n".join(lines)
        if len(text) + 2 > budget:
            keep, used = [], 0
            for ln in lines:
                if used + len(ln) + 1 > budget - 40:
                    break
                keep.append(ln)
                used += len(ln) + 1
            if len(keep) <= 2:  # 只剩标题与来源：整节省略
                truncated.append(name)
                omitted.append(lines[0].lstrip("# "))
                continue
            text = "\n".join(keep + ["- …（已截断，详见本节来源）"])
            truncated.append(name)
        parts.append(text)
        budget -= len(text) + 2
    if omitted:
        parts.append(f"（篇幅所限已省略：{'、'.join(omitted)}。加大 maxChars 或直接读对应来源）")
    body = "\n\n".join(["\n".join(head), *parts])
    return {"text": body, "chars": len(body), "truncated": truncated, "terms": terms}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="开工上下文包")
    ap.add_argument("--query", default=None, help="任务描述，用于把相关风格、配方、素材排在前面")
    ap.add_argument("--project", default=None, help="已有项目编号")
    ap.add_argument("--max-chars", type=int, default=DEFAULT_MAX_CHARS)
    ap.add_argument("--focus", choices=("sketch", "revise", "full"), default="full")
    a = ap.parse_args(argv)
    print(build(ROOT, focus=a.focus, query=a.query, project_id=a.project, max_chars=a.max_chars)["text"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
