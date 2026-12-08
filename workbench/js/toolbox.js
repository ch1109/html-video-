/**
 * S8-J5 资产与基因库 · 工具箱：开源工具 / skill 目录（catalog.json 只读）+ 本机重依赖工具就绪状态 + 对项目素材运行。
 * 运行走通用任务 toolbox_run（后端逐项白名单校验，断网沙箱执行）；产物登记到项目 assets.json。
 */
import { api, escapeHtml } from "./api.js";

const CATS = { engine: "引擎", motion: "动效", edit: "剪辑、音频与素材处理", style: "风格学习", font: "字体", skill: "Agent skill", index: "索引" };
const RATINGS = { adopt: "已接入", trial: "试用", watch: "观望", reject: "不采用" };
const OPTION_LABELS = {
  model: { general: "通用物体", human: "人像", photo: "实拍（4×）", anime: "插画（4×）", animevideo: "动画视频" },
  encode: { mov: "ProRes 4444 透明", webm: "VP9 透明", none: "仅 PNG 序列" },
  quality: { l: "低（预览）", m: "中", h: "高（1080p）", k: "4K" },
  format: { prores: "ProRes 4444 透明", webm: "VP9 透明" },
};
const KEY_LABELS = { model: "模型", scale: "放大倍数", encode: "输出格式", quality: "画质", format: "输出格式" };
const INPUT_HINT = { media: "项目内图片或视频，如 assets/raw/photo.jpg", script: "项目内 .py 脚本，如 assets/blender/hero.py" };

export async function mountToolbox(el, ctx) {
  el.innerHTML = `<div class="loading-state">正在读取工具箱目录与本机工具状态…</div>`;
  let data;
  try {
    data = await api.getToolbox();
  } catch (err) {
    el.innerHTML = `<div class="empty-state">工具箱读取失败：${escapeHtml(err.message || "")}</div>`;
    return;
  }
  let rating = "adopt";
  let runnerId = (data.runners.find((r) => r.installed) || data.runners[0]).id;

  function runnerForm() {
    const r = data.runners.find((x) => x.id === runnerId);
    const projects = ctx.state.projectsCache || [];
    const pid = ctx.state.activeProjectId || projects[0]?.projectId || "";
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
              <strong>${escapeHtml(x.label)}</strong>
              <span class="mono">${x.installed ? escapeHtml(x.version) : "未安装"}</span>
            </button>`).join("")}
        </div>
        ${r.installed ? `
        <div class="form-grid-3">
          <div class="field">
            <label class="field-label">项目</label>
            <select class="select mono" name="projectId" required>
              ${projects.map((p) => `<option value="${escapeHtml(p.projectId)}" ${p.projectId === pid ? "selected" : ""}>${escapeHtml(p.projectId)}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label class="field-label">${r.input === "media" ? "输入素材" : "脚本"} <span class="field-hint">相对项目目录</span></label>
            <input class="input mono" name="input" required placeholder="${escapeHtml(r.input === "script" && r.exts?.includes(".jsx") ? "项目内 .jsx 脚本，如 assets/effectcraft/title.jsx" : INPUT_HINT[r.input])}">
          </div>
          <div class="field">
            <label class="field-label">产物名 <span class="field-hint">字母、数字、-、_</span></label>
            <input class="input mono" name="name" required pattern="[A-Za-z0-9][A-Za-z0-9_\\-]{0,63}" placeholder="hero">
          </div>
        </div>
        <div class="form-grid-3">
          ${opts}
          ${r.needsScene ? `<div class="field"><label class="field-label">场景类名</label><input class="input mono" name="scene" required placeholder="Formula"></div>` : ""}
        </div>
        <div class="tbx-run-foot">
          <span class="section-sub">断网沙箱运行；产物写入 assets/generated/ 并登记 assets.json。抠像与超分沿用源素材授权，源素材未登记时标为 unverified，商用成片不可用。</span>
          <button class="btn btn-primary btn-sm" type="submit">后台运行</button>
        </div>` : `
        <div class="empty-state tbx-missing">本机尚未安装，在终端运行 <code class="mono">${escapeHtml(r.installer)}</code> 后刷新本页。</div>`}
      </form>`;
  }

  function catalogTable() {
    const rows = data.items.filter((i) => i.rating === rating);
    const groups = Object.entries(CATS).map(([key, label]) => [label, rows.filter((i) => i.category === key)]).filter(([, r]) => r.length);
    return `
      <div class="data-table-wrap">
        <table class="data-table tbx-table">
          <thead><tr><th>项目</th><th>用途</th><th>许可</th><th>接入位置 / 结论</th></tr></thead>
          <tbody>
            ${groups.map(([label, items]) => `
              <tr class="tbx-group"><td colspan="4">${escapeHtml(label)} · ${items.length}</td></tr>
              ${items.map((i) => `
                <tr>
                  <td><div class="tbx-name">${escapeHtml(i.id)}</div><div class="mono tbx-repo">${escapeHtml(i.repo || "")}${i.stars ? ` · ★${Number(i.stars).toLocaleString()}` : ""}</div></td>
                  <td>${escapeHtml(i.purpose || "")}</td>
                  <td class="mono">${escapeHtml(i.license || "")}</td>
                  <td>${i.integration ? `<div class="mono tbx-int">${escapeHtml(i.integration)}</div>` : ""}<div class="tbx-reason">${escapeHtml(i.reason || "")}</div></td>
                </tr>`).join("")}
            `).join("") || `<tr><td colspan="4" class="empty-state">该评级下没有条目</td></tr>`}
          </tbody>
        </table>
      </div>`;
  }

  function draw() {
    const counts = Object.fromEntries(Object.keys(RATINGS).map((k) => [k, data.items.filter((i) => i.rating === k).length]));
    el.innerHTML = `
      <div class="tbx">
        <section class="panel panel-tight">
          <div class="section-head" style="margin-bottom:10px">
            <h3 class="section-title">对项目素材运行本机工具</h3>
            <span class="section-sub">S8-J4 锁版本安装在 ~/.avs-tools；Agent 经 toolbox.run 在断网沙箱里调用</span>
          </div>
          ${runnerForm()}
        </section>
        <section>
          <div class="section-head" style="margin-bottom:8px">
            <h3 class="section-title">开源工具与 skill 目录</h3>
            <span class="section-sub">system/toolbox/catalog.json · 星标统计于 ${escapeHtml(data.checkedAt || "未知")}</span>
          </div>
          <div class="segmented" id="tbx-rating" style="margin-bottom:10px">
            ${Object.entries(RATINGS).map(([k, label]) => `<button data-rating="${k}" class="${k === rating ? "active" : ""}">${label} (${counts[k]})</button>`).join("")}
          </div>
          ${catalogTable()}
        </section>
      </div>`;

    el.querySelectorAll("[data-runner]").forEach((b) => b.addEventListener("click", () => { runnerId = b.dataset.runner; draw(); }));
    el.querySelectorAll("#tbx-rating button").forEach((b) => b.addEventListener("click", () => { rating = b.dataset.rating; draw(); }));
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
