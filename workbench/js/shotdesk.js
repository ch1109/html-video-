/**
 * S14 镜头精修工作区：脚本｜舞台｜检视器｜时间线。
 * 围绕同一句话、同一个镜头、同一个版本工作：点一句跳到镜头，拖动时间点或改字后立刻带声音回放，
 * 保存写回工程（只改导演可调块），出新版本后直接与旧版并排对照。其他改动写成批注交给 Agent。
 */
import { sceneName, ver } from "./words.js";
import { api, escapeHtml, fmtTimecode } from "./api.js";
import { uiIcon } from "./icons.js";
import { createStage, loadPeaks } from "./stage.js";

const CONTEXT_SEC = 1.5;

function fmtSec(t) {
  return `${Number(t || 0).toFixed(2)}s`;
}

function bindingBanner(tl, dirty) {
  const b = tl.binding || {};
  if (dirty) return { cls: "is-dirty", text: "有未保存的改动（只在舞台里预览，工程还没变）" };
  if (b.state === "in-sync") return { cls: "is-sync", text: b.detail };
  if (b.state === "edited-since") return { cls: "is-edited", text: b.detail };
  return { cls: "is-unknown", text: b.detail || "还没有导出版本" };
}

export async function renderShotDesk(host, ctx, { pid, timeline, bindHost = null, boardImages = [], onOpenBoard = null, onSwitchToStructure }) {
  let tl = timeline;
  const isDirector = tl.engine === "html-director" && tl.hasDirectorHtml;
  let cuesInfo = isDirector ? await api.getCues(pid).catch(() => null) : null;

  // 把静态分镜图按镜头序号直接融入左侧图文镜头轨（取代顶部 176px 巨幅静态横条）
  const shotFrames = (boardImages || []).filter((item) => !item.sheet);
  function frameForShot(sh, idx) {
    if (!shotFrames.length) return null;
    const hit = shotFrames.find((img) => {
      const name = String(img.name || "").toUpperCase();
      return (sh.shotId && name.includes(String(sh.shotId).toUpperCase()))
        || (sh.sceneId && name.includes(String(sh.sceneId).toUpperCase()));
    });
    const picked = hit || shotFrames[idx] || null;
    return picked ? { img: picked, index: (boardImages || []).indexOf(picked) } : null;
  }

  let latest = tl.exports.at(-1);
  const fps = tl.fps || 30;
  const duration = tl.durationSec || 0;
  const readonly = tl.readonly;
  const editable = Boolean(isDirector && cuesInfo?.declared && !readonly);

  // 跳转意图：从审片页「在分镜中打开此处」带来的时间点
  let curT = 0;
  const intent = ctx.state.storyboardIntent;
  if (intent && intent.pid === pid) {
    curT = Number(intent.sec) || 0;
    ctx.state.storyboardIntent = null;
  }
  let selShot = Math.max(0, tl.shots.findIndex((s) => curT >= s.startSec && curT < s.endSec));
  const pending = { cues: {}, text: {} };
  let lastSaved = null; // 最近一次保存的改动（用于出新版本说明）
  let renderingJob = false;

  const cueVal = (c) => (c.key in pending.cues ? pending.cues[c.key] : c.t);
  const textVal = (x) => (x.key in pending.text ? pending.text[x.key] : x.v);
  const isDirty = () => Object.keys(pending.cues).length + Object.keys(pending.text).length > 0;

  host.innerHTML = `
    <div class="sd">
      ${bindHost ? "" : '<div class="sd-bind" id="sd-bind" role="status"></div>'}
      <div class="sd-grid">
        <aside class="sd-script panel panel-tight" aria-label="脚本与分镜">
          <div class="sd-col-head"><h3 class="section-title">脚本与分镜</h3>
            <span class="sd-sub mono">${tl.shots.length} 镜 · ${tl.sentences.length} 句</span></div>
          <div class="sd-script-list" id="sd-script-list"></div>
        </aside>
        <section class="sd-stage-col" aria-label="舞台">
          <div class="sd-stage" id="sd-stage"></div>
          <div class="sd-transport" role="toolbar" aria-label="播放控制">
            <button type="button" class="btn btn-sm btn-primary" id="sd-play-shot" title="从本镜前 ${CONTEXT_SEC} 秒播到本镜后 ${CONTEXT_SEC} 秒（空格）">${uiIcon("play", { size: 13 })}<span>本镜及前后</span></button>
            <button type="button" class="btn btn-sm" id="sd-play-all">从这里播放</button>
            <button type="button" class="btn btn-sm btn-ghost" id="sd-step-back" aria-label="后退一帧">${uiIcon("step-back", { size: 13 })}<span>帧</span></button>
            <button type="button" class="btn btn-sm btn-ghost" id="sd-step-fwd" aria-label="前进一帧"><span>帧</span>${uiIcon("step-forward", { size: 13 })}</button>
            <span class="mono sd-time" id="sd-time" aria-live="off">00:00.00</span>
            <label class="sd-check"><input type="checkbox" id="sd-safe"> 安全区</label>
          </div>
          <div class="sd-stage-note">${isDirector
            ? (editable ? "实时预览，不是成片。改动先在这里预览，保存后才写回工程。" : "实时预览，不是成片。")
            : `<span title="${escapeHtml(tl.engine)}">这类视频暂时不能即时预览改动</span>，这里播放的是最新成片${latest?.version ? `（${escapeHtml(ver(latest.version))}）` : ""}。`}</div>
        </section>
        <aside class="sd-inspector panel panel-tight" id="sd-inspector" aria-label="当前镜头"></aside>
      </div>
      <div class="sd-timeline panel panel-tight" id="sd-timeline" aria-label="时间线"></div>
    </div>`;

  if (bindHost) {
    bindHost.innerHTML = `<div class="sd-bind sd-bind--inline" id="sd-bind" role="status"></div>`;
  }
  const $ = (sel) => host.querySelector(sel) || (bindHost ? bindHost.querySelector(sel) : null);
  const stage = createStage($("#sd-stage"), {
    pid,
    mode: isDirector ? "html" : "video",
    width: tl.width,
    height: tl.height,
    fps,
    duration,
    audioUrl: tl.audio ? `/files/projects/${pid}/${tl.audio}` : null,
    videoUrl: latest ? `/files/projects/${pid}/${latest.path}` : null,
  });

  // ---------- 顶部版本绑定条 ----------
  function drawBinding() {
    const b = bindingBanner(tl, isDirty());
    const canRender = tl.binding?.state === "edited-since" && !readonly && !isDirty();
    const prev = tl.exports.length >= 2 ? tl.exports[tl.exports.length - 2] : null;
    $("#sd-bind").className = `sd-bind${bindHost ? " sd-bind--inline" : ""} ${b.cls}`;
    $("#sd-bind").innerHTML = `
      <span class="sd-bind-dot" aria-hidden="true"></span>
      <span>${escapeHtml(String(b.text || "").replace(/\bv0*(\d+)\b/g, (_, n) => `第 ${n} 版`))}</span>
      ${readonly ? `<span class="sd-bind-ro">${escapeHtml(readonly)}</span>` : ""}
      <span class="sd-bind-actions">
        ${canRender ? `<button type="button" class="btn btn-xs btn-primary" id="sd-render" ${renderingJob ? "disabled" : ""}>${renderingJob ? "正在出新版本…" : "出新版本"}</button>` : ""}
        ${prev && tl.binding?.state === "in-sync" ? `<button type="button" class="btn btn-xs" id="sd-compare">并排对照${escapeHtml(ver(prev.version))}和${escapeHtml(ver(latest.version))}</button>` : ""}
        <button type="button" class="btn btn-xs btn-ghost" id="sd-goto-review">看片时看这一镜</button>
      </span>`;
    $("#sd-render")?.addEventListener("click", startRender);
    $("#sd-compare")?.addEventListener("click", () => openCompare(prev.version, latest.version));
    $("#sd-goto-review").addEventListener("click", () => {
      const sh = tl.shots[selShot];
      ctx.navigate("watch", pid, true, { t: sh ? sh.startSec : stage.time });
    });
  }

  function openCompare(a, b) {
    const sh = tl.shots[selShot];
    const at = lastSaved?.diff?.find((d) => d.kind === "cue")?.to ?? (sh ? sh.startSec : stage.time);
    ctx.state.reviewIntent = { pid, compare: [a, b], seekSec: Math.max(0, at - CONTEXT_SEC), loop: true };
    ctx.navigate("review", pid);
  }

  async function startRender() {
    const sh = tl.shots[selShot];
    const changed = lastSaved?.diff || [];
    const scenes = [...new Set((cuesInfo?.cues || []).concat(cuesInfo?.text || [])
      .filter((c) => changed.some((d) => d.key === c.key)).map((c) => c.scene).filter(Boolean))];
    const reason = changed.length
      ? `工作台精修：${changed.map((d) => `${d.label} ${d.from} → ${d.to}`).join("；")}`
      : "工作台精修后出新版本";
    renderingJob = true;
    drawBinding();
    try {
      const job = await ctx.jobs.trigger("revise", pid, {
        kind: "scene_text", sceneId: scenes[0] || sh?.sceneId, reason, execute: true,
      });
      if (job.status !== "running" && host.isConnected) {
        renderingJob = false;
        drawBinding();
      }
    } catch (err) {
      renderingJob = false;
      drawBinding();
      ctx.toast(err.message || "启动出版失败", true);
    }
  }

  // ---------- 左：脚本与分镜 ----------
  function drawScript() {
    const list = $("#sd-script-list");
    if (!tl.shots.length) {
      list.innerHTML = `<div class="sd-empty">这个视频还没分好镜头（既没有分镜，也没有按口播排好的幕）。
        ${readonly ? "" : `<button type="button" class="btn btn-xs" id="sd-to-structure">去「脚本与结构」草拟分镜</button>`}</div>`;
      $("#sd-to-structure")?.addEventListener("click", onSwitchToStructure);
      return;
    }
    list.innerHTML = tl.shots.map((sh, i) => {
      const sents = tl.sentences.filter((s) => s.sceneId === sh.sceneId && s.shotId === sh.shotId);
      const nCues = (cuesInfo?.cues || []).filter((c) => c.scene === sh.sceneId).length;
      const frame = frameForShot(sh, i);
      return `
        <div class="sd-shot ${i === selShot ? "is-active" : ""}${frame ? " has-thumb" : ""}" data-shot="${i}">
          <div class="sd-shot-top">
            ${frame ? `<button type="button" class="sd-shot-thumb" data-shot-thumb="${frame.index}" title="放大分镜图：${escapeHtml(frame.img.name)}"><img src="${escapeHtml(frame.img.url)}" alt="${escapeHtml(frame.img.name)}" loading="lazy"></button>` : ""}
            <button type="button" class="sd-shot-head" data-shot-go="${i}" aria-pressed="${i === selShot}">
              <span class="sd-shot-id" title="${escapeHtml(sh.sceneId)}">${escapeHtml(sceneName(sh.sceneId))}</span>
              <span class="sd-shot-title">${escapeHtml(sh.title || "")}</span>
              <span class="mono sd-shot-range">${sh.startSec.toFixed(1)}–${sh.endSec.toFixed(1)}s</span>
            </button>
          </div>
          ${nCues ? `<div class="sd-shot-meta">${nCues} 个可调时间点</div>` : ""}
          ${sents.map((s) => `
            <button type="button" class="sd-line" data-line="${s.index}" title="跳到 ${fmtSec(s.startSec)}">
              <span class="mono sd-line-t">${s.startSec.toFixed(1)}</span>
              <span class="sd-line-text">${escapeHtml(s.text)}</span>
            </button>`).join("")}
        </div>`;
    }).join("") + (tl.sentenceSource === "none"
      ? `<div class="sd-empty">没有逐字对齐的旁白时间，句子无法对到画面上${readonly ? "" : "；对齐后（分镜页「对齐」）这里会列出每一句"}。</div>` : "");
    list.querySelectorAll("[data-shot-go]").forEach((b) => b.addEventListener("click", () => selectShot(Number(b.dataset.shotGo), true)));
    list.querySelectorAll("[data-shot-thumb]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      onOpenBoard?.(Number(b.dataset.shotThumb));
    }));
    list.querySelectorAll("[data-line]").forEach((b) => b.addEventListener("click", () => {
      const s = tl.sentences[Number(b.dataset.line)];
      const idx = tl.shots.findIndex((x) => x.sceneId === s.sceneId && x.shotId === s.shotId);
      if (idx >= 0) selectShot(idx, false);
      stage.play({ from: s.startSec, to: s.endSec + 0.25 });
    }));
  }

  function selectShot(i, seekToStart) {
    selShot = i;
    const sh = tl.shots[i];
    if (seekToStart && sh) stage.seek(sh.startSec);
    host.querySelectorAll(".sd-shot").forEach((el) => el.classList.toggle("is-active", Number(el.dataset.shot) === i));
    host.querySelectorAll("[data-shot-go]").forEach((el) => el.setAttribute("aria-pressed", String(Number(el.dataset.shotGo) === i)));
    drawInspector();
    drawTimeline();
  }

  // ---------- 右：检视器 ----------
  function shotCues(sh) {
    return (cuesInfo?.cues || []).filter((c) => c.scene === sh.sceneId);
  }
  function shotTexts(sh) {
    return (cuesInfo?.text || []).filter((x) => x.scene === sh.sceneId);
  }

  function drawInspector() {
    const box = $("#sd-inspector");
    const sh = tl.shots[selShot];
    if (!sh) {
      box.innerHTML = `<div class="sd-empty">选一个镜头开始。</div>`;
      return;
    }
    const cues = shotCues(sh);
    const texts = shotTexts(sh);
    const frame = (1 / fps);
    let editHtml = "";
    if (!isDirector) {
      editHtml = `<p class="sd-hint">这类视频的镜头模板和参数在「脚本与结构」里改。</p>
        <button type="button" class="btn btn-xs" id="sd-to-structure2">打开脚本与结构</button>`;
    } else if (!cuesInfo?.declared) {
      editHtml = `<p class="sd-hint" title="${escapeHtml(cuesInfo?.reason || "未声明 AVS:CUES / AVS:TEXT")}">这一镜的时间和文字还不能在这里直接改。用下面「其他改动交给 Agent」写一句，Agent 会帮你改。</p>`;
    } else if (!cues.length && !texts.length) {
      editHtml = `<p class="sd-hint">这一镜没有可调时间点或文字。需要改的话，在下面写给 Agent。</p>`;
    } else {
      editHtml = `
        ${cues.length ? `<h4 class="sd-h4">时间点</h4>
        <div class="sd-cues">${cues.map((c) => {
          const v = cueVal(c);
          const changed = c.key in pending.cues;
          return `
            <div class="sd-cue ${changed ? "is-changed" : ""}" data-cue="${escapeHtml(c.key)}">
              <div class="sd-cue-row">
                <span class="sd-cue-label">${escapeHtml(c.label)}</span>
                <button type="button" class="btn btn-xs btn-ghost" data-cue-hear="${escapeHtml(c.key)}" title="播放这个时间点前后 ${CONTEXT_SEC} 秒">听这一下</button>
              </div>
              <div class="sd-cue-row">
                <button type="button" class="btn btn-xs btn-ghost" data-cue-nudge="${escapeHtml(c.key)}" data-d="-0.1" ${editable ? "" : "disabled"} aria-label="${escapeHtml(c.label)}提前 0.1 秒">−0.1s</button>
                <button type="button" class="btn btn-xs btn-ghost" data-cue-nudge="${escapeHtml(c.key)}" data-d="${-frame}" ${editable ? "" : "disabled"} aria-label="${escapeHtml(c.label)}提前一帧">−1帧</button>
                <input class="input mono sd-cue-input" type="number" step="${frame.toFixed(4)}" min="${c.min}" ${c.max != null ? `max="${c.max}"` : ""}
                  value="${v.toFixed(2)}" data-cue-input="${escapeHtml(c.key)}" aria-label="${escapeHtml(c.label)}（秒）" ${editable ? "" : "disabled"}>
                <button type="button" class="btn btn-xs btn-ghost" data-cue-nudge="${escapeHtml(c.key)}" data-d="${frame}" ${editable ? "" : "disabled"} aria-label="${escapeHtml(c.label)}推后一帧">+1帧</button>
                <button type="button" class="btn btn-xs btn-ghost" data-cue-nudge="${escapeHtml(c.key)}" data-d="0.1" ${editable ? "" : "disabled"} aria-label="${escapeHtml(c.label)}推后 0.1 秒">+0.1s</button>
              </div>
              ${changed ? `<div class="sd-cue-diff mono">原 ${c.t.toFixed(2)}s → ${v.toFixed(2)}s
                <button type="button" class="btn btn-xs btn-ghost" data-cue-reset="${escapeHtml(c.key)}">还原</button></div>` : ""}
            </div>`;
        }).join("")}</div>` : ""}
        ${texts.length ? `<h4 class="sd-h4">文字</h4>
        <div class="sd-texts">${texts.map((x) => `
          <label class="field ${x.key in pending.text ? "is-changed" : ""}">
            <span class="field-label">${escapeHtml(x.label)} <span class="field-hint">≤${x.maxLen} 字</span></span>
            <input class="input" data-text-input="${escapeHtml(x.key)}" maxlength="${x.maxLen}" value="${escapeHtml(textVal(x))}" ${editable ? "" : "disabled"}>
          </label>`).join("")}</div>` : ""}
        <div class="sd-save-bar">
          <button type="button" class="btn btn-sm btn-ghost" id="sd-discard" ${isDirty() ? "" : "disabled"}>放弃改动</button>
          <button type="button" class="btn btn-sm btn-primary" id="sd-save" ${isDirty() && editable ? "" : "disabled"}>保存到工程</button>
        </div>`;
    }
    const sents = tl.sentences.filter((s) => s.sceneId === sh.sceneId && s.shotId === sh.shotId);
    box.innerHTML = `
      <div class="sd-col-head">
        <h3 class="section-title"><span title="${escapeHtml(sh.sceneId)}">${escapeHtml(sceneName(sh.sceneId))}</span> ${escapeHtml(sh.title || "")}</h3>
        <span class="sd-sub mono">${fmtSec(sh.startSec)}–${fmtSec(sh.endSec)} · ${(sh.endSec - sh.startSec).toFixed(1)}s</span>
      </div>
      ${sents.length ? `<p class="sd-quote">${sents.map((s) => escapeHtml(s.text)).join("，")}</p>` : ""}
      ${editHtml}
      <details class="sd-agent" ${!editable ? "open" : ""}>
        <summary>其他改动交给 Agent</summary>
        <p class="sd-hint">构图、换动效、换素材这类改动写成一条批注，带上当前时刻 ${fmtSec(stage.time)} 和这一镜；Agent 修完会在「待我确认」里等你对照。</p>
        <textarea class="textarea" id="sd-agent-text" rows="3" placeholder="例如：30 天晚半拍出现，让观众先读左边"></textarea>
        <button type="button" class="btn btn-xs" id="sd-agent-send">记为批注</button>
      </details>
      <details class="sd-adv">
        <summary>高级信息</summary>
        <dl class="sd-dl mono">
          <dt>Scene / Shot</dt><dd>${escapeHtml(sh.sceneId)} / ${escapeHtml(sh.shotId)}</dd>
          <dt>帧区间</dt><dd>${sh.startFrame}–${sh.endFrameExclusive}（${fps}fps）</dd>
          <dt>镜头来源</dt><dd>${escapeHtml({ storyboard: "plan/storyboard.json", "timing-acts": "timing.json 的幕（只读）" }[tl.shotSource] || tl.shotSource)}</dd>
          <dt>引擎</dt><dd>${escapeHtml(tl.engine)}</dd>
          ${sh.recipe ? `<dt>配方</dt><dd>${escapeHtml(sh.recipe)}</dd>` : ""}
          ${cues.map((c) => `<dt>${escapeHtml(c.key)}</dt><dd>${c.min}–${c.max ?? "∞"}s</dd>`).join("")}
        </dl>
      </details>`;

    $("#sd-to-structure2")?.addEventListener("click", onSwitchToStructure);
    box.querySelectorAll("[data-cue-hear]").forEach((b) => b.addEventListener("click", () => {
      const c = cues.find((x) => x.key === b.dataset.cueHear);
      const t = cueVal(c);
      stage.play({ from: Math.max(0, t - CONTEXT_SEC), to: t + CONTEXT_SEC });
    }));
    box.querySelectorAll("[data-cue-nudge]").forEach((b) => b.addEventListener("click", () => {
      const c = cues.find((x) => x.key === b.dataset.cueNudge);
      setCue(c, cueVal(c) + Number(b.dataset.d), true);
    }));
    box.querySelectorAll("[data-cue-input]").forEach((inp) => inp.addEventListener("change", () => {
      const c = cues.find((x) => x.key === inp.dataset.cueInput);
      setCue(c, Number(inp.value), true);
    }));
    box.querySelectorAll("[data-cue-reset]").forEach((b) => b.addEventListener("click", () => {
      delete pending.cues[b.dataset.cueReset];
      afterEdit(null);
    }));
    box.querySelectorAll("[data-text-input]").forEach((inp) => inp.addEventListener("change", () => {
      const x = texts.find((y) => y.key === inp.dataset.textInput);
      if (inp.value.trim() === x.v || !inp.value.trim()) delete pending.text[x.key];
      else pending.text[x.key] = inp.value.trim();
      afterEdit(sh.startSec);
    }));
    $("#sd-discard")?.addEventListener("click", () => {
      // 放弃未保存的改动不可撤销：先确认
      const n = Object.keys(pending.cues).length + Object.keys(pending.text).length;
      ctx.openModal("放弃未保存的改动？", `
        <div class="agent-modal">
          <p class="agent-lead">这 ${n} 处改动还没写回工程，放弃后无法找回；工程文件保持原样。</p>
          <div class="agent-foot">
            <button type="button" class="btn btn-sm btn-ghost" id="sd-discard-no">继续编辑</button>
            <button type="button" class="btn btn-sm btn-primary" id="sd-discard-yes">放弃改动</button>
          </div>
        </div>`);
      const no = document.getElementById("sd-discard-no");
      no.addEventListener("click", () => ctx.closeModal());
      no.focus();
      const yes = document.getElementById("sd-discard-yes");
      yes.addEventListener("click", () => {
        ctx.closeModal();
        pending.cues = {};
        pending.text = {};
        afterEdit(null);
      });
    });
    $("#sd-save")?.addEventListener("click", save);
    $("#sd-agent-send")?.addEventListener("click", sendToAgent);
  }

  function setCue(c, raw, replay) {
    if (!c || !Number.isFinite(raw)) return;
    let t = Math.round(raw * fps) / fps; // 对齐到整帧
    t = Math.max(c.min, c.max != null ? Math.min(c.max, t) : t);
    t = Number(t.toFixed(3));
    if (Math.abs(t - c.t) < 1e-6) delete pending.cues[c.key];
    else pending.cues[c.key] = t;
    afterEdit(replay ? t : null);
  }

  function afterEdit(replayAt) {
    stage.setOverrides(pending);
    drawInspector();
    drawTimeline();
    drawBinding();
    if (replayAt != null) {
      // 改完自动回放改动点前后各 1.5 秒（舞台重新载入后开始）
      stage.play({ from: Math.max(0, replayAt - CONTEXT_SEC), to: replayAt + CONTEXT_SEC });
    }
  }

  async function save() {
    const btn = $("#sd-save");
    btn.disabled = true;
    try {
      const res = await api.saveCues(pid, { cues: pending.cues, text: pending.text });
      lastSaved = res;
      pending.cues = {};
      pending.text = {};
      cuesInfo = await api.getCues(pid);
      tl = await api.getTimeline(pid);
      stage.setOverrides(pending);
      ctx.toast(res.changed ? `已写回工程：${res.diff.map((d) => d.label).join("、")}。成片还是旧版，点「出新版本」渲染` : "没有实际变化");
      drawBinding();
      drawInspector();
      drawTimeline();
    } catch (err) {
      btn.disabled = false;
      const detail = Array.isArray(err.details) ? `：${err.details.join("；")}` : "";
      ctx.toast(`${err.message || "保存失败"}${detail}`, true);
    }
  }

  async function sendToAgent() {
    const ta = $("#sd-agent-text");
    const text = ta.value.trim();
    if (!text) { ta.focus(); return; }
    const sh = tl.shots[selShot];
    try {
      const res = await api.addFeedback(pid, {
        timeSec: Number(stage.time.toFixed(3)), fps, frame: Math.round(stage.time * fps),
        category: "动效", severity: "suggest", attribution: "local-project",
        sceneId: tl.shotSource === "storyboard" ? sh?.sceneId : "", comment: text,
        exportVersion: latest?.version || "",
      });
      ta.value = "";
      ctx.toast(`已记为批注 ${res.item?.id || ""}；在看片页提交后 Agent 就能接手`);
    } catch (err) {
      ctx.toast(err.message || "记批注失败", true);
    }
  }

  // ---------- 底：时间线 ----------
  let peaks = null;
  function xOf(t, w) { return duration ? (t / duration) * w : 0; }

  function drawTimeline() {
    const box = $("#sd-timeline");
    if (!duration) {
      box.innerHTML = `<div class="sd-empty">不知道全片时长，无法画时间线。</div>`;
      return;
    }
    const sh = tl.shots[selShot];
    const allCues = cuesInfo?.cues || [];
    box.innerHTML = `
      <div class="sd-tl" id="sd-tl" style="--dur:${duration}">
        <div class="sd-tl-row sd-tl-shots">${tl.shots.map((s, i) => `
          <button type="button" class="sd-tl-shot ${i === selShot ? "is-active" : ""}" data-tl-shot="${i}"
            style="left:${(s.startSec / duration) * 100}%;width:${((s.endSec - s.startSec) / duration) * 100}%"
            title="${escapeHtml(s.sceneId)} ${escapeHtml(s.title || "")}">${escapeHtml(sceneName(s.sceneId))}</button>`).join("")}</div>
        <div class="sd-tl-row sd-tl-wave"><canvas id="sd-wave" aria-hidden="true"></canvas>
          ${sh ? `<div class="sd-tl-region" style="left:${(Math.max(0, sh.startSec - CONTEXT_SEC) / duration) * 100}%;width:${((Math.min(duration, sh.endSec + CONTEXT_SEC) - Math.max(0, sh.startSec - CONTEXT_SEC)) / duration) * 100}%"></div>` : ""}
        </div>
        <div class="sd-tl-row sd-tl-lines">${tl.sentences.map((s) => `
          <span class="sd-tl-line" style="left:${(s.startSec / duration) * 100}%;width:${(Math.max(0.2, s.endSec - s.startSec) / duration) * 100}%" title="${escapeHtml(s.text)}">${escapeHtml(s.text)}</span>`).join("")}</div>
        <div class="sd-tl-row sd-tl-cues">${allCues.map((c) => {
          const v = cueVal(c);
          return `<button type="button" class="sd-tl-cue ${c.key in pending.cues ? "is-changed" : ""} ${sh && c.scene === sh.sceneId ? "is-mine" : ""}"
            data-tl-cue="${escapeHtml(c.key)}" style="left:${(v / duration) * 100}%" ${editable ? "" : "disabled"}
            title="${escapeHtml(c.label)} ${v.toFixed(2)}s（拖动调整）" aria-label="${escapeHtml(c.label)} ${v.toFixed(2)} 秒"></button>`;
        }).join("")}</div>
        <div class="sd-tl-head" id="sd-tl-head" style="left:${(stage.time / duration) * 100}%"></div>
      </div>
      <div class="sd-tl-legend"><span>镜头</span><span>旁白波形（阴影＝本镜及前后 ${CONTEXT_SEC}s）</span><span>旁白短句</span><span>可调时间点${editable ? "（可拖动）" : ""}</span></div>`;
    drawWave();
    const tlEl = $("#sd-tl");
    tlEl.querySelectorAll("[data-tl-shot]").forEach((b) => b.addEventListener("click", () => selectShot(Number(b.dataset.tlShot), true)));
    // 点击空白处定位
    tlEl.addEventListener("click", (e) => {
      if (e.target.closest("[data-tl-shot],[data-tl-cue]")) return;
      const r = tlEl.getBoundingClientRect();
      stage.seek(((e.clientX - r.left) / r.width) * duration);
    });
    if (editable) {
      tlEl.querySelectorAll("[data-tl-cue]").forEach((el) => {
        el.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          const c = allCues.find((x) => x.key === el.dataset.tlCue);
          const r = tlEl.getBoundingClientRect();
          el.setPointerCapture(e.pointerId);
          let t = cueVal(c);
          const move = (ev) => {
            t = Math.max(c.min, Math.min(c.max ?? duration, ((ev.clientX - r.left) / r.width) * duration));
            el.style.left = `${(t / duration) * 100}%`;
            stage.seek(t);
          };
          const up = () => {
            el.removeEventListener("pointermove", move);
            el.removeEventListener("pointerup", up);
            const idx = tl.shots.findIndex((s) => s.sceneId === c.scene);
            if (idx >= 0 && idx !== selShot) selShot = idx;
            setCue(c, t, true);
          };
          el.addEventListener("pointermove", move);
          el.addEventListener("pointerup", up);
        });
      });
    }
  }

  function drawWave() {
    const cv = $("#sd-wave");
    if (!cv || !peaks) return;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    cv.width = w * dpr;
    cv.height = h * dpr;
    const g = cv.getContext("2d");
    g.scale(dpr, dpr);
    g.fillStyle = getComputedStyle(cv).color || "#71717A";
    const n = peaks.peaks.length;
    const span = peaks.duration / duration; // 音轨可能比全片短（落版静音）
    for (let i = 0; i < n; i++) {
      const x = (i / n) * w * span;
      const a = peaks.peaks[i] * (h / 2 - 1);
      g.fillRect(x, h / 2 - a, Math.max(1, (w * span) / n - 0.5), a * 2 || 1);
    }
  }

  let lastPlaying = null;
  stage.onTime((t) => {
    $("#sd-time").textContent = `${fmtTimecode(t, fps)} / ${fmtTimecode(duration, fps)}`;
    const head = $("#sd-tl-head");
    if (head && duration) head.style.left = `${(t / duration) * 100}%`;
    if (lastPlaying !== stage.playing) {
      lastPlaying = stage.playing;
      $("#sd-play-shot").innerHTML = `${uiIcon(stage.playing ? "pause" : "play", { size: 13 })}<span>${stage.playing ? "暂停" : "本镜及前后"}</span>`;
    }
  });
  stage.seek(curT);
  {
    const list = $("#sd-script-list");
    const el = host.querySelector(`.sd-shot[data-shot="${selShot}"]`);
    if (list && el) list.scrollTop += el.getBoundingClientRect().top - list.getBoundingClientRect().top - 8;
  }

  $("#sd-play-shot").addEventListener("click", () => {
    if (stage.playing) { stage.pause(); return; }
    const sh = tl.shots[selShot];
    if (!sh) { stage.play(); return; }
    stage.play({ from: Math.max(0, sh.startSec - CONTEXT_SEC), to: Math.min(duration, sh.endSec + CONTEXT_SEC), loop: true });
  });
  $("#sd-play-all").addEventListener("click", () => stage.play());
  $("#sd-step-back").addEventListener("click", () => stage.step(-1));
  $("#sd-step-fwd").addEventListener("click", () => stage.step(1));
  $("#sd-safe").addEventListener("change", (e) => stage.setSafeZones(e.target.checked));

  function onKey(e) {
    if (!document.body.contains(host)) { document.removeEventListener("keydown", onKey); stage.destroy(); return; }
    if (!document.getElementById("modal-backdrop").hidden) return;
    const t = e.target;
    if (e.metaKey || e.ctrlKey || e.altKey || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName)))) return;
    if (e.code === "Space") { e.preventDefault(); $("#sd-play-shot").click(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); stage.step(-1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); stage.step(1); }
  }
  document.addEventListener("keydown", onKey);

  // 后台任务完成（出新版本）：刷新时间线；有新版本就提示对照
  let prevCount = tl.exports.length;
  ctx.onJobRefresh = async () => {
    tl = await api.getTimeline(pid);
    latest = tl.exports.at(-1);
    cuesInfo = isDirector ? await api.getCues(pid).catch(() => cuesInfo) : null;
    renderingJob = false;
    drawBinding();
    drawInspector();
    if (tl.exports.length > prevCount) {
      prevCount = tl.exports.length;
      const a = tl.exports[tl.exports.length - 2];
      const b = tl.exports[tl.exports.length - 1];
      ctx.toast(`${ver(b.version)}已出，可以和${ver(a.version)}并排对照`);
      stage.reload();
    }
    return true;
  };

  drawBinding();
  drawScript();
  drawInspector();
  drawTimeline();
  if (tl.audio) {
    loadPeaks(`/files/projects/${pid}/${tl.audio}`).then((p) => { peaks = p; drawWave(); });
  }
  window.addEventListener("resize", drawWave);
  return { pause: () => stage.pause(), shot: () => tl.shots[selShot], destroy: () => { stage.destroy(); document.removeEventListener("keydown", onKey); window.removeEventListener("resize", drawWave); } };
}
