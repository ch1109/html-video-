import { renderProduced } from "./board-images.js";
/**
 * 制作进度：Linear 紧凑任务行 + 可展开手风琴详情（默认折叠，首屏一眼扫视多条任务全貌）。
 * 缩略图按「成片封面 → 视频帧 → 首张分镜」智能回退，彻底消灭全员黑块占位。
 */
import { openBoard } from "./direction.js";
import { api, escapeHtml } from "./api.js";
import { uiIcon } from "./icons.js";
import { activityHtml, bindWork, sourceTag, stepsHtml, thumbHtml, userText, workButton, workChip } from "./ui.js";
import { STAGES, aspectName, deliveryText, durText, etaText, styleName, timingText, ver, whenText } from "./words.js";

const VOICE = { placeholder: "电脑合成的占位配音", "user-audio": "你提供的录音", none: "不要配音" };
const PENDING = new Set(["queued", "sent", "rejected"]);
const FILTERS = [
  ["all", "全部", () => true],
  ["review", "等我", (t) => t.workState.actor === "user"],
  ["pending", "等待接手", (t) => PENDING.has(t.workState.key)],
  ["making", "制作中", (t) => ["agent", "machine"].includes(t.workState.actor) && !PENDING.has(t.workState.key)],
  ["done", "已验收", (t) => t.workState.key === "approved"],
];

function facts(t, styles) {
  const d = t.delivery || {};
  const [w, h] = { "9:16": [9, 16], "16:9": [16, 9], "1:1": [1, 1], "4:5": [4, 5] }[d.aspect] || [];
  const out = [aspectName(w, h)];
  if (d.targetSec) out.push(`约 ${durText(d.targetSec)}`);
  else if (t.projectView?.durationSec) out.push(durText(t.projectView.durationSec));
  if (t.style?.styleRef) out.push(styleName(t.style.styleRef, styles));
  else if (t.style?.reference) out.push("参考指定片子");
  else out.push("风格由 Agent 选");
  out.push(VOICE[t.voice] || "");
  if (t.purpose) out.push(t.purpose);
  return out.filter(Boolean);
}

/** 缩略图智能回退：成片封面 → 任务预览图 → 成片视频帧 → 首张分镜图 → 暖纸柔和空态。 */
function taskThumbHtml(t, proj) {
  const ws = t.workState;
  const img = proj?.coverUrl || t.projectView?.previewUrl || "";
  const video = !img ? (proj?.latestExport?.url || "") : "";
  const boardImg = (!img && !video) ? (proj?.boardImages?.[0]?.url || proj?.previewUrl || "") : "";
  const hasMedia = Boolean(img || video || boardImg);
  if (hasMedia) {
    return thumbHtml({ img: img || boardImg, video, t: 3 }) + (img || boardImg ? sourceTag(ws, Boolean(!video && boardImg && proj?.boardImages?.[0]?.stale)) : "");
  }
  return `<span class="task-thumb-placeholder" aria-hidden="true">${uiIcon("film", { size: 18 })}</span>`;
}

function jobHtml(job) {
  if (!job) return "";
  const f = job.frames;
  const pct = f && f.total ? Math.round((f.done / f.total) * 100) : null;
  const mins = f?.etaSec != null ? etaText(f.etaSec)
    : job.elapsedSec != null ? (job.elapsedSec < 60 ? "刚开始" : `已 ${Math.floor(job.elapsedSec / 60)} 分钟`) : "";
  return `
    <div class="run-bar" role="status">
      <span class="status-dot dot-warn is-pulsing" aria-hidden="true"></span>
      <span>正在${escapeHtml(job.label)}${f ? ` · 已生成 ${f.done} / ${f.total} 帧` : ""}${mins ? ` · ${mins}` : ""}</span>
      ${pct != null ? `<span class="run-track" aria-hidden="true"><i style="transform:scaleX(${pct / 100})"></i></span><span class="run-pct">${pct}%</span>` : ""}
    </div>`;
}

function card(t, styles, proj, expanded = false) {
  const pg = t.progress || { stage: 0, timeline: [] };
  const ws = t.workState;
  const here = ws.primary?.href?.startsWith("#tasks");
  let act = here || !ws.primary ? `<span class="no-act">等待推进</span>` : workButton(ws, "btn-sm");
  if (here && t.projectId && pg.stage >= 1) act = `<button class="btn btn-sm" type="button" data-board="${escapeHtml(t.projectId)}">导演预演</button>`;
  const tl = pg.timeline || [];
  const tm = pg.timing || {};
  const spans = Object.fromEntries([tm.firstCut, ...(tm.rounds || [])].filter((x) => x?.version).map((x) => [x.version, timingText(x)]));
  const first = tm.firstCut ? `从交代到${ver(tm.firstCut.version) || "第一次交付"}，${timingText(tm.firstCut)}` : "";
  const boardCount = (proj?.boardImages || []).filter((x) => !x.sheet).length;
  // 紧凑摘要条：展示最新 1–2 条进展文本（确保折叠态下仍可一目了然看到最新交付与 Agent 备注）
  const recentSummary = tl.slice(0, 2)
    .map((x) => (x.by === "agent" ? deliveryText(x.text) : x.text))
    .filter(Boolean)
    .join(" · ");
  const stageIdx = Math.min(STAGES.length - 1, Math.max(0, Number(pg.stage || 0)));
  const stageBadge = ws.key === "approved" ? "已完成 · 已验收" : `第 ${stageIdx + 1}/${STAGES.length} 步 · ${STAGES[stageIdx]}`;
  const isPortrait = Number(proj?.delivery?.height || 0) > Number(proj?.delivery?.width || 0);

  return `
    <article class="task-card${expanded ? " is-expanded" : ""}" data-task="${escapeHtml(t.id)}">
      <div class="task-head">
        <div class="task-thumb${isPortrait ? " is-portrait" : ""}">${taskThumbHtml(t, proj)}</div>
        <div class="todo-main task-main-col">
          <div class="task-title-row">
            <h3 class="todo-title">${userText(t.title)}</h3>
            ${workChip(ws)}
            <span class="task-when">${/^\d/.test(whenText(t.createdAt)) ? "" : ""}${escapeHtml(whenText(t.createdAt))} 交代</span>
            ${boardCount ? `<span class="task-board-count">${boardCount} 张分镜</span>` : ""}
          </div>
          ${first ? `<p class="task-timing">${escapeHtml(first)}</p>` : ""}
          ${recentSummary ? `<p class="task-latest-line">${userText(recentSummary)}</p>` : activityHtml(ws)}
          <div class="task-step-wrap">
            <span class="task-step-mobile">${escapeHtml(stageBadge)}</span>
            ${stepsHtml(pg.stage || 0, { done: ws.key === "approved", cancelled: pg.cancelled })}
          </div>
        </div>
        <div class="task-acts">
          ${act}
          ${t.projectId ? `<a class="btn btn-sm btn-ghost" href="/assets/editor/index.html?project=${encodeURIComponent(t.projectId)}">剪辑台</a>` : ""}
          <button type="button" class="btn btn-sm btn-ghost task-expand-btn" data-toggle-task aria-expanded="${expanded}" aria-label="${expanded ? "收起详情" : "展开详情"}">
            <span>${expanded ? "收起" : "详情"}</span>${uiIcon(expanded ? "chevron-up" : "chevron-down", { size: 14 })}
          </button>
        </div>
      </div>
      ${pg.blocked ? `<div class="stuck-note" role="alert">卡住了：${userText(pg.blocked.reason)}</div>` : ""}
      ${jobHtml(pg.job)}
      <div class="task-accordion">
        <div class="task-body">
          <div>
            <h4 class="mini-h">Agent 的进展（${tl.length}）</h4>
            <ol class="tl">${tl.map((x) => `<li><time>${escapeHtml(whenText(x.at))}</time><div class="tl-text">${userText(x.by === "agent" ? deliveryText(x.text) : x.text)}</div>${x.version && spans[x.version] ? `<span class="tl-span">这一版${escapeHtml(spans[x.version])}</span>` : ""}</li>`).join("")}</ol>
          </div>
          <div>
            <h4 class="mini-h">你在对话里交代的</h4>
            ${t.brief ? userText(t.brief, "p", "brief-box") : `<p class="brief-box">（没有记下原话）</p>`}
            <div class="fact-row">${facts(t, styles).map((x) => userText(x, "span", "fact")).join("")}</div>
          </div>
        </div>
      </div>
    </article>`;
}

export async function renderTasksView(el, ctx) {
  const seq = ctx.renderSeq;
  const [res, stylesRes] = await Promise.all([api.listTasks(), api.listStyles().catch(() => ({ styles: [] }))]);
  if (seq !== ctx.renderSeq) return;
  const styles = stylesRes.styles || [];
  const names = (rows) => rows.map((t) => ({ ...t, title: ctx.state.projectsCache.find((p) => p.projectId === t.projectId)?.title || t.title }));
  let tasks = names(res.tasks || []);
  ctx.refreshBadge(ctx.state.projectsCache);
  let filter = "all";
  let lastSync = Date.now();
  let offline = false;
  const sigs = new Map();
  const expandedSet = new Set();
  const focus = ctx.state.params?.focus;
  if (focus) expandedSet.add(focus);

  const projOf = (t) => (ctx.state.projectsCache || []).find((p) => p.projectId === t.projectId) || null;
  const sigOf = (t, p) => JSON.stringify([t.title, t.status, (t.history || []).length, t.progress, t.projectView, t.workState, p?.coverUrl, p?.latestExport?.url, (p?.boardImages || []).length, expandedSet.has(t.id)]);
  const ordered = () => [...tasks].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  function drawFrame() {
    const counts = Object.fromEntries(FILTERS.map(([k, , fn]) => [k, tasks.filter(fn).length]));
    el.innerHTML = `
      <div class="page-wide tasks-page">
        <header class="page-head">
          <div class="page-head-left">
            <h2 class="page-h">制作进度</h2>
            <span class="sync-text"><span class="sync-dot" aria-hidden="true"></span><span id="tk-sync">自动同步 · 刚刚更新</span></span>
          </div>
          <div class="page-head-right">
            <a class="btn btn-primary btn-sm" href="#inbox?start=1">${uiIcon("plus", { size: 14 })}<span>开始新视频</span></a>
          </div>
        </header>
        <div class="toolbar-row tasks-toolbar">
          <div class="filter-tabs" role="group" aria-label="按状态筛选">
            ${FILTERS.map(([k, name]) => `<button type="button" class="tab-btn ${filter === k ? "active" : ""}" aria-pressed="${filter === k}" data-filter="${k}"><span>${name}</span><span class="tab-num">${counts[k]}</span></button>`).join("")}
          </div>
          <span class="section-hint">点击「详情」可展开完整进展时间线与逐镜分镜图</span>
        </div>
        <div id="tk-list" class="tasks-queue"></div>
      </div>`;
    el.querySelectorAll("[data-filter]").forEach((b) => b.addEventListener("click", () => {
      filter = b.dataset.filter;
      sigs.clear();
      drawFrame();
    }));
    drawList();
    renderProduced(el, ctx, ctx.state.projectsCache, tasks);
  }

  function bindCard(node) {
    const taskId = node.dataset.task;
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    node.querySelector("[data-board]")?.addEventListener("click", (e) => openBoard(ctx, e.currentTarget.dataset.board));
    bindWork(node, ctx, task.workState, { from: "tasks" });
    node.querySelector("[data-toggle-task]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const next = !expandedSet.has(taskId);
      if (next) expandedSet.add(taskId);
      else expandedSet.delete(taskId);
      node.classList.toggle("is-expanded", next);
      const btn = e.currentTarget;
      btn.setAttribute("aria-expanded", String(next));
      btn.setAttribute("aria-label", next ? "收起详情" : "展开详情");
      btn.innerHTML = `<span>${next ? "收起" : "详情"}</span>${uiIcon(next ? "chevron-up" : "chevron-down", { size: 14 })}`;
      sigs.set(taskId, sigOf(task, projOf(task)));
    });
  }

  function drawList() {
    const list = el.querySelector("#tk-list");
    if (!list) return;
    const fn = FILTERS.find(([k]) => k === filter)[2];
    const shown = ordered().filter(fn);
    if (!shown.length) {
      list.innerHTML = `<div class="empty-note">${tasks.length ? "这个分类下没有任务。" : "还没有任务。在首页发起创作后，这里会自动同步进度。"}</div>`;
      sigs.clear();
      return;
    }
    const ids = shown.map((t) => t.id);
    if ([...list.children].map((n) => n.dataset.task).join() !== ids.join()) {
      list.innerHTML = shown.map((t) => card(t, styles, projOf(t), expandedSet.has(t.id))).join("");
      shown.forEach((t) => sigs.set(t.id, sigOf(t, projOf(t))));
      list.querySelectorAll(".task-card").forEach(bindCard);
      return;
    }
    for (const t of shown) {
      const p = projOf(t);
      const s = sigOf(t, p);
      if (sigs.get(t.id) === s) continue;
      const old = list.querySelector(`[data-task="${CSS.escape(t.id)}"]`);
      const tmp = document.createElement("div");
      tmp.innerHTML = card(t, styles, p, expandedSet.has(t.id));
      const node = tmp.firstElementChild;
      const before = (old?.querySelectorAll(".tl li") || []).length;
      const after = node.querySelectorAll(".tl li");
      for (let i = 0; i < after.length - before; i++) after[i].classList.add("is-new");
      old?.replaceWith(node);
      bindCard(node);
      sigs.set(t.id, s);
    }
  }

  drawFrame();
  if (focus) el.querySelector(`[data-task="${CSS.escape(focus)}"]`)?.scrollIntoView({ block: "center" });
  ctx.setPoller(async () => {
    try {
      const [r, projects] = await Promise.all([api.listTasks(), api.listProjects()]);
      if (seq !== ctx.renderSeq) return;
      ctx.state.projectsCache = projects.projects || [];
      offline = false;
      tasks = names(r.tasks || []);
      lastSync = Date.now();
      el.querySelectorAll("[data-filter]").forEach((b) => {
        const [, name, fn] = FILTERS.find(([key]) => key === b.dataset.filter);
        b.innerHTML = `<span>${name}</span><span class="tab-num">${tasks.filter(fn).length}</span>`;
      });
      drawList();
      renderProduced(el, ctx, ctx.state.projectsCache, tasks);
      ctx.refreshBadge(ctx.state.projectsCache);
    } catch {
      offline = true;
    }
  });
  // 「N 秒前」随时间走
  const tick = setInterval(() => {
    const s = el.querySelector("#tk-sync");
    if (!s || seq !== ctx.renderSeq) return clearInterval(tick);
    const sec = Math.round((Date.now() - lastSync) / 1000);
    s.textContent = offline ? `同步失败 · ${sec} 秒前更新，将自动重试` : `自动同步 · ${sec < 3 ? "刚刚" : `${sec} 秒前`}更新`;
  }, 1000);
}
