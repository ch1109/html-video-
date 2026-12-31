/** 各领域分类图谱：提供 01 九维与 02..18 自身维度的数据缓存、索引构建、词条页与组合页。 */
import { looks, esc } from "./look-api.js";
import { copy, openApply } from "./look-apply.js";
import { coverOf } from "./look-media.js";
import { addRules, hasRule } from "./look-mix.js";
import { drawWall, resolveAspectRatio } from "./look-wall.js";

/** F01 九大独立艺术维度标准中文名兜底映射（与 backend-arch 契约严格一致）。 */
export const F01_AXIS_NAMES = Object.freeze({
  school: "艺术流派",
  medium: "创作媒介",
  form: "表现形式",
  shape: "造型语言",
  craft: "绘制技法",
  mood: "视觉美学",
  culture: "文化地域",
  era: "年代特征",
  tech: "技术表现",
});

export const F01_AXIS_ORDER = Object.freeze([
  "school", "medium", "form", "shape", "craft", "mood", "culture", "era", "tech",
]);

const stores = new Map();
const f01FallbackCache = new WeakMap();

/** 按领域分别取回词表并缓存，之后在本机筛。 */
export const atlas = (field = "01") => {
  const fid = String(field || "01").padStart(2, "0");
  if (!stores.has(fid)) {
    stores.set(
      fid,
      looks.act("atlas", { field: fid }).then((d) => {
        const byId = Object.fromEntries((d.terms || []).map((t) => [t.id, t]));
        (d.terms || []).forEach((t) => { t.toName = byId[t.to]?.name || ""; });
        // 为领域 01 自动规范九轴中文名兜底
        const axes = { ...(d.axes || {}) };
        if (fid === "01") {
          for (const key of F01_AXIS_ORDER) {
            if (axes[key] && !axes[key].name) {
              axes[key] = { ...axes[key], name: F01_AXIS_NAMES[key] };
            }
          }
        }
        return Object.assign(d, {
          field: d.field || fid,
          axes,
          byId,
          sub: Object.fromEntries((d.subs || []).map((s) => [s.id, s])),
          group: Object.fromEntries((d.groups || []).map((g) => [g.id, g])),
        });
      }).catch((e) => { stores.delete(fid); throw e; })
    );
  }
  return stores.get(fid);
};

export const TABS = [["effect", "看效果"], ["feel", "按特征找"], ["terms", "专业分类"]];
const live = (t) => !["alias", "moved", "archive"].includes(t.state);
const asList = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const pics = (v, t) => (t.links || []).filter((l) => v.names[l.id] && coverOf(v.data, v.names[l.id]).poster);
const refOf = (t) => `${t.id}@${t.rev || 1}`;
const line = (t) => t.say || "待考据";
const cleanLabel = (s) => String(s || "").replace(/[（(]入口[一二三四五六七八九十\d]+[）)]/g, "").trim();

/**
 * 构建资产 -> 维度值映射兜底（当 backend 尚未在 catalog item 中返回 f01Dims 或某领域维度时平滑启用）。
 * 返回 { assetDims: Map<assetId, Record<axisKey, Set<string>>>, assetSubs: Map<assetId, Set<string>>, axisValues: Record<axisKey, Array<{val, count}>> }
 */
export function buildAtlasIndex(d, liveItemsById = null) {
  if (!d) return { assetDims: new Map(), assetSubs: new Map(), axisOrder: [], axisOptions: {} };
  if (f01FallbackCache.has(d) && !liveItemsById) return f01FallbackCache.get(d);

  const fid = String(d.field || "01").padStart(2, "0");
  const isF01 = fid === "01";
  const axisKeys = isF01
    ? [...F01_AXIS_ORDER.filter((k) => d.axes?.[k]), ...Object.keys(d.axes || {}).filter((k) => !F01_AXIS_ORDER.includes(k))]
    : Object.keys(d.axes || {});

  const assetDims = new Map();
  const assetSubs = new Map();
  const axisValSet = Object.fromEntries(axisKeys.map((k) => [k, new Set()]));

  for (const t of (d.terms || []).filter(live)) {
    const tDims = t.dimValues || {};
    const linkedAssets = (t.links || []).map((l) => l.id).filter(Boolean);
    const hasDimData = axisKeys.some((k) => asList(tDims[k]).length > 0);

    // 统计词条层取值
    if (hasDimData) {
      for (const k of axisKeys) {
        for (const val of asList(tDims[k])) axisValSet[k].add(val);
      }
    } else if (t.axis && axisValSet[t.axis] && t.name) {
      axisValSet[t.axis].add(t.name);
    }

    for (const aid of linkedAssets) {
      if (liveItemsById && !liveItemsById[aid]) continue;
      let dm = assetDims.get(aid);
      if (!dm) { dm = {}; assetDims.set(aid, dm); }
      let sm = assetSubs.get(aid);
      if (!sm) { sm = new Set(); assetSubs.set(aid, sm); }
      if (t.sub) sm.add(t.sub);
      (t.also || []).forEach((s) => sm.add(s));

      if (hasDimData) {
        for (const k of axisKeys) {
          const vals = asList(tDims[k]);
          if (!vals.length) continue;
          if (!dm[k]) dm[k] = new Set();
          vals.forEach((v) => dm[k].add(v));
        }
      } else if (t.axis && axisKeys.includes(t.axis) && t.name) {
        if (!dm[t.axis]) dm[t.axis] = new Set();
        dm[t.axis].add(t.name);
      }
    }
  }

  // 同时纳入 backend 显式返回的 axes[k].values
  const axisOptions = {};
  for (const k of axisKeys) {
    const fromAxis = Array.isArray(d.axes?.[k]?.values) ? d.axes[k].values : [];
    const merged = new Set([...fromAxis, ...axisValSet[k]]);
    axisOptions[k] = [...merged];
  }

  const res = { assetDims, assetSubs, axisOrder: axisKeys, axisOptions };
  if (!liveItemsById) f01FallbackCache.set(d, res);
  return res;
}

/** 获取指定领域某词条的代表图比例卡片（使用真实画幅 --ar，不再强制 16:10）。 */
const shot = (v, attr, name, say, asset, near) => {
  const item = v.names[asset];
  const c = coverOf(v.data, item);
  const imgSrc = c.pair ? (c.pair[1] || c.pair[0]) : c.poster;
  const ar = resolveAspectRatio(item, v.data);
  return `<li class="lk-card" data-id="${esc(asset)}"><button type="button" class="lk-card-main" ${attr}><span class="lk-pic" style="--ar:${ar}"><img src="${imgSrc}" alt="${esc(name)}" loading="lazy" decoding="async"></span><span class="lk-cap"><span class="lk-cap-row"><b>${esc(name)}</b>${near ? "<i>相近</i>" : ""}</span><small>${esc(say)}</small></span></button></li>`;
};
const termShot = (v) => (t) => { const l = pics(v, t)[0]; return shot(v, `data-term="${t.id}"`, t.name, line(t), l.id, l.role === "near"); };

/** 没图的用一行文字，不留空白大框。 */
const word = (t) => `<li><button type="button" data-term="${t.id}"><b>${esc(t.name)}</b>${t.say ? `<span>${esc(t.say)}</span>` : ""}<small>${t.state === "alias" ? `就是「${esc(t.toName)}」` : t.state === "moved" ? "已移到别的领域" : t.state === "archive" ? "已归档" : `${t.say ? "" : "待考据，"}待补图`}</small></button></li>`;

/** 一组词：有图的在前，没图的在后，已归档、并走和移走的放最后。 */
function drawTerms(host, v, rows) {
  const on = rows.filter(live), seen = on.filter((t) => pics(v, t).length), bare = on.filter((t) => !pics(v, t).length), gone = rows.filter((t) => !live(t));
  const stop = seen.length ? drawWall(host, seen, termShot(v), {}, { data: v.data, getAspect: (t) => resolveAspectRatio(v.names[pics(v, t)[0]?.id], v.data) }) : () => {};
  host.insertAdjacentHTML("beforeend", (bare.length ? `<ul class="at-words">${bare.map(word).join("")}</ul>` : "") + (gone.length ? `<h3 class="at-gone">已归档、并走或移走的</h3><ul class="at-words">${gone.map(word).join("")}</ul>` : ""));
  return stop;
}

const tabsOf = (fid, d) => (fid === "01"
  ? TABS
  : [...(d.combos?.length ? [["effect", "看效果"]] : []), ["terms", "专业分类"], ["dims", "按维度筛"]]);

/** 保留旧 drawAtlas 导出以兼容历史直链与内部调用（新发现页已直接扁平化集成筛选条）。 */
export async function drawAtlas(host, v, m, sync) {
  const fid = m.g || "01", d = await atlas(fid);
  if (!host.isConnected) return () => {};
  const list = tabsOf(fid, d), fallback = fid === "01" ? "effect" : "terms";
  const tab = list.some(([k]) => k === m.v) ? m.v : fallback, s = d.status;
  const foot = fid === "01"
    ? `共 ${s.total} 个词，已考据 ${s.studied} 个，${s.pictures.demo} 个有示范图。`
    : `共 ${s.total} 个词，分 ${d.groups.length} 个大类 ${d.subs.length} 个小类。`;
  host.innerHTML = `<div class="lk-doors at-tabs" role="group" aria-label="怎么找${esc(d.name || "图片风格")}">${list.map(([k, n]) => `<button type="button" data-at="${k}" aria-pressed="${tab === k}">${n}</button>`).join("")}</div><div class="at-body"></div>
    <p class="lk-gap">${foot}</p>`;
  const box = host.querySelector(".at-body"), halts = [];
  const go = (p, focus) => { halts.splice(0).forEach((f) => f()); Object.assign(m, p, { shown: 0 }); sync(); drawAtlas(host, v, m, sync).then((f) => { v.atlasStop = f; host.querySelector(focus)?.focus({ preventScroll: true }); }); };
  host.onclick = (e) => {
    const b = e.target.closest("button"), x = b?.dataset || {};
    if (x.at) { e.stopPropagation(); go({ v: x.at, s: "", w: "" }, `[data-at="${x.at}"]`); }
    else if ("sub" in x) { e.stopPropagation(); go({ s: x.sub }, x.sub ? `[data-sub="${x.sub}"]` : "[data-sub]"); }
    else if (x.pickfeel) { e.stopPropagation(); const [k] = x.pickfeel.split(":"), now = m.w.split(",").filter(Boolean); go({ w: (now.includes(x.pickfeel) ? now.filter((y) => y !== x.pickfeel) : [...now.filter((y) => y.split(":")[0] !== k), x.pickfeel]).join(",") }, `[data-pickfeel="${CSS.escape(x.pickfeel)}"]`); }
    else if ("nofeel" in x) { e.stopPropagation(); go({ w: "" }, "[data-pickfeel]"); }
    else if ("mixfeel" in x) { e.stopPropagation(); addRules(chosen(d, m.w).map((c) => ({ ref: c.ref, name: `${c.dim}：${c.name}` }))); v.ctx.toast("这几项特征已加入组合"); }
    else if (x.pickdim) {
      e.stopPropagation();
      const at = x.pickdim.indexOf(":"), k = at > 0 ? x.pickdim.slice(0, at) : "", now = m.w.split(",").filter(Boolean);
      const one = Boolean(d.axes?.[k]?.one);
      const next = now.includes(x.pickdim) ? now.filter((y) => y !== x.pickdim) : [...(one ? now.filter((y) => y.slice(0, y.indexOf(":")) !== k) : now), x.pickdim];
      go({ w: next.join(",") }, `[data-pickdim="${CSS.escape(x.pickdim)}"]`);
    } else if ("nodim" in x) { e.stopPropagation(); go({ w: "" }, "[data-pickdim]"); }
  };
  if (tab === "effect") effect(box, v, d, halts);
  if (tab === "feel") feel(box, v, d, m, halts);
  if (tab === "terms") terms(box, v, d, m, halts);
  if (tab === "dims") dims(box, v, d, m, halts);
  return () => halts.splice(0).forEach((f) => f());
}

function effect(box, v, d, halts) {
  const first = new Set(d.combos.map((c) => c.asset)), one = [];
  for (const t of d.terms.filter(live)) { const l = pics(v, t)[0]; if (l?.role === "demo" && !first.has(l.id)) { first.add(l.id); one.push(t); } }
  const walls = ["", ""].map(() => document.createElement("div"));
  box.append(walls[0]);
  box.insertAdjacentHTML("beforeend", `<h2 class="lk-sideh">单独一种画法</h2>`);
  box.append(walls[1]);
  const used = new Set(), all = d.combos.filter((c) => v.names[c.asset]), shown = all.filter((c) => !used.has(c.asset) && used.add(c.asset)), rest = d.combos.filter((c) => !shown.includes(c));
  halts.push(drawWall(walls[0], shown, (c) => shot(v, `data-combo="${c.id}"`, c.name, c.say, c.asset, c.role !== "demo"), {}, { data: v.data, getAspect: (c) => resolveAspectRatio(v.names[c.asset], v.data) }));
  halts.push(drawWall(walls[1], one, termShot(v), {}, { data: v.data, getAspect: (t) => resolveAspectRatio(v.names[pics(v, t)[0]?.id], v.data) }));
  if (rest.length) walls[0].insertAdjacentHTML("beforeend", `<ul class="at-words">${rest.map((c) => `<li><button type="button" data-combo="${c.id}"><b>${esc(c.name)}</b><span>${esc(c.say)}</span><small>待补图</small></button></li>`).join("")}</ul>`);
}

const ATLAS_HUE_CLASS = { warm: "is-warm", cool: "is-cool", mono: "is-mono", many: "is-sand" };
const chosen = (d, w) => w.split(",").filter(Boolean).flatMap((x) => { const [k, i] = x.split(":"), dim = d.feel.dims.find((y) => y.id === k), val = dim?.values.find((y) => y.id === i); return val ? [{ k, i, dim: dim.name, name: val.name, ref: `SEE-image-${k}-${i}` }] : []; });

function feel(box, v, d, m, halts) {
  const on = chosen(d, m.w), items = Object.entries(d.feel.items).filter(([i]) => v.names[i] && coverOf(v.data, v.names[i]).poster);
  const hit = (skip) => items.filter(([, x]) => on.every((c) => c.k === skip || x[c.k] === c.i)), rows = hit("");
  const activeDims = d.feel.dims.filter((x) => items.some(([, y]) => y[x.id]));
  const blank = d.feel.dims.filter((x) => !activeDims.includes(x));
  const primaryDim = activeDims.find((x) => x.id === "surface") || activeDims[0];
  const hueDim = activeDims.find((x) => x.id === "hue" && x !== primaryDim);
  const drawerDims = activeDims.filter((x) => x !== primaryDim && x !== hueDim);
  const optsFor = (x) => {
    const pool = hit(x.id);
    return x.values.map((y) => [y, pool.filter(([, z]) => z[x.id] === y.id).length, on.some((c) => c.k === x.id && c.i === y.id)]).filter(([, n, sel]) => n || sel);
  };
  const primaryOpts = primaryDim ? optsFor(primaryDim) : [];
  const hueOpts = hueDim ? optsFor(hueDim) : [];
  const drawerOnCount = on.filter((c) => drawerDims.some((x) => x.id === c.k)).length;
  const drawerOpen = Boolean(m.atlasFeelDrawer || drawerOnCount > 0);
  const drawerHtml = drawerDims.map((x) => {
    const list = optsFor(x);
    return list.length ? `<div class="lk-feel-row" role="group" aria-label="${esc(x.name)}"><span class="lk-feel-label" aria-hidden="true">${esc(x.name)}</span><div class="lk-feel-opts">${list.map(([y, , sel]) => `<button type="button" class="lk-plain-opt" data-pickfeel="${x.id}:${y.id}" aria-pressed="${sel}" title="${esc(y.say)}">${esc(y.name)}</button>`).join("")}</div></div>` : "";
  }).filter(Boolean).join("");
  box.innerHTML = `<div class="lk-feel lk-feel-slim">
    <div class="lk-micro-filter">
      <div class="lk-filter-links" role="group" aria-label="${esc(primaryDim?.name || "特征")}">
        <button type="button" class="lk-filter-link${!on.some((c) => c.k === primaryDim?.id) ? " is-active" : ""}" data-nofeel aria-pressed="${!on.length}">全部质感</button>
        ${primaryOpts.map(([y, , sel]) => `<button type="button" class="lk-filter-link" data-pickfeel="${primaryDim.id}:${y.id}" aria-pressed="${sel}" title="${esc(y.say)}">${esc(y.name)}</button>`).join("")}
      </div>
      <div class="lk-micro-tools">
        ${hueOpts.length ? `<div class="lk-swatches" role="group" aria-label="${esc(hueDim.name)}"><span>色系</span>${hueOpts.map(([y, , sel]) => `<button type="button" class="lk-swatch-btn${sel ? " is-active" : ""}" data-pickfeel="${hueDim.id}:${y.id}" aria-pressed="${sel}" aria-label="${esc(hueDim.name)}：${esc(y.name)}" title="${esc(y.name)} · ${esc(y.say)}"><span class="lk-swatch-dot ${ATLAS_HUE_CLASS[y.id] || "is-sand"}" aria-hidden="true"></span></button>`).join("")}</div>` : ""}
        ${drawerHtml ? `<button type="button" class="lk-drawer-btn" data-at-drawer aria-expanded="${drawerOpen}">更多特征${drawerOnCount ? ` (${drawerOnCount})` : ""}</button>` : ""}
      </div>
    </div>
    ${drawerHtml ? `<div class="lk-feel-drawer"${drawerOpen ? "" : " hidden"}>${drawerHtml}</div>` : ""}
    <p class="lk-feel-meta" role="status"><span>${rows.length} 张参考画面</span>${on.length ? `<button type="button" class="lk-link" data-nofeel>清空</button><button type="button" class="lk-link" data-mixfeel>把这几项加入组合</button>` : ""}</p>
  </div>${blank.length ? `<p class="lk-gap">${blank.map((x) => esc(x.name)).join("、")}还没给图片标过，暂时不能用来筛。</p>` : ""}<div class="at-hits"></div>`;
  box.querySelector("[data-at-drawer]")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const dr = box.querySelector(".lk-feel-drawer");
    if (!dr) return;
    dr.hidden = !dr.hidden;
    m.atlasFeelDrawer = !dr.hidden;
    e.currentTarget.setAttribute("aria-expanded", String(!dr.hidden));
  });
  const by = {};
  d.terms.filter(live).forEach((t) => t.links.forEach((l) => { if (l.role === "demo") by[l.id] ||= t; }));
  const wall = box.querySelector(".at-hits");
  if (!rows.length) { wall.innerHTML = `<div class="lk-none"><p>这几项加起来没有图，去掉一项试试。</p><button type="button" class="btn" data-nofeel>清空</button></div>`; return; }
  halts.push(drawWall(wall, rows.map(([i]) => i), (i) => { const t = by[i], a = v.names[i]; return shot(v, t ? `data-term="${t.id}"` : `data-open="${i}"`, t?.name || a.name, t?.say || a.line, i, false); }, {}, { data: v.data, getAspect: (i) => resolveAspectRatio(v.names[i], v.data) }));
}

function dims(box, v, d, m, halts) {
  const pool = d.terms.filter(live), axes = Object.entries(d.axes || {});
  const picked = new Map();
  m.w.split(",").filter(Boolean).forEach((x) => {
    const i = x.indexOf(":"), k = i > 0 ? x.slice(0, i) : "", val = i > 0 ? x.slice(i + 1) : "";
    if (k && val && d.axes?.[k]) (picked.get(k) || picked.set(k, []).get(k)).push(val);
  });
  const hit = (skip) => pool.filter((t) => {
    for (const [k, want] of picked) {
      if (k === skip) continue;
      const have = asList(t.dimValues?.[k]);
      if (!have.some((x) => want.includes(x))) return false;
    }
    return true;
  });
  const rows = hit("");
  const built = axes.map(([k, ax]) => {
    const vals = ax.values?.length ? ax.values : [...new Set(pool.flatMap((t) => asList(t.dimValues?.[k])))];
    const base = hit(k), sel = picked.get(k) || [];
    const chips = vals.map((val) => [val, base.filter((t) => asList(t.dimValues?.[k]).includes(val)).length, sel.includes(val)]).filter(([, n, on]) => n || on);
    return chips.length ? { k, ax, chips } : null;
  }).filter(Boolean);
  const first = built[0], rest = built.slice(1);
  const restSelected = rest.reduce((acc, g) => acc + (picked.get(g.k)?.length || 0), 0);
  const drawerOpen = Boolean(m.atlasDimDrawer || restSelected > 0);
  const drawerHtml = rest.map((g) => `<div class="lk-feel-row" role="group" aria-label="${esc(g.ax.name)}" title="${esc(g.ax.ask || "")}"><span class="lk-feel-label" aria-hidden="true">${esc(g.ax.name)}</span><div class="lk-feel-opts">${g.chips.map(([val, n, on]) => `<button type="button" class="lk-plain-opt" data-pickdim="${esc(g.k)}:${esc(val)}" aria-pressed="${on}" title="${esc(g.ax.ask || "")}">${esc(val)} <small class="tnum">${n}</small></button>`).join("")}</div></div>`).join("");
  box.innerHTML = `<div class="lk-feel lk-feel-slim">
    ${first ? `<div class="lk-micro-filter">
      <div class="lk-filter-links" role="group" aria-label="${esc(first.ax.name)}">
        <button type="button" class="lk-filter-link${!picked.size ? " is-active" : ""}" data-nodim aria-pressed="${!picked.size}">全部${esc(first.ax.name)}</button>
        ${first.chips.map(([val, n, on]) => `<button type="button" class="lk-filter-link" data-pickdim="${esc(first.k)}:${esc(val)}" aria-pressed="${on}" title="${esc(first.ax.ask || "")}">${esc(val)} <small class="tnum">${n}</small></button>`).join("")}
      </div>
      ${drawerHtml ? `<div class="lk-micro-tools"><button type="button" class="lk-drawer-btn" data-dim-drawer aria-expanded="${drawerOpen}">更多维度${restSelected ? ` (${restSelected})` : ""}</button></div>` : ""}
    </div>` : ""}
    ${drawerHtml ? `<div class="lk-feel-drawer"${drawerOpen ? "" : " hidden"}>${drawerHtml}</div>` : ""}
    <p class="lk-feel-meta" role="status"><span>共 ${rows.length} 个词条</span>${picked.size ? `<button type="button" class="lk-link" data-nodim>清空</button>` : ""}</p>
  </div><div class="at-hits"></div>`;
  box.querySelector("[data-dim-drawer]")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const dr = box.querySelector(".lk-feel-drawer");
    if (!dr) return;
    dr.hidden = !dr.hidden;
    m.atlasDimDrawer = !dr.hidden;
    e.currentTarget.setAttribute("aria-expanded", String(!dr.hidden));
  });
  const host = box.querySelector(".at-hits");
  if (!rows.length) { host.innerHTML = `<div class="lk-none"><p>这几个条件加起来没有词条，去掉一项试试。</p><button type="button" class="btn" data-nodim>清空</button></div>`; return; }
  halts.push(drawTerms(host, v, rows));
}

function terms(box, v, d, m, halts) {
  const at = m.s, g = d.group[at[0]], inSub = (t, s) => t.sub === s || t.also?.includes(s), count = (s) => d.terms.filter((t) => live(t) && inSub(t, s)).length;
  if (!g) {
    box.innerHTML = `<div class="lk-dir at-dir">${d.groups.map((x) => `<section class="lk-dir-card"><h2><button type="button" data-sub="${x.id}">${esc(cleanLabel(x.name))}</button></h2>${d.subs.filter((s) => s.id[0] === x.id).map((s) => `<button type="button" data-sub="${s.id}"><span>${esc(cleanLabel(s.name))}</span><small class="tnum">${count(s.id)}</small></button>`).join("")}</section>`).join("")}</div>`;
    return;
  }
  const subs = d.subs.filter((s) => s.id[0] === g.id), show = d.sub[at] ? [d.sub[at]] : subs;
  box.innerHTML = `<button type="button" class="lk-back" data-sub="">← 全部大类</button><h2 class="at-title">${esc(cleanLabel(g.name))}</h2>
    ${subs.length > 1 ? `<div class="lk-tabs" role="group" aria-label="小类"><button type="button" data-sub="${g.id}" aria-pressed="${at === g.id}">全部</button>${subs.map((s) => `<button type="button" data-sub="${s.id}" aria-pressed="${at === s.id}">${esc(cleanLabel(s.name))} <small class="tnum">${count(s.id)}</small></button>`).join("")}</div>` : ""}`;
  for (const s of show) {
    if (show.length > 1) box.insertAdjacentHTML("beforeend", `<h3 class="lk-sideh">${esc(cleanLabel(s.name))}</h3>`);
    const wall = document.createElement("div");
    wall.className = "at-group"; box.append(wall);
    halts.push(drawTerms(wall, v, d.terms.filter((t) => inSub(t, s.id))));
  }
}

/** 搜索结果里的词条。 */
export const termHits = (rows) => (rows?.length ? `<h2 class="lk-sideh">专业词条</h2><ul class="at-words">${rows.slice(0, 12).map((t) => `<li><button type="button" data-term="${t.id}"><b>${esc(t.name)}</b>${t.say ? `<span>${esc(t.say)}</span>` : ""}<small>${t.field ? `F${esc(String(t.field).padStart(2, "0"))} · ` : ""}${esc(t.axis)}${t.via ? `，也叫${esc(t.via)}` : ""}${t.say ? "" : "，待考据"}</small></button></li>`).join("")}</ul>` : "");

const lost = (v, text) => { v.body.innerHTML = `<div class="lk-none"><p>${text}</p><button type="button" class="btn" data-a="back">返回</button></div>`; v.body.onclick = (e) => e.target.dataset.a && v.env.go({}); };
const toField = (v, field, p) => { Object.assign(v.memory, { d: "craft", g: field || "01", field: field || "01", l: "", q: "", s: "", w: "", v: "", ...p }); v.env.go({}); };
const choose = (v, rows, name) => { addRules(rows); v.env.onChoose ? v.env.onChoose(name) : openApply(v); };

async function resolveTermAtlas(id) {
  for (const p of stores.values()) {
    try { const cand = await p; if (cand?.byId?.[id]) return cand; } catch { /* 忽略已失败缓存 */ }
  }
  let peek = null;
  try { peek = await looks.act("atlas", { id }); } catch { return null; }
  if (!peek) return null;
  return atlas(peek.field || "01");
}

/** 词条页：画面、一句话、怎么认、和谁混，然后拿走。兼容领域 01 与多领域扩展字段。 */
export async function termView(v, id) {
  const { body, ctx, env } = v;
  const d = await resolveTermAtlas(id);
  if (!body.isConnected) return;
  const t = d?.byId?.[id];
  if (!t) return lost(v, `没有词条 ${esc(id)}。`);
  const fid = d.field || "01", s = d.sub[t.sub], g = s && d.group[s.id[0]];
  const use = d.byId[t.to] && t.state === "alias" ? d.byId[t.to] : t, have = pics(v, use), demo = have.filter((l) => l.role === "demo"), ax = d.axes?.[t.axis], ref = refOf(use);
  const dest = v.data.taxonomy.fields?.find((f) => f.id === t.dest)?.name || "", hero = have[0];
  const gone = t.state === "moved" ? `这个词归在「${esc(dest)}」，不是一种画面风格。${esc(t.why)}。` : t.state === "alias" ? `就是「${esc(use.name)}」的另一个叫法。${esc(t.why)}。` : t.state === "archive" ? `已归档（不再作为独立画面风格使用）：${esc(t.why)}。` : "";
  const dimEntries = Object.entries(t.dimValues || {}).filter(([, val]) => asList(val).length);
  const nearHtml = t.near?.length ? t.near.map((n) => {
    const isTermId = n.id && /^W\d{4}$/.test(String(n.id));
    const dispName = (n.id && d.byId[n.id]?.name) || n.name || n.id || "";
    const label = isTermId
      ? `<button type="button" class="lk-link" data-term="${esc(n.id)}">${esc(dispName)}</button>${n.cross ? `<small class="lk-cross-tag">跨领域</small>` : ""}`
      : `<strong>${esc(dispName)}</strong>${n.cross ? `<small class="lk-cross-tag">跨领域</small>` : ""}`;
    return `<div><dt>别和它混</dt><dd>${label}　${esc(n.diff)}</dd></div>`;
  }).join("") : "";
  const factsHtml = [
    t.aliases?.length ? `<div><dt>别名</dt><dd>${t.aliases.map(esc).join("、")}</dd></div>` : "",
    t.when ? `<div><dt>什么时候用</dt><dd>${esc(t.when)}</dd></div>` : "",
    t.avoid ? `<div><dt>什么时候别用</dt><dd>${esc(t.avoid)}</dd></div>` : "",
    t.displayMode ? `<div><dt>推荐展示</dt><dd>${esc(t.displayMode)}</dd></div>` : "",
    t.pairs?.length ? `<div><dt>常见组合</dt><dd>${asList(t.pairs).map(esc).join("；")}</dd></div>` : "",
    nearHtml,
  ].filter(Boolean).join("");
  const relatedHtml = t.related?.length ? `<section class="at-extra"><h2 class="lk-sideh">关联词条</h2><div class="lk-tabs">${t.related.map((r) => {
    const rid = typeof r === "string" ? r : r?.id || "";
    const rname = (typeof r === "object" && r?.name) || d.byId[rid]?.name || rid;
    return rid ? `<button type="button" data-term="${esc(rid)}">${esc(rname)}</button>` : "";
  }).filter(Boolean).join("")}</div></section>` : "";
  const paramsHtml = t.params?.length ? `<section class="at-extra"><h2 class="lk-sideh">可调参数</h2><ul class="at-param-list">${t.params.map((p) => {
    const name = p["名称"] || p.name || "", range = p["范围"] || p.range || "", eff = p["调了会怎样"] || p.effect || "";
    return `<li><b>${esc(name)}</b>${range ? `<span class="mono">${esc(range)}</span>` : ""}${eff ? `<small>${esc(eff)}</small>` : ""}</li>`;
  }).join("")}</ul></section>` : "";
  const promptHtml = t.prompt ? `<section class="at-extra at-prompt"><div class="at-prompt-head"><h2 class="lk-sideh">通用提示词</h2><button type="button" class="btn btn-sm" data-a="copyprompt">复制提示词</button></div><p>${esc(t.prompt)}</p></section>` : "";

  body.innerHTML = `<article class="lk-page lk-entry at-page"><button type="button" class="lk-back" data-a="back">← 返回</button>
    <div class="at-head${hero ? "" : " at-bare"}">${hero ? `<div class="at-hero"><button type="button" class="at-pic" data-open="${hero.id}" aria-label="打开作品 ${esc(v.names[hero.id].name)}"><img src="${coverOf(v.data, v.names[hero.id]).poster}" alt="${esc(v.names[hero.id].name)}"></button><p class="lk-fine">${demo.length ? "" : "相近参考："}${esc(hero.note)}</p></div>` : ""}
      <div>${s && g ? `<p class="lk-id"><button type="button" class="lk-link" data-sub="${s.id}">${esc(g.name)}，${esc(s.name)}</button></p>` : ""}
        <h1 tabindex="-1">${esc(t.name)}</h1>${t.en ? `<p class="at-en" lang="en">${esc(t.en)}</p>` : ""}
        <p class="lk-line">${gone || (t.say ? esc(t.say) : `还没有考据，目前只有名称和暂定的归类（${esc(ax?.name || t.axis || "")}）。`)}</p>
        ${dimEntries.length ? `<ul class="at-dims" aria-label="维度取值">${dimEntries.map(([k, val]) => `<li><span>${esc(d.axes?.[k]?.name || F01_AXIS_NAMES[k] || k)}</span><b>${esc(asList(val).join("、"))}</b></li>`).join("")}</ul>` : ""}
        ${t.plain?.length ? `<p class="at-plain"><b>常被说成：</b>${t.plain.map(esc).join(" / ")}</p>` : ""}
        ${hero || t.state === "moved" || t.state === "archive" ? "" : `<p class="at-nopic">待补图</p>`}${t.signs ? `<ul class="at-signs">${t.signs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
        ${t.state === "variant" ? `<p>属于 <button type="button" class="lk-link" data-term="${t.to}">${esc(t.toName)}</button>。${esc(t.why)}。</p>` : ""}${t.state === "doubt" ? `<p>证据不足：${esc(t.why)}。</p>` : ""}
        ${factsHtml ? `<dl class="lk-facts">${factsHtml}</dl>` : ""}
        ${relatedHtml}
        ${t.state === "alias" ? `<div class="lk-acts lk-acts2"><button type="button" class="btn btn-primary" data-term="${use.id}">看「${esc(use.name)}」</button></div>` : t.state === "moved" || t.state === "archive" ? "" : `<div class="lk-acts lk-acts2"><button type="button" class="btn btn-primary" data-a="mix">${hasRule(ref) ? "已在组合里" : "加入组合"}</button><button type="button" class="btn" data-a="use">应用到作品</button></div>`}
        ${paramsHtml}${promptHtml}
        ${t.sources || t.from ? `<details class="at-src"><summary>来历和来源</summary>${t.from ? `<p>${esc(t.from)}</p>` : ""}<ul>${(t.sources || []).map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a><br>${esc(x.says)}</li>`).join("")}</ul></details>` : ""}</div></div>
    ${have.length > 1 ? `<section><h2 class="lk-sideh">更多画面</h2><ul class="lk-wall lk-cards-grid">${have.slice(1).map((l) => shot(v, `data-open="${l.id}"`, v.names[l.id].name, l.note, l.id, l.role === "near")).join("")}</ul></section>` : ""}
    ${(() => { const mine = (d.combos || []).filter((c) => c.parts.some((p) => p.id === use.id) && v.names[c.asset]); return mine.length ? `<section><h2 class="lk-sideh">用到它的完整效果</h2><ul class="lk-wall lk-cards-grid">${mine.map((c) => shot(v, `data-combo="${c.id}"`, c.name, c.say, c.asset, c.role !== "demo")).join("")}</ul></section>` : ""; })()}</article>`;
  body.onclick = (e) => {
    const b = e.target.closest("button"), x = b?.dataset || {};
    if (x.open) env.go({ id: x.open });
    else if (x.term) env.go({ term: x.term });
    else if (x.combo) env.go({ combo: x.combo });
    else if (x.sub) toField(v, fid, { sub: x.sub, s: x.sub });
    else if (x.a === "back") env.go({});
    else if (x.a === "copyprompt" && t.prompt) copy(ctx, t.prompt, `已复制「${t.name}」的通用提示词`);
    else if (x.a === "mix") { addRules([{ ref, name: use.name }]); b.textContent = "已在组合里"; ctx.toast(`「${use.name}」已加入组合`); }
    else if (x.a === "use") choose(v, [{ ref, name: use.name }], use.name);
  };
}

/** 组合页：一个完整效果拆成几项，每项都能换掉或去掉，再用到作品里。 */
export async function comboView(v, id) {
  const d = await atlas("01"), c = d.combos.find((x) => x.id === id), { body, env, ctx } = v;
  if (!body.isConnected) return;
  if (!c) return lost(v, "没有这个组合。");
  const seen = (p) => p.axis.startsWith("see-");
  let parts = c.parts.map((p) => ({ ...p }));
  const swaps = (p) => {
    const taken = new Set(parts.map((x) => x.id));
    if (seen(p)) { const k = p.axis.slice(4); return d.feel.dims.find((x) => x.id === k).values.map((x) => ({ id: `SEE-image-${k}-${x.id}`, name: x.name })).filter((x) => x.id === p.id || !taken.has(x.id)).map(opt(p)).join(""); }
    const mates = d.terms.filter((t) => live(t) && t.axis === p.axis && (t.id === p.id || (t.state === "own" && !taken.has(t.id))));
    return d.subs.map((s) => [s, mates.filter((t) => t.sub === s.id)]).filter(([, r]) => r.length).map(([s, r]) => `<optgroup label="${esc(s.name)}">${r.map(opt(p)).join("")}</optgroup>`).join("");
  };
  const opt = (p) => (t) => `<option value="${t.id}"${t.id === p.id ? " selected" : ""}>${esc(t.name)}</option>`;
  body.innerHTML = `<article class="lk-page lk-entry at-page"><button type="button" class="lk-back" data-a="back">← 返回</button>
    <div class="at-head"><div class="at-hero"><button type="button" class="at-pic" data-open="${c.asset}" aria-label="打开作品 ${esc(v.names[c.asset]?.name)}"><img src="${coverOf(v.data, v.names[c.asset]).poster}" alt="${esc(v.names[c.asset]?.name)}"></button>${c.role === "demo" ? "" : `<p class="lk-fine">相近参考，不是这个组合画出来的。${c.note ? `${esc(c.note)}。` : ""}</p>`}</div>
      <div><h1 tabindex="-1">${esc(c.name)}</h1><p class="lk-line">${esc(c.say)}</p><ul class="at-parts" aria-label="由这几项组成"></ul><p class="at-note lk-fine" role="status"></p>
        <div class="lk-acts lk-acts2"><button type="button" class="btn btn-primary" data-a="use">应用到作品</button><button type="button" class="btn" data-a="mix">加入组合</button><button type="button" class="btn btn-ghost" data-a="reset" hidden>恢复原样</button></div></div></div></article>`;
  const list = body.querySelector(".at-parts");
  const isUsablePart = (p) => seen(p) || d.byId[p.id]?.state === "own";
  const partBadge = (p) => {
    const t = d.byId[p.id];
    if (!t) return "跨领域/未加载";
    return d.states?.[t.state] || "待确认";
  };
  const draw = () => {
    list.innerHTML = parts.map((p, n) => {
      const control = isUsablePart(p)
        ? `<select class="select" data-n="${n}">${swaps(p)}</select>`
        : `<span class="at-part-ro" data-ro="${n}" title="${esc(d.byId[p.id]?.why || "该词条非独立确认状态，暂只读展示")}">${esc(p.name)} <small class="lk-fine">（${esc(partBadge(p))}，只读）</small></span>`;
      return `<li><label><span>${esc(p.axisName)}</span>${control}</label><button type="button" class="btn btn-ghost btn-sm" data-cut="${n}" aria-label="去掉${esc(p.axisName)}：${esc(p.name)}">去掉</button></li>`;
    }).join("");
    const usable = parts.filter(isUsablePart);
    const degraded = parts.length - usable.length;
    const raw = parts.filter((p) => d.byId[p.id]?.state === "raw").length, same = parts.map((p) => p.id).join() === c.parts.map((p) => p.id).join();
    body.querySelector(".at-note").textContent = !parts.length ? "已经全去掉了。" : `${same ? "" : "和上面的画面已经不一样了。"}${degraded ? `其中 ${degraded} 项非独立词条，已降级为只读徽标，应用时不会带走死链。` : ""}${raw ? `其中 ${raw} 项还没考据，交给 Agent 时只有名称。` : ""}`;
    body.querySelector("[data-a=reset]").hidden = same;
    ["use", "mix"].forEach((k) => { body.querySelector(`[data-a=${k}]`).disabled = !usable.length; });
  };
  draw();
  const rows = () => parts.filter(isUsablePart).map((p) => ({ ref: p.ref, name: seen(p) ? `${p.axisName}：${p.name}` : p.name }));
  body.onchange = (e) => {
    const n = e.target.dataset.n;
    if (n === undefined) return;
    const to = e.target.value, t = d.byId[to];
    parts[n] = { ...parts[n], id: to, ref: t ? refOf(t) : to, name: e.target.selectedOptions[0].textContent };
    draw(); (list.querySelector(`[data-n="${n}"]`) || list.querySelector(`[data-cut="${n}"]`))?.focus();
  };
  body.onclick = (e) => {
    const b = e.target.closest("button"), x = b?.dataset || {};
    if (x.open) env.go({ id: x.open });
    else if (x.cut) { parts.splice(Number(x.cut), 1); draw(); (list.querySelector(`[data-cut="${Math.min(Number(x.cut), parts.length - 1)}"]`) || body.querySelector("[data-a=reset]")).focus(); }
    else if (x.a === "back") env.go({});
    else if (x.a === "reset") { parts = c.parts.map((p) => ({ ...p })); draw(); (list.querySelector("select") || list.querySelector("[data-cut]"))?.focus(); }
    else if (x.a === "mix") { const useRows = rows(); addRules(useRows); ctx.toast(`「${c.name}」的 ${useRows.length} 项已加入组合`); }
    else if (x.a === "use") choose(v, rows(), c.name);
  };
}
