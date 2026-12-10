/**
 * S11-R1 任务视图：用户在这里下发视频任务、上传素材，并跟进状态。
 * 平台不拉起 Agent（ADR-013）：建单后在 Agent 会话里说「做下一个任务」，Agent 用 task.next 取单。
 * 已交付的任务跳到审片页，批准成片时同时验收任务；退回与取消都要写原因。
 */
import { api, escapeHtml } from "./api.js";

const STATUS = {
  queued: { text: "待办", dot: "" },
  in_progress: { text: "Agent 在做", dot: "dot-warn is-pulsing" },
  delivered: { text: "已交付，待你验收", dot: "dot-warn" },
  accepted: { text: "已验收", dot: "dot-pass" },
  rejected: { text: "已退回，待重做", dot: "dot-fail" },
  cancelled: { text: "已取消", dot: "" },
};
const ORDER = ["delivered", "in_progress", "rejected", "queued", "accepted", "cancelled"];

function fmtTime(s) {
  return s ? String(s).replace("T", " ").slice(5, 16) : "—";
}

function spanMinutes(a, b) {
  if (!a || !b) return null;
  const m = Math.round((new Date(b) - new Date(a)) / 60000);
  return Number.isFinite(m) && m >= 0 ? m : null;
}

const FIRST = { storyboard: "先看分镜", sample: "先做小样", full: "完整初稿" };

function firstLabel(t) {
  if (t.firstDeliverable === "sample") {
    const r = t.sampleRange || { minSec: 20, maxSec: 30 };
    return `先做 ${r.minSec}–${r.maxSec} 秒小样`;
  }
  return FIRST[t.firstDeliverable] || "完整初稿";
}

/** S14-T4.1：执行者现在在哪。平台不拉起 Agent，所以未领取时给一条可复制的指令。 */
function executorHtml(t) {
  const v = t.projectView || {};
  if (["queued", "rejected"].includes(t.status)) {
    const cmd = `做任务 ${t.id}`;
    return `
      <div class="task-exec task-exec--wait">
        <span class="task-exec-lead">${t.status === "rejected" ? "已退回，等 Agent 重做" : "等待 Agent 接手"}</span>
        <span class="task-exec-sub">在 Agent 会话里发这句：</span>
        <code class="task-cmd">${escapeHtml(cmd)}</code>
        <button type="button" class="btn btn-xs" data-act="copy-cmd" data-cmd="${escapeHtml(cmd)}" aria-label="复制指令：${escapeHtml(cmd)}">复制</button>
      </div>`;
  }
  if (t.status === "in_progress") {
    return `
      <div class="task-exec">
        <span class="status-dot dot-warn is-pulsing" aria-hidden="true"></span>
        <span class="task-exec-lead">Agent 在做：${escapeHtml(v.step?.label || "已认领")}</span>
        ${v.step?.detail ? `<span class="task-exec-sub">${escapeHtml(v.step.detail)}</span>` : ""}
      </div>`;
  }
  return "";
}

function taskCard(t) {
  const st = STATUS[t.status] || { text: t.status, dot: "" };
  const d = t.delivery || {};
  const v = t.projectView || {};
  const style = t.style?.styleRef ? (t.styleName || t.style.styleRef) : (t.style?.reference ? `参考：${t.style.reference}` : "风格未指定");
  const m = t.metrics || {};
  const took = spanMinutes(m.claimedAt, m.deliveredAt);
  const mats = (t.materials || []).length;
  const name = escapeHtml(t.title || t.id);
  const ver = t.deliveredVersion || v.latestVersion;
  const isSample = t.firstDeliverable === "sample";
  const actions = [];
  if (t.projectId && ver && ["delivered", "accepted", "rejected", "in_progress"].includes(t.status)) {
    const what = `${ver}${v.durationSec ? ` · ${Math.round(v.durationSec)} 秒` : ""}${isSample ? "小样" : ""}`;
    actions.push(`<button class="btn btn-primary btn-sm" data-act="review" data-pid="${escapeHtml(t.projectId)}" aria-label="审看：${name}">审看 ${escapeHtml(what)}${t.status === "delivered" ? "并验收" : ""}</button>`);
    if (v.placeholderVoice) actions.push(`<span class="tag tag-warn" title="正式发布前要换真人配音并重新对齐">占位配音</span>`);
  }
  if (t.status === "delivered") actions.push(`<button class="btn btn-ghost btn-sm" data-act="reject" aria-label="退回重做：${name}">退回重做</button>`);
  const manage = ["queued", "in_progress", "delivered", "rejected"].includes(t.status) ? `
    <label class="btn btn-ghost btn-xs task-upload">上传素材<input class="sr-only" type="file" multiple data-act="upload" aria-label="为任务「${name}」上传素材"></label>
    <button class="btn btn-ghost btn-xs" data-act="cancel" aria-label="取消任务：${name}">取消任务</button>` : "";
  return `
    <article class="panel panel-tight task-card ${v.previewUrl ? "has-cover" : ""}" data-task="${escapeHtml(t.id)}">
      ${v.previewUrl ? `<button type="button" class="task-cover" data-act="review" data-pid="${escapeHtml(t.projectId)}" aria-label="审看封面：${name}"><img src="${escapeHtml(v.previewUrl)}" alt="" loading="lazy"></button>` : ""}
      <div class="task-main">
        <div class="section-head">
          <div>
            <h3 class="section-title">${name}</h3>
            <div class="section-sub">${escapeHtml(firstLabel(t))} · ${escapeHtml(d.aspect || "9:16")}${d.targetSec ? ` · 目标 ${escapeHtml(String(d.targetSec))} 秒` : ""} · ${escapeHtml(style)}</div>
          </div>
          <span class="status-pill"><span class="status-dot ${st.dot}"></span>${escapeHtml(st.text)}</span>
        </div>
        ${executorHtml(t)}
        ${actions.length ? `<div class="task-actions">${actions.join("")}</div>` : ""}
        <details class="task-more">
          <summary>脚本与交付说明</summary>
          ${t.deliveryNote ? `<p class="task-note"><strong>Agent 交付说明：</strong>${escapeHtml(t.deliveryNote)}</p>` : ""}
          ${t.brief ? `<p class="task-brief">${escapeHtml(t.brief)}</p>` : ""}
          <div class="tag-row">
            <span class="tag mono">${escapeHtml(t.id)}</span>
            <span class="tag">${t.source === "chat" ? "对话下达" : "工作台建单"} · ${escapeHtml(fmtTime(t.createdAt))}</span>
            <span class="tag">配音：${t.voice === "user-audio" ? "我提供" : t.voice === "none" ? "无" : "占位"}</span>
            <span class="tag">素材 ${mats} 个</span>
            ${t.purpose ? `<span class="tag">${escapeHtml(t.purpose)}</span>` : ""}
            ${t.projectId ? `<span class="tag mono">${escapeHtml(t.projectId)}</span>` : ""}
            ${t.deliveredVersion ? `<span class="tag mono">交付 ${escapeHtml(t.deliveredVersion)} · 第 ${m.rounds || 1} 轮${took !== null ? ` · 用时 ${took} 分钟` : ""}</span>` : ""}
          </div>
          ${manage ? `<div class="task-actions">${manage}</div>` : ""}
        </details>
      </div>
    </article>`;
}

function newTaskForm(styles) {
  return `
    <form id="task-form" class="panel task-form" aria-label="新建任务">
      <div class="section-head">
        <h2 class="section-title">下发新任务</h2>
        <span class="section-sub">建好后在 Agent 会话里发「做任务 任务号」</span>
      </div>
      <div class="field">
        <label class="field-label" for="tf-title">标题</label>
        <input class="input" id="tf-title" name="title" maxlength="120" placeholder="例如：名义税率对比 · 竖屏短片">
      </div>
      <div class="field">
        <label class="field-label" for="tf-brief">脚本或需求</label>
        <textarea class="textarea" id="tf-brief" name="brief" rows="5" placeholder="贴上口播脚本，或写清楚想要什么"></textarea>
      </div>
      <div class="form-grid-3">
        <div class="field">
          <label class="field-label" for="tf-aspect">画幅</label>
          <select class="select" id="tf-aspect" name="aspect">
            <option value="9:16">9:16 竖屏</option><option value="16:9">16:9 横屏</option>
            <option value="1:1">1:1 方屏</option><option value="4:5">4:5</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="tf-sec">目标时长（秒）</label>
          <input class="input mono" id="tf-sec" name="targetSec" type="number" min="1" max="3600" placeholder="可不填">
        </div>
        <div class="field">
          <label class="field-label" for="tf-voice">配音</label>
          <select class="select" id="tf-voice" name="voice">
            <option value="placeholder">先用占位配音</option><option value="user-audio">我会提供音频</option>
            <option value="none">不要配音</option>
          </select>
        </div>
      </div>
      <div class="form-grid-2">
        <div class="field">
          <label class="field-label" for="tf-style">风格</label>
          <select class="select" id="tf-style" name="styleRef">
            <option value="">不指定（Agent 按内容建议）</option>
            ${styles.map((s) => `<option value="${escapeHtml(s.ref)}">${escapeHtml(s.displayName || s.id)} · ${escapeHtml(s.ref)}${s.locked ? "（已批准）" : "（候选）"}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="tf-purpose">用途 / 平台</label>
          <input class="input" id="tf-purpose" name="purpose" maxlength="200" placeholder="例如：抖音口播、发布会开场">
        </div>
      </div>
      <div class="field">
        <label class="field-label" for="tf-files">素材（可多选，存到 inbox/任务号/）</label>
        <input class="input" id="tf-files" type="file" multiple>
      </div>
      <div class="field">
        <label class="field-label" for="tf-notes">备注</label>
        <input class="input" id="tf-notes" name="notes" maxlength="4000" placeholder="参考、禁忌、截止时间等">
      </div>
      <div id="tf-err" class="error-banner" role="alert" hidden></div>
      <fieldset class="task-first">
        <legend class="field-label">第一步交付什么</legend>
        <div class="field task-sample">
          <label class="field-label" for="tf-sample">小样时长（秒）<span class="field-hint">只用于「先做小样」，Agent 挑最能代表风格的一段做完整</span></label>
          <input class="input mono" id="tf-sample" name="sampleRange" value="20-30" maxlength="20">
        </div>
        <div class="task-first-btns">
          <button class="btn" type="submit" name="firstDeliverable" value="storyboard" data-go>先看分镜</button>
          <button class="btn btn-primary" type="submit" name="firstDeliverable" value="sample" data-go>先做小样</button>
          <button class="btn" type="submit" name="firstDeliverable" value="full" data-go>做完整初稿</button>
        </div>
      </fieldset>
    </form>`;
}

async function uploadAll(taskId, files) {
  for (const f of files) {
    const fd = new FormData();
    fd.append("file", f, f.name);
    await api.uploadTaskMaterial(taskId, fd);
  }
}

function askReason(ctx, title, lead) {
  return new Promise((resolve) => {
    ctx.openModal(title, `
      <form id="task-reason-form" class="agent-modal">
        <p class="agent-lead">${escapeHtml(lead)}</p>
        <div class="field">
          <label class="field-label" for="task-reason">原因（必填）</label>
          <textarea class="textarea" id="task-reason" rows="3" required></textarea>
        </div>
        <div class="agent-foot"><button class="btn btn-primary" type="submit">确定</button></div>
      </form>`);
    const form = document.getElementById("task-reason-form");
    document.getElementById("task-reason").focus();
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = document.getElementById("task-reason").value.trim();
      if (!v) return;
      ctx.closeModal();
      resolve(v);
    });
  });
}

export async function renderTasksView(el, ctx) {
  el.innerHTML = `<div class="loading-state">正在读取任务单…</div>`;
  const [tasksRes, stylesRes] = await Promise.all([api.listTasks(), api.listStyles().catch(() => ({ styles: [] }))]);
  const list = [...(tasksRes.tasks || [])].sort((a, b) =>
    ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || String(b.createdAt).localeCompare(String(a.createdAt)));
  const styleNames = Object.fromEntries((stylesRes.styles || []).map((x) => [x.ref, x.displayName]));
  list.forEach((t) => { if (t.style?.styleRef) t.styleName = styleNames[t.style.styleRef] ? `${styleNames[t.style.styleRef]}（${t.style.styleRef}）` : null; });
  const open = list.filter((t) => !["accepted", "cancelled"].includes(t.status));
  const closed = list.filter((t) => ["accepted", "cancelled"].includes(t.status));

  el.innerHTML = `
    <div class="tasks-layout">
      ${newTaskForm(stylesRes.styles || [])}
      <section class="tasks-list" aria-label="任务列表">
        <div class="section-head"><h2 class="section-title">进行中（${open.length}）</h2></div>
        ${open.length ? open.map(taskCard).join("") : `<div class="empty-state">还没有进行中的任务。左边填一张，然后在 Agent 会话里说「做下一个任务」。</div>`}
        ${closed.length ? `<details class="tasks-closed"><summary class="section-title">已结束（${closed.length}）</summary>${closed.map(taskCard).join("")}</details>` : ""}
      </section>
    </div>`;

  const form = document.getElementById("task-form");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = document.getElementById("tf-err");
    const goBtns = [...form.querySelectorAll("[data-go]")];
    err.hidden = true;
    const fdata = new FormData(form, e.submitter);
    const payload = Object.fromEntries([...fdata.entries()].filter(([, v]) => typeof v === "string" && v.trim() !== ""));
    if (payload.targetSec) payload.targetSec = Number(payload.targetSec);
    if (payload.firstDeliverable !== "sample") delete payload.sampleRange;
    goBtns.forEach((b) => { b.disabled = true; });
    try {
      const t = await api.createTask(payload);
      const files = document.getElementById("tf-files").files;
      if (files.length) await uploadAll(t.id, files);
      ctx.toast(`已建任务 ${t.id}（${firstLabel(t)}）${files.length ? `，上传 ${files.length} 个素材` : ""}。在 Agent 会话里发「做任务 ${t.id}」即可开工`);
      await renderTasksView(el, ctx);
    } catch (ex) {
      err.textContent = ex.message || "建任务失败";
      err.hidden = false;
      goBtns.forEach((b) => { b.disabled = false; });
    }
  });

  el.querySelectorAll(".task-card").forEach((card) => {
    const tid = card.dataset.task;
    card.querySelectorAll('[data-act="review"]').forEach((b) => b.addEventListener("click", (e) => {
      ctx.selectProject?.(e.currentTarget.dataset.pid);
      ctx.navigate("review", e.currentTarget.dataset.pid);
    }));
    card.querySelector('[data-act="copy-cmd"]')?.addEventListener("click", async (e) => {
      const cmd = e.currentTarget.dataset.cmd;
      try {
        await navigator.clipboard.writeText(cmd);
        ctx.toast(`已复制「${cmd}」，粘到 Agent 会话里`);
      } catch {
        ctx.toast(`复制失败，请手动复制：${cmd}`, true);
      }
    });
    card.querySelector('[data-act="upload"]')?.addEventListener("change", async (e) => {
      const files = e.currentTarget.files;
      if (!files.length) return;
      try {
        await uploadAll(tid, files);
        ctx.toast(`已上传 ${files.length} 个素材到 inbox/${tid}/`);
        await renderTasksView(el, ctx);
      } catch (ex) {
        ctx.toast(ex.message || "上传失败", true);
      }
    });
    const review = async (to, title, lead) => {
      const note = await askReason(ctx, title, lead);
      try {
        await api.reviewTask(tid, { to, note });
        ctx.toast(to === "rejected" ? "已退回，Agent 下次「做下一个任务」会先重做它" : "任务已取消");
        await renderTasksView(el, ctx);
      } catch (ex) {
        ctx.toast(ex.message || "操作失败", true);
      }
    };
    card.querySelector('[data-act="reject"]')?.addEventListener("click", () =>
      review("rejected", "退回重做", "写清楚哪里不满意，Agent 重做时会看到。"));
    card.querySelector('[data-act="cancel"]')?.addEventListener("click", () =>
      review("cancelled", "取消任务", "取消后任务不再出现在待办里。"));
  });
}
