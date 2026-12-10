/**
 * S14-T3.4 / T3.5：素材卡的两个主动作。
 * - 加入本镜：导入项目并登记；目标幕的配方有素材位就直接换上，否则记一条批注交给 Agent。
 * - 去背景 / 放大：先导入项目，再在断网沙箱跑本机工具，完成后左右对照；可直接换到某一幕。
 */
import { api, escapeHtml } from "./api.js";
import { sceneName } from "./words.js";

const LIC = { "commercial-ok": "可商用", "reference-only": "仅供参考", restricted: "受限" };
const lic = (l) => LIC[l] || l;

const TOOLS = {
  matte: { label: "去背景", params: { model: "general" } },
  upscale: { label: "放大 2×", params: { model: "photo", scale: 2 } },
};

async function writableProjects(ctx) {
  const list = (await api.listProjects().catch(() => ({ projects: [] }))).projects || [];
  return list.filter((p) => !p.archived && !p.inferred && p.status !== "approved");
}

function projectSelectHtml(ctx, projects) {
  return projects.length
    ? projects.map((p) => `<option value="${escapeHtml(p.projectId)}" ${p.projectId === ctx.state.activeProjectId ? "selected" : ""}>${escapeHtml(p.title || p.projectId)}</option>`).join("")
    : `<option value="">没有可修改的项目（已批准、已归档的不能改）</option>`;
}

function mediaHtml(url, type, alt) {
  return type === "video"
    ? `<video src="${escapeHtml(url)}" muted loop playsinline autoplay controls aria-label="${escapeHtml(alt)}"></video>`
    : `<img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}">`;
}

async function sceneOptions(pid, recipes) {
  const d = await api.getProject(pid);
  const scenes = d.storyboard?.scenes || [];
  return scenes.map((s) => {
    const r = recipes.find((x) => s.recipeRef && String(s.recipeRef).startsWith(`${x.id}@`));
    const props = r?.paramsSchema?.properties || {};
    const slot = ["mediaSrc", "mediaAsset"].find((k) => k in props);
    return { id: s.sceneId, title: s.title || "", recipe: r?.title || s.recipeRef || "导演直写", slot, cur: slot ? s.params?.[slot] : null };
  });
}

/** 选好幕以后：有素材位就换，没有就记批注。返回给用户看的一句话。 */
async function placeInScene(pid, sceneId, asset, path, note) {
  const out = await api.useMedia(pid, { assetId: asset.id, sceneId });
  if (out.bound) {
    return `${sceneName(sceneId)}的画面素材已${out.bound.from ? "换成" : "填上"}这个，其他幕没动；下次「生成视频」时生效`;
  }
  const fb = await api.addFeedback(pid, {
    timeSec: 0, fps: 30, frame: 0, category: "构图", severity: "suggest", attribution: "local-project",
    sceneId,
    comment: `${sceneName(sceneId)}用素材 ${asset.id}（已导入项目：${path || out.path}，授权 ${lic(asset.license)}）。${out.reason || ""}。${note || ""}`.replace(/。+/g, "。"),
  });
  return `这一幕的模板没有可直接换的素材位，已把素材放进这个视频并记了一条意见，复制修订指令给 Agent 即可`;
}

export function openUseModal(ctx, asset, recipes) {
  return openModal(ctx, asset, recipes, null);
}

export function openToolModal(ctx, asset, recipes, toolId) {
  return openModal(ctx, asset, recipes, toolId);
}

async function openModal(ctx, asset, recipes, toolId) {
  const tool = toolId ? TOOLS[toolId] : null;
  const projects = await writableProjects(ctx);
  ctx.openModal(tool ? `${tool.label}` : "加入本镜", `
    <div class="mu">
      <div class="form-grid-2">
        <div class="field"><label class="field-label" for="mu-proj">哪个视频</label><select class="select" id="mu-proj">${projectSelectHtml(ctx, projects)}</select></div>
        <div class="field"><label class="field-label" for="mu-scene">${tool ? "处理后放到哪一幕（可不选）" : "哪一幕"}</label><select class="select" id="mu-scene"></select></div>
      </div>
      <p class="rc-note" id="mu-plan" aria-live="polite"></p>
      <div class="rc-try-actions">
        <button class="btn btn-sm btn-primary" id="mu-go" ${projects.length ? "" : "disabled"}>${tool ? `导入并${tool.label}` : "加入"}</button>
        <span class="rc-status" id="mu-status" aria-live="polite"></span>
      </div>
      <div class="mu-compare" id="mu-compare"></div>
    </div>`);

  const projSel = document.getElementById("mu-proj");
  const sceneSel = document.getElementById("mu-scene");
  const plan = document.getElementById("mu-plan");
  const status = document.getElementById("mu-status");
  const goBtn = document.getElementById("mu-go");
  let scenes = [];

  const explain = () => {
    const sc = scenes.find((s) => s.id === sceneSel.value);
    if (!sc) {
      plan.textContent = tool ? "只导入并处理，不放进镜头；处理完可以在对照里再选一幕。" : "先选一幕。";
      return;
    }
    plan.textContent = sc.slot
      ? `${sceneName(sc.id)}用的是「${sc.recipe}」模板，${sc.cur && !String(sc.cur).includes("〔待填〕") ? "现有的画面素材会被换掉" : "画面素材位现在空着，会直接填上"}；只改这一幕。`
      : `${sceneName(sc.id)}是「${sc.recipe}」，不能直接换素材：会把素材放进这个视频，再记一条意见交给 Agent。`;
  };
  async function loadScenes() {
    scenes = projSel.value ? await sceneOptions(projSel.value, recipes).catch(() => []) : [];
    sceneSel.innerHTML = `${tool ? `<option value="">先不放</option>` : ""}${scenes.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(sceneName(s.id))} · ${escapeHtml(s.title)}（${escapeHtml(s.recipe)}）</option>`).join("")}`;
    if (!tool && !scenes.length) plan.textContent = "这个视频还没有分镜，素材会先放进这个视频备用。";
    else explain();
  }
  projSel.addEventListener("change", loadScenes);
  sceneSel.addEventListener("change", explain);
  await loadScenes();

  goBtn.addEventListener("click", async () => {
    const pid = projSel.value;
    if (!pid) return;
    goBtn.disabled = true;
    try {
      if (!tool) {
        status.textContent = "正在导入…";
        const msg = sceneSel.value
          ? await placeInScene(pid, sceneSel.value, asset, null, "")
          : (await api.useMedia(pid, { assetId: asset.id }), "已放进这个视频备用");
        ctx.closeModal();
        ctx.toast(msg);
        return;
      }
      status.textContent = "正在导入…";
      const imp = await api.useMedia(pid, { assetId: asset.id });
      status.textContent = `正在${tool.label}（断网沙箱，本机运行，视频会久一些）…`;
      const name = `${asset.id}-${toolId}`.replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 60);
      const { job } = await api.runJob("toolbox_run", pid, { tool: toolId, input: imp.path, name, ...tool.params });
      let j = job;
      while (["queued", "running"].includes(j.status)) {
        await new Promise((r) => setTimeout(r, 1500));
        j = (await api.getJob(job.id)).job || j;
      }
      if (j.status !== "done") throw new Error(`${tool.label}没成功，在底部「后台任务」里看详情`);
      const out = (String(j.logs || "").match(/"artifacts":\s*\[\s*"([^"]+)"/) || [])[1];
      if (!out) throw new Error("没找到处理结果，在底部「后台任务」里看详情");
      const vid = /\.(mov|mp4|webm|m4v)$/i.test(out);
      let beforeHtml = mediaHtml(imp.url, asset.type, "处理前");
      let afterHtml = mediaHtml(`/files/projects/${pid}/${out}`, "image", "处理后");
      let caption = "";
      if (vid) {
        // 视频结果（去背景是 ProRes 透明母版，浏览器放不了）：取同一时刻两帧对照
        status.textContent = "正在取同一时刻的对照帧…";
        const a = await api.mediaStill(pid, { path: out });
        const b = await api.mediaStill(pid, { path: imp.path, t: a.timeSec });
        beforeHtml = `<img src="${escapeHtml(b.url)}" alt="处理前 ${a.timeSec} 秒">`;
        afterHtml = `<img src="${escapeHtml(a.url)}" alt="处理后 ${a.timeSec} 秒">`;
        caption = `同一时刻 ${a.timeSec} 秒的两帧；棋盘格是透明区域`;
      }
      status.textContent = "";
      document.getElementById("mu-compare").innerHTML = `
        <div class="mu-pair">
          <figure><figcaption>处理前</figcaption>${beforeHtml}</figure>
          <figure class="mu-after"><figcaption>${escapeHtml(tool.label)}后</figcaption>${afterHtml}</figure>
        </div>
        ${caption ? `<p class="rc-note">${escapeHtml(caption)}</p>` : ""}
        <p class="rc-note" title="${escapeHtml(out)}">处理结果已存进这个视频的素材里，能不能商用跟原素材一样（${escapeHtml(lic(asset.license))}）。</p>
        ${sceneSel.value ? `<div class="rc-try-actions"><button class="btn btn-sm btn-primary" id="mu-place">放到${escapeHtml(sceneName(sceneSel.value))}</button></div>` : ""}`;
      document.getElementById("mu-place")?.addEventListener("click", async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        try {
          const fb = await api.addFeedback(pid, {
            timeSec: 0, fps: 30, frame: 0, category: "构图", severity: "suggest", attribution: "local-project", sceneId: sceneSel.value,
            comment: `${sceneName(sceneSel.value)}换用处理后的素材 ${out}（由 ${asset.id} ${tool.label}得到）。`,
          });
          ctx.closeModal();
          ctx.toast(`已记一条意见：让 Agent 把处理后的素材放进${sceneName(sceneSel.value)}`);
        } catch (err) {
          btn.disabled = false;
          ctx.toast(err.message || "记批注失败", true);
        }
      });
    } catch (err) {
      status.textContent = err.message || "失败";
    } finally {
      goBtn.disabled = false;
    }
  });
}
