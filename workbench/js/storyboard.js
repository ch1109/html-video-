/**
 * 03 可视化分镜与配方编辑器：脚本保存 + Scene/Shot 增删排 + 基于 paramsSchema 动态渲染表单 + 私有素材挑选。
 */
import { openLookPicker } from "./look-picker.js";
import { sceneName, durText } from "./words.js";
import { api, escapeHtml } from "./api.js";
import { openBoard } from "./direction.js";
import { voicePanel, evidencePanel } from "./creator.js";
import { renderShotDesk } from "./shotdesk.js";

const DISPLAY_MODES = [
  "motion",
  "talk",
  "talk-text",
  "talk-media",
  "broll",
  "evidence",
];
// 界面名；取值仍写回原代号
const DISPLAY_MODE_LABELS = {
  motion: "纯动效", talk: "口播人像", "talk-text": "口播 + 文字", "talk-media": "口播 + 素材", broll: "空镜 / 素材", evidence: "证据展示",
};
const INTENSITY_LABELS = { low: "平缓", medium: "中等", high: "强烈" };
const ALIGN_LABELS = { funasr: "中文识别（FunASR）", whisperx: "多语种识别（WhisperX）", "hf-transcribe": "HyperFrames 转写" };

function cloneJson(obj) {
  return JSON.parse(JSON.stringify(obj));
}

// S13-P2：配音来源徽标——真人 / AI 合成 / 占位（样式已迁至 p1-review-sb.css 语义类）
const VOICE_BADGE = {
  uploaded: ["真人配音", "sb-voice-badge--uploaded"],
  "tts-local": ["AI 配音", "sb-voice-badge--ai"],
  "tts-preview": ["占位音", "sb-voice-badge--preview"],
};

function voiceBadge(a) {
  const [label, cls] = VOICE_BADGE[a.source] || VOICE_BADGE.uploaded;
  const extra = a.source === "tts-local" && a.tts?.voice ? ` · ${a.tts.voice}` : a.normalized ? " · 已归一" : "";
  return `<span class="sb-voice-badge ${cls}">${escapeHtml(label + extra)}</span>`;
}

const SB_MODES = [
  ["desk", "镜头精修"],
  ["structure", "脚本与结构"],
];

/** 打开分镜图高清灯箱（取代原先吞噬 176px 首屏的顶部静态图条）。 */
function openBoardsLightbox(ctx, proj, startIdx = 0) {
  const images = proj?.boardImages || [];
  if (!images.length) return;
  function show(idx) {
    const i = Math.max(0, Math.min(images.length - 1, idx));
    const item = images[i];
    ctx.openModal(`分镜图 · ${proj.title || proj.projectId}`, `
      <div class="made-view">
        <div class="made-title">
          <strong>${escapeHtml(item.name)}${item.stale ? "（旧脚本）" : ""}</strong>
          <span class="mono">${i + 1} / ${images.length}</span>
        </div>
        <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener"><img src="${escapeHtml(item.url)}" alt="${escapeHtml(item.name)}"></a>
        <div class="made-title">
          <button class="btn btn-sm" type="button" id="made-prev" ${i ? "" : "disabled"}>上一张</button>
          <a class="btn btn-sm btn-ghost" href="${escapeHtml(item.url)}" target="_blank" rel="noopener">查看原图</a>
          <button class="btn btn-sm" type="button" id="made-next" ${i + 1 < images.length ? "" : "disabled"}>下一张</button>
        </div>
      </div>`);
    document.getElementById("modal-dialog")?.classList.add("modal-wide");
    document.getElementById("made-prev")?.addEventListener("click", () => show(i - 1));
    document.getElementById("made-next")?.addEventListener("click", () => show(i + 1));
  }
  show(startIdx);
}

/** 分镜页双模式：镜头精修 / 脚本与结构；顶部收口为单行 40px 工具条（整页 Chrome <= 110px）。 */
export async function renderStoryboardView(container, ctx) {
  const projects = ctx.state.projectsCache || [];
  if (!projects.length) {
    container.innerHTML = `<div class="panel empty-state">暂无项目，请先新建项目。</div>`;
    return;
  }
  const pid = ctx.state.activeProjectId || projects[0].projectId;
  const tl = await api.getTimeline(pid).catch(() => null);
  ctx.state.sbMode = ctx.state.sbMode || {};
  // 有成片或导演 HTML 才有东西可精修；新建项目先落在结构编辑
  const mode = ctx.state.params?.step === "script" ? "structure" : ctx.state.params?.step === "storyboard" && tl?.shots?.length ? "desk" : ctx.state.sbMode[pid] || (tl && tl.shots.length && ((tl.exports || []).length || tl.hasDirectorHtml) ? "desk" : "structure");
  const cur = projects.find((p) => p.projectId === pid);
  const boards = cur?.boardImages || [];
  const frameCount = boards.filter((b) => !b.sheet).length;

  container.innerHTML = `
    <div class="sb-head sb-toolbar">
      <div class="sb-toolbar-left" id="sb-toolbar-left">
        <span class="sb-head-meta mono" title="${escapeHtml(pid)}${cur?.engine ? ` · ${escapeHtml(cur.engine)}` : ""}">${tl?.durationSec ? escapeHtml(durText(tl.durationSec)) : ""}</span>
      </div>
      <div class="sb-toolbar-right">
        ${boards.length ? `<button class="btn btn-xs btn-ghost" type="button" id="sb-open-boards">分镜图 (${frameCount || boards.length})</button>` : ""}
        <button class="btn btn-xs" type="button" id="sb-look">风格与动效</button>
        <button class="btn btn-xs" type="button" id="sb-board">导演预演</button>
        <div class="segmented" id="sb-view-seg" role="tablist" aria-label="分镜页模式">
          ${SB_MODES.map(([k, label]) => `<button type="button" role="tab" data-sbmode="${k}" aria-selected="${mode === k}" class="${mode === k ? "active" : ""}">${label}</button>`).join("")}
        </div>
      </div>
    </div>
    <div id="sb-body"></div>`;

  const setMode = (m) => { delete ctx.state.params.step; ctx.state.sbMode[pid] = m; ctx.drawShell(); renderStoryboardView(container, ctx); };
  container.querySelectorAll("[data-sbmode]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.sbmode)));
  container.querySelector("#sb-open-boards")?.addEventListener("click", () => openBoardsLightbox(ctx, cur, 0));
  const body = container.querySelector("#sb-body");
  const toolbarLeft = container.querySelector("#sb-toolbar-left");

  let desk;
  container.querySelector("#sb-look").onclick = () => {
    desk?.pause();
    const cut = desk?.shot?.();
    openLookPicker(ctx, {
      pid,
      ...(cut ? { seconds: [cut.startSec, cut.endSec], scopeLabel: "当前镜头" } : {}),
      onApplied: (s) => {
        const note = s?.selection?.note || "";
        if (note) ctx.toast(`已写入风格备注：${note.slice(0, 36)}${note.length > 36 ? "…" : ""}`);
      },
    });
  };
  container.querySelector("#sb-board").onclick = () => {
    desk?.pause();
    container.querySelectorAll("audio").forEach((player) => player.pause());
    openBoard(ctx, pid);
  };
  if (mode === "desk" && tl) {
    desk = await renderShotDesk(body, ctx, {
      pid,
      timeline: tl,
      bindHost: toolbarLeft,
      boardImages: boards,
      onOpenBoard: (idx) => openBoardsLightbox(ctx, cur, idx),
      onSwitchToStructure: () => setMode("structure"),
    });
    return;
  }
  await renderStructureEditor(body, ctx, pid, tl, toolbarLeft);
  const box = ctx.state.params?.step === "script" && body.querySelector("#sb-script-box");
  if (box) {
    for (let n = box.parentElement; n; n = n.parentElement) if (n.tagName === "DETAILS") n.open = true;
    box.scrollIntoView({ block: "center" });
    box.focus({ preventScroll: true });
  }
}

async function renderStructureEditor(container, ctx, pid, tl, toolbarLeft) {
  const [detailRes, recipesRes] = await Promise.all([api.getProject(pid), api.listRecipes()]);
  let detail = detailRes;
  const recipes = recipesRes.recipes || [];
  const readonly = tl?.readonly || null;
  // S14-T1.4：没有分镜时不再把默认模板当成真实时间线显示，明确提示并让用户自己选
  // 只在「会被误读成成片结构」时显示缺失态：已有成片、只读、或镜头来自 timing.json；全新项目照常给可编辑草稿
  let sbMissing = !detail.storyboard
    && ((detail.exports || []).length > 0 || Boolean(readonly) || tl?.shotSource === "timing-acts");

  let scriptDraft = detail.script || "";
  let sb = detail.storyboard
    ? cloneJson(detail.storyboard)
    : {
        fps: Number(detail.project?.delivery?.fps || 30),
        timingDriver: detail.project?.timingDriver || "speech",
        scenes: [
          {
            sceneId: "SC01",
            title: "主序列",
            intensity: "medium",
            shots: [
              { shotId: "S001", startFrame: 0, endFrameExclusive: 120, displayMode: "motion" },
            ],
          },
        ],
      };

  let selSceneIdx = 0;
  let selShotIdx = 0;
  let editMode = "form"; // form | json
  let saveErrors = [];
  let isDirty = false;
  let pipelineData = null;
  let pipelineSeq = 0;

  const PIPELINE_STEP_LABELS = {
    script: "脚本",
    audio: "配音",
    align: "对齐口播",
    storyboard: "分镜",
    assemble: "生成画面",
    check: "自动检查",
    render: "第一版视频",
  };
  // 向导「推荐下一步」：按后端 nextAction 取大白话，取不到再用后端原文
  const NEXT_LABELS = {
    write_script: "写口播稿", prepare_audio: "导入配音，或先点「占位音」", align_audio: "点「对齐口播」",
    draft_storyboard: "按脚本自动分幕，或自己写分镜", assemble: "生成画面", check: "自动检查",
    render: "生成第一版视频", review: "第一版已经好了，去看片",
  };
  const DEFAULT_PIPELINE_KEYS = ["script", "audio", "align", "storyboard", "assemble", "check", "render"];

  function stepStateCls(st) {
    if (st === "done") return "is-done";
    if (st === "optional") return "is-optional";
    if (st === "failed") return "is-failed";
    return "is-pending";
  }

  function renderPipelineInnerHtml(pipe) {
    const steps = Array.isArray(pipe?.steps) && pipe.steps.length
      ? pipe.steps
      : DEFAULT_PIPELINE_KEYS.map((key) => ({ key, label: PIPELINE_STEP_LABELS[key], state: "pending", detail: "" }));
    const nextLabel = NEXT_LABELS[pipe?.nextAction] || pipe?.nextLabel || "";
    const renderStep = steps.find((s) => s.key === "render");
    const renderDone = renderStep?.state === "done"
      || ["rendered", "awaiting_review", "approved"].includes(pipe?.status);

    return `
      <div class="pipeline-strip-head">
        <div class="pipeline-strip-title">
          <strong>从脚本到第一版 · 7 步</strong>
          <span class="pipeline-strip-meta" title="${escapeHtml(pipe?.engine || detail.project?.engine || "hyperframes")} · ${escapeHtml(pipe?.timingDriver || detail.project?.timingDriver || "speech")}">${(pipe?.timingDriver || detail.project?.timingDriver || "speech") === "speech" ? "按口播排时间" : "不按口播排时间"}</span>
        </div>
        <div class="pipeline-strip-next">
          ${pipe
            ? (nextLabel ? `<span>推荐下一步：<strong>${escapeHtml(nextLabel)}</strong></span>` : `<span>状态已同步</span>`)
            : `<span class="mono u-muted">正在检测流程进度…</span>`}
        </div>
      </div>
      <div class="pipeline-steps">
        ${steps.map((s, idx) => `
          <div class="pipeline-step ${stepStateCls(s.state)}" title="${escapeHtml(s.detail || "")}">
            <span class="pipeline-step-dot" aria-hidden="true"></span>
            <span class="pipeline-step-idx mono">${idx + 1}</span>
            <span class="pipeline-step-label">${escapeHtml(PIPELINE_STEP_LABELS[s.key] || s.label || s.key)}</span>
          </div>
        `).join("")}
      </div>
      ${!isDirty && renderDone ? `
        <div class="pipeline-goto-bar" id="sb-goto-review-bar">
          <span>第一版已经做好${detail.exports?.length ? `（已出 ${detail.exports.length} 版）` : ""}，可以去看片、提意见了。</span>
          <button type="button" class="btn btn-primary btn-xs" id="sb-btn-goto-review">去看片 →</button>
        </div>
      ` : ""}
    `;
  }

  function updatePipelineDom(pipe) {
    const strip = container.querySelector("#sb-pipeline-strip");
    if (!strip) return;
    strip.innerHTML = renderPipelineInnerHtml(pipe);
    strip.querySelector("#sb-btn-goto-review")?.addEventListener("click", () => {
      ctx.selectProject(pid);
      ctx.navigate("watch", pid);
    });
  }

  async function refreshPipeline() {
    const mySeq = ++pipelineSeq;
    const res = await api.getPipeline(pid).catch(() => null);
    if (mySeq !== pipelineSeq) return;
    if (res) pipelineData = res;
    updatePipelineDom(pipelineData);
  }

  function markDirty() {
    if (!isDirty) {
      isDirty = true;
      container.querySelector("#sb-goto-review-bar")?.remove();
    }
  }

  ctx.onJobRefresh = async () => {
    if (isDirty) {
      ctx.toast("后台任务已完成；当前有未保存分镜/脚本改动，已保留草稿未覆盖");
      refreshPipeline();
      return true;
    }
    detail = await api.getProject(pid);
    scriptDraft = detail.script || "";
    sb = detail.storyboard ? cloneJson(detail.storyboard) : sb;
    draw();
    return true;
  };

  function findRecipe(ref) {
    if (!ref) return null;
    const base = String(ref).split("@")[0];
    return recipes.find((r) => r.ref === ref || r.id === base) || null;
  }

  function nextShotId() {
    let maxN = 0;
    for (const s of sb.scenes || []) {
      for (const sh of s.shots || []) {
        const m = /^S(\d+)$/i.exec(String(sh.shotId || ""));
        if (m) maxN = Math.max(maxN, Number(m[1]));
      }
    }
    return `S${String(maxN + 1).padStart(3, "0")}`;
  }

  function ensureSelection() {
    if (!sb.scenes.length) {
      sb.scenes.push({
        sceneId: "SC01",
        title: "新场景",
        intensity: "medium",
        shots: [{ shotId: "S001", startFrame: 0, endFrameExclusive: 90, displayMode: "motion" }],
      });
    }
    selSceneIdx = Math.max(0, Math.min(selSceneIdx, sb.scenes.length - 1));
    const shots = sb.scenes[selSceneIdx].shots || [];
    if (!shots.length) {
      shots.push({ shotId: `S${String(Date.now()).slice(-3)}`, startFrame: 0, endFrameExclusive: 90 });
      sb.scenes[selSceneIdx].shots = shots;
    }
    selShotIdx = Math.max(0, Math.min(selShotIdx, shots.length - 1));
  }

  async function openMediaPickerModal(onPick) {
    const mediaRes = await api.listMedia({});
    const assets = (mediaRes.assets || []).filter((a) => a.type === "video" || a.type === "image");
    const html = `
      <div class="field u-mb-3">
        <input class="input" id="mp-search" placeholder="筛选私有素材 ID / 标签…">
      </div>
      <div id="mp-grid" class="sb-mp-grid">
        ${assets.map((a) => `
          <button type="button" class="panel panel-tight sb-mp-card" data-pick-path="${escapeHtml(a.path)}">
            <div class="sb-mp-thumb">
              ${a.thumbUrl || a.url ? `<img src="${escapeHtml(a.thumbUrl || a.url)}" class="sb-mp-img">` : escapeHtml(a.type)}
            </div>
            <div class="mono sb-mp-id">${escapeHtml(a.id)}</div>
            <div class="sb-mp-path">${escapeHtml(a.path)}</div>
          </button>
        `).join("") || `<div class="empty-state">私有库暂无可用视频或图片，请先前往「资产与基因库」上传入库。</div>`}
      </div>
    `;
    ctx.openModal("从私有素材库选择资源", html);
    const searchInput = document.getElementById("mp-search");
    const grid = document.getElementById("mp-grid");
    if (searchInput && grid) {
      const cards = Array.from(grid.querySelectorAll("[data-pick-path]"));
      searchInput.addEventListener("input", () => {
        const kw = searchInput.value.trim().toLowerCase();
        cards.forEach((card, idx) => {
          const a = assets[idx];
          const hay = [a?.id, a?.path, a?.notes, ...(a?.tags || [])].filter(Boolean).join(" ").toLowerCase();
          card.style.display = !kw || hay.includes(kw) ? "" : "none";
        });
      });
    }
    document.querySelectorAll("[data-pick-path]").forEach((btn) => {
      btn.addEventListener("click", () => {
        onPick(btn.dataset.pickPath);
        ctx.closeModal();
      });
    });
  }

  function renderSchemaParams(recipe, paramsObj) {
    if (!recipe) {
      return `<div class="sb-params-empty">这一幕没用镜头模板，画面由 Agent 原创。</div>`;
    }
    const schema = recipe.paramsSchema || {};
    const props = schema.properties || {};
    const requiredSet = new Set(schema.required || []);
    const keys = Object.keys(props);
    if (!keys.length) return `<div class="u-text-xs u-muted">这个模板没有可填的参数。</div>`;

    return `
      <div class="sb-params-list">
        ${keys.map((k) => {
          const prop = props[k] || {};
          const val = paramsObj?.[k];
          const reqMark = requiredSet.has(k) ? `<span class="u-accent">*</span>` : "";
          const hint = [
            prop.type,
            prop.minLength ? `≥${prop.minLength}字` : "",
            prop.maxLength ? `≤${prop.maxLength}字` : "",
            prop.minimum !== undefined ? `min ${prop.minimum}` : "",
            prop.maximum !== undefined ? `max ${prop.maximum}` : "",
          ].filter(Boolean).join(" · ");

          const isMediaField = /media|asset|image|video/i.test(k);
          let control = "";
          if (Array.isArray(prop.enum)) {
            control = `
              <select class="select" data-param-key="${escapeHtml(k)}" data-param-type="${escapeHtml(prop.type || "string")}">
                ${prop.enum.map((opt) => `<option value="${escapeHtml(opt)}" ${val === opt ? "selected" : ""}>${escapeHtml(opt)}</option>`).join("")}
              </select>`;
          } else if (prop.type === "boolean") {
            control = `
              <label class="u-row u-text-sm">
                <input type="checkbox" data-param-key="${escapeHtml(k)}" data-param-type="boolean" ${val ? "checked" : ""}>
                <span>启用 ${escapeHtml(k)}</span>
              </label>`;
          } else if (prop.type === "integer" || prop.type === "number") {
            control = `<input class="input mono" type="number" step="${prop.type === "integer" ? "1" : "0.1"}" data-param-key="${escapeHtml(k)}" data-param-type="${escapeHtml(prop.type)}" value="${val !== undefined && val !== null ? escapeHtml(val) : ""}">`;
          } else if (prop.type === "array" || prop.type === "object") {
            control = `<textarea class="textarea mono" rows="2" data-param-key="${escapeHtml(k)}" data-param-type="json">${escapeHtml(val !== undefined ? JSON.stringify(val) : (prop.type === "array" ? "[]" : "{}"))}</textarea>`;
          } else if (isMediaField) {
            control = `
              <div class="sb-media-input-row">
                <input class="input mono" data-param-key="${escapeHtml(k)}" data-param-type="string" value="${escapeHtml(val ?? "")}" placeholder="media/footage/...">
                <button type="button" class="btn btn-sm" data-pick-media-for="${escapeHtml(k)}">选素材</button>
              </div>`;
          } else {
            control = `<input class="input" data-param-key="${escapeHtml(k)}" data-param-type="string" value="${escapeHtml(val ?? "")}">`;
          }

          return `
            <div class="field">
              <label class="field-label">
                <span class="mono">${escapeHtml(k)} ${reqMark}</span>
                <span class="field-hint mono">${escapeHtml(hint)}</span>
              </label>
              ${control}
            </div>`;
        }).join("")}
      </div>
    `;
  }

  async function syncScriptIfChanged() {
    if (scriptDraft !== (detail.script || "")) {
      const res = await api.saveScript(pid, scriptDraft);
      detail.script = scriptDraft;
      ctx.toast(`已同步保存脚本（${res.chars} 字）`);
    }
  }

  async function runDraftStoryboard({ overwrite = false, maxScenes = 6 } = {}) {
    await syncScriptIfChanged();
    const res = await api.draftStoryboard(pid, { overwrite, maxScenes });
    sb = cloneJson(res.storyboard);
    detail.storyboard = cloneJson(res.storyboard);
    sbMissing = false;
    isDirty = false;
    saveErrors = [];
    selSceneIdx = 0;
    selShotIdx = 0;
    const holes = (res.warnings || []).filter((w) => w.startsWith("PARAM_PLACEHOLDER")).length;
    const others = (res.warnings?.length || 0) - holes;
    const warnHint = [holes ? `${holes} 幕有参数标「〔待填〕」，补写后才能装配` : "", others ? `${others} 条提醒` : ""]
      .filter(Boolean).join("；");
    const warnText = warnHint ? `（${warnHint}）` : "";
    ctx.toast(`分好了：${res.sceneCount ?? sb.scenes.length} 幕 · ${res.shotCount ?? 0} 个镜头${warnText}`);
    draw();
    return res;
  }

  function openDraftConfirmModal() {
    ctx.openModal("按脚本自动分幕 · 会覆盖现有分镜", `
      <form id="draft-sb-form" class="agent-modal">
        <p class="agent-lead">现在已有 ${sb.scenes.length} 幕分镜${isDirty ? "，还有没保存的改动" : ""}。会按口播稿重新分幕、估算每幕时长，并给每幕挑一个合适的镜头模板。</p>
        <div class="form-grid-2">
          <div class="field">
            <label class="field-label" for="dsb-max-scenes">最多分几幕</label>
            <input class="input mono" id="dsb-max-scenes" type="number" min="2" max="12" value="6">
          </div>
          <div class="field">
            <label class="field-label">现有分镜</label>
            <label class="agent-check"><input type="checkbox" id="dsb-overwrite" checked> 用新的替换掉</label>
          </div>
        </div>
        <div id="dsb-err" class="error-banner" hidden></div>
        <div class="agent-foot">
          <button type="button" class="btn btn-sm btn-ghost" id="dsb-cancel">取消</button>
          <button type="submit" class="btn btn-sm btn-primary" id="dsb-go">开始分幕</button>
        </div>
      </form>
    `);
    const form = document.getElementById("draft-sb-form");
    const errBox = document.getElementById("dsb-err");
    document.getElementById("dsb-cancel").addEventListener("click", () => ctx.closeModal());
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errBox.hidden = true;
      const overwrite = document.getElementById("dsb-overwrite").checked;
      const maxScenes = Math.max(2, Math.min(12, Number(document.getElementById("dsb-max-scenes").value || 6)));
      const btn = document.getElementById("dsb-go");
      btn.disabled = true;
      try {
        await runDraftStoryboard({ overwrite, maxScenes });
        ctx.closeModal();
      } catch (err) {
        btn.disabled = false;
        errBox.textContent = err.message || "分幕失败";
        errBox.hidden = false;
      }
    });
  }

  function openFirstCutModal() {
    const defaultAlign = container.querySelector("#sb-align-engine")?.value || "funasr";
    const hasSavedSb = Boolean(detail.storyboard && Array.isArray(detail.storyboard.scenes) && detail.storyboard.scenes.length > 0);
    ctx.openModal(`一键生成第一版 · ${escapeHtml((ctx.state.projectsCache.find((p) => p.projectId === pid) || {}).title || pid)}`, `
      <form id="first-cut-form" class="agent-modal">
        <div id="fc-det-opts" class="sb-fc-opts">
          <div class="form-grid-2">
            <div class="field">
              <label class="field-label" for="fc-stop-after">做到哪一步停下</label>
              <select class="select" id="fc-stop-after">
                <option value="render" selected>生成第一版视频</option>
                <option value="check">做好画面并自动检查，先不生成视频</option>
              </select>
            </div>
            <div class="field">
              <label class="field-label" for="fc-align-engine">口播识别方式</label>
              <select class="select" id="fc-align-engine">
                ${Object.entries(ALIGN_LABELS).map(([v, l]) => `<option value="${v}" ${defaultAlign === v ? "selected" : ""}>${l}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="form-grid-3">
            <label class="agent-check" title="autoTts：没有配音时才生成"><input type="checkbox" id="fc-auto-tts" checked> 没有配音就先配占位音</label>
            <label class="agent-check" title="autoDraft"><input type="checkbox" id="fc-auto-draft" ${hasSavedSb ? "" : "checked"}> 按脚本重新分幕${hasSavedSb ? "（已有分镜，默认不重分）" : ""}</label>
            <label class="agent-check"><input type="checkbox" id="fc-overwrite-sb"> 重新分幕时覆盖现有分镜</label>
          </div>
        </div>

        <div class="field">
          <label class="field-label" for="fc-note">这一版的说明 <span class="field-hint">会写进版本记录</span></label>
          <textarea class="textarea" id="fc-note" rows="2" placeholder="例如：开场 3 秒用高对比标题，中段节奏紧凑…"></textarea>
        </div>

        <div class="agent-guard">这是按模板自动拼出来的一版（配音 → 对齐口播 → 分幕 → 生成画面 → 检查 → 出片），不做导演判断。想要精心设计的第一版，请在对话里把脚本和想要的效果交代给 Agent。</div>
        ${isDirty ? `<div class="agent-guard">提示：当前存在未保存的分镜草稿，建议先点击「校验并保存分镜」再执行${hasSavedSb ? "。" : "（未保存草稿不会自动写入磁盘）。"}</div>` : ""}
        <div id="fc-err" class="error-banner" hidden></div>
        <div class="agent-foot">
          <button type="button" class="btn btn-sm btn-ghost" id="fc-cancel">取消</button>
          <button type="submit" class="btn btn-sm btn-primary" id="fc-go">开始</button>
        </div>
      </form>
    `);

    const form = document.getElementById("first-cut-form");
    const errBox = document.getElementById("fc-err");
    document.getElementById("fc-cancel").addEventListener("click", () => ctx.closeModal());

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errBox.hidden = true;
      const btn = document.getElementById("fc-go");
      btn.disabled = true;
      const note = document.getElementById("fc-note").value.trim();
      try {
        await syncScriptIfChanged();
        if (hasSavedSb && document.getElementById("fc-auto-draft").checked && !document.getElementById("fc-overwrite-sb").checked) {
          throw new Error("已经有分镜了：要按脚本重新分幕，请同时勾选「重新分幕时覆盖现有分镜」；想保留现有分镜就取消「按脚本重新分幕」");
        }
        const payload = {
          autoTts: document.getElementById("fc-auto-tts").checked,
          alignEngine: document.getElementById("fc-align-engine").value || "funasr",
          autoDraft: document.getElementById("fc-auto-draft").checked,
          overwriteStoryboard: document.getElementById("fc-overwrite-sb").checked,
          stopAfter: document.getElementById("fc-stop-after").value || "render",
        };
        if (note) payload.changes = note;
        await ctx.jobs.trigger("first_cut", pid, payload);
        ctx.closeModal();
      } catch (err) {
        btn.disabled = false;
        errBox.textContent = err.message || "启动首版生成失败";
        errBox.hidden = false;
      }
    });
  }

  function drawMissing() {
    const acts = tl?.shotSource === "timing-acts" ? tl.shots.length : 0;
    container.innerHTML = `
      <div class="panel sb-missing">
        <h3 class="section-title">这个视频还没有分镜</h3>
        <p title="缺 plan/storyboard.json">还没写分镜，这里不显示「默认」时间线，以免误以为那就是成片的结构。
          ${acts ? `成片已按口播分成 ${acts} 幕，可以在「镜头精修」里按幕查看和播放。` : ""}</p>
        ${readonly
          ? `<p class="sd-hint">${escapeHtml(readonly)}</p>`
          : `<div class="sb-missing-actions">
              <button type="button" class="btn btn-sm btn-primary" id="sb-missing-draft">按脚本草拟分镜</button>
              <button type="button" class="btn btn-sm" id="sb-missing-blank">从一个空白幕开始</button>
            </div>`}
      </div>`;
    container.querySelector("#sb-missing-draft")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        await runDraftStoryboard({ overwrite: false });
      } catch (err) {
        btn.disabled = false;
        ctx.toast(err.message || "草拟分镜失败", true);
      }
    });
    container.querySelector("#sb-missing-blank")?.addEventListener("click", () => {
      sbMissing = false;
      markDirty();
      draw();
    });
  }

  function draw() {
    if (sbMissing) {
      drawMissing();
      return;
    }
    ensureSelection();
    const curScene = sb.scenes[selSceneIdx];
    const curShot = curScene.shots[selShotIdx];
    const fps = Number(sb.fps || 30);
    const allShots = sb.scenes.flatMap((s, si) => (s.shots || []).map((sh, hi) => ({ s, sh, si, hi })));
    const totalFrames = allShots.reduce((m, x) => Math.max(m, Number(x.sh.endFrameExclusive || 0)), 1);
    const charCount = scriptDraft.replace(/\s+/g, "").length;
    const activeRecipeRef = curScene.recipeRef || curShot.recipeRef || "";
    const activeParams = (curScene.recipeRef ? curScene.params : (curShot.params || curScene.params)) || {};
    const matchedRecipe = findRecipe(activeRecipeRef);

    // 将编辑模式与保存按钮融入顶部单行工具栏，消除冗余双层工具条
    if (toolbarLeft) {
      toolbarLeft.innerHTML = `
        <span class="sb-head-meta mono" title="${fps} fps · ${totalFrames} 帧">全片 ${(totalFrames / fps).toFixed(1)}s</span>
        <div class="segmented" id="sb-mode-seg">
          <button type="button" data-mode="form" class="${editMode === "form" ? "active" : ""}">表单</button>
          <button type="button" data-mode="json" class="${editMode === "json" ? "active" : ""}" title="plan/storyboard.json">原始数据</button>
        </div>
        <button type="button" class="btn btn-primary btn-xs" id="sb-save-btn" ${readonly ? `disabled title="${escapeHtml(readonly)}"` : ""}>校验并保存分镜</button>`;
    }

    container.innerHTML = `
      ${saveErrors.length ? `<div class="error-banner"><strong>校验未通过：</strong><ul class="sb-err-list">${saveErrors.map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul></div>` : ""}

      <div class="sb-layout">
        <!-- 左栏：7 步向导 + 脚本 + 大纲 -->
        <div class="sb-left-col">
          <div class="pipeline-strip pipeline-strip--compact" id="sb-pipeline-strip">
            ${renderPipelineInnerHtml(pipelineData)}
          </div>
          <section class="panel panel-tight">
            <div class="section-head sb-head-tight">
              <h3 class="section-title">口播 / 旁白脚本</h3>
              <span class="mono sb-meta-xs" id="sb-script-stat">${charCount} 字 · 约 ${(charCount / 4.5).toFixed(1)}s</span>
            </div>
            <textarea class="textarea" id="sb-script-box" rows="6" placeholder="粘贴或编辑项目脚本…">${escapeHtml(scriptDraft)}</textarea>
            <div class="u-row u-row-between u-row-wrap u-mt-2">
              <div class="sb-script-tools">
                <label class="btn btn-xs u-cursor-pointer">
                  导入配音
                  <input type="file" id="sb-audio-upload" hidden accept=".wav,.mp3,.m4a,.aac,.aiff">
                </label>
                <button class="btn btn-xs" id="sb-btn-tts-local" title="本机离线中文 AI 配音（预置音色，不克隆真人）">AI 配音</button>
                <button class="btn btn-xs btn-ghost" id="sb-btn-tts" title="macOS 系统语音，仅供预览">占位音</button>
                <select class="select sb-align-select" id="sb-align-engine" aria-label="口播识别方式">
                  ${Object.entries(ALIGN_LABELS).map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}
                </select>
                <button class="btn btn-xs btn-ghost" id="sb-btn-align" title="识别口播里每个字的时间">对齐口播</button>
                <button class="btn btn-xs btn-ghost" id="sb-voice-book">逐句听配音</button>
                <button class="btn btn-xs btn-ghost" id="sb-sources">脚本和素材来源</button>
                <button class="btn btn-xs btn-ghost" id="sb-btn-mix">混音</button>
              </div>
              <button class="btn btn-sm" id="sb-save-script">保存脚本</button>
            </div>
            <div class="sb-workflow-bar">
              <button type="button" class="btn btn-sm" id="sb-btn-draft-sb" title="按脚本拆成几幕，并给每幕配好镜头模板和参数">按脚本自动分幕</button>
              <button type="button" class="btn btn-primary btn-sm" id="sb-btn-first-cut">一键生成第一版</button>
            </div>
            ${detail.audioInput ? `
              <div class="sb-audio-box">
                <div class="mono sb-audio-meta">
                  当前配音：${escapeHtml(detail.audioInput.name)}
                  ${voiceBadge(detail.audioInput)}
                </div>
                <audio controls src="${escapeHtml(detail.audioInput.url)}" class="sb-audio-player"></audio>
              </div>` : ""}
          </section>

          <section class="panel panel-tight">
            <div class="section-head sb-head-tight">
              <h3 class="section-title">分镜时间线（${sb.scenes.length} 幕 · ${allShots.length} 个镜头）</h3>
              <button class="btn btn-xs" id="sb-add-scene">+ 加一幕</button>
            </div>

            <div class="timeline-bar">
              ${allShots.map(({ sh, si, hi }) => {
                const dur = Math.max(1, (sh.endFrameExclusive || 0) - (sh.startFrame || 0));
                const pct = ((dur / totalFrames) * 100).toFixed(2);
                const active = si === selSceneIdx && hi === selShotIdx ? "active" : "";
                return `<div class="timeline-seg ${active} mono" style="width:${pct}%" data-sel-si="${si}" data-sel-hi="${hi}" title="${escapeHtml(sh.shotId)} (${sh.startFrame}-${sh.endFrameExclusive})">${escapeHtml(sh.shotId)}</div>`;
              }).join("")}
            </div>

            <div class="scene-tree">
              ${sb.scenes.map((sc, si) => `
                <div class="scene-group">
                  <div class="scene-head">
                    <span title="${escapeHtml(sc.sceneId)}">${escapeHtml(sceneName(sc.sceneId))} · ${escapeHtml(sc.title || "未命名")}</span>
                    <div class="sb-scene-actions">
                      ${si > 0 ? `<button class="btn btn-xs btn-ghost" data-move-scene="${si}:-1" title="上移一幕">↑</button>` : ""}
                      ${si < sb.scenes.length - 1 ? `<button class="btn btn-xs btn-ghost" data-move-scene="${si}:1" title="下移一幕">↓</button>` : ""}
                      <button class="btn btn-xs btn-ghost" data-add-shot="${si}">+ 镜头</button>
                      ${sb.scenes.length > 1 ? `<button class="btn btn-xs btn-ghost" data-del-scene="${si}">删幕</button>` : ""}
                    </div>
                  </div>
                  ${(sc.shots || []).map((sh, hi) => {
                    const active = si === selSceneIdx && hi === selShotIdx ? "active" : "";
                    const rLabel = sc.recipeRef || sh.recipeRef;
                    return `
                      <div class="shot-pill ${active}" data-sel-si="${si}" data-sel-hi="${hi}">
                        <div>
                          <strong class="mono">${escapeHtml(sh.shotId)}</strong>
                          <span class="sb-shot-recipe">${escapeHtml(rLabel ? String(rLabel).split("@")[0] : (sh.displayMode || "自定义"))}</span>
                        </div>
                        <span class="mono sb-meta-xs">${sh.startFrame}–${sh.endFrameExclusive}f</span>
                      </div>`;
                  }).join("")}
                </div>
              `).join("")}
            </div>
          </section>
        </div>

        <!-- 右栏：当前镜头编辑区或 JSON 源码 -->
        <section class="panel">
          ${editMode === "json" ? `
            <div class="section-head">
              <h3 class="section-title">storyboard.json 源码</h3>
              <span class="section-sub">可直接粘贴整份分镜 JSON，点击右上角保存校验</span>
            </div>
            <textarea class="textarea mono" id="sb-json-raw" rows="24">${escapeHtml(JSON.stringify(sb, null, 2))}</textarea>
          ` : `
            <div class="section-head">
              <div>
                <h3 class="section-title" title="${escapeHtml(curScene.sceneId)} / ${escapeHtml(curShot.shotId)}">${escapeHtml(sceneName(curScene.sceneId))} · 第 ${curScene.shots.indexOf(curShot) + 1} 个镜头</h3>
                <div class="section-sub">时长 ${((curShot.endFrameExclusive - curShot.startFrame) / fps).toFixed(2)} 秒</div>
              </div>
              <div class="sb-inline-actions">
                <button class="btn btn-xs" id="sb-draft-shot" title="只渲染开头、中间、结尾 3 帧">出 3 张草稿图</button>
                ${curScene.shots.length > 1 ? `<button class="btn btn-xs btn-ghost" id="sb-del-shot">删除此镜头</button>` : ""}
              </div>
            </div>

            <div class="form-grid-3 u-mb-3">
              <div class="field">
                <label class="field-label" title="Scene ID">幕编号</label>
                <input class="input mono" id="inp-scene-id" value="${escapeHtml(curScene.sceneId)}">
              </div>
              <div class="field">
                <label class="field-label">这一幕叫什么</label>
                <input class="input" id="inp-scene-title" value="${escapeHtml(curScene.title || "")}">
              </div>
              <div class="field">
                <label class="field-label">节奏强弱</label>
                <select class="select" id="inp-scene-int">
                  ${["low", "medium", "high"].map((v) => `<option value="${v}" ${curScene.intensity === v ? "selected" : ""}>${INTENSITY_LABELS[v]}</option>`).join("")}
                </select>
              </div>
            </div>

            <div class="form-grid-3 sb-grid-mb-14">
              <div class="field">
                <label class="field-label" title="Shot ID">镜头编号</label>
                <input class="input mono" id="inp-shot-id" value="${escapeHtml(curShot.shotId)}">
              </div>
              <div class="field">
                <label class="field-label">从第几帧开始</label>
                <input class="input mono" type="number" min="0" id="inp-start-frame" value="${curShot.startFrame}">
              </div>
              <div class="field">
                <label class="field-label" title="不含这一帧">到第几帧结束</label>
                <input class="input mono" type="number" min="1" id="inp-end-frame" value="${curShot.endFrameExclusive}">
              </div>
            </div>

            <div class="form-grid-2 u-mb-4">
              <div class="field">
                <label class="field-label" title="displayMode">画面类型</label>
                <select class="select" id="inp-display-mode">
                  ${DISPLAY_MODES.map((m) => `<option value="${m}" ${curShot.displayMode === m ? "selected" : ""}>${DISPLAY_MODE_LABELS[m]}</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label class="field-label" title="Scene recipeRef">这一幕用的镜头模板</label>
                <select class="select" id="inp-recipe-ref">
                  <option value="">不用模板（Agent 原创）</option>
                  ${recipes.map((r) => `<option value="${escapeHtml(r.ref)}" ${(activeRecipeRef === r.ref || activeRecipeRef === r.id) ? "selected" : ""}>${escapeHtml(r.title || r.id)} · ${escapeHtml(r.version || "")}</option>`).join("")}
                </select>
              </div>
            </div>

            <div class="sb-params-section">
              <div class="section-head sb-head-xs">
                <h4 class="section-title" title="Scene paramsSchema">这一幕的模板参数</h4>
                ${matchedRecipe ? `
                  <div class="sb-inline-actions">
                    ${matchedRecipe.examples?.short ? `<button class="btn btn-xs" id="sb-fill-short">填入短样例</button>` : ""}
                    ${matchedRecipe.examples?.long ? `<button class="btn btn-xs" id="sb-fill-long">填入长样例</button>` : ""}
                  </div>` : ""}
              </div>
              ${renderSchemaParams(matchedRecipe, activeParams)}
            </div>
          `}
        </section>
      </div>
    `;

    // 绑定向导条内的前往审片按钮（初次缓存渲染时）
    container.querySelector("#sb-btn-goto-review")?.addEventListener("click", () => {
      ctx.selectProject(pid);
      ctx.navigate("watch", pid);
    });

    // 脚本保存与实时字数统计
    const scriptBox = container.querySelector("#sb-script-box");
    const scriptStat = container.querySelector("#sb-script-stat");
    scriptBox.addEventListener("input", () => {
      scriptDraft = scriptBox.value;
      markDirty();
      const cnt = scriptDraft.replace(/\s+/g, "").length;
      if (scriptStat) scriptStat.textContent = `${cnt} 字 · 约 ${(cnt / 4.5).toFixed(1)}s`;
    });
    container.querySelector("#sb-save-script").addEventListener("click", async () => {
      try {
        const res = await api.saveScript(pid, scriptDraft);
        detail.script = scriptDraft;
        isDirty = false;
        ctx.toast(`脚本已保存（${res.chars} 字）`);
        refreshPipeline();
      } catch (err) {
        ctx.toast(err.message || "保存脚本失败", true);
      }
    });

    // 智能拆幕配参 & 一键生成首版
    container.querySelector("#sb-btn-draft-sb")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      const hasSavedSb = Boolean(detail.storyboard && Array.isArray(detail.storyboard.scenes) && detail.storyboard.scenes.length > 0);
      if (hasSavedSb || isDirty) {
        openDraftConfirmModal();
        return;
      }
      btn.disabled = true;
      try {
        await runDraftStoryboard({ overwrite: false });
      } catch (err) {
        btn.disabled = false;
        if (err.status === 409 || err.code === "STORYBOARD_EXISTS") {
          openDraftConfirmModal();
        } else {
          ctx.toast(err.message || "自动分幕失败", true);
        }
      }
    });

    container.querySelector("#sb-btn-first-cut")?.addEventListener("click", () => {
      openFirstCutModal();
    });

    container.querySelector("#sb-voice-book")?.addEventListener("click", () => {
      container.querySelectorAll("audio").forEach((player) => player.pause());
      voicePanel(ctx, pid);
    });
    container.querySelector("#sb-sources")?.addEventListener("click", () => {
      if (scriptDraft !== (detail.script || "")) return ctx.toast("请先保存脚本，再核对原句。", true);
      evidencePanel(ctx, pid);
    });
    container.querySelector("#sb-audio-upload")?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const fd = new FormData();
      fd.append("file", f);
      try {
        const res = await api.uploadProjectAudio(pid, fd);
        detail.audioInput = res;
        ctx.toast(`已导入配音 ${res.name}（${res.meta?.durationSec || 0}s），正在做响度归一并与脚本核对…`);
        draw();
        ctx.jobs.trigger("voice_prepare", pid);  // S13-P2：派生归一版、原件不改；对不上脚本会报 SCRIPT_MISMATCH
      } catch (err) {
        ctx.toast(err.message || "导入配音失败", true);
      }
    });
    container.querySelector("#sb-btn-tts")?.addEventListener("click", () => ctx.jobs.trigger("tts_preview", pid));
    container.querySelector("#sb-btn-tts-local")?.addEventListener("click", () => ctx.jobs.trigger("tts_local", pid));
    container.querySelector("#sb-btn-align")?.addEventListener("click", () => {
      const eng = container.querySelector("#sb-align-engine")?.value || "funasr";
      ctx.jobs.trigger("align_audio", pid, { engine: eng });
    });
    container.querySelector("#sb-btn-mix")?.addEventListener("click", () => ctx.jobs.trigger("audio_mix", pid));

    container.querySelector("#sb-draft-shot")?.addEventListener("click", () => {
      ctx.jobs.trigger("draft_scene_preview", pid, {
        sceneId: curScene.sceneId,
        shotId: curShot.shotId,
      });
    });

    // 模式切换（挂载于顶部单行工具栏）
    (toolbarLeft || container).querySelectorAll("#sb-mode-seg button").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (editMode === "json") {
          try {
            sb = JSON.parse(container.querySelector("#sb-json-raw").value);
          } catch (err) {
            ctx.toast(`JSON 解析失败：${err.message}`, true);
            return;
          }
        }
        editMode = btn.dataset.mode;
        draw();
      });
    });

    // 选择镜头
    container.querySelectorAll("[data-sel-si]").forEach((el) => {
      el.addEventListener("click", () => {
        selSceneIdx = Number(el.dataset.selSi);
        selShotIdx = Number(el.dataset.selHi);
        draw();
      });
    });

    // 增删与重排 Scene / Shot
    container.querySelector("#sb-add-scene")?.addEventListener("click", () => {
      const lastEnd = sb.scenes.reduce((m, s) => Math.max(m, ...(s.shots || []).map((x) => x.endFrameExclusive || 0)), 0);
      const nextN = sb.scenes.length + 1;
      sb.scenes.push({
        sceneId: `SC${String(nextN).padStart(2, "0")}`,
        title: `第 ${nextN} 幕`,
        intensity: "medium",
        shots: [{ shotId: nextShotId(), startFrame: lastEnd, endFrameExclusive: lastEnd + 90, displayMode: "motion" }],
      });
      selSceneIdx = sb.scenes.length - 1;
      selShotIdx = 0;
      markDirty();
      draw();
    });

    container.querySelectorAll("[data-move-scene]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [idxStr, deltaStr] = btn.dataset.moveScene.split(":");
        const idx = Number(idxStr);
        const dst = idx + Number(deltaStr);
        if (dst >= 0 && dst < sb.scenes.length) {
          const tmp = sb.scenes[idx];
          sb.scenes[idx] = sb.scenes[dst];
          sb.scenes[dst] = tmp;
          selSceneIdx = dst;
          selShotIdx = 0;
          markDirty();
          draw();
        }
      });
    });

    container.querySelectorAll("[data-add-shot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const si = Number(btn.dataset.addShot);
        const shots = sb.scenes[si].shots || [];
        const lastEnd = shots.length ? shots[shots.length - 1].endFrameExclusive : 0;
        const nextSceneFirst = (sb.scenes[si + 1]?.shots || [])[0]?.startFrame;
        let endF = lastEnd + 90;
        if (typeof nextSceneFirst === "number" && nextSceneFirst > lastEnd && endF > nextSceneFirst) {
          endF = nextSceneFirst;
        } else if (typeof nextSceneFirst === "number" && endF > nextSceneFirst) {
          ctx.toast(`提示：新镜头结束帧 ${endF} 与下一幕起始帧 ${nextSceneFirst} 重叠，请调整帧区间或顺延下一幕`);
        }
        shots.push({
          shotId: nextShotId(),
          startFrame: lastEnd,
          endFrameExclusive: endF,
          displayMode: "motion",
        });
        selSceneIdx = si;
        selShotIdx = shots.length - 1;
        markDirty();
        draw();
      });
    });

    container.querySelectorAll("[data-del-scene]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sb.scenes.splice(Number(btn.dataset.delScene), 1);
        selSceneIdx = 0;
        selShotIdx = 0;
        markDirty();
        draw();
      });
    });

    container.querySelector("#sb-del-shot")?.addEventListener("click", () => {
      curScene.shots.splice(selShotIdx, 1);
      selShotIdx = Math.max(0, selShotIdx - 1);
      markDirty();
      draw();
    });

    // 表单双向同步到 sb 对象
    if (editMode === "json") {
      container.querySelector("#sb-json-raw")?.addEventListener("input", markDirty);
    } else if (editMode === "form") {
      container.querySelector("#inp-scene-id").addEventListener("input", (e) => { curScene.sceneId = e.target.value; markDirty(); });
      container.querySelector("#inp-scene-title").addEventListener("input", (e) => { curScene.title = e.target.value; markDirty(); });
      container.querySelector("#inp-scene-int").addEventListener("change", (e) => { curScene.intensity = e.target.value; markDirty(); });
      container.querySelector("#inp-shot-id").addEventListener("input", (e) => { curShot.shotId = e.target.value; markDirty(); });
      container.querySelector("#inp-start-frame").addEventListener("change", (e) => { curShot.startFrame = Number(e.target.value || 0); markDirty(); });
      container.querySelector("#inp-end-frame").addEventListener("change", (e) => { curShot.endFrameExclusive = Number(e.target.value || 0); markDirty(); });
      container.querySelector("#inp-display-mode").addEventListener("change", (e) => { curShot.displayMode = e.target.value; markDirty(); });

      container.querySelector("#inp-recipe-ref").addEventListener("change", (e) => {
        const ref = e.target.value;
        // 统一写入 Scene 级契约（兼容清理历史 Shot 级残留）
        delete curShot.recipeRef;
        delete curShot.params;
        if (!ref) {
          delete curScene.recipeRef;
          delete curScene.params;
        } else {
          curScene.recipeRef = ref;
          const r = findRecipe(ref);
          const shortEx = r?.examples?.short?.params || r?.examples?.short;
          if (!curScene.params && shortEx) {
            curScene.params = cloneJson(shortEx);
          } else if (!curScene.params) {
            curScene.params = {};
          }
        }
        markDirty();
        draw();
      });

      container.querySelector("#sb-fill-short")?.addEventListener("click", () => {
        const shortEx = matchedRecipe?.examples?.short?.params || matchedRecipe?.examples?.short;
        if (shortEx) {
          if (!curScene.recipeRef && curShot.recipeRef) curScene.recipeRef = curShot.recipeRef;
          delete curShot.recipeRef;
          delete curShot.params;
          curScene.params = cloneJson(shortEx);
          markDirty();
          draw();
        }
      });
      container.querySelector("#sb-fill-long")?.addEventListener("click", () => {
        const longEx = matchedRecipe?.examples?.long?.params || matchedRecipe?.examples?.long;
        if (longEx) {
          if (!curScene.recipeRef && curShot.recipeRef) curScene.recipeRef = curShot.recipeRef;
          delete curShot.recipeRef;
          delete curShot.params;
          curScene.params = cloneJson(longEx);
          markDirty();
          draw();
        }
      });

      container.querySelectorAll("[data-param-key]").forEach((el) => {
        const key = el.dataset.paramKey;
        const ptype = el.dataset.paramType;
        const updateVal = () => {
          if (!curScene.recipeRef && curShot.recipeRef) {
            curScene.recipeRef = curShot.recipeRef;
            if (!curScene.params && curShot.params) curScene.params = cloneJson(curShot.params);
            delete curShot.recipeRef;
            delete curShot.params;
          }
          curScene.params = curScene.params || {};
          if (ptype === "boolean") {
            curScene.params[key] = el.checked;
          } else if (ptype === "integer") {
            curScene.params[key] = el.value === "" ? undefined : parseInt(el.value, 10);
          } else if (ptype === "number") {
            curScene.params[key] = el.value === "" ? undefined : parseFloat(el.value);
          } else if (ptype === "json") {
            try { curScene.params[key] = JSON.parse(el.value); } catch { /* 留待保存或修复 */ }
          } else {
            if (el.value === "") delete curScene.params[key];
            else curScene.params[key] = el.value;
          }
          markDirty();
        };
        el.addEventListener("input", updateVal);
        el.addEventListener("change", updateVal);
      });

      container.querySelectorAll("[data-pick-media-for]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const k = btn.dataset.pickMediaFor;
          openMediaPickerModal((pickedPath) => {
            if (!curScene.recipeRef && curShot.recipeRef) {
              curScene.recipeRef = curShot.recipeRef;
              delete curShot.recipeRef;
              delete curShot.params;
            }
            curScene.params = curScene.params || {};
            curScene.params[k] = pickedPath;
            markDirty();
            draw();
          });
        });
      });
    }

    // 保存并校验（挂载于顶部单行工具栏）
    (toolbarLeft || container).querySelector("#sb-save-btn")?.addEventListener("click", async () => {
      saveErrors = [];
      if (editMode === "json") {
        try {
          sb = JSON.parse(container.querySelector("#sb-json-raw").value);
        } catch (err) {
          saveErrors = [`JSON 解析失败：${err.message}`];
          draw();
          return;
        }
      }
      try {
        await api.saveStoryboard(pid, sb);
        detail.storyboard = cloneJson(sb);
        isDirty = false;
        ctx.toast("分镜与配方参数校验通过，已写入 plan/storyboard.json");
        draw();
      } catch (err) {
        saveErrors = Array.isArray(err.details) && err.details.length ? err.details : [err.message || "校验失败"];
        ctx.toast("分镜校验未通过", true);
        draw();
      }
    });

    // 异步加载 7 步向导进度，仅局部更新 #sb-pipeline-strip
    refreshPipeline();
  }

  draw();
}
