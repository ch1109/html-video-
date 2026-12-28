/** 目录：12 个任务入口、34 个库的做法清单、条目页。条目是“方法”，不是作品；没有样例的照实写。 */
import { looks, esc } from "./look-api.js";
import { copy, openApply } from "./look-apply.js";
import { coverOf, hoverPlay, sameTopic, topicNote } from "./look-media.js";
import { termHits } from "./look-atlas.js";
import { addRules, getMix, hasRule } from "./look-mix.js";

let store = null;
/** 目录一次取回，之后都在本机筛，不用每点一下就请求。 */
export const catalog = () => (store ||= looks.act("entries").then((d) => Object.assign(d, { byId: Object.fromEntries(d.entries.map((e) => [e.id, e])), libs: Object.fromEntries(d.libraries.map((l) => [l.id, l])) })).catch((e) => { store = null; throw e; }));

// 这几个库同一处只能选一种，任务里给单选
const ONE = ["V01", "V02", "M02", "X01"];
const thumb = (v, e) => {
  const x = e.links.find((l) => v.names[l.id]), c = x && coverOf(v.data, v.names[x.id]);
  return c?.poster ? `<span class="lk-way-pic"><img src="${c.poster}" alt="" width="112" height="63" loading="lazy" decoding="async">${x.role === "near" ? "<i>相近</i>" : ""}</span>` : `<span class="lk-way-none" aria-hidden="true"></span>`;
};
/** 一行一个做法。左边的图是直接示范；标了“相近”的只供参考；没有图就是还没有。 */
export const wayRow = (v, c, e) => `<li class="lk-way"><button type="button" data-entry="${e.id}">${thumb(v, e)}<b>${esc(e.name)}</b><span>${esc(e.rule)}</span><small>${e.status === "demo" ? `${e.links.filter((l) => l.role === "demo").length} 个样例` : esc(c.statusNames[e.status])}</small></button></li>`;

/** 12 个任务。首屏只露 5 个，其余展开。 */
export async function drawTasks(host, v) {
  const m = v.memory;
  let c;
  try { c = await catalog(); } catch { return host.replaceChildren(); }
  if (!host.isConnected || !c.tasks.length) return;
  const now = c.tasks.find((t) => t.id === m.k), rows = m.allTasks || now ? c.tasks : c.tasks.slice(0, 5);
  host.innerHTML = `<div class="lk-taskbar"><span id="lk-task-h">我想做</span><div role="group" aria-labelledby="lk-task-h">${rows.map((t) => `<button type="button" data-task="${t.id}" aria-pressed="${t.id === m.k}">${esc(t.name)}</button>`).join("")}${rows.length < c.tasks.length ? `<button type="button" class="lk-link" data-a="tasks">全部 ${c.tasks.length} 个</button>` : ""}</div><button type="button" class="lk-link" data-a="see">我说不清，先看看</button></div>
    ${now ? taskPanel(v, c, now) : ""}`;
}
function taskPanel(v, c, t) {
  const same = {};
  t.ids.forEach((i) => { (same[i.slice(0, 3)] ||= []).push(i); });
  const pick = (i) => ONE.includes(i.slice(0, 3)) && same[i.slice(0, 3)].length > 1;
  return `<form class="lk-task" data-form="task" aria-label="${esc(t.name)}">
    <p class="lk-task-note"><b>怎么算选对</b>${esc(t.note)}</p>
    <ul class="lk-ways">${t.ids.map((i) => { const e = c.byId[i]; return `<li class="lk-way lk-way-pick"><label><input type="${pick(i) ? "radio" : "checkbox"}" name="${pick(i) ? `one-${i.slice(0, 3)}` : "many"}" value="${i}"><span class="sr-only">选 ${esc(e.name)}</span></label><button type="button" data-entry="${i}">${thumb(v, e)}<b>${esc(e.name)}</b><span>${esc(e.rule)}</span><small>${pick(i) ? "几种画法选一种" : esc(c.libs[e.lib].name)}${e.status === "demo" ? "" : `，${esc(c.statusNames[e.status])}`}</small></button></li>`; }).join("")}</ul>
    <div class="lk-task-foot"><button class="btn btn-primary">把选中的加入组合</button><button type="button" class="btn btn-ghost" data-task="${t.id}">收起</button><span class="lk-msg" role="alert"></span></div></form>`;
}
export function submitTask(form, v) {
  const ids = [...form.querySelectorAll("input:checked")].map((x) => x.value), msg = form.querySelector(".lk-msg");
  if (!ids.length) { msg.textContent = "先勾选要用的做法"; return; }
  msg.textContent = "";
  catalog().then((c) => { addRules(ids.map((i) => ({ ref: `${i}@${c.version}`, name: c.byId[i].name }))); v.ctx.toast(`已加入 ${ids.length} 条，在底部的组合里`); });
}

/** 一个库的全部做法，用这个库自己的三个字段筛。取值随已选条件收窄，不会选出空结果。 */
export async function drawWays(host, v, code) {
  const m = v.memory, c = await catalog(), L = c.libs[code];
  if (!host.isConnected || !L) return;
  const own = c.entries.filter((e) => e.lib === code), hit = (skip) => own.filter((e) => m.f.every((x, n) => !x || n === skip || e.values[n] === x));
  const rows = hit(-1), count = (n, x) => hit(n).filter((e) => e.values[n] === x).length;
  host.innerHTML = `<div class="lk-facets">${L.facets.map((f, n) => `<label>${esc(f.name)}<select data-facet="${n}"><option value="">不限</option>${f.values.map((x) => [x, count(n, x)]).filter(([x, k]) => k || x === m.f[n]).map(([x, k]) => `<option value="${esc(x)}"${x === m.f[n] ? " selected" : ""}>${esc(x)}（${k}）</option>`).join("")}</select></label>`).join("")}
      ${m.f.some(Boolean) ? `<button type="button" class="lk-link" data-a="nofacet">清空</button>` : ""}<output aria-live="polite">${rows.length} 种做法</output></div>
    <ul class="lk-ways">${rows.map((e) => wayRow(v, c, e)).join("")}</ul>
    <p class="lk-fine lk-ways-foot">三个条件描述的是示范题的拍法，不代表这种做法只能这样用。${L.advanced.length ? `以后还会补：${L.advanced.map((x) => esc(x.name)).join("、")}。` : ""}</p>`;
}

/** 搜索结果里的“做法”和插画旧名回查。 */
export async function drawHits(host, v, r, { nearOnly = false } = {}) {
  const seq = String((Number(host.dataset.hitSeq) || 0) + 1);
  host.dataset.hitSeq = seq;
  const only = (r?.oldNames || []).filter((x) => !x.entry), own = r?.research || [], words = r?.terms || [];
  host.classList.toggle("is-near", Boolean(nearOnly));
  if (!r || !(r.entries?.length || only.length || own.length || words.length)) return host.replaceChildren();
  const c = await catalog(), rows = r.entries.slice(0, 6).map((x) => c.byId[x.id]);
  if (!host.isConnected || host.dataset.hitSeq !== seq) return;
  const lead = nearOnly ? `<p class="lk-hits-lead">以下为相近概念与词条/做法参考（非直接匹配作品）</p>` : "";
  host.innerHTML = `${lead}${own.length ? `<h2 class="lk-sideh">我收录并核对过的</h2><ul class="lk-ways">${own.slice(0, 4).map((x) => `<li class="lk-way"><button type="button" data-r="${x.id}">${x.cover ? `<span class="lk-way-pic"><img src="${x.cover}" alt="" width="112" height="63" loading="lazy"></span>` : `<span class="lk-way-none"></span>`}<b>${esc(x.title)}</b><span>${x.rules.map((y) => esc(y.keep)).join(" ")}</span><small>${x.rules.length} 条规则</small></button></li>`).join("")}</ul>` : ""}${termHits(words)}${rows.length ? `<h2 class="lk-sideh">做法</h2><ul class="lk-ways">${rows.map((e) => wayRow(v, c, e)).join("")}</ul>` : ""}${only.length ? `<p class="lk-list-note">${only.map((x) => `「${esc(x.name)}」`).join("")}是以前的插画分类名，现在没有单独的条目，只保留检索。可以自己收录一张这样的作品。</p>` : ""}`;
}

/** 条目页：这是什么做法、有哪些示范、怎么带走。 */
export async function entryView(v, id) {
  const { body, env, ctx, names, data } = v, c = await catalog(), e = c.byId[id];
  if (!body.isConnected) return;
  if (!e) { body.innerHTML = `<div class="lk-none"><p>目录里没有 ${esc(id)}。</p><button type="button" class="btn" data-a="back">返回</button></div>`; body.onclick = (x) => x.target.dataset.a && env.go({}); return; }
  const L = c.libs[e.lib], mates = c.entries.filter((x) => x.lib === e.lib), at = mates.indexOf(e), ref = `${id}@${c.version}`;
  const near = mates.filter((x) => x !== e && x.values.filter((y, n) => y === e.values[n]).length >= 2).slice(0, 4);
  const sample = (l) => { const a = names[l.id], p = a && coverOf(data, a); return !a ? "" : `<li class="lk-card"><button type="button" class="lk-card-main" data-open="${l.id}"><span class="lk-pic"${p.type === "video" ? ` data-src="${p.src}"` : ""}>${p.poster ? `<img src="${p.poster}" alt="" loading="lazy" decoding="async">` : `<span class="lk-words-only">${esc(a.line)}</span>`}</span><b>${esc(a.name)}</b><span class="mono">${l.id}</span><small>${esc(l.note)}</small></button></li>`; };
  const group = (role) => e.links.filter((l) => l.role === role), demo = group("demo"), close = group("near");
  body.innerHTML = `<article class="lk-page lk-entry">
    <div class="lk-crumb"><button type="button" class="lk-back" data-a="back">← 返回</button><span><button type="button" class="lk-back" data-entry="${mates[at - 1]?.id || ""}"${at ? "" : " disabled"}>上一条</button><button type="button" class="lk-back" data-entry="${mates[at + 1]?.id || ""}"${at < mates.length - 1 ? "" : " disabled"}>下一条</button></span></div>
    <header class="lk-entry-head"><div>
        <p class="lk-id"><span class="mono">${id}</span> <button type="button" class="lk-link" data-lib="${L.id}">${esc(L.name)}</button></p>
        <h1>${esc(e.name)}</h1><p class="lk-line">${esc(e.rule)}。</p>
        <dl class="lk-facts"><div><dt>换题想一遍</dt><dd>${esc(e.example)}</dd></div>${e.needs ? `<div><dt>要先备好</dt><dd>${esc(e.needs)}</dd></div>` : ""}${L.facets.map((f, n) => `<div><dt>${esc(f.name)}</dt><dd>${esc(e.values[n])}</dd></div>`).join("")}</dl></div>
      <form class="lk-entry-use" data-form="use"><label>用在什么内容上（可不填）<input class="input" name="task" maxlength="300" placeholder="例如：山顶车站的书封"></label>
        <label>给谁用 <select class="input" name="target">${[["general", "通用"], ["image", "生图"], ["video", "视频"], ["code", "网页或代码"], ["edit", "剪辑或 AE"]].filter(([k]) => k !== "image" || id[0] !== "A").map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select></label>
        <div class="lk-acts"><button class="btn btn-primary btn-lg">复制做法说明</button><button type="button" class="btn btn-lg" data-a="use">应用到作品</button></div>
        <div class="lk-acts lk-acts2"><button type="button" class="btn btn-ghost" data-a="mix" aria-pressed="${hasRule(ref)}">${hasRule(ref) ? "已在组合里" : "加入组合"}</button></div>
        <p class="lk-fine">这是通用方法，不是从某个作品测出来的，所以没有精确数值。</p></form></header>
    ${demo.length ? `<section><h2 class="lk-sideh">示范它的作品</h2><ul class="lk-cards-grid">${demo.map(sample).join("")}</ul></section>` : `<p class="lk-none">做法已写明，样例待制作。${close.length ? "下面这些相近，但不完全是。" : "可以先收录一个你见过的例子。"}</p>`}
    ${close.length ? `<section><h2 class="lk-sideh">相近的参考</h2><ul class="lk-cards-grid">${close.map(sample).join("")}</ul></section>` : ""}
    ${near.length ? `<section><h2 class="lk-sideh">容易混淆的做法</h2><button type="button" class="lk-link lk-side-act" data-a="versus">并排比较</button><ul class="lk-ways">${near.map((x) => wayRow(v, c, x)).join("")}</ul></section>` : ""}
    <section><h2 class="lk-sideh">照着做过吗</h2><div class="tr-line" aria-live="polite"></div></section>
    <p class="lk-fine">作品与做法的对应关系由 AI 对照说明判断，没有逐条经人确认。</p></article>`;
  v.cleanups.push(hoverPlay(body));
  import("./look-trials.js").then((m) => m.trialLine(body.querySelector(".tr-line"), v, ref));
  body.querySelector("form").onsubmit = async (x) => {
    x.preventDefault();
    try { const r = await looks.act("entryprompt", { id, task: x.target.elements.task.value, target: x.target.elements.target.value }); copy(ctx, r.text, `已复制「${e.name}」的做法说明`); } catch (err) { ctx.toast(err.message, true); }
  };
  body.onclick = (x) => {
    const b = x.target.closest("button"), s = b?.dataset || {};
    if (s.open) env.go({ id: s.open, entry: id });
    else if (s.entry) env.go({ entry: s.entry });
    else if (s.lib) { Object.assign(v.memory, { d: data.taxonomy.libs.find((y) => y.code === s.lib).domain, l: s.lib, g: "", s: "", v: "ways", f: ["", "", ""], k: "" }); env.go({}); }
    else if (s.a === "back") env.go({});
    else if (s.a === "versus") env.go({ compare: [id, ...near.slice(0, 2).map((y) => y.id)].join(",") });
    else if (s.a === "mix" || s.a === "use") {
      if (!hasRule(ref)) addRules([{ ref, name: e.name }]);
      b.textContent = s.a === "mix" ? "已在组合里" : b.textContent;
      if (s.a === "use") env.onChoose ? env.onChoose(e.name) : openApply(v); else ctx.toast(`「${e.name}」已加入组合`);
    }
  };
}

/** 并排比较几种做法。没有同一题目的对照图时要明说，免得把题材的差别看成画法的差别。 */
export async function versusView(v, ids) {
  const { body, env, ctx, names, data } = v, c = await catalog(), rows = ids.map((i) => c.byId[i]).filter(Boolean).slice(0, 3);
  const linked = (e) => e.links.filter((l) => names[l.id]).sort((a, b) => (a.role === "demo" ? 0 : 1) - (b.role === "demo" ? 0 : 1));
  const topic = await sameTopic(rows.map((e) => linked(e).map((l) => l.id)));
  if (!body.isConnected) return;
  if (!rows.length) return env.go({});
  const shown = rows.map((e, n) => (topic ? linked(e).find((l) => l.id === topic.items[n].id) : linked(e)[0])), L = c.libs[rows[0]?.lib], one = rows.every((e) => e.lib === rows[0].lib);
  const pic = (l, n) => { const t = topic?.items[n], p = t ? { type: "image", poster: t.url, alt: t.alt } : l && coverOf(data, names[l.id]); return p?.poster ? `<button type="button" class="lk-pic" data-open="${l.id}"${p.type === "video" ? ` data-src="${p.src}"` : ""} aria-label="打开「${esc(names[l.id].name)}」"><img src="${p.poster}" alt="${esc(p.alt || "")}" decoding="async"></button><small>${l.role === "near" ? "只是相近：" : ""}${esc(l.note)}</small>` : `<div class="lk-pic lk-words-only">还没有样例</div><small>做法已写明，样例待制作</small>`; };
  body.innerHTML = `<div class="lk-compare"><header class="lk-top"><button type="button" class="lk-back" data-a="back">← 返回</button><h1>${rows.map((e) => esc(e.name)).join("、")}</h1></header>
    ${topicNote(topic)}
    <div class="lk-versus" style="--n:${rows.length}">${rows.map((e, n) => `<section>${pic(shown[n], n)}<h2><button type="button" class="lk-link" data-entry="${e.id}">${esc(e.name)}</button></h2><p>${esc(e.rule)}。</p>
      <dl class="lk-facts">${e.values.map((x, k) => `<div${one && rows.some((y) => y.values[k] !== x) ? ` class="diff"` : ""}><dt>${esc(c.libs[e.lib].facets[k].name)}</dt><dd>${esc(x)}</dd></div>`).join("")}${e.needs ? `<div><dt>要先备好</dt><dd>${esc(e.needs)}</dd></div>` : ""}</dl>
      <div class="lk-acts"><button type="button" class="btn" data-pick="${e.id}">选这个</button>${rows.length > 1 ? `<button type="button" class="btn btn-ghost" data-drop="${e.id}">移除</button>` : ""}</div></section>`).join("")}</div>
    <form class="lk-same" data-form="same"><label>${topic ? "换成你自己的题目再比一次" : "想看同一题目下的差别，先写一个题目"}<input class="input" name="task" maxlength="200" placeholder="例如：夜里亮着灯的旧书店，蓝底，上方留标题"></label><button class="btn">复制 ${rows.length} 份同题说明</button></form>
    <p class="lk-fine">每份只有画法不同，题目、画幅和标题位置一样。拿去生图后，把几张图一起收进研究室，就能真正对照。${one && L ? "" : "这几种做法不在同一个库，通常可以一起用，不必二选一。"}</p></div>`;
  v.cleanups.push(hoverPlay(body));
  body.querySelector("form").onsubmit = async (x) => {
    x.preventDefault();
    const task = x.target.elements.task.value.trim();
    if (!task) return ctx.toast("先写一个题目", true);
    try { const r = await Promise.all(rows.map((e) => looks.act("entryprompt", { id: e.id, task: `${task}（几份说明的题目、画幅、主体位置和标题区完全一样，只有做法不同）` }))); copy(ctx, r.map((y, n) => `# 第 ${n + 1} 份：${y.name}\n${y.text}`).join("\n\n"), `已复制 ${rows.length} 份`); } catch (err) { ctx.toast(err.message, true); }
  };
  body.onclick = (x) => {
    const s = x.target.closest("button")?.dataset || {};
    if (s.a === "back") history.length > 1 ? history.back() : env.go({});
    else if (s.open) env.go({ id: s.open });
    else if (s.entry) env.go({ entry: s.entry });
    else if (s.drop) env.go({ compare: rows.filter((e) => e.id !== s.drop).map((e) => e.id).join(",") });
    else if (s.pick) { addRules([{ ref: `${s.pick}@${c.version}`, name: c.byId[s.pick].name }]); ctx.toast(`「${c.byId[s.pick].name}」已加入组合`); }
  };
}

/** 分类检验：拿多少件真实作品试过、几件能完全说清。没测过就写没测过，不给总分。 */
export async function drawAudit(host) {
  host.textContent = "正在算…";
  let r;
  try { r = await looks.act("audit"); } catch (e) { host.textContent = e.message; return; }
  if (!host.isConnected) return;
  const row = (g) => `<tr><th scope="row">${esc(g.name)}</th><td>${g.samples} / ${g.target}</td><td>${g.judged ? `${g.say}，${Math.round(g.rate * 100)}%` : "还没测"}</td><td>${g.unjudged ? `${g.unjudged} 件：${esc(g.missing.map((x) => `${x.title}（${x.why}）`).join("、"))}` : ""}</td><td>${esc(g.failed.map((x) => `${x.title}${x.points.length ? `（${x.points.map((p) => p.text).join("、")}）` : ""}`).join("、"))}</td></tr>`;
  host.innerHTML = `<p>${esc(r.say)}</p><div class="lk-audit-t"><table><thead><tr><th scope="col">哪一类作品</th><th scope="col">已看 / 建议</th><th scope="col">能完全说清</th><th scope="col">看不到原作</th><th scope="col">说不清的</th></tr></thead><tbody>${r.groups.map(row).join("")}</tbody></table></div>
    <p>${r.entries.entries} 种做法里，${r.entries.demo} 种有样例，${r.entries.near} 种只有相近参考，${r.entries.none} 种只有文字。${r.textOnly.length ? `一个样例都没有的库：${esc(r.textOnly.map((x) => x.name).join("、"))}。` : ""}</p>
    <p>用 ${r.search.asked} 句大白话搜做法，${r.search.hit} 句在前五条里找得到。</p>${r.proposals.length ? `<p>等你决定的新做法：${esc(r.proposals.map((x) => x.name).join("、"))}</p>` : ""}`;
}
