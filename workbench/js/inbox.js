/**
 * S15「待我处理」（默认首页）：只列需要你动手的事，每件事一个按钮；下面是 Agent 正在做的、最近完成的。
 * 数据全部来自已有接口：/api/projects、/api/tasks（带 progress）、/api/inbox（Agent 改好待确认的意见）。
 */
import { api, escapeHtml } from "./api.js";
import { chip, isBench, sayToAgent, stepsHtml, thumbHtml, userText } from "./ui.js";
import { STAGES, ver, whenText } from "./words.js";

function projectOf(projects, pid) {
  return (projects || []).find((p) => p.projectId === pid) || null;
}

function thumbFor(p, t) {
  const img = t?.projectView?.previewUrl;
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
    if (!pid || out.has(pid)) continue;
    if (t.status === "delivered" && t.progress?.waitingFor === "user") {
      // 交付后 Agent 按意见又改出新版本时，任务单只记得第一次交付的版本：以项目最新一版为准
      const p = projectOf(projects, pid);
      const newer = p?.latestExport?.version && p.latestExport.version !== t.deliveredVersion ? p.latestExport : null;
      const v = newer?.version || t.deliveredVersion;
      out.set(pid, {
        kind: "review", pid, title: t.title, task: t, p,
        state: `${ver(v) || "新版本"}做好了，等你看`, tone: "review",
        desc: (newer ? newer.changes : t.deliveryNote) || "", descLabel: "这一版", btn: "去看片", params: {},
        ts: Date.parse(t.metrics?.deliveredAt || "") || 0,
      });
    } else if (t.progress?.blocked && t.status === "in_progress") {
      out.set(pid, {
        kind: "stuck", pid, title: t.title, task: t, p: projectOf(projects, pid), state: "卡住了", tone: "stuck",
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
  return [...out.values()].sort((a, b) => b.ts - a.ts);
}

function todoCard(it) {
  return `
    <article class="todo-card" data-todo="${escapeHtml(it.pid)}">
      <div class="todo-thumb">${thumbFor(it.p, it.task)}</div>
      <div class="todo-main">
        ${chip(it.state, it.tone)}
        <h3 class="todo-title">${userText(it.title)}</h3>
        ${it.desc ? `<p class="todo-desc"><span class="todo-desc-label">${escapeHtml(it.descLabel)}：</span>${userText(it.desc)}</p>` : ""}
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

export async function renderInboxView(el, ctx) {
  let projects = ctx.state.projectsCache || [];
  const fetchAll = async () => {
    const [p, t, i] = await Promise.all([api.listProjects(), api.listTasks(), api.inbox()]);
    projects = p.projects || [];
    ctx.state.projectsCache = projects;
    return [t.tasks || [], i];
  };
  const [tasks, inbox] = await fetchAll();

  let lastSig = "";
  function draw(tasksNow, inboxNow) {
    // 轮询拿到的数据没变就不重画（避免封面视频反复重载闪烁）
    const sig = JSON.stringify([projects.map((p) => [p.projectId, p.status, p.sentFeedbackCount, p.fixedFeedbackCount, p.exportCount, (p.tags || []).join()]),
      tasksNow.map((t) => [t.id, t.status, (t.history || []).length, t.progress?.stage, t.progress?.label]),
      (inboxNow?.projects || []).map((r) => [r.projectId, r.count])]);
    if (sig === lastSig) return;
    lastSig = sig;
    const todos = collectTodos(projects, tasksNow, inboxNow);
    const making = tasksNow.filter((t) => (["queued", "in_progress", "rejected"].includes(t.status)
      || (t.status === "delivered" && t.progress?.waitingFor === "agent")) && !t.progress?.blocked);
    const done = [
      ...tasksNow.filter((t) => t.status === "accepted" && t.projectId).map((t) => ({
        pid: t.projectId, title: t.title, task: t, p: projectOf(projects, t.projectId),
        v: projectOf(projects, t.projectId)?.approvedVersion || t.deliveredVersion,
        when: whenText(t.metrics?.closedAt), ts: Date.parse(t.metrics?.closedAt || "") || 0,
      })),
      ...projects.filter((p) => !isBench(p) && p.status === "approved" && !tasksNow.some((t) => t.projectId === p.projectId))
        .map((p) => ({ pid: p.projectId, title: p.title || p.projectId, p, v: p.approvedVersion || p.latestExport?.version, when: "", ts: Date.parse(p.updatedAt || "") || 0 })),
    ].sort((a, b) => b.ts - a.ts).slice(0, 5);

    el.innerHTML = `
      <div class="page-narrow">
        <header class="page-head">
          <h2 class="page-h">${todos.length ? `有 ${todos.length} 件事等你` : "暂时没有要你处理的事"}</h2>
          <p class="page-lede">每件事只有一个按钮：点它就是现在该做的那一步。</p>
        </header>
        <section aria-label="等你处理">
          ${todos.map(todoCard).join("") || `<div class="empty-note">都处理完了。要做新视频，直接在 Claude 对话里跟 Agent 说。</div>`}
        </section>
        <section aria-label="Agent 正在做">
          <h3 class="sec-h">Agent 正在做 <small>不用你操作，做好了会出现在上面</small></h3>
          ${making.map(makingCard).join("") || `<div class="empty-note">现在没有在做的任务。</div>`}
        </section>
        <section aria-label="最近完成">
          <h3 class="sec-h">最近完成 <small>验收过的视频，随时可以重新下载</small></h3>
          ${done.map(doneRow).join("") || `<div class="empty-note">还没有验收过的视频。</div>`}
        </section>
      </div>`;

    el.querySelectorAll("[data-go]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.dataset.go;
        if (btn.dataset.kind === "stuck") {
          const p = projectOf(projects, pid);
          sayToAgent(ctx, {
            title: "问问 Agent 卡在哪", lead: "工作台不会自己叫醒 Agent。到 Claude 对话里发这句话：",
            line: `《${p?.title || pid}》卡住了，说说卡在哪、需要我做什么（${pid}）`,
          });
          return;
        }
        ctx.navigate("watch", pid, true, btn.dataset.mode ? { mode: btn.dataset.mode } : {});
      });
    });
    el.querySelectorAll("[data-to-tasks]").forEach((btn) => btn.addEventListener("click", () => ctx.navigate("tasks")));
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

