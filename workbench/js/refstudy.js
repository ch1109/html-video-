/**
 * S14-T3.3：参考学习台。每一条拆解（范例 / 参考片镜头）都绑在原片的时间段上：点一下循环播放那一段，
 * 勾选只借用哪几个维度，交给 Agent 用在自己的片子里。原片只在本机播放，授权仅学习。
 */
import { api, escapeHtml } from "./api.js";

const DIMENSIONS = [
  ["rhythm", "出字节奏", "字什么时候出、停多久、怎么退"],
  ["color", "配色", "底色、强调色和它们的比例"],
  ["layout", "构图", "主体、文字、留白的位置"],
  ["transition", "转场", "两镜之间怎么接"],
  ["pace", "镜头时长", "每镜多长、快慢怎么排"],
];
const fmt = (s) => {
  const v = Math.max(0, Number(s) || 0);
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${(v % 60).toFixed(1).padStart(4, "0")}`;
};

function itemsOf(refs, examples) {
  const out = examples.filter((ex) => ex.videoUrl && ex.timeRange).map((ex) => ({
    key: ex.id, kind: "example", title: `${ex.id} · ${ex.displayMode || ""}`, label: MODE_NAMES[ex.displayMode] || "范例片段", videoUrl: ex.videoUrl,
    startSec: Number(ex.timeRange.startSec) || 0, endSec: Number(ex.timeRange.endSec) || 0,
    reason: ex.visualReason || "", applicability: ex.applicability || "", counter: ex.counterexample || "",
    source: ex.referenceRef || "", studyOnly: String(ex.referenceRef || "").startsWith("references/"),
  }));
  for (const r of refs) {
    if (!r.videoUrl) continue;
    for (const sh of r.shots || []) {
      out.push({
        key: `${r.id}#${sh.i}`, kind: "shot", title: `${r.id} 第 ${Number(sh.i) + 1} 镜`, label: `第 ${Number(sh.i) + 1} 个镜头`, videoUrl: r.videoUrl,
        startSec: Number(sh.startSec) || 0, endSec: Number(sh.endSec) || 0, thumb: sh.keyframeUrl,
        reason: sh.text ? `口播：${sh.text}` : "", source: `references/${r.id}`, studyOnly: true,
      });
    }
  }
  return out;
}

/** 范例的展示方式（displayMode）→ 用户看得懂的名字；没收录的统称「范例片段」。 */
const MODE_NAMES = {
  "title-hook": "开场标题", "person-card": "人物介绍", "chart-comparison": "图表对比", "evidence-to-number": "证据到数字",
  "graph-anchor": "图表锚点", "hybrid-broll-frame": "实拍画中画", "editorial-callout": "要点批注", motion: "动效手法",
};

export function renderRefStudyHtml(refs, examples) {
  const items = itemsOf(refs, examples);
  const exs = items.filter((x) => x.kind === "example");
  const shots = items.filter((x) => x.kind === "shot");
  return `
    <div class="rs">
      <p class="rc-lead">点任意一条，左边循环播放它在原片里的那一段；勾选只借用哪几个维度，交给 Agent 用到你的片子里。参考片原片只在本机播放，仅供学习，不复用画面、真人、物件和角标。</p>
      ${refs.filter((r) => (r.palette || []).length).map((r) => `
        <div class="ref-palette" aria-label="${escapeHtml(r.id)} 关键帧主色候选">
          <span class="ref-palette-label" title="${escapeHtml(r.id)}">这部参考片的主要颜色（自动取的，仅供参考）</span>
          ${r.palette.filter((c) => /^#[0-9a-fA-F]{6}$/.test(c.hex)).map((c) => `
            <span class="ref-swatch" title="${escapeHtml(c.hex)} · 出现于 ${Math.round((c.share || 0) * 100)}% 关键帧">
              <span class="ref-swatch-chip" style="background:${c.hex}"></span>
              <span class="mono">${escapeHtml(c.hex)}</span>
            </span>`).join("")}
        </div>`).join("")}
      <div class="rs-grid">
        <section class="rs-player panel panel-tight" aria-label="原片">
          <video id="rs-video" playsinline controls preload="metadata"></video>
          <div class="rs-now" id="rs-now" aria-live="polite">选一条开始</div>
          <div class="rs-detail" id="rs-detail"></div>
          <fieldset class="rs-borrow" id="rs-borrow" disabled>
            <legend>只借用</legend>
            ${DIMENSIONS.map(([k, label, hint]) => `<label title="${escapeHtml(hint)}"><input type="checkbox" value="${k}" ${k === "rhythm" ? "checked" : ""}> ${label}</label>`).join("")}
            <div class="rs-borrow-row">
              <label class="visually-hidden" for="rs-proj">用到哪个视频</label>
              <select class="select" id="rs-proj"></select>
              <button type="button" class="btn btn-sm btn-primary" id="rs-send">交给 Agent</button>
            </div>
            <p class="rs-hint">会在那个视频里记一条意见，写明借原片哪一段的哪几样、哪些不借；Agent 按意见改，改完你在看片页对照确认。</p>
          </fieldset>
        </section>
        <section class="rs-list panel panel-tight" aria-label="拆解条目">
          <h3 class="section-title">审美范例（${exs.length}）</h3>
          <div class="rs-items">
            ${exs.map((x) => `
              <button type="button" class="rs-item" data-rs-key="${escapeHtml(x.key)}">
                <span class="rs-item-head"><strong title="${escapeHtml(x.title)}">${escapeHtml(x.label)}</strong><span class="mono">${fmt(x.startSec)}–${fmt(x.endSec)}</span></span>
                <span class="rs-item-text">${escapeHtml(x.reason)}</span>
              </button>`).join("")}
          </div>
          ${shots.length ? `
            <h3 class="section-title" style="margin-top:14px">参考片逐镜（${shots.length}）</h3>
            <div class="rs-items rs-shots">
              ${shots.map((x) => `
                <button type="button" class="rs-item rs-item--shot" data-rs-key="${escapeHtml(x.key)}">
                  ${x.thumb ? `<img src="${escapeHtml(x.thumb)}" alt="" loading="lazy">` : ""}
                  <span><span class="rs-item-head"><strong title="${escapeHtml(x.title)}">${escapeHtml(x.label)}</strong><span class="mono">${fmt(x.startSec)}–${fmt(x.endSec)}</span></span>
                  <span class="rs-item-text">${escapeHtml(x.reason)}</span></span>
                </button>`).join("")}
            </div>` : ""}
        </section>
      </div>
    </div>`;
}

export async function bindRefStudy(host, ctx, refs, examples) {
  const items = itemsOf(refs, examples);
  const video = host.querySelector("#rs-video");
  const now = host.querySelector("#rs-now");
  const detail = host.querySelector("#rs-detail");
  const borrow = host.querySelector("#rs-borrow");
  const projSel = host.querySelector("#rs-proj");
  if (!video) return;
  let cur = null;

  video.addEventListener("timeupdate", () => {
    if (!cur || video.paused) return;
    const end = Math.min(cur.endSec, cur.startSec + 30); // 很长的范例只循环开头 30 秒
    if (video.currentTime >= end || video.currentTime < cur.startSec - 0.5) video.currentTime = cur.startSec;
  });

  function select(key) {
    cur = items.find((x) => x.key === key);
    if (!cur) return;
    host.querySelectorAll("[data-rs-key]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.rsKey === key)));
    const src = new URL(cur.videoUrl, location.href).href;
    const go = () => { video.currentTime = cur.startSec; video.play().catch(() => {}); };
    if (video.src !== src) {
      video.src = cur.videoUrl;
      video.addEventListener("loadedmetadata", go, { once: true });
    } else go();
    const long = cur.endSec - cur.startSec > 30;
    now.textContent = `${cur.label} · 循环 ${fmt(cur.startSec)}–${fmt(long ? cur.startSec + 30 : cur.endSec)}${long ? "（只循环开头 30 秒）" : ""}${cur.studyOnly ? " · 仅学习" : ""}`;
    detail.innerHTML = `
      ${cur.reason ? `<p>${escapeHtml(cur.reason)}</p>` : ""}
      ${cur.applicability ? `<p><strong>适用：</strong>${escapeHtml(cur.applicability)}</p>` : ""}
      ${cur.counter ? `<p><strong>反例：</strong>${escapeHtml(cur.counter)}</p>` : ""}`;
    borrow.disabled = false;
  }

  host.querySelectorAll("[data-rs-key]").forEach((b) => b.addEventListener("click", () => select(b.dataset.rsKey)));

  const list = (await api.listProjects().catch(() => ({ projects: [] }))).projects || [];
  const writable = list.filter((p) => !p.archived && !p.inferred && p.status !== "approved");
  projSel.innerHTML = writable.length
    ? writable.map((p) => `<option value="${escapeHtml(p.projectId)}" ${p.projectId === ctx.state.activeProjectId ? "selected" : ""}>${escapeHtml(p.title || p.projectId)}</option>`).join("")
    : `<option value="">没有能改的视频</option>`;

  host.querySelector("#rs-send")?.addEventListener("click", async (e) => {
    if (!cur || !projSel.value) return;
    const dims = [...borrow.querySelectorAll("input[type=checkbox]:checked")].map((c) => DIMENSIONS.find((d) => d[0] === c.value));
    if (!dims.length) { ctx.toast("至少勾一个要借用的维度", true); return; }
    const others = DIMENSIONS.filter((d) => !dims.includes(d)).map((d) => d[1]);
    const comment = `参考 ${cur.title}（${cur.source}，${fmt(cur.startSec)}–${fmt(cur.endSec)}）只借用：${dims.map((d) => `${d[1]}（${d[2]}）`).join("、")}。`
      + `${others.length ? `不借：${others.join("、")}。` : ""}`
      + `${cur.studyOnly ? "原片仅供学习：不得复用其画面、真人、物件和角标，只迁移手法。" : ""}`
      + `${cur.reason && cur.kind === "example" ? `范例原文（只取与所借维度相关的部分）：${cur.reason}` : ""}`;
    const btn = e.currentTarget; // await 之后 currentTarget 会变成 null
    btn.disabled = true;
    try {
      const out = await api.addFeedback(projSel.value, {
        timeSec: 0, fps: 30, frame: 0, category: dims.some((d) => d[0] === "color") ? "质感" : "动效",
        severity: "suggest", attribution: "expression", comment,
      });
      ctx.toast(`已记到「${projSel.selectedOptions[0]?.textContent || projSel.value}」的意见里，复制修订指令给 Agent 即可`);
    } catch (err) {
      ctx.toast(err.message || "记批注失败", true);
    } finally {
      btn.disabled = false;
    }
  });
}
