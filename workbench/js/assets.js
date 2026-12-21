import { useStyle } from "./composer.js";
/**
 * 高级功能 · 风格与素材库（原「资产与基因库」）：风格画廊 / 镜头模板（场景配方）/ 我的素材与上传 / 参考片。
 * 工具箱 S15 起独立成页（#toolbox，见 toolbox.js）。
 */
import { api, escapeHtml, safeColorCss } from "./api.js";
import { bindRecipeCards, renderRecipeCardsHtml } from "./recipetry.js";
import { bindRefStudy, renderRefStudyHtml } from "./refstudy.js";
import { openToolModal, openUseModal } from "./mediause.js";
import { bindPlateGallery, plateGallery } from "./plate-gallery.js";

// 兼容 / 混用检查的结论（promote.py）；原值放悬停提示
const VERDICTS = { compatible: "可以直接用", adaptable: "能用，但要先补一次检查", rejected: "不能混用", conflict: "有冲突，不能这样借用" };
/** 风格的界面名：中文名 + 版本 + 正式版 / 试用版；编号放悬停提示。 */
function styleLabel(s) {
  return `${s.displayName || s.id} ${s.version}（${s.locked ? "正式版" : "试用版"}）`;
}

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

  async function refreshMedia() {
    const res = await api.listMedia({ q: mediaQuery, type: mediaFilterType });
    mediaList = res.assets || [];
    expandedTerms = res.expandedTerms || [];
    draw();
  }

  function openNewStyleCandidateModal() {
    // 默认给一个还没被占用的编号（取已有 STYLE-NNN 的最大值 + 1）
    const maxNo = Math.max(0, ...styles.map((st) => Number((String(st.id || "").match(/^STYLE-(\d+)$/) || [])[1] || 0)));
    const nextId = `STYLE-${String(maxNo + 1).padStart(3, "0")}`;
    const html = `
      <form id="new-style-form" style="display:flex;flex-direction:column;gap:12px">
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
            <input class="input mono" name="accentColor" value="#1D4ED8">
          </div>
        </div>
        <div class="form-grid-3">
          <div class="field">
            <label class="field-label">背景色</label>
            <input class="input mono" name="bgColor" value="#F2F0EB">
          </div>
          <div class="field">
            <label class="field-label">卡片色</label>
            <input class="input mono" name="surfaceColor" value="#FFFFFF">
          </div>
          <div class="field">
            <label class="field-label">文字色</label>
            <input class="input mono" name="inkColor" value="#141619">
          </div>
        </div>
        <div id="ns-err" class="error-banner" hidden></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:4px">
          <button type="button" class="btn btn-ghost" id="ns-cancel">取消</button>
          <button type="submit" class="btn btn-primary">新建试用版</button>
        </div>
      </form>
    `;
    ctx.openModal("新建风格（先作为试用版）", html);
    const form = document.getElementById("new-style-form");
    const errBox = document.getElementById("ns-err");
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

  function openPromoteStyleModal(styleItem) {
    const html = `
      <form id="promote-style-form" style="display:flex;flex-direction:column;gap:12px">
        <div class="report-box" style="margin:0;font-size:12px;color:#52525B">
          要设为正式版的风格：<strong class="mono" style="color:#18181B">${escapeHtml(styleItem.ref)}</strong>
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label class="field-label">正式版版本号 <span class="field-hint">如 1.0.0</span></label>
            <input class="input mono" name="toVersion" required value="1.0.0" placeholder="1.0.0">
          </div>
          <div class="field">
            <label class="field-label">审批人</label>
            <input class="input" name="approver" required placeholder="例如：user">
          </div>
        </div>
        <div class="field">
          <label class="field-label">为什么可以定下来</label>
          <input class="input" name="reason" placeholder="例如：用它做完两条片子，看片没问题">
        </div>
        <div class="field">
          <label class="field-label">证据文件夹（可不填） <span class="field-hint" title="仅候选自带 tokens.evidence.json 时需要">一般不用填</span></label>
          <input class="input mono" name="evidenceBase" placeholder="留空默认仓库根目录">
        </div>
        <label style="display:flex;align-items:flex-start;gap:8px;font-size:12px;color:#18181B;background:#FEF3C7;padding:10px;border-radius:6px;cursor:pointer">
          <input type="checkbox" id="prm-confirm-lock" name="confirmLock" style="margin-top:2px">
          <span title="L5 不可变正式版（AT-12）">我确认把它设为<strong>正式版</strong>：设好后不能再改，只能另出新版本；已有的正式版和用过它的视频都不受影响。</span>
        </label>
        <div id="prm-err" class="error-banner" hidden></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:4px">
          <button type="button" class="btn btn-ghost" id="prm-cancel">取消</button>
          <button type="submit" class="btn btn-primary" id="prm-submit">设为正式版</button>
        </div>
      </form>
    `;
    ctx.openModal(`把试用版设为正式版 · ${styleItem.displayName || styleItem.id}`, html);
    const form = document.getElementById("promote-style-form");
    const errBox = document.getElementById("prm-err");
    document.getElementById("prm-cancel").addEventListener("click", () => ctx.closeModal());
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errBox.hidden = true;
      const fd = new FormData(form);
      const confirmLock = Boolean(document.getElementById("prm-confirm-lock")?.checked);
      if (!confirmLock) {
        errBox.textContent = "请先勾选不可变锁定确认框再提交晋升";
        errBox.hidden = false;
        return;
      }
      const btn = document.getElementById("prm-submit");
      if (btn) btn.disabled = true;
      try {
        const res = await api.promoteStyle({
          styleId: styleItem.id,
          fromCandidate: styleItem.version,
          toVersion: String(fd.get("toVersion") || "").trim(),
          approver: String(fd.get("approver") || "").trim(),
          reason: String(fd.get("reason") || "").trim(),
          evidenceBase: String(fd.get("evidenceBase") || "").trim(),
          confirmLock: true,
        });
        styles = res.styles || (await api.listStyles()).styles || styles;
        ctx.closeModal();
        ctx.toast(`风格 ${styleItem.id}@${String(fd.get("toVersion") || "").trim()} 已升为正式版并锁定`);
        draw();
      } catch (err) {
        if (btn) btn.disabled = false;
        errBox.textContent = err.message || "晋升失败";
        errBox.hidden = false;
      }
    });
  }

  function openCompatModal(recipeId) {
    const html = `
      <div style="display:flex;flex-direction:column;gap:12px">
        <div class="field">
          <label class="field-label" title="变量兼容检查（AT-11）">选一个风格，看这个镜头模板能不能用在它上面</label>
          <div style="display:flex;gap:8px">
            <select class="select mono" id="cmp-style-sel">
              ${styles.map((s) => `<option value="${escapeHtml(s.ref)}">${escapeHtml(s.displayName || s.id)} ${escapeHtml(s.version)}（${s.locked ? "正式版" : "试用版"}）</option>`).join("")}
            </select>
            <button type="button" class="btn btn-primary btn-sm" id="cmp-run-btn">开始检查</button>
          </div>
        </div>
        <div id="cmp-result-box" class="panel panel-tight" style="background:#F7F6F3;font-size:12px">选好风格后点「开始检查」。</div>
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
          <div style="margin-bottom:6px"><strong>结论：</strong><span title="${escapeHtml(m.verdict || res.status || "")}">${escapeHtml(VERDICTS[m.verdict] || m.verdict || res.status)}</span></div>
          <div>${escapeHtml(m.adaptationHint || "")}</div>
          ${(m.missingRequired || []).length ? `<div class="error-banner" style="margin-top:8px">缺失必需变量：${escapeHtml(m.missingRequired.join(", "))}</div>` : ""}
        `;
      } catch (err) {
        box.innerHTML = `<div class="error-banner">${escapeHtml(err.message)}</div>`;
      }
    });
  }

  function openMixModal() {
    const html = `
      <div style="display:flex;flex-direction:column;gap:12px">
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
        <div id="mix-result-box" class="panel panel-tight" style="background:#F7F6F3;font-size:12px">选好两个风格和借用哪方面，再点上面的按钮。</div>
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
          ${(m.conflicts || []).length ? `<div class="error-banner" style="margin-top:8px">${escapeHtml(m.conflicts.join("；"))}</div>` : ""}
          ${(m.warnings || []).length ? `<div style="margin-top:8px;color:#B45309">${escapeHtml(m.warnings.join("；"))}</div>` : ""}
        `;
      } catch (err) {
        box.innerHTML = `<div class="error-banner">${escapeHtml(err.message)}</div>`;
      }
    });
  }

  function renderStyleDetail(s) {
          const paletteEntries = Object.entries(s.palette || {});
          const scaleEntries = Object.entries((s.typography || {}).scale || {});
          return `
            <div class="style-ver">
              <div class="section-head">
                <div>
                  <h3 class="section-title" title="${escapeHtml(s.ref)}">${escapeHtml(styleLabel(s))}</h3>
                  <div class="section-sub">${escapeHtml(s.note || s.path)}</div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                  <span class="status-pill">
                    <span class="status-dot ${s.locked ? "dot-pass" : "dot-warn"}"></span>
                    ${s.locked ? `<span title="L5 · 只读锁定">正式版（不能再改）</span>` : `<span title="${escapeHtml(s.status)}">试用版</span>`}
                  </span>
                  ${!s.locked ? `<button class="btn btn-xs btn-primary" data-promote-style="${escapeHtml(s.ref)}" title="晋升为 L5">设为正式版</button>` : ""}
                </div>
              </div>

              <div class="swatch-row">
                ${paletteEntries.map(([name, hex]) => `
                  <div class="swatch" data-copy-hex="${escapeHtml(hex)}" title="点击复制 ${escapeHtml(hex)}">
                    <div class="swatch-color" style="background:${safeColorCss(hex)}"></div>
                    <div class="swatch-info">
                      <div style="font-weight:600">${escapeHtml(name)}</div>
                      <div class="mono" style="color:#71717A">${escapeHtml(hex)}</div>
                    </div>
                  </div>
                `).join("")}
              </div>

              <div class="form-grid-2" style="margin-top:10px;padding-top:12px;border-top:1px solid rgba(24,24,27,0.08)">
                <div>
                  <div class="field-label" style="margin-bottom:6px">字号层级（像素）· ${escapeHtml(s.canvas.width || 1080)}×${escapeHtml(s.canvas.height || 1920)}</div>
                  <div class="tag-row">
                    ${scaleEntries.map(([k, v]) => `<span class="tag mono">${escapeHtml(k)}: ${escapeHtml(v)}px</span>`).join("")}
                  </div>
                </div>
                <div>
                  <div class="field-label" style="margin-bottom:6px">动效曲线</div>
                  <div class="tag-row">
                    ${Object.entries((s.motion || {}).eases || {}).map(([ek, ev]) => `<span class="tag mono">${escapeHtml(ek)}: ${escapeHtml(ev)}</span>`).join("")}
                    <span class="tag mono">有依据的规则 ${s.evidenceChecks} 条</span>
                  </div>
                </div>
              </div>

              <div class="style-specimen" style="background:${safeColorCss(s.palette?.obsidian || s.palette?.ground, "#18181B")};color:${safeColorCss(s.palette?.ivory || s.palette?.ink, "#F4F4F5")}">
                <div style="display:flex;align-items:baseline;gap:12px">
                  <span style="font-weight:900;font-size:18px;letter-spacing:-0.01em">120+ 实景标本</span>
                  <span style="font-size:12px;opacity:0.78">视觉规则与排版对比样本</span>
                </div>
                <span class="mono" style="font-size:11px;padding:3px 9px;border-radius:4px;background:${safeColorCss(s.palette?.crimson || s.palette?.cobalt, "#C93B2B")};color:#FFFFFF">ACCENT</span>
              </div>
            </div>`;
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
      ${plateGallery(styles)}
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
                  <h3 class="section-title" title="${escapeHtml(sid)}">${escapeHtml(main.displayName || sid)}</h3>
                  <span class="style-main">主版本 ${escapeHtml(main.version)}${main.locked ? " · 正式版" : " · 试用版"}</span>
                </div>
                <div class="segmented style-vers" role="tablist" aria-label="${escapeHtml(sid)} 的版本">
                  ${vers.map((v) => `<button type="button" role="tab" aria-selected="${v.ref === cur.ref}" class="${v.ref === cur.ref ? "active" : ""}" data-style-ver="${escapeHtml(sid)}" data-ref="${escapeHtml(v.ref)}">${escapeHtml(v.version)}${v.locked ? "" : " 试用版"}</button>`).join("")}
                </div>
                <button class="btn btn-primary" data-choose-style="${escapeHtml(cur.ref)}">用这个风格创作</button>${renderStyleDetail(cur)}
              </div>
            </article>`;
        }).join("")}
      </div>
    `;
  }

  function renderRecipesTab() {
    return renderRecipeCardsHtml(recipes, ctx.state.projectsCache || []);
  }

  function renderMediaTab() {
    return `
      <div style="display:flex;flex-direction:column;gap:16px">
        <!-- 搜索过滤 -->
        <div class="filter-bar" style="margin-bottom:0">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <input type="search" class="input filter-search" id="media-search-inp" placeholder="支持中文语义检索（如 暗房/合规/音效/空镜）…" value="${escapeHtml(mediaQuery)}">
            <div class="segmented" id="media-type-seg">
              ${[["", "全部"], ["video", "视频"], ["image", "图片"], ["sfx", "音效"], ["font", "字体"]].map(([v, l]) => `
                <button data-mtype="${v}" class="${mediaFilterType === v ? "active" : ""}">${l}</button>
              `).join("")}
            </div>
          </div>
          <span class="mono" style="font-size:12px;color:#71717A">共 ${mediaList.length} 项${expandedTerms.length > 1 ? ` · 语义扩展: ${escapeHtml(expandedTerms.slice(0, 4).join(", "))}` : ""}</span>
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
              previewEl = `
                <svg viewBox="0 0 220 28" width="88%" height="26" aria-hidden="true">
                  <path d="M2 14 L32 14 L38 6 L44 22 L50 4 L56 24 L62 10 L68 18 L74 14 L120 14 L126 7 L132 21 L138 11 L144 17 L150 14 L218 14"
                        fill="none" stroke="rgba(24,24,27,0.32)" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                <audio src="${escapeHtml(a.url)}" controls preload="none" style="width:92%;height:32px"></audio>
              `;
            } else if (a.type === "font") {
              previewCls = "media-preview is-font";
              const isBlack = /black|900/i.test(String(a.id) + String(a.path));
              previewEl = `
                <div class="font-specimen-glyph" style="font-weight:${isBlack ? 900 : 400}">永 · AaBb 120+</div>
                <div class="font-specimen-sub mono">Noto Sans SC · ${isBlack ? "Black 900" : "Regular 400"}</div>
              `;
            }
            return `
              <article class="media-card">
                <div class="${previewCls}">${previewEl}</div>
                <div class="media-body">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                    <strong style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${escapeHtml(a.id)}">${escapeHtml(mediaTitle(a))}</strong>
                    <span class="tag" title="${escapeHtml(a.license)}">${escapeHtml(LICENSE_NAMES[a.license] || a.license)}</span>
                  </div>
                  <div class="mono" style="font-size:11px;color:#71717A;display:flex;justify-content:space-between;align-items:center;gap:6px">
                    <span>${[m.width ? (m.width < m.height ? "竖" : m.width > m.height ? "横" : "方") + ` ${m.width}×${m.height}` : "", m.durationSec ? `${Number(m.durationSec).toFixed(m.durationSec < 10 ? 1 : 0)} 秒` : ""].filter(Boolean).join(" · ")}</span>
                    <button class="btn btn-xs btn-ghost" data-copy-path="${escapeHtml(a.path || "")}" title="复制素材位置，发给 Agent 时用">复制位置</button>
                  </div>
                  ${a.notes ? `<div style="font-size:12px;color:#52525B" title="${escapeHtml(a.notes)}">${escapeHtml(String(a.notes).replace(/[，,]?\s*provider:\S+/g, "").replace(/（\s*）/g, ""))}</div>` : ""}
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
          }).join("") || `<div class="empty-state">无匹配素材。</div>`}
        </section>
        <details class="mu-fold" ${pendingFile ? "open" : ""}>
          <summary>上传新素材</summary>
        <!-- 拖拽上传入库区 -->
        <section class="dropzone" id="media-dropzone">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap">
            <div>
              <h3 class="section-title">把文件拖到这里，或选择本地文件</h3>
              <div class="section-sub">视频、图片、音频都可以（MP4 / MOV / PNG / JPG / WEBP / WAV / MP3）。会自动读出尺寸和时长、生成缩略图。</div>
            </div>
            <label class="btn btn-primary btn-sm" style="cursor:pointer">
              选择本地文件
              <input type="file" id="media-file-input" hidden accept=".mp4,.mov,.mkv,.webm,.png,.jpg,.jpeg,.webp,.wav,.mp3,.m4a,.aac">
            </label>
          </div>

          <form id="media-upload-form" style="margin-top:14px;padding-top:14px;border-top:1px solid rgba(24,24,27,0.08);${pendingFile ? "" : "display:none"}">
            <div class="form-grid-3" style="margin-bottom:10px">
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
            <div class="form-grid-3" style="margin-bottom:10px">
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
            <div style="display:flex;justify-content:flex-end;gap:8px">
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
          <div class="section-head" style="margin-bottom:8px">
            <h3 class="section-title">多源供应路线真实状态（asset_acquire）</h3>
            <span class="section-sub">无授权或无密钥路线严格保持阻塞，绝不假冒就绪</span>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            ${providers.map((pv) => `
              <div class="status-pill" title="${escapeHtml(pv.detail)}">
                <span class="status-dot ${pv.state === "ready" ? "dot-pass" : "dot-fail"}"></span>
                <strong>${escapeHtml(pv.label)}</strong>
                <span class="mono" style="color:#71717A">${escapeHtml(pv.detail)}</span>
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
          <button data-tab="styles" class="${subTab === "styles" ? "active" : ""}">风格 (${styles.length})</button>
          <button data-tab="recipes" class="${subTab === "recipes" ? "active" : ""}" title="原「场景配方」">镜头模板 (${recipes.length})</button>
          <button data-tab="media" class="${subTab === "media" ? "active" : ""}" title="原「私有素材与上传」">我的素材 (${mediaList.length})</button>
          <button data-tab="refs" class="${subTab === "refs" ? "active" : ""}" title="原「参考与范例」">参考片 (${examples.length})</button>
        </div>
        ${subTab === "styles" ? `
          <div style="display:flex;gap:8px">
            <button class="btn btn-sm" id="btn-mix-check" title="AT-30">检查多个参考能不能混用</button>
            <button class="btn btn-sm btn-primary" id="btn-new-style-cand">+ 新建风格</button>
          </div>` : ""}
      </div>
      ${inner}
    `;

    container.querySelectorAll("[data-choose-style]").forEach(b=>b.onclick=()=>useStyle(ctx,styles.find(s=>s.ref===b.dataset.chooseStyle)));
    if (subTab === "styles") bindPlateGallery(container, ctx, styles, renderStyleDetail, openPromoteStyleModal);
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
        if (st) openPromoteStyleModal(st);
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
          <div style="display:flex;flex-direction:column;gap:12px">
            <div style="font-size:12px;color:#52525B" title="${escapeHtml((r.compatibleStyles || []).join(", "))}">适用风格：${escapeHtml((r.compatibleStyles || []).map((ref) => (styles.find((x) => x.id === String(ref).split("@")[0]) || {}).displayName || ref).join("、") || "不限")}</div>
            <div>
              <div class="field-label" title="paramsSchema">可以填的参数</div>
              <pre class="mono" style="background:#F7F6F3;padding:12px;border-radius:6px;font-size:11px;overflow:auto;max-height:220px">${escapeHtml(JSON.stringify(r.paramsSchema, null, 2))}</pre>
            </div>
            <div>
              <div class="field-label" title="examples/short.json">填好的样例</div>
              <pre class="mono" style="background:#F7F6F3;padding:12px;border-radius:6px;font-size:11px;overflow:auto;max-height:180px">${escapeHtml(JSON.stringify(r.examples?.short || {}, null, 2))}</pre>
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
      let mediaComposing = false;
      let mediaTimer = null;
      let mediaReqSeq = 0;
      const runMediaSearch = async (val) => {
        mediaQuery = val;
        const seq = ++mediaReqSeq;
        const res = await api.listMedia({ q: mediaQuery, type: mediaFilterType });
        if (seq !== mediaReqSeq) return;
        mediaRes = res;
        draw();
        const again = container.querySelector("#media-search-inp");
        again?.focus();
        again?.setSelectionRange(mediaQuery.length, mediaQuery.length);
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
  if (styleIntent?.ref && styles.some((x) => x.ref === styleIntent.ref)) styleSel[intentSid] = styleIntent.ref;
  draw();
  if (intentSid) {
    const card = container.querySelector(`#style-card-${CSS.escape(intentSid)}`);
    card?.scrollIntoView({ block: "start" });
    card?.focus({ preventScroll: true });
  }
}
