/**
 * 首页：高优先级待办焦点台 + Linear 1px 发丝线待办队列 + 底部快速创作台。
 * 数据来自 /api/projects、/api/tasks（带 progress）、/api/inbox（Agent 改好待确认的意见）。
 */
import { mountComposer, inspiration } from "./composer.js";
import { openTaste } from "./direction.js";
import { api, escapeHtml } from "./api.js";
import { uiIcon } from "./icons.js";
import { activityHtml, bindWork, chip, isBench, stepsHtml, userText, workButton, workChip, workThumb } from "./ui.js";
import { aspectName, deliveryText, durText, ver, whenText, workTone } from "./words.js";

const TODO_MAX = 5;

/** 需要你动手的事（首页与侧栏角标共用）：状态由后端算好，这里只挑出轮到你的。先确认改动和提交意见，再看新片。 */
const ORDER = ["confirm", "draft", "stuck"];
export function collectTodos(projects, tasks = [], inbox = null) {
  const rank = (it) => (ORDER.indexOf(it.kind) + ORDER.length + 1) % (ORDER.length + 1);
  return (projects || []).filter((p) => !isBench(p) && p.workState.actor === "user").map((p) => {
    const ws = p.workState;
    const task = tasks.find((t) => t.projectId === p.projectId);
    const pid = p.projectId;
    const asked = inbox?.projects?.find((r) => r.projectId === pid)?.items?.[0]?.comment;
    const same = task?.deliveredVersion === p.latestExport?.version;
    const [descLabel, desc] = ws.key === "confirm" ? ["要改的地方", asked] : ws.key === "stuck" ? ["原因", ws.reason]
      : ws.key === "draft" ? ["", ""] : ["这一版", same ? task.deliveryNote : p.latestExport?.changes];
    return { kind: ws.key, pid, title: p.title || pid, p, task, ws, desc: desc || "", descLabel, ts: Date.parse(ws.activity?.at || p.updatedAt || "") || 0 };
  }).sort((a, b) => rank(a) - rank(b) || b.ts - a.ts);
}

function dotToneClass(ws) {
  const tone = workTone(ws);
  if (tone === "done") return "dot-pass";
  if (tone === "confirm" || tone === "making") return "dot-warn";
  return "dot-urgent";
}

function isPortraitProject(p) {
  const d = p?.delivery || {};
  return Number(d.height || 0) > Number(d.width || 0);
}

function todoMeta(it) {
  const d = it.p.delivery || {};
  const v = it.p.latestExport?.version;
  return [v ? ver(v) : "", aspectName(d.width, d.height)].filter(Boolean).join(" · ");
}

function todoDescText(it) {
  if (!it.desc) return "";
  return ["review", "direction"].includes(it.kind) ? deliveryText(it.desc) : it.desc;
}

/** 首屏唯一焦点台：嵌入式哑光暗房画框 + 唯一炭黑主行动按钮。 */
function spotlightHtml(it) {
  const view = it.task?.projectView || {};
  const dur = durText(view.durationSec || it.p.durationSec);
  const urgent = ["confirm", "stuck", "draft"].includes(it.kind) || Boolean(view.reviewCount);
  const flagParts = [
    it.kind === "confirm" && it.ws.label,
    it.kind !== "draft" && it.p.draftFeedbackCount && `${it.p.draftFeedbackCount} 条意见尚未提交`,
    view.reviewCount && `自动检查提示 ${view.reviewCount} 处待判断，建议看片确认`,
    view.placeholderVoice && "当前为占位配音，发布前建议更换",
  ].filter(Boolean);
  const desc = todoDescText(it);
  return `
    <article class="spotlight" data-todo="${escapeHtml(it.pid)}">
      <div class="spotlight-stage" data-spot-open role="button" tabindex="0" aria-label="打开《${escapeHtml(it.title)}》">
        ${workThumb(it.p, { t: 4 })}
        <span class="spotlight-play" aria-hidden="true">${uiIcon("play", { size: 18 })}</span>
        ${dur ? `<span class="stage-dur mono">${escapeHtml(dur)}</span>` : ""}
      </div>
      <div class="spotlight-body">
        <div>
          <div class="spotlight-eyebrow">
            <span class="status-label${urgent ? " urgent" : ""}">
              <span class="dot ${dotToneClass(it.ws)}" aria-hidden="true"></span>
              <span>${escapeHtml(it.ws.label)}</span>
            </span>
            <span class="meta-mono">${escapeHtml(todoMeta(it))}</span>
          </div>
          <h3 class="spotlight-title">${userText(it.title)}</h3>
          ${desc ? `<p class="spotlight-desc">${it.descLabel ? `<span class="todo-desc-label">${escapeHtml(it.descLabel)}：</span>` : ""}${userText(desc)}</p>` : ""}
        </div>
        ${flagParts.length ? `<div class="spotlight-flag"><span class="flag-tag">提醒</span><span>${escapeHtml(flagParts.join(" · "))}</span></div>` : ""}
        <div class="spotlight-actions">
          ${workButton(it.ws)}
          <button type="button" class="btn btn-sm" data-open-brief="${escapeHtml(it.pid)}">需求与脚本</button>
        </div>
      </div>
    </article>`;
}

/** Linear 风格 1px 发丝线队列行：点击行切换上方焦点预览，右侧退为 Ghost 轻操作。 */
function queueRow(it) {
  const view = it.task?.projectView || {};
  const desc = todoDescText(it);
  const facts = [
    durText(view.durationSec || it.p.durationSec),
    it.kind !== "draft" && it.p.draftFeedbackCount && `${it.p.draftFeedbackCount} 条待提交`,
    view.reviewCount && `${view.reviewCount} 项待判断`,
  ].filter(Boolean).join(" · ");
  const sub = desc || facts || "";
  const label = it.ws?.primary?.label || "查看";
  return `
    <div class="queue-row" role="listitem" data-todo="${escapeHtml(it.pid)}" data-focus-todo="${escapeHtml(it.pid)}" tabindex="0">
      <div class="queue-thumb${isPortraitProject(it.p) ? " is-portrait" : ""}">${workThumb(it.p, { t: 4 })}</div>
      <div class="queue-info">
        <div class="queue-top">
          <span class="dot ${dotToneClass(it.ws)}" aria-hidden="true"></span>
          <span class="queue-title">${userText(it.title)}</span>
          <span class="queue-state">${escapeHtml(it.ws.label)}</span>
        </div>
        ${sub ? `<div class="queue-note">${desc ? userText(desc) : escapeHtml(facts)}</div>` : ""}
      </div>
      <div class="queue-meta">${escapeHtml(todoMeta(it))}</div>
      <button class="queue-action" type="button" data-work>${escapeHtml(label)}${uiIcon("chevron-right", { size: 13 })}</button>
    </div>`;
}

/** 轮到 Agent 或正在跑的：一张卡，状态、进度、最近活动，点「看进度」或复制续接话。 */
function makingCard({ ws, t, title, ref }) {
  return `
    <div class="making-card" data-making="${escapeHtml(ref)}" ${t ? `data-to-tasks="${escapeHtml(t.id)}"` : `data-resume="${escapeHtml(ref)}"`}>
      <div class="making-head"><b>${userText(title)}</b>${workChip(ws)}</div>
      ${t && ["running", "making", "revising"].includes(ws.key) ? stepsHtml(t.progress?.stage || 0) : ""}
      ${activityHtml(ws)}
      ${workButton(ws, "btn-sm")}
    </div>`;
}

function doneRow(item) {
  const label = item.p.workState?.primary?.label || "查看";
  return `
    <article class="todo-card is-done" data-done="${escapeHtml(item.pid)}">
      <div class="queue-thumb${isPortraitProject(item.p) ? " is-portrait" : ""}">${workThumb(item.p, { t: 4 })}</div>
      <div class="todo-main">
        <div class="todo-line">
          <h3 class="todo-title">${userText(item.title)}</h3>
          ${chip(`${item.p.workState.label}${item.v ? ` · ${ver(item.v)}` : ""}`, "done")}
        </div>
        ${item.when ? `<p class="todo-desc">${escapeHtml(item.when)} 验收</p>` : ""}
      </div>
      <button class="queue-action" type="button" data-work>${escapeHtml(label)}${uiIcon("chevron-right", { size: 13 })}</button>
    </article>`;
}

export async function renderInboxView(el, ctx, seq = ctx.renderSeq) {
  let projects = ctx.state.projectsCache || [];
  let focusedPid = null;
  const fetchAll = async (cached = false) => {
    const [p, t, i] = await Promise.all([cached ? { projects } : api.listProjects(), api.listTasks(), api.inbox()]);
    projects = p.projects || [];
    if (seq === ctx.renderSeq) ctx.state.projectsCache = projects;
    return [t.tasks || [], i];
  };
  const [tasks, inbox] = await fetchAll(true);
  if (seq !== ctx.renderSeq) return;

  el.innerHTML = `<div class="page-wide studio-home">
    <div id="home-todos"></div>
    <section class="studio-composer-section">
      <div id="composer-root"></div>
      <div class="composer-pref-bar">
        <span class="composer-pref-hint">创作偏好将同步用于后续分镜与审片判断</span>
        <button type="button" id="inbox-pref" class="chip-btn">${uiIcon("sliders-horizontal", { size: 13 })}<span>我的创作偏好</span></button>
      </div>
    </section>
    <div id="home-work"></div>
    <section class="studio-inspo-sec">
      <div class="studio-line"><h2>找找灵感</h2><button class="btn btn-sm btn-ghost" id="all-styles">浏览风格库 →</button></div>
      <div id="inspiration"></div>
    </section>
  </div>`;
  mountComposer(el.querySelector("#composer-root"), ctx);
  el.querySelector("#inbox-pref").onclick = () => openTaste(ctx);
  el.querySelector("#all-styles").onclick = () => ctx.navigate("assets");
  inspiration(el.querySelector("#inspiration"), ctx).catch(() => {
    const box = el.querySelector("#inspiration");
    if (box) box.textContent = "风格预览暂时无法加载，可进入风格库重试。";
  });

  let lastSig = "";
  let cachedTasks = tasks;
  let cachedInbox = inbox;

  function renderTodosBlock(todos) {
    const todosEl = el.querySelector("#home-todos");
    if (!todosEl) return;
    if (!todos.length) {
      todosEl.innerHTML = "";
      return;
    }
    const shown = todos.slice(0, TODO_MAX);
    const spot = shown.find((it) => it.pid === focusedPid) || shown[0];
    focusedPid = spot.pid;
    const rest = shown.filter((it) => it.pid !== spot.pid);
    const urgentCount = todos.filter((it) => ["confirm", "stuck", "draft"].includes(it.kind) || it.task?.projectView?.reviewCount).length;

    todosEl.innerHTML = `
      <header class="page-head inbox-page-head">
        <div class="page-head-left">
          <h2 class="page-h">今日待办</h2>
          <span class="page-sub tnum">${todos.length} 项待处理${urgentCount ? ` · ${urgentCount} 项需优先判断` : ""}</span>
        </div>
        <div class="page-head-right">
          ${todos.length > TODO_MAX ? '<button class="btn btn-sm btn-ghost" id="all-todos">查看全部待办</button>' : ""}
          <button class="btn btn-sm btn-ghost" id="inbox-go-videos">查看全部作品</button>
        </div>
      </header>
      ${spotlightHtml(spot)}
      ${rest.length ? `
        <div class="section-head inbox-queue-head">
          <span class="section-label">其余待处理队列（${rest.length}）</span>
          <span class="section-hint">点击任意一行可在上方画框预览</span>
        </div>
        <div class="queue-list" role="list">${rest.map(queueRow).join("")}</div>` : ""}`;

    const allBtn = todosEl.querySelector("#all-todos");
    if (allBtn) allBtn.onclick = () => { ctx.state.videoFilter = "todo"; ctx.navigate("videos"); };
    const goVideos = todosEl.querySelector("#inbox-go-videos");
    if (goVideos) goVideos.onclick = () => ctx.navigate("videos");

    const spotNode = todosEl.querySelector(".spotlight");
    if (spotNode) {
      bindWork(spotNode, ctx, spot.ws);
      const triggerSpot = () => spotNode.querySelector("[data-work]")?.click();
      const stage = spotNode.querySelector("[data-spot-open]");
      if (stage) {
        stage.onclick = triggerSpot;
        stage.onkeydown = (e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); triggerSpot(); }
        };
      }
      spotNode.querySelector("[data-open-brief]")?.addEventListener("click", () => {
        ctx.navigate("brief", spot.pid, true, { from: "inbox" });
      });
    }

    for (const it of rest) {
      const row = todosEl.querySelector(`.queue-row[data-todo="${CSS.escape(it.pid)}"]`);
      if (!row) continue;
      bindWork(row, ctx, it.ws);
      const actBtn = row.querySelector("[data-work]");
      if (actBtn) {
        const orig = actBtn.onclick;
        actBtn.onclick = (e) => {
          e.stopPropagation();
          orig?.(e);
        };
      }
      const focusItem = () => {
        focusedPid = it.pid;
        renderTodosBlock(todos);
      };
      row.addEventListener("click", (e) => {
        if (e.target.closest("button, a")) return;
        focusItem();
      });
      row.addEventListener("keydown", (e) => {
        if (e.target.closest("button, a")) return;
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); focusItem(); }
      });
    }
  }

  function draw(tasksNow, inboxNow) {
    if (seq !== ctx.renderSeq) return;
    cachedTasks = tasksNow;
    cachedInbox = inboxNow;
    // 轮询拿到的数据没变就不重画（避免封面视频反复重载闪烁）
    const sig = JSON.stringify([projects.filter((p) => !isBench(p)).map((p) => [p.projectId, p.title, p.coverUrl, p.workState, p.draftFeedbackCount, p.boardImages, p.exportCount]),
      tasksNow.map((t) => [t.id, t.projectId, t.title, t.workState, t.progress?.stage, t.deliveryNote, t.projectView]), inboxNow?.projects]);
    if (sig === lastSig) return;
    lastSig = sig;
    const todos = collectTodos(projects, tasksNow, inboxNow);
    const mine = projects.filter((p) => !isBench(p));
    const taskOf = (pid) => tasksNow.find((t) => t.projectId === pid);
    const making = [
      ...tasksNow.filter((t) => !t.projectId && t.workState.actor === "agent").map((t) => ({ ws: t.workState, t, title: t.title, ref: t.id })),
      ...mine.filter((p) => ["agent", "machine"].includes(p.workState.actor))
        .map((p) => ({ ws: p.workState, t: taskOf(p.projectId), title: p.title || p.projectId, ref: p.projectId })),
    ];
    const done = mine.filter((p) => p.workState.key === "approved").map((p) => {
      const t = taskOf(p.projectId);
      const at = t?.metrics?.closedAt;
      return { pid: p.projectId, title: p.title || p.projectId, task: t, p, v: p.approvedVersion || p.latestExport?.version,
        when: whenText(at), ts: Date.parse(at || p.updatedAt || "") || 0 };
    }).sort((a, b) => b.ts - a.ts).slice(0, 5);

    renderTodosBlock(todos);

    el.querySelector("#home-work").innerHTML = `
      ${making.length ? `<div class="studio-line"><h2>正在制作 ${making.length}</h2></div><div class="making-list">${making.map(makingCard).join("")}</div>` : ""}
      ${done.length ? `<h3 class="sec-h">最近完成</h3><div class="done-list">${done.map(doneRow).join("")}</div>` : ""}
      ${!todos.length && !making.length && !done.length ? '<p class="empty-note">第一条视频建单后，可以在这里跟进制作、看片和下载。</p>' : ""}`;
    for (const it of making) bindWork(el.querySelector(`[data-making="${CSS.escape(it.ref)}"]`), ctx, it.ws);
    for (const it of done) bindWork(el.querySelector(`[data-done="${CSS.escape(it.pid)}"]`), ctx, it.p.workState);
    ctx.refreshBadge(projects);
  }

  draw(tasks, inbox);
  // 从「创作视频」进来：待办在上面，直接停到输入框
  if (ctx.state.params.start) el.querySelector("#composer-root").scrollIntoView({ block: "start" });
  ctx.setPoller(async () => {
    try {
      const [t, i] = await fetchAll();
      draw(t, i);
    } catch {
      // 轮询失败下次再试
    }
  });
}

