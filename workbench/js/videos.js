/**
 * S15「全部视频」：你的视频按状态筛选；系统自带的样片与测试片折叠在最下面。
 * 复制、标签、新建空白项目等管理功能在高级功能的「作品管理」里。
 */
import { api, escapeHtml } from "./api.js";
import { chip, isBench, isSampleTagged, thumbHtml, userText } from "./ui.js";
import { aspectName, durText, projectState, styleName, ver } from "./words.js";

const FILTERS = [
  ["all", "全部", () => true],
  ["todo", "等我处理", (p) => ["review", "confirm", "stuck"].includes(projectState(p)[1])],
  ["making", "制作中", (p) => projectState(p)[1] === "making"],
  ["done", "已完成", (p) => p.status === "approved"],
];

function tile(p, styles, { sample = false, shelved = false } = {}) {
  const [st, tone] = projectState(p);
  const d = p.delivery || {};
  const meta = [aspectName(d.width, d.height), styleName(p.styleRef, styles)].filter(Boolean).join(" · ");
  const latest = p.latestExport;
  return `
    <article class="vid-tile" data-pid="${escapeHtml(p.projectId)}">
      <button class="vid-open" type="button" data-open="${escapeHtml(p.projectId)}" aria-label="打开 ${escapeHtml(p.title || "")}"${latest ? "" : " disabled"}>
        <div class="vid-thumb">${thumbHtml({ video: latest?.url, t: 4, label: "还没有成片" })}</div>
      </button>
      <div class="vid-body">
        ${sample || shelved ? "" : chip(st, tone)}
        <h3 class="vid-title">${userText(p.title || p.projectId)}</h3>
        <p class="vid-meta">${escapeHtml(meta)}<span data-dur></span>${latest ? ` · ${escapeHtml(ver(latest.version))}` : ""}</p>
        <div class="vid-acts">
          ${shelved
            ? `<button class="btn btn-sm" type="button" data-archive="${escapeHtml(p.projectId)}" aria-label="把《${escapeHtml(p.title || "")}》放回我的视频">放回我的视频</button>`
            : sample
            ? `<button class="btn btn-sm" type="button" data-like="${escapeHtml(p.projectId)}" aria-label="照《${escapeHtml(p.title || "")}》的风格做一个">照这个风格做一个</button>`
            : `<details class="more-menu"><summary class="btn btn-sm btn-ghost">更多</summary>
                <div class="more-pop">
                  <button type="button" data-rename="${escapeHtml(p.projectId)}">改名</button>
                  <button type="button" data-archive="${escapeHtml(p.projectId)}">${p.archived ? "放回我的视频" : "收起来（归档）"}</button>
                </div></details>`}
        </div>
      </div>
    </article>`;
}

export async function renderVideosView(el, ctx) {
  const stylesRes = await api.listStyles().catch(() => ({ styles: [] }));
  const styles = stylesRes.styles || [];
  let filter = "all";

  function draw() {
    const all = ctx.state.projectsCache || [];
    const mine = all.filter((p) => !isBench(p));
    const samples = all.filter((p) => isSampleTagged(p) && p.latestExport);
    const shelved = all.filter((p) => p.archived && !isSampleTagged(p));
    const fn = FILTERS.find(([k]) => k === filter)[2];
    const shown = mine.filter(fn);
    el.innerHTML = `
      <div class="page-wide">
        <header class="page-head">
          <h2 class="page-h">全部视频</h2>
          <p class="page-lede">你交给 Agent 做过的视频都在这里。点封面打开看片。</p>
        </header>
        <div class="filter-row" role="group" aria-label="按状态筛选">
          ${FILTERS.map(([k, name, f]) => `<button type="button" class="filter-chip ${filter === k ? "on" : ""}" aria-pressed="${filter === k}" data-filter="${k}">${name} ${mine.filter(f).length}</button>`).join("")}
        </div>
        <div class="vid-grid">${shown.map((p) => tile(p, styles)).join("") || `<div class="empty-note">这个分类下没有视频。</div>`}</div>
        <details class="samples">
          <summary><span class="sec-h-inline">样片与测试</span> <small>系统自带的标杆片和开发测试片（${samples.length} 个），可以当作风格参考</small></summary>
          <div class="vid-grid">${samples.map((p) => tile(p, styles, { sample: true })).join("")}</div>
        </details>
        ${shelved.length ? `<details class="samples">
          <summary><span class="sec-h-inline">收起来的视频</span> <small>你归档的视频（${shelved.length} 个），随时可以放回</small></summary>
          <div class="vid-grid">${shelved.map((p) => tile(p, styles, { shelved: true })).join("")}</div>
        </details>` : ""}
      </div>`;

    el.querySelectorAll("[data-filter]").forEach((b) => b.addEventListener("click", () => { filter = b.dataset.filter; draw(); }));
    // 时长取封面视频的元数据（项目列表里没有时长字段）
    el.querySelectorAll(".vid-tile").forEach((t) => {
      const v = t.querySelector(".vid-thumb video");
      const slot = t.querySelector("[data-dur]");
      if (!v || !slot) return;
      const fill = () => { const d = durText(v.duration); slot.textContent = d ? ` · ${d}` : ""; };
      if (v.readyState >= 1) fill();
      else v.addEventListener("loadedmetadata", fill, { once: true });
    });
    el.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => {
      ctx.navigate("watch", b.dataset.open, true, { from: "videos" });
    }));
    el.querySelectorAll("[data-like]").forEach((b) => b.addEventListener("click", () => {
      const p = all.find((x) => x.projectId === b.dataset.like);
      const name = styleName(p?.styleRef, styles);
      ctx.toast(`在 Claude 对话里跟 Agent 说「照《${p?.title || ""}》${name && name !== "自定风格" ? `（${name}）` : ""}的风格做……」就行`);
    }));
    el.querySelectorAll("[data-rename]").forEach((b) => b.addEventListener("click", () => {
      const pid = b.dataset.rename;
      const p = all.find((x) => x.projectId === pid);
      ctx.openModal("改名", `
        <form id="rn-form" class="form-stack">
          <label class="field-label" for="rn-title">片名</label>
          <input class="input" id="rn-title" name="title" value="${escapeHtml(p?.title || "")}" required maxlength="80">
          <div class="form-foot"><button class="btn btn-ghost" type="button" id="rn-cancel">取消</button><button class="btn btn-primary" type="submit">保存</button></div>
        </form>`);
      document.getElementById("rn-cancel").addEventListener("click", () => ctx.closeModal());
      document.getElementById("rn-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const title = String(new FormData(e.currentTarget).get("title") || "").trim();
        if (!title) return;
        try {
          await api.updateProjectMeta(pid, { title });
          ctx.closeModal();
          ctx.toast("已改名");
          const res = await api.listProjects();
          ctx.state.projectsCache = res.projects || [];
          draw();
        } catch (err) {
          ctx.toast(err.message || "改名失败", true);
        }
      });
    }));
    el.querySelectorAll("[data-archive]").forEach((b) => b.addEventListener("click", async () => {
      const pid = b.dataset.archive;
      const p = all.find((x) => x.projectId === pid);
      try {
        await api.updateProjectMeta(pid, { archived: !p?.archived });
        const res = await api.listProjects();
        ctx.state.projectsCache = res.projects || [];
        ctx.toast(p?.archived ? "已放回我的视频" : "已收起来，可以在页面最下面「收起来的视频」里找到");
        draw();
      } catch (err) {
        ctx.toast(err.message || "操作失败", true);
      }
    }));
  }
  draw();
}
