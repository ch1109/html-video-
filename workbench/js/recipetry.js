/**
 * S14-T3.1：镜头模板（场景配方）卡片可播放、可「套到某一镜试一下」。
 * 预览片段来自用过该配方的成片（tools/recipe_cards.py）；试用只出草稿图，选定后才改那一幕的分镜。
 */
import { api, escapeHtml } from "./api.js";
import { sceneName } from "./words.js";

const PLACEHOLDER = "〔待填〕";

export function renderRecipeCardsHtml(recipes, projects = []) {
  const titleOf = (pid) => (projects.find((p) => p.projectId === pid) || {}).title || pid;
  // 有成片片段的排前面（按用过的次数），只有静帧的放后面
  const sorted = [...recipes].sort((a, b) => Number(Boolean(b.previewClipUrl)) - Number(Boolean(a.previewClipUrl))
    || (Number(b.usedIn) || 0) - (Number(a.usedIn) || 0));
  return `
    <p class="rc-lead">每张卡片的片段都出自真实成片；鼠标移上去播放。想知道它放在你的片子里什么样，点「套到一镜试试」。</p>
    <div class="projects-grid rc-grid">
      ${sorted.map((r) => `
        <article class="project-card rc-card">
          <div class="rc-media" data-recipe-detail="${escapeHtml(r.id)}">
            ${r.previewClipUrl
              ? `<video class="rc-video" src="${escapeHtml(r.previewClipUrl)}" muted loop playsinline preload="metadata" aria-label="${escapeHtml(r.title || r.id)} 预览片段"></video>`
              : (r.previewUrl
                ? `<img src="${escapeHtml(r.previewUrl)}" alt="${escapeHtml(r.title || r.id)} 静帧" loading="lazy">`
                : `<div class="project-thumb-empty mono">${escapeHtml(r.id)}</div>`)}
            <span class="project-thumb-tag mono">${escapeHtml(r.motionLevel)}</span>
          </div>
          <div class="project-body">
            <div>
              <div class="rc-title">${escapeHtml(r.title || r.id)}</div>
              ${r.intent ? `<div class="rc-intent">${escapeHtml(r.intent)}</div>` : ""}
              <div class="rc-meta" title="${escapeHtml(r.ref)}">适用画幅 ${escapeHtml((r.aspectRatios || []).join(" / "))}</div>
              <div class="rc-src">${r.previewSource
                ? `片段出自「${escapeHtml(titleOf(r.previewSource.projectId))}」${escapeHtml(sceneName(r.previewSource.sceneId || ""))}，成片里用过 ${Number(r.usedIn) || 1} 次`
                : "还没在成片里用过，只有静帧"}</div>
            </div>
            <div class="project-actions">
              <button class="btn btn-sm btn-primary" style="flex:1" data-recipe-try="${escapeHtml(r.id)}">套到一镜试试</button>
              <button class="btn btn-sm" data-recipe-detail="${escapeHtml(r.id)}">参数样例</button>
              <button class="btn btn-sm" data-recipe-compat="${escapeHtml(r.id)}" title="跨风格兼容检查">换风格能用吗</button>
            </div>
          </div>
        </article>`).join("")}
    </div>`;
}

export function bindRecipeCards(host, ctx, recipes) {
  host.querySelectorAll(".rc-card").forEach((card) => {
    const v = card.querySelector(".rc-video");
    if (!v) return;
    const on = () => v.play().catch(() => {});
    const off = () => { v.pause(); };
    card.addEventListener("mouseenter", on);
    card.addEventListener("mouseleave", off);
    card.addEventListener("focusin", on);
    card.addEventListener("focusout", off);
  });
  host.querySelectorAll("[data-recipe-try]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const r = recipes.find((x) => x.id === btn.dataset.recipeTry);
      if (r) openTryModal(ctx, r, recipes);
    });
  });
}

/** 试用参数：本幕已有、且新配方认得的参数沿用；其余用新配方样例补上，仅用于出草稿图。 */
function mergeParams(recipe, current) {
  const sample = recipe.examples?.short?.params || recipe.examples?.short || {};
  const known = new Set(Object.keys(recipe.paramsSchema?.properties || sample));
  const out = { ...sample };
  const kept = [];
  for (const [k, v] of Object.entries(current || {})) {
    if (known.has(k)) { out[k] = v; kept.push(k); }
  }
  return { params: out, kept, fromSample: Object.keys(out).filter((k) => !kept.includes(k)) };
}

/** 真正写进分镜时，样例里的文字不能混进成片：字符串标〔待填〕（装配会拦住），其余类型保留供参考。 */
function paramsForApply(merged) {
  const out = { ...merged.params };
  for (const k of merged.fromSample) {
    if (typeof out[k] === "string") out[k] = PLACEHOLDER;
  }
  return out;
}

async function openTryModal(ctx, recipe, recipes) {
  const list = (await api.listProjects()).projects || [];
  const cands = list.filter((p) => p.hasStoryboard && !p.archived && p.engine !== "html-director" && p.engine !== "remotion");
  const directorCount = list.filter((p) => p.engine === "html-director" && !p.archived).length;
  ctx.openModal(`把「${recipe.title || recipe.id}」套到一镜试试`, `
    <div class="rc-try">
      <div class="form-grid-2">
        <div class="field">
          <label class="field-label" for="rc-proj">哪个视频</label>
          <select class="select" id="rc-proj">
            ${cands.length ? cands.map((p) => `<option value="${escapeHtml(p.projectId)}" ${p.projectId === ctx.state.activeProjectId ? "selected" : ""}>${escapeHtml(p.title || p.projectId)}</option>`).join("")
              : `<option value="">没有能直接换模板的视频</option>`}
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="rc-scene">哪一幕</label>
          <select class="select" id="rc-scene" disabled></select>
        </div>
      </div>
      <p class="rc-note">${directorCount ? `另有 ${directorCount} 个视频的画面是 Agent 逐镜手写的，不能直接换模板；在那些视频里写一条意见告诉 Agent「这一镜参考「${escapeHtml(recipe.title || recipe.id)}」」。` : ""}</p>
      <div class="rc-try-actions">
        <button class="btn btn-sm btn-primary" id="rc-go" disabled>出两张草稿对照</button>
        <span class="rc-status" id="rc-status" aria-live="polite"></span>
      </div>
      <div class="rc-compare" id="rc-compare"></div>
    </div>`);

  const projSel = document.getElementById("rc-proj");
  const sceneSel = document.getElementById("rc-scene");
  const goBtn = document.getElementById("rc-go");
  const status = document.getElementById("rc-status");
  const cmp = document.getElementById("rc-compare");
  let detail = null;

  async function loadScenes() {
    sceneSel.disabled = true;
    goBtn.disabled = true;
    cmp.innerHTML = "";
    if (!projSel.value) return;
    detail = await api.getProject(projSel.value);
    const scenes = detail.storyboard?.scenes || [];
    sceneSel.innerHTML = scenes.map((s) => {
      const cur = s.recipeRef || (s.shots || []).find((x) => x.recipeRef)?.recipeRef || "没用模板";
      const name = recipes.find((r) => cur.startsWith(`${r.id}@`))?.title || cur;
      return `<option value="${escapeHtml(s.sceneId)}">${escapeHtml(sceneName(s.sceneId))} · ${escapeHtml(s.title || "")}（现在：${escapeHtml(name)}）</option>`;
    }).join("");
    sceneSel.disabled = !scenes.length;
    goBtn.disabled = !scenes.length;
  }

  projSel.addEventListener("change", loadScenes);
  sceneSel.addEventListener("change", () => { cmp.innerHTML = ""; });
  await loadScenes();

  goBtn.addEventListener("click", async () => {
    const pid = projSel.value;
    const scene = (detail.storyboard?.scenes || []).find((s) => s.sceneId === sceneSel.value);
    if (!scene) return;
    const curRef = scene.recipeRef || (scene.shots || []).find((x) => x.recipeRef)?.recipeRef || "";
    const merged = mergeParams(recipe, scene.params || (scene.shots || [])[0]?.params || {});
    goBtn.disabled = true;
    status.textContent = "正在出草稿（两张各 3 帧，约 10–20 秒）…";
    cmp.innerHTML = "";
    try {
      const [a, b] = await Promise.all([
        curRef ? api.runJob("draft_scene_preview", pid, { sceneId: scene.sceneId }) : Promise.resolve(null),
        api.runJob("draft_scene_preview", pid, { sceneId: scene.sceneId, tryRecipeRef: recipe.ref, tryParams: merged.params }),
      ]);
      const t = Date.now();
      const curName = recipes.find((r) => curRef.startsWith(`${r.id}@`))?.title || curRef || "没用模板";
      cmp.innerHTML = `
        ${a ? `<figure><figcaption>现在：${escapeHtml(curName)}</figcaption><img src="${escapeHtml(a.job.artifactUrl)}?t=${t}" alt="现在这一幕的草稿"></figure>` : ""}
        <figure><figcaption>试用：${escapeHtml(recipe.title || recipe.id)}</figcaption><img src="${escapeHtml(b.job.artifactUrl)}?t=${t}" alt="换模板后的草稿"></figure>
        <p class="rc-note">沿用了本幕的 ${merged.kept.length} 项参数${merged.fromSample.length ? `；${merged.fromSample.length} 项（${escapeHtml(merged.fromSample.join("、"))}）用的是模板样例，仅供看效果——选用后这些文字会标「${PLACEHOLDER}」，填好前不会进成片` : ""}。</p>
        <div class="rc-try-actions">
          <button class="btn btn-sm btn-primary" id="rc-apply" ${detail.project?.status === "approved" ? "disabled title=\"已批准的项目不能改\"" : ""}>用这个模板（只改${escapeHtml(sceneName(scene.sceneId))}）</button>
          <button class="btn btn-sm btn-ghost" id="rc-keep">保持现状</button>
          ${detail.project?.status === "approved" ? `<span class="rc-note">这部片已批准，不能直接改；要换请先克隆一份。</span>` : ""}
        </div>`;
      status.textContent = "";
      document.getElementById("rc-keep")?.addEventListener("click", () => ctx.closeModal());
      document.getElementById("rc-apply")?.addEventListener("click", async (e) => {
        e.currentTarget.disabled = true;
        try {
          const fresh = (await api.getProject(pid)).storyboard;
          const sc = (fresh?.scenes || []).find((s) => s.sceneId === scene.sceneId);
          if (!sc) throw new Error("这一幕已经不在分镜里了，请刷新后再试");
          const params = paramsForApply(merged);
          if (sc.recipeRef || !(sc.shots || []).some((x) => x.recipeRef)) {
            sc.recipeRef = recipe.ref;
            sc.params = params;
          } else {
            sc.shots.forEach((x) => { if (x.recipeRef) { x.recipeRef = recipe.ref; x.params = params; } });
          }
          await api.saveStoryboard(pid, fresh);
          ctx.closeModal();
          ctx.toast(`${sceneName(scene.sceneId)}已换成「${recipe.title || recipe.id}」${merged.fromSample.length ? "，标〔待填〕的参数在分镜页填好" : ""}，其他幕没动`);
        } catch (err) {
          e.currentTarget.disabled = false;
          ctx.toast(err.message || "保存失败", true);
        }
      });
    } catch (err) {
      status.textContent = err.message || "出草稿失败";
    } finally {
      goBtn.disabled = false;
    }
  });
}
