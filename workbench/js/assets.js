/**
 * 04 资产与基因库中心：风格只读画廊 / 配方参数库 / 私有素材库与拖拽上传入库 / 参考与范例 / 工具箱（S8-J5）。
 */
import { api, escapeHtml, safeColorCss } from "./api.js";
import { mountToolbox } from "./toolbox.js";
import { bindRecipeCards, renderRecipeCardsHtml } from "./recipetry.js";

export async function renderAssetsView(container, ctx) {
  container.innerHTML = `<div class="loading-state">正在加载风格系统、配方与私有素材库…</div>`;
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

  let subTab = "styles"; // styles | recipes | media | refs | toolbox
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
    const html = `
      <form id="new-style-form" style="display:flex;flex-direction:column;gap:12px">
        <div class="form-grid-2">
          <div class="field">
            <label class="field-label">新风格 ID <span class="field-hint">不可与已批准 L5 重名</span></label>
            <input class="input mono" name="styleId" required value="STYLE-003" placeholder="STYLE-003">
          </div>
          <div class="field">
            <label class="field-label">候选版本号</label>
            <input class="input mono" name="version" required value="0.1.0">
          </div>
        </div>
        <div class="field">
          <label class="field-label">美学定位与说明</label>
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
            <label class="field-label">主强调色 (Accent)</label>
            <input class="input mono" name="accentColor" value="#1D4ED8">
          </div>
        </div>
        <div class="form-grid-3">
          <div class="field">
            <label class="field-label">背景底色</label>
            <input class="input mono" name="bgColor" value="#F2F0EB">
          </div>
          <div class="field">
            <label class="field-label">表面/卡片色</label>
            <input class="input mono" name="surfaceColor" value="#FFFFFF">
          </div>
          <div class="field">
            <label class="field-label">主文本色</label>
            <input class="input mono" name="inkColor" value="#141619">
          </div>
        </div>
        <div id="ns-err" class="error-banner" hidden></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:4px">
          <button type="button" class="btn btn-ghost" id="ns-cancel">取消</button>
          <button type="submit" class="btn btn-primary">创建候选并编译 Tokens</button>
        </div>
      </form>
    `;
    ctx.openModal("新建 S5 多风格候选 (0.1.0)", html);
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
        ctx.toast(`候选风格 ${res.style?.ref || ""} 已创建并编译 tokens.css`);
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
          源候选风格：<strong class="mono" style="color:#18181B">${escapeHtml(styleItem.ref)}</strong>
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label class="field-label">目标 L5 正式版本号 (SemVer)</label>
            <input class="input mono" name="toVersion" required value="1.0.0" placeholder="1.0.0">
          </div>
          <div class="field">
            <label class="field-label">审批人</label>
            <input class="input" name="approver" required placeholder="例如：user">
          </div>
        </div>
        <div class="field">
          <label class="field-label">晋升理由与审美验收说明</label>
          <input class="input" name="reason" placeholder="例如：已完成实测验证与审片闭环，固化为 L5 不可变正式版">
        </div>
        <div class="field">
          <label class="field-label">可选证据基准目录 <span class="field-hint">仅候选自带 tokens.evidence.json 时需要</span></label>
          <input class="input mono" name="evidenceBase" placeholder="留空默认仓库根目录">
        </div>
        <label style="display:flex;align-items:flex-start;gap:8px;font-size:12px;color:#18181B;background:#FEF3C7;padding:10px;border-radius:6px;cursor:pointer">
          <input type="checkbox" id="prm-confirm-lock" name="confirmLock" style="margin-top:2px">
          <span>我确认将该候选风格晋升为 <strong>L5 不可变正式版</strong>：目标版本创建后只读锁定、永久不可原地覆写，既有正式版本与历史项目引用保持不变（AT-12）。</span>
        </label>
        <div id="prm-err" class="error-banner" hidden></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:4px">
          <button type="button" class="btn btn-ghost" id="prm-cancel">取消</button>
          <button type="submit" class="btn btn-primary" id="prm-submit">确认晋升并锁定</button>
        </div>
      </form>
    `;
    ctx.openModal(`晋升候选风格为 L5 正式版 · ${styleItem.id}`, html);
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
        ctx.toast(`风格 ${styleItem.id}@${String(fd.get("toVersion") || "").trim()} 已晋升为 L5 正式版并锁定`);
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
          <label class="field-label">选择目标风格进行变量兼容检查 (AT-11)</label>
          <div style="display:flex;gap:8px">
            <select class="select mono" id="cmp-style-sel">
              ${styles.map((s) => `<option value="${escapeHtml(s.ref)}">${escapeHtml(s.ref)} (${s.locked ? "L5 已批准" : "候选"})</option>`).join("")}
            </select>
            <button type="button" class="btn btn-primary btn-sm" id="cmp-run-btn">执行校验</button>
          </div>
        </div>
        <div id="cmp-result-box" class="panel panel-tight" style="background:#F7F6F3;font-size:12px">选择目标风格并点击「执行校验」。</div>
      </div>
    `;
    ctx.openModal(`跨风格兼容性检查 · ${recipeId}`, html);
    document.getElementById("cmp-run-btn").addEventListener("click", async () => {
      const targetStyle = document.getElementById("cmp-style-sel").value;
      const box = document.getElementById("cmp-result-box");
      box.textContent = "正在比对 CSS Token 变量…";
      try {
        const res = await api.checkCompat(recipeId, targetStyle);
        const m = res.metrics || {};
        box.innerHTML = `
          <div style="margin-bottom:6px"><strong>结论：</strong><span class="mono">${escapeHtml(m.verdict || res.status)}</span></div>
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
            <select class="select mono" id="mix-pri">${styles.map((s) => `<option value="${escapeHtml(s.ref)}">${escapeHtml(s.ref)}</option>`).join("")}</select>
          </div>
          <div class="field">
            <label class="field-label">借用参考风格</label>
            <select class="select mono" id="mix-bor">${styles.map((s, idx) => `<option value="${escapeHtml(s.ref)}" ${idx === styles.length - 1 ? "selected" : ""}>${escapeHtml(s.ref)}</option>`).join("")}</select>
          </div>
          <div class="field">
            <label class="field-label">借用维度</label>
            <select class="select mono" id="mix-asp">
              <option value="motion">motion (动效)</option>
              <option value="layout">layout (版式)</option>
              <option value="typography">typography (字阶)</option>
              <option value="color">color (色板)</option>
            </select>
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="mix-run-btn">评估多参考混合冲突 (AT-30)</button>
        <div id="mix-result-box" class="panel panel-tight" style="background:#F7F6F3;font-size:12px">选择主风格与借用维度后点击评估。</div>
      </div>
    `;
    ctx.openModal("多参考混合规则检查 (AT-30)", html);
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
          <div><strong>结论：</strong><span class="mono">${escapeHtml(m.verdict || res.status)}</span>（主风格锁定：${m.primaryLocked ? "是" : "否"}）</div>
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
                  <h3 class="section-title mono">${escapeHtml(s.ref)}</h3>
                  <div class="section-sub">${escapeHtml(s.note || s.path)}</div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                  <span class="status-pill">
                    <span class="status-dot ${s.locked ? "dot-pass" : "dot-warn"}"></span>
                    ${s.locked ? "L5 已批准 · 只读锁定" : `候选 (${escapeHtml(s.status)})`}
                  </span>
                  ${!s.locked ? `<button class="btn btn-xs btn-primary" data-promote-style="${escapeHtml(s.ref)}">晋升为 L5 正式版</button>` : ""}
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
                  <div class="field-label" style="margin-bottom:6px">字阶尺度 (px) · ${escapeHtml(s.canvas.width || 1080)}×${escapeHtml(s.canvas.height || 1920)}</div>
                  <div class="tag-row">
                    ${scaleEntries.map(([k, v]) => `<span class="tag mono">${escapeHtml(k)}: ${escapeHtml(v)}px</span>`).join("")}
                  </div>
                </div>
                <div>
                  <div class="field-label" style="margin-bottom:6px">动效曲线与证据锚点</div>
                  <div class="tag-row">
                    ${Object.entries((s.motion || {}).eases || {}).map(([ek, ev]) => `<span class="tag mono">${escapeHtml(ek)}: ${escapeHtml(ev)}</span>`).join("")}
                    <span class="tag mono">证据覆盖: ${s.evidenceChecks} 项</span>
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
            <article class="panel style-card">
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
                  <h3 class="section-title mono">${escapeHtml(sid)}</h3>
                  <span class="style-main">主版本 ${escapeHtml(main.version)}${main.locked ? " · 已批准" : " · 候选"}</span>
                </div>
                <div class="segmented style-vers" role="tablist" aria-label="${escapeHtml(sid)} 的版本">
                  ${vers.map((v) => `<button type="button" role="tab" aria-selected="${v.ref === cur.ref}" class="${v.ref === cur.ref ? "active" : ""}" data-style-ver="${escapeHtml(sid)}" data-ref="${escapeHtml(v.ref)}">${escapeHtml(v.version)}${v.locked ? "" : " 候选"}</button>`).join("")}
                </div>
                ${renderStyleDetail(cur)}
              </div>
            </article>`;
        }).join("")}
      </div>
    `;
  }

  function renderRecipesTab() {
    return renderRecipeCardsHtml(recipes);
  }

  function renderMediaTab() {
    return `
      <div style="display:flex;flex-direction:column;gap:16px">
        <!-- 统一供应链路线真实状态 (asset_acquire) -->
        <section class="panel panel-tight">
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

        <!-- 拖拽上传入库区 -->
        <section class="dropzone" id="media-dropzone">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap">
            <div>
              <h3 class="section-title">拖拽或选择素材入库（自动探针 + 缩略图 + catalog 索引）</h3>
              <div class="section-sub">支持 MP4 / MOV / PNG / JPG / WEBP / WAV / MP3；实际调用 tools/media_ingest.py 落盘至 media/footage/</div>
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
                <label class="field-label">资产 ID (唯一)</label>
                <input class="input mono" name="assetId" required value="${escapeHtml(pendingFile ? `AST-${pendingFile.name.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_-]/g, "-").toUpperCase()}` : "")}">
              </div>
              <div class="field">
                <label class="field-label">授权许可</label>
                <select class="select" name="license">
                  <option value="commercial-ok">commercial-ok（可商用）</option>
                  <option value="reference-only">reference-only（仅参考）</option>
                  <option value="restricted">restricted（受限）</option>
                </select>
              </div>
            </div>
            <div class="form-grid-3" style="margin-bottom:10px">
              <div class="field">
                <label class="field-label">标签 (逗号分隔)</label>
                <input class="input" name="tags" placeholder="broll, macro, darkroom">
              </div>
              <div class="field">
                <label class="field-label">可选 VFR 转 CFR (fps)</label>
                <input class="input mono" name="cfrFps" type="number" step="1" placeholder="留空保持原帧率">
              </div>
              <div class="field">
                <label class="field-label">备注说明</label>
                <input class="input" name="notes" placeholder="用途或拍摄来源">
              </div>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:8px">
              <button type="button" class="btn btn-ghost btn-sm" id="up-cancel">取消</button>
              <button type="submit" class="btn btn-primary btn-sm">探针校验并写入素材库</button>
            </div>
          </form>
        </section>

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
                    <strong class="mono" style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(a.id)}</strong>
                    <span class="tag">${escapeHtml(a.license)}</span>
                  </div>
                  <div class="mono" style="font-size:11px;color:#71717A;display:flex;justify-content:space-between;align-items:center;gap:6px">
                    <span>${m.width ? `${m.width}×${m.height}` : ""} ${m.fps ? `@${m.fps}fps` : ""} ${m.durationSec ? `· ${m.durationSec}s` : ""}</span>
                    <button class="btn btn-xs btn-ghost" data-copy-path="${escapeHtml(a.path || "")}">复制路径</button>
                  </div>
                  ${a.notes ? `<div style="font-size:12px;color:#52525B">${escapeHtml(a.notes)}</div>` : ""}
                  <div class="tag-row">${(a.tags || []).map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}</div>
                </div>
              </article>`;
          }).join("") || `<div class="empty-state">无匹配素材。</div>`}
        </section>
      </div>
    `;
  }

  function renderRefsTab() {
    return `
      <div style="display:flex;flex-direction:column;gap:16px">
        <section class="panel">
          <h3 class="section-title" style="margin-bottom:8px">已导入参考片（references/ · 仅学习拆解，禁止直接商用）</h3>
          ${refs.map((r) => `
            <div style="padding:10px 0;border-bottom:1px solid rgba(24,24,27,0.08)">
              <div class="mono" style="font-weight:600">${escapeHtml(r.id)} · ${r.hasMotionMd ? "已生成 motion.md" : "待拆解"}</div>
              <div style="display:flex;gap:8px;overflow-x:auto;margin-top:8px">
                ${(r.keyframes || []).map((kf) => `<img src="${escapeHtml(kf)}" style="height:88px;border-radius:4px;border:1px solid #e4e4e7">`).join("")}
              </div>
              ${(r.palette || []).length ? `
                <div class="ref-palette" aria-label="${escapeHtml(r.id)} 关键帧主色候选">
                  <span class="ref-palette-label">主色候选 · 自动提取，需人工筛选</span>
                  ${r.palette.filter((c) => /^#[0-9a-fA-F]{6}$/.test(c.hex)).map((c) => `
                    <span class="ref-swatch" title="${escapeHtml(c.hex)} · 出现于 ${Math.round((c.share || 0) * 100)}% 关键帧">
                      <span class="ref-swatch-chip" style="background:${c.hex}"></span>
                      <span class="mono">${escapeHtml(c.hex)}</span>
                    </span>`).join("")}
                </div>` : ""}
            </div>
          `).join("") || `<div class="empty-state">暂无参考片目录。</div>`}
        </section>

        <section class="panel">
          <h3 class="section-title" style="margin-bottom:8px">审美范例库（golden-examples/index.json）</h3>
          <div class="projects-grid">
            ${examples.map((ex) => `
              <article class="project-card">
                <div class="project-thumb">
                  ${ex.previewUrl ? `<img src="${escapeHtml(ex.previewUrl)}" loading="lazy">` : `<div class="project-thumb-empty mono">${escapeHtml(ex.id)}</div>`}
                  <span class="project-thumb-tag mono">${escapeHtml(ex.status)}</span>
                </div>
                <div class="project-body">
                  <div class="project-title mono">${escapeHtml(ex.id)} · ${escapeHtml(ex.displayMode)}</div>
                  <div style="font-size:12px;color:#52525B">${escapeHtml(ex.visualReason)}</div>
                </div>
              </article>
            `).join("")}
          </div>
        </section>
      </div>
    `;
  }

  function draw() {
    let inner = "";
    if (subTab === "styles") inner = renderStylesTab();
    else if (subTab === "recipes") inner = renderRecipesTab();
    else if (subTab === "media") inner = renderMediaTab();
    else if (subTab === "toolbox") inner = `<div id="toolbox-mount"></div>`;
    else inner = renderRefsTab();

    container.innerHTML = `
      <div class="filter-bar">
        <div class="segmented" id="ast-subtabs">
          <button data-tab="styles" class="${subTab === "styles" ? "active" : ""}">风格系统 (${styles.length})</button>
          <button data-tab="recipes" class="${subTab === "recipes" ? "active" : ""}">场景配方 (${recipes.length})</button>
          <button data-tab="media" class="${subTab === "media" ? "active" : ""}">私有素材与上传 (${mediaList.length})</button>
          <button data-tab="refs" class="${subTab === "refs" ? "active" : ""}">参考与范例 (${examples.length})</button>
          <button data-tab="toolbox" class="${subTab === "toolbox" ? "active" : ""}">工具箱</button>
        </div>
        ${subTab === "styles" ? `
          <div style="display:flex;gap:8px">
            <button class="btn btn-sm" id="btn-mix-check">多参考混合校验 (AT-30)</button>
            <button class="btn btn-sm btn-primary" id="btn-new-style-cand">+ 新建风格候选 (S5)</button>
          </div>` : ""}
      </div>
      ${inner}
    `;

    if (subTab === "toolbox") mountToolbox(container.querySelector("#toolbox-mount"), ctx);
    if (subTab === "recipes") bindRecipeCards(container, ctx, recipes);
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
        ctx.openModal(`配方详情 · ${r.ref}`, `
          <div style="display:flex;flex-direction:column;gap:12px">
            <div class="mono" style="font-size:12px;color:#52525B">兼容风格：${escapeHtml((r.compatibleStyles || []).join(", "))}</div>
            <div>
              <div class="field-label">paramsSchema</div>
              <pre class="mono" style="background:#F7F6F3;padding:12px;border-radius:6px;font-size:11px;overflow:auto;max-height:220px">${escapeHtml(JSON.stringify(r.paramsSchema, null, 2))}</pre>
            </div>
            <div>
              <div class="field-label">short.json 示例</div>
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
            ctx.toast(`已复制路径 ${p}`);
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

  draw();
}
