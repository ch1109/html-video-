import { projectForms, openNewProjectModal } from "./projects.js";
import { reuseProject } from "./composer.js";
/**
 * 我的作品：真实画幅画廊（横屏 16:9 三列 / 竖屏 9:16 四列），零黑边、零黑砖、悬停 Ghost 轻量操作。
 * 系统自带样片与归档作品折叠在底部。
 */
import { api, escapeHtml } from "./api.js";
import { uiIcon } from "./icons.js";
import { bindWork, isBench, isSampleTagged, userText, workThumb } from "./ui.js";
import { aspectName, durText, editNote, styleName, ver, workTone } from "./words.js";

const FILTERS = [
  ["all", "全部", () => true],
  ["todo", "等我", (p) => p.workState.actor === "user"],
  ["making", "制作中", (p) => ["agent", "machine"].includes(p.workState.actor)],
  ["done", "已验收", (p) => p.workState.key === "approved"],
];

function isPortrait(p) {
  const d = p?.delivery || {};
  return Number(d.height || 0) > Number(d.width || 0);
}

function dotToneClass(ws) {
  const tone = workTone(ws);
  if (tone === "done") return "dot-pass";
  if (tone === "review" || tone === "stuck") return "dot-urgent";
  return "dot-warn";
}

function tile(p, styles, { sample = false, shelved = false } = {}) {
  const d = p.delivery || {};
  const portrait = isPortrait(p);
  const frameCls = portrait ? "is-9x16" : "is-16x9";
  const latest = p.latestExport;
  const searchMeta = [aspectName(d.width, d.height), styleName(p.styleRef, styles)].filter(Boolean).join(" · ");
  const dur = p.durationSec ? durText(p.durationSec) : "";
  const open = `<button type="button" data-open="${escapeHtml(p.projectId)}">打开作品</button>`;
  const edit = `<a href="/assets/editor/index.html?project=${encodeURIComponent(p.projectId)}">剪辑台</a>`;
  const more = (items) => `<details class="more-menu"><summary class="vid-more-btn" aria-label="《${escapeHtml(p.title || "")}》的更多操作">⋯</summary><div class="more-pop">${items}</div></details>`;
  const primaryLabel = p.workState?.primary?.label || "查看";

  const ghostPrimary = shelved
    ? `<button class="ghost-btn" type="button" data-archive="${escapeHtml(p.projectId)}">放回作品</button>`
    : sample
      ? `<button class="ghost-btn" type="button" data-like="${escapeHtml(p.projectId)}">沿用风格</button>`
      : p.workState?.primary
        ? `<button class="ghost-btn" type="button" data-work>${escapeHtml(primaryLabel)}</button>`
        : `<button class="ghost-btn" type="button" data-open="${escapeHtml(p.projectId)}">打开作品</button>`;

  const moreItems = shelved
    ? open
    : sample
      ? open + edit
      : `${open}${edit}
          <button type="button" data-like="${escapeHtml(p.projectId)}">沿用风格做新视频</button>
          <button type="button" data-copy-work="${escapeHtml(p.projectId)}">复制一份</button>
          <button type="button" data-meta-work="${escapeHtml(p.projectId)}">标签和备注</button>
          ${p.workState.key === "approved" && latest ? `<button type="button" data-download-work="${escapeHtml(p.projectId)}">下载交付文件</button>` : ""}
          <button type="button" data-rename="${escapeHtml(p.projectId)}">改名</button>
          <button type="button" data-archive="${escapeHtml(p.projectId)}">${p.archived ? "放回我的视频" : "收起来（归档）"}</button>`;

  return `
    <article class="vid-tile work-card" data-pid="${escapeHtml(p.projectId)}" data-ratio="${portrait ? "9:16" : "16:9"}">
      <div class="vid-open vid-thumb work-frame ${frameCls}" data-open="${escapeHtml(p.projectId)}" role="button" tabindex="0" aria-label="打开作品《${escapeHtml(p.title || p.projectId)}》">
        ${workThumb(p, { t: 4, lazy: true })}
        <span class="work-dur mono" data-dur${dur ? "" : " hidden"}>${escapeHtml(dur)}</span>
        <div class="work-ghost">
          <div class="ghost-acts">
            ${ghostPrimary}
            ${!shelved ? `<a class="ghost-btn subtle" href="/assets/editor/index.html?project=${encodeURIComponent(p.projectId)}">剪辑台</a>` : ""}
          </div>
        </div>
      </div>
      <div class="vid-body work-caption">
        <div class="work-caption-top">
          <h3 class="vid-title work-name" data-open="${escapeHtml(p.projectId)}">${userText(p.title || p.projectId)}</h3>
          ${more(moreItems)}
        </div>
        <p class="vid-meta work-meta" data-search-meta="${escapeHtml(searchMeta)}">
          <span class="work-state">
            ${!sample && !shelved ? `<span class="dot ${dotToneClass(p.workState)}" aria-hidden="true"></span><span>${escapeHtml(p.workState.label)}</span>` : `<span>${escapeHtml(searchMeta)}</span>`}
          </span>
          <span class="work-ver mono">${latest ? `${escapeHtml(ver(latest.version))}${escapeHtml(editNote(latest))}` : escapeHtml(aspectName(d.width, d.height))}</span>
        </p>
      </div>
    </article>`;
}

function renderGroupedGallery(items, styles, opts = {}) {
  if (!items.length) return `<div class="empty-note">这个分类下没有视频。</div>`;
  const wide = items.filter((p) => !isPortrait(p));
  const tall = items.filter((p) => isPortrait(p));
  const multi = wide.length > 0 && tall.length > 0;
  return `
    ${wide.length ? `
      <section class="gallery-section" data-ratio-group="16:9">
        ${multi ? `<div class="gallery-sec-head"><span class="gallery-sec-title">横屏作品 <span class="ratio-tag">16:9</span></span><span class="section-hint tnum">${wide.length} 部</span></div>` : ""}
        <div class="grid-landscape">${wide.map((p) => tile(p, styles, opts)).join("")}</div>
      </section>` : ""}
    ${tall.length ? `
      <section class="gallery-section" data-ratio-group="9:16">
        ${multi ? `<div class="gallery-sec-head"><span class="gallery-sec-title">竖屏作品 <span class="ratio-tag">9:16</span></span><span class="section-hint tnum">${tall.length} 部</span></div>` : ""}
        <div class="grid-portrait">${tall.map((p) => tile(p, styles, opts)).join("")}</div>
      </section>` : ""}`;
}

export async function renderVideosView(el, ctx) {
  const seq = ctx.renderSeq;
  const stylesRes = await api.listStyles().catch(() => ({ styles: [] }));
  const styles = stylesRes.styles || [];
  let filter = ctx.state.videoFilter || "all";
  let ratio = ctx.state.videoRatio || "all";
  let query = ctx.state.videoQuery || "";

  function draw() {
    if (ctx.renderSeq !== seq) return;
    const all = ctx.state.projectsCache || [];
    const mine = all.filter((p) => !isBench(p));
    const samples = all.filter((p) => isSampleTagged(p) && p.latestExport);
    const shelved = all.filter((p) => p.archived && !isSampleTagged(p));
    const fn = (FILTERS.find(([k]) => k === filter) || FILTERS[0])[2];
    const ratioMatch = (p) => ratio === "all" || (ratio === "9:16" ? isPortrait(p) : !isPortrait(p));
    const shown = mine.filter((p) => fn(p) && ratioMatch(p));

    el.innerHTML = `
      <div class="page-wide videos-gallery-page">
        <header class="page-head">
          <div class="page-head-left">
            <h2 class="page-h">我的作品</h2>
            <span class="page-sub tnum">${mine.length} 部作品 · 真实画幅陈列</span>
          </div>
          <div class="page-head-right">
            <button class="btn btn-primary btn-sm" id="start-work">${uiIcon("plus", { size: 14 })}<span>创作视频</span></button>
            <details class="more-menu"><summary class="btn btn-sm btn-ghost" aria-label="更多">⋯</summary><div class="more-pop"><button type="button" id="empty-work">新建空白项目</button><button type="button" id="manage-work">批量管理与分析</button></div></details>
          </div>
        </header>

        <div class="toolbar-row">
          <div class="filter-tabs" role="group" aria-label="按状态筛选">
            ${FILTERS.map(([k, name, f]) => `<button type="button" class="tab-btn ${filter === k ? "active" : ""}" aria-pressed="${filter === k}" data-filter="${k}"><span>${name}</span><span class="tab-num">${mine.filter(f).length}</span></button>`).join("")}
          </div>
          <div class="toolbar-right">
            <div class="seg-ratio" role="group" aria-label="按画幅筛选">
              ${[["all", "全部画幅"], ["16:9", "横屏 16:9"], ["9:16", "竖屏 9:16"]].map(([k, lbl]) => `<button type="button" class="${ratio === k ? "active" : ""}" data-ratio-filter="${k}">${lbl}</button>`).join("")}
            </div>
            <div class="search-box">
              ${uiIcon("search", { size: 14 })}
              <input type="search" class="vid-search-input" id="vid-search" aria-label="搜索视频" placeholder="搜索片名、风格或标签…" value="${escapeHtml(query)}">
            </div>
          </div>
        </div>

        <div class="vid-grid vid-gallery-host">${renderGroupedGallery(shown, styles)}</div>
        <p class="empty-note" role="status" id="vid-none" hidden>没找到匹配的视频，试试其他关键词或切换分类。</p>

        ${samples.length ? `<details class="samples">
          <summary><span class="sec-h-inline">样片与测试</span> <small>系统自带的标杆片和开发测试片（${samples.length} 个），可以当作风格参考</small></summary>
          <div class="vid-gallery-sub">${renderGroupedGallery(samples, styles, { sample: true })}</div>
        </details>` : ""}
        ${shelved.length ? `<details class="samples">
          <summary><span class="sec-h-inline">收起来的视频</span> <small>你归档的视频（${shelved.length} 个），随时可以放回</small></summary>
          <div class="vid-gallery-sub">${renderGroupedGallery(shelved, styles, { shelved: true })}</div>
        </details>` : ""}
      </div>`;

    const search = el.querySelector("#vid-search");
    const tiles = [...el.querySelectorAll(".vid-tile")];
    const byId = new Map(all.map((p) => [p.projectId, p]));
    const groups = [...el.querySelectorAll(".samples")];
    const ratioSections = [...el.querySelectorAll(".gallery-section")];

    function loadVisible() {
      for (const t of tiles) {
        if (t.hidden || t.closest("details:not([open])")) continue;
        const v = t.querySelector("video[data-src]");
        if (!v) continue;
        v.src = v.dataset.src;
        delete v.dataset.src;
      }
    }
    function applySearch() {
      ctx.state.videoQuery = query = search.value;
      const q = query.trim().toLowerCase();
      let count = 0;
      for (const t of tiles) {
        const p = byId.get(t.dataset.pid);
        const metaTxt = t.querySelector(".vid-meta")?.dataset.searchMeta || "";
        const match = [p?.title, p?.projectId, ...(p?.tags || []), metaTxt, t.querySelector(".vid-meta")?.textContent]
          .join(" ").toLowerCase().includes(q);
        t.hidden = !match;
        if (match) count++;
      }
      for (const sec of ratioSections) {
        sec.hidden = !sec.querySelector(".vid-tile:not([hidden])");
      }
      for (const group of groups) {
        const matches = group.querySelectorAll(".vid-tile:not([hidden])").length;
        group.hidden = !!q && !matches;
        group.open = !!q && !!matches;
      }
      const noMatch = Boolean(q) && count === 0;
      el.querySelector("#vid-none").hidden = !noMatch;
      const gridEmpty = el.querySelector(".vid-grid > .empty-note");
      if (gridEmpty) gridEmpty.hidden = noMatch;
      loadVisible();
    }
    search.addEventListener("input", applySearch);
    groups.forEach((group) => group.addEventListener("toggle", loadVisible));
    applySearch();

    el.querySelectorAll("[data-filter]").forEach((b) => b.addEventListener("click", () => {
      ctx.state.videoFilter = filter = b.dataset.filter;
      draw();
    }));
    el.querySelectorAll("[data-ratio-filter]").forEach((b) => b.addEventListener("click", () => {
      ctx.state.videoRatio = ratio = b.dataset.ratioFilter;
      draw();
    }));

    // 时长取封面视频的元数据（项目列表里没有时长字段）
    el.querySelectorAll(".vid-tile").forEach((t) => {
      const v = t.querySelector(".vid-thumb video");
      const slot = t.querySelector("[data-dur]");
      if (!v || !slot) return;
      const fill = () => {
        const d = durText(v.duration);
        if (d) {
          slot.textContent = d;
          slot.hidden = false;
        }
      };
      if (v.readyState >= 1) fill();
      else v.addEventListener("loadedmetadata", fill, { once: true });
    });

    el.querySelectorAll("[data-open]").forEach((b) => {
      const openWork = () => {
        const p = all.find((x) => x.projectId === b.dataset.open);
        if (!p) return;
        ctx.navigate(p.latestExport ? "watch" : "storyboard", p.projectId, true, { from: "videos", ...(p.workState.key === "confirm" ? { mode: "confirm" } : {}) });
      };
      b.addEventListener("click", (e) => {
        if (e.target.closest(".work-ghost a, .work-ghost button")) return;
        openWork();
      });
      // 为非语义容器补齐 Enter / Space 键盘打开支持，且不拦截内部操作按钮与链接
      if (b.tagName !== "BUTTON" && b.tagName !== "A") {
        b.addEventListener("keydown", (e) => {
          if (e.target !== b) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openWork();
          }
        });
      }
    });
    el.querySelectorAll("[data-like]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      const p = all.find((x) => x.projectId === b.dataset.like);
      reuseProject(ctx, p);
    }));
    tiles.forEach((t) => {
      const p = byId.get(t.dataset.pid);
      if (!p) return;
      bindWork(t, ctx, p.workState, { from: "videos" });
      const wb = t.querySelector("[data-work]");
      if (wb) {
        const orig = wb.onclick;
        wb.onclick = (e) => { e.stopPropagation(); orig?.(e); };
      }
    });

    const forms = projectForms(ctx, async (created) => {
      ctx.state.projectsCache = (await api.listProjects()).projects || [];
      if (created) { filter = "all"; ratio = "all"; query = ""; }
      draw();
    });
    el.querySelector("#start-work").onclick = () => ctx.navigate("inbox", null, true, { start: 1 });
    el.querySelector("#empty-work").onclick = () => openNewProjectModal(ctx);
    el.querySelector("#manage-work").onclick = () => ctx.navigate("projects", null, true, { view: "manage" });
    el.querySelectorAll("[data-copy-work]").forEach((b) => b.onclick = () => forms.openCloneModal(all.find((p) => p.projectId === b.dataset.copyWork)));
    el.querySelectorAll("[data-meta-work]").forEach((b) => b.onclick = () => forms.openMetaModal(all.find((p) => p.projectId === b.dataset.metaWork)));
    el.querySelectorAll("[data-download-work]").forEach((b) => b.onclick = () => ctx.navigate("watch", b.dataset.downloadWork, true, { from: "videos", step: "delivery" }));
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
    el.querySelectorAll("[data-archive]").forEach((b) => b.addEventListener("click", async (e) => {
      e.stopPropagation();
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
