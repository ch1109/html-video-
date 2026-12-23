import { followProduced } from "./board-images.js";
import { projectForms, openNewProjectModal } from "./projects.js";
import { reuseProject } from "./composer.js";
/**
 * S15「全部视频」：你的视频按状态筛选；系统自带的样片与测试片折叠在最下面。
 * 复制、标签、新建空白项目等管理功能在高级功能的「作品管理」里。
 */
import { api, escapeHtml } from "./api.js";
import { bindWork, isBench, isSampleTagged, thumbHtml, userText, workButton, workChip } from "./ui.js";
import { aspectName, durText, editNote, styleName, ver } from "./words.js";

const FILTERS = [
  ["all", "全部", () => true],
  ["todo", "等我处理", (p) => p.workState.actor === "user"],
  ["draft", "有草稿", (p) => p.draftFeedbackCount > 0],
  ["making", "制作中", (p) => ["agent", "machine"].includes(p.workState.actor)],
  ["done", "已验收", (p) => p.workState.key === "approved"],
];

function tile(p, styles, { sample = false, shelved = false } = {}) {
  const d = p.delivery || {};
  const meta = [aspectName(d.width, d.height), styleName(p.styleRef, styles)].filter(Boolean).join(" · ");
  const latest = p.latestExport;
  return `
    <article class="vid-tile" data-pid="${escapeHtml(p.projectId)}">
      <button class="vid-open" type="button" data-open="${escapeHtml(p.projectId)}" aria-label="打开 ${escapeHtml(p.title || "")}">
        <div class="vid-thumb">${thumbHtml({ img: p.coverUrl, video: latest?.url, t: 4, label: p.workState.latest.kind === "none" ? "还没有画面" : "还没有成片", lazy: true })}</div>
      </button>
      <div class="vid-body">
        ${sample || shelved ? "" : workChip(p.workState)}
        <h3 class="vid-title">${userText(p.title || p.projectId)}</h3>
        <p class="vid-meta">${escapeHtml(meta)}<span data-dur>${p.durationSec ? ` · ${durText(p.durationSec)}` : ""}</span>${latest ? ` · ${escapeHtml(ver(latest.version))}${editNote(latest)}` : ""}</p>
        <div class="vid-acts">
          ${shelved ? "" : `<a class="btn btn-sm" href="/assets/editor/index.html?project=${encodeURIComponent(p.projectId)}">剪辑台</a>`}
          ${shelved
            ? `<button class="btn btn-sm" type="button" data-archive="${escapeHtml(p.projectId)}" aria-label="把《${escapeHtml(p.title || "")}》放回我的视频">放回我的视频</button>`
            : sample
            ? `<button class="btn btn-sm" type="button" data-like="${escapeHtml(p.projectId)}" aria-label="照《${escapeHtml(p.title || "")}》的风格做一个">照这个风格做一个</button>`
            : `${workButton(p.workState, "btn-sm")}<details class="more-menu"><summary class="btn btn-sm btn-ghost">更多</summary>
                <div class="more-pop">
                  <button type="button" data-like="${escapeHtml(p.projectId)}">沿用风格做新视频</button>
                  <button type="button" data-copy-work="${escapeHtml(p.projectId)}">复制一份</button>
                  <button type="button" data-meta-work="${escapeHtml(p.projectId)}">标签和备注</button>
                  ${p.workState.key==="approved" && latest ? `<button type="button" data-download-work="${escapeHtml(p.projectId)}">下载交付文件</button>` : ""}
                  <button type="button" data-rename="${escapeHtml(p.projectId)}">改名</button>
                  <button type="button" data-archive="${escapeHtml(p.projectId)}">${p.archived ? "放回我的视频" : "收起来（归档）"}</button>
                </div></details>`}
        </div>
      </div>
    </article>`;
}

export async function renderVideosView(el, ctx) {
  const seq = ctx.renderSeq;
  const stylesRes = await api.listStyles().catch(() => ({ styles: [] }));
  const styles = stylesRes.styles || [];
  let filter = ctx.state.videoFilter || "all";
  let query = ctx.state.videoQuery || "";

  function draw() {
    if (ctx.renderSeq !== seq) return;
    const all = ctx.state.projectsCache || [];
    const mine = all.filter((p) => !isBench(p));
    const samples = all.filter((p) => isSampleTagged(p) && p.latestExport);
    const shelved = all.filter((p) => p.archived && !isSampleTagged(p));
    const fn = FILTERS.find(([k]) => k === filter)[2];
    const shown = mine.filter(fn);
    el.innerHTML = `
      <div class="page-wide">
        <header class="page-head page-head-row"><div>
          <h2 class="page-h">我的作品</h2>
          <p class="page-lede">点封面继续编辑或审阅。</p>
          </div>
          <div class="studio-actions"><button class="btn btn-primary" id="start-work">＋ 创作视频</button><button class="btn" id="empty-work">新建空白项目</button><button class="btn" id="manage-work">批量管理与分析</button></div>
          <input type="search" class="input vid-search" id="vid-search" aria-label="搜索视频" placeholder="搜索片名、风格、标签或画幅" value="${escapeHtml(query)}">
        </header>
        <div class="filter-row" role="group" aria-label="按状态筛选">
          ${FILTERS.map(([k, name, f]) => `<button type="button" class="filter-chip ${filter === k ? "on" : ""}" aria-pressed="${filter === k}" data-filter="${k}">${name} ${mine.filter(f).length}</button>`).join("")}
        </div>
        <div class="vid-grid">${shown.map((p) => tile(p, styles)).join("") || `<div class="empty-note">这个分类下没有视频。</div>`}</div>
        <p class="empty-note" role="status" id="vid-none" hidden>没找到匹配的视频，试试其他关键词或切换分类。</p>
        <details class="samples">
          <summary><span class="sec-h-inline">样片与测试</span> <small>系统自带的标杆片和开发测试片（${samples.length} 个），可以当作风格参考</small></summary>
          <div class="vid-grid">${samples.map((p) => tile(p, styles, { sample: true })).join("")}</div>
        </details>
        ${shelved.length ? `<details class="samples">
          <summary><span class="sec-h-inline">收起来的视频</span> <small>你归档的视频（${shelved.length} 个），随时可以放回</small></summary>
          <div class="vid-grid">${shelved.map((p) => tile(p, styles, { shelved: true })).join("")}</div>
        </details>` : ""}
      </div>`;

    const search = el.querySelector("#vid-search");
    const tiles = [...el.querySelectorAll(".vid-tile")];
    const byId = new Map(all.map((p) => [p.projectId, p]));
    const groups = [...el.querySelectorAll(".samples")];
    function loadVisible() {
      for (const tile of tiles) {
        if (tile.hidden || tile.closest("details:not([open])")) continue;
        const v = tile.querySelector("video[data-src]");
        if (!v) continue;
        v.src = v.dataset.src;
        delete v.dataset.src;
      }
    }
    function applySearch() {
      ctx.state.videoQuery = query = search.value;
      const q = query.trim().toLowerCase();
      let count = 0;
      for (const tile of tiles) {
        const p = byId.get(tile.dataset.pid);
        const match = [p.title, p.projectId, ...(p.tags || []), tile.querySelector(".vid-meta").textContent]
          .join(" ").toLowerCase().includes(q);
        tile.hidden = !match;
        if (match) count++;
      }
      for (const group of groups) {
        const matches = group.querySelectorAll(".vid-tile:not([hidden])").length;
        group.hidden = !!q && !matches;
        group.open = !!q && !!matches;
      }
      el.querySelector("#vid-none").hidden = !q || count > 0;
      loadVisible();
    }
    search.addEventListener("input", applySearch);
    groups.forEach((group) => group.addEventListener("toggle", loadVisible));
    applySearch();
    el.querySelectorAll("[data-filter]").forEach((b) => b.addEventListener("click", () => { ctx.state.videoFilter = filter = b.dataset.filter; draw(); }));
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
      const p=all.find(x=>x.projectId===b.dataset.open);
      ctx.navigate(p.latestExport ? "watch" : "storyboard", p.projectId, true, {from:"videos",...(p.workState.key === "confirm" && filter !== 'draft' ? {mode:"confirm"} : {})});
    }));
    el.querySelectorAll("[data-like]").forEach((b) => b.addEventListener("click", () => {
      const p = all.find((x) => x.projectId === b.dataset.like);
      reuseProject(ctx,p);
    }));
    tiles.forEach((tile) => bindWork(tile, ctx, byId.get(tile.dataset.pid).workState, { from: "videos" }));
    followProduced(el,ctx);
    const forms=projectForms(ctx,async created=>{
      ctx.state.projectsCache=(await api.listProjects()).projects || [];
      if(created){filter="all";query="";}
      draw();
    });
    el.querySelector("#start-work").onclick=()=>ctx.navigate("inbox",null,true,{start:1});
    el.querySelector("#empty-work").onclick=()=>openNewProjectModal(ctx);
    el.querySelector("#manage-work").onclick=()=>ctx.navigate("projects",null,true,{view:"manage"});
    el.querySelectorAll("[data-copy-work]").forEach(b=>b.onclick=()=>forms.openCloneModal(all.find(p=>p.projectId===b.dataset.copyWork)));
    el.querySelectorAll("[data-meta-work]").forEach(b=>b.onclick=()=>forms.openMetaModal(all.find(p=>p.projectId===b.dataset.metaWork)));
    el.querySelectorAll("[data-download-work]").forEach(b=>b.onclick=()=>ctx.navigate("watch",b.dataset.downloadWork,true,{from:"videos",step:"delivery"}));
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
