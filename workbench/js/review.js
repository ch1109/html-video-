/**
 * 02 审片与对照台：暗箱播放器 + 并排同步对照 + 联系表 + 时间码批注回写 + 质检门禁明细。
 */
import { api, escapeHtml, fmtTimecode } from "./api.js";

function dotCls(state) {
  if (state === "pass") return "dot-pass";
  if (state === "fail" || state === "blocked") return "dot-fail";
  if (state === "warn" || state === "warning" || state === "needs-review") return "dot-warn";
  return "";
}

export async function renderReviewView(container, ctx) {
  const projects = ctx.state.projectsCache || [];
  if (!projects.length) {
    container.innerHTML = `<div class="panel empty-state">暂无项目，请先新建项目。</div>`;
    return;
  }

  let pid = ctx.state.activeProjectId || projects[0].projectId;
  let detail = await api.getProject(pid);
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

  const fps = Number(detail.project?.delivery?.fps || 30);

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
      return `
        <div class="compare-grid">
          <div class="compare-slot">
            <div class="compare-slot-head">
              <span class="mono">版本 A（对照基线）</span>
              <select class="select" id="cmp-sel-a" style="width:auto;background:#18181B;color:#F4F4F5;border-color:rgba(255,255,255,0.16);padding:3px 8px;font-size:12px">
                ${options.map((o) => `<option value="${escapeHtml(o.url)}" ${o.url === compareLeftUrl ? "selected" : ""}>${escapeHtml(o.label)}</option>`).join("")}
              </select>
            </div>
            <video id="rv-video-a" src="${escapeHtml(compareLeftUrl)}" playsinline preload="metadata"></video>
          </div>
          <div class="compare-slot">
            <div class="compare-slot-head">
              <span class="mono">版本 B（当前评估）</span>
              <select class="select" id="cmp-sel-b" style="width:auto;background:#18181B;color:#F4F4F5;border-color:rgba(255,255,255,0.16);padding:3px 8px;font-size:12px">
                ${options.map((o) => `<option value="${escapeHtml(o.url)}" ${o.url === compareRightUrl ? "selected" : ""}>${escapeHtml(o.label)}</option>`).join("")}
              </select>
            </div>
            <video id="rv-video-b" src="${escapeHtml(compareRightUrl)}" playsinline preload="metadata"></video>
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

  function renderRightPanel() {
    if (rightTab === "feedback") {
      const fbItems = detail.feedback || [];
      const scenes = detail.storyboard?.scenes || detail.timing?.acts || [];
      return `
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
              <button class="btn btn-xs" id="fb-copy-prompt">复制修订指令</button>
              <button class="btn btn-xs btn-ghost" id="fb-trigger-revise">局部缓存失效</button>
            </div>
          </div>
          <div class="fb-list">
            ${fbItems.map((it) => `
              <div class="fb-card ${it.status === "resolved" ? "is-resolved" : ""}">
                <div class="fb-card-head">
                  <div style="display:flex;align-items:center;gap:6px">
                    <button class="fb-time-btn mono" data-seek="${it.timeSec}">${fmtTimecode(it.timeSec, fps)} · F${it.frame}</button>
                    <span class="tag">${escapeHtml(it.category)}</span>
                    ${it.attribution && it.attribution !== "local-project" ? `<span class="tag mono">${escapeHtml(it.attribution)}</span>` : ""}
                    ${it.severity === "must" ? `<span class="tag" style="color:#C93B2B;background:#FEF2F2">必改</span>` : ""}
                  </div>
                  <span class="mono" style="font-size:11px;color:#71717A">${escapeHtml(it.id)}</span>
                </div>
                <div class="fb-text">${escapeHtml(it.comment)}</div>
                <div class="fb-foot">
                  <span>${escapeHtml(it.sceneId || "整片")} · 状态：${escapeHtml(it.status)}</span>
                  <div style="display:flex;gap:6px">
                    <button class="btn btn-xs btn-ghost" data-fb-toggle="${escapeHtml(it.id)}" data-cur="${escapeHtml(it.status)}">${it.status === "resolved" ? "重开" : "标为已修"}</button>
                    <button class="btn btn-xs btn-ghost" data-fb-del="${escapeHtml(it.id)}">删</button>
                  </div>
                </div>
              </div>
            `).join("") || `<div class="empty-state" style="padding:22px 10px">暂无审片批注。播放时点击左下角「记批注」可直接记录帧位置。</div>`}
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
        <button class="btn btn-sm" id="rv-goto-sb">编辑分镜与脚本 →</button>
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
      stageMode = detail.exports.length ? "single" : (detail.htmlPlayerUrl ? "html" : "contacts");
      draw();
    });

    container.querySelector("#rv-goto-sb").addEventListener("click", () => ctx.navigate("storyboard", pid));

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
    container.querySelectorAll("[data-fb-toggle]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const next = btn.dataset.cur === "resolved" ? "open" : "resolved";
        const out = await api.updateFeedback(pid, btn.dataset.fbToggle, { status: next });
        detail.feedback = out.items;
        detail.agentPrompt = out.agentPrompt;
        draw();
      });
    });
    container.querySelectorAll("[data-fb-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const out = await api.deleteFeedback(pid, btn.dataset.fbDel);
        detail.feedback = out.items;
        detail.agentPrompt = out.agentPrompt;
        ctx.toast("已删除批注");
        draw();
      });
    });

    container.querySelector("#fb-copy-prompt")?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(detail.agentPrompt || "");
        ctx.toast("已复制 Agent 局部修订指令到剪贴板");
      } catch {
        ctx.openModal("Agent 局部修订指令", `<pre class="mono" style="white-space:pre-wrap;font-size:12px">${escapeHtml(detail.agentPrompt || "")}</pre>`);
      }
    });

    container.querySelector("#fb-trigger-revise")?.addEventListener("click", () => {
      const openFirst = (detail.feedback || []).find((f) => f.status === "open");
      ctx.jobs.trigger("revise", pid, {
        kind: "scene_text",
        sceneId: openFirst?.sceneId || undefined,
        reason: openFirst?.comment || "按审片批注局部修订",
      });
    });

    container.querySelector("#rv-rerun-check")?.addEventListener("click", () => ctx.jobs.trigger("check", pid));
    container.querySelector("#rv-open-static")?.addEventListener("click", () => ctx.jobs.trigger("export_static_review", pid));
  }

  draw();
}
