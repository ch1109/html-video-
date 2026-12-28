/** 版式对照（T02）：同一份内容在至少两种排法间切换，支持网格线、视线顺序叠加与长中文标题压力测试。 */
import { esc } from "../look-api.js";

const CIRCLED = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨"];

export const ready = (_item, profile) => Boolean(profile?.layoutCompare?.content && Array.isArray(profile.layoutCompare.modes) && profile.layoutCompare.modes.length >= 2);

export function mount(host, { item, profile }) {
  const cfg = profile.layoutCompare;
  const c = cfg.content || {};
  const modes = cfg.modes || [];
  let modeId = modes[0]?.id || "";
  let showGrid = false;
  let showOrder = false;
  let useLong = false;
  const heroImg = item?.imageUrl || item?.posterUrl || profile?.cases?.find((x) => x.imageUrl || x.posterUrl)?.posterUrl || "";

  const curMode = () => modes.find((m) => m.id === modeId) || modes[0];
  const titleText = () => (useLong && c.longTitle ? c.longTitle : c.title || "");

  const orderOverlay = (m) => {
    const pts = (m.order || []).filter((p) => Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)));
    if (!showOrder || !pts.length) return "";
    const path = pts.map((p, i) => `${i === 0 ? "M" : "L"}${Number(p.x)} ${Number(p.y)}`).join(" ");
    const nodes = pts
      .map((p, i) => {
        const badge = CIRCLED[Number(p.step) - 1] || String(p.step ?? i + 1);
        return `<span class="lk2-ly-pin" style="left:${Number(p.x)}%;top:${Number(p.y)}%" title="${esc(p.label || "")}"><b>${esc(badge)}</b></span>`;
      })
      .join("");
    return `
      <div class="lk2-ly-order" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d="${path}" fill="none" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
        </svg>
        ${nodes}
      </div>`;
  };

  const orderLegend = (m) => {
    const pts = (m.order || []).filter((p) => p.label);
    if (!showOrder || !pts.length) return "";
    return `<ol class="lk2-ly-legend" aria-label="视线顺序说明">${pts
      .map((p, i) => {
        const badge = CIRCLED[Number(p.step) - 1] || String(p.step ?? i + 1);
        return `<li><b>${esc(badge)}</b><span>${esc(p.label)}</span></li>`;
      })
      .join("")}</ol>`;
  };

  const renderCard = (m) => {
    const items = Array.isArray(c.items) ? c.items : [];
    const picHtml = heroImg
      ? `<div class="lk2-ly-picbox is-media"><img class="lk2-ly-picimg" src="${esc(heroImg)}" alt="${esc(c.imageNote || item?.title || "真实版式样例")}" loading="lazy">${c.imageNote ? `<span class="lk2-ly-piccap">${esc(c.imageNote)}</span>` : ""}</div>`
      : c.imageNote
        ? `<div class="lk2-ly-picbox"><span>${esc(c.imageNote)}</span></div>`
        : "";
    return `
      <div class="lk2-ly-canvas is-${esc(m.id)}${showGrid ? " has-grid" : ""}" data-ly-canvas data-mode="${esc(m.id)}">
        ${showGrid ? `<div class="lk2-ly-gridlines" aria-hidden="true">${Array.from({ length: 12 }, () => `<i></i>`).join("")}</div>` : ""}
        <div class="lk2-ly-inner">
          <header class="lk2-ly-head">
            ${c.eyebrow ? `<span class="lk2-ly-eyebrow">${esc(c.eyebrow)}</span>` : ""}
            <h3 class="lk2-ly-title">${esc(titleText())}</h3>
            ${c.lead ? `<p class="lk2-ly-lead">${esc(c.lead)}</p>` : ""}
          </header>
          <div class="lk2-ly-aside">
            ${c.stat ? `<div class="lk2-ly-stat"><strong>${esc(c.stat)}</strong>${c.statLabel ? `<span>${esc(c.statLabel)}</span>` : ""}</div>` : ""}
            ${picHtml}
          </div>
          ${items.length ? `<dl class="lk2-ly-items">${items.map((it) => `<div><dt>${esc(it.label)}</dt><dd>${esc(it.value)}</dd></div>`).join("")}</dl>` : ""}
        </div>
        ${orderOverlay(m)}
      </div>`;
  };

  const draw = (focusSel = "") => {
    const m = curMode();
    host.innerHTML = `
      <div class="lk2-ly">
        <div class="lk2-ly-bar">
          <div class="lk2-seg-group" role="group" aria-label="切换排法">
            ${modes.map((x) => `<button type="button" class="lk2-seg-btn" data-ly-mode="${esc(x.id)}" aria-pressed="${x.id === m.id}">${esc(x.name)}</button>`).join("")}
          </div>
          <div class="lk2-btn-row">
            <button type="button" class="lk2-btn lk2-btn-sm" data-ly-opt="grid" aria-pressed="${showGrid}">显示网格线</button>
            <button type="button" class="lk2-btn lk2-btn-sm" data-ly-opt="order" aria-pressed="${showOrder}">显示视线顺序</button>
            ${c.longTitle ? `<button type="button" class="lk2-btn lk2-btn-sm" data-ly-opt="long" aria-pressed="${useLong}">换成长中文标题</button>` : ""}
          </div>
        </div>
        ${renderCard(m)}
        ${orderLegend(m)}
        <p class="lk2-meta-text lk2-ly-hint">${esc(m.hint || "同一份文案和数字，只改变网格划分与层级关系。")}</p>
      </div>`;

    host.querySelectorAll("[data-ly-mode]").forEach((btn) =>
      btn.addEventListener("click", () => {
        if (btn.dataset.lyMode === modeId) return;
        modeId = btn.dataset.lyMode;
        draw(`[data-ly-mode="${CSS.escape(modeId)}"]`);
      })
    );
    host.querySelectorAll("[data-ly-opt]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const k = btn.dataset.lyOpt;
        if (k === "grid") showGrid = !showGrid;
        else if (k === "order") showOrder = !showOrder;
        else if (k === "long") useLong = !useLong;
        draw(`[data-ly-opt="${k}"]`);
      })
    );
    if (focusSel) host.querySelector(focusSel)?.focus({ preventScroll: true });
  };

  draw();
  return () => {};
}
