/**
 * 高级功能 · 工具箱（S8-J5 起；S15 起独立成页 #toolbox）：本机工具就绪状态 + 对视频素材运行 + 开源工具目录（catalog.json 只读）。
 * 运行走通用任务 toolbox_run（后端逐项白名单校验，断网沙箱执行）；产物登记到项目 assets.json。
 * 界面只用大白话，工具代号、仓库路径放在悬停提示里。
 */
import { projectOptions } from "./ui.js";
import { api, escapeHtml } from "./api.js";

const CATS = { engine: "引擎", motion: "动效", edit: "剪辑、音频与素材处理", style: "风格学习", font: "字体", skill: "Agent 技能", index: "索引" };
const RATINGS = { adopt: "可用", trial: "试用中", watch: "观察中", reject: "不推荐" };
const RATING_HINT = { adopt: "已经接进系统，做片时会用", trial: "接了一部分，还在试", watch: "看着不错，还没接", reject: "评估过，不用" };
// 后端 label 带工具代号（如「抠像（rembg）」），界面说做什么，代号放悬停提示
const RUNNER_LABELS = { matte: "去背景", upscale: "放大画质", blender: "三维镜头", manim: "公式动画", effectcraft: "特效合成" };
const OPTION_LABELS = {
  model: { general: "通用物体", human: "人像", photo: "实拍（4×）", anime: "插画（4×）", animevideo: "动画视频" },
  encode: { mov: "ProRes 4444 透明", webm: "VP9 透明", none: "仅 PNG 序列" },
  quality: { l: "低（预览）", m: "中", h: "高（1080p）", k: "4K" },
  format: { prores: "ProRes 4444 透明", webm: "VP9 透明" },
};
const KEY_LABELS = { model: "模型", scale: "放大倍数", encode: "输出格式", quality: "画质", format: "输出格式" };
const INPUT_HINT = { media: "视频文件夹里的图片或视频，如 assets/raw/photo.jpg", script: "视频文件夹里的 .py 脚本，如 assets/blender/hero.py" };

export async function mountToolbox(el, ctx) {
  el.innerHTML = `<div class="loading-state">正在检查本机装了哪些工具…</div>`;
  let data;
  try {
    data = await api.getToolbox();
  } catch (err) {
    el.innerHTML = `<div class="empty-state">工具箱打不开：${escapeHtml(err.message || "")}</div>`;
    return;
  }
  let rating = "adopt";
  let runnerId = (data.runners.find((r) => r.installed) || data.runners[0]).id;

  function runnerForm() {
    const r = data.runners.find((x) => x.id === runnerId);
    const all = ctx.state.projectsCache || [];
    const pid = ctx.state.activeProjectId || all.find((p) => !p.archived)?.projectId || "";
    // 已归档的视频不往里写新素材；当前视频若已归档仍列出，避免选中项凭空消失
    const projects = all.filter((p) => !p.archived || p.projectId === pid);
    const opts = Object.entries(r.options).map(([key, vals]) => `
      <div class="field">
        <label class="field-label">${escapeHtml(KEY_LABELS[key] || key)}</label>
        <select class="select" name="${escapeHtml(key)}">
          ${vals.map((v) => `<option value="${escapeHtml(String(v))}">${escapeHtml(OPTION_LABELS[key]?.[v] || (key === "scale" ? `${v}×` : String(v)))}</option>`).join("")}
        </select>
      </div>`).join("");
    return `
      <form id="tbx-run-form" class="tbx-run">
        <div class="tbx-runner-row">
          ${data.runners.map((x) => `
            <button type="button" class="tbx-runner ${x.id === runnerId ? "is-active" : ""}" data-runner="${x.id}" ${x.installed ? "" : "data-missing"}>
              <span class="status-dot ${x.installed ? "dot-pass" : "dot-fail"}"></span>
              <strong title="${escapeHtml(x.label)}">${escapeHtml(RUNNER_LABELS[x.id] || x.label)}</strong>
              <span class="mono" title="${escapeHtml(x.label)}">${x.installed ? escapeHtml(x.version) : "未安装"}</span>
            </button>`).join("")}
        </div>
        ${r.installed ? `
        <div class="form-grid-3">
          <div class="field">
            <label class="field-label">用在哪个视频</label>
            <select class="select" name="projectId" required>
              ${projectOptions(projects, pid)}
            </select>
          </div>
          <div class="field">
            <label class="field-label">
              <span>${r.input === "media" ? "要处理的素材" : "脚本"}</span>
              ${r.input === "media"
                ? `<button type="button" class="tbx-media-link" data-tbx-to-media>从素材库挑选 →</button>`
                : `<span class="field-hint">视频文件夹里的路径</span>`}
            </label>
            <input class="input mono" name="input" required placeholder="${escapeHtml(r.input === "script" && r.exts?.includes(".jsx") ? "视频文件夹里的 .jsx 脚本，如 assets/effectcraft/title.jsx" : INPUT_HINT[r.input])}">
          </div>
          <div class="field">
            <label class="field-label"><span>结果文件名</span><span class="field-hint">字母、数字、-、_</span></label>
            <input class="input mono" name="name" required pattern="[A-Za-z0-9][A-Za-z0-9_\\-]{0,63}" placeholder="hero">
          </div>
        </div>
        ${r.input === "media" ? `<p class="field-hint tbx-easier-foot">不知道路径时，可直接点上方「从素材库挑选」或在素材卡上点「去背景 / 放大」自动带入。</p>` : ""}
        <div class="form-grid-3">
          ${opts}
          ${r.needsScene ? `<div class="field"><label class="field-label">场景名 <span class="field-hint">脚本里的类名</span></label><input class="input mono" name="scene" required placeholder="Formula"></div>` : ""}
        </div>
        <div class="tbx-run-foot">
          <span class="section-sub" title="产物写入 assets/generated/ 并登记 assets.json；源素材未登记授权时标为 unverified">在断网环境里运行，结果存进这个视频的素材。去背景和放大沿用原素材的授权；原素材没登记授权时，结果不能用在商用成片里。</span>
          <button class="btn btn-primary btn-sm" type="submit">开始处理</button>
        </div>` : `
        <div class="empty-state tbx-missing">这台电脑还没装这个工具。在终端运行 <code class="mono">${escapeHtml(r.installer)}</code>，装好后刷新本页。</div>`}
      </form>`;
  }

  function catalogTable() {
    const rows = data.items.filter((i) => i.rating === rating);
    const groups = Object.entries(CATS).map(([key, label]) => [label, rows.filter((i) => i.category === key)]).filter(([, r]) => r.length);
    return `
      <div class="data-table-wrap">
        <table class="data-table tbx-table">
          <thead><tr><th>工具</th><th>用途</th><th>许可</th><th class="num-col">关注数</th><th>结论</th></tr></thead>
          <tbody>
            ${groups.map(([label, items]) => `
              <tr class="tbx-group"><td colspan="5">${escapeHtml(label)} · ${items.length}</td></tr>
              ${items.map((i) => `
                <tr>
                  <td><div class="tbx-name">${escapeHtml(i.id)}</div><div class="mono tbx-repo">${escapeHtml(i.repo || "")}</div></td>
                  <td>${escapeHtml(i.purpose || "")}</td>
                  <td class="mono">${escapeHtml(i.license || "")}</td>
                  <td class="num-col">${i.stars ? Number(i.stars).toLocaleString() : "—"}</td>
                  <td><div class="tbx-reason" ${i.integration ? `title="接入位置：${escapeHtml(i.integration)}"` : ""}>${escapeHtml(i.reason || "")}</div></td>
                </tr>`).join("")}
            `).join("") || `<tr><td colspan="5" class="empty-state">这一类下没有工具</td></tr>`}
          </tbody>
        </table>
      </div>`;
  }

  function draw() {
    const counts = Object.fromEntries(Object.keys(RATINGS).map((k) => [k, data.items.filter((i) => i.rating === k).length]));
    el.innerHTML = `
      <div class="tbx">
        <section class="panel panel-tight">
          <div class="section-head tb-mb-10">
            <h3 class="section-title">处理素材</h3>
            <span class="section-sub" title="锁版本安装在 ~/.avs-tools；Agent 经 toolbox.run 在断网沙箱里调用">工具装在这台电脑上，Agent 做片时也会用。绿点表示已装好。</span>
          </div>
          ${runnerForm()}
        </section>
        <section>
          <div class="section-head tb-mb-8">
            <h3 class="section-title">开源工具目录</h3>
            <span class="section-sub" title="system/toolbox/catalog.json">我们评估过的开源工具，以及要不要用的结论 · 关注数统计于 ${escapeHtml(data.checkedAt || "未知")}</span>
          </div>
          <div class="segmented tb-mb-10" id="tbx-rating">
            ${Object.entries(RATINGS).map(([k, label]) => `<button data-rating="${k}" class="${k === rating ? "active" : ""}" title="${RATING_HINT[k]}">${label} (${counts[k]})</button>`).join("")}
          </div>
          ${catalogTable()}
        </section>
      </div>`;

    el.querySelectorAll("[data-runner]").forEach((b) => b.addEventListener("click", () => { runnerId = b.dataset.runner; draw(); }));
    el.querySelectorAll("#tbx-rating button").forEach((b) => b.addEventListener("click", () => { rating = b.dataset.rating; draw(); }));
    el.querySelector("[data-tbx-to-media]")?.addEventListener("click", (e) => {
      e.preventDefault();
      ctx.state.assetsTab = "media";
      ctx.navigate("assets");
    });
    el.querySelector("#tbx-run-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const pid = fd.get("projectId");
      fd.delete("projectId");
      const params = { tool: runnerId, ...Object.fromEntries(fd.entries()) };
      await ctx.jobs.trigger("toolbox_run", pid, params);
    });
  }

  draw();
}

/** 高级功能 · 工具箱独立页（#toolbox）。 */
export async function renderToolboxView(container, ctx) {
  container.innerHTML = `
    <div class="tbx-page">
      <header class="page-head">
        <h2 class="page-h">工具箱</h2>
        <p class="page-lede">给素材去背景、放大画质，或者用三维、公式动画做一个镜头。处理好的结果存进你选的那个视频的素材里。</p>
      </header>
      <div id="toolbox-mount"></div>
    </div>`;
  await mountToolbox(container.querySelector("#toolbox-mount"), ctx);
}
