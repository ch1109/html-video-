/**
 * 03 可视化分镜与配方编辑器：脚本保存 + Scene/Shot 增删排 + 基于 paramsSchema 动态渲染表单 + 私有素材挑选。
 */
import { api, escapeHtml } from "./api.js";

const DISPLAY_MODES = [
  "motion",
  "talk",
  "talk-text",
  "talk-media",
  "broll",
  "evidence",
];

function cloneJson(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export async function renderStoryboardView(container, ctx) {
  const projects = ctx.state.projectsCache || [];
  if (!projects.length) {
    container.innerHTML = `<div class="panel empty-state">暂无项目，请先新建项目。</div>`;
    return;
  }

  let pid = ctx.state.activeProjectId || projects[0].projectId;
  const [detailRes, recipesRes] = await Promise.all([api.getProject(pid), api.listRecipes()]);
  let detail = detailRes;
  const recipes = recipesRes.recipes || [];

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
    align: "对齐",
    storyboard: "分镜",
    assemble: "装配",
    check: "质检",
    render: "首版成片",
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
    const nextLabel = pipe?.nextLabel || "";
    const renderStep = steps.find((s) => s.key === "render");
    const renderDone = renderStep?.state === "done"
      || ["rendered", "awaiting_review", "approved"].includes(pipe?.status);

    return `
      <div class="pipeline-strip-head">
        <div class="pipeline-strip-title">
          <strong>从脚本到首版 · 7 步向导</strong>
          <span class="mono pipeline-strip-meta">${escapeHtml(pipe?.engine || detail.project?.engine || "hyperframes")} · ${escapeHtml(pipe?.timingDriver || detail.project?.timingDriver || "speech")}</span>
        </div>
        <div class="pipeline-strip-next">
          ${pipe
            ? (nextLabel ? `<span class="mono">推荐下一步：<strong>${escapeHtml(nextLabel)}</strong></span>` : `<span class="mono">状态已同步</span>`)
            : `<span class="mono" style="color:var(--ink-muted)">正在检测流程进度…</span>`}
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
          <span>首版成片已就绪${detail.exports?.length ? `（共 ${detail.exports.length} 版导出）` : ""}，可立即进入暗箱审片与逐条批注对照。</span>
          <button type="button" class="btn btn-primary btn-xs" id="sb-btn-goto-review">前往审片对照 →</button>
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
      ctx.navigate("review", pid);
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
      <div class="field" style="margin-bottom:12px">
        <input class="input" id="mp-search" placeholder="筛选私有素材 ID / 标签…">
      </div>
      <div id="mp-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px;max-height:52vh;overflow:auto">
        ${assets.map((a) => `
          <button type="button" class="panel panel-tight" data-pick-path="${escapeHtml(a.path)}" style="text-align:left;cursor:pointer;padding:8px">
            <div style="aspect-ratio:16/9;background:#111113;border-radius:4px;overflow:hidden;margin-bottom:6px;display:flex;align-items:center;justify-content:center;color:#A1A1AA;font-size:11px">
              ${a.thumbUrl || a.url ? `<img src="${escapeHtml(a.thumbUrl || a.url)}" style="width:100%;height:100%;object-fit:cover">` : escapeHtml(a.type)}
            </div>
            <div class="mono" style="font-size:11px;font-weight:600">${escapeHtml(a.id)}</div>
            <div style="font-size:11px;color:#71717A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(a.path)}</div>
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
      return `<div style="font-size:12px;color:#71717A;padding:8px 0">当前镜头未绑定配方，将按导演自定义实现或原生 HTML 处理。</div>`;
    }
    const schema = recipe.paramsSchema || {};
    const props = schema.properties || {};
    const requiredSet = new Set(schema.required || []);
    const keys = Object.keys(props);
    if (!keys.length) return `<div style="font-size:12px;color:#71717A">该配方无参数字段。</div>`;

    return `
      <div style="display:flex;flex-direction:column;gap:10px;margin-top:8px">
        ${keys.map((k) => {
          const prop = props[k] || {};
          const val = paramsObj?.[k];
          const reqMark = requiredSet.has(k) ? `<span style="color:#C93B2B">*</span>` : "";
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
              <label style="display:flex;align-items:center;gap:8px;font-size:13px">
                <input type="checkbox" data-param-key="${escapeHtml(k)}" data-param-type="boolean" ${val ? "checked" : ""}>
                <span>启用 ${escapeHtml(k)}</span>
              </label>`;
          } else if (prop.type === "integer" || prop.type === "number") {
            control = `<input class="input mono" type="number" step="${prop.type === "integer" ? "1" : "0.1"}" data-param-key="${escapeHtml(k)}" data-param-type="${escapeHtml(prop.type)}" value="${val !== undefined && val !== null ? escapeHtml(val) : ""}">`;
          } else if (prop.type === "array" || prop.type === "object") {
            control = `<textarea class="textarea mono" rows="2" data-param-key="${escapeHtml(k)}" data-param-type="json">${escapeHtml(val !== undefined ? JSON.stringify(val) : (prop.type === "array" ? "[]" : "{}"))}</textarea>`;
          } else if (isMediaField) {
            control = `
              <div style="display:flex;gap:6px">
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
    isDirty = false;
    saveErrors = [];
    selSceneIdx = 0;
    selShotIdx = 0;
    const warnHint = res.warnings?.length ? `（${res.warnings.length} 条提醒）` : "";
    ctx.toast(`智能拆幕完成：${res.sceneCount ?? sb.scenes.length} 幕 / ${res.shotCount ?? 0} 镜${warnHint}`);
    draw();
    return res;
  }

  function openDraftConfirmModal() {
    ctx.openModal("智能拆幕配参 · 确认覆盖", `
      <form id="draft-sb-form" class="agent-modal">
        <p class="agent-lead">当前项目已存在分镜（${sb.scenes.length} 幕）${isDirty ? "或有未保存改动" : ""}。系统将依据当前脚本切分幕次、估算帧区间并匹配兼容场景配方。</p>
        <div class="form-grid-2">
          <div class="field">
            <label class="field-label" for="dsb-max-scenes">最大分幕数</label>
            <input class="input mono" id="dsb-max-scenes" type="number" min="2" max="12" value="6">
          </div>
          <div class="field">
            <label class="field-label">覆盖策略</label>
            <label class="agent-check"><input type="checkbox" id="dsb-overwrite" checked> 覆盖已有分镜 (overwrite)</label>
          </div>
        </div>
        <div id="dsb-err" class="error-banner" hidden></div>
        <div class="agent-foot">
          <button type="button" class="btn btn-sm btn-ghost" id="dsb-cancel">取消</button>
          <button type="submit" class="btn btn-sm btn-primary" id="dsb-go">确认拆幕配参</button>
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
        errBox.textContent = err.message || "拆幕失败";
        errBox.hidden = false;
      }
    });
  }

  function openFirstCutModal() {
    let fcMode = "deterministic"; // deterministic | agent
    const defaultAlign = container.querySelector("#sb-align-engine")?.value || "funasr";
    const hasSavedSb = Boolean(detail.storyboard && Array.isArray(detail.storyboard.scenes) && detail.storyboard.scenes.length > 0);
    ctx.openModal(`一键生成首版 · ${pid}`, `
      <form id="first-cut-form" class="agent-modal">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <span class="field-label" style="margin:0">编排模式</span>
          <div class="segmented" id="fc-mode-seg">
            <button type="button" data-fc-mode="deterministic" class="active">确定性流水线</button>
            <button type="button" data-fc-mode="agent">Agent 导演自动编排</button>
          </div>
        </div>

        <div id="fc-det-opts" style="display:flex;flex-direction:column;gap:10px">
          <div class="form-grid-2">
            <div class="field">
              <label class="field-label" for="fc-stop-after">目标截止步骤</label>
              <select class="select" id="fc-stop-after">
                <option value="render" selected>render · 生成完整首版成片</option>
                <option value="check">check · 仅完成装配与质检</option>
              </select>
            </div>
            <div class="field">
              <label class="field-label" for="fc-align-engine">对齐引擎</label>
              <select class="select mono" id="fc-align-engine">
                <option value="funasr" ${defaultAlign === "funasr" ? "selected" : ""}>funasr</option>
                <option value="whisperx" ${defaultAlign === "whisperx" ? "selected" : ""}>whisperx</option>
                <option value="hf-transcribe" ${defaultAlign === "hf-transcribe" ? "selected" : ""}>hf-transcribe</option>
              </select>
            </div>
          </div>
          <div class="form-grid-3">
            <label class="agent-check"><input type="checkbox" id="fc-auto-tts" checked> 自动生成占位音 (autoTts)</label>
            <label class="agent-check"><input type="checkbox" id="fc-auto-draft" checked> 按脚本补全分镜 (autoDraft)</label>
            <label class="agent-check"><input type="checkbox" id="fc-overwrite-sb"> 覆盖已有分镜</label>
          </div>
        </div>

        <div id="fc-agent-opts" style="display:none;flex-direction:column;gap:10px">
          <div class="form-grid-3">
            <div class="field">
              <label class="field-label" for="fc-model">模型</label>
              <input class="input mono" id="fc-model" list="fc-model-list" placeholder="默认（跟随 Claude Code）">
              <datalist id="fc-model-list"><option value="opus"><option value="sonnet"><option value="haiku"></datalist>
            </div>
            <div class="field">
              <label class="field-label" for="fc-budget">预算上限（美元）</label>
              <input class="input mono" id="fc-budget" type="number" min="0.5" max="50" step="0.5" value="5">
            </div>
            <div class="field">
              <label class="field-label">成片导出</label>
              <label class="agent-check"><input type="checkbox" id="fc-auto-render" checked> 编排完成自动渲染</label>
            </div>
          </div>
          <div class="agent-guard">Agent 仅可读写本项目目录 · 不加载额外 MCP · 到达预算自动停机 · 支持随时在任务控制台取消</div>
        </div>

        <div class="field">
          <label class="field-label" for="fc-note">可选导演附言 <span class="field-hint">节奏偏好、重点镜头或画面风格提醒</span></label>
          <textarea class="textarea" id="fc-note" rows="2" placeholder="例如：开场 3 秒用高对比标题，中段节奏紧凑…"></textarea>
        </div>

        ${isDirty ? `<div class="agent-guard">提示：当前存在未保存的分镜草稿，建议先点击「校验并保存分镜」再执行${hasSavedSb ? "。" : "（未保存草稿不会自动写入磁盘）。"}</div>` : ""}
        <div id="fc-err" class="error-banner" hidden></div>
        <div class="agent-foot">
          <button type="button" class="btn btn-sm btn-ghost" id="fc-cancel">取消</button>
          <button type="submit" class="btn btn-sm btn-primary" id="fc-go">开始生成首版</button>
        </div>
      </form>
    `);

    const form = document.getElementById("first-cut-form");
    const detBox = document.getElementById("fc-det-opts");
    const agentBox = document.getElementById("fc-agent-opts");
    const errBox = document.getElementById("fc-err");
    document.getElementById("fc-cancel").addEventListener("click", () => ctx.closeModal());

    form.querySelectorAll("#fc-mode-seg button").forEach((btn) => {
      btn.addEventListener("click", () => {
        fcMode = btn.dataset.fcMode;
        form.querySelectorAll("#fc-mode-seg button").forEach((b) => b.classList.toggle("active", b === btn));
        detBox.style.display = fcMode === "deterministic" ? "flex" : "none";
        agentBox.style.display = fcMode === "agent" ? "flex" : "none";
      });
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errBox.hidden = true;
      const btn = document.getElementById("fc-go");
      btn.disabled = true;
      const note = document.getElementById("fc-note").value.trim();
      try {
        await syncScriptIfChanged();
        if (fcMode === "deterministic") {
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
        } else {
          if (typeof Notification !== "undefined" && Notification.permission === "default") {
            Notification.requestPermission().catch(() => {});
          }
          const payload = {
            model: document.getElementById("fc-model").value.trim() || null,
            budgetUsd: Number(document.getElementById("fc-budget").value || 5),
            autoRender: document.getElementById("fc-auto-render").checked,
            note,
          };
          const out = await api.startAgentFirstCut(pid, payload);
          ctx.closeModal();
          ctx.toast("已启动 Agent 导演首版编排，可在任务控制台查看实时进度");
          const jobId = out?.job?.id || out?.jobId;
          if (jobId) ctx.jobs.watch(jobId);
          else ctx.jobs.refresh();
        }
      } catch (err) {
        btn.disabled = false;
        errBox.textContent = err.message || "启动首版生成失败";
        errBox.hidden = false;
      }
    });
  }

  function draw() {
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

    container.innerHTML = `
      <div class="filter-bar" style="margin-bottom:14px">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <select class="select" id="sb-proj-switch" style="width:auto;min-width:250px;font-weight:500">
            ${projects.map((p) => `<option value="${escapeHtml(p.projectId)}" ${p.projectId === pid ? "selected" : ""}>${escapeHtml(p.projectId)} · ${escapeHtml(p.title)}</option>`).join("")}
          </select>
          <span class="mono" style="font-size:12px;color:#71717A">fps: ${fps} · 总帧数: ${totalFrames} (${(totalFrames / fps).toFixed(1)}s)</span>
        </div>
        <div style="display:flex;gap:8px;align-items:center">
          <div class="segmented" id="sb-mode-seg">
            <button data-mode="form" class="${editMode === "form" ? "active" : ""}">可视化表单</button>
            <button data-mode="json" class="${editMode === "json" ? "active" : ""}">JSON 源码</button>
          </div>
          <button class="btn btn-primary btn-sm" id="sb-save-btn">校验并保存分镜</button>
        </div>
      </div>

      <div class="pipeline-strip" id="sb-pipeline-strip">
        ${renderPipelineInnerHtml(pipelineData)}
      </div>

      ${saveErrors.length ? `<div class="error-banner"><strong>校验未通过：</strong><ul style="margin:6px 0 0 18px;padding:0">${saveErrors.map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul></div>` : ""}

      <div class="sb-layout">
        <!-- 左栏：脚本 + 大纲 -->
        <div style="display:flex;flex-direction:column;gap:14px">
          <section class="panel panel-tight">
            <div class="section-head" style="margin-bottom:8px">
              <h3 class="section-title">口播 / 旁白脚本</h3>
              <span class="mono" id="sb-script-stat" style="font-size:11px;color:#71717A">${charCount} 字 · 约 ${(charCount / 4.5).toFixed(1)}s</span>
            </div>
            <textarea class="textarea" id="sb-script-box" rows="6" placeholder="粘贴或编辑项目脚本…">${escapeHtml(scriptDraft)}</textarea>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;flex-wrap:wrap">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <label class="btn btn-xs" style="cursor:pointer">
                  导入配音
                  <input type="file" id="sb-audio-upload" hidden accept=".wav,.mp3,.m4a,.aac,.aiff">
                </label>
                <button class="btn btn-xs btn-ghost" id="sb-btn-tts">占位音</button>
                <select class="select mono" id="sb-align-engine" style="width:auto;padding:2px 6px;font-size:11px">
                  <option value="funasr">funasr</option>
                  <option value="whisperx">whisperx</option>
                  <option value="hf-transcribe">hf-transcribe</option>
                </select>
                <button class="btn btn-xs btn-ghost" id="sb-btn-align">对齐</button>
                <button class="btn btn-xs btn-ghost" id="sb-btn-mix">混音</button>
              </div>
              <button class="btn btn-sm" id="sb-save-script">保存脚本</button>
            </div>
            <div class="sb-workflow-bar">
              <button type="button" class="btn btn-sm" id="sb-btn-draft-sb">智能拆幕配参</button>
              <button type="button" class="btn btn-primary btn-sm" id="sb-btn-first-cut">一键生成首版</button>
            </div>
            ${detail.audioInput ? `
              <div style="margin-top:8px;padding:6px 8px;background:#F7F6F3;border-radius:6px">
                <div class="mono" style="font-size:11px;color:#52525B;margin-bottom:4px">
                  当前配音：${escapeHtml(detail.audioInput.name)}
                  <span style="margin-left:6px;padding:1px 6px;border-radius:4px;background:${detail.audioInput.source === "tts-preview" ? "#FEF3C7;color:#92400E" : "#DCFCE7;color:#166534"}">${detail.audioInput.source === "tts-preview" ? "占位音" : "真实配音"}</span>
                </div>
                <audio controls src="${escapeHtml(detail.audioInput.url)}" style="width:100%;height:28px"></audio>
              </div>` : ""}
          </section>

          <section class="panel panel-tight">
            <div class="section-head" style="margin-bottom:8px">
              <h3 class="section-title">时间线序列 (${sb.scenes.length} 幕 / ${allShots.length} 镜)</h3>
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
                    <span class="mono">${escapeHtml(sc.sceneId)} · ${escapeHtml(sc.title || "未命名")}</span>
                    <div style="display:flex;gap:4px">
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
                          <span style="color:#71717A;margin-left:6px">${escapeHtml(rLabel ? String(rLabel).split("@")[0] : (sh.displayMode || "自定义"))}</span>
                        </div>
                        <span class="mono" style="font-size:11px;color:#71717A">${sh.startFrame}–${sh.endFrameExclusive}f</span>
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
                <h3 class="section-title">镜头属性 · <span class="mono">${escapeHtml(curScene.sceneId)} / ${escapeHtml(curShot.shotId)}</span></h3>
                <div class="section-sub">时长 ${((curShot.endFrameExclusive - curShot.startFrame) / fps).toFixed(2)} 秒</div>
              </div>
              <div style="display:flex;gap:6px">
                <button class="btn btn-xs" id="sb-draft-shot">草稿快渲 (3帧)</button>
                ${curScene.shots.length > 1 ? `<button class="btn btn-xs btn-ghost" id="sb-del-shot">删除此镜头</button>` : ""}
              </div>
            </div>

            <div class="form-grid-3" style="margin-bottom:12px">
              <div class="field">
                <label class="field-label">Scene ID</label>
                <input class="input mono" id="inp-scene-id" value="${escapeHtml(curScene.sceneId)}">
              </div>
              <div class="field">
                <label class="field-label">场景名称</label>
                <input class="input" id="inp-scene-title" value="${escapeHtml(curScene.title || "")}">
              </div>
              <div class="field">
                <label class="field-label">情绪强度</label>
                <select class="select" id="inp-scene-int">
                  ${["low", "medium", "high"].map((v) => `<option value="${v}" ${curScene.intensity === v ? "selected" : ""}>${v}</option>`).join("")}
                </select>
              </div>
            </div>

            <div class="form-grid-3" style="margin-bottom:14px">
              <div class="field">
                <label class="field-label">Shot ID</label>
                <input class="input mono" id="inp-shot-id" value="${escapeHtml(curShot.shotId)}">
              </div>
              <div class="field">
                <label class="field-label">起始帧 (含)</label>
                <input class="input mono" type="number" min="0" id="inp-start-frame" value="${curShot.startFrame}">
              </div>
              <div class="field">
                <label class="field-label">结束帧 (不含)</label>
                <input class="input mono" type="number" min="1" id="inp-end-frame" value="${curShot.endFrameExclusive}">
              </div>
            </div>

            <div class="form-grid-2" style="margin-bottom:16px">
              <div class="field">
                <label class="field-label">混装模式 (displayMode)</label>
                <select class="select mono" id="inp-display-mode">
                  ${DISPLAY_MODES.map((m) => `<option value="${m}" ${curShot.displayMode === m ? "selected" : ""}>${m}</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label class="field-label">当前幕绑定配方 (Scene recipeRef)</label>
                <select class="select mono" id="inp-recipe-ref">
                  <option value="">无绑定（自由/原创实现）</option>
                  ${recipes.map((r) => `<option value="${escapeHtml(r.ref)}" ${(activeRecipeRef === r.ref || activeRecipeRef === r.id) ? "selected" : ""}>${escapeHtml(r.ref)} (${r.motionLevel})</option>`).join("")}
                </select>
              </div>
            </div>

            <div style="border-top:1px solid rgba(24,24,27,0.08);padding-top:14px">
              <div class="section-head" style="margin-bottom:6px">
                <h4 class="section-title">当前幕配方参数 (Scene paramsSchema)</h4>
                ${matchedRecipe ? `
                  <div style="display:flex;gap:6px">
                    ${matchedRecipe.examples?.short ? `<button class="btn btn-xs" id="sb-fill-short">填入 short 示例</button>` : ""}
                    ${matchedRecipe.examples?.long ? `<button class="btn btn-xs" id="sb-fill-long">填入 long 示例</button>` : ""}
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
      ctx.navigate("review", pid);
    });

    // 切换项目（同步 hash 避免刷新丢失）
    container.querySelector("#sb-proj-switch").addEventListener("change", (e) => {
      ctx.navigate("storyboard", e.target.value);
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
          ctx.toast(err.message || "智能拆幕配参失败", true);
        }
      }
    });

    container.querySelector("#sb-btn-first-cut")?.addEventListener("click", () => {
      openFirstCutModal();
    });

    container.querySelector("#sb-audio-upload")?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const fd = new FormData();
      fd.append("file", f);
      try {
        const res = await api.uploadProjectAudio(pid, fd);
        detail.audioInput = res;
        ctx.toast(`已导入配音 ${res.name}（${res.meta?.durationSec || 0}s）`);
        draw();
      } catch (err) {
        ctx.toast(err.message || "导入配音失败", true);
      }
    });
    container.querySelector("#sb-btn-tts")?.addEventListener("click", () => ctx.jobs.trigger("tts_preview", pid));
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

    // 模式切换
    container.querySelectorAll("#sb-mode-seg button").forEach((btn) => {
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

    // 保存并校验
    container.querySelector("#sb-save-btn").addEventListener("click", async () => {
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
