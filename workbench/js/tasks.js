import { renderProduced } from "./board-images.js";
import { handoff } from "./composer.js";
/**
 * S15「任务进度」：同步显示你在对话里交给 Agent 的任务（不从网页下单，D4）。
 * 每条任务：对话原话与要点、七步进度、正在跑的后台任务（生成视频时显示帧进度）、Agent 的进展时间线。
 * 页面可见时每 5 秒刷新一次，只重画有变化的卡片。
 */
import { openBoard } from "./direction.js";
import { api, escapeHtml } from "./api.js";
import { chip, sayToAgent, stepsHtml, thumbHtml, userText } from "./ui.js";
import { STAGES, aspectName, deliveryText, durText, etaText, styleName, taskState, timingText, ver, whenText } from "./words.js";

const VOICE = { placeholder: "电脑合成的占位配音", "user-audio": "你提供的录音", none: "不要配音" };
const FILTERS = [
  ["all", "全部", () => true],
  ["pending", "等待接手", (t) => ["queued", "rejected"].includes(t.status) || (t.status === "delivered" && t.progress?.waitingFor === "agent")],
  ["making", "制作中", (t) => t.status === "in_progress"],
  ["review", "等你看", (t) => t.status === "delivered" && t.progress?.waitingFor !== "agent"],
  ["done", "已验收", (t) => t.status === "accepted"],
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

function jobHtml(job) {
  if (!job) return "";
  const f = job.frames;
  const pct = f && f.total ? Math.round((f.done / f.total) * 100) : null;
  // S16：有帧进度时说「大约还要」；还没算出速度（前 30 帧）或拿不到帧数的引擎，仍按已用时间说
  const mins = f?.etaSec != null ? etaText(f.etaSec)
    : job.elapsedSec != null ? (job.elapsedSec < 60 ? "刚开始" : `已 ${Math.floor(job.elapsedSec / 60)} 分钟`) : "";
  return `
    <div class="run-bar" role="status">
      <span class="status-dot dot-warn is-pulsing" aria-hidden="true"></span>
      <span>正在${escapeHtml(job.label)}${f ? ` · 已生成 ${f.done} / ${f.total} 帧` : ""}${mins ? ` · ${mins}` : ""}</span>
      ${pct != null ? `<span class="run-track" aria-hidden="true"><i style="transform:scaleX(${pct / 100})"></i></span><span class="run-pct">${pct}%</span>` : ""}
    </div>`;
}

function card(t, styles) {
  const pg = t.progress || { stage: 0, timeline: [] };
  const [stText, tone] = taskState(t);
  const agentTurn = t.status === "in_progress";
  const label = t.status==="queued" ? "已创建，等待 AI 接手" : pg.blocked ? "卡住了" : agentTurn ? `Agent 在做 · ${pg.label || STAGES[pg.stage]}` : stText;
  let act = `<span class="no-act">不用你操作</span>`;
  if (pg.blocked) act = `<button class="btn" type="button" data-help>问问 Agent</button>`;
  else if (pg.waitingFor === "user") act = `<button class="btn btn-primary btn-lg" type="button" data-watch="${escapeHtml(t.projectId)}">去看片</button>`;
  else if (t.status === "accepted" && t.projectId) act = `<button class="btn" type="button" data-watch="${escapeHtml(t.projectId)}">看片 / 下载</button>`;
  else if (t.status === "queued" || t.status === "rejected") act = `<button class="btn" type="button" data-start="${escapeHtml(t.id)}">复制制作指令</button>`;
  if (t.status==="delivered" && t.projectId && pg.waitingFor==="agent" && !pg.blocked) act=`<button class="btn" data-watch="${escapeHtml(t.projectId)}">查看返修意见</button>`;
  if (agentTurn && t.projectId && pg.stage >= 1 && !pg.blocked) {
    act = `<button class="btn" type="button" data-board="${escapeHtml(t.projectId)}">导演预演</button>`;
  }
  const tl = pg.timeline || [];
  // S16：每次交付这一轮用了多久（第一版从交代算起，之后从你交出意见或退回算起）
  const tm = pg.timing || {};
  const spans = Object.fromEntries([tm.firstCut, ...(tm.rounds || [])].filter((x) => x?.version).map((x) => [x.version, timingText(x)]));
  const first = tm.firstCut ? `从交代到${ver(tm.firstCut.version) || "第一次交付"}，${timingText(tm.firstCut)}` : "";
  return `
    <article class="task-card" data-task="${escapeHtml(t.id)}">
      <div class="task-head">
        <div class="todo-thumb">${thumbHtml({ img: t.projectView?.previewUrl, label: t.projectView?.latestVersion ? "未设封面" : "还没有画面" })}</div>
        <div class="todo-main">
          ${chip(label, pg.blocked ? "stuck" : tone)}
          <h3 class="todo-title">${userText(t.title)}</h3>
          <p class="todo-desc">你在${/^\d/.test(whenText(t.createdAt)) ? " " : ""}${escapeHtml(whenText(t.createdAt))} 交代</p>
          ${first ? `<p class="task-timing">${escapeHtml(first)}</p>` : ""}
        </div>
        <div class="task-acts">
        ${t.projectId ? `<a class="btn btn-sm" href="/assets/editor/index.html?project=${encodeURIComponent(t.projectId)}">剪辑台</a>` : ""}
        ${act}
        </div>
      </div>
      ${stepsHtml(pg.stage || 0, { done: t.status === "accepted", cancelled: pg.cancelled })}
      ${pg.blocked ? `<div class="stuck-note" role="alert">卡住了：${userText(pg.blocked.reason)}</div>` : ""}
      ${jobHtml(pg.job)}
      <div class="task-body">
        <div>
          <h4 class="mini-h">Agent 的进展</h4>
          <ol class="tl">${tl.map((x) => `<li><time>${escapeHtml(whenText(x.at))}</time>${userText(x.by === "agent" ? deliveryText(x.text) : x.text)}${x.version && spans[x.version] ? `<span class="tl-span">这一版${escapeHtml(spans[x.version])}</span>` : ""}</li>`).join("")}</ol>
        </div>
        <div>
          <h4 class="mini-h">你在对话里交代的</h4>
          ${t.brief ? userText(t.brief, "p", "brief-box") : `<p class="brief-box">（没有记下原话）</p>`}
          <div class="fact-row">${facts(t, styles).map((x) => userText(x, "span", "fact")).join("")}</div>
        </div>
      </div>
    </article>`;
}

export async function renderTasksView(el, ctx) {
  const seq = ctx.renderSeq;
  const [res, stylesRes] = await Promise.all([api.listTasks(), api.listStyles().catch(() => ({ styles: [] }))]);
  if (seq !== ctx.renderSeq) return;
  const styles = stylesRes.styles || [];
  const names = rows => rows.map(t=>({...t,title:ctx.state.projectsCache.find(p=>p.projectId===t.projectId)?.title || t.title}));
  let tasks = names(res.tasks || []);
  ctx.refreshBadge(null, { projects: ctx.state.projectsCache, tasks });
  let filter = "all";
  let lastSync = Date.now();
  let offline = false;
  const sigs = new Map();

  const sigOf = (t) => JSON.stringify([t.title, t.status, (t.history || []).length, t.progress, t.projectView]);
  const ordered = () => [...tasks].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  function drawFrame() {
    const counts = Object.fromEntries(FILTERS.map(([k, , fn]) => [k, tasks.filter(fn).length]));
    el.innerHTML = `
      <div class="page-narrow">
        <header class="page-head page-head-row">
          <div>
            <h2 class="page-h">制作进度</h2>
            <p class="page-lede">创建任务后，把制作指令发到当前项目的 AI 对话。接手后，进度会自动更新。</p>
          </div>
          <span class="sync-text"><span class="sync-dot" aria-hidden="true"></span><span id="tk-sync">自动同步 · 刚刚更新</span></span>
        </header>
        <div class="howto"><a href="#inbox?start=1">＋ 开始新视频</a></div>
        <div class="filter-row" role="group" aria-label="按状态筛选">
          ${FILTERS.map(([k, name]) => `<button type="button" class="filter-chip ${filter === k ? "on" : ""}" aria-pressed="${filter === k}" data-filter="${k}">${name} ${counts[k]}</button>`).join("")}
        </div>
        <div id="tk-list"></div>
      </div>`;
    el.querySelectorAll("[data-filter]").forEach((b) => b.addEventListener("click", () => {
      filter = b.dataset.filter;
      sigs.clear();
      drawFrame();
    }));
    drawList();
    renderProduced(el,ctx,ctx.state.projectsCache,tasks);
  }

  function bindCard(node) {
    node.querySelector("[data-board]")?.addEventListener("click", (e) => openBoard(ctx, e.currentTarget.dataset.board));
    node.querySelector("[data-watch]")?.addEventListener("click", (e) => ctx.navigate("watch", e.currentTarget.dataset.watch, true, { from: "tasks" }));
    node.querySelector("[data-help]")?.addEventListener("click", () => sayToAgent(ctx, {
      title: "问问 Agent", lead: "在对话里发这句话。",
      line: `《${tasks.find((t) => t.id === node.dataset.task)?.title}》卡在哪里？请检查任务 ${node.dataset.task}，告诉我下一步。`,
    }));
    node.querySelector("[data-start]")?.addEventListener("click", (e) => {
      const id = e.currentTarget.dataset.start;
      handoff(ctx,tasks.find(t=>t.id===id));
    });
  }

  function drawList() {
    const list = el.querySelector("#tk-list");
    if (!list) return;
    const fn = FILTERS.find(([k]) => k === filter)[2];
    const shown = ordered().filter(fn);
    if (!shown.length) {
      list.innerHTML = `<div class="empty-note">${tasks.length ? "这个分类下没有任务。" : "还没有任务。在对话里跟 Agent 说要做什么视频，这里会自动出现。"}</div>`;
      sigs.clear();
      return;
    }
    const ids = shown.map((t) => t.id);
    if ([...list.children].map((n) => n.dataset.task).join() !== ids.join()) {
      list.innerHTML = shown.map((t) => card(t, styles)).join("");
      shown.forEach((t) => sigs.set(t.id, sigOf(t)));
      list.querySelectorAll(".task-card").forEach(bindCard);
      return;
    }
    for (const t of shown) {
      const s = sigOf(t);
      if (sigs.get(t.id) === s) continue;
      const old = list.querySelector(`[data-task="${CSS.escape(t.id)}"]`);
      const tmp = document.createElement("div");
      tmp.innerHTML = card(t, styles);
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
  const focus = ctx.state.params?.focus;
  if (focus) el.querySelector(`[data-task="${CSS.escape(focus)}"]`)?.scrollIntoView({block: "center"});
  ctx.setPoller(async () => {
    try {
      const [r,projects] = await Promise.all([api.listTasks(),api.listProjects()]);
      if (seq !== ctx.renderSeq) return;
      ctx.state.projectsCache=projects.projects || [];
      offline = false;
      tasks = names(r.tasks || []);
      lastSync = Date.now();
      el.querySelectorAll("[data-filter]").forEach((b) => {
        const [, name, fn] = FILTERS.find(([key]) => key === b.dataset.filter);
        b.textContent = `${name} ${tasks.filter(fn).length}`;
      });
      drawList();
      renderProduced(el,ctx,ctx.state.projectsCache,tasks);
      ctx.refreshBadge(null, { tasks, projects: ctx.state.projectsCache });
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
