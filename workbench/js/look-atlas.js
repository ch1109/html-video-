/** 图片风格的三种找法：看效果、按特征找、专业分类；以及词条页和组合页。没考据、没图的都照实写。 */
import { looks, esc } from "./look-api.js";
import { openApply } from "./look-apply.js";
import { coverOf } from "./look-media.js";
import { addRules, hasRule } from "./look-mix.js";
import { drawWall } from "./look-wall.js";

let store = null;
/** 词表一次取回，之后在本机筛。 */
export const atlas = () => (store ||= looks.act("atlas").then((d) => {
  const byId = Object.fromEntries(d.terms.map((t) => [t.id, t]));
  d.terms.forEach((t) => { t.toName = byId[t.to]?.name || ""; });
  return Object.assign(d, { byId, sub: Object.fromEntries(d.subs.map((s) => [s.id, s])), group: Object.fromEntries(d.groups.map((g) => [g.id, g])) });
}).catch((e) => { store = null; throw e; }));

export const TABS = [["effect", "看效果"], ["feel", "按特征找"], ["terms", "专业分类"]];
const live = (t) => !["alias", "moved"].includes(t.state);
const pics = (v, t) => t.links.filter((l) => v.names[l.id] && coverOf(v.data, v.names[l.id]).poster);
const refOf = (t) => `${t.id}@${t.rev || 1}`;
const line = (t) => t.say || "待考据";

/** 画面卡。图只是相近参考时，直接写在卡上。 */
const shot = (v, attr, name, say, asset, near, span) => `<li class="lk-card" style="--span:${span}"><button type="button" class="lk-card-main" ${attr}><span class="lk-pic"><img src="${coverOf(v.data, v.names[asset]).poster}" alt="" loading="lazy" decoding="async"></span><span class="lk-cap"><span><b>${esc(name)}</b>${near ? "<i>相近参考</i>" : ""}<small>${esc(say)}</small></span></span></button></li>`;
const termShot = (v) => (t, span) => { const l = pics(v, t)[0]; return shot(v, `data-term="${t.id}"`, t.name, line(t), l.id, l.role === "near", span); };
/** 没图的用一行文字，不留空白大框。 */
const word = (t) => `<li><button type="button" data-term="${t.id}"><b>${esc(t.name)}</b>${t.say ? `<span>${esc(t.say)}</span>` : ""}<small>${t.state === "alias" ? `就是「${esc(t.toName)}」` : t.state === "moved" ? "已移到别的领域" : `${t.say ? "" : "待考据，"}待补图`}</small></button></li>`;
/** 一组词：有图的在前，没图的在后，并走和移走的放最后。 */
function drawTerms(host, v, rows) {
  const on = rows.filter(live), seen = on.filter((t) => pics(v, t).length), bare = on.filter((t) => !pics(v, t).length), gone = rows.filter((t) => !live(t));
  const stop = seen.length ? drawWall(host, seen, termShot(v), {}) : () => {};
  host.insertAdjacentHTML("beforeend", (bare.length ? `<ul class="at-words">${bare.map(word).join("")}</ul>` : "") + (gone.length ? `<h3 class="at-gone">并到别处的</h3><ul class="at-words">${gone.map(word).join("")}</ul>` : ""));
  return stop;
}

export async function drawAtlas(host, v, m, sync) {
  const d = await atlas(), tab = TABS.some(([k]) => k === m.v) ? m.v : "effect";
  if (!host.isConnected) return () => {};
  const s = d.status;
  host.innerHTML = `<div class="lk-doors at-tabs" role="group" aria-label="怎么找图片风格">${TABS.map(([k, n]) => `<button type="button" data-at="${k}" aria-pressed="${tab === k}">${n}</button>`).join("")}</div><div class="at-body"></div>
    <p class="lk-gap">共 ${s.total} 个词，已考据 ${s.studied} 个，${s.pictures.demo} 个有示范图。<button type="button" class="lk-link" data-v="works">原来的 26 种做法和作品</button></p>`;
  const box = host.querySelector(".at-body"), halts = [];
  const go = (p, focus) => { halts.splice(0).forEach((f) => f()); Object.assign(m, p, { shown: 0 }); sync(); drawAtlas(host, v, m, sync).then((f) => { v.atlasStop = f; host.querySelector(focus)?.focus({ preventScroll: true }); }); };
  host.onclick = (e) => {
    const b = e.target.closest("button"), x = b?.dataset || {};
    if (x.at) { e.stopPropagation(); go({ v: x.at, s: "", w: "" }, `[data-at="${x.at}"]`); }
    else if ("sub" in x) { e.stopPropagation(); go({ s: x.sub }, x.sub ? `[data-sub="${x.sub}"]` : "[data-sub]"); }
    else if (x.pickfeel) { e.stopPropagation(); const [k] = x.pickfeel.split(":"), now = m.w.split(",").filter(Boolean); go({ w: (now.includes(x.pickfeel) ? now.filter((y) => y !== x.pickfeel) : [...now.filter((y) => y.split(":")[0] !== k), x.pickfeel]).join(",") }, `[data-pickfeel="${x.pickfeel}"]`); }
    else if ("nofeel" in x) { e.stopPropagation(); go({ w: "" }, "[data-pickfeel]"); }
    else if ("mixfeel" in x) { e.stopPropagation(); addRules(chosen(d, m.w).map((c) => ({ ref: c.ref, name: `${c.dim}：${c.name}` }))); v.ctx.toast("这几项特征已加入组合"); }
  };
  if (tab === "effect") effect(box, v, d, halts);
  if (tab === "feel") feel(box, v, d, m, halts);
  if (tab === "terms") terms(box, v, d, m, halts);
  return () => halts.splice(0).forEach((f) => f());
}

function effect(box, v, d, halts) {
  const first = new Set(d.combos.map((c) => c.asset)), one = [];
  for (const t of d.terms.filter(live)) { const l = pics(v, t)[0]; if (l?.role === "demo" && !first.has(l.id)) { first.add(l.id); one.push(t); } }
  const walls = ["", ""].map(() => document.createElement("div"));
  box.append(walls[0]);
  box.insertAdjacentHTML("beforeend", `<h2 class="lk-sideh">单独一种画法</h2>`);
  box.append(walls[1]);
  // 两个效果借了同一张参考图时，只放一张，另一个写成文字，免得看着像重复
  const used = new Set(), all = d.combos.filter((c) => v.names[c.asset]), shown = all.filter((c) => !used.has(c.asset) && used.add(c.asset)), rest = d.combos.filter((c) => !shown.includes(c));
  halts.push(drawWall(walls[0], shown, (c, span) => shot(v, `data-combo="${c.id}"`, c.name, c.say, c.asset, c.role !== "demo", span), {}));
  halts.push(drawWall(walls[1], one, termShot(v), {}));
  if (rest.length) walls[0].insertAdjacentHTML("beforeend", `<ul class="at-words">${rest.map((c) => `<li><button type="button" data-combo="${c.id}"><b>${esc(c.name)}</b><span>${esc(c.say)}</span><small>待补图</small></button></li>`).join("")}</ul>`);
}

const chosen = (d, w) => w.split(",").filter(Boolean).flatMap((x) => { const [k, i] = x.split(":"), dim = d.feel.dims.find((y) => y.id === k), val = dim?.values.find((y) => y.id === i); return val ? [{ k, i, dim: dim.name, name: val.name, ref: `SEE-image-${k}-${i}` }] : []; });
function feel(box, v, d, m, halts) {
  const on = chosen(d, m.w), items = Object.entries(d.feel.items).filter(([i]) => v.names[i] && coverOf(v.data, v.names[i]).poster);
  const hit = (skip) => items.filter(([, x]) => on.every((c) => c.k === skip || x[c.k] === c.i)), rows = hit("");
  const blank = d.feel.dims.filter((x) => !items.some(([, y]) => y[x.id]));
  box.innerHTML = `<div class="lk-feel">${d.feel.dims.filter((x) => !blank.includes(x)).map((x) => { const pool = hit(x.id); return `<div role="group" aria-label="${esc(x.name)}"><span aria-hidden="true">${esc(x.name)}</span>${x.values.map((y) => [y, pool.filter(([, z]) => z[x.id] === y.id).length, on.some((c) => c.k === x.id && c.i === y.id)]).filter(([, n, sel]) => n || sel).map(([y, , sel]) => `<button type="button" data-pickfeel="${x.id}:${y.id}" aria-pressed="${sel}" title="${esc(y.say)}">${esc(y.name)}</button>`).join("")}</div>`; }).join("")}
    <p role="status">${rows.length} 张${on.length ? `<button type="button" class="lk-link" data-nofeel>清空</button><button type="button" class="lk-link" data-mixfeel>把这几项加入组合</button>` : ""}</p></div>${blank.length ? `<p class="lk-gap">${blank.map((x) => esc(x.name)).join("、")}还没给图片标过，暂时不能用来筛。</p>` : ""}<div class="at-hits"></div>`;
  const by = {};
  d.terms.filter(live).forEach((t) => t.links.forEach((l) => { if (l.role === "demo") by[l.id] ||= t; }));
  const wall = box.querySelector(".at-hits");
  if (!rows.length) { wall.innerHTML = `<div class="lk-none"><p>这几项加起来没有图，去掉一项试试。</p><button type="button" class="btn" data-nofeel>清空</button></div>`; return; }
  halts.push(drawWall(wall, rows.map(([i]) => i), (i, span) => { const t = by[i], a = v.names[i]; return shot(v, t ? `data-term="${t.id}"` : `data-open="${i}"`, t?.name || a.name, t?.say || a.line, i, false, span); }, {}));
}

function terms(box, v, d, m, halts) {
  const at = m.s, g = d.group[at[0]], inSub = (t, s) => t.sub === s || t.also?.includes(s), count = (s) => d.terms.filter((t) => live(t) && inSub(t, s)).length;
  if (!g) {
    box.innerHTML = `<div class="lk-dir at-dir">${d.groups.map((x) => `<section><h2><button type="button" data-sub="${x.id}">${esc(x.name)}</button></h2>${d.subs.filter((s) => s.id[0] === x.id).map((s) => `<button type="button" data-sub="${s.id}"><span>${esc(s.name)}</span><small>${count(s.id)}</small></button>`).join("")}</section>`).join("")}</div>`;
    return;
  }
  const subs = d.subs.filter((s) => s.id[0] === g.id), show = d.sub[at] ? [d.sub[at]] : subs;
  box.innerHTML = `<button type="button" class="lk-back" data-sub="">← 全部大类</button><h2 class="at-title">${esc(g.name)}</h2>
    ${subs.length > 1 ? `<div class="lk-tabs" role="group" aria-label="小类"><button type="button" data-sub="${g.id}" aria-pressed="${at === g.id}">全部</button>${subs.map((s) => `<button type="button" data-sub="${s.id}" aria-pressed="${at === s.id}">${esc(s.name)} <small>${count(s.id)}</small></button>`).join("")}</div>` : ""}`;
  for (const s of show) {
    if (show.length > 1) box.insertAdjacentHTML("beforeend", `<h3 class="lk-sideh">${esc(s.name)}</h3>`);
    const wall = document.createElement("div");
    wall.className = "at-group"; box.append(wall);
    halts.push(drawTerms(wall, v, d.terms.filter((t) => inSub(t, s.id))));
  }
}

/** 搜索结果里的词条。 */
export const termHits = (rows) => (rows?.length ? `<h2 class="lk-sideh">专业词条</h2><ul class="at-words">${rows.slice(0, 6).map((t) => `<li><button type="button" data-term="${t.id}"><b>${esc(t.name)}</b>${t.say ? `<span>${esc(t.say)}</span>` : ""}<small>${esc(t.axis)}${t.via ? `，也叫${esc(t.via)}` : ""}${t.say ? "" : "，待考据"}</small></button></li>`).join("")}</ul>` : "");

const lost = (v, text) => { v.body.innerHTML = `<div class="lk-none"><p>${text}</p><button type="button" class="btn" data-a="back">返回</button></div>`; v.body.onclick = (e) => e.target.dataset.a && v.env.go({}); };
const toField = (v, p) => { Object.assign(v.memory, { d: "craft", g: v.data.taxonomy.fields?.find((f) => f.atlas)?.id || "", l: "", q: "", s: "", w: "", v: "terms", ...p }); v.env.go({}); };
const choose = (v, rows, name) => { addRules(rows); v.env.onChoose ? v.env.onChoose(name) : openApply(v); };

/** 词条页：画面、一句话、怎么认、和谁混，然后拿走。 */
export async function termView(v, id) {
  const d = await atlas(), t = d.byId[id], { body, ctx, env } = v;
  if (!body.isConnected) return;
  if (!t) return lost(v, `没有词条 ${esc(id)}。`);
  const s = d.sub[t.sub], use = d.byId[t.to] && t.state === "alias" ? d.byId[t.to] : t, have = pics(v, use), demo = have.filter((l) => l.role === "demo"), ax = d.axes[t.axis], ref = refOf(use);
  const dest = v.data.taxonomy.fields?.find((f) => f.id === t.dest)?.name || "", hero = have[0];
  const gone = t.state === "moved" ? `这个词归在「${esc(dest)}」，不是一种画面风格。${esc(t.why)}。` : t.state === "alias" ? `就是「${esc(use.name)}」的另一个叫法。${esc(t.why)}。` : "";
  body.innerHTML = `<article class="lk-page lk-entry at-page"><button type="button" class="lk-back" data-a="back">← 返回</button>
    <div class="at-head${hero ? "" : " at-bare"}">${hero ? `<div class="at-hero">` : ""}${hero ? `<button type="button" class="at-pic" data-open="${hero.id}" aria-label="打开作品 ${esc(v.names[hero.id].name)}"><img src="${coverOf(v.data, v.names[hero.id]).poster}" alt="${esc(v.names[hero.id].name)}"></button><p class="lk-fine">${demo.length ? "" : "相近参考："}${esc(hero.note)}</p></div>` : ""}
      <div><p class="lk-id"><button type="button" class="lk-link" data-sub="${s.id}">${esc(d.group[s.id[0]].name)}，${esc(s.name)}</button></p>
        <h1 tabindex="-1">${esc(t.name)}</h1>${t.en ? `<p class="at-en" lang="en">${esc(t.en)}</p>` : ""}
        <p class="lk-line">${gone || (t.say ? esc(t.say) : `还没有考据，目前只有名称和暂定的归类（${esc(ax.name)}）。`)}</p>
        ${hero || t.state === "moved" ? "" : `<p class="at-nopic">待补图</p>`}${t.signs ? `<ul class="at-signs">${t.signs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
        ${t.state === "variant" ? `<p>属于 <button type="button" class="lk-link" data-term="${t.to}">${esc(t.toName)}</button>。${esc(t.why)}。</p>` : ""}${t.state === "doubt" ? `<p>证据不足：${esc(t.why)}。</p>` : ""}
        ${t.near?.length ? `<dl class="lk-facts">${t.near.map((n) => `<div><dt>别和它混</dt><dd><button type="button" class="lk-link" data-term="${n.id}">${esc(d.byId[n.id].name)}</button>　${esc(n.diff)}</dd></div>`).join("")}</dl>` : ""}
        ${t.state === "alias" ? `<div class="lk-acts lk-acts2"><button type="button" class="btn btn-primary" data-term="${use.id}">看「${esc(use.name)}」</button></div>` : t.state === "moved" ? "" : `<div class="lk-acts lk-acts2"><button type="button" class="btn btn-primary" data-a="mix">${hasRule(ref) ? "已在组合里" : "加入组合"}</button><button type="button" class="btn" data-a="use">应用到作品</button></div>`}
        ${t.sources || t.from ? `<details class="at-src"><summary>来历和来源</summary>${t.from ? `<p>${esc(t.from)}</p>` : ""}<ul>${(t.sources || []).map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a><br>${esc(x.says)}</li>`).join("")}</ul></details>` : ""}</div></div>
    ${have.length > 1 ? `<section><h2 class="lk-sideh">更多画面</h2><ul class="lk-wall lk-cards-grid">${have.slice(1).map((l) => shot(v, `data-open="${l.id}"`, v.names[l.id].name, l.note, l.id, l.role === "near", 4)).join("")}</ul></section>` : ""}
    ${(() => { const mine = d.combos.filter((c) => c.parts.some((p) => p.id === use.id) && v.names[c.asset]); return mine.length ? `<section><h2 class="lk-sideh">用到它的完整效果</h2><ul class="lk-wall lk-cards-grid">${mine.map((c) => shot(v, `data-combo="${c.id}"`, c.name, c.say, c.asset, c.role !== "demo", 4)).join("")}</ul></section>` : ""; })()}</article>`;
  body.onclick = (e) => {
    const b = e.target.closest("button"), x = b?.dataset || {};
    if (x.open) env.go({ id: x.open });
    else if (x.term) env.go({ term: x.term });
    else if (x.combo) env.go({ combo: x.combo });
    else if (x.sub) toField(v, { s: x.sub });
    else if (x.a === "back") env.go({});
    else if (x.a === "mix") { addRules([{ ref, name: use.name }]); b.textContent = "已在组合里"; ctx.toast(`「${use.name}」已加入组合`); }
    else if (x.a === "use") choose(v, [{ ref, name: use.name }], use.name);
  };
}

/** 组合页：一个完整效果拆成几项，每项都能换掉或去掉，再用到作品里。 */
export async function comboView(v, id) {
  const d = await atlas(), c = d.combos.find((x) => x.id === id), { body, env, ctx } = v;
  if (!body.isConnected) return;
  if (!c) return lost(v, "没有这个组合。");
  const seen = (p) => p.axis.startsWith("see-");
  let parts = c.parts.map((p) => ({ ...p }));
  /** 同一个维度里能换的。换了还是一项，不会撞上“同一处只能一种”。 */
  const swaps = (p) => {
    const taken = new Set(parts.map((x) => x.id));
    if (seen(p)) { const k = p.axis.slice(4); return d.feel.dims.find((x) => x.id === k).values.map((x) => ({ id: `SEE-image-${k}-${x.id}`, name: x.name })).filter((x) => x.id === p.id || !taken.has(x.id)).map(opt(p)).join(""); }
    const mates = d.terms.filter((t) => live(t) && t.axis === p.axis && (t.id === p.id || !taken.has(t.id)));
    return d.subs.map((s) => [s, mates.filter((t) => t.sub === s.id)]).filter(([, r]) => r.length).map(([s, r]) => `<optgroup label="${esc(s.name)}">${r.map(opt(p)).join("")}</optgroup>`).join("");
  };
  const opt = (p) => (t) => `<option value="${t.id}"${t.id === p.id ? " selected" : ""}>${esc(t.name)}</option>`;
  body.innerHTML = `<article class="lk-page lk-entry at-page"><button type="button" class="lk-back" data-a="back">← 返回</button>
    <div class="at-head"><div class="at-hero"><button type="button" class="at-pic" data-open="${c.asset}" aria-label="打开作品 ${esc(v.names[c.asset]?.name)}"><img src="${coverOf(v.data, v.names[c.asset]).poster}" alt="${esc(v.names[c.asset]?.name)}"></button>${c.role === "demo" ? "" : `<p class="lk-fine">相近参考，不是这个组合画出来的。${c.note ? `${esc(c.note)}。` : ""}</p>`}</div>
      <div><h1 tabindex="-1">${esc(c.name)}</h1><p class="lk-line">${esc(c.say)}</p><ul class="at-parts" aria-label="由这几项组成"></ul><p class="at-note lk-fine" role="status"></p>
        <div class="lk-acts lk-acts2"><button type="button" class="btn btn-primary" data-a="use">应用到作品</button><button type="button" class="btn" data-a="mix">加入组合</button><button type="button" class="btn btn-ghost" data-a="reset" hidden>恢复原样</button></div></div></div></article>`;
  const list = body.querySelector(".at-parts");
  const draw = () => {
    list.innerHTML = parts.map((p, n) => `<li><label><span>${esc(p.axisName)}</span><select class="select" data-n="${n}">${swaps(p)}</select></label><button type="button" class="btn btn-ghost btn-sm" data-cut="${n}" aria-label="去掉${esc(p.axisName)}：${esc(p.name)}">去掉</button></li>`).join("");
    const raw = parts.filter((p) => d.byId[p.id]?.state === "raw").length, same = parts.map((p) => p.id).join() === c.parts.map((p) => p.id).join();
    body.querySelector(".at-note").textContent = !parts.length ? "已经全去掉了。" : `${same ? "" : "和上面的画面已经不一样了。"}${raw ? `其中 ${raw} 项还没考据，交给 Agent 时只有名称。` : ""}`;
    body.querySelector("[data-a=reset]").hidden = same;
    ["use", "mix"].forEach((k) => { body.querySelector(`[data-a=${k}]`).disabled = !parts.length; });
  };
  draw();
  const rows = () => parts.map((p) => ({ ref: p.ref, name: seen(p) ? `${p.axisName}：${p.name}` : p.name }));
  body.onchange = (e) => {
    const n = e.target.dataset.n;
    if (n === undefined) return;
    const to = e.target.value, t = d.byId[to];
    parts[n] = { ...parts[n], id: to, ref: t ? refOf(t) : to, name: e.target.selectedOptions[0].textContent };
    draw(); list.querySelector(`[data-n="${n}"]`).focus();
  };
  body.onclick = (e) => {
    const b = e.target.closest("button"), x = b?.dataset || {};
    if (x.open) env.go({ id: x.open });
    else if (x.cut) { parts.splice(Number(x.cut), 1); draw(); (list.querySelector(`[data-cut="${Math.min(Number(x.cut), parts.length - 1)}"]`) || body.querySelector("[data-a=reset]")).focus(); }
    else if (x.a === "back") env.go({});
    else if (x.a === "reset") { parts = c.parts.map((p) => ({ ...p })); draw(); list.querySelector("select").focus(); }
    else if (x.a === "mix") { addRules(rows()); ctx.toast(`「${c.name}」的 ${parts.length} 项已加入组合`); }
    else if (x.a === "use") choose(v, rows(), c.name);
  };
}
