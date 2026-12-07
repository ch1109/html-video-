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

  ctx.onJobRefresh = async () => {
    if (isDirty) {
      ctx.toast("后台任务已完成；当前有未保存分镜/脚本改动，已保留草稿未覆盖");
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

    // 切换项目（同步 hash 避免刷新丢失）
    container.querySelector("#sb-proj-switch").addEventListener("change", (e) => {
      ctx.navigate("storyboard", e.target.value);
    });

    // 脚本保存与实时字数统计
    const scriptBox = container.querySelector("#sb-script-box");
    const scriptStat = container.querySelector("#sb-script-stat");
    scriptBox.addEventListener("input", () => {
      scriptDraft = scriptBox.value;
      isDirty = true;
      const cnt = scriptDraft.replace(/\s+/g, "").length;
      if (scriptStat) scriptStat.textContent = `${cnt} 字 · 约 ${(cnt / 4.5).toFixed(1)}s`;
    });
    container.querySelector("#sb-save-script").addEventListener("click", async () => {
      try {
        const res = await api.saveScript(pid, scriptDraft);
        isDirty = false;
        ctx.toast(`脚本已保存（${res.chars} 字）`);
      } catch (err) {
        ctx.toast(err.message || "保存脚本失败", true);
      }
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
        draw();
      });
    });

    container.querySelectorAll("[data-del-scene]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sb.scenes.splice(Number(btn.dataset.delScene), 1);
        selSceneIdx = 0;
        selShotIdx = 0;
        draw();
      });
    });

    container.querySelector("#sb-del-shot")?.addEventListener("click", () => {
      curScene.shots.splice(selShotIdx, 1);
      selShotIdx = Math.max(0, selShotIdx - 1);
      draw();
    });

    // 表单双向同步到 sb 对象
    if (editMode === "form") {
      container.querySelector("#inp-scene-id").addEventListener("input", (e) => { curScene.sceneId = e.target.value; isDirty = true; });
      container.querySelector("#inp-scene-title").addEventListener("input", (e) => { curScene.title = e.target.value; isDirty = true; });
      container.querySelector("#inp-scene-int").addEventListener("change", (e) => { curScene.intensity = e.target.value; isDirty = true; });
      container.querySelector("#inp-shot-id").addEventListener("input", (e) => { curShot.shotId = e.target.value; isDirty = true; });
      container.querySelector("#inp-start-frame").addEventListener("change", (e) => { curShot.startFrame = Number(e.target.value || 0); isDirty = true; });
      container.querySelector("#inp-end-frame").addEventListener("change", (e) => { curShot.endFrameExclusive = Number(e.target.value || 0); isDirty = true; });
      container.querySelector("#inp-display-mode").addEventListener("change", (e) => { curShot.displayMode = e.target.value; isDirty = true; });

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
        draw();
      });

      container.querySelector("#sb-fill-short")?.addEventListener("click", () => {
        const shortEx = matchedRecipe?.examples?.short?.params || matchedRecipe?.examples?.short;
        if (shortEx) {
          if (!curScene.recipeRef && curShot.recipeRef) curScene.recipeRef = curShot.recipeRef;
          delete curShot.recipeRef;
          delete curShot.params;
          curScene.params = cloneJson(shortEx);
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
          isDirty = true;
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
        isDirty = false;
        ctx.toast("分镜与配方参数校验通过，已写入 plan/storyboard.json");
        draw();
      } catch (err) {
        saveErrors = Array.isArray(err.details) && err.details.length ? err.details : [err.message || "校验失败"];
        ctx.toast("分镜校验未通过", true);
        draw();
      }
    });
  }

  draw();
}
