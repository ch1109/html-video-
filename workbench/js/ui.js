/**
 * S15 默认页面共用的小部件：封面、状态标签、七步进度条、可复制的一句话。
 * 用户写的内容（片名、口播稿、意见原文、Agent 进展）一律包在 data-user-text 里，术语扫描会跳过它们。
 */
import { escapeHtml } from "./api.js";
import { STAGES, whenText, workTone } from "./words.js";

/** 封面：优先用设置好的封面图，没有就取成片中间某一帧。 */
export function thumbHtml({ img, video, t = 3, label = "", lazy = false } = {}) {
  if (img) return `<img src="${escapeHtml(img)}" alt="" loading="lazy">`;
  if (video) return `<video muted playsinline preload="metadata" ${lazy ? "data-src" : "src"}="${escapeHtml(video)}#t=${Number(t) || 3}" aria-hidden="true"></video>`;
  return `<span class="thumb-empty">${escapeHtml(label || "还没有画面")}</span>`;
}

/** 不是成片的画面要标明来源，免得把草图当成片。 */
const SOURCE = { frames: "分镜图", draft: "草稿图", sample: "小样" };
export function sourceTag(ws, stale = false) {
  const name = SOURCE[ws?.latest?.kind];
  return name ? `<span class="thumb-src">${stale ? "旧脚本" : ""}${name}</span>` : "";
}

/** 作品封面：有成片用成片，没有就用最近的分镜图或草稿图，并标明来源。 */
export function workThumb(p, opts = {}) {
  const video = p.latestExport?.url;
  const board = p.boardImages?.[0];
  const drawn = video ? "" : board?.url || p.previewUrl;
  const none = p.workState.latest.kind === "none" ? "还没有画面" : "还没有成片";
  return thumbHtml({ img: p.coverUrl || drawn, video, label: none, ...opts }) + sourceTag(p.workState, !video && board?.stale);
}

export function chip(text, tone = "making") {
  return `<span class="state-chip tone-${escapeHtml(tone)}">${escapeHtml(text)}</span>`;
}

export function userText(text, tag = "span", cls = "") {
  return `<${tag} data-user-text${cls ? ` class="${cls}"` : ""}>${escapeHtml(text || "")}</${tag}>`;
}

/** 七步进度条：stage 0–6；waiting=第 5 步等用户（红色），done=全部完成。 */
export function stepsHtml(stage, { done = false, cancelled = false } = {}) {
  if (cancelled) return "";
  return `<ol class="steps7" aria-label="进度：${escapeHtml(STAGES[stage] || "")}">${STAGES.map((name, i) => {
    let cls = "";
    if (done || i < stage) cls = "ok";
    else if (i === stage) cls = stage === 5 ? "wait" : "now";
    return `<li class="${cls}"${i === stage && !done ? ' aria-current="step"' : ""}>${name}</li>`;
  }).join("")}</ol>`;
}

/** 弹出一句可复制的话（发到对话里）。工作台不会自己叫醒 Agent（ADR-013）。 */
export function sayToAgent(ctx, { title, lead, line, after = "" }) {
  ctx.openModal(title, `
    <div class="say">
      <p class="say-lead">${escapeHtml(lead)}</p>
      <div class="say-line"><code data-user-text id="say-text">${escapeHtml(line)}</code>
        <button class="btn btn-primary btn-sm" id="say-copy" type="button">复制</button></div>
      ${after ? `<p class="say-after">${escapeHtml(after)}</p>` : ""}
      <div class="say-foot"><button class="btn" type="button" id="say-ok">知道了</button></div>
    </div>`);
  document.getElementById("say-copy")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(line);
      ctx.toast("已复制，去对话里粘贴发送");
    } catch {
      const r = document.createRange();
      r.selectNodeContents(document.getElementById("say-text"));
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      ctx.toast("已选中，按 ⌘C 复制");
    }
  });
  document.getElementById("say-ok")?.addEventListener("click", () => ctx.closeModal());
}

export const workChip = (ws) => chip(ws?.label || "制作中", workTone(ws));

/** 作品的主操作：跳转，或弹出一句可复制给 Agent 的话。 */
export function workButton(ws, cls = "") {
  if (!ws?.primary) return "";
  return `<button class="btn ${ws.actor === "user" ? "btn-primary" : ""} ${cls}" type="button" data-work>${escapeHtml(ws.primary.label)}</button>`;
}

/** 最近一次活动；轮到 Agent 又很久没动静时提示，并给出续接话。 */
export function activityHtml(ws) {
  const a = ws?.activity;
  if (!a) return "";
  const extra = a.quiet && !ws.primary?.say ? ' <button type="button" class="wz-link" data-work-say>复制续接话</button>' : "";
  return `<p class="work-activity${a.quiet ? " is-quiet" : ""}">最近：${escapeHtml(whenText(a.at))} ${userText(a.text)}${a.quiet ? `<br>${escapeHtml(a.hint)}${extra}` : ""}</p>`;
}

/** 绑定上面两种按钮。stop：按钮放在可点的卡片里时不触发卡片自己的跳转。 */
export function bindWork(host, ctx, ws, { from = "" } = {}) {
  const say = (line) => sayToAgent(ctx, { title: "把这句话发给 Agent", lead: "工作台不会自己叫醒 Agent。复制下面这句话，发到当前项目的 AI 对话里：", line });
  const main = host.querySelector("[data-work]");
  if (main) main.onclick = () => {
    if (ws.primary.say) return say(ws.primary.say);
    const [path, query = ""] = ws.primary.href.slice(1).split("?");
    const [route, pid = ""] = path.split("/");
    ctx.navigate(route, pid ? decodeURIComponent(pid) : null, true, { ...(from && route === "watch" ? { from } : {}), ...Object.fromEntries(new URLSearchParams(query)) });
  };
  const resume = host.querySelector("[data-work-say]");
  if (resume) resume.onclick = () => say(ws.activity.say);
}

/** 系统样片 / 开发测试片（标签判断，与 tools/workbench_ledger.py BENCH_TAG_RE 一致）。 */
export function isSampleTagged(p) {
  const tags = Array.isArray(p?.tags) ? p.tags : [];
  return tags.some((t) => /标杆|测试|样例/.test(t));
}

/** 不算「你的视频」的：样片、测试片和你归档收起来的。 */
export function isBench(p) {
  return Boolean(p?.archived) || isSampleTagged(p);
}

/** 视频下拉：进行中的在前，已归档的收进「已归档」分组；只显示片名，编号放悬停提示。 */
export function projectOptions(projects, pid) {
  const opt = (p) => `<option value="${escapeHtml(p.projectId)}" ${p.projectId === pid ? "selected" : ""} title="${escapeHtml(p.projectId)}">${escapeHtml(p.title || p.projectId)}</option>`;
  const live = projects.filter((p) => !p.archived);
  const arch = projects.filter((p) => p.archived);
  return `${live.map(opt).join("")}${arch.length ? `<optgroup label="已归档">${arch.map(opt).join("")}</optgroup>` : ""}`;
}
