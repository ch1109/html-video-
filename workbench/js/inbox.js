import { renderProduced } from "./board-images.js";
import { mountComposer, inspiration } from "./composer.js";
/**
 * S15「待我处理」（默认首页）：只列需要你动手的事，每件事一个按钮；下面是 Agent 正在做的、最近完成的。
 * 数据全部来自已有接口：/api/projects、/api/tasks（带 progress）、/api/inbox（Agent 改好待确认的意见）。
 */
import { openTaste } from "./direction.js";
import { api, escapeHtml } from "./api.js";
import { chip, isBench, sayToAgent, stepsHtml, thumbHtml, userText } from "./ui.js";
import { STAGES, aspectName, deliveryText, durText, ver, whenText } from "./words.js";

function projectOf(projects, pid) {
  return (projects || []).find((p) => p.projectId === pid) || null;
}

function thumbFor(p, t) {
  const img = p?.coverUrl || t?.projectView?.previewUrl;
  return thumbHtml({ img, video: !img && p?.latestExport?.url, t: 3 });
}

/** 需要你动手的事（首页与侧栏角标共用）。同一个视频只出一条，确认修改优先于看新版。 */
export function collectTodos(projects, tasks, inbox) {
  const out = new Map();
  const mine = (pid) => {
    const p = projectOf(projects, pid);
    return p && !isBench(p);
  };
  for (const row of inbox?.projects || []) {
    if (!mine(row.projectId)) continue;
    const p = projectOf(projects, row.projectId);
    const first = (row.items || [])[0] || {};
    out.set(row.projectId, {
      kind: "confirm", pid: row.projectId, title: p?.title || row.projectId, p,
      state: `改好了 ${row.count} 处，等你确认`, tone: "confirm",
      desc: first.comment || "", descLabel: "要改的地方", btn: "看改动", params: { mode: "confirm" },
      ts: Date.parse(p?.updatedAt || "") || 0,
    });
  }
  for (const t of tasks || []) {
    const pid = t.projectId;
    if (!pid || out.has(pid) || !mine(pid)) continue;
    if (t.status === "delivered" && t.progress?.waitingFor === "user" && !t.progress?.blocked) {
      // 交付后 Agent 按意见又改出新版本时，任务单只记得第一次交付的版本：以项目最新一版为准
      const p = projectOf(projects, pid);
      const newer = p?.latestExport?.version && p.latestExport.version !== t.deliveredVersion ? p.latestExport : null;
      const v = newer?.version || t.deliveredVersion;
      out.set(pid, {
        kind: "review", pid, title: p?.title || t.title, task: t, p,
        state: `${ver(v) || "新版本"}做好了，等你看`, tone: "review",
        desc: (newer ? newer.changes : t.deliveryNote) || "", descLabel: "这一版", btn: "去看片", params: {},
        ts: Date.parse(t.metrics?.deliveredAt || "") || 0,
      });
    } else if (t.progress?.blocked && ["delivered", "in_progress"].includes(t.status)) {
      out.set(pid, {
        kind: "stuck", pid, title: projectOf(projects,pid)?.title || t.title, task: t, p: projectOf(projects, pid), state: "卡住了", tone: "stuck",
        desc: t.progress.blocked.reason, descLabel: "原因", btn: "在对话里问 Agent", ts: Date.now(),
      });
    }
  }
  const taskPids = new Set((tasks || []).map((t) => t.projectId).filter(Boolean));
  for (const p of projects || []) {
    if (isBench(p) || out.has(p.projectId)) continue;
    if (p.status === "awaiting_review" && p.exportCount && !p.sentFeedbackCount && !taskPids.has(p.projectId)) {
      out.set(p.projectId, {
        kind: "review", pid: p.projectId, title: p.title || p.projectId, p,
        state: `${ver(p.latestExport?.version) || "新版本"}做好了，等你看`, tone: "review",
        desc: p.latestExport?.changes || "", descLabel: "这一版", btn: "去看片", params: {},
        ts: Date.parse(p.updatedAt || "") || 0,
      });
    } else if (["blocked", "failed"].includes(p.status)) {
      out.set(p.projectId, {
        kind: "stuck", pid: p.projectId, title: p.title || p.projectId, p, state: "卡住了", tone: "stuck",
        desc: "Agent 报告卡住了", descLabel: "原因", btn: "在对话里问 Agent", ts: Date.parse(p.updatedAt || "") || 0,
      });
    }
  }
  for (const p of projects || []) {
    if (isBench(p) || !p.draftFeedbackCount || !p.latestExport || p.status === 'approved') continue;
    const existing = out.get(p.projectId);
    if (existing && existing.kind !== 'review') continue;
    out.set(p.projectId, { ...existing, kind: 'draft', pid:p.projectId, p, title: p.title || p.projectId,
      state: '草稿待提交', tone: 'review', btn: '继续写意见', desc: '', params: {},
      ts: Date.parse(p.updatedAt || '') || 0 });
  }
  return [...out.values()].sort((a, b) => Number(b.kind === 'draft') - Number(a.kind === 'draft') || b.ts - a.ts);
}

function todoCard(it) {
  const d = it.p?.delivery || {};
  const view = it.task?.projectView || {};
  const meta = [aspectName(d.width, d.height), durText(view.durationSec),
    it.p?.exportCount > 1 && `共 ${it.p.exportCount} 版`].filter(Boolean).join("　·　");
  const hints = [it.p?.draftFeedbackCount && `${it.p.draftFeedbackCount} 条意见尚未提交`,
    view.reviewCount && `${view.reviewCount} 处需要判断`, view.placeholderVoice && "占位配音"].filter(Boolean);
  return `
    <article class="todo-card inbox-feature ${d.width > d.height ? "wide-cover" : ""}" data-todo="${escapeHtml(it.pid)}">
      <div class="todo-thumb">${thumbFor(it.p, it.task)}</div>
      <div class="todo-main">
        ${chip(it.state, it.tone)}
        <h3 class="todo-title">${userText(it.title)}</h3>
        ${meta ? `<span class="inbox-meta">${escapeHtml(meta)}</span>` : ""}
        ${it.desc ? `<p class="todo-desc"><span class="todo-desc-label">${escapeHtml(it.descLabel)}：</span>${userText(it.kind === "review" ? deliveryText(it.desc) : it.desc)}</p>` : ""}
        ${hints.length ? `<div class="inbox-hints">${hints.map((x) => `<span>${escapeHtml(x)}</span>`).join("")}</div>` : ""}
      </div>
      <button class="btn btn-primary btn-lg" type="button" data-go="${escapeHtml(it.pid)}" data-kind="${it.kind}"
        data-mode="${escapeHtml(it.params?.mode || "")}">${escapeHtml(it.btn)}</button>
    </article>`;
}

function makingCard(t) {
  const pg = t.progress || {};
  return `
    <button class="making-card" type="button" data-to-tasks="${escapeHtml(t.id)}">
      <div class="making-head">
        <b>${userText(t.title)}</b>
        ${chip(pg.label || STAGES[pg.stage || 0], "making")}
      </div>
      ${stepsHtml(pg.stage || 0)}
      <span class="making-more">看 Agent 的进展 →</span>
    </button>`;
}

function doneRow(item) {
  return `
    <article class="todo-card is-done">
      <div class="todo-thumb">${thumbFor(item.p, item.task)}</div>
      <div class="todo-main">
        ${chip(`已完成${item.v ? ` · ${ver(item.v)}` : ""}`, "done")}
        <h3 class="todo-title">${userText(item.title)}</h3>
        ${item.when ? `<p class="todo-desc">${escapeHtml(item.when)} 验收</p>` : ""}
      </div>
      <button class="btn" type="button" data-go="${escapeHtml(item.pid)}" data-kind="done">看片 / 下载</button>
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
    const sig = JSON.stringify([projects.map((p) => [p.projectId, p.status, p.title, p.coverUrl, p.archived, p.draftFeedbackCount, p.sentFeedbackCount, p.inProgressFeedbackCount, p.fixedFeedbackCount, p.boardImages, p.exportCount, (p.tags || []).join()]),
      tasksNow.map((t) => [t.id, t.projectId, t.status, (t.history || []).length, t.progress?.stage, t.progress?.label, t.progress?.inProgressFeedbackCount, t.deliveredVersion, t.deliveryNote, t.projectView]),
      (inboxNow?.projects || []).map((r) => [r.projectId, r.count])]);
    if (sig === lastSig) return;
    lastSig = sig;
    const todos = collectTodos(projects, tasksNow, inboxNow);
    const reviewLink = el.querySelector('#home-review');
    reviewLink.textContent = todos.length ? '等我处理 · ' + todos.length : '等我处理';
    const making = tasksNow.filter((t) => (["queued", "in_progress", "rejected"].includes(t.status)
      || (t.status === "delivered" && t.progress?.waitingFor === "agent")) && !t.progress?.blocked);
    const done = [
      ...tasksNow.filter((t) => t.status === "accepted" && t.projectId && !isBench(projectOf(projects, t.projectId))).map((t) => ({
        pid: t.projectId, title: projectOf(projects, t.projectId)?.title || t.title, task: t, p: projectOf(projects, t.projectId),
        v: projectOf(projects, t.projectId)?.approvedVersion || t.deliveredVersion,
        when: whenText(t.metrics?.closedAt), ts: Date.parse(t.metrics?.closedAt || "") || 0,
      })),
      ...projects.filter((p) => !isBench(p) && p.status === "approved" && !tasksNow.some((t) => t.projectId === p.projectId))
        .map((p) => ({ pid: p.projectId, title: p.title || p.projectId, p, v: p.approvedVersion || p.latestExport?.version, when: "", ts: Date.parse(p.updatedAt || "") || 0 })),
    ].sort((a, b) => b.ts - a.ts).slice(0, 5);

    const pending = making.filter(t=>t.status!=="in_progress" && !todos.some(it => it.pid === t.projectId));
    const running = making.filter(t=>t.status==="in_progress");
    const recent = projects.filter(p=>!isBench(p) && !todos.some(t=>t.pid===p.projectId) && !making.some(t=>t.projectId===p.projectId) && p.status!=="approved").slice(0,3);
    el.querySelector("#home-work").innerHTML = `
      <div class="studio-line"><h2>继续创作 ${todos.length ? `<small>${todos.length} 件等你处理</small>` : ""}</h2><button class="btn btn-sm" id="all-work">我的作品 →</button></div>
      <div class="home-cards">${todos.map(todoCard).join("")}</div>
      ${pending.map(t=>`<button class="making-card" data-to-tasks="${escapeHtml(t.id)}">${userText(projectOf(projects,t.projectId)?.title || t.title)} · ${t.status==="queued" ? "等待 AI 接手 · 查看制作指令" : t.progress?.inProgressFeedbackCount ? "AI 修改中 · 查看进度" : "等待返修 · 查看进度"} →</button>`).join("")}
      ${running.map(t=>makingCard({...t,title:projectOf(projects,t.projectId)?.title || t.title})).join("")}
      ${recent.map(p=>`<button class="making-card" data-resume="${escapeHtml(p.projectId)}">${userText(p.title || p.projectId)} · ${p.latestExport ? "继续看片" : "继续编辑"} →</button>`).join("")}
      ${done.length ? `<h3 class="sec-h">最近完成</h3>${done.map(doneRow).join("")}` : ""}
      ${!todos.length && !making.length && !done.length && !recent.length ? '<p class="empty-note">第一条视频建单后，可以在这里跟进制作、看片和下载。</p>' : ""}`;
    el.querySelector("#all-work").onclick=()=>ctx.navigate("videos");
    el.querySelectorAll("[data-resume]").forEach(b=>b.onclick=()=>ctx.navigate(projectOf(projects,b.dataset.resume)?.latestExport ? "watch" : "storyboard",b.dataset.resume));
    el.querySelectorAll("[data-go]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.dataset.go;
        if (btn.dataset.kind === "stuck") {
          const p = projectOf(projects, pid);
          sayToAgent(ctx, {
            title: "问问 Agent 卡在哪", lead: "工作台不会自己叫醒 Agent。到对话里发这句话：",
            line: `《${p?.title || pid}》卡住了，说说卡在哪、需要我做什么（${pid}）`,
          });
          return;
        }
        ctx.navigate("watch", pid, true, btn.dataset.mode ? { mode: btn.dataset.mode } : {});
      });
    });
    el.querySelectorAll("[data-to-tasks]").forEach((btn) => btn.addEventListener("click", () => ctx.navigate("tasks", null, true, { focus: btn.dataset.toTasks })));
    renderProduced(el.querySelector("#home-work"),ctx,projects,tasksNow);
    ctx.refreshBadge([projects, tasksNow, inboxNow]);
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

