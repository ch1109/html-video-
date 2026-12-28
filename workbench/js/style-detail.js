/** 可渲染风格的版本说明与“设为正式版”，创作资产页和旧集锦共用。 */
import { api, escapeHtml, safeColorCss } from "./api.js";

/** 风格的界面名：中文名 + 版本 + 正式版 / 试用版；编号放悬停提示。 */
export function styleLabel(s) {
  return `${s.displayName || s.id} ${s.version}（${s.locked ? "正式版" : "试用版"}）`;
}

/** onDone(styles)：升级成功后交回新的风格清单。 */
export function openPromoteStyleModal(ctx, styleItem, onDone) {
  const html = `
    <form id="promote-style-form" class="u-stack">
      <div class="report-box sd-promote-ref">
        要设为正式版的风格：<strong class="mono u-ink-1">${escapeHtml(styleItem.ref)}</strong>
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
      <label class="sd-lock-confirm">
        <input type="checkbox" id="prm-confirm-lock" name="confirmLock" class="sd-lock-checkbox">
        <span title="L5 不可变正式版（AT-12）">我确认把它设为<strong>正式版</strong>：设好后不能再改，只能另出新版本；已有的正式版和用过它的视频都不受影响。</span>
      </label>
      <div id="prm-err" class="error-banner" hidden></div>
      <div class="as-modal-foot">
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
      const styles = res.styles || (await api.listStyles()).styles || [];
      ctx.closeModal();
      ctx.toast(`风格 ${styleItem.id}@${String(fd.get("toVersion") || "").trim()} 已升为正式版并锁定`);
      onDone?.(styles);
    } catch (err) {
      if (btn) btn.disabled = false;
      errBox.textContent = err.message || "晋升失败";
      errBox.hidden = false;
    }
  });
}

/** 按 WCAG 2.1 相对亮度判断动态色板强调色应配黑字还是白字（纯黑/纯白下界 >= 4.58:1，全色域稳过 AA）。 */
function accentNeedsDarkInk(hex) {
  const raw = String(hex || "").trim().replace(/^#/, "");
  const norm = raw.length === 3 ? raw.replace(/(.)/g, "$1$1") : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(norm)) return false;
  const toLin = (c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * toLin(parseInt(norm.slice(0, 2), 16))
    + 0.7152 * toLin(parseInt(norm.slice(2, 4), 16))
    + 0.0722 * toLin(parseInt(norm.slice(4, 6), 16));
  return (lum + 0.05) / 0.05 > 1.05 / (lum + 0.05);
}

/** 一个风格版本的色板、字号与动效参数。 */
export function renderStyleDetail(s) {
        const paletteEntries = Object.entries(s.palette || {});
        const scaleEntries = Object.entries((s.typography || {}).scale || {});
        const accentBg = safeColorCss(s.palette?.crimson || s.palette?.cobalt, "#C93B2B");
        const accentDarkInk = accentNeedsDarkInk(accentBg);
        return `
          <div class="style-ver">
            <div class="section-head">
              <div>
                <h3 class="section-title" title="${escapeHtml(s.ref)}">${escapeHtml(styleLabel(s))}</h3>
                <div class="section-sub">${escapeHtml(s.note || s.path)}</div>
              </div>
              <div class="u-row u-row-wrap">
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
                    <div class="u-fw-600">${escapeHtml(name)}</div>
                    <div class="mono u-muted">${escapeHtml(hex)}</div>
                  </div>
                </div>
              `).join("")}
            </div>

            <div class="form-grid-2 sd-spec-grid">
              <div>
                <div class="field-label sd-label-gap">字号层级（像素）· ${escapeHtml(s.canvas.width || 1080)}×${escapeHtml(s.canvas.height || 1920)}</div>
                <div class="tag-row">
                  ${scaleEntries.map(([k, v]) => `<span class="tag mono">${escapeHtml(k)}: ${escapeHtml(v)}px</span>`).join("")}
                </div>
              </div>
              <div>
                <div class="field-label sd-label-gap">动效曲线</div>
                <div class="tag-row">
                  ${Object.entries((s.motion || {}).eases || {}).map(([ek, ev]) => `<span class="tag mono">${escapeHtml(ek)}: ${escapeHtml(ev)}</span>`).join("")}
                  <span class="tag mono">有依据的规则 ${s.evidenceChecks} 条</span>
                </div>
              </div>
            </div>

            <div class="style-specimen" style="background:${safeColorCss(s.palette?.obsidian || s.palette?.ground, "#18181B")};color:${safeColorCss(s.palette?.ivory || s.palette?.ink, "#F4F4F5")}">
              <div class="sd-specimen-text">
                <span class="sd-specimen-title">120+ 实景标本</span>
                <span class="sd-specimen-sub">视觉规则与排版对比样本</span>
              </div>
              <span class="mono sd-specimen-accent${accentDarkInk ? " is-ink-dark" : ""}" style="background:${accentBg}">ACCENT</span>
            </div>
          </div>`;
}
