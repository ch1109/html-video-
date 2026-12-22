/**
 * 02 审片与对照台：暗箱播放器 + 并排同步对照 + 联系表 + 时间码批注回写 + 质检门禁明细。
 * S6-W1/P1：局部 DOM 刷新（不销毁重加载 <video>）+ 并排 A/B 音轨切换 + 历史修订/抽帧对照/改动文件审计 + 批注进度条标点。
 */
import { api, escapeHtml, fmtTimecode, FEEDBACK_STATUS, PENDING_STATUSES } from "./api.js";
import { createStage } from "./stage.js";
import { projectOptions } from "./ui.js";
import { editNote, ver, aspectName, sceneName } from "./words.js";

function fmtCost(v) {
  return typeof v === "number" ? `$${v.toFixed(2)}` : "花费未知";
}

function fmtWall(sec) {
  if (typeof sec !== "number") return "";
  return sec >= 90 ? `${Math.round(sec / 60)} 分钟` : `${Math.round(sec)} 秒`;
}

let loopOn = false;
const LOOP_HALF = 2;
const FB_ORDER = { reopened: 0, open: 0, fixed: 1, in_progress: 2, verified: 3, ignored: 4 };

/** 审片快捷键：空格 播放/暂停，←/→ 逐帧，Shift+←/→ ±1 秒，M 在此帧记批注，C 把当前帧设为封面。 */
function onReviewKey(e) {
  if (!location.hash.startsWith("#review")) return;
  const t = e.target;
  if (e.metaKey || e.ctrlKey || e.altKey || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) return;
  const click = (sel) => { const el = document.querySelector(sel); if (el) { e.preventDefault(); el.click(); } };
  if (e.code === "Space") click("#rv-btn-play");
  else if (e.key === "m" || e.key === "M") click("#rv-btn-mark");
  else if (e.key === "c" || e.key === "C") click("#rv-btn-cover");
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
  if (seq !== ctx.renderSeq) return;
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
  let compareAudio = "right"; // "right" | "left" | "mute"
  let currentSec = 0;
  let playbackRate = 1.0;
  let showSafeZones = false;
  const selectedFb = new Set();
  let compareRev = null;
  let cmpIdx = 0;
  let selectedRevId = null;
  let triageData = null;
  let triageLoading = false;
  let delivering = false;
  let htmlStage = null; // S14-T2.3：HTML 实时模式用带旁白的舞台（postMessage 桥），替代无法 seek 的沙箱 iframe
  let freeLoopCenter = null; // S14：从精修页带来的对照，循环中心（非修订批注）
  let fbPoint = null; // S14-T1.6：批注在画面上的位置（0–1）
  const diffCache = new Map(); // "va|vb" → 版本差异结果

  const ATTR_LABELS = [
    ["local-project", "本地项目内容 (local-project)", "仅当前项目局部调整"],
    ["expression", "表达策略与叙事 (expression)", "旁白/信息结构策略"],
    ["recipe", "场景配方组件 (recipe)", "可沉淀到 scenes/ 配方"],
    ["style-spec", "风格令牌约束 (style-spec)", "需评审后升级候选风格"],
    ["global-aesthetic", "全局审美基准 (global-aesthetic)", "全局视觉/排版规则"],
    ["tooling", "执行与质检工具 (tooling)", "渲染/检查器/脚本链"],
  ];

  async function loadTriage(force = false) {
    if (triageLoading || (triageData && !force)) return;
    triageLoading = true;
    const panel = container.querySelector("#rv-triage-panel");
    if (panel && rightTab === "delivery") {
      const btn = panel.querySelector("#rv-triage-refresh");
      if (btn) btn.textContent = "刷新中…";
    }
    try {
      triageData = await api.triageFeedback(pid);
    } catch (err) {
      triageData = { total: 0, counts: {}, error: err.message || "分诊数据加载失败" };
    } finally {
      triageLoading = false;
      if (rightTab === "delivery") {
        const host = container.querySelector("#rv-triage-panel");
        if (host) {
          host.innerHTML = renderTriageInnerHtml();
          host.querySelector("#rv-triage-refresh")?.addEventListener("click", () => loadTriage(true));
        } else {
          refreshSidePanel();
        }
      }
    }
  }

  function renderTriageInnerHtml() {
    const counts = triageData?.counts || {};
    const totalFb = Number(triageData?.total || 0);
    return `
      <div class="section-head" style="margin-bottom:8px">
        <h3 class="section-title" title="PRD §14.1 六类归因">意见归类</h3>
        <button class="btn btn-xs" id="rv-triage-refresh">${triageLoading ? "刷新中…" : "刷新分诊"}</button>
      </div>
      ${triageLoading && !triageData ? `<div style="font-size:12px;color:#71717A">正在按六类归因统计批注…</div>` : `
        <div style="display:flex;flex-direction:column;gap:6px">
          ${ATTR_LABELS.map(([key, label, hint]) => {
            const n = Number(counts[key] || 0);
            const pct = totalFb > 0 ? Math.round((n / totalFb) * 100) : 0;
            return `
              <div style="font-size:12px">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <span>${escapeHtml(label)}</span>
                  <span class="mono" style="font-weight:600">${n}</span>
                </div>
                <div style="height:5px;background:#F4F4F5;border-radius:3px;overflow:hidden;margin:3px 0 2px">
                  <div style="height:100%;width:${pct}%;background:${n > 0 ? "#18181B" : "transparent"}"></div>
                </div>
                <div style="font-size:11px;color:#71717A">${escapeHtml(hint)}</div>
              </div>
            `;
          }).join("")}
        </div>
        <div style="margin-top:8px;font-size:11px;color:#52525B;line-height:1.5">
          ${escapeHtml(triageData?.policyNote || "一次局部反馈不自动等同全局禁忌；style-spec / recipe / global-aesthetic 须验证后晋升。")}
        </div>
      `}
    `;
  }

  const fps = Number(detail.project?.delivery?.fps || 30);

  function latestRevision() {
    const revs = detail.revisions || [];
    return revs.length ? revs[revs.length - 1] : null;
  }

  function activeRevision() {
    const revs = detail.revisions || [];
    if (!revs.length) return null;
    if (selectedRevId) {
      const hit = revs.find((r) => r.id === selectedRevId);
      if (hit) return hit;
    }
    return revs[revs.length - 1];
  }

  function findRevision(revId) {
    return (detail.revisions || []).find((r) => r.id === revId) || null;
  }

  function revisionOf(it) {
    return findRevision(it?.revisionId) || (it?.fixedIn ? findRevision(`FIX-${it.fixedIn}`) : null);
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

  function enterRevisionCompare(rev, fbId = null) {
    const to = exportByVersion(rev?.toVersion);
    if (!to) {
      ctx.toast("这次修订没有导出新版本，无法对照", true);
      return false;
    }
    const from = rev.fromVersion ? exportByVersion(rev.fromVersion) : null;
    compareRev = rev;
    compareLeftUrl = from?.url || "";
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
    if (Array.isArray(intent.compare)) {
      const a = exportByVersion(intent.compare[0]);
      const b = exportByVersion(intent.compare[1]);
      if (b) {
        compareLeftUrl = a?.url || "";
        compareRightUrl = b.url;
        stageMode = "compare";
        currentSec = Math.max(0, Number(intent.seekSec || 0));
        if (intent.loop) {
          loopOn = true;
          freeLoopCenter = currentSec + LOOP_HALF;
        }
      }
    } else if (typeof intent.seekSec === "number" && !intent.revisionId) {
      currentSec = Math.max(0, intent.seekSec);
    } else {
      const rev = (intent.revisionId && findRevision(intent.revisionId)) || latestRevision();
      if (rev) {
        selectedRevId = rev.id;
        enterRevisionCompare(rev, intent.fbId || null);
      }
    }
  }

  function advanceCmp() {
    const items = compareItems();
    if (!items.length) return;
    cmpIdx = Math.min(cmpIdx + 1, items.length - 1);
    currentSec = Number(items[cmpIdx]?.fb.timeSec || 0);
  }

  async function reloadDetail() {
    detail = await api.getProject(pid);
    selectedExportIdx = Math.max(0, Math.min(selectedExportIdx, Math.max(0, (detail.exports || []).length - 1)));
    if (compareRev) compareRev = findRevision(compareRev.id) || compareRev;
  }

  function renderSafeZoneSvg() {
    if (!showSafeZones) return "";
    const del = detail.project?.delivery || {};
    const w = Number(del.width || 1080);
    const h = Number(del.height || 1920);
    if (w > h) {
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
    if (stageMode === "compare") return container.querySelector("#rv-video-b") || container.querySelector("#rv-video-a");
    return null;
  }

  function getCompareVideos() {
    return [container.querySelector("#rv-video-a"), container.querySelector("#rv-video-b")].filter(Boolean);
  }

  function applyCompareAudioMute() {
    const vidA = container.querySelector("#rv-video-a");
    const vidB = container.querySelector("#rv-video-b");
    if (vidA) vidA.muted = compareAudio !== "left";
    if (vidB) vidB.muted = compareAudio !== "right";
  }

  function renderScrubberMarkers() {
    const box = container.querySelector("#rv-scrubber-markers");
    if (!box) return;
    const vid = getActiveVideoEl();
    const dur = (vid && vid.duration) || Number(detail.project?.delivery?.frames ? detail.project.delivery.frames / fps : 0) || 1;
    const items = detail.feedback || [];
    box.innerHTML = items.map((it) => {
      const pct = Math.max(0, Math.min(100, (Number(it.timeSec || 0) / dur) * 100));
      const cls = it.status === "verified" ? "scrubber-dot--verified" : (it.status === "fixed" ? "scrubber-dot--fixed" : "");
      return `<button type="button" class="scrubber-dot ${cls}" style="left:${pct.toFixed(2)}%" data-marker-sec="${Number(it.timeSec || 0)}" title="${escapeHtml(it.id)} @${Number(it.timeSec || 0).toFixed(2)}s: ${escapeHtml(it.comment)}"></button>`;
    }).join("");
    box.querySelectorAll("[data-marker-sec]").forEach((dot) => {
      dot.addEventListener("click", () => seekBoth(Number(dot.dataset.markerSec)));
    });
  }

  function syncTimecodeUI(sec) {
    currentSec = Math.max(0, Number(sec || 0));
    const frame = Math.round(currentSec * fps);
    const tcEl = container.querySelector("#rv-tc-readout");
    if (tcEl) { tcEl.textContent = fmtTimecode(currentSec, fps); tcEl.title = `第 ${frame} 帧`; }
    const scrub = container.querySelector("#rv-scrubber");
    const vid = getActiveVideoEl();
    if (scrub && vid && vid.duration) {
      scrub.value = String((currentSec / vid.duration) * 1000);
    }
    const secInput = container.querySelector("#fb-sec-input");
    if (secInput && document.activeElement !== secInput) {
      secInput.value = currentSec.toFixed(2);
    }
    updateFbContext();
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
      htmlStage?.seek(t);
    }
    syncTimecodeUI(t);
  }

  /** 当前正在看的那一版：单片取所选版本；对照取右侧（新版），右侧不是本项目成片时返回 null。 */
  function viewedExport() {
    const list = detail.exports || [];
    if (stageMode === "single") return list[selectedExportIdx] || null;
    if (stageMode === "compare") return list.find((e) => e.url === compareRightUrl) || null;
    return null;
  }

  let coverBusy = false;
  async function setCoverAtCurrent() {
    if (coverBusy) return;
    const exp = viewedExport();
    if (!exp) {
      ctx.toast(stageMode === "compare" ? "右侧不是本项目的成片，无法设为封面" : "请先切到「成片播放」再设封面", true);
      return;
    }
    const vid = getActiveVideoEl();
    vid?.pause();
    getCompareVideos().forEach((v) => v.pause());
    const frame = Math.max(0, Math.round((vid ? vid.currentTime : currentSec) * fps));
    coverBusy = true;
    try {
      const out = await api.setCover(pid, { version: exp.version, frame });
      detail.cover = out.cover;
      await reloadDetail();
      ctx.toast(`已把 ${exp.version} 第 ${frame} 帧设为封面`);
      refreshSidePanel();
    } catch (err) {
      ctx.toast(err.message || "设置封面失败", true);
    } finally {
      coverBusy = false;
    }
  }

  /** 质检跳帧：切回单片、选中质检对应的版本，定位到该帧（取帧内 1/4 处，避免落在边界显示成上一帧）。 */
  function jumpToFrame(frame) {
    const list = detail.exports || [];
    const idx = list.findIndex((e) => e.version === detail.qc?.version);
    let changed = false;
    if (idx >= 0 && idx !== selectedExportIdx) {
      selectedExportIdx = idx;
      changed = true;
    }
    if (stageMode !== "single") {
      stageMode = "single";
      changed = true;
    }
    if (changed) {
      refreshStage();
      refreshHeaderActions();
    }
    const v = container.querySelector("#rv-video-main");
    v?.pause();
    const sec = (Number(frame) + 0.25) / fps;
    const exact = Number(frame) / fps;
    const go = () => { seekBoth(sec); syncTimecodeUI(exact); };
    if (v && v.readyState < 1) v.addEventListener("loadedmetadata", go, { once: true });
    go();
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
        <button class="btn btn-xs btn-ghost" data-fb-set="${escapeHtml(it.id)}" data-to="verified" title="已经修好，不需要再交给 Agent">已修好</button>
        <button class="btn btn-xs btn-ghost" data-fb-set="${escapeHtml(it.id)}" data-to="ignored">不改</button>
        <button class="btn btn-xs btn-ghost" data-fb-del="${escapeHtml(it.id)}">删</button>`;
    } else if (it.status === "in_progress") {
      actions = `<button class="btn btn-xs btn-ghost" data-fb-set="${escapeHtml(it.id)}" data-to="open" title="Agent 已放弃或会话已关闭时，收回为待处理">收回</button>`;
    } else if (it.status === "verified") {
      actions = `<button class="btn btn-xs btn-ghost" data-fb-reopen="${escapeHtml(it.id)}">重开</button>`;
    } else if (it.status === "ignored") {
      actions = `<button class="btn btn-xs btn-ghost" data-fb-set="${escapeHtml(it.id)}" data-to="open">恢复</button>
        <button class="btn btn-xs btn-ghost" data-fb-del="${escapeHtml(it.id)}">删</button>`;
    }
    return `
      <div class="fb-item ${it.status === "fixed" ? "fb-item--fixed" : ""}">
        <div class="fb-item-head">
          <div class="fb-item-tags">
            ${pending ? `<input type="checkbox" class="fb-pick" data-fb-pick="${escapeHtml(it.id)}" ${selectedFb.has(it.id) ? "checked" : ""} title="选中后只为这几条生成修订指令">` : ""}
            <button type="button" class="btn btn-xs mono" data-seek="${it.timeSec}">${fmtTimecode(it.timeSec, fps)}</button>
            <span class="fb-status ${st.cls}">${st.label}</span>
            <span class="tag">${escapeHtml(it.category || "质感")}</span>
            ${it.attribution ? `<span class="tag mono">${escapeHtml(it.attribution)}</span>` : ""}
            ${it.severity === "must" ? `<span class="tag" style="background:#FEE2E2;color:#991B1B">必改</span>` : ""}
            ${it.fixedIn ? `<span class="tag mono">${escapeHtml(it.fixedIn)}</span>` : ""}
          </div>
          <div class="fb-item-actions">${actions}</div>
        </div>
        <div class="fb-comment">${escapeHtml(it.comment)}</div>
        ${it.line || it.screenshot ? `
          <div class="fb-ctx-row">
            ${it.screenshot ? `<button type="button" class="fb-shot" data-zoom-img="/files/projects/${escapeHtml(pid)}/${escapeHtml(it.screenshot)}" data-zoom-title="${escapeHtml(it.id)} · ${escapeHtml(it.exportVersion || "")}" aria-label="放大 ${escapeHtml(it.id)} 的截图">
              <img src="/files/projects/${escapeHtml(pid)}/${escapeHtml(it.screenshot)}" alt="" loading="lazy">
              ${it.point ? `<span class="fb-shot-dot" style="left:${Number(it.point.x) * 100}%;top:${Number(it.point.y) * 100}%"></span>` : ""}
            </button>` : ""}
            ${it.line ? `<span class="fb-line">旁白「${escapeHtml(it.line)}」${it.exportVersion ? ` · ${escapeHtml(it.exportVersion)}` : ""}</span>` : ""}
          </div>` : ""}
        ${reopenNote ? `<div class="fb-reopen-note">退回说明：${escapeHtml(reopenNote.note)}</div>` : ""}
        ${agentNote && it.status !== "open" ? `<div class="fb-agent-note"><span>Agent</span><span class="cmp-clamp" title="点击展开全文">${escapeHtml(agentNote.note)}</span></div>` : ""}
        ${it.sceneId ? `<div class="mono" style="font-size:11px;color:#71717A;margin-top:4px">${escapeHtml(it.sceneId)}${it.shotId ? " / " + escapeHtml(it.shotId) : ""}</div>` : ""}
      </div>`;
  }

  function handoffCount(pending) {
    return selectedFb.size ? [...selectedFb].filter((id) => pending.some((f) => f.id === id)).length : pending.length;
  }

  function renderHandoffActions(items) {
    const pending = items.filter((f) => PENDING_STATUSES.has(f.status));
    const working = items.filter((f) => f.status === "in_progress").length;
    const n = handoffCount(pending);
    let hint = "复制后粘贴到你在本仓库打开的 Codex / Claude Code 会话。Agent 修完会导出新版本并把批注标为「已修复」，回到这里逐条对照确认。";
    if (detail.project?.status === "approved") hint = "已批准的项目不能直接修订，请复制为新项目后再改。";
    else if (!pending.length) hint = working ? `${working} 条批注正在由 Agent 修订。` : "没有待处理的批注。";
    return `
      <div class="agent-actions">
        <button class="btn btn-crimson btn-sm" id="fb-handoff" ${pending.length ? "" : "disabled"}>
          复制修订指令${pending.length ? `（${n} 条${selectedFb.size ? "已选" : ""}）` : ""}
        </button>
      </div>
      <div class="agent-hint">${escapeHtml(hint)}</div>`;
  }

  function renderRevisionCard() {
    const revs = detail.revisions || [];
    const rev = activeRevision();
    if (!rev) return "";
    const st = REV_STATUS[rev.status] || rev.status;
    const revPicker = revs.length > 1 ? `
      <select class="select mono" id="rev-history-sel" style="width:auto;padding:2px 8px;font-size:11px;margin-left:auto">
        ${[...revs].reverse().map((r) => `<option value="${escapeHtml(r.id)}" ${r.id === rev.id ? "selected" : ""}>${escapeHtml(r.id)} (${escapeHtml(REV_STATUS[r.status] || r.status)})</option>`).join("")}
      </select>` : "";

    const results = rev.results || [];
    const fixed = results.filter((r) => r.outcome === "fixed").length;
    const bad = ["failed", "cancelled", "interrupted"].includes(rev.status);
    const warn = rev.status === "needs-attention" || rev.status === "done-with-warnings";
    const frames = (detail.revisionFrames || {})[rev.id] || [];
    const changedFiles = rev.changedFiles || [];
    return `
      <div class="rev-card ${bad ? "rev-card--bad" : warn ? "rev-card--warn" : "rev-card--ok"}">
        <div class="rev-card-head" style="gap:8px">
          <strong>${escapeHtml(rev.id)} · ${escapeHtml(st)}</strong>
          <span class="mono rev-card-meta">${fmtCost(rev.costUsd)}${rev.wallSec ? ` · ${fmtWall(rev.wallSec)}` : ""}${rev.model ? ` · ${escapeHtml(rev.model)}` : ""}${rev.numTurns ? ` · ${rev.numTurns}轮` : ""}</span>
          ${revPicker}
        </div>
        <div class="rev-card-body">
          ${rev.toVersion ? `<span class="mono">${escapeHtml(rev.fromVersion || "—")} → ${escapeHtml(rev.toVersion)}</span> · ` : ""}
          已修复 ${fixed} / ${results.length || (rev.feedbackIds || []).length} 条
          ${bad && rev.exitCode !== undefined && rev.exitCode !== null ? `<span class="mono" style="color:#B91C1C"> · exit=${escapeHtml(rev.exitCode)}</span>` : ""}
        </div>
        ${(rev.warnings || []).length ? `<ul class="rev-warn">${rev.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join("")}</ul>` : ""}
        ${rev.agentNotes && String(rev.agentNotes).trim() && String(rev.agentNotes).trim() !== "无" ? `
          <div class="rev-notes"><span>Agent 说明</span><span class="cmp-clamp cmp-clamp--3" title="点击展开全文">${escapeHtml(rev.agentNotes)}</span></div>` : ""}
        ${rev.agentSummary && (bad || !rev.agentNotes) ? `
          <div class="rev-notes"><span>执行摘要</span><span class="cmp-clamp cmp-clamp--3" title="点击展开全文">${escapeHtml(rev.agentSummary)}</span></div>` : ""}
        ${(rev.outsideChanges || []).length ? `<div class="rev-warn">项目目录之外出现改动（已保留，未回滚）：<span class="mono">${rev.outsideChanges.slice(0, 6).map(escapeHtml).join("、")}</span></div>` : ""}
        ${changedFiles.length ? `
          <details class="rev-files">
            <summary class="mono" style="cursor:pointer">改动文件 (${changedFiles.length})</summary>
            <pre class="mono">${escapeHtml(changedFiles.join("\n"))}</pre>
          </details>` : ""}
        ${frames.length ? `
          <div style="margin-top:8px">
            <div class="mono" style="font-size:11px;color:#71717A">审片抽帧对照 (${frames.length})</div>
            <div class="rev-frames-grid">
              ${frames.map((fr) => `
                <button type="button" class="rev-frame-thumb" data-zoom-img="${escapeHtml(fr.url)}" data-zoom-title="${escapeHtml(rev.id + ' · ' + fr.name)}">
                  <img src="${escapeHtml(fr.url)}" alt="${escapeHtml(fr.name)}" loading="lazy">
                  <span class="mono">${escapeHtml(fr.name)}</span>
                </button>`).join("")}
            </div>
          </div>` : ""}
        <div class="rev-card-foot">
          ${rev.toVersion ? `<button class="btn btn-xs btn-primary" id="rev-compare" data-rev="${escapeHtml(rev.id)}">逐条对照确认</button>` : ""}
          ${rev.jobId ? `<button class="btn btn-xs btn-ghost" id="rev-show-log" data-job="${escapeHtml(rev.jobId)}">查看日志</button>` : ""}
        </div>
      </div>`;
  }

  function renderCompareBarHtml() {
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
            <button class="btn btn-dark btn-xs ${loopOn ? "btn-crimson" : ""}" id="cmp-loop" title="循环播放批注前后 ${LOOP_HALF} 秒">循环 ±${LOOP_HALF}s</button>
            <button class="btn btn-dark btn-xs" id="cmp-prev" ${cmpIdx === 0 ? "disabled" : ""}>上一条</button>
            <button class="btn btn-dark btn-xs" id="cmp-next" ${cmpIdx >= items.length - 1 ? "disabled" : ""}>下一条</button>
            ${canDecide ? `
              <button class="btn btn-dark btn-xs" data-fb-reopen="${escapeHtml(cur.fb.id)}">退回重修</button>
              <button class="btn btn-crimson btn-xs" data-fb-set="${escapeHtml(cur.fb.id)}" data-to="verified" data-advance="1">已修好 ✓</button>` : ""}
          </div>
        </div>
      </div>`;
  }

  function compareVersions() {
    const list = detail.exports || [];
    const a = list.find((e) => e.url === compareLeftUrl);
    const b = list.find((e) => e.url === compareRightUrl);
    return a && b && a.version !== b.version ? [a.version, b.version] : null;
  }

  function renderDiffBarHtml() {
    if (stageMode !== "compare") return "";
    const vs = compareVersions();
    if (!vs) return "";
    const key = vs.join("|");
    const d = diffCache.get(key);
    const loopBtn = !compareRev ? `<button class="btn btn-dark btn-xs ${loopOn ? "btn-crimson" : ""}" id="cmp-free-loop" title="围绕当前位置循环前后 ${LOOP_HALF} 秒">循环 ±${LOOP_HALF}s</button>` : "";
    if (!d) return `<div class="cmp-diff">${loopBtn}<span class="cmp-diff-text">正在逐帧比对 ${escapeHtml(vs[0])} 与 ${escapeHtml(vs[1])}…</span></div>`;
    if (d.error) return `<div class="cmp-diff">${loopBtn}<span class="cmp-diff-text">逐帧比对没做成：${escapeHtml(d.error)}</span></div>`;
    return `
      <div class="cmp-diff" role="status">
        ${loopBtn}
        <span class="cmp-diff-text"><strong>${escapeHtml(d.headline)}</strong> <span class="cmp-diff-note">${escapeHtml(d.note)}</span></span>
        ${(d.ranges || []).slice(0, 6).map((r) => `<button class="btn btn-dark btn-xs mono" data-diff-seek="${r.startSec}">${fmtTimecode(r.startSec, fps)}–${fmtTimecode(r.endSec, fps)}</button>`).join("")}
      </div>`;
  }

  async function ensureDiff() {
    const vs = compareVersions();
    if (!vs || diffCache.has(vs.join("|"))) return;
    const key = vs.join("|");
    diffCache.set(key, null); // 进行中
    try {
      diffCache.set(key, await api.versionDiff(pid, vs[0], vs[1]));
    } catch (err) {
      diffCache.set(key, { error: err.message || "比对失败" });
    }
    refreshCompareBar();
  }

  async function mountHtmlStage() {
    const host = container.querySelector("#rv-html-stage-host");
    if (!host) return;
    htmlStage?.destroy();
    htmlStage = null;
    const tl = await api.getTimeline(pid).catch(() => null);
    if (!container.querySelector("#rv-html-stage-host") || stageMode !== "html") return;
    const del = detail.project?.delivery || {};
    const dur = tl?.durationSec || 0;
    htmlStage = createStage(host, {
      pid, mode: "html", fps,
      width: tl?.width || del.width || 1080, height: tl?.height || del.height || 1920,
      duration: tl?.durationSec || 0,
      audioUrl: tl?.audio ? `/files/projects/${pid}/${tl.audio}` : null,
    });
    const playBtn = container.querySelector("#rv-html-play");
    htmlStage.onTime((t, playing) => {
      currentSec = t;
      const tc = container.querySelector("#rv-html-tc");
      if (tc) { tc.textContent = fmtTimecode(t, fps); tc.title = `第 ${Math.round(t * fps)} 帧`; }
      if (playBtn) playBtn.textContent = playing ? "暂停" : "播放";
      const scrub = container.querySelector("#rv-html-scrub");
      if (scrub && dur && document.activeElement !== scrub) scrub.value = String((t / dur) * 1000);
      const secInput = container.querySelector("#fb-sec-input");
      if (secInput && document.activeElement !== secInput) secInput.value = t.toFixed(2);
      updateFbContext();
    });
    htmlStage.seek(currentSec);
    container.querySelector("#rv-html-scrub")?.addEventListener("input", (e) => {
      if (dur) htmlStage.seek((Number(e.target.value) / 1000) * dur);
    });
    playBtn?.addEventListener("click", () => (htmlStage.playing ? htmlStage.pause() : htmlStage.play()));
    container.querySelector("#rv-html-back")?.addEventListener("click", () => htmlStage.step(-1));
    container.querySelector("#rv-html-fwd")?.addEventListener("click", () => htmlStage.step(1));
  }

  function renderStageInner() {
    const exportsList = detail.exports || [];
    const curExp = exportsList[selectedExportIdx] || exportsList[0];

    if (stageMode === "single") {
      if (!curExp) return `<div class="empty-state" style="color:#A1A1AA">这个视频还没出片。可以切到「网页实时预览」先看，或者去分镜精修点「生成视频」。</div>`;
      return `
        <div class="video-frame-wrap">
          <video id="rv-video-main" src="${escapeHtml(curExp.url)}" playsinline preload="metadata"></video>
          <div id="rv-safezone-host">${renderSafeZoneSvg()}</div>
          <div class="fb-point-layer" id="rv-point-layer" title="暂停后点一下画面，标出要改的位置"></div>
        </div>`;
    }

    if (stageMode === "html") {
      if (!detail.htmlPlayerUrl) return `<div class="empty-state" style="color:#A1A1AA">该项目无 output_video.html。</div>`;
      setTimeout(mountHtmlStage, 0);
      return `
        <div class="rv-html-stage">
          <div id="rv-html-stage-host" class="rv-html-stage-host"></div>
          <input type="range" class="scrubber rv-html-scrub" id="rv-html-scrub" min="0" max="1000" value="0" aria-label="网页实时预览进度">
          <div class="rv-html-transport" role="toolbar" aria-label="网页实时预览">
            <button class="btn btn-dark btn-xs" id="rv-html-play">播放</button>
            <button class="btn btn-dark btn-xs" id="rv-html-back" aria-label="后退一帧">‹ 帧</button>
            <button class="btn btn-dark btn-xs" id="rv-html-fwd" aria-label="前进一帧">帧 ›</button>
            <span class="timecode-readout mono" id="rv-html-tc">${fmtTimecode(currentSec, fps)}</span>
            <span class="rv-html-note">作品实时运行，带旁白；和成片逐帧一致才算导出正确</span>
          </div>
        </div>`;
    }

    if (stageMode === "compare") {
      const options = [
        ...exportsList.map((e) => ({ label: `本项目 · ${e.version}`, url: e.url })),
        ...allCompareCandidates.filter((c) => c.pid !== pid),
      ];
      const leftLabel = compareRev ? `修订前 · ${compareRev.fromVersion || "首次导出"}` : "版本 A（对照基线）";
      const rightLabel = compareRev ? `修订后 · ${compareRev.toVersion} · ${compareRev.id}` : "版本 B（当前评估）";
      return `
        <div class="compare-grid">
          <div class="compare-slot">
            <div class="compare-slot-head">
              <span class="mono">${escapeHtml(leftLabel)}</span>
              <select class="select" id="cmp-sel-a">
                <option value="">（无前置版本）</option>
                ${options.map((o) => `<option value="${escapeHtml(o.url)}" ${o.url === compareLeftUrl ? "selected" : ""}>${escapeHtml(o.label)}</option>`).join("")}
              </select>
            </div>
            ${compareLeftUrl
              ? `<video id="rv-video-a" src="${escapeHtml(compareLeftUrl)}" playsinline preload="metadata" ${compareAudio !== "left" ? "muted" : ""}></video>`
              : `<div class="empty-state" style="color:#A1A1AA">无前置版本（本次为首次导出）</div>`}
          </div>
          <div class="compare-slot">
            <div class="compare-slot-head">
              <span class="mono">${escapeHtml(rightLabel)}</span>
              <select class="select" id="cmp-sel-b">
                ${options.map((o) => `<option value="${escapeHtml(o.url)}" ${o.url === compareRightUrl ? "selected" : ""}>${escapeHtml(o.label)}</option>`).join("")}
              </select>
            </div>
            ${compareRightUrl
              ? `<video id="rv-video-b" src="${escapeHtml(compareRightUrl)}" playsinline preload="metadata" ${compareAudio !== "right" ? "muted" : ""}></video>`
              : `<div class="empty-state" style="color:#A1A1AA">暂无右侧对照视频</div>`}
          </div>
        </div>
      `;
    }

    const sheet = detail.previews.find((pv) => /contact-sheet\.png$/.test(pv.path));
    if (sheet) {
      setTimeout(() => renderKeyframes(sheet), 0);
      return `<div class="keyframes" id="rv-keyframes"><div class="empty-state" style="color:#A1A1AA">正在载入关键帧…</div></div>`;
    }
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

  /** S14-T1.9：把联系表大图按格子裁开，每格标时间和旁白短句，点击回到播放位置。 */
  async function renderKeyframes(sheet) {
    const host = container.querySelector("#rv-keyframes");
    if (!host) return;
    try {
      const meta = await (await fetch(sheet.url.replace(/\.png$/, ".json"))).json();
      const tl = await api.getTimeline(pid).catch(() => null);
      const img = new Image();
      img.src = sheet.url;
      await img.decode();
      const n = meta.samples.length;
      const cols = meta.columns;
      const rows = Math.ceil(n / cols);
      const margin = 6;
      const pad = 6;
      const tw = (img.naturalWidth - 2 * margin - (cols - 1) * pad) / cols;
      const th = (img.naturalHeight - 2 * margin - (rows - 1) * pad) / rows;
      const vtag = (String(meta.video || "").match(/(v\d{3,})/) || [])[1] || "";
      const lineAt = (sec) => (tl?.sentences || []).find((x) => sec >= x.startSec - 0.05 && sec < x.endSec + 0.25)?.text || "";
      const cellW = 132;
      const scale = cellW / tw;
      host.innerHTML = `
        <div class="keyframes-head">${vtag ? `${escapeHtml(ver(vtag))}的` : ""}全片关键帧 · ${n} 张 · 点一张回到那一刻</div>
        <div class="keyframes-grid">
          ${meta.samples.map((smp, i) => {
            const c = i % cols;
            const r = Math.floor(i / cols);
            const sec = smp.frame / (meta.fps || fps);
            return `
              <button type="button" class="kf" data-kf-sec="${sec}" aria-label="${fmtTimecode(sec, fps)} ${escapeHtml(lineAt(sec))}">
                <span class="kf-img" style="width:${cellW}px;height:${Math.round(th * scale)}px;background-image:url('${escapeHtml(sheet.url)}');background-size:${img.naturalWidth * scale}px ${img.naturalHeight * scale}px;background-position:-${(margin + c * (tw + pad)) * scale}px -${(margin + r * (th + pad)) * scale}px"></span>
                <span class="kf-meta mono" title="${escapeHtml(smp.sceneId)}">${escapeHtml(sceneName(smp.sceneId))} · ${fmtTimecode(sec, fps)}</span>
                <span class="kf-line">${escapeHtml(lineAt(sec))}</span>
              </button>`;
          }).join("")}
        </div>`;
      host.querySelectorAll("[data-kf-sec]").forEach((b) => b.addEventListener("click", () => {
        const sec = Number(b.dataset.kfSec);
        const idx = (detail.exports || []).findIndex((e) => e.version === vtag);
        if (idx >= 0) selectedExportIdx = idx;
        stageMode = "single";
        currentSec = sec;
        refreshStage();
        refreshHeaderActions();
      }));
    } catch {
      host.innerHTML = `<div class="contact-gallery">${detail.previews.map((pv) => `
        <div class="contact-item"><div class="contact-caption mono">${escapeHtml(pv.path)}</div>
        <img src="${escapeHtml(pv.url)}" alt="${escapeHtml(pv.name)}"></div>`).join("")}</div>`;
    }
  }

  function renderRightPanelHtml() {
    if (rightTab === "feedback") {
      const fbItems = detail.feedback || [];
      const scenes = detail.storyboard?.scenes || detail.timing?.acts || [];
      return `
        ${renderRevisionCard()}
        <div class="panel panel-tight">
          <div class="section-head" style="margin-bottom:10px">
            <h3 class="section-title">记一条批注</h3>
            <span class="mono fb-ctx" id="fb-ctx" aria-live="polite"></span>
          </div>
          <p class="fb-howto">暂停 → 在画面上点要改的位置 → 说一句。版本、镜头、旁白和截图会自动带上。</p>
          <details class="fb-cells">
            <summary>不用鼠标标位置</summary>
            <div class="fb-cells-grid" role="group" aria-label="在画面上标出大致位置（可选）"><button type="button" data-fb-cell="0.1667,0.1667" aria-label="位置：左上">左上</button><button type="button" data-fb-cell="0.5000,0.1667" aria-label="位置：中上">中上</button><button type="button" data-fb-cell="0.8333,0.1667" aria-label="位置：右上">右上</button><button type="button" data-fb-cell="0.1667,0.5000" aria-label="位置：左中">左中</button><button type="button" data-fb-cell="0.5000,0.5000" aria-label="位置：正中">正中</button><button type="button" data-fb-cell="0.8333,0.5000" aria-label="位置：右中">右中</button><button type="button" data-fb-cell="0.1667,0.8333" aria-label="位置：左下">左下</button><button type="button" data-fb-cell="0.5000,0.8333" aria-label="位置：中下">中下</button><button type="button" data-fb-cell="0.8333,0.8333" aria-label="位置：右下">右下</button></div>
          </details>
          <form id="fb-form" style="display:flex;flex-direction:column;gap:9px">
            <div class="field">
              <label class="visually-hidden" for="fb-comment-input">意见</label>
              <textarea class="textarea" id="fb-comment-input" name="comment" rows="2" required placeholder="例如：30 天晚半拍出现，让观众先读左边"></textarea>
            </div>
            <fieldset class="fb-scope">
              <legend class="visually-hidden">作用范围</legend>
              <label><input type="radio" name="scope" value="local-project" checked> 仅此处</label>
              <label><input type="radio" name="scope" value="style-spec"> 以后同风格都这样做</label>
            </fieldset>
            <details class="fb-more">
              <summary>更多（时间、维度、级别、所属幕、归因）</summary>
            <div class="form-grid-3">
              <div class="field">
                <label class="field-label" for="fb-sec-input">时间 (秒)</label>
                <input class="input mono" id="fb-sec-input" name="timeSec" type="number" step="0.01" min="0" value="${currentSec.toFixed(2)}">
              </div>
              <div class="field">
                <label class="field-label" for="fb-cat">维度</label>
                <select class="select" name="category" id="fb-cat">
                  <option value="动效">动效</option>
                  <option value="质感">质感</option>
                  <option value="字幕">字幕</option>
                  <option value="音频">音频</option>
                  <option value="构图">构图</option>
                  <option value="脚本">脚本</option>
                </select>
              </div>
              <div class="field">
                <label class="field-label" for="fb-sev">级别</label>
                <select class="select" name="severity" id="fb-sev">
                  <option value="suggest">建议</option>
                  <option value="must">必改</option>
                </select>
              </div>
            </div>
            <div class="form-grid-2">
              <div class="field">
                <label class="field-label" for="fb-scene">所属幕/Scene</label>
                <select class="select" name="sceneId" id="fb-scene">
                  <option value="">自动（按时间）</option>
                  ${scenes.map((s) => `<option value="${escapeHtml(s.sceneId || s.id)}">${escapeHtml(s.sceneId || s.id)} · ${escapeHtml(s.title || "")}</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label class="field-label" for="fb-attr">归因 (PRD §14.1)</label>
                <select class="select" name="attribution" id="fb-attr">
                  <option value="local-project">项目局部 (local-project)</option>
                  <option value="expression">表达策略 (expression)</option>
                  <option value="recipe">配方组件 (recipe)</option>
                  <option value="style-spec">风格规范 (style-spec)</option>
                  <option value="global-aesthetic">全局审美 (global-aesthetic)</option>
                  <option value="tooling">流程工具 (tooling)</option>
                </select>
              </div>
            </div>
            </details>
            <button class="btn btn-primary btn-sm btn-block" type="submit">记下这条批注</button>
          </form>
        </div>

        <div class="panel panel-tight">
          <div class="section-head" style="margin-bottom:10px">
            <h3 class="section-title">批注列表 (${fbItems.length})</h3>
          </div>
          ${renderHandoffActions(fbItems)}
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
      const q = detail.qc;
      const pending = q ? q.items.filter((it) => it.state === "fail" || it.state === "needs-review") : [];
      const passed = q ? q.items.filter((it) => it.state === "pass") : [];
      const untested = q ? q.items.filter((it) => it.state === "not-tested" || it.state === "not-applicable") : [];
      const jumpBtns = (it) => (it.jumps || []).slice(0, 8).map((j) => {
        const sec = Number(j.frame) / fps;
        return `<button type="button" class="btn btn-xs qc-jump" data-qc-jump="${Number(j.frame)}" title="${j.startFrame != null ? `问题段第 ${Number(j.startFrame)}–${Number(j.endFrame)} 帧，跳到其中最明显的第 ${Number(j.frame)} 帧` : `第 ${Number(j.frame)} 帧${j.endFrame != null ? `–${Number(j.endFrame)}` : ""}`}">跳到 ${fmtTimecode(sec, fps)}</button>`;
      }).join("");
      const qcRow = (it) => `
        <div class="qc-item qc-item--${escapeHtml(it.state)}">
          <div class="qc-item-head">
            <span class="status-dot ${dotCls(it.state)}"></span>
            <strong>${escapeHtml(it.title)}</strong>
            <span class="qc-item-src">${escapeHtml(it.reportLabel)} · ${escapeHtml(it.stateLabel)}</span>
          </div>
          ${it.text ? `<div class="qc-item-text">${escapeHtml(it.text)}</div>` : ""}
          ${it.meaning ? `<div class="qc-item-meaning">${escapeHtml(it.meaning)}</div>` : ""}
          ${it.hint ? `<div class="qc-item-hint">${escapeHtml(it.hint)}</div>` : ""}
          ${(it.jumps || []).length ? `<div class="qc-jumps">${jumpBtns(it)}</div>` : ""}
        </div>`;
      const smallRow = (it) => `
        <div class="check-row">
          <span>${escapeHtml(it.title)} <span class="qc-item-src">${escapeHtml(it.reportLabel)}</span></span>
          <span class="check-row-val"><span title="${escapeHtml(it.detail || "")}">${escapeHtml(it.text || it.stateLabel)}</span><span class="status-dot ${dotCls(it.state)}"></span></span>
        </div>`;
      const rawReports = checks.map((c) => `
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
            </div>`).join("");
      return `
        <div class="panel panel-tight">
          <div class="section-head">
            <h3 class="section-title">质检结论</h3>
            <button class="btn btn-xs" id="rv-rerun-check">重新检查</button>
          </div>
          ${q ? `
            <div class="qc-verdict qc-verdict--${escapeHtml(q.verdict)}" role="status">
              <div class="qc-verdict-headline">${escapeHtml(q.headline)}</div>
              <div class="qc-verdict-sub">成片 ${escapeHtml(q.version || "—")}${q.frames ? ` · ${q.frames} 帧` : ""}</div>
            </div>
            ${[...(q.stale || []), ...(q.missing || [])].map((s) => `<div class="qc-blocker">${escapeHtml(s.text)}</div>`).join("")}
            ${pending.map(qcRow).join("")}
            ${passed.length ? `
              <details class="qc-fold">
                <summary>其余 ${passed.length} 项通过</summary>
                ${passed.map(smallRow).join("")}
              </details>` : ""}
            ${untested.length ? `
              <details class="qc-fold">
                <summary>${untested.length} 项未测或不适用（不等于通过）</summary>
                ${untested.map(smallRow).join("")}
              </details>` : ""}
          ` : `<div class="qc-verdict qc-verdict--review" role="status">
              <div class="qc-verdict-headline">可审看成片｜质检记录缺失</div>
              <div class="qc-verdict-sub">${(detail.exports || []).length ? `成片 ${escapeHtml(detail.exports[detail.exports.length - 1].version)} 可以正常播放和批注。` : ""}这是早期的导演手工项目，没有 project.json，渲染时没有留下质检记录，所以这里无法给出结论，也不能在工作台批准。要补齐，请让 Agent 为它补建工程记录后重新检查；如果只是参考标杆，可以忽略。</div>
            </div>`}

          ${rs.runCount || rs.cacheEntries ? `
            <div class="mono" style="font-size:11px;color:#71717A;margin-top:10px">
              执行记录 ${rs.runCount || 0} 次 · 累计耗时 ${rs.totalDurationMs || 0} ms · 缓存 ${rs.cacheValidEntries || 0}/${rs.cacheEntries || 0}
            </div>` : ""}
          ${checks.length ? `
            <details class="qc-fold">
              <summary>原始数据（${checks.length} 份报告）</summary>
              ${rawReports}
            </details>` : `<div class="empty-state" style="padding:18px">暂无 checks/*.json 报告。</div>`}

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

    if (rightTab === "delivery") {
      const isApproved = detail.project?.status === "approved";
      const delivs = detail.deliverables || [];
      const fmtSize = (bytes) => {
        const b = Number(bytes || 0);
        if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
        return `${Math.max(1, Math.round(b / 1024))} KB`;
      };
      const cv = detail.cover;
      const exps = detail.exports || [];
      const deliverVer = (isApproved && detail.project?.approval?.version) || exps[exps.length - 1]?.version || null;
      const coverPanel = `
          <div class="panel panel-tight">
            <div class="section-head" style="margin-bottom:8px">
              <h3 class="section-title">封面</h3>
              ${cv && deliverVer ? `<span class="status-pill"><span class="status-dot ${cv.version === deliverVer ? "dot-pass" : "dot-warn"}"></span>${cv.version === deliverVer ? "随交付包导出" : "版本不一致"}</span>` : ""}
            </div>
            ${cv ? `
              <div class="cover-card">
                ${cv.url ? `<img class="cover-thumb" src="${escapeHtml(cv.url)}" alt="封面：${escapeHtml(cv.version)} 第 ${Number(cv.frame)} 帧">` : ""}
                <div class="cover-meta">
                  <div class="mono">${escapeHtml(cv.version)} · 第 ${Number(cv.frame)} 帧（${fmtTimecode(Number(cv.frame) / fps, fps)}）</div>
                  <div>${Number(cv.width) || "?"}×${Number(cv.height) || "?"} 原尺寸 PNG</div>
                  <div style="color:#71717A">${escapeHtml(String(cv.setAt || "").replace("T", " "))}</div>
                  ${deliverVer && cv.version !== deliverVer ? `<div class="qc-item-hint">封面来自 ${escapeHtml(cv.version)}，交付的是 ${escapeHtml(deliverVer)}，交付包不会放入；请对 ${escapeHtml(deliverVer)} 重新设置。</div>` : ""}
                </div>
              </div>` : `<p class="cover-empty">还没有设置封面。不设时平台会用首帧或自动选帧。</p>`}
            <p class="cover-help">${cv ? "更换" : "设置"}：在播放器里定位到想要的画面，点「设为封面」或按 C。</p>
          </div>`;
      const lastExp = exps[exps.length - 1] || null;
      const variants = lastExp?.variants || [];
      const alpha = variants.find((v) => v.kind === "alpha");
      const htmlPkg = variants.find((v) => v.kind === "html");
      const engine = detail.project?.engine;
      const inferred = Boolean(detail.project?.inferred);
      const htmlReason = inferred ? "早期手工项目没有工程记录，不能生成"
        : (!["html-director", "hyperframes"].includes(engine) ? `${engine} 引擎不支持 HTML 作品包` : (!lastExp ? "还没有成片" : ""));
      const purposes = `
          <div class="panel panel-tight">
            <div class="section-head" style="margin-bottom:8px"><h3 class="section-title">按用途交付</h3>
              <span class="mono" style="font-size:11px;color:#71717A">${lastExp ? `最新 ${escapeHtml(lastExp.version)}` : "暂无成片"}</span></div>
            <ul class="deliver-purposes">
              <li class="${lastExp ? "" : "is-off"}"><span class="dp-name">发审片 MP4</span>
                ${lastExp ? `<a class="btn btn-xs" href="${escapeHtml(lastExp.url)}" download="${escapeHtml(pid + "-" + lastExp.version + ".mp4")}">下载</a>` : `<span class="dp-why">还没有成片</span>`}</li>
              <li class="${inferred ? "is-off" : ""}"><span class="dp-name">交可编辑工程</span>
                ${inferred ? `<span class="dp-why">早期手工项目没有工程记录</span>` : `<span class="dp-why">在下面生成交付包（ZIP 里含工程、分镜、授权清单与质检）</span>`}</li>
              <li class="${alpha ? "" : "is-off"}"><span class="dp-name">透明叠加素材</span>
                ${alpha ? `<a class="btn btn-xs" href="${escapeHtml(alpha.url)}" download>下载 MOV</a>` : `<span class="dp-why">${detail.project?.delivery?.alpha ? "透明母版还没渲染" : "不是透明项目（建项目时选透明背景才会出 ProRes 4444）"}</span>`}</li>
              <li class="${htmlPkg || !htmlReason ? "" : "is-off"}"><span class="dp-name">HTML 作品包</span>
                ${htmlPkg ? `<a class="btn btn-xs" href="${escapeHtml(htmlPkg.url)}" download>下载</a>`
                  : (htmlReason ? `<span class="dp-why">${escapeHtml(htmlReason)}</span>` : `<button class="btn btn-xs" id="rv-make-html">生成（双击离线可播）</button>`)}</li>
            </ul>
          </div>`;
      return `
        <div style="display:flex;flex-direction:column;gap:12px">
          ${purposes}
          <div class="panel panel-tight">
            <div class="section-head" style="margin-bottom:8px">
              <h3 class="section-title" title="PRD §12.3 五类交付物">交付包</h3>
              <span class="status-pill"><span class="status-dot ${isApproved ? "dot-pass" : "dot-warn"}"></span>${isApproved ? "已验收" : "还没验收（先出草案）"}</span>
            </div>
            <p style="font-size:12px;color:#52525B;margin:0 0 10px 0;line-height:1.5">
              把成片、可编辑工程、分镜、素材授权清单和检查报告打成一个压缩包；授权不清楚或仅供参考的素材会被拦下，不会混进商用交付。
            </p>
            ${exps.find(x => x.version === deliverVer)?.render?.engine === "remotion-edit" ? `
              <label style="display:block;margin:8px 0;font-size:12px">
                <input type="checkbox" id="rv-full-backup" ${delivering ? "disabled" : ""}>
                另存本地剪辑备份（含引用原件和字体文件，占用额外磁盘，不放入交付 ZIP）
              </label>` : ""}
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              ${isApproved ? `
                <button class="btn btn-primary btn-sm" id="rv-deliver-official" ${delivering ? "disabled" : ""}>${delivering ? "正在归档…" : "生成正式交付包 (ZIP)"}</button>
              ` : `
                <button class="btn btn-sm" id="rv-deliver-draft" ${delivering ? "disabled" : ""}>${delivering ? "正在归档…" : "导出草案交付包 (ZIP)"}</button>
                <span style="font-size:11px;color:#B45309;align-self:center">请先点击顶部「批准为正式成片」后再导正式版</span>
              `}
            </div>
          </div>
          ${coverPanel}

          <div class="panel panel-tight">
            <div class="section-head" style="margin-bottom:8px">
              <h3 class="section-title">历史交付版本 (${delivs.length})</h3>
            </div>
            ${delivs.length ? delivs.map((d) => {
              const cc = d.categoryCounts || {};
              return `
                <div style="padding:8px 0;border-bottom:1px solid rgba(24,24,27,0.08);font-size:12px">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                    <span class="mono" style="font-weight:600">${escapeHtml(d.version)}</span>
                    <span class="status-pill"><span class="status-dot ${d.draft ? "dot-warn" : "dot-pass"}"></span>${d.draft ? "草案 draft" : "正式 approved"}</span>
                  </div>
                  <div class="mono" style="font-size:11px;color:#71717A;margin:4px 0">
                    ${escapeHtml((d.createdAt || "").replace("T", " "))} · ${fmtSize(d.zipBytes)} · 成片${cc.video || 0}/工程${cc.editable || 0}/清单${cc.storyboardAssets || 0}/质检${cc.qualityReports || 0}
                  </div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px">
                    ${d.zipUrl ? `<a class="btn btn-xs btn-primary" href="${escapeHtml(d.zipUrl)}" download="${escapeHtml(d.zipName || "")}">下载 ZIP</a>` : ""}
                    ${d.deliveryMdUrl ? `<a class="btn btn-xs" href="${escapeHtml(d.deliveryMdUrl)}" target="_blank" rel="noopener">DELIVERY.md</a>` : ""}
                    ${d.manifestUrl ? `<a class="btn btn-xs" href="${escapeHtml(d.manifestUrl)}" target="_blank" rel="noopener">Manifest</a>` : ""}
                  </div>
                </div>
              `;
            }).join("") : `<div class="empty-state" style="padding:14px">暂无交付归档记录，点击上方按钮导出首份交付包。</div>`}
          </div>

          <div class="panel panel-tight" id="rv-triage-panel">
            ${renderTriageInnerHtml()}
          </div>
        </div>
      `;
    }

    return `
      <div class="panel panel-tight" style="display:flex;flex-direction:column;gap:12px">
        <div class="section-head" style="margin-bottom:0">
          <h3 class="section-title">导演与工程摘要</h3>
          <button class="btn btn-xs" id="rv-open-static">导出审核页</button>
        </div>
        <div style="font-size:12px;color:#52525B;line-height:1.7">
          <div>项目：<strong style="color:#18181B">${escapeHtml(detail.project.title)}</strong></div>
          <div title="${escapeHtml(pid)} · ${escapeHtml(detail.project.engine)} · ${escapeHtml(detail.project.timingDriver)}">${escapeHtml(aspectName(detail.project?.delivery?.width, detail.project?.delivery?.height))} · ${detail.project.timingDriver === "speech" ? "跟着口播走" : "不跟口播"}</div>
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
        if (advance) {
          advanceCmp();
          seekBoth(currentSec);
        }
        refreshCompareBar();
        refreshSidePanel();
        renderScrubberMarkers();
      } catch (err) {
        ctx.toast(err.message || "退回失败", true);
      }
    });
  }

  function bindVideoEvents() {
    const mainVid = container.querySelector("#rv-video-main");
    const vidA = container.querySelector("#rv-video-a");
    const vidB = container.querySelector("#rv-video-b");
    const playBtn = container.querySelector("#rv-btn-play");
    const master = stageMode === "compare" ? (vidB || vidA) : mainVid;

    if (master) {
      master.playbackRate = playbackRate;
      if (vidA && vidA !== master) vidA.playbackRate = playbackRate;

      master.addEventListener("timeupdate", () => {
        const loopCenter = compareRev ? Number(compareItems()[cmpIdx]?.fb.timeSec || 0) : freeLoopCenter;
        if (loopOn && stageMode === "compare" && loopCenter != null && !master.paused) {
          const center = loopCenter;
          const lo = Math.max(0, center - LOOP_HALF);
          if (master.currentTime > center + LOOP_HALF || master.currentTime < lo - 0.3) {
            getCompareVideos().forEach((v) => { v.currentTime = lo; });
          }
        }
        syncTimecodeUI(master.currentTime);
        if (stageMode === "compare" && vidA && vidB && Math.abs(vidA.currentTime - master.currentTime) > 0.12) {
          vidA.currentTime = Math.min(master.currentTime, vidA.duration || master.currentTime);
        }
      });
      master.addEventListener("loadedmetadata", () => {
        if (currentSec > 0 && currentSec < master.duration) master.currentTime = currentSec;
        syncTimecodeUI(master.currentTime);
        renderScrubberMarkers();
      });
      master.addEventListener("play", () => { if (playBtn) playBtn.textContent = "暂停"; });
      master.addEventListener("pause", () => { if (playBtn) playBtn.textContent = "播放"; });
    }
    if (stageMode === "compare" && vidA && vidA !== master) {
      vidA.addEventListener("loadedmetadata", () => {
        if (currentSec > 0 && currentSec < vidA.duration) vidA.currentTime = currentSec;
      });
    }
    applyCompareAudioMute();
    bindPointCapture();

    container.querySelector("#cmp-sel-a")?.addEventListener("change", (e) => {
      compareLeftUrl = e.target.value;
      refreshStage();
    });
    container.querySelector("#cmp-sel-b")?.addEventListener("change", (e) => {
      compareRightUrl = e.target.value;
      refreshStage();
    });
  }

  /** S14-T1.6：暂停时点画面记下位置（按视频实际显示区域换算成 0–1，避开黑边）。 */
  function drawPointMarker() {
    const layer = container.querySelector("#rv-point-layer");
    const v = container.querySelector("#rv-video-main");
    if (!layer || !v) return;
    layer.innerHTML = "";
    if (!fbPoint || !v.videoWidth) return;
    const box = displayedBox(v);
    const dot = document.createElement("span");
    dot.className = "fb-point-dot";
    dot.style.left = `${box.x + fbPoint.x * box.w}px`;
    dot.style.top = `${box.y + fbPoint.y * box.h}px`;
    layer.appendChild(dot);
  }

  function displayedBox(v) {
    const r = v.getBoundingClientRect();
    const vr = v.videoWidth / v.videoHeight;
    const er = r.width / r.height;
    const w = vr > er ? r.width : r.height * vr;
    const h = vr > er ? r.width / vr : r.height;
    return { x: (r.width - w) / 2, y: (r.height - h) / 2, w, h, left: r.left, top: r.top };
  }

  function bindPointCapture() {
    const layer = container.querySelector("#rv-point-layer");
    const v = container.querySelector("#rv-video-main");
    if (!layer || !v) return;
    layer.addEventListener("click", () => {
      if (!v.paused) { v.pause(); return; }
    });
    layer.addEventListener("pointerdown", (e) => {
      if (!v.paused || !v.videoWidth) return;
      const b = displayedBox(v);
      const x = (e.clientX - b.left - b.x) / b.w;
      const y = (e.clientY - b.top - b.y) / b.h;
      if (x < 0 || x > 1 || y < 0 || y > 1) return;
      fbPoint = { x: Number(x.toFixed(4)), y: Number(y.toFixed(4)) };
      drawPointMarker();
      if (rightTab !== "feedback") { rightTab = "feedback"; refreshSidePanel(); }
      updateFbContext();
      container.querySelector("#fb-comment-input")?.focus();
    });
    v.addEventListener("play", () => { fbPoint = null; drawPointMarker(); updateFbContext(); });
    // 键盘等价操作：九宫格按钮标大致位置（暂停当前画面）
    // 委托在侧栏宿主上：它随审片页每次渲染重建，切侧栏标签只换内容，监听不丢也不重复
    const sideHost = container.querySelector("#rv-side-host");
    if (!sideHost || sideHost.dataset.fbCellsBound) return;
    sideHost.dataset.fbCellsBound = "1";
    sideHost.addEventListener("click", (e) => {
      const b = e.target.closest?.("[data-fb-cell]");
      if (!b) return;
      const vid = container.querySelector("#rv-video-main");
      if (vid && !vid.paused) vid.pause();
      const [x, y] = b.dataset.fbCell.split(",").map(Number);
      fbPoint = { x, y };
      container.querySelectorAll("[data-fb-cell]").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
      drawPointMarker();
      updateFbContext();
    });
  }

  function updateFbContext() {
    const el = container.querySelector("#fb-ctx");
    if (!el) return;
    const exp = viewedExport();
    el.textContent = `${fmtTimecode(currentSec, fps)} · ${exp ? exp.version : (stageMode === "html" ? "当前工程（未导出）" : "非本项目成片")} · ${fbPoint ? `位置 ${Math.round(fbPoint.x * 100)}%, ${Math.round(fbPoint.y * 100)}%` : "暂停后点画面可标位置"}`;
  }

  function refreshHeaderActions() {
    const host = container.querySelector("#rv-header-actions");
    if (!host) return;
    const exportsList = detail.exports || [];
    const curExp = exportsList[selectedExportIdx] || exportsList[0];
    host.innerHTML = `
      ${curExp ? `<a class="btn btn-sm" id="rv-download-mp4" href="${escapeHtml(curExp.url)}" download="${escapeHtml(pid + '-' + curExp.version + '.mp4')}">下载${escapeHtml(ver(curExp.version))}</a>` : ""}
      ${(curExp?.variants || []).map((v) => v.kind === "alpha-sheet"
        ? `<a class="btn btn-sm" data-variant="${escapeHtml(v.kind)}" href="${escapeHtml(v.url)}" target="_blank" rel="noopener" title="同几帧分别叠在棋盘格、纯白、纯黑上，检查半透明边缘">${escapeHtml(v.label)}</a>`
        : `<a class="btn btn-sm" data-variant="${escapeHtml(v.kind)}" href="${escapeHtml(v.url)}" download="${escapeHtml(pid + '-' + v.name)}" title="${escapeHtml(v.name)}（${(v.sizeBytes / 1048576).toFixed(1)} MB）">下载${escapeHtml(v.label)}</a>`).join("")}
      ${detail.project.status === "awaiting_review"
        ? `<button class="btn btn-primary btn-sm" id="rv-btn-approve">批准为正式成片</button>`
        : (detail.project.status === "approved"
          ? `<span class="status-pill"><span class="status-dot dot-pass"></span>已批准 (${escapeHtml(detail.project.approval?.approvedBy || "user")})</span>`
          : "")}
      <button class="btn btn-sm" id="rv-goto-sb">编辑分镜与脚本 →</button>
    `;
    host.querySelector("#rv-goto-sb")?.addEventListener("click", () => ctx.navigate("storyboard", pid));
    host.querySelector("#rv-btn-approve")?.addEventListener("click", () => {
      const q = detail.qc || { verdict: "blocked", headline: "缺少质检结论", items: [], stale: [], missing: [] };
      const exps = detail.exports || [];
      const target = exps.find((e) => e.version === q.version) || exps[exps.length - 1] || null;
      const viewing = viewedExport();
      const reviewItems = (q.items || []).filter((it) => it.state === "needs-review");
      const blockers = [...(q.stale || []), ...(q.missing || []),
        ...(q.items || []).filter((it) => it.state === "fail").map((it) => ({ text: `${it.title}：${it.text || it.stateLabel}` }))];
      const unverified = (detail.feedback || []).filter((it) => ["open", "reopened", "fixed", "in_progress"].includes(it.status));
      const durSec = q.frames ? q.frames / fps : null;
      const fmtTime = (d) => d.toLocaleString("zh-CN", { hour12: false });
      const whenText = target?.renderedAt
        ? `渲染于 ${fmtTime(new Date(target.renderedAt))}`
        : (target?.mtime ? `文件修改于 ${fmtTime(new Date(target.mtime * 1000))}` : "渲染时间未知");
      const canSubmit = target && !blockers.length;
      const whyDisabled = !target ? "项目还没有导出成片，无法批准。"
        : (blockers.length ? "有阻断项，处理后才能批准。" : (reviewItems.length ? "勾选「以上各项我已看过」后才能批准。" : ""));
      ctx.openModal("批准成片为正式交付版本", `
        <form id="rv-approve-form" style="display:flex;flex-direction:column;gap:12px">
          <div class="approve-target">
            <div class="approve-target-ver">${escapeHtml(ver(target?.version || "") || "—")}</div>
            <div class="approve-target-meta">
              ${durSec ? `时长 ${fmtTimecode(durSec, fps)}` : "时长未知"} · ${escapeHtml(whenText)}
              <div>质检：${escapeHtml(q.headline)}</div>
            </div>
          </div>
          ${viewing && target && viewing.version !== target.version
            ? `<div class="qc-item-hint">你当前播放的是 ${escapeHtml(viewing.version)}，批准的对象是最新版 ${escapeHtml(target.version)}。</div>` : ""}
          ${blockers.length ? `
            <div class="error-banner">
              <strong>有 ${blockers.length} 项阻断，处理后才能批准：</strong>
              <ul class="approve-list">${blockers.map((b) => `<li>${escapeHtml(b.text)}</li>`).join("")}</ul>
            </div>` : ""}
          ${!blockers.length && reviewItems.length ? `
            <div class="approve-review">
              <div style="font-weight:600;margin-bottom:4px">这一版有 ${reviewItems.length} 处需复核：</div>
              <ul class="approve-list">${reviewItems.map((it) => `<li><strong>${escapeHtml(it.title)}</strong>：${escapeHtml(it.text || "")}</li>`).join("")}</ul>
              <label class="approve-ack"><input type="checkbox" id="rv-ap-ack"> 以上各项我已看过</label>
            </div>` : ""}
          ${unverified.length
            ? `<div class="qc-item-hint">还有 ${unverified.length} 条批注没有确认「已修好」，批准不会阻止，但请确认它们不影响交付。</div>` : ""}
          <div class="field">
            <label><input type="checkbox" id="rv-human-review"> 我已人工复核本版画面、内容和适用的声音（没有独立评审时必选）</label>
            <label class="field-label" for="rv-ap-by">批准人</label>
            <input class="input" id="rv-ap-by" name="approvedBy" value="user" required>
          </div>
          <div class="field">
            <label class="field-label" for="rv-ap-note">签收说明（可选）</label>
            <input class="input" id="rv-ap-note" name="note" placeholder="例如：已复核视听效果，同意作为正式成片交付">
          </div>
          <div style="display:flex;justify-content:flex-end;align-items:center;gap:8px">
            <span id="rv-ap-why" class="approve-why" aria-live="polite">${escapeHtml(whyDisabled)}</span>
            <button type="button" class="btn btn-ghost" id="rv-ap-cancel">取消</button>
            <button type="submit" class="btn btn-primary" id="rv-ap-submit" aria-describedby="rv-ap-why" ${canSubmit && !reviewItems.length ? "" : "disabled"}>批准${escapeHtml(ver(target?.version || ""))}</button>
          </div>
        </form>
      `);
      const submitBtn = document.getElementById("rv-ap-submit");
      document.getElementById("rv-ap-ack")?.addEventListener("change", (e) => {
        if (submitBtn) submitBtn.disabled = !(canSubmit && e.currentTarget.checked);
        const why = document.getElementById("rv-ap-why");
        if (why && canSubmit) why.textContent = e.currentTarget.checked ? "" : whyDisabled;
      });
      document.getElementById("rv-ap-cancel")?.addEventListener("click", () => ctx.closeModal());
      document.getElementById("rv-approve-form")?.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        if (submitBtn?.disabled) return;
        const fd = new FormData(ev.currentTarget);
        const acked = document.getElementById("rv-ap-ack")?.checked;
        try {
          const out = await api.approveProject(pid, {
            approvedBy: String(fd.get("approvedBy") || "user").trim(),
            note: String(fd.get("note") || "").trim(),
            version: target.version,
            humanReview: document.getElementById("rv-human-review").checked,
            acknowledged: acked ? (q.needsReview || []) : [],
          });
          ctx.closeModal();
          const acc = out.acceptedTasks || [];
          ctx.toast(`已批准${ver(target.version)}${acc.length ? `，对应的任务也已验收` : ""}`);
          if (out.detail) detail = out.detail;
          else detail.project = out.project;
          refreshHeaderActions();
          refreshSidePanel();
        } catch (err) {
          ctx.toast(err.message || "批准失败", true);
        }
      });
    });
  }

  function refreshCompareBar() {
    const host = container.querySelector("#rv-compare-bar-host");
    if (!host) return;
    host.innerHTML = renderCompareBarHtml() + renderDiffBarHtml();
    if (stageMode === "compare" && compareVersions() && !diffCache.has(compareVersions().join("|"))) ensureDiff();
    host.querySelectorAll("[data-diff-seek]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = Number(btn.dataset.diffSeek);
        freeLoopCenter = t + LOOP_HALF / 2;
        seekBoth(Math.max(0, t - 0.5));
      });
    });
    host.querySelector("#cmp-free-loop")?.addEventListener("click", (e) => {
      loopOn = !loopOn;
      e.currentTarget.classList.toggle("btn-crimson", loopOn);
      if (!loopOn) return;
      freeLoopCenter = currentSec;
      getCompareVideos().forEach((v) => {
        v.currentTime = Math.max(0, currentSec - LOOP_HALF);
        v.playbackRate = playbackRate;
        v.play().catch(() => {});
      });
    });
    host.querySelectorAll("[data-cmp-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        cmpIdx = Number(btn.dataset.cmpIdx);
        currentSec = Number(compareItems()[cmpIdx]?.fb.timeSec || 0);
        seekBoth(currentSec);
        refreshCompareBar();
      });
    });
    const stepCmp = (delta) => {
      const items = compareItems();
      cmpIdx = Math.min(Math.max(cmpIdx + delta, 0), items.length - 1);
      currentSec = Number(items[cmpIdx]?.fb.timeSec || 0);
      seekBoth(currentSec);
      refreshCompareBar();
    };
    host.querySelector("#cmp-prev")?.addEventListener("click", () => stepCmp(-1));
    host.querySelector("#cmp-next")?.addEventListener("click", () => stepCmp(1));
    host.querySelector("#cmp-loop")?.addEventListener("click", (e) => {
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
    host.querySelectorAll(".cmp-clamp").forEach((el) => {
      el.addEventListener("click", () => el.classList.toggle("is-open"));
    });
    host.querySelector("#cmp-exit")?.addEventListener("click", () => {
      compareRev = null;
      refreshCompareBar();
    });
    host.querySelectorAll("[data-fb-set]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const out = await api.updateFeedback(pid, btn.dataset.fbSet, { status: btn.dataset.to });
          detail.feedback = out.items;
          detail.agentPrompt = out.agentPrompt;
          triageData = null;
          if (btn.dataset.advance) {
            advanceCmp();
            seekBoth(currentSec);
          }
          refreshCompareBar();
          refreshSidePanel();
          renderScrubberMarkers();
        } catch (err) {
          ctx.toast(err.message || "更新失败", true);
        }
      });
    });
    host.querySelectorAll("[data-fb-reopen]").forEach((btn) => {
      btn.addEventListener("click", () => openReopenModal(btn.dataset.fbReopen, { advance: true }));
    });
  }

  function refreshControlsUI() {
    const host = container.querySelector("#rv-controls-host");
    if (!host) return;
    if (stageMode !== "single" && stageMode !== "compare") {
      host.innerHTML = "";
      return;
    }
    const vid = getActiveVideoEl();
    const isPlaying = vid ? !vid.paused : false;
    host.innerHTML = `
      <div class="stage-controls">
        <div class="scrubber-wrap">
          <input type="range" class="scrubber" id="rv-scrubber" min="0" max="1000" value="0">
          <div class="scrubber-markers" id="rv-scrubber-markers"></div>
        </div>
        <div class="controls-row">
          <div class="controls-group">
            <button class="btn btn-dark btn-xs" id="rv-btn-play">${isPlaying ? "暂停" : "播放"}</button>
            <button class="btn btn-dark btn-xs" id="rv-step-back" aria-label="后退一帧">‹ 帧</button>
            <button class="btn btn-dark btn-xs" id="rv-step-fwd" aria-label="前进一帧">帧 ›</button>
            <span class="timecode-readout mono" id="rv-tc-readout" title="第 ${Math.round(currentSec * fps)} 帧">${fmtTimecode(currentSec, fps)}</span>
          </div>
          <div class="controls-group">
            ${stageMode === "compare" ? `
              <button class="btn btn-dark btn-xs ${compareAudio === "left" ? "btn-crimson" : ""}" data-cmp-audio="left" title="监听左侧旧版音频">听左</button>
              <button class="btn btn-dark btn-xs ${compareAudio === "right" ? "btn-crimson" : ""}" data-cmp-audio="right" title="监听右侧新版音频">听右</button>
              <button class="btn btn-dark btn-xs ${compareAudio === "mute" ? "btn-crimson" : ""}" data-cmp-audio="mute" title="全部静音">静音</button>
            ` : ""}
            <button class="btn btn-dark btn-xs ${showSafeZones ? "btn-crimson" : ""}" id="rv-btn-safezone">安全区</button>
            ${[0.5, 1.0, 1.5].map((r) => `<button class="btn btn-dark btn-xs mono ${playbackRate === r ? "btn-crimson" : ""}" data-rate="${r}">${r}x</button>`).join("")}
            <button class="btn btn-dark btn-xs" id="rv-btn-cover" title="把当前帧设为封面（快捷键 C）" aria-keyshortcuts="C">设为封面</button>
            <button class="btn btn-dark btn-xs" id="rv-btn-to-desk" title="在「镜头精修」里打开这一刻所在的镜头和旁白">在分镜中打开此处</button>
            <button class="btn btn-crimson btn-xs" id="rv-btn-mark">+ 在此帧记批注</button>
          </div>
        </div>
      </div>`;

    renderScrubberMarkers();
    syncTimecodeUI(currentSec);

    host.querySelector("#rv-btn-play")?.addEventListener("click", () => {
      if (stageMode === "compare") {
        const vids = getCompareVideos();
        if (!vids.length) return;
        const willPlay = vids[0].paused;
        vids.forEach((v) => {
          v.playbackRate = playbackRate;
          if (willPlay) v.play().catch(() => {});
          else v.pause();
        });
      } else {
        const mainVid = container.querySelector("#rv-video-main");
        if (!mainVid) return;
        mainVid.playbackRate = playbackRate;
        if (mainVid.paused) mainVid.play().catch(() => {});
        else mainVid.pause();
      }
    });
    host.querySelector("#rv-step-back")?.addEventListener("click", () => {
      getCompareVideos().forEach((v) => v.pause());
      container.querySelector("#rv-video-main")?.pause();
      seekBoth(currentSec - 1 / fps);
    });
    host.querySelector("#rv-step-fwd")?.addEventListener("click", () => {
      getCompareVideos().forEach((v) => v.pause());
      container.querySelector("#rv-video-main")?.pause();
      seekBoth(currentSec + 1 / fps);
    });
    host.querySelectorAll("[data-rate]").forEach((btn) => {
      btn.addEventListener("click", () => {
        playbackRate = Number(btn.dataset.rate);
        const mv = container.querySelector("#rv-video-main");
        if (mv) mv.playbackRate = playbackRate;
        getCompareVideos().forEach((v) => { v.playbackRate = playbackRate; });
        host.querySelectorAll("[data-rate]").forEach((b) => b.classList.toggle("btn-crimson", Number(b.dataset.rate) === playbackRate));
      });
    });
    host.querySelectorAll("[data-cmp-audio]").forEach((btn) => {
      btn.addEventListener("click", () => {
        compareAudio = btn.dataset.cmpAudio;
        applyCompareAudioMute();
        host.querySelectorAll("[data-cmp-audio]").forEach((b) => b.classList.toggle("btn-crimson", b.dataset.cmpAudio === compareAudio));
      });
    });
    host.querySelector("#rv-btn-safezone")?.addEventListener("click", (e) => {
      showSafeZones = !showSafeZones;
      e.currentTarget.classList.toggle("btn-crimson", showSafeZones);
      const szHost = container.querySelector("#rv-safezone-host");
      if (szHost) szHost.innerHTML = renderSafeZoneSvg();
    });
    host.querySelector("#rv-scrubber")?.addEventListener("input", (e) => {
      const m = getActiveVideoEl();
      if (!m || !m.duration) return;
      seekBoth((Number(e.target.value) / 1000) * m.duration);
    });
    host.querySelector("#rv-btn-cover")?.addEventListener("click", () => setCoverAtCurrent());
    host.querySelector("#rv-btn-to-desk")?.addEventListener("click", () => {
      ctx.state.storyboardIntent = { pid, sec: currentSec };
      ctx.state.sbMode = { ...(ctx.state.sbMode || {}), [pid]: "desk" };
      ctx.navigate("storyboard", pid);
    });
    host.querySelector("#rv-btn-mark")?.addEventListener("click", () => {
      if (rightTab !== "feedback") {
        rightTab = "feedback";
        refreshSidePanel();
      }
      const input = container.querySelector("#fb-comment-input");
      if (input) input.focus();
    });
  }

  function refreshStage() {
    const exportsList = detail.exports || [];
    const topbarMode = container.querySelector("#rv-mode-seg");
    if (topbarMode) {
      topbarMode.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.mode === stageMode));
    }
    const verHost = container.querySelector("#rv-ver-host");
    if (verHost) {
      verHost.innerHTML = (stageMode === "single" && exportsList.length)
        ? `<select class="select" id="rv-ver-select" style="width:auto;background:#18181B;color:#F4F4F5;border-color:rgba(255,255,255,0.16);padding:4px 10px;font-size:12px">
            ${exportsList.map((e, i) => `<option value="${i}" ${i === selectedExportIdx ? "selected" : ""} title="${escapeHtml(e.path)}">${escapeHtml(ver(e.version))}${i === exportsList.length - 1 ? "（最新）" : ""}${editNote(e)} · ${(e.sizeBytes / 1048576).toFixed(1)} MB</option>`).join("")}
          </select>`
        : "";
      verHost.querySelector("#rv-ver-select")?.addEventListener("change", (e) => {
        selectedExportIdx = Number(e.target.value);
        refreshStage();
        refreshHeaderActions();
      });
    }
    const vp = container.querySelector("#rv-stage-viewport");
    if (vp) {
      if (htmlStage) { htmlStage.destroy(); htmlStage = null; }
      vp.classList.toggle("is-compare", stageMode === "compare");
      vp.innerHTML = renderStageInner();
      bindVideoEvents();
    }
    refreshCompareBar();
    refreshControlsUI();
  }

  function refreshSidePanel() {
    const side = container.querySelector("#rv-side-host");
    if (!side) return;
    side.innerHTML = `
      <div class="segmented" id="rv-side-tabs" style="width:100%">
        <button data-tab="feedback" class="${rightTab === "feedback" ? "active" : ""}" style="flex:1">批注 (${(detail.feedback || []).length})</button>
        <button data-tab="checks" class="${rightTab === "checks" ? "active" : ""}" style="flex:1">质检${detail.qc ? ` <span class="status-dot ${{ pass: "dot-pass", review: "dot-warn", blocked: "dot-fail" }[detail.qc.verdict] || ""}" aria-hidden="true"></span>${detail.qc.verdict === "review" ? (detail.qc.needsReview || []).length : ""}<span class="sr-only">${escapeHtml(detail.qc.headline)}</span>` : ""}</button>
        <button data-tab="delivery" class="${rightTab === "delivery" ? "active" : ""}" style="flex:1">交付 (${(detail.deliverables || []).length})</button>
        <button data-tab="info" class="${rightTab === "info" ? "active" : ""}" style="flex:1">脚本</button>
      </div>
      ${renderRightPanelHtml()}
    `;

    side.querySelectorAll("#rv-side-tabs button").forEach((btn) => {
      btn.addEventListener("click", () => {
        rightTab = btn.dataset.tab;
        if (rightTab === "delivery" && !triageData) loadTriage();
        refreshSidePanel();
      });
    });

    const fbForm = side.querySelector("#fb-form");
    if (fbForm) {
      updateFbContext();
      fbForm.querySelectorAll("input[name=scope]").forEach((r) => r.addEventListener("change", () => {
        const sel = fbForm.querySelector("#fb-attr");
        if (sel) sel.value = r.value;
      }));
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
            exportVersion: viewedExport()?.version || "",
            ...(fbPoint ? { point: fbPoint } : {}),
          });
          fbPoint = null;
          drawPointMarker();
          detail.feedback = out.items;
          detail.agentPrompt = out.agentPrompt;
          triageData = null;
          ctx.toast(`已记录批注 ${out.item.id}`);
          refreshSidePanel();
          renderScrubberMarkers();
        } catch (err) {
          ctx.toast(err.message || "提交批注失败", true);
        }
      });
    }

    side.querySelector("#rev-history-sel")?.addEventListener("change", (e) => {
      selectedRevId = e.target.value;
      refreshSidePanel();
    });
    side.querySelectorAll("[data-zoom-img]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ctx.openModal(btn.dataset.zoomTitle || "抽帧对照", `<img src="${escapeHtml(btn.dataset.zoomImg)}" style="width:100%;border-radius:6px">`);
      });
    });
    side.querySelectorAll("[data-seek]").forEach((btn) => {
      btn.addEventListener("click", () => seekBoth(Number(btn.dataset.seek)));
    });
    side.querySelectorAll("[data-fb-pick]").forEach((cb) => {
      cb.addEventListener("change", () => {
        if (cb.checked) selectedFb.add(cb.dataset.fbPick);
        else selectedFb.delete(cb.dataset.fbPick);
        const goBtn = side.querySelector("#fb-handoff");
        if (goBtn) {
          const pending = (detail.feedback || []).filter((f) => PENDING_STATUSES.has(f.status));
          goBtn.textContent = `复制修订指令${pending.length ? `（${handoffCount(pending)} 条${selectedFb.size ? "已选" : ""}）` : ""}`;
        }
      });
    });
    side.querySelectorAll("[data-fb-set]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const out = await api.updateFeedback(pid, btn.dataset.fbSet, { status: btn.dataset.to });
          detail.feedback = out.items;
          detail.agentPrompt = out.agentPrompt;
          triageData = null;
          refreshSidePanel();
          refreshCompareBar();
          renderScrubberMarkers();
        } catch (err) {
          ctx.toast(err.message || "更新失败", true);
        }
      });
    });
    side.querySelectorAll("[data-fb-reopen]").forEach((btn) => {
      btn.addEventListener("click", () => openReopenModal(btn.dataset.fbReopen, { advance: stageMode === "compare" }));
    });
    side.querySelectorAll("[data-fb-compare]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const it = (detail.feedback || []).find((f) => f.id === btn.dataset.fbCompare);
        const rev = revisionOf(it);
        if (rev && enterRevisionCompare(rev, it.id)) {
          refreshStage();
          refreshSidePanel();
        }
      });
    });
    side.querySelectorAll("[data-fb-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const out = await api.deleteFeedback(pid, btn.dataset.fbDel);
          detail.feedback = out.items;
          detail.agentPrompt = out.agentPrompt;
          triageData = null;
          selectedFb.delete(btn.dataset.fbDel);
          ctx.toast("已删除批注");
          refreshSidePanel();
          renderScrubberMarkers();
        } catch (err) {
          ctx.toast(err.message || "删除失败", true);
        }
      });
    });
    side.querySelector("#fb-handoff")?.addEventListener("click", async () => {
      let text = "";
      try {
        const pending = (detail.feedback || []).filter((f) => PENDING_STATUSES.has(f.status));
        const ids = selectedFb.size ? pending.filter((f) => selectedFb.has(f.id)).map((f) => f.id) : [];
        text = (await api.getHandoff(pid, ids)).text;
        await navigator.clipboard.writeText(text);
        ctx.toast("已复制修订指令，粘贴到你的 Codex / Claude Code 会话");
      } catch (err) {
        if (text) ctx.openModal("修订指令", `<pre class="mono" style="white-space:pre-wrap;font-size:12px">${escapeHtml(text)}</pre>`);
        else ctx.toast(err.message || "生成修订指令失败", true);
      }
    });
    side.querySelector("#rev-compare")?.addEventListener("click", (e) => {
      const rev = findRevision(e.currentTarget.dataset.rev);
      if (rev && enterRevisionCompare(rev)) {
        refreshStage();
        refreshSidePanel();
      }
    });
    side.querySelectorAll("#rev-show-log").forEach((btn) => {
      btn.addEventListener("click", () => btn.dataset.job && ctx.jobs.watch(btn.dataset.job));
    });
    side.querySelectorAll(".cmp-clamp").forEach((el) => {
      el.addEventListener("click", () => el.classList.toggle("is-open"));
    });
    side.querySelector("#rv-rerun-check")?.addEventListener("click", () => ctx.jobs.trigger("check", pid));
    side.querySelectorAll("[data-qc-jump]").forEach((btn) => {
      btn.addEventListener("click", () => jumpToFrame(Number(btn.dataset.qcJump)));
    });
    side.querySelector("#rv-open-static")?.addEventListener("click", () => ctx.jobs.trigger("export_static_review", pid));
    side.querySelector("#rv-triage-refresh")?.addEventListener("click", () => loadTriage(true));
    const triggerDeliver = async (allowDraft) => {
      if (delivering) return;
      const fullBackup = !!side.querySelector("#rv-full-backup")?.checked;
      delivering = true;
      refreshSidePanel();
      try {
        const out = await api.deliverProject(pid, { allowDraft, fullBackup });
        if (out.detail) detail = out.detail;
        else if (out.deliverables) detail.deliverables = out.deliverables;
        const dv = out.result?.metrics?.version || detail.deliverables?.[0]?.version || "";
        const backup = out.result?.metrics?.backup;
        const note = backup ? ` · 本地备份 ${backup.path}${backup.external.length ? " · 需另核对 " + backup.external.join("、") : ""}` : "";
        ctx.toast(`已生成${dv ? ver(dv) : ""}的${allowDraft ? "草案" : "正式"}交付包${note}`);
      } catch (err) {
        ctx.toast(err.message || "导出交付包失败", true);
      } finally {
        delivering = false;
        refreshSidePanel();
      }
    };
    side.querySelector("#rv-deliver-official")?.addEventListener("click", () => triggerDeliver(false));
    side.querySelector("#rv-make-html")?.addEventListener("click", () => {
      const exps = detail.exports || [];
      ctx.jobs.trigger("html_package", pid, { version: exps[exps.length - 1]?.version });
    });
    side.querySelector("#rv-deliver-draft")?.addEventListener("click", () => triggerDeliver(true));
  }

  function drawShell() {
    const del = detail.project?.delivery || {};
    container.innerHTML = `
      <div class="filter-bar" style="margin-bottom:14px">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <select class="select" id="rv-proj-switch" style="width:auto;min-width:250px;font-weight:500">
            ${projectOptions(projects, pid)}
          </select>
          <span style="font-size:12px;color:#71717A" title="${del.width || 1080}×${del.height || 1920} · ${fps}fps · ${escapeHtml(detail.project.engine)}">${escapeHtml(aspectName(del.width || 1080, del.height || 1920))}</span>
        </div>
        <div id="rv-header-actions" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"></div>
      </div>

      <div class="review-layout">
        <section class="stage-box">
          <div class="stage-topbar">
            <div class="segmented segmented-dark" id="rv-mode-seg">
              <button data-mode="single" class="${stageMode === "single" ? "active" : ""}">成片播放</button>
              <button data-mode="compare" class="${stageMode === "compare" ? "active" : ""}">并排对照</button>
              <button data-mode="html" class="${stageMode === "html" ? "active" : ""}" ${detail.htmlPlayerUrl ? "" : `disabled title="这类视频没有网页版画面，只能看出片后的视频"`}>网页实时预览</button>
              <button data-mode="contacts" class="${stageMode === "contacts" ? "active" : ""}">全片关键帧</button>
            </div>
            <div id="rv-ver-host"></div>
          </div>

          <div class="stage-viewport ${stageMode === "compare" ? "is-compare" : ""}" id="rv-stage-viewport"></div>
          <div id="rv-compare-bar-host"></div>
          <div id="rv-controls-host"></div>
        </section>

        <aside class="review-side" id="rv-side-host"></aside>
      </div>
    `;

    container.querySelector("#rv-proj-switch").addEventListener("change", (e) => {
      ctx.navigate("review", e.target.value);
    });
    container.querySelectorAll("#rv-mode-seg button").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        stageMode = btn.dataset.mode;
        refreshStage();
      });
    });

    refreshHeaderActions();
    refreshStage();
    refreshSidePanel();
  }

  ctx.onJobRefresh = async () => {
    const prevExports = (detail.exports || []).length;
    await reloadDetail();
    refreshHeaderActions();
    refreshSidePanel();
    const vid = getActiveVideoEl();
    const playing = vid && !vid.paused;
    if (!playing && (detail.exports || []).length !== prevExports) {
      selectedExportIdx = Math.max(0, (detail.exports || []).length - 1);
      refreshStage();
    } else {
      renderScrubberMarkers();
    }
    return true;
  };

  drawShell();
}
