/**
 * 02 审片与对照台：暗箱播放器 + 并排同步对照 + 联系表 + 时间码批注回写 + 质检门禁明细。
 * S6-W1：批注 → 交给 Agent 修订 → 修订卡片 → 并排对照「批注跳转条」逐条确认 / 退回 / 继续修订。
 */
import { api, escapeHtml, fmtTimecode, FEEDBACK_STATUS, PENDING_STATUSES } from "./api.js";

function fmtCost(v) {
  return typeof v === "number" ? `$${v.toFixed(2)}` : "花费未知";
}

function fmtWall(sec) {
  if (typeof sec !== "number") return "";
  return sec >= 90 ? `${Math.round(sec / 60)} 分钟` : `${Math.round(sec)} 秒`;
}

let loopOn = false; // 逐条对照时循环播放批注前后 LOOP_HALF 秒
const LOOP_HALF = 1.5;
const FB_ORDER = { reopened: 0, open: 0, fixed: 1, in_progress: 2, verified: 3, ignored: 4 };

/** 审片快捷键：空格 播放/暂停，←/→ 逐帧，Shift+←/→ ±1 秒，M 在此帧记批注。输入框内不拦截。 */
function onReviewKey(e) {
  if (!location.hash.startsWith("#review")) return;
  const t = e.target;
  if (e.metaKey || e.ctrlKey || e.altKey || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) return;
  const click = (sel) => { const el = document.querySelector(sel); if (el) { e.preventDefault(); el.click(); } };
  if (e.code === "Space") click("#rv-btn-play");
  else if (e.key === "m" || e.key === "M") click("#rv-btn-mark");
  else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    if (!e.shiftKey) click(e.key === "ArrowLeft" ? "#rv-step-back" : "#rv-step-fwd");
    else {
      const v = document.querySelector("#rv-video-a") || document.querySelector("#rv-video-main");
      if (!v) return;
      e.preventDefault();
      const to = Math.max(0, v.currentTime + (e.key === "ArrowLeft" ? -1 : 1));
      document.querySelectorAll("#rv-video-a, #rv-video-b, #rv-video-main").forEach((x) => { x.currentTime = to; });
    }
  }
}
if (!window.__wbReviewKeys) {
  window.__wbReviewKeys = true;
  document.addEventListener("keydown", onReviewKey);
}

const REV_STATUS = {
  running: "修订中",
  done: "完成",
  "done-with-warnings": "完成（有提醒）",
  "needs-attention": "完成，但需要你留意",
  failed: "失败",
  cancelled: "已取消",
  interrupted: "已中断",
};

function dotCls(state) {
  if (state === "pass") return "dot-pass";
  if (state === "fail" || state === "blocked") return "dot-fail";
  if (state === "warn" || state === "warning" || state === "needs-review") return "dot-warn";
  return "";
}

export async function renderReviewView(container, ctx, seq = ctx.renderSeq) {
  const projects = ctx.state.projectsCache || [];
  if (!projects.length) {
    container.innerHTML = `<div class="panel empty-state">暂无项目，请先新建项目。</div>`;
    return;
  }

  let pid = ctx.state.activeProjectId || projects[0].projectId;
  let detail = await api.getProject(pid);
  if (seq !== ctx.renderSeq) return; // 已有更新的渲染，不再消费跳转意图、不覆盖页面
  const allCompareCandidates = [];
  for (const p of projects) {
    if (p.latestExport) {
      allCompareCandidates.push({
        label: `${p.projectId} · ${p.latestExport.version}`,
        url: p.latestExport.url,
        pid: p.projectId,
      });
    }
  }

  let stageMode = detail.exports.length ? "single" : (detail.htmlPlayerUrl ? "html" : "contacts");
  let rightTab = "feedback";
  let selectedExportIdx = Math.max(0, detail.exports.length - 1);
  let compareLeftUrl = detail.exports.length >= 2
    ? detail.exports[detail.exports.length - 2].url
    : (detail.exports[0]?.url || allCompareCandidates[0]?.url || "");
  let compareRightUrl = detail.exports.length >= 1
    ? detail.exports[detail.exports.length - 1].url
    : (allCompareCandidates[1]?.url || allCompareCandidates[0]?.url || "");
  let currentSec = 0;
  let playbackRate = 1.0;
  let showSafeZones = false;
  const selectedFb = new Set();
  let compareRev = null; // 正在逐条对照的修订报告
  let cmpIdx = 0;

  const fps = Number(detail.project?.delivery?.fps || 30);

  function latestRevision() {
    const revs = detail.revisions || [];
    return revs.length ? revs[revs.length - 1] : null;
  }

  function findRevision(revId) {
    return (detail.revisions || []).find((r) => r.id === revId) || null;
  }

  function exportByVersion(ver) {
    return (detail.exports || []).find((e) => e.version === ver) || null;
  }

  function compareItems() {
    if (!compareRev) return [];
    const byId = new Map((detail.feedback || []).map((f) => [f.id, f]));
    const results = new Map((compareRev.results || []).map((r) => [r.feedbackId, r]));
    return (compareRev.feedbackIds || [])
      .map((id) => ({ fb: byId.get(id), result: results.get(id) }))
      .filter((x) => x.fb)
      .sort((a, b) => Number(a.fb.timeSec) - Number(b.fb.timeSec));
  }

  /** 进入某次修订的逐条对照：左=修订前版本，右=修订后版本，定位到指定批注。 */
  function enterRevisionCompare(rev, fbId = null) {
    const to = exportByVersion(rev?.toVersion);
    if (!to) {
      ctx.toast("这次修订没有导出新版本，无法对照", true);
      return false;
    }
    const from = exportByVersion(rev.fromVersion);
    compareRev = rev;
    compareLeftUrl = from?.url || compareLeftUrl;
    compareRightUrl = to.url;
    stageMode = "compare";
    const items = compareItems();
    const idx = fbId ? items.findIndex((x) => x.fb.id === fbId) : items.findIndex((x) => x.fb.status === "fixed");
    cmpIdx = Math.max(0, idx);
    currentSec = Number(items[cmpIdx]?.fb.timeSec || 0);
    return true;
  }

  const intent = ctx.state.reviewIntent;
  ctx.state.reviewIntent = null;
  if (intent && intent.pid === pid) {
    const rev = (intent.revisionId && findRevision(intent.revisionId)) || latestRevision();
    if (rev) enterRevisionCompare(rev, intent.fbId || null);
  }

  function advanceCmp() {
    const items = compareItems();
    if (!items.length) return;
    cmpIdx = Math.min(cmpIdx + 1, items.length - 1);
    currentSec = Number(items[cmpIdx]?.fb.timeSec || 0);
  }

  async function reloadDetail() {
    detail = await api.getProject(pid);
    if (compareRev) compareRev = findRevision(compareRev.id) || compareRev;
  }

  function renderSafeZoneSvg() {
    if (!showSafeZones) return "";
    const del = detail.project?.delivery || {};
    const w = Number(del.width || 1080);
    const h = Number(del.height || 1920);
    const isLandscape = w > h;
    if (isLandscape) {
      return `
        <svg class="safezone-overlay" viewBox="0 0 1920 1080" preserveAspectRatio="none" aria-hidden="true">
          <rect x="96" y="54" width="1728" height="972" fill="none" stroke="rgba(200,168,107,0.55)" stroke-width="2" stroke-dasharray="10 6"/>
          <rect x="192" y="108" width="1536" height="864" fill="none" stroke="rgba(223,54,40,0.65)" stroke-width="2"/>
          <line x1="0" y1="910" x2="1920" y2="910" stroke="rgba(255,255,255,0.45)" stroke-width="1.5" stroke-dasharray="6 6"/>
          <line x1="960" y1="510" x2="960" y2="570" stroke="rgba(223,54,40,0.75)" stroke-width="1.5"/>
          <line x1="930" y1="540" x2="990" y2="540" stroke="rgba(223,54,40,0.75)" stroke-width="1.5"/>
        </svg>`;
    }
    return `
      <svg class="safezone-overlay" viewBox="0 0 1080 1920" preserveAspectRatio="none" aria-hidden="true">
        <rect x="76" y="156" width="928" height="1529" fill="none" stroke="rgba(200,168,107,0.6)" stroke-width="2.5" stroke-dasharray="12 8"/>
        <rect x="76" y="1460" width="928" height="230" fill="rgba(223,54,40,0.08)" stroke="rgba(223,54,40,0.75)" stroke-width="2"/>
        <line x1="540" y1="920" x2="540" y2="1000" stroke="rgba(223,54,40,0.75)" stroke-width="2"/>
        <line x1="500" y1="960" x2="580" y2="960" stroke="rgba(223,54,40,0.75)" stroke-width="2"/>
      </svg>`;
  }

  function getActiveVideoEl() {
    if (stageMode === "single") return container.querySelector("#rv-video-main");
    if (stageMode === "compare") return container.querySelector("#rv-video-a");
    return null;
  }

  function getCompareVideos() {
    return [container.querySelector("#rv-video-a"), container.querySelector("#rv-video-b")].filter(Boolean);
  }

  function syncTimecodeUI(sec) {
    currentSec = Math.max(0, Number(sec || 0));
    const frame = Math.round(currentSec * fps);
    const tcEl = container.querySelector("#rv-tc-readout");
    if (tcEl) tcEl.textContent = `${fmtTimecode(currentSec, fps)} · F${String(frame).padStart(4, "0")}`;
    const scrub = container.querySelector("#rv-scrubber");
    const vid = getActiveVideoEl();
    if (scrub && vid && vid.duration) {
      scrub.value = String((currentSec / vid.duration) * 1000);
    }
    const secInput = container.querySelector("#fb-sec-input");
    if (secInput && document.activeElement !== secInput) {
      secInput.value = currentSec.toFixed(2);
    }
  }

  function seekBoth(sec) {
    const t = Math.max(0, sec);
    if (stageMode === "single") {
      const v = container.querySelector("#rv-video-main");
      if (v) v.currentTime = Math.min(t, v.duration || t);
    } else if (stageMode === "compare") {
      for (const v of getCompareVideos()) {
        v.currentTime = Math.min(t, v.duration || t);
      }
    } else if (stageMode === "html") {
      const iframe = container.querySelector("#rv-html-iframe");
      try {
        iframe?.contentWindow?.seekTo?.(t);
      } catch {
        // 忽略未就绪 iframe
      }
    }
    syncTimecodeUI(t);
  }

  function bindVideoControls() {
    const mainVid = container.querySelector("#rv-video-main");
    const vidA = container.querySelector("#rv-video-a");
    const vidB = container.querySelector("#rv-video-b");
    const scrub = container.querySelector("#rv-scrubber");
    const playBtn = container.querySelector("#rv-btn-play");

    const master = stageMode === "compare" ? vidA : mainVid;
    if (master) {
      master.playbackRate = playbackRate;
      if (vidB) vidB.playbackRate = playbackRate;

      master.addEventListener("timeupdate", () => {
        if (loopOn && stageMode === "compare" && compareRev && !master.paused) {
          const center = Number(compareItems()[cmpIdx]?.fb.timeSec || 0);
          const lo = Math.max(0, center - LOOP_HALF);
          if (master.currentTime > center + LOOP_HALF || master.currentTime < lo - 0.3) {
            getCompareVideos().forEach((v) => { v.currentTime = lo; });
          }
        }
        syncTimecodeUI(master.currentTime);
        if (stageMode === "compare" && vidB && Math.abs(vidB.currentTime - master.currentTime) > 0.12) {
          vidB.currentTime = Math.min(master.currentTime, vidB.duration || master.currentTime);
        }
      });
      master.addEventListener("loadedmetadata", () => {
        if (currentSec > 0 && currentSec < master.duration) master.currentTime = currentSec;
        syncTimecodeUI(master.currentTime);
      });
      master.addEventListener("play", () => { if (playBtn) playBtn.textContent = "暂停"; });
      master.addEventListener("pause", () => { if (playBtn) playBtn.textContent = "播放"; });
    }
    if (stageMode === "compare" && vidB) {
      vidB.addEventListener("loadedmetadata", () => {
        if (currentSec > 0 && currentSec < vidB.duration) vidB.currentTime = currentSec;
      });
    }

    if (playBtn) {
      playBtn.addEventListener("click", () => {
        if (stageMode === "compare") {
          const vids = getCompareVideos();
          if (!vids.length) return;
          const willPlay = vids[0].paused;
          vids.forEach((v) => {
            v.playbackRate = playbackRate;
            if (willPlay) v.play().catch(() => {});
            else v.pause();
          });
        } else if (mainVid) {
          mainVid.playbackRate = playbackRate;
          if (mainVid.paused) mainVid.play().catch(() => {});
          else mainVid.pause();
        }
      });
    }

    container.querySelector("#rv-step-back")?.addEventListener("click", () => {
      const m = getActiveVideoEl();
      if (m) m.pause();
      if (vidB) vidB.pause();
      seekBoth(currentSec - 1 / fps);
    });
    container.querySelector("#rv-step-fwd")?.addEventListener("click", () => {
      const m = getActiveVideoEl();
      if (m) m.pause();
      if (vidB) vidB.pause();
      seekBoth(currentSec + 1 / fps);
    });

    container.querySelectorAll("[data-rate]").forEach((btn) => {
      btn.addEventListener("click", () => {
        playbackRate = Number(btn.dataset.rate);
        if (mainVid) mainVid.playbackRate = playbackRate;
        if (vidA) vidA.playbackRate = playbackRate;
        if (vidB) vidB.playbackRate = playbackRate;
        draw();
      });
    });

    if (scrub) {
      scrub.addEventListener("input", () => {
        const m = getActiveVideoEl();
        if (!m || !m.duration) return;
        seekBoth((Number(scrub.value) / 1000) * m.duration);
      });
    }

    container.querySelector("#rv-btn-mark")?.addEventListener("click", () => {
      rightTab = "feedback";
      draw();
      const input = container.querySelector("#fb-comment-input");
      if (input) {
        input.focus();
      }
    });
  }

  function renderStageInner() {
    const exportsList = detail.exports || [];
    const curExp = exportsList[selectedExportIdx] || exportsList[0];

    if (stageMode === "single") {
      if (!curExp) return `<div class="empty-state" style="color:#A1A1AA">该项目暂无导出 MP4，可切换到「HTML 实时」或点击右上角运行渲染。</div>`;
      return `
        <div class="video-frame-wrap">
          <video id="rv-video-main" src="${escapeHtml(curExp.url)}" playsinline preload="metadata"></video>
          ${renderSafeZoneSvg()}
        </div>`;
    }

    if (stageMode === "html") {
      if (!detail.htmlPlayerUrl) return `<div class="empty-state" style="color:#A1A1AA">该项目无 output_video.html。</div>`;
      return `<iframe id="rv-html-iframe" src="${escapeHtml(detail.htmlPlayerUrl)}" title="HTML 视频播放器"></iframe>`;
    }

    if (stageMode === "compare") {
      const options = [
        ...exportsList.map((e) => ({ label: `本项目 · ${e.version}`, url: e.url })),
        ...allCompareCandidates.filter((c) => c.pid !== pid),
      ];
      const leftLabel = compareRev ? `修订前 · ${compareRev.fromVersion || "—"}` : "版本 A（对照基线）";
      const rightLabel = compareRev ? `修订后 · ${compareRev.toVersion} · ${compareRev.id}` : "版本 B（当前评估）";
      return `
        <div class="compare-grid">
          <div class="compare-slot">
            <div class="compare-slot-head">
              <span class="mono">${escapeHtml(leftLabel)}</span>
              <select class="select" id="cmp-sel-a" >
                ${options.map((o) => `<option value="${escapeHtml(o.url)}" ${o.url === compareLeftUrl ? "selected" : ""}>${escapeHtml(o.label)}</option>`).join("")}
              </select>
            </div>
            <video id="rv-video-a" src="${escapeHtml(compareLeftUrl)}" playsinline preload="metadata"></video>
          </div>
          <div class="compare-slot">
            <div class="compare-slot-head">
              <span class="mono">${escapeHtml(rightLabel)}</span>
              <select class="select" id="cmp-sel-b" >
                ${options.map((o) => `<option value="${escapeHtml(o.url)}" ${o.url === compareRightUrl ? "selected" : ""}>${escapeHtml(o.label)}</option>`).join("")}
              </select>
            </div>
            <video id="rv-video-b" src="${escapeHtml(compareRightUrl)}" playsinline preload="metadata" muted></video>
          </div>
        </div>
      `;
    }

    // contacts
    if (!detail.previews.length) {
      return `<div class="empty-state" style="color:#A1A1AA">暂无联系表或宫格预览图，可运行「preview」或检查 checks/snapshots。</div>`;
    }
    return `
      <div class="contact-gallery">
        ${detail.previews.map((pv) => `
          <div class="contact-item">
            <div class="contact-caption mono">${escapeHtml(pv.path)}</div>
            <img src="${escapeHtml(pv.url)}" alt="${escapeHtml(pv.name)}">
          </div>
        `).join("")}
      </div>
    `;
  }

  function lastNote(it, pred) {
    const h = (it.history || []).filter(pred);
    return h.length ? h[h.length - 1] : null;
  }

  function renderFbCard(it) {
    const st = FEEDBACK_STATUS[it.status] || FEEDBACK_STATUS.open;
    const pending = PENDING_STATUSES.has(it.status);
    const agentNote = lastNote(it, (h) => h.by === "agent" && h.note);
    const reopenNote = it.status === "reopened" ? lastNote(it, (h) => h.to === "reopened" && h.note) : null;
    let actions = "";
    if (it.status === "fixed") {
      actions = `
        <button class="btn btn-xs" data-fb-compare="${escapeHtml(it.id)}">对照</button>
        <button class="btn btn-xs btn-ghost" data-fb-reopen="${escapeHtml(it.id)}">退回重修</button>
        <button class="btn btn-xs btn-primary" data-fb-set="${escapeHtml(it.id)}" data-to="verified">已修好</button>`;
    } else if (pending) {
      actions = `
        <button class="btn btn-xs btn-ghost" data-fb-set="${escapeHtml(it.id)}" data-to="verified" title="已在别处修好（不经 Agent）">已修好</button>
        <button class="btn btn-xs btn-ghost" data-fb-set="${escapeHtml(it.id)}" data-to="ignored">不改</button>
        <button class="btn btn-xs btn-ghost" data-fb-del="${escapeHtml(it.id)}">删</button>`;
    } else if (it.status === "verified") {
      actions = `<button class="btn btn-xs btn-ghost" data-fb-reopen="${escapeHtml(it.id)}">重开</button>`;
    } else if (it.status === "ignored") {
      actions = `<button class="btn btn-xs btn-ghost" data-fb-set="${escapeHtml(it.id)}" data-to="open">恢复</button>
        <button class="btn btn-xs btn-ghost" data-fb-del="${escapeHtml(it.id)}">删</button>`;
    } else if (it.status === "in_progress") {
      actions = `<span class="fb-locked">Agent 修订中，结束后可操作</span>`;
    }
    return `
      <div class="fb-card fb-card--${escapeHtml(it.status)}">
        <div class="fb-card-head">
          <div style="display:flex;align-items:center;gap:6px;min-width:0">
            ${pending ? `<input type="checkbox" class="fb-check" data-fb-pick="${escapeHtml(it.id)}" ${selectedFb.has(it.id) ? "checked" : ""} aria-label="选择 ${escapeHtml(it.id)}">` : ""}
            <button class="fb-time-btn mono" data-seek="${it.timeSec}">${fmtTimecode(it.timeSec, fps)} · F${it.frame}</button>
            <span class="tag">${escapeHtml(it.category)}</span>
            ${it.severity === "must" ? `<span class="tag" style="color:var(--accent-crimson);background:#FEF2F2">必改</span>` : ""}
          </div>
          <span class="fb-status ${st.cls}">${st.label}</span>
        </div>
        <div class="fb-text">${escapeHtml(it.comment)}</div>
        ${it.status === "fixed" || it.status === "verified" ? (it.fixedIn ? `<div class="fb-trail mono">${escapeHtml(it.fixedIn)} 修复 · ${escapeHtml(it.revisionId || "")}</div>` : "") : ""}
        ${agentNote && (it.status === "fixed" || PENDING_STATUSES.has(it.status)) ? `<div class="fb-agent-note"><span>Agent</span><span class="cmp-clamp cmp-clamp--3" title="点击展开全文">${escapeHtml(agentNote.note)}</span></div>` : ""}
        ${reopenNote ? `<div class="fb-agent-note fb-agent-note--user"><span>你</span><span class="cmp-clamp cmp-clamp--3" title="点击展开全文">${escapeHtml(reopenNote.note)}</span></div>` : ""}
        <div class="fb-foot">
          <span class="mono">${escapeHtml(it.id)} · ${escapeHtml(it.sceneId || "整片")}</span>
          <div style="display:flex;gap:6px;align-items:center">${actions}</div>
        </div>
      </div>`;
  }

  /** 可在上一轮会话中续修的批注：被退回的，或上一轮处理过但没修好、已回到待处理的。 */
  function resumeCandidates(fbItems, last) {
    const prevIds = new Set(last?.feedbackIds || []);
    return fbItems.filter((f) => f.status === "reopened" || (f.status === "open" && prevIds.has(f.id)));
  }

  function renderAgentActions(fbItems) {
    const pending = fbItems.filter((f) => PENDING_STATUSES.has(f.status));
    const busy = (detail.revisions || []).some((r) => r.status === "running");
    const unsupported = !detail.agentRevisable;
    const n = selectedFb.size || pending.length;
    const last = latestRevision();
    const canResume = last && last.sessionId && last.status !== "running" && resumeCandidates(fbItems, last).length > 0;
    let hint = "";
    if (detail.project?.status === "approved") hint = "已批准的项目不能直接修订，请复制为新项目后再改。";
    else if (unsupported) hint = "该项目不走 studio 生产链路（没有 project.json），暂不支持 Agent 修订；可「复制修订指令」手动交给 Agent。";
    else if (busy) hint = "Agent 正在修订，结束后可继续发起。";
    else if (!pending.length) hint = "没有待处理的批注。";
    return `
      <div class="agent-actions">
        <button class="btn btn-crimson btn-sm" id="fb-agent-go" ${!pending.length || busy || unsupported ? "disabled" : ""}>
          交给 Agent 修订${pending.length ? `（${n} 条${selectedFb.size ? "已选" : ""}）` : ""}
        </button>
        ${canResume ? `<button class="btn btn-sm" id="fb-agent-resume" ${busy ? "disabled" : ""}>继续 ${escapeHtml(last.id)} 的会话</button>` : ""}
      </div>
      ${hint ? `<div class="agent-hint">${escapeHtml(hint)}</div>` : ""}`;
  }

  function renderRevisionCard() {
    const rev = latestRevision();
    if (!rev) return "";
    const st = REV_STATUS[rev.status] || rev.status;
    if (rev.status === "running") {
      return `
        <div class="rev-card rev-card--running">
          <div class="rev-card-head"><span class="rev-pulse"></span><strong>Agent 正在修订 ${escapeHtml(rev.id)}</strong></div>
          <div class="rev-card-body">处理 ${escapeHtml((rev.feedbackIds || []).join("、"))} · 预算 ${fmtCost(rev.budgetUsd)}</div>
          <div class="rev-card-foot">
            <button class="btn btn-xs" id="rev-show-log" data-job="${escapeHtml(rev.jobId || "")}">查看实时日志</button>
            <button class="btn btn-xs btn-ghost" id="rev-cancel" data-job="${escapeHtml(rev.jobId || "")}">取消</button>
          </div>
        </div>`;
    }
    const results = rev.results || [];
    const fixed = results.filter((r) => r.outcome === "fixed").length;
    const bad = ["failed", "cancelled", "interrupted"].includes(rev.status);
    const warn = rev.status === "needs-attention" || rev.status === "done-with-warnings";
    return `
      <div class="rev-card ${bad ? "rev-card--bad" : warn ? "rev-card--warn" : "rev-card--ok"}">
        <div class="rev-card-head">
          <strong>${escapeHtml(rev.id)} · ${escapeHtml(st)}</strong>
          <span class="mono rev-card-meta">${fmtCost(rev.costUsd)}${rev.wallSec ? ` · ${fmtWall(rev.wallSec)}` : ""}</span>
        </div>
        <div class="rev-card-body">
          ${rev.toVersion ? `<span class="mono">${escapeHtml(rev.fromVersion || "—")} → ${escapeHtml(rev.toVersion)}</span> · ` : ""}
          已修复 ${fixed} / ${results.length || (rev.feedbackIds || []).length} 条
        </div>
        ${(rev.warnings || []).length ? `<ul class="rev-warn">${rev.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join("")}</ul>` : ""}
        ${rev.agentNotes && String(rev.agentNotes).trim() && String(rev.agentNotes).trim() !== "无" ? `
          <div class="rev-notes"><span>Agent 说明</span><span class="cmp-clamp cmp-clamp--3" title="点击展开全文">${escapeHtml(rev.agentNotes)}</span></div>` : ""}
        ${(rev.outsideChanges || []).length ? `<div class="rev-warn">项目目录之外出现改动（已保留，未回滚）：<span class="mono">${rev.outsideChanges.slice(0, 6).map(escapeHtml).join("、")}</span></div>` : ""}
        <div class="rev-card-foot">
          ${rev.toVersion ? `<button class="btn btn-xs btn-primary" id="rev-compare" data-rev="${escapeHtml(rev.id)}">逐条对照确认</button>` : ""}
          ${rev.jobId ? `<button class="btn btn-xs btn-ghost" id="rev-show-log" data-job="${escapeHtml(rev.jobId)}">查看日志</button>` : ""}
        </div>
      </div>`;
  }

  function renderCompareBar() {
    if (stageMode !== "compare" || !compareRev) return "";
    const items = compareItems();
    if (!items.length) return "";
    cmpIdx = Math.min(cmpIdx, items.length - 1);
    const cur = items[cmpIdx];
    const st = FEEDBACK_STATUS[cur.fb.status] || FEEDBACK_STATUS.open;
    const canDecide = cur.fb.status === "fixed";
    return `
      <div class="cmp-bar">
        <div class="cmp-chips">
          ${items.map((x, i) => `
            <button class="cmp-chip ${i === cmpIdx ? "is-active" : ""} cmp-chip--${escapeHtml(x.fb.status)}" data-cmp-idx="${i}">
              <span class="mono">${escapeHtml(x.fb.id)}</span>
              <span class="mono">${fmtTimecode(x.fb.timeSec, fps)}</span>
            </button>`).join("")}
          <button class="cmp-exit" id="cmp-exit" title="退出逐条对照">退出</button>
        </div>
        <div class="cmp-detail">
          <div class="cmp-detail-text">
            <div><span class="cmp-k">批注</span><span class="cmp-clamp" title="点击展开全文">${escapeHtml(cur.fb.comment)}</span></div>
            ${cur.result?.summary ? `<div><span class="cmp-k">Agent</span><span class="cmp-clamp" title="点击展开全文">${escapeHtml(cur.result.summary)}</span></div>` : ""}
          </div>
          <div class="cmp-detail-actions">
            <span class="fb-status ${st.cls}">${st.label}</span>
            <button class="btn btn-dark btn-xs ${loopOn ? "btn-crimson" : ""}" id="cmp-loop" title="循环播放批注前后 ${LOOP_HALF} 秒，适合看动效">循环 ±${LOOP_HALF}s</button>
            <button class="btn btn-dark btn-xs" id="cmp-prev" ${cmpIdx === 0 ? "disabled" : ""}>上一条</button>
            <button class="btn btn-dark btn-xs" id="cmp-next" ${cmpIdx >= items.length - 1 ? "disabled" : ""}>下一条</button>
            ${canDecide ? `
              <button class="btn btn-dark btn-xs" data-fb-reopen="${escapeHtml(cur.fb.id)}">退回重修</button>
              <button class="btn btn-crimson btn-xs" data-fb-set="${escapeHtml(cur.fb.id)}" data-to="verified" data-advance="1">已修好 ✓</button>` : ""}
          </div>
        </div>
      </div>`;
  }

  function openAgentModal({ resume = false } = {}) {
    const fbItems = detail.feedback || [];
    const pending = fbItems.filter((f) => PENDING_STATUSES.has(f.status));
    const chosen = resume
      ? resumeCandidates(fbItems, latestRevision()).filter((f) => !selectedFb.size || selectedFb.has(f.id))
      : (selectedFb.size ? pending.filter((f) => selectedFb.has(f.id)) : pending);
    if (!chosen.length) {
      ctx.toast("没有可交给 Agent 的批注", true);
      return;
    }
    const last = latestRevision();
    const reopenNotes = chosen
      .map((f) => lastNote(f, (h) => h.to === "reopened" && h.note))
      .filter(Boolean)
      .map((h) => h.note);
    ctx.openModal(resume ? `继续 ${last.id} 的修订会话` : "交给 Agent 修订", `
      <div class="agent-modal">
        <p class="agent-lead">Agent 只会修改 <span class="mono">projects/${escapeHtml(pid)}/</span>，按批注局部修订、导出新版本，并逐条抽帧核对。完成后在并排对照里由你逐条确认。</p>
        <div class="agent-items">
          ${chosen.map((f) => `
            <div class="agent-item">
              <span class="mono">${escapeHtml(f.id)} · ${fmtTimecode(f.timeSec, fps)}</span>
              <span>${escapeHtml(f.comment)}</span>
            </div>`).join("")}
        </div>
        ${resume ? `
          <div class="field">
            <label class="field-label" for="ag-note">给 Agent 的补充说明</label>
            <textarea class="textarea" id="ag-note" rows="3">${escapeHtml(reopenNotes.join("；"))}</textarea>
          </div>` : ""}
        <div class="form-grid-3">
          <div class="field">
            <label class="field-label" for="ag-model">模型</label>
            <input class="input mono" id="ag-model" list="ag-model-list" placeholder="默认（跟随 Claude Code）">
            <datalist id="ag-model-list"><option value="opus"><option value="sonnet"><option value="haiku"></datalist>
          </div>
          <div class="field">
            <label class="field-label" for="ag-budget">预算上限（美元）</label>
            <input class="input mono" id="ag-budget" type="number" min="0.5" max="50" step="0.5" value="5">
          </div>
          <div class="field">
            <label class="field-label">导出</label>
            <label class="agent-check"><input type="checkbox" id="ag-render" checked> 修完自动渲染新版本</label>
          </div>
        </div>
        <div class="agent-guard">只能写本项目目录 · 不加载任何 MCP · 达到预算自动停止 · 可随时在任务控制台取消</div>
        <div class="agent-foot">
          <button class="btn btn-sm btn-ghost" id="ag-cancel">取消</button>
          <button class="btn btn-sm btn-crimson" id="ag-go">开始修订</button>
        </div>
      </div>`);
    document.getElementById("ag-cancel").addEventListener("click", () => ctx.closeModal());
    document.getElementById("ag-go").addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      if (typeof Notification !== "undefined" && Notification.permission === "default") {
        Notification.requestPermission().catch(() => {});
      }
      const payload = {
        feedbackIds: chosen.map((f) => f.id),
        model: document.getElementById("ag-model").value.trim() || null,
        budgetUsd: Number(document.getElementById("ag-budget").value || 5),
        autoRender: document.getElementById("ag-render").checked,
      };
      if (resume) {
        payload.resumeRevisionId = last.id;
        payload.note = document.getElementById("ag-note").value.trim();
      }
      try {
        const out = await api.startRevision(pid, payload);
        ctx.closeModal();
        selectedFb.clear();
        ctx.toast(`已发起 ${out.job.revisionId}，可在任务控制台查看实时进度`);
        ctx.jobs.watch(out.job.id);
        await reloadDetail();
        draw();
      } catch (err) {
        btn.disabled = false;
        ctx.toast(err.message || "发起修订失败", true);
      }
    });
  }

  function openReopenModal(fbId, { advance = false } = {}) {
    ctx.openModal(`退回重修 · ${fbId}`, `
      <div class="agent-modal">
        <div class="field">
          <label class="field-label" for="ro-note">还有什么问题？（会原样转给 Agent）</label>
          <textarea class="textarea" id="ro-note" rows="3" placeholder="例如：节奏好了，但标题还是太小，再放大一档"></textarea>
        </div>
        <div class="agent-foot">
          <button class="btn btn-sm btn-ghost" id="ro-cancel">取消</button>
          <button class="btn btn-sm btn-primary" id="ro-go">退回</button>
        </div>
      </div>`);
    const input = document.getElementById("ro-note");
    input.focus();
    document.getElementById("ro-cancel").addEventListener("click", () => ctx.closeModal());
    document.getElementById("ro-go").addEventListener("click", async () => {
      const note = input.value.trim();
      if (!note) {
        ctx.toast("请写明还有什么问题", true);
        return;
      }
      try {
        const out = await api.updateFeedback(pid, fbId, { status: "reopened", note });
        detail.feedback = out.items;
        detail.agentPrompt = out.agentPrompt;
        ctx.closeModal();
        ctx.toast(`${fbId} 已退回，可「继续会话」让 Agent 接着改`);
        if (advance) advanceCmp();
        draw();
      } catch (err) {
        ctx.toast(err.message || "退回失败", true);
      }
    });
  }

  function renderRightPanel() {
    if (rightTab === "feedback") {
      const fbItems = detail.feedback || [];
      const scenes = detail.storyboard?.scenes || detail.timing?.acts || [];
      return `
        ${renderRevisionCard()}
        <div class="panel panel-tight">
          <div class="section-head" style="margin-bottom:10px">
            <h3 class="section-title">记一条时间码批注</h3>
            <span class="mono" style="font-size:11px;color:#71717A">写入 review/feedback.json</span>
          </div>
          <form id="fb-form" style="display:flex;flex-direction:column;gap:9px">
            <div class="form-grid-3">
              <div class="field">
                <label class="field-label">时间 (秒)</label>
                <input class="input mono" id="fb-sec-input" name="timeSec" type="number" step="0.01" min="0" value="${currentSec.toFixed(2)}">
              </div>
              <div class="field">
                <label class="field-label">维度</label>
                <select class="select" name="category">
                  <option value="质感">质感</option>
                  <option value="动效">动效</option>
                  <option value="字幕">字幕</option>
                  <option value="音频">音频</option>
                  <option value="构图">构图</option>
                  <option value="脚本">脚本</option>
                </select>
              </div>
              <div class="field">
                <label class="field-label">级别</label>
                <select class="select" name="severity">
                  <option value="must">必改</option>
                  <option value="suggest">建议</option>
                </select>
              </div>
            </div>
            <div class="form-grid-2">
              <div class="field">
                <label class="field-label">所属幕/Scene（可选）</label>
                <select class="select" name="sceneId">
                  <option value="">自动 / 整片</option>
                  ${scenes.map((s) => `<option value="${escapeHtml(s.sceneId || s.id)}">${escapeHtml(s.sceneId || s.id)} · ${escapeHtml(s.title || "")}</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label class="field-label">归因 (PRD §14.1)</label>
                <select class="select" name="attribution">
                  <option value="local-project">项目局部 (local-project)</option>
                  <option value="expression">表达策略 (expression)</option>
                  <option value="recipe">配方组件 (recipe)</option>
                  <option value="style-spec">风格规范 (style-spec)</option>
                  <option value="global-aesthetic">全局审美 (global-aesthetic)</option>
                  <option value="tooling">流程工具 (tooling)</option>
                </select>
              </div>
            </div>
            <div class="field">
              <textarea class="textarea" id="fb-comment-input" name="comment" rows="2" required placeholder="精确描述此处视觉、动效或字幕修改意见…"></textarea>
            </div>
            <button class="btn btn-primary btn-sm btn-block" type="submit">添加批注到当前时间点</button>
          </form>
        </div>

        <div class="panel panel-tight">
          <div class="section-head" style="margin-bottom:10px">
            <h3 class="section-title">批注列表 (${fbItems.length})</h3>
            <div style="display:flex;gap:6px">
              <button class="btn btn-xs btn-ghost" id="fb-copy-prompt" title="不经工作台，手动交给 Agent 时使用">复制修订指令</button>
            </div>
          </div>
          ${renderAgentActions(fbItems)}
          <div class="fb-list">
            ${[...fbItems].sort((a, b) => ((FB_ORDER[a.status] ?? 5) - (FB_ORDER[b.status] ?? 5)) || (Number(a.timeSec) - Number(b.timeSec))).map((it) => renderFbCard(it)).join("") || `<div class="empty-state" style="padding:22px 10px">暂无审片批注。播放时点击「+ 在此帧记批注」可直接记录帧位置。</div>`}
          </div>
        </div>
      `;
    }

    if (rightTab === "checks") {
      const checks = detail.checks || [];
      const reports = detail.reviewReports || [];
      const rs = detail.runSummary || {};
      return `
        <div class="panel panel-tight">
          <div class="section-head">
            <h3 class="section-title">程序门禁与质量检查</h3>
            <button class="btn btn-xs" id="rv-rerun-check">重新检查</button>
          </div>
          ${rs.runCount || rs.cacheEntries ? `
            <div class="report-box" style="margin-top:0;margin-bottom:12px">
              <div class="mono" style="font-size:11px;color:#52525B">
                执行记录 ${rs.runCount || 0} 次 · 累计耗时 ${rs.totalDurationMs || 0} ms · 缓存 ${rs.cacheValidEntries || 0}/${rs.cacheEntries || 0}
              </div>
            </div>` : ""}
          ${checks.map((c) => `
            <div style="margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid rgba(24,24,27,0.08)">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                <strong class="mono" style="font-size:12px">${escapeHtml(c.file)}</strong>
                <span class="status-pill"><span class="status-dot ${dotCls(c.status)}"></span>${escapeHtml(c.status)}</span>
              </div>
              ${(c.checks || []).map((ck) => {
                const rawVal = ck.value !== null && ck.value !== undefined
                  ? (typeof ck.value === "object" ? JSON.stringify(ck.value) : String(ck.value))
                  : "";
                return `
                  <div class="check-row">
                    <span class="mono">${escapeHtml(ck.name)}</span>
                    <span class="check-row-val">
                      <span class="mono" title="${escapeHtml(rawVal)}">${escapeHtml(rawVal)}</span>
                      <span class="status-dot ${dotCls(ck.state)}"></span>
                    </span>
                  </div>`;
              }).join("")}
              ${(c.issues && c.issues.length) ? `<div style="margin-top:6px;font-size:11px;color:#B45309">告警/问题 ${c.issues.length} 项（首条：${escapeHtml(c.issues[0].message || c.issues[0].code)}）</div>` : ""}
            </div>
          `).join("") || `<div class="empty-state" style="padding:18px">暂无 checks/*.json 报告。</div>`}

          ${reports.length ? `
            <div style="margin-top:10px">
              <div class="section-title" style="font-size:13px;margin-bottom:6px">独立 Reviewer / 对照报告 (${reports.length})</div>
              ${reports.map((rp) => `
                <details class="report-box" open>
                  <summary class="mono" style="cursor:pointer;font-size:12px;font-weight:600">${escapeHtml(rp.name)}</summary>
                  <pre class="report-pre">${escapeHtml(rp.content.slice(0, 3200))}</pre>
                </details>
              `).join("")}
            </div>` : ""}
        </div>
      `;
    }

    // info tab
    return `
      <div class="panel panel-tight" style="display:flex;flex-direction:column;gap:12px">
        <div class="section-head" style="margin-bottom:0">
          <h3 class="section-title">导演与工程摘要</h3>
          <button class="btn btn-xs" id="rv-open-static">导出审核页</button>
        </div>
        <div style="font-size:12px;color:#52525B;line-height:1.7">
          <div>项目：<strong style="color:#18181B">${escapeHtml(detail.project.title)}</strong></div>
          <div class="mono">ID: ${escapeHtml(pid)} · 引擎: ${escapeHtml(detail.project.engine)} · 驱动: ${escapeHtml(detail.project.timingDriver)}</div>
          <div class="mono">风格: ${escapeHtml(detail.project.styleRef || "项目独立风格")}</div>
        </div>
        <div>
          <div class="field-label" style="margin-bottom:4px">旁白 / 脚本正文</div>
          <pre style="margin:0;white-space:pre-wrap;font:inherit;font-size:12px;background:#F7F6F3;padding:10px;border-radius:6px;max-height:180px;overflow:auto">${escapeHtml(detail.script || "（无脚本）")}</pre>
        </div>
        ${detail.stylePackMd ? `
          <div>
            <div class="field-label" style="margin-bottom:4px">STYLE_PACK.md 节选</div>
            <pre class="mono" style="margin:0;white-space:pre-wrap;font-size:11px;background:#F7F6F3;padding:10px;border-radius:6px;max-height:180px;overflow:auto">${escapeHtml(detail.stylePackMd.slice(0, 1200))}</pre>
          </div>` : ""}
      </div>
    `;
  }

  function draw() {
    const exportsList = detail.exports || [];
    const curExp = exportsList[selectedExportIdx] || exportsList[0];
    const del = detail.project?.delivery || {};

    container.innerHTML = `
      <div class="filter-bar" style="margin-bottom:14px">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <select class="select" id="rv-proj-switch" style="width:auto;min-width:250px;font-weight:500">
            ${projects.map((p) => `<option value="${escapeHtml(p.projectId)}" ${p.projectId === pid ? "selected" : ""}>${escapeHtml(p.projectId)} · ${escapeHtml(p.title)}</option>`).join("")}
          </select>
          <span class="mono" style="font-size:12px;color:#71717A">${del.width || 1080}×${del.height || 1920} @${fps}fps · ${escapeHtml(detail.project.engine)}</span>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          ${curExp ? `<a class="btn btn-sm" id="rv-download-mp4" href="${escapeHtml(curExp.url)}" download="${escapeHtml(pid + '-' + curExp.version + '.mp4')}">下载 ${escapeHtml(curExp.version)} MP4</a>` : ""}
          ${detail.project.status === "awaiting_review" ? `<button class="btn btn-primary btn-sm" id="rv-btn-approve">批准为正式成片</button>` : (detail.project.status === "approved" ? `<span class="status-pill"><span class="status-dot dot-pass"></span>已批准 (${escapeHtml(detail.project.approval?.approvedBy || "user")})</span>` : "")}
          <button class="btn btn-sm" id="rv-goto-sb">编辑分镜与脚本 →</button>
        </div>
      </div>

      <div class="review-layout">
        <!-- 暗箱视口 -->
        <section class="stage-box">
          <div class="stage-topbar">
            <div class="segmented segmented-dark" id="rv-mode-seg">
              <button data-mode="single" class="${stageMode === "single" ? "active" : ""}">成片播放</button>
              <button data-mode="compare" class="${stageMode === "compare" ? "active" : ""}">并排对照</button>
              <button data-mode="html" class="${stageMode === "html" ? "active" : ""}" ${detail.htmlPlayerUrl ? "" : "disabled"}>HTML 实时</button>
              <button data-mode="contacts" class="${stageMode === "contacts" ? "active" : ""}">联系表 (${detail.previews.length})</button>
            </div>
            ${stageMode === "single" && exportsList.length ? `
              <select class="select" id="rv-ver-select" style="width:auto;background:#18181B;color:#F4F4F5;border-color:rgba(255,255,255,0.16);padding:4px 10px;font-size:12px">
                ${exportsList.map((e, i) => `<option value="${i}" ${i === selectedExportIdx ? "selected" : ""}>${escapeHtml(e.version)} · ${escapeHtml(e.path)} (${(e.sizeBytes / 1048576).toFixed(1)} MB)</option>`).join("")}
              </select>` : ""}
          </div>

          <div class="stage-viewport ${stageMode === "compare" ? "is-compare" : ""}">
            ${renderStageInner()}
          </div>
          ${renderCompareBar()}

          ${(stageMode === "single" || stageMode === "compare") ? `
            <div class="stage-controls">
              <input type="range" class="scrubber" id="rv-scrubber" min="0" max="1000" value="0">
              <div class="controls-row">
                <div class="controls-group">
                  <button class="btn btn-dark btn-xs" id="rv-btn-play">播放</button>
                  <button class="btn btn-dark btn-xs mono" id="rv-step-back">-1f</button>
                  <button class="btn btn-dark btn-xs mono" id="rv-step-fwd">+1f</button>
                  <span class="timecode-readout mono" id="rv-tc-readout">${fmtTimecode(currentSec, fps)} · F${String(Math.round(currentSec * fps)).padStart(4, "0")}</span>
                </div>
                <div class="controls-group">
                  <button class="btn btn-dark btn-xs ${showSafeZones ? "btn-crimson" : ""}" id="rv-btn-safezone">安全区</button>
                  ${[0.5, 1.0, 1.5].map((r) => `<button class="btn btn-dark btn-xs mono ${playbackRate === r ? "btn-crimson" : ""}" data-rate="${r}">${r}x</button>`).join("")}
                  <button class="btn btn-crimson btn-xs" id="rv-btn-mark">+ 在此帧记批注</button>
                </div>
              </div>
            </div>` : ""}
        </section>

        <!-- 右侧浅色检视与批注栏 -->
        <aside class="review-side">
          <div class="segmented" id="rv-side-tabs" style="width:100%">
            <button data-tab="feedback" class="${rightTab === "feedback" ? "active" : ""}" style="flex:1">批注回写 (${(detail.feedback || []).length})</button>
            <button data-tab="checks" class="${rightTab === "checks" ? "active" : ""}" style="flex:1">质检与复核 (${(detail.checks || []).length + (detail.reviewReports || []).length})</button>
            <button data-tab="info" class="${rightTab === "info" ? "active" : ""}" style="flex:1">脚本与规范</button>
          </div>
          ${renderRightPanel()}
        </aside>
      </div>
    `;

    // 绑定切换项目
    container.querySelector("#rv-proj-switch").addEventListener("change", async (e) => {
      pid = e.target.value;
      ctx.selectProject(pid);
      detail = await api.getProject(pid);
      selectedExportIdx = Math.max(0, detail.exports.length - 1);
      compareLeftUrl = detail.exports.length >= 2
        ? detail.exports[detail.exports.length - 2].url
        : (detail.exports[0]?.url || "");
      compareRightUrl = detail.exports[detail.exports.length - 1]?.url || compareLeftUrl;
      currentSec = 0;
      compareRev = null;
      selectedFb.clear();
      stageMode = detail.exports.length ? "single" : (detail.htmlPlayerUrl ? "html" : "contacts");
      draw();
    });

    container.querySelector("#rv-goto-sb").addEventListener("click", () => ctx.navigate("storyboard", pid));

    container.querySelector("#rv-btn-approve")?.addEventListener("click", async () => {
      const unverified = (detail.feedback || []).filter((it) => ["open", "reopened", "fixed", "in_progress"].includes(it.status));
      const warnText = unverified.length
        ? `<div class="error-banner" style="margin-bottom:10px">仍有 <strong>${unverified.length}</strong> 条批注尚未确认「已修好」（open/reopened/fixed），请确认是否仍要签收批准。</div>`
        : `<div style="font-size:13px;color:#52525B;margin-bottom:10px">所有批注已处理完成，批准后项目状态将推进为 <code>approved</code>。</div>`;
      ctx.openModal("批准成片为正式交付版本", `
        <form id="rv-approve-form" style="display:flex;flex-direction:column;gap:12px">
          ${warnText}
          <div class="field">
            <label class="field-label">批准人</label>
            <input class="input" name="approvedBy" value="user" required>
          </div>
          <div class="field">
            <label class="field-label">签收说明（可选）</label>
            <input class="input" name="note" placeholder="例如：已复核视听效果，同意作为正式成片交付">
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px">
            <button type="button" class="btn btn-ghost" id="rv-ap-cancel">取消</button>
            <button type="submit" class="btn btn-primary">确认批准 (approved)</button>
          </div>
        </form>
      `);
      document.getElementById("rv-ap-cancel")?.addEventListener("click", () => ctx.closeModal());
      document.getElementById("rv-approve-form")?.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.currentTarget);
        try {
          const out = await api.approveProject(pid, {
            approvedBy: String(fd.get("approvedBy") || "user").trim(),
            note: String(fd.get("note") || "").trim(),
          });
          ctx.closeModal();
          ctx.toast(`项目 ${pid} 已签收批准 (approved)`);
          if (out.detail) detail = out.detail;
          else detail.project = out.project;
          draw();
        } catch (err) {
          ctx.toast(err.message || "批准失败", true);
        }
      });
    });

    container.querySelectorAll("#rv-mode-seg button").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        stageMode = btn.dataset.mode;
        draw();
      });
    });

    container.querySelector("#rv-ver-select")?.addEventListener("change", (e) => {
      selectedExportIdx = Number(e.target.value);
      draw();
    });

    container.querySelector("#rv-btn-safezone")?.addEventListener("click", () => {
      showSafeZones = !showSafeZones;
      draw();
    });

    container.querySelector("#cmp-sel-a")?.addEventListener("change", (e) => {
      compareLeftUrl = e.target.value;
      draw();
    });
    container.querySelector("#cmp-sel-b")?.addEventListener("change", (e) => {
      compareRightUrl = e.target.value;
      draw();
    });

    container.querySelectorAll("#rv-side-tabs button").forEach((btn) => {
      btn.addEventListener("click", () => {
        rightTab = btn.dataset.tab;
        draw();
      });
    });

    bindVideoControls();

    // 批注交互
    const fbForm = container.querySelector("#fb-form");
    if (fbForm) {
      fbForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(fbForm);
        const secVal = Number(fd.get("timeSec") || 0);
        try {
          const out = await api.addFeedback(pid, {
            timeSec: secVal,
            fps,
            frame: Math.round(secVal * fps),
            category: String(fd.get("category")),
            attribution: String(fd.get("attribution") || "local-project"),
            severity: String(fd.get("severity")),
            sceneId: String(fd.get("sceneId") || ""),
            comment: String(fd.get("comment") || ""),
            exportVersion: curExp?.version || "",
          });
          detail.feedback = out.items;
          detail.agentPrompt = out.agentPrompt;
          ctx.toast(`已记录批注 ${out.item.id}`);
          draw();
        } catch (err) {
          ctx.toast(err.message || "提交批注失败", true);
        }
      });
    }

    container.querySelectorAll("[data-seek]").forEach((btn) => {
      btn.addEventListener("click", () => seekBoth(Number(btn.dataset.seek)));
    });
    container.querySelectorAll("[data-fb-pick]").forEach((cb) => {
      cb.addEventListener("change", () => {
        if (cb.checked) selectedFb.add(cb.dataset.fbPick);
        else selectedFb.delete(cb.dataset.fbPick);
        draw();
      });
    });
    container.querySelectorAll("[data-fb-set]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const out = await api.updateFeedback(pid, btn.dataset.fbSet, { status: btn.dataset.to });
          detail.feedback = out.items;
          detail.agentPrompt = out.agentPrompt;
          if (btn.dataset.advance) advanceCmp();
          draw();
        } catch (err) {
          ctx.toast(err.message || "更新失败", true);
        }
      });
    });
    container.querySelectorAll("[data-fb-reopen]").forEach((btn) => {
      btn.addEventListener("click", () => openReopenModal(btn.dataset.fbReopen, { advance: stageMode === "compare" }));
    });
    container.querySelectorAll("[data-fb-compare]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const it = (detail.feedback || []).find((f) => f.id === btn.dataset.fbCompare);
        const rev = it && findRevision(it.revisionId);
        if (rev && enterRevisionCompare(rev, it.id)) draw();
      });
    });
    container.querySelectorAll("[data-fb-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const out = await api.deleteFeedback(pid, btn.dataset.fbDel);
          detail.feedback = out.items;
          detail.agentPrompt = out.agentPrompt;
          selectedFb.delete(btn.dataset.fbDel);
          ctx.toast("已删除批注");
          draw();
        } catch (err) {
          ctx.toast(err.message || "删除失败", true);
        }
      });
    });

    container.querySelector("#fb-agent-go")?.addEventListener("click", () => openAgentModal());
    container.querySelector("#fb-agent-resume")?.addEventListener("click", () => openAgentModal({ resume: true }));
    container.querySelector("#rev-compare")?.addEventListener("click", (e) => {
      const rev = findRevision(e.currentTarget.dataset.rev);
      if (rev && enterRevisionCompare(rev)) draw();
    });
    container.querySelectorAll("#rev-show-log").forEach((btn) => {
      btn.addEventListener("click", () => btn.dataset.job && ctx.jobs.watch(btn.dataset.job));
    });
    container.querySelector("#rev-cancel")?.addEventListener("click", async (e) => {
      try {
        await api.cancelJob(e.currentTarget.dataset.job);
        ctx.toast("已请求取消，正在终止 Agent…");
        ctx.jobs.refresh();
      } catch (err) {
        ctx.toast(err.message || "取消失败", true);
      }
    });

    container.querySelectorAll("[data-cmp-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        cmpIdx = Number(btn.dataset.cmpIdx);
        currentSec = Number(compareItems()[cmpIdx]?.fb.timeSec || 0);
        draw();
      });
    });
    const stepCmp = (delta) => {
      const items = compareItems();
      cmpIdx = Math.min(Math.max(cmpIdx + delta, 0), items.length - 1);
      currentSec = Number(items[cmpIdx]?.fb.timeSec || 0);
      draw();
    };
    container.querySelector("#cmp-prev")?.addEventListener("click", () => stepCmp(-1));
    container.querySelector("#cmp-next")?.addEventListener("click", () => stepCmp(1));
    container.querySelector("#cmp-loop")?.addEventListener("click", (e) => {
      loopOn = !loopOn;
      e.currentTarget.classList.toggle("btn-crimson", loopOn);
      if (!loopOn) return;
      const center = Number(compareItems()[cmpIdx]?.fb.timeSec || 0);
      getCompareVideos().forEach((v) => {
        v.currentTime = Math.max(0, center - LOOP_HALF);
        v.playbackRate = playbackRate;
        v.play().catch(() => {});
      });
    });
    container.querySelectorAll(".cmp-clamp").forEach((el) => {
      el.addEventListener("click", () => el.classList.toggle("is-open"));
    });
    container.querySelector("#cmp-exit")?.addEventListener("click", () => {
      compareRev = null;
      draw();
    });

    container.querySelector("#fb-copy-prompt")?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(detail.agentPrompt || "");
        ctx.toast("已复制 Agent 局部修订指令到剪贴板");
      } catch {
        ctx.openModal("Agent 局部修订指令", `<pre class="mono" style="white-space:pre-wrap;font-size:12px">${escapeHtml(detail.agentPrompt || "")}</pre>`);
      }
    });

    container.querySelector("#rv-rerun-check")?.addEventListener("click", () => ctx.jobs.trigger("check", pid));
    container.querySelector("#rv-open-static")?.addEventListener("click", () => ctx.jobs.trigger("export_static_review", pid));
  }

  draw();
}
