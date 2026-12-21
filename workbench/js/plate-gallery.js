import { escapeHtml } from "./api.js";
import { useStyle, previewText } from "./composer.js";
import { sayToAgent } from "./ui.js";
import "./style-motion.js";

const number = (s) => String(s.plate.index).padStart(2, "0");
const name = (s) => s.plate.index === 30 ? "暗房审片台（票据）" : s.plate.name;

export function plateGallery(styles) {
  const items = styles.filter(s => s.plate).sort((a, b) => a.plate.index - b.plate.index);
  if (!items.length) return "";
  const groups = [...new Set(items.map(s => s.plate.group))];
  return `<section class="plate-gallery" aria-label="风格集锦">
    <div class="plate-toolbar">
      <h3 class="section-title">风格集锦 <span class="mono">${items.length}</span></h3>
      <label>试标题 <input class="input" id="plate-text" value="100" maxlength="32" size="14"></label>
      <button class="btn btn-sm" id="compare-styles">对比 (0/3)</button><button class="btn btn-sm" id="favorite-styles" aria-pressed="false">只看收藏</button>
      <input id="plate-find" class="input" type="search" aria-label="查找集锦风格" placeholder="搜编号、风格或用途">
    </div>
    <div class="filter-row" role="group" aria-label="集锦分类">
      ${["全部", ...groups].map((g,i) => `<button type="button" class="filter-chip ${i ? "" : "on"}" aria-pressed="${!i}" data-plate-filter="${i ? escapeHtml(g) : ""}">${escapeHtml(g)}</button>`).join("")}
    </div>
    <div class="plate-grid">
      ${items.map(s => `<article id="style-card-${escapeHtml(s.id)}" class="plate-card" data-plate="${escapeHtml(s.ref)}" tabindex="-1">
        <button class="plate-art" type="button" title="查看动效与风格说明" aria-label="预览${escapeHtml(name(s))}">
          <canvas width="432" height="316"></canvas>
        </button>
        <div class="plate-name"><span class="mono">${number(s)}</span> <b>${escapeHtml(name(s))}</b><small>${s.locked ? "正式版" : "试用版"}</small></div>
        <small class="plate-purpose">${escapeHtml(s.plate.use)}</small><div class="plate-actions"><button class="btn btn-sm" data-fav>收藏</button><button class="btn btn-sm" data-compare>对比</button></div><div class="plate-actions"><button type="button" class="btn btn-sm" data-plate-chat>复制指令</button>
          <button type="button" class="btn btn-sm btn-primary" data-plate-use>用此风格</button></div>
      </article>`).join("")}
    </div>
    <p id="plate-empty" hidden>没有匹配的风格，请换个关键词或分类。</p>
  </section>`;
}

export function bindPlateGallery(container, ctx, styles, detail, promote) {
  const gallery = container.querySelector(".plate-gallery");
  if (!gallery) return;
  const field = gallery.querySelector("#plate-text");
  const find = gallery.querySelector("#plate-find");
  field.value=previewText() || field.value;
  let saved=new Set();
  try {saved=new Set(JSON.parse(localStorage.getItem("avs.favorites") || "[]"));} catch {}
  const selected=new Map();
  const favorites=gallery.querySelector("#favorite-styles");
  favorites.onclick=()=>{favorites.setAttribute("aria-pressed",String(favorites.getAttribute("aria-pressed")!=="true"));filter();};
  gallery.querySelector("#compare-styles").onclick=()=>{
    if(selected.size<2) return ctx.toast("请在下方选两到三种风格对比");
    const items=[...selected.values()];
    ctx.openModal("用同一段文字比较风格",`<div class="style-compare">${items.map(s=>`<div><canvas width="270" height="480"></canvas><strong>${escapeHtml(name(s))}</strong><p>${escapeHtml(s.plate.use)}</p><button class="btn btn-sm">用此风格</button></div>`).join("")}</div>`);
    document.querySelectorAll(".style-compare canvas").forEach((canvas,i)=>{
      const s=items[i];
      createStylePlate(canvas,s.plate.index,s.palette)(.56,{value:field.value,title:name(s),kicker:s.plate.english.toUpperCase(),headline:s.plate.use,tag:s.plate.group,badge:"✦"},true);
      canvas.parentElement.querySelector("button").onclick=()=>{ctx.closeModal();useStyle(ctx,s);};
    });
  };
  let group = "";
  const cards = [...gallery.querySelectorAll("[data-plate]")].map(card => {
    const s = styles.find(x => x.ref === card.dataset.plate);
    const info = s.plate;
    const canvas = card.querySelector("canvas");
    const paint = createStylePlate(canvas, info.index, s.palette);
    const data = () => ({value: field.value, title: name(s), kicker: info.english.toUpperCase(),
      headline: info.use, tag: info.group, badge: "✦"});
    const still = () => paint(.56, data(), true);
    const use = () => useStyle(ctx,s);
    const fav = card.querySelector("[data-fav]"), compare = card.querySelector("[data-compare]");
    const sync = () => {
      fav.textContent = saved.has(s.ref) ? "★ 已收藏" : "☆ 收藏";
      fav.setAttribute("aria-pressed", saved.has(s.ref));
      compare.textContent = selected.has(s.ref) ? "移除对比" : "＋ 对比";
      compare.setAttribute("aria-pressed", selected.has(s.ref));
      gallery.querySelector("#compare-styles").textContent=`对比 (${selected.size}/3)`;
    };
    sync();
    fav.onclick=()=>{
      if(saved.has(s.ref)) saved.delete(s.ref); else saved.add(s.ref);
      try{localStorage.setItem("avs.favorites", JSON.stringify([...saved]));}catch{ctx.toast("仅本次保留收藏");}
      sync();filter();
    };
    compare.onclick=()=>{
      if(selected.has(s.ref)) selected.delete(s.ref);
      else if(selected.size<3) selected.set(s.ref,s);
      else return ctx.toast("最多同时比较三种风格");
      sync();
    };
    card.querySelector("[data-plate-use]").onclick = use;
    card.querySelector("[data-plate-chat]").onclick = () => sayToAgent(ctx, {
      title: "在对话里使用这个风格", lead: "复制后补上你要讲的内容，发给 Agent。",
      line: `用风格集锦 ${number(s)} 号「${name(s)}」（${s.ref}）做一条竖屏视频，内容是……`,
    });
    card.querySelector(".plate-art").onclick = () => {
      ctx.openModal(number(s) + " · " + name(s), `
        <div class="plate-preview"><canvas id="plate-demo" width="540" height="960"></canvas>
          <div><p>${escapeHtml(s.note)}</p><p>适合${escapeHtml(info.use)}</p>
          <button type="button" class="btn" id="plate-toggle">暂停</button>
          <button type="button" class="btn btn-primary" id="plate-start">用此风格</button></div></div>
        <details><summary>版本、色板与风格参数</summary>${detail(s)}</details>`);
      const demo = document.getElementById("plate-demo");
      const play = createStylePlate(demo, info.index, s.palette);
      let active = true, elapsed = 0, last = performance.now();
      function frame(t) {
        if (!demo.isConnected || !demo.getClientRects().length) return;
        if (active) {
          elapsed += t-last;
          play(elapsed%2400/2400, data());
        }
        last = t;
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
      document.getElementById("plate-toggle").onclick = e => {
        active = !active;
        e.currentTarget.textContent = active ? "暂停" : "播放";
      };
      document.getElementById("plate-start").onclick = () => { ctx.closeModal(); use(); };
      const promoteBtn = document.querySelector('[data-promote-style="' + CSS.escape(s.ref) + '"]');
      if (promoteBtn) promoteBtn.onclick = () => promote(s);
      for (const b of demo.closest(".plate-preview").nextElementSibling.querySelectorAll("[data-copy-hex]")) {
        b.onclick = async () => {
          try { await navigator.clipboard.writeText(b.dataset.copyHex); ctx.toast("已复制色值"); }
          catch { ctx.toast(b.dataset.copyHex); }
        };
      }
    };
    still();
    return {card, still, group: info.group, search: [number(s),name(s),s.id,info.group,info.english,info.use].join(" ").toLowerCase()};
  });
  function filter() {
    const term = find.value.trim().toLowerCase();
    for (const item of cards) {
      item.card.hidden = !!((group && item.group !== group) || !item.search.includes(term));
    }
    if(favorites.getAttribute("aria-pressed")==="true") cards.forEach(({card})=>{if(!saved.has(card.dataset.plate))card.hidden=true;});
    gallery.querySelector("#plate-empty").hidden = cards.some(i => !i.card.hidden);
  }
  const filters = gallery.querySelectorAll("[data-plate-filter]");
  for (const b of filters) b.onclick = () => {
    group = b.dataset.plateFilter;
    for (const other of filters) {
      other.classList.toggle("on", b === other);
      other.setAttribute("aria-pressed", String(b === other));
    }
    filter();
  };
  find.oninput = filter;
  field.oninput = () => cards.forEach(c => c.still());
}
