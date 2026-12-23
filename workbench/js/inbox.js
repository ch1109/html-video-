import { renderProduced } from "./board-images.js";
import { mountComposer, inspiration } from "./composer.js";
/**
 * S15「待我处理」（默认首页）：只列需要你动手的事，每件事一个按钮；下面是 Agent 正在做的、最近完成的。
 * 数据全部来自已有接口：/api/projects、/api/tasks（带 progress）、/api/inbox（Agent 改好待确认的意见）。
 */
import { openTaste } from "./direction.js";
import { api, escapeHtml } from "./api.js";
import { activityHtml, bindWork, chip, isBench, stepsHtml, thumbHtml, userText, workButton, workChip } from "./ui.js";
import { aspectName, deliveryText, durText, ver, whenText } from "./words.js";

function thumbFor(p, t) {
  const img = p?.coverUrl || t?.projectView?.previewUrl;
  return thumbHtml({ img, video: !img && p?.latestExport?.url, t: 3 });
}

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

function todoCard(it) {
  const d = it.p?.delivery || {};
  const view = it.task?.projectView || {};
  const meta = [aspectName(d.width, d.height), durText(view.durationSec),
    it.p?.exportCount > 1 && `共 ${it.p.exportCount} 版`].filter(Boolean).join("　·　");
  const hints = [it.kind !== "draft" && it.p?.draftFeedbackCount && `${it.p.draftFeedbackCount} 条意见尚未提交`,
    view.reviewCount && `${view.reviewCount} 项需要判断`, view.placeholderVoice && "占位配音"].filter(Boolean);
  return `
    <article class="todo-card inbox-feature ${d.width > d.height ? "wide-cover" : ""}" data-todo="${escapeHtml(it.pid)}">
      <div class="todo-thumb">${thumbFor(it.p, it.task)}</div>
      <div class="todo-main">
        ${workChip(it.ws)}
        <h3 class="todo-title">${userText(it.title)}</h3>
        ${meta ? `<span class="inbox-meta">${escapeHtml(meta)}</span>` : ""}
        ${it.desc ? `<p class="todo-desc"><span class="todo-desc-label">${escapeHtml(it.descLabel)}：</span>${userText(["review", "direction"].includes(it.kind) ? deliveryText(it.desc) : it.desc)}</p>` : ""}
        ${hints.length ? `<div class="inbox-hints">${hints.map((x) => `<span>${escapeHtml(x)}</span>`).join("")}</div>` : ""}
      </div>
      ${workButton(it.ws, "btn-lg")}
    </article>`;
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
  return `
    <article class="todo-card is-done" data-done="${escapeHtml(item.pid)}">
      <div class="todo-thumb">${thumbFor(item.p, item.task)}</div>
      <div class="todo-main">
        ${chip(`${item.p.workState.label}${item.v ? ` · ${ver(item.v)}` : ""}`, "done")}
        <h3 class="todo-title">${userText(item.title)}</h3>
        ${item.when ? `<p class="todo-desc">${escapeHtml(item.when)} 验收</p>` : ""}
      </div>
      ${workButton(item.p.workState)}
    </article>`;
}

export async function renderInboxView(el, ctx, seq = ctx.renderSeq) {
  let projects = ctx.state.projectsCache || [];
  const fetchAll = async (cached = false) => {
    const [p, t, i] = await Promise.all([cached ? { projects } : api.listProjects(), api.listTasks(), api.inbox()]);
    projects = p.projects || [];
    if (seq === ctx.renderSeq) ctx.state.projectsCache = projects;
    return [t.tasks || [], i];
  };
  const [tasks, inbox] = await fetchAll(true);
  if (seq !== ctx.renderSeq) return;

  el.innerHTML = `<div class="page-wide studio-home"><nav class="home-shortcuts" aria-label="创作与审片"><button class="btn btn-sm" id="home-new">新建作品</button><button class="btn btn-sm" id="home-progress">制作进度</button><button class="btn btn-sm" id="home-review">等我处理</button><button class="btn btn-sm" id="home-films">我的作品</button></nav><section id="composer-root"></section>
    <div id="home-work"></div>
    <div class="studio-line"><h2>找找灵感</h2><button class="btn btn-sm" id="all-styles">浏览风格库 →</button></div>
    <div id="inspiration"></div><button type="button" id="inbox-pref" class="btn btn-ghost">我的创作偏好</button></div>`;
  mountComposer(el.querySelector("#composer-root"),ctx);
  el.querySelector('#home-progress').onclick=()=>ctx.navigate('tasks');
  el.querySelector('#home-films').onclick=()=>ctx.navigate('videos');
  el.querySelector('#home-new').onclick=()=>{el.querySelector('#composer-root').scrollIntoView({block:'start'});el.querySelector('#composer-root textarea')?.focus()};
  el.querySelector('#home-review').onclick=()=>el.querySelector('#home-work').scrollIntoView({block:'start'});
  el.querySelector("#inbox-pref").onclick = () => openTaste(ctx);
  el.querySelector("#all-styles").onclick = () => ctx.navigate("assets");
  inspiration(el.querySelector("#inspiration"),ctx).catch(()=>{const box=el.querySelector("#inspiration");if(box)box.textContent="风格预览暂时无法加载，可进入风格库重试。";});
  let lastSig = "";
  function draw(tasksNow, inboxNow) {
    if (seq !== ctx.renderSeq) return;
    // 轮询拿到的数据没变就不重画（避免封面视频反复重载闪烁）
    const sig = JSON.stringify([projects.filter((p) => !isBench(p)).map((p) => [p.projectId, p.title, p.coverUrl, p.workState, p.draftFeedbackCount, p.boardImages, p.exportCount]),
      tasksNow.map((t) => [t.id, t.projectId, t.title, t.workState, t.progress?.stage, t.deliveryNote, t.projectView]), inboxNow?.projects]);
    if (sig === lastSig) return;
    lastSig = sig;
    const todos = collectTodos(projects, tasksNow, inboxNow);
    const reviewLink = el.querySelector('#home-review');
    reviewLink.textContent = todos.length ? '等我处理 · ' + todos.length : '等我处理';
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

    el.querySelector("#home-work").innerHTML = `
      <div class="studio-line"><h2>继续创作 ${todos.length ? `<small>${todos.length} 件等你处理</small>` : ""}</h2><button class="btn btn-sm" id="all-work">我的作品 →</button></div>
      <div class="home-cards">${todos.map(todoCard).join("")}</div>
      ${making.map(makingCard).join("")}
      ${done.length ? `<h3 class="sec-h">最近完成</h3>${done.map(doneRow).join("")}` : ""}
      ${!todos.length && !making.length && !done.length ? '<p class="empty-note">第一条视频建单后，可以在这里跟进制作、看片和下载。</p>' : ""}`;
    el.querySelector("#all-work").onclick=()=>ctx.navigate("videos");
    for (const it of todos) bindWork(el.querySelector(`[data-todo="${CSS.escape(it.pid)}"]`), ctx, it.ws);
    for (const it of making) bindWork(el.querySelector(`[data-making="${CSS.escape(it.ref)}"]`), ctx, it.ws);
    for (const it of done) bindWork(el.querySelector(`[data-done="${CSS.escape(it.pid)}"]`), ctx, it.p.workState);
    renderProduced(el.querySelector("#home-work"),ctx,projects,tasksNow);
    ctx.refreshBadge(projects);
  }

  draw(tasks, inbox);
  ctx.setPoller(async () => {
    try {
      const [t, i] = await fetchAll();
      draw(t, i);
    } catch {
      // 轮询失败下次再试
    }
  });
}

