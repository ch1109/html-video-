import { useStyle } from "./composer.js";
/**
 * 高级功能 · 风格与素材库（原「资产与基因库」）：风格画廊 / 镜头模板（场景配方）/ 我的素材与上传 / 参考片。
 * 工具箱 S15 起独立成页（#toolbox，见 toolbox.js）。
 */
import { api, escapeHtml, safeColorCss } from "./api.js";
import { uiIcon } from "./icons.js";
import { bindRecipeCards, renderRecipeCardsHtml } from "./recipetry.js";
import { bindRefStudy, renderRefStudyHtml } from "./refstudy.js";
import { openToolModal, openUseModal } from "./mediause.js";
import { openPromoteStyleModal, renderStyleDetail, styleLabel } from "./style-detail.js";

// 兼容 / 混用检查的结论（promote.py）；原值放悬停提示
const VERDICTS = { compatible: "可以直接用", adaptable: "能用，但要先补一次检查", rejected: "不能混用", conflict: "有冲突，不能这样借用" };
const LICENSE_NAMES = { "commercial-ok": "可商用", "reference-only": "仅供参考", restricted: "受限", forbidden: "禁止使用", unverified: "授权没核实" };

/** 素材卡标题：有中文说明就取第一句当名字，编号放悬停提示。 */
function mediaTitle(a) {
  const first = String(a.title || a.notes || "").split(/[（(，,。；;]/)[0].trim();
  return first && first.length <= 18 ? first : a.id;
}

export async function renderAssetsView(container, ctx) {
  container.innerHTML = `<div class="loading-state">正在加载风格、镜头模板和素材…</div>`;
  const [stylesRes0, recipesRes, mediaRes, refsRes, provRes] = await Promise.all([
    api.listStyles(),
    api.listRecipes(),
    api.listMedia({}),
    api.listReferences(),
    api.getProviders(ctx.state.activeProjectId || ""),
  ]);
  let styles = stylesRes0.styles || [];
  const showcases = stylesRes0.showcases || {};
  const styleSel = {}; // 风格 ID → 当前展开的版本 ref
  const recipes = recipesRes.recipes || [];
  let mediaList = mediaRes.assets || [];
  let expandedTerms = mediaRes.expandedTerms || [];
  const refs = refsRes.references || [];
  const examples = refsRes.examples || [];
  const providers = provRes.providers || [];

  // 其他页可以指定打开哪个子页签（如工具箱「去素材库」→ 我的素材），用一次就清掉
  let subTab = ["styles", "recipes", "media", "refs"].includes(ctx.state.assetsTab) ? ctx.state.assetsTab : "styles"; // styles | recipes | media | refs
  ctx.state.assetsTab = null;
  let mediaFilterType = "";
  let mediaQuery = "";
  let pendingFile = null;
  let mediaTimer = null;
  let mediaReqSeq = 0;

  async function refreshMedia() {
    clearTimeout(mediaTimer);
    const seq = ++mediaReqSeq;
    const res = await api.listMedia({ q: mediaQuery, type: mediaFilterType });
    if (seq !== mediaReqSeq) return;
    mediaList = res.assets || [];
    expandedTerms = res.expandedTerms || [];
    draw();
  }

  function openNewStyleCandidateModal() {
    // 默认给一个还没被占用的编号（取已有 STYLE-NNN 的最大值 + 1）
    const maxNo = Math.max(0, ...styles.map((st) => Number((String(st.id || "").match(/^STYLE-(\d+)$/) || [])[1] || 0)));
    const nextId = `STYLE-${String(maxNo + 1).padStart(3, "0")}`;
    const html = `
      <form id="new-style-form" class="u-stack">
        <div class="form-grid-2">
          <div class="field">
            <label class="field-label">风格编号 <span class="field-hint" title="不可与已批准的 L5 正式版重名">已自动取一个没用过的</span></label>
            <input class="input mono" name="styleId" required value="${nextId}" placeholder="${nextId}">
          </div>
          <div class="field">
            <label class="field-label">试用版本号</label>
            <input class="input mono" name="version" required value="0.1.0">
          </div>
        </div>
        <div class="field">
          <label class="field-label">风格名称和一句说明</label>
          <input class="input" name="note" required placeholder="例如：S5 暖纸编辑部 · 极简矢量曲线与杂志排版">
        </div>
        <div class="ns-live-preview" id="ns-live-preview" aria-label="实时配色预览">
          <div class="ns-preview-card" id="ns-preview-card">
            <div class="ns-preview-head">
              <span class="ns-preview-title" id="ns-preview-title">实时风格色板预览</span>
              <span class="ns-preview-accent mono" id="ns-preview-accent">强调色</span>
            </div>
            <div class="ns-preview-sub" id="ns-preview-sub">暖纸背景、卡片高面与文字对比实时联动</div>
          </div>
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label class="field-label">默认画幅</label>
            <select class="select" name="aspect">
              <option value="1920x1080" selected>16:9 横屏 (1920×1080)</option>
              <option value="1080x1920">9:16 竖屏 (1080×1920)</option>
            </select>
          </div>
          <div class="field">
            <label class="field-label">强调色（重点、高亮）</label>
            <div class="ns-color-row">
              <input type="color" class="ns-color-pick" data-color-for="accentColor" value="#C23B2B" aria-label="选取强调色">
              <input class="input mono" name="accentColor" value="#C23B2B">
            </div>
          </div>
        </div>
        <div class="form-grid-3">
          <div class="field">
            <label class="field-label">背景色</label>
            <div class="ns-color-row">
              <input type="color" class="ns-color-pick" data-color-for="bgColor" value="#F6F4EF" aria-label="选取背景色">
              <input class="input mono" name="bgColor" value="#F6F4EF">
            </div>
          </div>
          <div class="field">
            <label class="field-label">卡片色</label>
            <div class="ns-color-row">
              <input type="color" class="ns-color-pick" data-color-for="surfaceColor" value="#FFFFFF" aria-label="选取卡片色">
              <input class="input mono" name="surfaceColor" value="#FFFFFF">
            </div>
          </div>
          <div class="field">
            <label class="field-label">文字色</label>
            <div class="ns-color-row">
              <input type="color" class="ns-color-pick" data-color-for="inkColor" value="#18181B" aria-label="选取文字色">
              <input class="input mono" name="inkColor" value="#18181B">
            </div>
          </div>
        </div>
        <div id="ns-err" class="error-banner" hidden></div>
        <div class="as-modal-foot">
          <button type="button" class="btn btn-ghost" id="ns-cancel">取消</button>
          <button type="submit" class="btn btn-primary">新建试用版</button>
        </div>
      </form>
    `;
    ctx.openModal("新建风格（先作为试用版）", html);
    const form = document.getElementById("new-style-form");
    const errBox = document.getElementById("ns-err");
    const previewWrap = document.getElementById("ns-live-preview");
    const previewCard = document.getElementById("ns-preview-card");
    const previewAccent = document.getElementById("ns-preview-accent");
    const previewTitle = document.getElementById("ns-preview-title");
    const syncColorPreview = () => {
      const bg = safeColorCss(form.elements.bgColor?.value, "#F6F4EF");
      const surf = safeColorCss(form.elements.surfaceColor?.value, "#FFFFFF");
      const ink = safeColorCss(form.elements.inkColor?.value, "#18181B");
      const acc = safeColorCss(form.elements.accentColor?.value, "#C23B2B");
      if (previewWrap) previewWrap.style.background = bg;
      if (previewCard) {
        previewCard.style.background = surf;
        previewCard.style.color = ink;
      }
      if (previewAccent) previewAccent.style.background = acc;
      if (previewTitle) previewTitle.textContent = form.elements.note?.value.trim() || "实时风格色板预览";
    };
    form.querySelectorAll("[data-color-for]").forEach((picker) => {
      const target = form.elements[picker.dataset.colorFor];
      picker.addEventListener("input", () => {
        if (target) target.value = picker.value.toUpperCase();
        syncColorPreview();
      });
      target?.addEventListener("input", () => {
        if (/^#[0-9a-fA-F]{6}$/.test(target.value.trim())) picker.value = target.value.trim();
        syncColorPreview();
      });
    });
    form.elements.note?.addEventListener("input", syncColorPreview);
    syncColorPreview();
    document.getElementById("ns-cancel").addEventListener("click", () => ctx.closeModal());
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errBox.hidden = true;
      const fd = new FormData(form);
      const [w, h] = String(fd.get("aspect")).split("x").map(Number);
      try {
        const res = await api.createStyleCandidate({
          styleId: String(fd.get("styleId")).trim(),
          version: String(fd.get("version")).trim(),
          note: String(fd.get("note")).trim(),
          width: w,
          height: h,
          bgColor: String(fd.get("bgColor")).trim(),
          surfaceColor: String(fd.get("surfaceColor")).trim(),
          inkColor: String(fd.get("inkColor")).trim(),
          accentColor: String(fd.get("accentColor")).trim(),
        });
        const refreshed = await api.listStyles();
        styles = refreshed.styles || styles;
        ctx.closeModal();
        ctx.toast("新风格的试用版建好了，可以在新建视频时选用");
        draw();
      } catch (err) {
        errBox.textContent = err.message || "创建失败";
        errBox.hidden = false;
      }
    });
  }

  function openCompatModal(recipeId) {
    const html = `
      <div class="u-stack">
        <div class="field">
          <label class="field-label" title="变量兼容检查（AT-11）">选一个风格，看这个镜头模板能不能用在它上面</label>
          <div class="as-flex-row">
            <select class="select mono" id="cmp-style-sel">
              ${styles.map((s) => `<option value="${escapeHtml(s.ref)}">${escapeHtml(s.displayName || s.id)} ${escapeHtml(s.version)}（${s.locked ? "正式版" : "试用版"}）</option>`).join("")}
            </select>
            <button type="button" class="btn btn-primary btn-sm" id="cmp-run-btn">开始检查</button>
          </div>
        </div>
        <div id="cmp-result-box" class="panel panel-tight as-result-box">选好风格后点「开始检查」。</div>
      </div>
    `;
    ctx.openModal(`能不能用在别的风格上 · ${(recipes.find((r) => r.id === recipeId) || {}).title || recipeId}`, html);
    document.getElementById("cmp-run-btn").addEventListener("click", async () => {
      const targetStyle = document.getElementById("cmp-style-sel").value;
      const box = document.getElementById("cmp-result-box");
      box.textContent = "正在比对 CSS Token 变量…";
      try {
        const res = await api.checkCompat(recipeId, targetStyle);
        const m = res.metrics || {};
        box.innerHTML = `
          <div class="as-mb-6"><strong>结论：</strong><span title="${escapeHtml(m.verdict || res.status || "")}">${escapeHtml(VERDICTS[m.verdict] || m.verdict || res.status)}</span></div>
          <div>${escapeHtml(m.adaptationHint || "")}</div>
          ${(m.missingRequired || []).length ? `<div class="error-banner as-mt-8">缺失必需变量：${escapeHtml(m.missingRequired.join(", "))}</div>` : ""}
        `;
      } catch (err) {
        box.innerHTML = `<div class="error-banner">${escapeHtml(err.message)}</div>`;
      }
    });
  }

  function openMixModal() {
    const html = `
      <div class="u-stack">
        <div class="form-grid-3">
          <div class="field">
            <label class="field-label">主风格</label>
            <select class="select" id="mix-pri">${styles.map((s) => `<option value="${escapeHtml(s.ref)}">${escapeHtml(styleLabel(s))}</option>`).join("")}</select>
          </div>
          <div class="field">
            <label class="field-label">想借用的风格</label>
            <select class="select" id="mix-bor">${styles.map((s, idx) => `<option value="${escapeHtml(s.ref)}" ${idx === styles.length - 1 ? "selected" : ""}>${escapeHtml(styleLabel(s))}</option>`).join("")}</select>
          </div>
          <div class="field">
            <label class="field-label">借用哪方面</label>
            <select class="select" id="mix-asp">
              <option value="motion">动效</option>
              <option value="layout">版式</option>
              <option value="typography">字号层级</option>
              <option value="color">配色</option>
            </select>
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="mix-run-btn" title="AT-30">检查多个参考能不能混用</button>
        <div id="mix-result-box" class="panel panel-tight as-result-box">选好两个风格和借用哪方面，再点上面的按钮。</div>
      </div>
    `;
    ctx.openModal("检查多个参考能不能混用", html);
    document.getElementById("mix-run-btn").addEventListener("click", async () => {
      const box = document.getElementById("mix-result-box");
      try {
        const res = await api.checkMix(
          document.getElementById("mix-pri").value,
          document.getElementById("mix-bor").value,
          document.getElementById("mix-asp").value
        );
        const m = res.metrics || {};
        box.innerHTML = `
          <div><strong>结论：</strong><span title="${escapeHtml(m.verdict || res.status || "")}">${escapeHtml(VERDICTS[m.verdict] || m.verdict || res.status)}</span>（主风格${m.primaryLocked ? "是正式版" : "还是试用版"}）</div>
          ${(m.conflicts || []).length ? `<div class="error-banner as-mt-8">${escapeHtml(m.conflicts.join("；"))}</div>` : ""}
          ${(m.warnings || []).length ? `<div class="as-warn-line">${escapeHtml(m.warnings.join("；"))}</div>` : ""}
        `;
      } catch (err) {
        box.innerHTML = `<div class="error-banner">${escapeHtml(err.message)}</div>`;
      }
    });
  }

  /** S14-T3.2：同一风格 ID 的各版本合成一张卡；主视觉是一部用该风格做的成片，可直接跳到三个时刻。 */
  function renderStylesTab() {
    const groups = new Map();
    for (const s of styles) {
      if (s.plate) continue;
      if (!groups.has(s.id)) groups.set(s.id, []);
      groups.get(s.id).push(s);
    }
    const rank = (s) => (s.locked ? 1 : 0);
    return `
      <div class="style-cards">
        ${[...groups.entries()].map(([sid, vers]) => {
          vers.sort((a, b) => rank(b) - rank(a) || String(b.version).localeCompare(String(a.version), undefined, { numeric: true }));
          const main = vers.find((v) => v.locked) || vers[0];
          const cur = vers.find((v) => v.ref === styleSel[sid]) || main;
          const sc = showcases[sid];
          return `
            <article class="panel style-card" id="style-card-${escapeHtml(sid)}" tabindex="-1">
              <div class="style-hero">
                ${sc ? `
                  <video class="style-hero-video" data-style-video="${escapeHtml(sid)}" src="${escapeHtml(sc.videoUrl)}" muted playsinline preload="metadata" controls aria-label="${escapeHtml(sc.title)}"></video>
                  <div class="style-hero-cap">
                    <div class="style-hero-title">${escapeHtml(sc.title)} <span class="mono">${escapeHtml(sc.version || "")}</span></div>
                    <div class="style-moments" role="group" aria-label="跳到值得看的时刻">
                      ${(sc.moments || []).map((m) => `<button type="button" class="btn btn-xs" data-style-seek="${escapeHtml(sid)}" data-sec="${m.sec}">${escapeHtml(m.label)}</button>`).join("")}
                    </div>
                    <div class="style-hero-note">${escapeHtml(sc.momentsNote || "")}</div>
                  </div>` : `<div class="style-hero-empty">还没有用这个风格做完的成片</div>`}
              </div>
              <div class="style-body">
                <div class="style-head">
                  <div class="style-head-info">
                    <h3 class="section-title" title="${escapeHtml(sid)}">${escapeHtml(main.displayName || sid)}</h3>
                    <span class="style-main">主版本 ${escapeHtml(main.version)}${main.locked ? " · 正式版" : " · 试用版"}</span>
                  </div>
                  <div class="style-head-actions">
                    <div class="segmented style-vers" role="tablist" aria-label="${escapeHtml(sid)} 的版本">
                      ${vers.map((v) => `<button type="button" role="tab" aria-selected="${v.ref === cur.ref}" class="${v.ref === cur.ref ? "active" : ""}" data-style-ver="${escapeHtml(sid)}" data-ref="${escapeHtml(v.ref)}">${escapeHtml(v.version)}${v.locked ? "" : " 试用版"}</button>`).join("")}
                    </div>
                    <button class="btn btn-primary btn-sm" data-choose-style="${escapeHtml(cur.ref)}">用这个风格创作</button>
                  </div>
                </div>
                ${renderStyleDetail(cur)}
              </div>
            </article>`;
        }).join("")}
      </div>
      <div class="as-plates-foot">
        <span class="section-sub">30 款旧集锦版式已归入「创作灵感库」</span>
        <button type="button" class="btn btn-xs btn-ghost" id="btn-open-plates">前往浏览 →</button>
      </div>
    `;
  }

  function renderRecipesTab() {
    return renderRecipeCardsHtml(recipes, ctx.state.projectsCache || []);
  }

  function renderMediaTab() {
    return `
      <div class="u-stack-md">
        <!-- 搜索过滤 -->
        <div class="filter-bar as-filter-flush">
          <div class="as-toolbar-group">
            <input type="search" class="input filter-search" id="media-search-inp" placeholder="支持中文语义检索（如 暗房/合规/音效/空镜）…" value="${escapeHtml(mediaQuery)}">
            <div class="segmented" id="media-type-seg">
              ${[["", "全部"], ["video", "视频"], ["image", "图片"], ["sfx", "音效"], ["font", "字体"]].map(([v, l]) => `
                <button data-mtype="${v}" class="${mediaFilterType === v ? "active" : ""}">${l}</button>
              `).join("")}
            </div>
          </div>
          <span class="mono u-text-xs u-muted">共 ${mediaList.length} 项${expandedTerms.length > 1 ? ` · 语义扩展: ${escapeHtml(expandedTerms.slice(0, 4).join(", "))}` : ""}</span>
        </div>

        <section class="media-grid">
          ${mediaList.map((a) => {
            const m = a.meta || {};
            let previewCls = "media-preview";
            let previewEl = `<div class="mono">${escapeHtml(a.type)}</div>`;
            const subj = a.safeZones?.subject;
            const zoneOverlay = Array.isArray(subj) && subj.length === 4
              ? `<div class="subject-zone-box" title="主体保护区 safeZones.subject" style="left:${subj[0] * 100}%;top:${subj[1] * 100}%;width:${subj[2] * 100}%;height:${subj[3] * 100}%"></div>`
              : "";
            if (a.type === "video" && a.url) {
              previewEl = `<video src="${escapeHtml(a.url)}" poster="${escapeHtml(a.thumbUrl || "")}" controls preload="none"></video>${zoneOverlay}`;
            } else if (a.type === "image" && (a.thumbUrl || a.url)) {
              previewEl = `<img src="${escapeHtml(a.thumbUrl || a.url)}" alt="${escapeHtml(a.id)}" loading="lazy">${zoneOverlay}`;
            } else if (a.type === "sfx" && a.url) {
              previewCls = "media-preview is-audio";
              const durLabel = m.durationSec ? `${Number(m.durationSec).toFixed(1)}s` : "0.0s";
              previewEl = `
                <div class="sfx-player" data-sfx-player>
                  <button type="button" class="sfx-play-btn" data-sfx-toggle aria-label="试听 ${escapeHtml(mediaTitle(a))}">${uiIcon("play", { size: 14 })}</button>
                  <div class="sfx-track" data-sfx-track role="slider" tabindex="0" aria-label="试听进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                    <div class="sfx-fill" data-sfx-fill></div>
                  </div>
                  <span class="sfx-dur mono" data-sfx-time>${escapeHtml(durLabel)}</span>
                  <audio src="${escapeHtml(a.url)}" preload="metadata" class="u-hidden" data-sfx-audio></audio>
                </div>
              `;
            } else if (a.type === "font") {
              previewCls = "media-preview is-font";
              const isHeavy = /black|bold|700|900/i.test(String(a.id) + String(a.path));
              previewEl = `
                <div class="font-specimen-glyph${isHeavy ? " is-heavy" : ""}">永 · AaBb 120+</div>
                <div class="font-specimen-sub mono">Noto Sans SC · ${isHeavy ? "重字重展示" : "常规 400"}</div>
              `;
            }
            const cleanNotes = a.notes ? String(a.notes).replace(/[，,]?\s*provider:\S+/g, "").replace(/（\s*）/g, "").trim() : "";
            const titleText = mediaTitle(a);
            const showNotes = cleanNotes && cleanNotes !== titleText;
            return `
              <article class="media-card">
                <div class="${previewCls}">${previewEl}</div>
                <div class="media-body">
                  <div class="as-media-head">
                    <strong class="as-media-name" title="${escapeHtml(a.id)}">${escapeHtml(titleText)}</strong>
                    <span class="tag" title="${escapeHtml(a.license)}">${escapeHtml(LICENSE_NAMES[a.license] || a.license)}</span>
                  </div>
                  <div class="mono as-media-meta">
                    <span>${[m.width ? (m.width < m.height ? "竖" : m.width > m.height ? "横" : "方") + ` ${m.width}×${m.height}` : "", m.durationSec ? `${Number(m.durationSec).toFixed(m.durationSec < 10 ? 1 : 0)} 秒` : ""].filter(Boolean).join(" · ")}</span>
                    <button class="btn btn-xs btn-ghost" data-copy-path="${escapeHtml(a.path || "")}" title="复制素材位置，发给 Agent 时用">复制位置</button>
                  </div>
                  ${showNotes ? `<div class="u-text-xs u-ink-2" title="${escapeHtml(cleanNotes)}">${escapeHtml(cleanNotes)}</div>` : ""}
                  <div class="tag-row">${(a.tags || []).map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}</div>
                  ${["image", "video"].includes(a.type) ? `
                    <div class="mu-actions">
                      ${a.license === "commercial-ok"
                        ? `<button class="btn btn-xs btn-primary" data-media-use="${escapeHtml(a.id)}">加入本镜</button>`
                        : `<span class="mu-why" title="只有可商用的素材能进成片">${escapeHtml(LICENSE_NAMES[a.license] || a.license)}：不能进成片</span>`}
                      <button class="btn btn-xs" data-media-tool="matte" data-asset="${escapeHtml(a.id)}">去背景</button>
                      <button class="btn btn-xs" data-media-tool="upscale" data-asset="${escapeHtml(a.id)}">放大</button>
                    </div>` : ""}
                </div>
              </article>`;
          }).join("") || `<div class="empty-state">${mediaQuery.trim() ? `未找到匹配「${escapeHtml(mediaQuery.trim())}」的素材，请换个关键词或切换类型筛选。` : "无匹配素材。"}</div>`}
        </section>
        <details class="mu-fold" ${pendingFile ? "open" : ""}>
          <summary>上传新素材</summary>
        <!-- 拖拽上传入库区 -->
        <section class="dropzone" id="media-dropzone">
          <div class="as-dropzone-head">
            <div>
              <h3 class="section-title">把文件拖到这里，或选择本地文件</h3>
              <div class="section-sub">视频、图片、音频都可以（MP4 / MOV / PNG / JPG / WEBP / WAV / MP3）。会自动读出尺寸和时长、生成缩略图。</div>
            </div>
            <label class="btn btn-primary btn-sm u-cursor-pointer">
              选择本地文件
              <input type="file" id="media-file-input" hidden accept=".mp4,.mov,.mkv,.webm,.png,.jpg,.jpeg,.webp,.wav,.mp3,.m4a,.aac">
            </label>
          </div>

          <form id="media-upload-form" class="as-upload-form"${pendingFile ? "" : " hidden"}>
            <div class="form-grid-3 as-mb-10">
              <div class="field">
                <label class="field-label">已选文件</label>
                <input class="input mono" id="up-filename" readonly value="${escapeHtml(pendingFile?.name || "")}">
              </div>
              <div class="field">
                <label class="field-label">素材编号（不能重复）</label>
                <input class="input mono" name="assetId" required value="${escapeHtml(pendingFile ? `AST-${pendingFile.name.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_-]/g, "-").toUpperCase()}` : "")}">
              </div>
              <div class="field">
                <label class="field-label">能不能商用</label>
                <select class="select" name="license">
                  <option value="commercial-ok">可商用</option>
                  <option value="reference-only">仅供参考（不进成片）</option>
                  <option value="restricted">受限（不进成片）</option>
                </select>
              </div>
            </div>
            <div class="form-grid-3 as-mb-10">
              <div class="field">
                <label class="field-label">标签（用逗号隔开）</label>
                <input class="input" name="tags" placeholder="broll, macro, darkroom">
              </div>
              <div class="field">
                <label class="field-label">统一成每秒几帧（可不填）</label>
                <input class="input mono" name="cfrFps" type="number" step="1" placeholder="手机录的视频建议填 30">
              </div>
              <div class="field">
                <label class="field-label">备注说明</label>
                <input class="input" name="notes" placeholder="用途或拍摄来源">
              </div>
            </div>
            <div class="as-form-actions">
              <button type="button" class="btn btn-ghost btn-sm" id="up-cancel">取消</button>
              <button type="submit" class="btn btn-primary btn-sm">检查并放进素材库</button>
            </div>
          </form>
        </section>

        </details>
        <details class="panel panel-tight mu-fold">
          <summary>素材来源（${providers.filter((pv) => pv.state === "ready").length} 条可用 / ${providers.length} 条）</summary>
        <!-- 统一供应链路线真实状态 (asset_acquire) -->
        <section>
          <div class="section-head as-head-tight">
            <h3 class="section-title">多源供应路线真实状态（asset_acquire）</h3>
            <span class="section-sub">无授权或无密钥路线严格保持阻塞，绝不假冒就绪</span>
          </div>
          <div class="as-pill-wrap">
            ${providers.map((pv) => `
              <div class="status-pill" title="${escapeHtml(pv.detail)}">
                <span class="status-dot ${pv.state === "ready" ? "dot-pass" : "dot-fail"}"></span>
                <strong>${escapeHtml(pv.label)}</strong>
                <span class="mono u-muted">${escapeHtml(pv.detail)}</span>
              </div>
            `).join("")}
          </div>
        </section>

        </details>
      </div>
    `;
  }

  function renderRefsTab() {
    return renderRefStudyHtml(refs, examples);
  }

  function draw() {
    let inner = "";
    if (subTab === "styles") inner = renderStylesTab();
    else if (subTab === "recipes") inner = renderRecipesTab();
    else if (subTab === "media") inner = renderMediaTab();
    else inner = renderRefsTab();

    container.innerHTML = `
      <div class="filter-bar">
        <div class="segmented" id="ast-subtabs">
          <button data-tab="styles" class="${subTab === "styles" ? "active" : ""}">风格 (${styles.filter((x) => !x.plate).length})</button>
          <button data-tab="recipes" class="${subTab === "recipes" ? "active" : ""}" title="原「场景配方」">镜头模板 (${recipes.length})</button>
          <button data-tab="media" class="${subTab === "media" ? "active" : ""}" title="原「私有素材与上传」">我的素材 (${mediaList.length})</button>
          <button data-tab="refs" class="${subTab === "refs" ? "active" : ""}" title="原「参考与范例」">参考片 (${examples.length})</button>
        </div>
        ${subTab === "styles" ? `
          <div class="as-flex-row">
            <button class="btn btn-sm" id="btn-mix-check" title="AT-30">检查多个参考能不能混用</button>
            <button class="btn btn-sm btn-primary" id="btn-new-style-cand">+ 新建风格</button>
          </div>` : ""}
      </div>
      ${inner}
    `;

    container.querySelectorAll("[data-choose-style]").forEach(b=>b.onclick=()=>useStyle(ctx,styles.find(s=>s.ref===b.dataset.chooseStyle)));
    container.querySelector("#btn-open-plates")?.addEventListener("click", () => ctx.navigate("looks", null, true, { plates: 1 }));
    if (subTab === "recipes") bindRecipeCards(container, ctx, recipes);
    if (subTab === "refs") bindRefStudy(container, ctx, refs, examples);
    container.querySelectorAll("[data-media-use]").forEach((b) => b.addEventListener("click", () => {
      const a = mediaList.find((x) => x.id === b.dataset.mediaUse);
      if (a) openUseModal(ctx, a, recipes);
    }));
    container.querySelectorAll("[data-media-tool]").forEach((b) => b.addEventListener("click", () => {
      const a = mediaList.find((x) => x.id === b.dataset.asset);
      if (a) openToolModal(ctx, a, recipes, b.dataset.mediaTool);
    }));
    container.querySelector("#btn-mix-check")?.addEventListener("click", openMixModal);
    container.querySelector("#btn-new-style-cand")?.addEventListener("click", openNewStyleCandidateModal);
    container.querySelectorAll("[data-promote-style]").forEach((el) => {
      el.addEventListener("click", () => {
        const st = styles.find((x) => x.ref === el.dataset.promoteStyle);
        if (st) openPromoteStyleModal(ctx, st, (list) => { if (list.length) styles = list; draw(); });
      });
    });
    container.querySelectorAll("[data-recipe-compat]").forEach((el) => {
      el.addEventListener("click", () => openCompatModal(el.dataset.recipeCompat));
    });

    container.querySelectorAll("#ast-subtabs button").forEach((btn) => {
      btn.addEventListener("click", () => {
        subTab = btn.dataset.tab;
        const target=["refs","media"].includes(subTab) ? "media" : "assets";
        if(ctx.state.route!==target) return ctx.navigate(target,null,true,{tab:subTab});
        history.replaceState(null,"",`#${target}?tab=${subTab}`);
        draw();
      });
    });

    container.querySelectorAll("[data-style-ver]").forEach((el) => {
      el.addEventListener("click", () => {
        styleSel[el.dataset.styleVer] = el.dataset.ref;
        draw();
      });
    });
    container.querySelectorAll("[data-style-seek]").forEach((el) => {
      el.addEventListener("click", () => {
        const v = container.querySelector(`[data-style-video="${el.dataset.styleSeek}"]`);
        if (!v) return;
        v.currentTime = Number(el.dataset.sec);
        v.play().catch(() => {});
      });
    });
    container.querySelectorAll("[data-copy-hex]").forEach((el) => {
      el.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(el.dataset.copyHex);
          ctx.toast(`已复制色值 ${el.dataset.copyHex}`);
        } catch {
          ctx.toast(el.dataset.copyHex);
        }
      });
    });

    container.querySelectorAll("[data-recipe-detail]").forEach((el) => {
      el.addEventListener("click", () => {
        const r = recipes.find((x) => x.id === el.dataset.recipeDetail);
        if (!r) return;
        ctx.openModal(`镜头模板 · ${r.title || r.id}`, `
          <div class="u-stack">
            <div class="u-text-xs u-ink-2" title="${escapeHtml((r.compatibleStyles || []).join(", "))}">适用风格：${escapeHtml((r.compatibleStyles || []).map((ref) => (styles.find((x) => x.id === String(ref).split("@")[0]) || {}).displayName || ref).join("、") || "不限")}</div>
            <div>
              <div class="field-label" title="paramsSchema">可以填的参数</div>
              <pre class="mono as-code-pre">${escapeHtml(JSON.stringify(r.paramsSchema, null, 2))}</pre>
            </div>
            <div>
              <div class="field-label" title="examples/short.json">填好的样例</div>
              <pre class="mono as-code-pre as-code-pre--sm">${escapeHtml(JSON.stringify(r.examples?.short || {}, null, 2))}</pre>
            </div>
          </div>
        `);
      });
    });

    if (subTab === "media") {
      const dz = container.querySelector("#media-dropzone");
      const fileInput = container.querySelector("#media-file-input");
      const upForm = container.querySelector("#media-upload-form");

      dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("is-dragover"); });
      dz.addEventListener("dragleave", () => dz.classList.remove("is-dragover"));
      dz.addEventListener("drop", (e) => {
        e.preventDefault();
        dz.classList.remove("is-dragover");
        const f = e.dataTransfer?.files?.[0];
        if (f) {
          pendingFile = f;
          draw();
        }
      });

      fileInput.addEventListener("change", (e) => {
        const f = e.target.files?.[0];
        if (f) {
          pendingFile = f;
          draw();
        }
      });

      container.querySelector("#up-cancel")?.addEventListener("click", () => {
        pendingFile = null;
        draw();
      });

      upForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!pendingFile) return;
        const submitBtn = upForm.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;
        const fd = new FormData(upForm);
        fd.append("file", pendingFile);
        try {
          const out = await api.uploadMedia(fd);
          ctx.toast(`素材 ${out.asset?.id || ""} 已校验入库并刷新目录`);
          pendingFile = null;
          await refreshMedia();
        } catch (err) {
          if (submitBtn) submitBtn.disabled = false;
          ctx.toast(err.message || "入库失败", true);
        }
      });

      const ms = container.querySelector("#media-search-inp");
      if (ms) {
        let mediaComposing = false;
        const runMediaSearch = async (val) => {
          mediaQuery = val;
          const seq = ++mediaReqSeq;
          try {
            const res = await api.listMedia({ q: mediaQuery, type: mediaFilterType });
            if (seq !== mediaReqSeq || subTab !== "media") return;
            // 同步更新渲染数据源，避免对只读初始响应重新赋值导致 TypeError
            mediaList = res.assets || [];
            expandedTerms = res.expandedTerms || [];
            const curInp = container.querySelector("#media-search-inp");
            const hadFocus = document.activeElement === curInp;
            const pos = curInp?.selectionStart ?? mediaQuery.length;
            draw();
            if (hadFocus) {
              const again = container.querySelector("#media-search-inp");
              again?.focus();
              try {
                again?.setSelectionRange(pos, pos);
              } catch {
                // 部分浏览器不支持对 search 输入框设置光标区间，忽略即可
              }
            }
          } catch (err) {
            if (seq !== mediaReqSeq) return;
            ctx.toast(err.message || "素材搜索失败", true);
          }
        };
        ms.addEventListener("compositionstart", () => { mediaComposing = true; });
        ms.addEventListener("compositionend", (e) => {
          mediaComposing = false;
          clearTimeout(mediaTimer);
          runMediaSearch(e.target.value);
        });
        ms.addEventListener("input", (e) => {
          if (mediaComposing) return;
          const val = e.target.value;
          clearTimeout(mediaTimer);
          mediaTimer = setTimeout(() => runMediaSearch(val), 220);
        });
      }

      container.querySelectorAll("[data-copy-path]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const p = btn.dataset.copyPath;
          try {
            await navigator.clipboard.writeText(p);
            ctx.toast("已复制素材位置，可以发给 Agent");
          } catch {
            ctx.toast(p);
          }
        });
      });

      container.querySelectorAll("[data-sfx-player]").forEach((box) => {
        const audio = box.querySelector("[data-sfx-audio]");
        const btn = box.querySelector("[data-sfx-toggle]");
        const track = box.querySelector("[data-sfx-track]");
        const fill = box.querySelector("[data-sfx-fill]");
        const timeEl = box.querySelector("[data-sfx-time]");
        if (!audio || !btn) return;
        const setPlayingUI = (playing) => {
          btn.classList.toggle("is-playing", playing);
          btn.innerHTML = uiIcon(playing ? "pause" : "play", { size: 14 });
        };
        const syncSfx = () => {
          const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
          const pct = dur ? Math.min(100, (audio.currentTime / dur) * 100) : 0;
          if (fill) fill.style.width = `${pct.toFixed(1)}%`;
          track?.setAttribute("aria-valuenow", String(Math.round(pct)));
          if (timeEl && dur) timeEl.textContent = audio.paused && audio.currentTime === 0 ? `${dur.toFixed(1)}s` : `${audio.currentTime.toFixed(1)}s`;
        };
        audio.addEventListener("loadedmetadata", syncSfx);
        audio.addEventListener("timeupdate", syncSfx);
        audio.addEventListener("play", () => setPlayingUI(true));
        audio.addEventListener("pause", () => setPlayingUI(false));
        audio.addEventListener("ended", () => {
          audio.currentTime = 0;
          setPlayingUI(false);
          syncSfx();
        });
        btn.addEventListener("click", () => {
          if (audio.paused) {
            container.querySelectorAll("[data-sfx-audio]").forEach((other) => { if (other !== audio) other.pause(); });
            audio.play().catch(() => {});
          } else {
            audio.pause();
          }
        });
        track?.addEventListener("click", (e) => {
          if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
          const r = track.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
          audio.currentTime = ratio * audio.duration;
          syncSfx();
        });
      });

      container.querySelectorAll("#media-type-seg button").forEach((btn) => {
        btn.addEventListener("click", async () => {
          mediaFilterType = btn.dataset.mtype;
          await refreshMedia();
        });
      });
    }
  }

  // 从首页标杆卡「参考它的风格」进来：定位到该风格那一版，并滚到它的卡片
  const styleIntent = ctx.state.styleIntent;
  ctx.state.styleIntent = null;
  const intentSid = styleIntent?.id || String(styleIntent?.ref || "").split("@")[0];
  // 旧集锦已搬到「创作灵感库」，旧入口直接带过去
  if (styles.some((x) => x.plate && x.id === intentSid)) return ctx.navigate("looks", null, true, { plates: intentSid });
  if (styleIntent?.ref && styles.some((x) => x.ref === styleIntent.ref)) styleSel[intentSid] = styleIntent.ref;
  draw();
  if (intentSid) {
    const card = container.querySelector(`#style-card-${CSS.escape(intentSid)}`);
    card?.scrollIntoView({ block: "start" });
    card?.focus({ preventScroll: true });
  }
}
