/**
 * S15「看片」：一栏决策面板（这一版改了什么 → 我的意见 → 自动检查 → 决定按钮），
 * 以及「确认修改」模式（?mode=confirm：改之前 / 改之后并排）、验收与下载。
 * 复用已有接口：项目详情、意见（draft / submit）、qc-ack、批准、交付包、封面。叠加对比、关键帧、归因等在「专业工具」（review.js）。
 */
import { visualReview } from "./art-desk.js";
import { openBoard, openTaste, openFormats } from "./direction.js";
import { voicePanel, evidencePanel, bindImpact } from "./creator.js";
import { bindChapters } from "./chapters.js";
import { api, escapeHtml } from "./api.js";
import { uiIcon } from "./icons.js";
import { chip, sayToAgent, userText } from "./ui.js";
import { aspectName, blockerSentence, clock, deliveryText, durText, editNote, fbState, qcSentence, styleName, untestedSentence, ver, verNum } from "./words.js";

const SENT = new Set(["open", "reopened", "in_progress"]);

function isDraft(f) {
  return Boolean(f.draft);
}

/** 播放器主/辅按钮统一使用标准 Lucide play/pause 图标（保留原有纯文本语义与 E2E 选择器）。 */
function playBtnHtml(playing, label) {
  return `${uiIcon(playing ? "pause" : "play", { size: 14 })}<span>${escapeHtml(label)}</span>`;
}

function setPlayBtn(btn, playing, label) {
  if (!btn) return;
  const key = `${playing ? 1 : 0}:${label}`;
  if (btn.dataset.playState === key) return;
  btn.dataset.playState = key;
  btn.innerHTML = playBtnHtml(playing, label);
}

/** 平台安全区参考叠加层（横屏 16:9 / 竖屏 9:16），统一非缩放 1.75px 描边与暗房校准语义色。 */
function safeZoneSvg(w, h) {
  const isWide = w > h;
  const viewBox = isWide ? "0 0 1920 1080" : "0 0 1080 1920";
  const body = isWide
    ? `<rect x="192" y="108" width="1536" height="864" fill="none" stroke="rgba(224,90,71,.82)" stroke-width="1.75" vector-effect="non-scaling-stroke"/>
      <line x1="0" y1="910" x2="1920" y2="910" stroke="rgba(236,234,228,.55)" stroke-width="1.75" stroke-dasharray="8 8" vector-effect="non-scaling-stroke"/>`
    : `<rect x="76" y="156" width="928" height="1529" fill="none" stroke="rgba(226,168,87,.78)" stroke-width="1.75" stroke-dasharray="10 8" vector-effect="non-scaling-stroke"/>
      <rect x="76" y="1460" width="928" height="230" fill="rgba(224,90,71,.14)" stroke="rgba(224,90,71,.85)" stroke-width="1.75" vector-effect="non-scaling-stroke"/>
      <rect x="930" y="700" width="150" height="700" fill="rgba(224,90,71,.14)" stroke="rgba(224,90,71,.85)" stroke-width="1.75" vector-effect="non-scaling-stroke"/>`;
  return `<svg class="wz-safe" viewBox="${viewBox}" preserveAspectRatio="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

const SPOTS = 5; // 自动检查默认列出的位置数，其余展开看

export async function renderWatchView(el, ctx, seq = ctx.renderSeq) {
  const pid = ctx.state.activeProjectId;
  const params = ctx.state.params || {};
  if (!pid) {
    ctx.navigate("inbox");
    return;
  }
  let [reviewMap, detail, tasksRes, stylesRes] = await Promise.all([
    api.reviewMap(pid).catch(() => null),
    api.getProject(pid), api.listTasks().catch(() => ({ tasks: [] })), api.listStyles().catch(() => ({ styles: [] })),
  ]);
  if (seq !== ctx.renderSeq) return;
  ctx.refreshBadge(ctx.state.projectsCache);
  const styles = stylesRes.styles || [];
  let task = (tasksRes.tasks || []).filter((t) => t.projectId === pid).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0] || null;
  let proj = detail.project || {};
  const del = proj.delivery || {};
  let W, H, fps;
  const title = proj.title || pid;

  const exps = () => detail.exports || [];
  const latest = () => exps()[exps().length - 1] || null;
  let curVer = params.v && exps().some((e) => e.version === params.v) ? params.v : latest()?.version;
  let point = null;
  let pendingSec = 0;
  let safeOn = false;
  let confirmIdx = 0;
  let rejectedInRound = 0; // 这一轮确认里退回了几处：全部看完后才提示发给 Agent
  const hasPlaceholder = (detail.audioInput?.source
    ? detail.audioInput.source === "tts-preview" : (task?.projectView?.placeholderVoice ?? task?.voice === "placeholder"));
  const scratchKey = (exp = curExp()) => JSON.stringify(["avs.writing", pid, exp.version, exp.sha256]);
  const memory = new Map();
  let saving = false;
  function scratch(exp) {
    const key = scratchKey(exp);
    if (memory.has(key)) return memory.get(key);
    try { return JSON.parse(sessionStorage.getItem(key)); }
    catch { return null; }
  }
  function finishWriting() {
    if (saving) return false;
    const unfinished = exps().find((exp) => scratch(exp));
    if (!unfinished) return true;
    if (unfinished.version !== curVer) switchVersion(unfinished.version);
    el.querySelector("#wz-text")?.focus();
    ctx.toast("还有未记下的意见，请先记下或取消。");
    return false;
  }
  function remember() {
    const text = el.querySelector("#wz-text").value;
    if (!text.trim()) return forget();
    const value = { text, preserve:el.querySelector('#note-preserve').checked, range:el.querySelector("#note-range").value,end:el.querySelector("#note-end").value, scope: el.querySelector("#wz-scope").checked, point, sec: pendingSec };
    memory.set(scratchKey(), value);
    try { sessionStorage.setItem(scratchKey(), JSON.stringify(value)); } catch { /* 当前页面仍可恢复 */ }
  }
  function forget(key = scratchKey()) {
    memory.delete(key);
    try { sessionStorage.removeItem(key); } catch { /* 本地存储可能被禁用 */ }
  }
  function restore() {
    const note = scratch();
    if (!note?.text || !Number.isFinite(note.sec) || proj.status === "approved") return;
    const v = el.querySelector("#wz-video");
    pendingSec = note.sec;
    point = note.point;
    v.currentTime = pendingSec;
    el.querySelector("#wz-text").value = note.text;
    el.querySelector("#note-range").value=note.range || "point";
    el.querySelector("#note-end").value=note.end || "";
    el.querySelector("#note-end").hidden=note.range!=="range";
    el.querySelector("#wz-scope").checked = note.scope;
    el.querySelector('#note-preserve').checked = Boolean(note.preserve);
    showPin(point);
    openCompose(false);
  }
  function showPin(pt) {
    const layer = el.querySelector("#wz-layer");
    if (pt?.box) {
      const rect = document.createElement('span');
      rect.className='wz-region';
      for (const prop of ['left','top','width','height']) rect.style[prop]=(Number(pt.box[prop])*100)+'%';
      layer.replaceChildren(rect);
      return;
    }
    layer.innerHTML = pt ? `<span class="wz-pin" style="left:${Number(pt.x)*100}%;top:${Number(pt.y)*100}%"></span>` : "";
  }
  function switchVersion(version, sec = null, pin = null) {
    if (saving) return;
    const time = sec ?? ctx.work.sec();
    curVer = version;
    const query = new URLSearchParams(params);
    query.delete("mode");
    params.mode = "";
    query.delete("t");
    query.set("v", version);
    history.replaceState(null, "", `#watch/${encodeURIComponent(pid)}?${query}`);
    safeOn = false;
    point = null;
    draw();
    const v = el.querySelector("#wz-video");
    if (v && !scratch()) {
      v.currentTime = time;
      showPin(pin);
    }
  }

  const invalidExport = () => !proj.inferred && reviewMap &&
    (reviewMap.version !== latest()?.version || reviewMap.errors.length > 0);
  // 检查没通过或工程后来又改过时，问题位置仍对应这一版成片；文件或报告对不上才不可信。
  const badEvidence = () => invalidExport() && (reviewMap.version !== latest()?.version ||
    reviewMap.errors.some((e) => e.code !== "CHECK_BLOCKED"));
  const fb = () => detail.feedback || [];
  const drafts = () => fb().filter(isDraft);
  const sent = () => fb().filter((f) => !isDraft(f) && f.author !== "agent" && SENT.has(f.status));
  const fixed = () => fb().filter((f) => f.status === "fixed").sort((a, b) => Number(a.timeSec) - Number(b.timeSec));
  const curExp = () => exps().find((e) => e.version === curVer) || latest();

  async function reload() {
    detail = await api.getProject(pid);
  }

  // ---------------------------------------------------------------- 外框
  function metaText() {
    const duration = curExp() === latest() && detail.qc?.frames ? detail.qc.frames / fps
      : curExp()?.reviewFormat?.durationSec || (curExp() === latest() ? task?.projectView?.durationSec : null);
    return [aspectName(W, H), duration ? durText(duration) : "", styleName(proj.styleRef, styles)].filter(Boolean).join(" · ");
  }
  // 版本、时间点交给作品外壳，换模式时带过去
  let lastSec = 0;
  ctx.work = {
    pid, versions: exps, version: () => curVer, setVersion: (v) => switchVersion(v), fps: () => fps || 30,
    sec: () => el.querySelector("#wz-video, #cf-b")?.currentTime ?? lastSec,
  };

  function draw() {
    lastSec = ctx.work?.pid === pid ? ctx.work.sec() : 0;
    ctx.drawShell();
    const format = curExp()?.reviewFormat || del;
    W = Number(format.width || 1080);
    H = Number(format.height || 1920);
    fps = Number(format.fps || 30);
    el.querySelectorAll("video").forEach((v) => v.pause());
    if (!exps().length) {
      el.innerHTML = `<div class="page-wide"><div class="empty-note">还没有生成视频。Agent 做好后会出现在首页。
        <button class="btn btn-sm" type="button" id="wz-to-tasks">看任务进度</button></div></div>`;
      el.querySelector("#wz-to-tasks")?.addEventListener("click", () => ctx.navigate("tasks"));
      return;
    }
    if (params.step === "delivery") {
      drawDelivery();
      return;
    }
    if (params.mode === "confirm" && fixed().length) {
      drawConfirm();
      return;
    }
    const portrait = H > W;
    const initDur = (curExp() === latest() && detail.qc?.frames ? detail.qc.frames / fps : 0)
      || curExp()?.reviewFormat?.durationSec
      || (curExp() === latest() ? task?.projectView?.durationSec : 0)
      || 0;
    el.innerHTML = `
      <div class="page-watch">
        <div class="wz-grid${sideHidden() ? " no-side" : ""}${portrait ? " is-portrait" : ""}">
          <div class="wz-left">
            <div class="wz-monitor-shell">
              <div class="wz-stage" style="--ar:${W} / ${H}">
                <div class="wz-frame" style="aspect-ratio:${W} / ${H}">
                  <video id="wz-video" src="${escapeHtml(curExp().url)}" playsinline preload="metadata"></video>
                  <div class="wz-layer" id="wz-layer" title="暂停后点画面，在那个位置记一条意见"></div>
                  <div id="wz-safe-host"></div>
                </div>
              </div>
              <div class="wz-transport-dock">
                <div id="wz-chapters"></div>
                <div class="dk-scrub-rail" id="wz-scrub" role="slider" tabindex="0" aria-label="播放进度" aria-valuemin="0" aria-valuemax="1000" aria-valuenow="0">
                  <div class="dk-scrub-track">
                    <div class="dk-scrub-fill" id="wz-scrub-fill"></div>
                    <div class="dk-scrub-markers" id="wz-scrub-markers"></div>
                    <div class="dk-scrub-head" id="wz-scrub-head"></div>
                  </div>
                </div>
                <div class="wz-controls">
                  <button class="btn btn-primary btn-sm" type="button" id="wz-play">${playBtnHtml(false, "播放")}</button>
                  <span class="wz-time mono tnum" id="wz-time">${clock(0)} / ${clock(initDur)}</span>
                  <div class="wz-under">
                    ${proj.status === "approved" ? "<span>已验收 · 复制后可续改</span>"
                      : '<span class="wz-under-tip">暂停点画面标位 · <button class="wz-link" type="button" id="wz-note-here">在这一刻记一条</button></span>'}
                    <span class="key-hint">空格播放 · ← → 逐帧 · M 记意见</span>
                    <button class="wz-link" type="button" id="wz-side" aria-expanded="${!sideHidden()}">${sideHidden() ? "展开右栏" : "收起右栏"}</button>
                  </div>
                </div>
              </div>
            </div>
            <button type="button" id="wz-resume" class="btn btn-sm" hidden></button>
            <details class="wz-tools">
              <summary>更多看片工具</summary>
              <div class="wz-tool-row">
                ${exps().indexOf(curExp()) > 0 ? `<button class="btn btn-sm" type="button" id="wz-cmp">和上一版并排看</button>` : ""}
                <button class="btn btn-sm" type="button" data-frame-step="-1">后退一帧</button>
                <button class="btn btn-sm" type="button" data-frame-step="1">前进一帧</button>
                <button class="btn btn-sm" type="button" data-rate="0.5">慢放</button>
                <button class="btn btn-sm" type="button" data-rate="1">正常速度</button>
                <button class="btn btn-sm" type="button" id="wz-safe">显示平台遮挡区</button>
                <button class="btn btn-sm" type="button" id="wz-cover">用这一帧当封面</button>
                <button class="btn btn-sm" type="button" id="wz-board">导演预演</button>
                ${curExp().sha256 ? `<button class="btn btn-sm" type="button" id="wz-visual">画面检查</button>
                <button class="btn btn-sm" type="button" id="wz-pref">记住这一刻</button>
                <button class="btn btn-sm" type="button" id="wz-formats">适配其他画幅</button>` : ""}
                <button class="btn btn-sm" type="button" id="wz-voice">逐句听配音</button>
                <button class="btn btn-sm" type="button" id="wz-sources">脚本和素材来源</button>
                <button class="btn btn-sm" type="button" id="wz-desk">在分镜精修中打开此处</button>
                <button class="btn btn-sm" type="button" id="wz-full">专业工具</button>
              </div>
            </details>
          </div>
          <aside class="wz-panel" aria-label="这一版">
            <div class="wz-scroll">
              <div id="wz-cut-summary">${changesHtml()}</div>
              <section class="wz-sec" id="wz-notes">${notesHtml()}</section>
              <section class="wz-sec" id="wz-qc">${qcHtml()}</section>
            </div>
            <div class="wz-decide" id="wz-decide">${decideHtml()}</div>
          </aside>
        </div>
      </div>`;
    bindMain();
  }

  // 右栏收起是个人习惯，记在本机
  function sideHidden() {
    try { return localStorage.getItem("avs.watch.side") === "off"; } catch { return false; }
  }
  function setSide(hidden) {
    try { localStorage.setItem("avs.watch.side", hidden ? "off" : "on"); } catch { /* 只影响这一次 */ }
    el.querySelector(".wz-grid").classList.toggle("no-side", hidden);
    const b = el.querySelector("#wz-side");
    b.textContent = hidden ? "展开右栏" : "收起右栏";
    b.setAttribute("aria-expanded", String(!hidden));
  }

  // ---------------------------------------------------------------- 右栏各段
  // 剪辑台导出的版本能追到片段；其他版本只能定位时间，不给入口。
  const editLink = (j, kind) => curExp()?.render?.engine !== "remotion-edit" ? "" :
    `<a class="btn btn-sm" href="/assets/editor/index.html?${escapeHtml(new URLSearchParams({
      project: pid, version: curExp().version, frame: j.startFrame ?? j.frame, kind }).toString())}">去剪辑台修</a>`;

  function changesHtml() {
    const e = curExp();
    const isLatest = e === latest();
    const note = (isLatest && task?.status === "delivered" && task.deliveredVersion === e.version && task.deliveryNote)
      || e.changes || (verNum(e.version) === 1 ? "第一版。" : "");
    const voice = isLatest && hasPlaceholder;
    return `
      <section class="wz-sec">
        <p class="wz-muted">${escapeHtml(metaText())}</p>
        <h3 class="wz-h">这一版改了什么</h3>
        ${note ? userText(deliveryText(note), "p", "wz-note") : `<p class="wz-note">没有记下说明。</p>`}
        ${e.omitsEdit ? '<p class="warn-note">这一版不含人工剪辑。剪辑台里的修改没有合进来，需要保留时请从剪辑台导出。</p>' : ""}
        ${isLatest && detail.editPending && !e.omitsEdit ? '<p class="warn-note">剪辑台有还没导出的改动，这一版里没有。</p>' : ""}
        ${voice ? `<p class="warn-note">现在用的是电脑合成的占位配音。正式发布前建议换配音：在对话里跟 Agent 说「换成 AI 配音」或把录音发给它。</p>` : ""}
        ${isLatest && reviewMap?.errors?.length && !proj.inferred ? `<p class="stuck-note">${escapeHtml(reviewMap.errors[0].text)}</p>` : ""}
        ${isLatest && reviewMap && !reviewMap.timelineMatched && !reviewMap.errors.length ? '<p class="wz-muted">当前分镜与这一版的关系无法确认，已隐藏镜头定位。</p>' : ""}
        ${isLatest && reviewMap?.timelineMatched && reviewMap.timelineSource === "snapshot" && reviewMap.binding !== "in-sync" ? '<p class="wz-muted">工程已有变化，当前显示导出时保存的镜头和台词。</p>' : ""}
        ${!isLatest ? `<p class="warn-note">你在看旧版本。要验收请切到最新一版。</p>` : ""}
      </section>`;
  }

  function protection(f) {
    if(!f.preserve || f.status!=='fixed') return '';
    const status=f.areaReview?.version===f.fixedIn ? f.areaReview.state : 'unknown';
    if(status==='similar') return '<p class="wz-muted">要保留的区域抽查结果相近，请对照确认。</p>';
    if(status==='review') return '<p class="warn-note">要保留的区域有画面变化，请重点对照。</p>';
    return '<p class="warn-note">这次未能核对保留区域，请查看前后两版。</p>';
  }
  /** 接手后 Agent 写的打算：只取这一次接手的，上一轮的不算。 */
  function planHtml(f) {
    const hist = f.history || [];
    const said = hist.slice(hist.map((h) => h.to).lastIndexOf('in_progress')).reverse().find((h) => h.by === 'agent' && h.note);
    return said ? `<p class="wz-muted note-plan">Agent 的打算：${userText(said.note)}</p>` : '';
  }
  function noteActions(f) {
    const id = escapeHtml(f.id);
    if (isDraft(f)) return `<div class="note-actions"><button type="button" class="wz-link" data-edit-draft="${id}">编辑文字</button><button type="button" class="wz-link" data-del="${id}">删掉这条</button></div>`;
    if (f.author === 'agent') return '';
    if (f.status === 'in_progress') return `${planHtml(f)}<button type="button" class="wz-link note-take-back" data-take-back="${id}">制作中断了？收回重派</button>`;
    const change = [...(f.history || [])].reverse().find(h => h.to === 'fixed' && h.note);
    const again = [...(f.history || [])].reverse().find(h => h.to === 'reopened' && h.note);
    if (f.status === 'reopened' && again) return userText('补充要求 · ' + again.note, 'p', 'note-response');
    if (f.status === 'fixed' && change) return userText('已改 · ' + change.note, 'p', 'note-response');
    return '';
  }

  function noteHtml(f) {
    const [st, tone] = fbState(f);
    return `<div class="wz-fb">
      <div class="wz-fb-top"><button class="wz-tc tnum" type="button" data-locate="${escapeHtml(f.id)}">${f.exportVersion ? escapeHtml(ver(f.exportVersion)) + " · " : ""}${clock(f.timeSec)}</button>
        ${chip(st, tone)}</div>
      ${f.line ? userText("「" + f.line + "」", "p", "wz-muted") : ""}
      ${f.author === "agent" ? '<span class="wz-src">Agent 自查发现</span>' : ""}${userText(f.comment, "p", "wz-fb-text")}${protection(f)}
      ${noteActions(f)}
    </div>`;
  }

  function notesHtml() {
    const active = [], done = [];
    for (const f of fb()) {
      const pending = isDraft(f) || SENT.has(f.status) || f.status === "fixed";
      (pending ? active : done).push(f);
    }
    active.sort((a, b) => Number(a.timeSec) - Number(b.timeSec));
    return `
      <h3 class="wz-h">我的意见 <small>${active.length ? `${active.length} 条` : "还没有"}</small></h3>
      <form class="wz-compose" id="wz-compose" hidden>
        <p class="wz-where tnum" id="wz-where"></p><span class="note-key-help wz-muted">⌘ / Ctrl + Enter 记下草稿</span>
        <label class="sr-only" for="wz-text">要怎么改</label>
        <div class="studio-actions"><select class="select" id="note-range" aria-label="意见范围"><option value="point">这一刻</option><option value="range">这一段</option><option value="all">全片</option></select><input class="input" type="number" min="0" step="any" id="note-end" aria-label="结束秒数" placeholder="结束秒数" hidden></div>
        <textarea id="wz-text" rows="3" aria-describedby="wz-where wz-err" placeholder="说一句要怎么改，例如：这里的数字太小，手机上看不清" required></textarea>
        <label class="wz-scope"><input type="checkbox" id="note-preserve"> 修改时保留这部分</label>
        <label class="wz-scope"><input type="checkbox" id="wz-scope"> 以后同类视频也这样做</label>
        <p class="form-err" id="wz-err" role="alert" hidden></p>
        <div class="form-foot"><button class="btn btn-ghost btn-sm" type="button" id="wz-cancel">取消</button>
          <button class="btn btn-primary btn-sm" type="submit">记下</button></div>
      </form>
      ${active.map(noteHtml).join("") || `<p class="wz-empty" id="wz-empty">暂停后点选或拖动框选。<span class="note-key-help">按 M 写意见，方向键逐帧查看，按住 Shift 每次跳一秒。</span></p>`}
      ${done.length ? `<details class="wz-muted wz-history"><summary>已处理的意见（${done.length}）</summary>
        ${done.map(noteHtml).join("")}</details>` : ""}`;
  }

  function qcHtml() {
    const q = detail.qc;
    if (!q) return `<h3 class="wz-h">自动检查</h3><p class="wz-muted">还没有检查记录。</p>`;
    const onLatest = curExp() === latest();
    if (onLatest && invalidExport() && !q.missing?.length && !q.stale?.length && q.verdict !== "blocked") {
      return '<h3 class="wz-h">自动检查</h3><p class="stuck-note">无法核对成片与终检记录，请先让 Agent 检查文件和版本。</p>';
    }
    if (!onLatest) return '<h3 class="wz-h">自动检查</h3><p class="wz-muted">切回最新版查看对应的检查结果。</p>';
    const blockers = [...(q.stale || []), ...(q.missing || [])].map((b) => ({ text: blockerSentence(b), raw: b.text }))
      .concat((q.items || []).filter((it) => it.state === "fail").map((it) => ({ text: qcSentence(it)[0], raw: it.title })));
    const review = (q.items || []).filter((it) => it.state === "needs-review");
    const open = review.filter((it) => !it.acked);
    // 报告对不上这一版时，旧报告里的位置不能当证据
    const located = !(q.missing?.length || badEvidence() || (proj.inferred && q.stale?.length));
    const isEvents = (it) => ["frame-events", "audio-events"].includes(it.name);
    const info = located ? (q.items || []).flatMap((it) => it.infoJumps || []) : [];
    const untested = (q.items || []).filter((it) => it.state === "not-tested");
    // 一处一个按钮：声音点了从前 1 秒播到后 1 秒，画面点了定位
    const spot = (j) => {
      const at = clock(Number(j.frame) / fps);
      return `<li>${j.listenFrom != null
        ? `<button class="wz-tc tnum" type="button" data-listen="${Number(j.listenFrom)}" data-until="${Number(j.listenTo)}" aria-label="听 ${at} 前后">${uiIcon("play", { size: 14 })} ${at}</button>`
        : `<button class="wz-tc tnum" type="button" data-seek="${(Number(j.frame) + 0.25) / fps}" aria-label="看 ${at}">${at}</button>`}
        ${escapeHtml(j.label)}${editLink(j, j.kind)}</li>`;
    };
    let room = SPOTS; // 整片默认最多列这么多处，先列严重的
    const spots = (it) => {
      const all = located && isEvents(it) ? it.jumps || [] : [];
      if (!all.length) return "";
      const first = new Set([...all].sort((a, b) => b.weight - a.weight).slice(0, room));
      room -= first.size;
      const rest = all.filter((j) => !first.has(j));
      return `${first.size ? `<ul class="qc-spots">${all.filter((j) => first.has(j)).map(spot).join("")}</ul>` : ""}
        ${rest.length ? `<details class="wz-qc-more"><summary>${first.size ? "还有" : "共"} ${rest.length} 处</summary><ul class="qc-spots">${rest.map(spot).join("")}</ul></details>` : ""}`;
    };
    const card = (it) => {
      const [q1, why] = qcSentence(it);
      const j = isEvents(it) ? null : it.jumps?.[0];
      return `<div class="wz-qc ${it.acked ? "is-ok" : ""}">
        <b>${escapeHtml(q1)}${j ? ` <button class="wz-tc tnum" type="button" data-seek="${(Number(j.frame) + 0.25) / fps}">${clock(Number(j.frame) / fps)}</button>` : ""}</b>
        ${it.acked ? `<p class="wz-muted">你标了「没问题」</p>` : `<p>${escapeHtml(why)}</p>${spots(it)}<div class="wz-qc-acts">
          <button class="btn btn-sm" type="button" data-ack="${escapeHtml(it.key)}">没问题</button>
          <button class="btn btn-sm" type="button" data-qcfix="${escapeHtml(it.key)}">请 Agent 改</button>${j ? editLink(j, it.name) : ""}</div>`}
      </div>`;
    };
    return `
      <h3 class="wz-h">自动检查 <small>${blockers.length ? "有问题要先处理" : open.length ? `${open.length} 项请你判断`
        : untested.length ? `${untested.length} 项没检查` : "没有问题"}</small></h3>
      ${blockers.length ? `<div class="stuck-note">这一版还不能验收：${blockers.map((b) => `<span title="${escapeHtml(b.raw || "")}">${escapeHtml(b.text)}</span>`).join("；")}
        <button class="btn btn-sm" type="button" id="wz-recheck">重新检查</button></div>` : ""}
      ${(q.items || []).filter((it) => it.state === "fail" && isEvents(it)).map(spots).join("")}
      ${open.slice(0, 1).map(card).join("")}
      ${open.length > 1 ? `<details class="wz-qc-more"><summary>还有 ${open.length - 1} 项：${open.slice(1).map((it) => escapeHtml(qcSentence(it)[0])).join("；")}</summary>
        ${open.slice(1).map(card).join("")}</details>` : ""}
      ${review.filter((it) => it.acked).map(card).join("")}
      ${!blockers.length && !review.length ? `<p class="wz-muted">${untested.length ? "其他项目检查过，没发现问题。" : "画面、声音、时长都检查过，没发现问题。"}</p>` : ""}
      ${untested.length ? `<details class="wz-qc-more"><summary>未检查 ${untested.length} 项</summary>
        ${untested.map((it) => `<p class="wz-muted">${escapeHtml(untestedSentence(it))}</p>`).join("")}</details>` : ""}
      ${info.length ? `<details class="wz-qc-more" id="wz-info"><summary>仅供参考 ${info.length} 处</summary>
        <p class="wz-muted">说话起落、节拍这类正常变化，不用处理。</p><ul class="qc-spots qc-info">${info.map(spot).join("")}</ul></details>` : ""}`;
  }

  function decideHtml() {
    const approved = proj.status === "approved";
    let main;
    let sub = "";
    if (approved) {
      main = `<button class="btn btn-lg btn-block" type="button" id="wz-dl">已验收 · 下载文件</button>`;
      sub = `验收的是${escapeHtml(ver(proj.approval?.version || latest()?.version))}`;
    } else if (fixed().length && !drafts().length) {
      main = `<button class="btn btn-primary btn-lg btn-block" type="button" id="wz-to-confirm">确认改动（${fixed().length} 处）</button>`;
      if (sent().length) main += '<button class="btn btn-block" type="button" id="wz-pending">刷新返修进度</button>';
      sub = sent().length ? `还有 ${sent().length} 条意见没改完` : "";
    } else if (drafts().length) {
      main = `<button class="btn btn-crimson btn-lg btn-block" type="button" id="wz-send">提交 ${drafts().length} 条修改意见</button>`;
      sub = "意见已保存，尚未开始修改";
    } else if (sent().length) {
      const working=sent().filter(f=>f.status==="in_progress").length;
      main = `<button class="btn btn-lg btn-block" type="button" id="wz-pending">刷新返修进度</button>`;
      sub = `${working ? `正在修改 ${working} 条。` : ""}${working<sent().length ? `${sent().length-working} 条已提交，等待接手。制作会话已结束时，在对话里说「接着改」即可。` : "改好后可在这里看变化。"}`;
    } else if (task && ["rejected", "queued", "in_progress"].includes(task.status)) {
      main = `<button class="btn btn-lg btn-block" type="button" disabled>${task.status === "in_progress" ? "AI 制作中…" : "等待 AI 接手"}</button>`;
      sub = "做好后会回到首页";
    } else if (proj.inferred || proj.status !== "awaiting_review") {
      main = '<p class="wz-sub">这部视频目前只供预览，尚未进入验收。</p>';
    } else if (invalidExport()) {
      main = '<button class="btn btn-lg btn-block" type="button" id="wz-reload">重新读取成片与检查结果</button>';
      sub = "成片或检查记录有问题，暂时不能验收";
    } else if (curExp() !== latest()) {
      main = `<button class="btn btn-lg btn-block" type="button" id="wz-to-latest">切到最新版再验收</button>`;
    } else {
      main = `<button class="btn btn-primary btn-lg btn-block" type="button" id="wz-accept">满意，验收${escapeHtml(ver(latest().version))}</button>`;
      sub = "不满意？暂停视频，点画面上要改的地方写一句";
    }
    const canReject = task?.status === "delivered";
    return `${main}${sub ? `<p class="wz-sub">${sub}</p>` : ""}
      <details class="wz-more"><summary>更多</summary><div class="more-pop">
        ${canReject ? `<button type="button" id="wz-reject">整片不行，退回重做</button>` : ""}
        <button type="button" id="wz-handoff">复制完整修订指令</button>
      </div></details>`;
  }

  /** 阶段栏的状态以后端为准：意见增删、提交、确认之后重新取一次。 */
  async function syncState() {
    const ws = await api.workState(pid).catch(() => null);
    if (!ws || seq !== ctx.renderSeq) return;
    const cached = ctx.state.projectsCache.find((p) => p.projectId === pid);
    if (cached) cached.workState = ws;
    ctx.drawShell();
  }

  function renderWatchMarkers() {
    const host = el.querySelector("#wz-scrub-markers");
    const v = el.querySelector("#wz-video");
    if (!host) return;
    const dur = (v && Number.isFinite(v.duration) && v.duration > 0) ? v.duration : 0;
    if (!dur) { host.innerHTML = ""; return; }
    const pins = fb().filter((f) => !f.exportVersion || f.exportVersion === curVer);
    host.innerHTML = pins.map((f) => {
      const pct = Math.max(0, Math.min(100, (Number(f.timeSec || 0) / dur) * 100));
      const tone = f.status === "verified" ? "is-pass" : f.status === "fixed" ? "is-warn" : "is-accent";
      return `<span class="dk-scrub-pin ${tone}" style="left:${pct.toFixed(2)}%" title="${escapeHtml(clock(f.timeSec))} · ${escapeHtml(f.comment || "")}"></span>`;
    }).join("");
  }

  function refreshSide() {
    ctx.drawShell();
    syncState();
    const n = el.querySelector("#wz-notes");
    if (n) n.innerHTML = notesHtml();
    const q = el.querySelector("#wz-qc");
    if (q) q.innerHTML = qcHtml();
    const d = el.querySelector("#wz-decide");
    if (d) d.innerHTML = decideHtml();
    renderWatchMarkers();
    bindSide();
    restore();
  }

  // ---------------------------------------------------------------- 播放与点位
  function bindMain() {
    const v = el.querySelector("#wz-video");
    const cut = curExp();
    const key = JSON.stringify(['avs.position', pid, cut.version, cut.sha256]);
    const resume = el.querySelector('#wz-resume');
    // Offer a return point only for this exact cut. Notes and explicit links take precedence.
    function offerResume() {
      if (scratch() || params.t != null || !cut.sha256 || !resume || !v.isConnected) return;
      let saved = 0;
      try { saved = Number(sessionStorage.getItem(key)); } catch { return; }
      if (!(saved >= 1 && saved < v.duration - 0.4) || v.currentTime > 0.15) return;
      setPlayBtn(resume, false, "从 " + clock(saved) + " 继续");
      resume.hidden = false;
      resume.onclick = () => {
        resume.hidden = true;
        v.currentTime = saved;
        v.play().catch(() => ctx.toast('已定位，点击播放继续'));
      };
    }
    function rememberPosition() {
      if (!cut.sha256 || !v.isConnected || !Number.isFinite(v.duration) || v.seeking) return;
      try {
        if (v.ended || v.currentTime >= v.duration - 0.4) sessionStorage.removeItem(key);
        else if (v.currentTime >= 1) sessionStorage.setItem(key, String(v.currentTime));
      } catch { /* Browser storage may be disabled. */ }
    }
    v.addEventListener('loadedmetadata', offerResume, {once:true});
    if (v.readyState >= 1) offerResume();
    v.addEventListener('play', () => { if (resume) resume.hidden = true; });
    v.addEventListener('seeking', () => { if (resume) resume.hidden = true; });
    for (const event of ['pause','seeked','ended','timeupdate']) v.addEventListener(event, rememberPosition);
    const chapters = el.querySelector("#wz-chapters");
    if (reviewMap?.version === curExp().version) {
      bindChapters(chapters, v, reviewMap);
    } else if (curExp().hasReviewTimeline) {
      api.getTimeline(pid, curExp().version).then(({ snapshot }) => {
        if (!v.isConnected) return;
        if (snapshot) bindChapters(chapters, v, { ...snapshot, timelineMatched: true });
        else chapters.textContent = "这一版的审片记录校验未通过，已隐藏定位。";
      }).catch(() => {
        if (v.isConnected) chapters.textContent = "暂时无法读取这一版的镜头和台词。";
      });
    }
    v.addEventListener("error", () => {
      if (v.isConnected) ctx.toast("无法播放这一版，请检查成片文件。", true);
    });
    const play = el.querySelector("#wz-play");
    const scrub = el.querySelector("#wz-scrub");
    const scrubFill = el.querySelector("#wz-scrub-fill");
    const scrubHead = el.querySelector("#wz-scrub-head");
    const time = el.querySelector("#wz-time");
    const layer = el.querySelector("#wz-layer");
    const setScrubRatio = (ratio) => {
      const clamped = Math.max(0, Math.min(1, ratio || 0));
      const pct = `${(clamped * 100).toFixed(3)}%`;
      if (scrubFill) scrubFill.style.width = pct;
      if (scrubHead) scrubHead.style.left = pct;
      scrub?.setAttribute("aria-valuenow", String(Math.round(clamped * 1000)));
    };
    const sync = () => {
      time.textContent = `${clock(v.currentTime)} / ${clock(v.duration || 0)}`;
      if (v.duration) setScrubRatio(v.currentTime / v.duration);
      setPlayBtn(play, !v.paused, v.paused ? "播放" : "暂停");
    };
    v.addEventListener("timeupdate", sync);
    v.addEventListener("loadedmetadata", () => { sync(); renderWatchMarkers(); });
    v.addEventListener("play", () => { showPin(null); sync(); });
    v.addEventListener("seeked", () => {
      if (!v.isConnected) return;
      sync();
      if (point && v.paused) showPin(Math.abs(v.currentTime - pendingSec) < 1 / fps ? point : null);
    });
    v.addEventListener("pause", sync);
    play.addEventListener("click", () => (v.paused ? v.play().catch(() => {}) : v.pause()));
    if (scrub) {
      const seekAtClientX = (clientX) => {
        if (!v.duration) return;
        const r = scrub.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (clientX - r.left) / Math.max(1, r.width)));
        v.currentTime = ratio * v.duration;
        setScrubRatio(ratio);
      };
      scrub.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        scrub.focus({ preventScroll: true });
        if (e.isTrusted) scrub.setPointerCapture(e.pointerId);
        seekAtClientX(e.clientX);
        const onMove = (ev) => seekAtClientX(ev.clientX);
        const onUp = () => {
          scrub.removeEventListener("pointermove", onMove);
          scrub.removeEventListener("pointerup", onUp);
          scrub.removeEventListener("pointercancel", onUp);
        };
        scrub.addEventListener("pointermove", onMove);
        scrub.addEventListener("pointerup", onUp);
        scrub.addEventListener("pointercancel", onUp);
      });
      scrub.addEventListener("keydown", (e) => {
        if (!v.duration) return;
        const delta = e.shiftKey ? 5 : 1;
        if (e.key === "ArrowLeft") { e.preventDefault(); v.currentTime = Math.max(0, v.currentTime - delta); }
        else if (e.key === "ArrowRight") { e.preventDefault(); v.currentTime = Math.min(v.duration, v.currentTime + delta); }
        else if (e.key === "Home") { e.preventDefault(); v.currentTime = 0; }
        else if (e.key === "End") { e.preventDefault(); v.currentTime = v.duration; }
      });
    }
    if (v.readyState >= 1) renderWatchMarkers();
    layer.addEventListener("pointerdown", (e) => {
      // 不阻止的话，紧随其后的 mousedown 会把焦点从意见输入框挪回页面
      e.preventDefault();
      if (!v.paused) {
        v.pause();
        return;
      }
      if (proj.status === "approved" || saving) return;
      if (scratch()) return el.querySelector("#wz-text").focus();
      const r = layer.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      if (x < 0 || x > 1 || y < 0 || y > 1) return;
      const anchor = { x: Number(x.toFixed(4)), y: Number(y.toFixed(4)) };
      pendingSec=v.currentTime;
      const id=e.pointerId;
      if (e.isTrusted) layer.setPointerCapture(id);
      const move=(evt)=>{
        if (evt.pointerId!==id) return;
        const endX=Math.max(0,Math.min(1,(evt.clientX-r.left)/r.width));
        const endY=Math.max(0,Math.min(1,(evt.clientY-r.top)/r.height));
        const box={left:Math.min(x,endX),top:Math.min(y,endY),width:Math.abs(endX-x),height:Math.abs(endY-y)};
        point=box.width*r.width>=8 && box.height*r.height>=8
          ? {x:(x+endX)/2,y:(y+endY)/2,box} : anchor;
        showPin(point);
      };
      const finish=(evt)=>{
        if(evt.pointerId!==id)return;
        layer.removeEventListener('pointermove',move);
        layer.removeEventListener('pointerup',finish);
        layer.removeEventListener('pointercancel',finish);
        if(evt.type==='pointercancel'){clearPin();return;}
        move(evt);
        openCompose();
      };
      layer.addEventListener('pointermove',move);
      layer.addEventListener('pointerup',finish);
      layer.addEventListener('pointercancel',finish);
      move(e);

    });
    el.querySelector("#wz-note-here")?.addEventListener("click", () => {
      if (saving) return;
      if (scratch()) return el.querySelector("#wz-text").focus();
      v.pause();
      clearPin();
      pendingSec = v.currentTime;
      openCompose();
    });
    el.querySelectorAll("[data-frame-step]").forEach((b) => b.addEventListener("click", () => {
      v.pause();
      v.currentTime = Math.max(0, v.currentTime + Number(b.dataset.frameStep) / fps);
    }));
    el.querySelectorAll("[data-rate]").forEach((b) => b.addEventListener("click", () => {
      v.playbackRate = Number(b.dataset.rate);
      ctx.toast(v.playbackRate === 1 ? "正常速度" : "慢放 0.5 倍");
    }));
    el.querySelector("#wz-safe").addEventListener("click", (e) => {
      safeOn = !safeOn;
      el.querySelector("#wz-safe-host").innerHTML = safeOn ? safeZoneSvg(W, H) : "";
      e.currentTarget.textContent = safeOn ? "隐藏平台遮挡区" : "显示平台遮挡区";
    });
    el.querySelector("#wz-cover").addEventListener("click", async () => {
      v.pause();
      const last = Math.max(0, Math.round(v.duration * fps) - 1);
      const frame = Math.min(last, Math.floor(v.currentTime * fps + 1e-6));
      try {
        const out = await api.setCover(pid, { version: curExp().version, frame });
        detail.cover = out.cover;
        ctx.toast(`已把 ${clock(v.currentTime)} 这一帧设为封面`);
      } catch (err) {
        ctx.toast(err.message || "设置封面失败", true);
      }
    });
    el.querySelector("#wz-visual")?.addEventListener("click", () => visualReview(ctx,pid,curExp(),v));
    el.querySelector("#wz-board").onclick = () => { v.pause(); openBoard(ctx, pid); };
    el.querySelector("#wz-formats")?.addEventListener("click", () => { v.pause(); openFormats(ctx, pid, curExp().version, curExp().sha256); });
    el.querySelector("#wz-pref")?.addEventListener("click", () => {
      v.pause();
      openTaste(ctx, { projectId: pid, version: curExp().version, timeSec: v.currentTime,
        sha256: curExp().sha256, title, style: proj.styleRef });
    });
    el.querySelector("#wz-voice").onclick = () => { v.pause(); voicePanel(ctx, pid); };
    el.querySelector("#wz-sources").onclick = () => { v.pause(); evidencePanel(ctx, pid); };
    el.querySelector("#wz-desk").addEventListener("click", () => {
      ctx.state.storyboardIntent = { pid, sec: v.currentTime };
      ctx.state.sbMode = { ...(ctx.state.sbMode || {}), [pid]: "desk" };
      ctx.navigate("storyboard", pid);
    });
    el.querySelector("#wz-side").addEventListener("click", () => setSide(!sideHidden()));
    el.querySelector("#wz-full").addEventListener("click", () => ctx.navigate("watch", pid, true, { v: curVer, t: v.currentTime, step: "pro" }));
    el.querySelector("#wz-cmp")?.addEventListener("click", openCompare);
    // 空格播放 / 暂停：全局只挂一个监听，离开看片页自动失效
    if (document._wzKey) document.removeEventListener("keydown", document._wzKey);
    document._wzKey = onKey;
    document.addEventListener("keydown", onKey);
    bindSide();
    restore();
  }

  function onKey(e) {
    if (e.target.closest?.("textarea, input, select, [contenteditable=true]") || !document.getElementById("modal-backdrop").hidden) return;
    if (e.code === "Space" && e.target.closest?.("button, summary")) return;
    const v = el.querySelector("#wz-video");
    if (ctx.renderSeq !== seq || !v || !document.body.contains(v) || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'KeyM' && !e.repeat && proj.status !== 'approved') {
      e.preventDefault();
      v.pause();
      if (!el.querySelector('#wz-compose')?.hidden) return el.querySelector('#wz-text')?.focus();
      clearPin();
      pendingSec = v.currentTime;
      openCompose();
      return;
    }
    if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
      e.preventDefault();
      v.pause();
      v.currentTime = Math.max(0, v.currentTime + (e.code === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 1 : 1 / fps));
    }
    if (e.code === "Space") {
      e.preventDefault();
      if (v.paused) v.play().catch(() => {});
      else v.pause();
    }
  }

  function clearPin() {
    point = null;
    const layer = el.querySelector("#wz-layer");
    if (layer) layer.innerHTML = "";
  }

  function openCompose(focus = true) {
    const f = el.querySelector("#wz-compose");
    if (!f) return;
    if (el.querySelector(".no-side")) setSide(false);
    f.hidden = false;
    el.querySelector("#wz-empty")?.setAttribute("hidden", "");
    el.querySelector("#wz-where").textContent = `位置：${clock(pendingSec)}${point?.box ? "，已框选区域" : point ? "，画面上红点处" : ""}。记下前仅在此标签页暂存。`;
    if (focus) el.querySelector("#wz-text").focus();
  }

  // ---------------------------------------------------------------- 右栏交互
  let stopListening = () => {};
  function bindSide() {
    const v = el.querySelector("#wz-video");
    const textField = el.querySelector('#wz-text');
    textField?.addEventListener('keydown', event => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing) {
        event.preventDefault();
        textField.form.requestSubmit();
      }
    });
    el.querySelector("#wz-text")?.addEventListener("input", remember);
    el.querySelector("#note-range")?.addEventListener("change",e=>{el.querySelector("#note-end").hidden=e.target.value!=="range";remember();});
    el.querySelector("#note-end")?.addEventListener("input",remember);
    el.querySelector("#note-preserve")?.addEventListener("change", remember);
    el.querySelector("#wz-scope")?.addEventListener("change", remember);
    el.querySelectorAll("[data-locate]").forEach((b) => b.addEventListener("click", () => {
      const f = fb().find((x) => x.id === b.dataset.locate);
      if (!f) return;
      const version = f.exportVersion || curVer;
      if (!exps().some((x) => x.version === version)) return ctx.toast("这条意见对应的成片已找不到。", true);
      if (version !== curVer) return switchVersion(version, Number(f.timeSec), f.point);
      v.pause();
      v.currentTime = Number(f.timeSec);
      showPin(f.point);
    }));
    el.querySelectorAll("[data-listen]").forEach(b => b.addEventListener("click", () => {
      if (!v) return;
      stopListening();
      v.pause();
      v.currentTime = Number(b.dataset.listen);
      const stop = () => {
        if (!v.isConnected || v.currentTime >= Number(b.dataset.until)) {
          stopListening();
          v.pause();
        }
      };
      const timer = setInterval(stop, 40);
      stopListening = () => {
        clearInterval(timer);
        v.removeEventListener("pause", onPause);
        v.removeEventListener("seeking", onSeek);
        stopListening = () => {};
      };
      const onPause = () => { if (v.paused) stopListening(); };
      const onSeek = () => { if (Math.abs(v.currentTime - Number(b.dataset.listen)) > 0.1) stopListening(); };
      v.addEventListener("pause", onPause);
      v.addEventListener("seeking", onSeek);
      v.play().catch(() => { stopListening(); ctx.toast("无法播放，请检查成片文件。", true); });
    }));
    el.querySelectorAll("[data-seek]").forEach((b) => b.addEventListener("click", () => {
      if (!v) return;
      v.pause();
      v.currentTime = Number(b.dataset.seek);
    }));
    el.querySelector("#wz-cancel")?.addEventListener("click", () => {
      if (saving) return;
      forget();
      el.querySelector("#wz-text").value = "";
      el.querySelector("#wz-scope").checked = false;
      el.querySelector("#note-preserve").checked = false;
      el.querySelector("#note-range").value="point";
      el.querySelector("#note-end").value="";
      el.querySelector("#note-end").hidden=true;
      el.querySelector("#wz-compose").hidden = true;
      el.querySelector("#wz-empty")?.removeAttribute("hidden");
      clearPin();
    });
    el.querySelector("#wz-compose")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = el.querySelector("#wz-text").value.trim();
      if (!text || saving) return;
      const key = scratchKey();
      const form = e.currentTarget;
      saving = true;
      for (const control of form.elements) control.disabled = true;
      const mode=el.querySelector("#note-range").value;
      const end=Number(el.querySelector("#note-end").value);
      if(mode==="range" && (!(end>pendingSec) || end>el.querySelector("#wz-video").duration)) {
        ctx.toast("请填入晚于当前时间且不超过片长的结束秒数",true);
        saving=false;
        for(const control of form.elements) control.disabled=false;
        return;
      }
      const rangePrefix=mode==="all" ? "【全片】" : mode==="range" ? `【${clock(pendingSec)}–${clock(end)}】` : "";
      try {
        const out = await api.addFeedback(pid, {
          timeSec: pendingSec, fps, frame: Math.round(pendingSec * fps), comment: rangePrefix + (el.querySelector('#note-preserve').checked ? '【请保留】' : '') + text,
          preserve:el.querySelector('#note-preserve').checked, range:mode, endSec:mode==='range' ? end : null,
          exportVersion: curExp().version, draft: true,
          attribution: el.querySelector("#wz-scope").checked ? "style-spec" : "local-project",
          ...(point ? { point } : {}),
        });
        forget(key);
        if (seq !== ctx.renderSeq) return;
        detail.feedback = out.items;
        clearPin();
        refreshSide();
        ctx.toast("草稿已保存，可以继续写，最后一起提交。");
      } catch (err) {
        if (seq !== ctx.renderSeq) return;
        const box = el.querySelector("#wz-err");
        if (box) {
          box.textContent = `没记下：${err.message || "请再试一次"}`;
          box.hidden = false;
          el.querySelector("#wz-text")?.setAttribute("aria-invalid", "true");
        }
      } finally {
        saving = false;
        for (const control of form.elements) control.disabled = false;
      }
    });
    function reviseNote(note, edit) {
      if (!note || saving) return;
      const label = edit ? '编辑草稿' : '收回这条意见？';
      ctx.openModal(label, `<form id="note-update" class="form-stack">
        ${edit ? '<label for="draft-content">修改文字，保留原来的版本、时间和框选位置</label><textarea class="input" id="draft-content" rows="4" required></textarea>' :
          userText(note.comment, 'p', 'wz-note') + '<p class="say-lead">意见会回到等待接手。正在运行的制作任务仍需在原会话中停止。</p>'}
        <p role="alert" class="form-err" id="note-update-error" hidden></p>
        <div class="form-foot"><button class="btn btn-ghost" id="note-update-cancel" type="button">取消</button>
        <button class="btn btn-primary" type="submit" id="note-update-save">${edit ? '保存草稿' : '收回并等待接手'}</button></div>
      </form>`);
      const form = document.getElementById('note-update');
      const field = form.querySelector('#draft-content');
      if (field) { field.value = note.comment; field.focus(); }
      const ok = form.querySelector('#note-update-save');
      const error = form.querySelector('#note-update-error');
      form.querySelector('#note-update-cancel').onclick = () => ctx.closeModal();
      form.onsubmit = async event => {
        event.preventDefault();
        if (ok.disabled) return;
        if (field && !field.value.trim()) { field.focus(); return; }
        ok.disabled = true;
        try {
          const patch = edit ? { editDraft:true, comment:field.value.trim() } : { takeBack:true };
          const result = await api.updateFeedback(pid, note.id, {...patch, expected:note});
          if (seq !== ctx.renderSeq) return;
          if (form.isConnected) ctx.closeModal();
          detail.feedback = result.items;
          refreshSide();
          ctx.refreshBadge();
          ctx.toast(edit ? '草稿已更新' : '已收回，等待重新接手');
        } catch (e) {
          error.textContent = e.message || '保存失败，请重试';
          error.hidden = false;
          ok.disabled = false;
        }
      };
    }
    el.querySelectorAll('[data-edit-draft]').forEach(b => b.onclick = () => reviseNote(fb().find(x => x.id === b.dataset.editDraft), true));
    el.querySelectorAll('[data-take-back]').forEach(b => b.onclick = () => reviseNote(fb().find(x => x.id === b.dataset.takeBack), false));
    el.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
      const f = fb().find((x) => x.id === b.dataset.del);
      ctx.openModal("删掉这条意见？", `
        <div class="form-stack"><p class="say-lead">删掉后不能恢复：</p>${userText(f?.comment || "", "p", "wz-note")}
          <div class="form-foot"><button class="btn btn-ghost" type="button" id="del-no">留着</button>
            <button class="btn btn-crimson" type="button" id="del-yes">删掉</button></div></div>`);
      document.getElementById("del-no").addEventListener("click", () => ctx.closeModal());
      document.getElementById("del-yes").addEventListener("click", () => removeDraft(f));
    }));
    async function removeDraft(note) {
      ctx.closeModal();
      try {
        const out = await api.updateFeedback(pid, note.id, { discardDraft:true, expected:note });
        if (seq !== ctx.renderSeq) return;
        detail.feedback = out.items || (await api.listFeedback(pid)).items || [];
        refreshSide();
      } catch (err) {
        ctx.toast(err.message || "删除失败", true);
      }
    }
    el.querySelectorAll("[data-ack]").forEach((b) => b.addEventListener("click", async () => {
      try {
        detail.qc = await api.qcAck(pid, latest().version, b.dataset.ack);
        refreshSide();
      } catch (err) {
        ctx.toast(err.message || "没记下", true);
      }
    }));
    el.querySelectorAll("[data-qcfix]").forEach((b) => b.addEventListener("click", async () => {
      const it = (detail.qc?.items || []).find((x) => x.key === b.dataset.qcfix);
      const j = (it?.jumps || [])[0];
      const sec = j ? Number(j.frame) / fps : 0;
      try {
        const out = await api.addFeedback(pid, {
          timeSec: sec, fps, frame: Math.round(sec * fps), exportVersion: latest().version, draft: true,
          comment: `自动检查发现：${qcSentence(it)[0]}，请处理`,
        });
        detail.feedback = out.items;
        refreshSide();
        ctx.toast("已转成一条意见");
      } catch (err) {
        ctx.toast(err.message || "没记下", true);
      }
    }));
    el.querySelector("#wz-recheck")?.addEventListener("click", () => ctx.jobs.trigger("check", pid));
    el.querySelector("#wz-send")?.addEventListener("click", sendToAgent);
    el.querySelector("#wz-pending")?.addEventListener("click", () => checkChanges(true));
    el.querySelector("#wz-reload")?.addEventListener("click", () => ctx.navigate("watch", pid, true, { from: params.from }));
    el.querySelector("#wz-accept")?.addEventListener("click", openAccept);
    el.querySelector("#wz-dl")?.addEventListener("click", openDownloads);
    el.querySelector("#wz-to-latest")?.addEventListener("click", () => switchVersion(latest().version));
    el.querySelector("#wz-to-confirm")?.addEventListener("click", () => {
      // The previous player may still be showing the version being reviewed.
      // Open comparison with one fresh set of exports, task and timeline data.
      ctx.navigate("watch", pid, true, { from: params.from, mode: "confirm" });
    });
    el.querySelector("#wz-reject")?.addEventListener("click", openReject);
    el.querySelector("#wz-handoff")?.addEventListener("click", async () => {
      try {
        const h = await api.getHandoff(pid);
        await navigator.clipboard.writeText(h.text);
        ctx.toast("已复制完整修订指令");
      } catch (err) {
        ctx.toast(err.message || "复制失败", true);
      }
    });
  }

  // Only refresh the side panel. Keep playback, annotations and unsent text intact.
  async function checkChanges(manual = false) {
    const before = fb();
    if (!sent().length || drafts().length || document.hidden || document.getElementById('note-update')) return;
    if (el.querySelector("#wz-compose:not([hidden])")) {
      if (manual) ctx.toast("先记下正在写的意见，再刷新进度");
      return;
    }
    try {
      const items = (await api.listFeedback(pid)).items;
      if (seq !== ctx.renderSeq || before !== fb() || el.querySelector("#wz-compose:not([hidden])")) return;
      const changes = items.filter(f => !isDraft(f));
      if (JSON.stringify(changes) !== JSON.stringify(before)) {
        const [fresh, nextMap, nextTasks] = await Promise.all([
          api.getProject(pid), api.reviewMap(pid).catch(() => null), api.listTasks().catch(() => null),
        ]);
        if (seq !== ctx.renderSeq || before !== fb() || el.querySelector("#wz-compose:not([hidden])")) return;
        if (document.getElementById('note-update')) return;
        detail = fresh;
        proj = fresh.project || proj;
        reviewMap = nextMap;
        task = nextTasks?.tasks?.find(t => t.id === task?.id) || task;
        const summary = el.querySelector('#wz-cut-summary');
        if (summary) summary.innerHTML = changesHtml();
        refreshSide();
        ctx.refreshBadge();
      } else if (manual) ctx.toast("暂时没有新进展");
    } catch (err) {
      if (manual) ctx.toast(err.message || "刷新失败", true);
    }
  }
  async function pollChanges() {
    if (seq !== ctx.renderSeq) return;
    if (el.querySelector("#wz-pending")) await checkChanges();
    if (seq === ctx.renderSeq) setTimeout(pollChanges, 5000);
  }
  setTimeout(pollChanges, 5000);

  async function sendToAgent() {
    if (!finishWriting()) return;
    const list = drafts();
    const btn = el.querySelector("#wz-send");
    btn.disabled = true;
    try {
      const out = await api.submitDrafts(pid, list);
      if (seq !== ctx.renderSeq) return;
      detail.feedback = out.items;
      refreshSide();
      ctx.refreshBadge();
      ctx.toast(`已提交 ${list.length} 条意见，等待接手`);
    } catch (err) {
      btn.disabled = false;
      ctx.toast(err.message || "提交失败", true);
    }
  }

  // ---------------------------------------------------------------- 并排对比
  function listenHtml(a, b) {
    if (!a || del.audio === "none") return "";
    return `<div class="seg-ver" role="group" aria-label="对比声音">
      <button type="button" data-listen="a" aria-pressed="false">听${escapeHtml(ver(a.version))}</button>
      <button type="button" data-listen="b" aria-pressed="true" class="on">听${escapeHtml(ver(b.version))}</button>
      <button type="button" data-listen="mute" aria-pressed="false">静音</button>
    </div>`;
  }

  function bindPair(root, prefix, start, reset, from, to, change = null) {
    const a = root.querySelector(`#${prefix}-a`);
    const b = root.querySelector(`#${prefix}-b`);
    const play = root.querySelector(`#${prefix}-play`);
    const videos = [a, b].filter(Boolean);
    const initialLabel = play.textContent.trim();
    const pause = () => {
      videos.forEach((v) => v.pause());
      setPlayBtn(play, false, initialLabel);
    };
    const seek = (sec) => videos.forEach((v) => { v.currentTime = sec; });
    const align = () => {
      if (a && !a.seeking && !b.seeking && !a.ended && Math.abs(a.currentTime - b.currentTime) > 0.1) {
        a.currentTime = b.currentTime;
      }
    };
    let resume = false;
    seek(reset);
    bindImpact(root.querySelector(".impact-host"), pid, from, to, (sec) => {
      pause();
      seek(sec);
      resume = true;
      setPlayBtn(play, false, "从这里播放");
      b.closest(".cmp2").scrollIntoView({ block: "nearest" });
    }, prefix === "cf" ? reset : null, change);
    // 有申报区间时播到区间结束就停；用户从别处接着播则不拦
    let until = null;
    b.addEventListener("timeupdate", () => {
      if (b.paused) return;
      align();
      if (until != null && b.currentTime >= until) {
        until = null;
        pause();
        resume = false;
      }
    });
    videos.forEach((v) => v.addEventListener("ended", () => {
      pause();
      resume = false;
    }));
    root.querySelectorAll("[data-listen]").forEach((button) => button.addEventListener("click", () => {
      align();
      a.muted = b.muted = true;
      if (button.dataset.listen === "a") a.muted = false;
      if (button.dataset.listen === "b") b.muted = false;
      root.querySelectorAll("[data-listen]").forEach((other) => {
        other.classList.toggle("on", other === button);
        other.setAttribute("aria-pressed", String(other === button));
      });
    }));
    play.addEventListener("click", () => {
      if (!b.paused) {
        pause();
        resume = true;
        setPlayBtn(play, false, "继续播放");
        return;
      }
      until = change && !resume ? change.endSec : null;
      seek(resume ? b.currentTime : start);
      setPlayBtn(play, true, "暂停");
      Promise.all(videos.map((v) => v.play())).catch((err) => {
        if (!b.isConnected || err.name === "AbortError") return;
        pause();
        ctx.toast("无法同时播放，请检查两个版本的成片。", true);
      });
    });
    root.querySelector(`#${prefix}-reset`).addEventListener("click", () => {
      pause();
      resume = false;
      seek(reset);
    });
  }

  function openCompare() {
    const list = exps();
    const b = curExp();
    const i = list.indexOf(b);
    const a = list[i - 1];
    const video = el.querySelector("#wz-video");
    video.pause();
    if (!a) return;
    ctx.openModal(`${ver(a.version)}和${ver(b.version)}并排看`, `
      <div class="cmp2" style="--ar:${W} / ${H}">
        <figure><figcaption>${escapeHtml(ver(a.version))}</figcaption><video id="cmp-a" src="${escapeHtml(a.url)}" muted playsinline preload="metadata"></video></figure>
        <figure><figcaption>${escapeHtml(ver(b.version))}</figcaption><video id="cmp-b" src="${escapeHtml(b.url)}" playsinline preload="metadata"></video></figure>
      </div>
      ${b.changes ? `<p class="wz-note">这一版改了：${userText(b.changes)}</p>` : ""}
      <div class="wz-tool-row">${listenHtml(a, b)}
        <button class="btn btn-sm" type="button" id="cmp-play">${playBtnHtml(false, "两边一起播放")}</button>
        <button class="btn btn-sm" type="button" id="cmp-reset">回到 ${clock(video.currentTime)}</button></div>
      <div class="impact-host"></div>
      <div class="form-foot">
        <button class="btn btn-primary" type="button" id="cmp-close">关闭</button></div>`);
    document.querySelector(".modal-dialog")?.classList.add("modal-wide");
    bindPair(document.querySelector(".modal-dialog"), "cmp", video.currentTime, video.currentTime, a, b);
    document.getElementById("cmp-close").addEventListener("click", () => ctx.closeModal());
  }

  // ---------------------------------------------------------------- 确认修改
  function drawConfirm() {
    const items = fixed();
    confirmIdx = Math.min(confirmIdx, items.length - 1);
    const f = items[confirmIdx];
    const to = f.fixedIn ? exps().find((e) => e.version === f.fixedIn) : latest();
    if (!to) {
      el.innerHTML = `<div class="page-wide"><p class="stuck-note">找不到修订对应的成片，无法确认这处改动。</p>
        <button class="btn" type="button" id="wz-no-fix">返回看片</button></div>`;
      el.querySelector("#wz-no-fix").addEventListener("click", () => ctx.navigate("watch", pid, true, { from: params.from }));
      return;
    }
    // 退回过的意见：「改之前」是你上次退回的那一版，并带上你退回时补的那句话
    const hist = f.history || [];
    const lastReopen = hist.map((h) => h.to).lastIndexOf("reopened");
    const again = lastReopen >= 0 ? String(hist[lastReopen].note || "") : "";
    const rejectedVer = lastReopen > 0
      ? [...hist.slice(0, lastReopen)].reverse().find((h) => h.to === "fixed" && h.version)?.version : null;
    const fromVer = rejectedVer && rejectedVer !== to.version ? rejectedVer
      : f.exportVersion && f.exportVersion !== to.version ? f.exportVersion
        : (exps()[exps().indexOf(to) - 1] || {}).version;
    const from = exps().find((e) => e.version === fromVer) || null;
    // 先停在 Agent 申报的改动处；没有申报或申报的不是这一版，就停在你提意见的时刻
    const change = f.change?.version === to.version ? f.change : null;
    const asked = Number(f.timeSec) || 0;
    const t = change ? Number(change.viewSec ?? change.startSec) : asked;
    const how = [...(f.history || [])].reverse().find((h) => h.to === "fixed" && h.note)?.note || "";
    const mine = f.author !== "agent";
    el.innerHTML = `
      <div class="page-wide">
        <p class="page-lede">Agent 改了 ${items.length} 处${items.length > 1 ? `，这是第 ${confirmIdx + 1} / ${items.length} 处` : ""}。${change ? `Agent 说改在 ${clock(change.startSec)}–${clock(change.endSec)}，先停在 ${clock(t)}。` : `左右两边停在同一时刻（${clock(t)}），可以一起播放。`}</p>
        <div class="cmp2" style="--ar:${W} / ${H}">
          <figure><figcaption>改之前${from ? ` · ${escapeHtml(ver(from.version))}` : ""}</figcaption>
            ${from ? `<video id="cf-a" src="${escapeHtml(from.url)}#t=${t}" muted playsinline preload="auto"></video>` : `<div class="thumb-empty">没有旧版本可对比</div>`}</figure>
          <figure><figcaption>改之后 · ${escapeHtml(ver(to.version))}</figcaption>
            <video id="cf-b" src="${escapeHtml(to.url)}#t=${t}" playsinline preload="auto"></video></figure>
        </div>
        ${change ? `<div class="cf-track" role="img" aria-label="改动在 ${clock(change.startSec)} 到 ${clock(change.endSec)}，你的意见在 ${clock(asked)}"><i></i><b></b></div>` : ""}
        <div class="wz-tool-row">
          ${listenHtml(from, to)}
          <button class="btn btn-sm" type="button" id="cf-play">${playBtnHtml(false, `${from ? "两边一起播放" : "播放"}（${change ? "只播改动这一段" : "从改动前 1.5 秒"}）`)}</button>
          <button class="btn btn-sm" type="button" id="cf-reset">回到改动处</button>
          ${change && Math.abs(asked - t) > 0.1 ? `<button class="btn btn-sm" type="button" id="cf-asked">看你提意见的 ${clock(asked)}</button>` : ""}
        </div>
        <div class="impact-host"></div>
        <div class="cf-card">
          <div>
            <p class="cf-ask">${mine ? "你说的" : "问题（Agent 自查发现）"}：${userText(f.comment)}</p>${protection(f)}
            ${again ? `<p class="cf-ask cf-again">你退回时补了一句：${userText(again)}</p>` : ""}
            ${how ? `<p class="cf-how">Agent 怎么改的：${userText(how)}</p>` : ""}
            ${change?.kept ? `<p class="cf-how">Agent 说没动的地方：${userText(change.kept)}</p>` : ""}
          </div>
          <div class="cf-acts">
            <button class="btn" type="button" id="cf-no">还不行，再说一句</button>
            <button class="btn btn-primary btn-lg" type="button" id="cf-ok">改好了</button>
          </div>
        </div>
      </div>`;
    bindPair(el, "cf", change ? Math.max(0, change.startSec - 0.5) : Math.max(0, t - 1.5), t, from, to, change);
    if (change) {
      const b = el.querySelector("#cf-b");
      const place = () => {
        const at = (sec) => `${Math.min(100, (sec / b.duration) * 100)}%`;
        const bar = el.querySelector(".cf-track i");
        if (!bar || !(b.duration > 0)) return;
        bar.style.left = at(change.startSec);
        bar.style.right = `${100 - parseFloat(at(change.endSec))}%`;
        el.querySelector(".cf-track b").style.left = at(asked);
      };
      if (b.readyState >= 1) place(); else b.addEventListener("loadedmetadata", place, { once: true });
      el.querySelector("#cf-asked")?.addEventListener("click", () => {
        el.querySelectorAll(".cmp2 video").forEach((v) => { v.pause(); v.currentTime = asked; });
      });
    }
    const after = async (msg) => {
      await reload();
      ctx.refreshBadge();
      if (!fixed().length) {
        // 都确认完：回到普通看片（地址栏去掉 mode=confirm）；这一轮有退回的，这时才请你发给 Agent
        ctx.navigate("watch", pid, true, params.from ? { from: params.from } : {});
        if (rejectedInRound) {
          const n = rejectedInRound;
          rejectedInRound = 0;
          ctx.toast(`${n} 处已退回，等待接手`);
        } else {
          ctx.toast(sent().length ? `这几处确认完了，还有 ${sent().length} 条意见在改` : msg);
        }
        return;
      }
      ctx.toast(msg);
      draw();
    };
    el.querySelector("#cf-ok").addEventListener("click", async () => {
      try {
        await api.updateFeedback(pid, f.id, { status: "verified" });
        await after(fixed().length > 1 ? "已确认，下一处" : "都确认完了，可以验收这一版");
      } catch (err) {
        ctx.toast(err.message || "操作失败", true);
      }
    });
    el.querySelector("#cf-no").addEventListener("click", () => {
      ctx.openModal("哪里还不行？", `
        <form id="cf-form" class="form-stack">
          <p class="say-lead">说一句就行，会和改之后的画面一起退回给 Agent。</p>
          <label class="sr-only" for="cf-why">哪里还不行</label>
          <textarea class="input" id="cf-why" rows="3" required placeholder="例如：还是有点偏橙，再红一点"></textarea>
          <div class="form-foot"><button class="btn btn-ghost" type="button" id="cf-cancel">取消</button>
            <button class="btn btn-primary" type="submit">退回给 Agent</button></div>
        </form>`);
      document.getElementById("cf-cancel").addEventListener("click", () => ctx.closeModal());
      document.getElementById("cf-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const note = document.getElementById("cf-why").value.trim();
        if (!note) return;
        try {
          await api.updateFeedback(pid, f.id, { status: "reopened", note });
          ctx.closeModal();
          rejectedInRound += 1;
          await after(`记下了。还有 ${fixed().length - 1} 处待确认`);
        } catch (err) {
          ctx.toast(err.message || "退回失败", true);
        }
      });
    });
  }

  // ---------------------------------------------------------------- 验收与下载
  function openAccept() {
    if (!finishWriting()) return;
    const q = detail.qc || { items: [], stale: [], missing: [], needsReview: [] };
    const target = latest();
    const blockers = [...(q.stale || []), ...(q.missing || [])].map((b) => ({ text: blockerSentence(b), raw: b.text }))
      .concat((q.items || []).filter((it) => it.state === "fail").map((it) => ({ text: qcSentence(it)[0], raw: it.title })));
    const unacked = (q.items || []).filter((it) => it.state === "needs-review" && !it.acked);
    const voice = hasPlaceholder;
    ctx.openModal(`验收${ver(target.version)}`, `
      <form id="ac-form" class="form-stack">
        <p class="say-lead">${userText(title)} · ${escapeHtml(aspectName(W, H))}</p>
        ${blockers.length ? `<div class="stuck-note">这一版还不能验收：${blockers.map((b) => `<span title="${escapeHtml(b.raw || "")}">${escapeHtml(b.text)}</span>`).join("；")}。请让 Agent 先处理。</div>` : ""}
        ${unacked.length ? `<div class="warn-note">还有 ${unacked.length} 项自动检查你没看：${unacked.map((it) => escapeHtml(qcSentence(it)[0])).join("；")}。勾选下面的框就算你看过了。</div>` : ""}
        ${voice ? `<div class="warn-note">现在是电脑合成的占位配音。可以先验收画面，配音换好后再出一版。</div>` : ""}
        <label class="accept-check-row"><input type="checkbox" id="ac-ok" ${blockers.length ? "disabled" : ""}> 我已从头到尾复核本版画面、内容和适用的声音，确认可以交付</label>
        <p class="wz-muted" id="ac-why">${blockers.length ? "有问题没处理，暂时不能验收。" : "勾选上面这一项后才能验收。"}</p>
        <details><summary>写一句备注（可不填）</summary><input class="input" id="ac-note" maxlength="200" placeholder="例如：画面可以，配音之后换"></details>
        <p class="form-err" id="ac-err" role="alert" hidden></p>
        <div class="form-foot"><button class="btn btn-ghost" type="button" id="ac-cancel">再看看</button>
          <button class="btn btn-primary" type="submit" id="ac-submit" disabled aria-describedby="ac-why ac-err">验收</button></div>
      </form>`);
    const box = document.getElementById("ac-ok");
    const submit = document.getElementById("ac-submit");
    box.addEventListener("change", () => {
      submit.disabled = !box.checked;
      document.getElementById("ac-why").hidden = box.checked;
    });
    document.getElementById("ac-cancel").addEventListener("click", () => ctx.closeModal());
    document.getElementById("ac-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!box.checked) return;
      submit.disabled = true;
      try {
        const out = await api.approveProject(pid, {
          approvedBy: "user", note: (document.getElementById("ac-note").value || "").trim(),
          version: target.version, humanReview: box.checked, acknowledged: q.needsReview || [],
        });
        if (out.detail) detail = out.detail;
        else await reload();
        Object.assign(proj, detail.project || {});
        ctx.closeModal();
        ctx.refreshBadge();
        draw();
        openDownloads();
      } catch (err) {
        submit.disabled = false;
        const box = document.getElementById("ac-err");
        box.textContent = `验收没成功：${err.message || "请再试一次"}`;
        box.hidden = false;
      }
    });
  }

  const approvedVer = () => (proj.status === "approved" ? proj.approval?.version || latest()?.version : null);
  /** 这一版不能下载的原因。 */
  function downloadBlock(e) {
    if (!e) return "验收的版本已找不到，请检查原文件。";
    if (reviewMap?.version === e.version && reviewMap.errors.some((it) => it.code.startsWith("VIDEO_"))) return "成片文件已变动，请先核对验收版本。";
    if (approvedVer() === e.version && proj.approval?.sha256 && proj.approval.sha256 !== e.sha256) return "成片与验收记录不一致，请先核对文件。";
    return "";
  }
  /** 交付前先说清楚：是不是最新、验收了没有、含不含人工剪辑。 */
  function deliveryState(e) {
    const isLatest = e === latest();
    const ok = approvedVer() === e.version;
    const lines = [ok ? `${ver(e.version)}已验收，可以发布。` : isLatest ? `${ver(e.version)}是最新版，还没验收。可以先下载看，发布前请先验收。`
      : `这是旧版（${ver(e.version)}），最新的是${ver(latest().version)}。`];
    if (ok && !isLatest) lines.push(`验收之后又出了${ver(latest().version)}。`);
    if (e.omitsEdit) lines.push("这一版不含人工剪辑，需要保留时请从剪辑台导出。");
    else if (isLatest && detail.editPending) lines.push("剪辑台有还没导出的改动，这一版里没有。");
    else if (e.render?.engine === "remotion-edit") lines.push("含剪辑台里的人工剪辑。");
    return `<p class="dl-state${ok && isLatest && !e.omitsEdit && !detail.editPending ? " is-ok" : ""}" id="dl-state">${lines.map(escapeHtml).join("<br>")}</p>`;
  }
  function openDownloads() {
    const e = exps().find((x) => x.version === (approvedVer() || latest()?.version));
    const bad = downloadBlock(e);
    if (bad) return ctx.toast(bad, true);
    ctx.openModal("下载文件", `${deliveryHtml(e)}<div class="form-foot"><button class="btn" type="button" id="dl-done">完成</button></div>`);
    document.getElementById("dl-done").addEventListener("click", () => ctx.closeModal());
    bindDelivery(document.getElementById("modal-dialog"), e, openDownloads, () => ctx.closeModal());
  }
  function drawDelivery() {
    const e = curExp();
    const bad = downloadBlock(e);
    el.innerHTML = `<div class="page-narrow">${bad ? `<p class="stuck-note">${escapeHtml(bad)}</p>` : deliveryHtml(e)}
      ${proj.status === "approved" ? "" : '<button class="btn btn-primary" type="button" id="dl-watch">去看片验收</button>'}</div>`;
    el.querySelector("#dl-watch")?.addEventListener("click", () => ctx.navigate("watch", pid, true, { v: curVer }));
    if (!bad) bindDelivery(el, e, drawDelivery, () => {});
  }
  function deliveryHtml(e) {
    const isApproved = approvedVer() === e.version;
    const cover = detail.cover?.url && detail.cover.version === e.version &&
      detail.cover.videoSha256 === e.sha256 ? detail.cover : null;
    const variants = e.variants || [];
    const alpha = variants.find((x) => x.kind === "alpha");
    const html = variants.find((x) => x.kind === "html");
    const plain = [["no-subtitle", "无字幕版", "画面去掉字幕，声音不变"], ["no-voice", "无配音版", "去掉配音，保留音乐和音效"]]
      .map(([kind, name, about]) => ({ kind, name, about, file: variants.find((x) => x.kind === kind) }));
    const cutHere = e.render?.engine === "remotion-edit";
    const vertical = H > W;
    const zips = detail.deliverables || [];
    const zip = zips.find((z) => {
      if (z.draft || !z.zipUrl) return false;
      if (!z.sourceExport) return z.version === e.version && z.approved;
      return z.sourceExport.version === e.version && z.sourceExport.sha256 === e.sha256;
    });
    // 字幕文件在「全部打包」时生成（只有口播视频有）
    const speech = (proj.timingDriver || "speech") === "speech";
    const subRow = zip?.srtUrl
      ? `<li><div><b>字幕文件</b><span>上传到平台当字幕轨；画面里已经有字幕时可以不传</span></div>
          <a class="btn btn-sm" href="${escapeHtml(zip.srtUrl)}" download>下载</a></li>`
      : `<li class="is-off"><div><b>字幕文件</b><span>${!speech ? "这个视频没有口播，不需要字幕"
        : zip ? "这一版做不出单独的字幕文件" : "点下面的「全部打包」时一起生成"}</span></div></li>`;
    const htmlWhy = proj.inferred ? "早期手工项目做不了" : (["html-director", "hyperframes"].includes(proj.engine) ? "" : "这类视频做不了网页版");
    return `
      <div class="dl">
        ${deliveryState(e)}
        <ul class="dl-list">
          <li><div><b>视频</b><span>${vertical ? "竖屏，适合视频号、抖音、小红书" : "横屏，适合 B 站、网页、发布会"}</span></div>
            <a class="btn btn-primary btn-sm" href="${escapeHtml(e.url)}" download="${escapeHtml(title)}-${escapeHtml(ver(e.version))}.mp4">下载</a></li>
          ${subRow}
          <li class="${cover ? "" : "is-off"}"><div><b>封面图</b><span>${cover ? `${clock(Number(cover.frame) / fps)} 那一帧` : "还没设封面：看片时在「更多看片工具」里设"}</span></div>
            ${cover ? `<a class="btn btn-sm" href="${escapeHtml(cover.url)}" download>下载</a>` : ""}</li>
          <li><div><b>全部打包</b><span>视频、字幕、封面、可编辑工程和检查报告，一个压缩包</span></div>
            ${zip?.zipUrl ? `<a class="btn btn-sm" href="${escapeHtml(zip.zipUrl)}" download="${escapeHtml(zip.zipName || "")}">下载</a>`
              : `<button class="btn btn-sm" type="button" id="dl-zip" ${isApproved ? "" : 'disabled title="验收这一版后才能打包"'}>打包</button>`}</li>
        </ul>
        <details class="dl-more"><summary>其他格式</summary>
          <ul class="dl-list">
            <li class="${alpha ? "" : "is-off"}"><div><b>透明底视频</b><span>${alpha ? "叠在别的视频上用（剪辑软件）" : "这个视频没有做透明底"}</span></div>
              ${alpha ? `<a class="btn btn-sm" href="${escapeHtml(alpha.url)}" download>下载</a>` : ""}</li>
            <li class="${html || !htmlWhy ? "" : "is-off"}"><div><b>网页版</b><span>${html ? "一个文件，双击用浏览器打开就能播放" : (htmlWhy || "一个文件，双击用浏览器打开就能播放")}</span></div>
              ${html ? `<a class="btn btn-sm" href="${escapeHtml(html.url)}" download>下载</a>` : (htmlWhy ? "" : `<button class="btn btn-sm" type="button" id="dl-html">生成</button>`)}</li>
            ${plain.map((x) => `<li class="${x.file || cutHere ? "" : "is-off"}"><div><b>${x.name}</b><span>${x.file || cutHere ? x.about : "从剪辑台导出的版本才能另存"}</span></div>
              ${x.file ? `<a class="btn btn-sm" href="${escapeHtml(x.file.url)}" download="${escapeHtml(title)}-${escapeHtml(ver(e.version))}-${x.name}.mp4">下载</a>`
                : cutHere ? `<button class="btn btn-sm" type="button" data-variant="${x.kind}" aria-label="生成${x.name}">生成</button>` : ""}</li>`).join("")}
          </ul>
        </details>
      </div>`;
  }
  function bindDelivery(root, e, redraw, done) {
    root.querySelectorAll("[data-variant]").forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true;
      try {
        await ctx.jobs.track(await api.editVariant(pid, e.version, b.dataset.variant));
        done();
      } catch (err) {
        ctx.toast(err.message || "没有生成", true);
        b.disabled = false;
      }
    }));
    root.querySelector("#dl-html")?.addEventListener("click", () => {
      ctx.jobs.trigger("html_package", pid, { version: e.version });
      done();
    });
    root.querySelector("#dl-zip")?.addEventListener("click", async (ev) => {
      const pack = ev.currentTarget;
      pack.disabled = true;
      pack.textContent = "正在打包…";
      try {
        const out = await api.deliverProject(pid, { allowDraft: false });
        if (out.detail) detail = out.detail;
        else if (out.deliverables) detail.deliverables = out.deliverables;
        redraw();
      } catch (err) {
        ctx.toast(err.message || "打包失败", true);
        pack.disabled = false;
        pack.textContent = "打包";
      }
    });
  }

  function openReject() {
    ctx.openModal("整片退回重做", `
      <form id="rj-form" class="form-stack">
        <p class="say-lead">写清楚为什么不行，Agent 会按这个重做。</p>
        <label class="sr-only" for="rj-why">原因</label>
        <textarea class="input" id="rj-why" rows="3" required placeholder="例如：整体节奏太慢，前 5 秒抓不住人"></textarea>
        <div class="form-foot"><button class="btn btn-ghost" type="button" id="rj-cancel">取消</button>
          <button class="btn btn-crimson" type="submit">退回重做</button></div>
      </form>`);
    document.getElementById("rj-cancel").addEventListener("click", () => ctx.closeModal());
    document.getElementById("rj-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const note = document.getElementById("rj-why").value.trim();
      if (!note) return;
      try {
        await api.reviewTask(task.id, { to: "rejected", note });
        task.status = "rejected";
        ctx.closeModal();
        draw();
        sayToAgent(ctx, {
          title: "已退回", lead: "到对话里发这句话，Agent 会重做：", line: `重做任务 ${task.id}（《${title}》）：${note}`,
        });
        ctx.refreshBadge();
      } catch (err) {
        ctx.toast(err.message || "退回失败", true);
      }
    });
  }

  draw();
  const targetVideo = el.querySelector("#wz-video");
  if (params.t != null && targetVideo && (!params.v || curVer === params.v) && !scratch() && Number.isFinite(Number(params.t))) {
    targetVideo.currentTime = Math.max(0, Number(params.t));
  }
  if (params.note) {
    ctx.toast(params.note);
    delete params.note;
    history.replaceState(null, "", `#watch/${encodeURIComponent(pid)}?${new URLSearchParams(params)}`);
  }
  if (params.mode === "confirm" && !fixed().length) ctx.toast("没有等你确认的修改了");
}
