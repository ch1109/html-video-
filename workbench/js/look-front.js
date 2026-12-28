/** 作品与专题：研究专题、真实作品、热门、精选。外站作品用平台自己的播放器看，专题配图是本库自己的近似样例。 */
import { looks, esc } from "./look-api.js";
import { copy } from "./look-apply.js";
import { coverOf, hoverPlay } from "./look-media.js";
import { carry, SAY } from "./research.js";
import { drawWorks, mmss } from "./look-works.js";

export const FRONT = [["", "专题"], ["works", "作品"], ["heat", "热门"], ["picks", "精选"], ["X02", "案例拆解"]];
const ask = (b) => looks.act("front", b);
const go = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}<span class="sr-only">（新窗口打开）</span></a>`;
const num = (n) => Number(n).toLocaleString("zh-CN");

/** 本库的近似样例当配图。没有合适的就不配，不拿不相干的图凑。 */
function pic(v, id, say = "") {
  const i = v.names[id];
  if (!i) return "";
  const c = coverOf(v.data, i);
  if (!c.poster) return "";
  return `<figure class="fr-pic"><button type="button" data-open="${id}" aria-label="打开本库的「${esc(i.name)}」"><span class="lk-pic"${c.type === "video" ? ` data-src="${c.src}"` : ""}><img src="${c.poster}" alt="" loading="lazy" decoding="async"></span></button><figcaption>${say ? `${esc(say)}。` : ""}本库的「${esc(i.name)}」，不是原作画面</figcaption></figure>`;
}

// ---------------------------------------------------------------- 前沿首页

export async function drawFront(host, v, tab) {
  if (tab === "works") return drawWorks(host, v);
  host.innerHTML = `<div class="loading-state">正在打开…</div>`;
  let d;
  try { d = await ask({ do: { heat: "heat", picks: "picks" }[tab] || "list" }); } catch (e) { host.innerHTML = `<div class="lk-none"><p>没能打开：${esc(e.message)}</p><button type="button" class="btn" data-a="retry">重试</button></div>`; return () => {}; }
  if (!host.isConnected) return () => {};
  if (tab === "heat") hot(host, v, d);
  else if (tab === "picks") host.innerHTML = picks(v, d);
  else {
    const row = (t) => `<li><button type="button" class="fr-topic" data-front="${t.id}">${strip(v, t)}<span class="fr-topic-body"><b>${esc(t.title)}</b><span class="fr-topic-q">${esc(t.question || t.lead || "")}</span><small class="tnum">${[`${t.count} 件作品`, t.creators && `${t.creators} 位作者`, t.gain].filter(Boolean).map(esc).join(" · ")}</small>${t.lack?.length && t.count ? `<small class="fr-topic-lack">待补：${t.lack.map(esc).join("；")}</small>` : ""}</span></button></li>`;
    const soon = (t) => `<li><button type="button" data-front="${t.id}"><b>${esc(t.title)}</b><span>${esc(t.gain || "")}</span></button></li>`;
    const open = d.items.filter((t) => !t.mine && t.count), empty = d.items.filter((t) => !t.mine && !t.count);
    const mine = d.items.filter((t) => t.mine);
    host.innerHTML = `<ul class="fr-topics">${open.map(row).join("")}</ul>${empty.length ? `<section class="lk-band fr-soon"><h2>题目定好了，作品还在找</h2><ul>${empty.map(soon).join("")}</ul></section>` : ""}<section class="fr-own"><header><h2>我自己研究的</h2><button type="button" class="btn btn-sm" data-fr="new">新建研究</button></header>
      ${mine.length ? `<ul class="fr-topics">${mine.map(row).join("")}</ul>` : `<p class="lk-fine">看到一批想弄明白的作品，把链接贴进来，AI 会按同样的办法帮你比出哪些值得借。</p>`}</section>`;
  }
  host.onclick = (e) => { if (e.target.closest("[data-fr=new]")) createDialog(v); const f = e.target.closest("[data-front]"); if (f) { v.memory.focus = ""; v.env.go({ front: f.dataset.front }); } };
  return hoverPlay(host);
}

/** 专题的配图：有近似样例时拼图呈现，缺图时渲染统一排印封面（放领域/收获关键词与期号，不重印主标题）。 */
const strip = (v, t) => {
  const p = t.likes.map((x) => v.names[x] && coverOf(v.data, v.names[x])).filter((c) => c?.poster);
  if (p.length) return `<span class="fr-strip" aria-hidden="true">${p.map((c) => `<img src="${c.pair ? (c.pair[1] || c.pair[0]) : c.poster}" alt="" loading="lazy" decoding="async">`).join("")}</span>`;
  const kicker = t.asOf ? `前沿专题 · ${t.asOf}` : "前沿专题";
  const focus = t.gain || (t.creators ? `${t.creators} 位作者实战对照` : "实战方法与视觉观察");
  const meta = t.count ? `${t.count} 件作品${t.trends ? ` · ${t.trends} 条趋势` : ""}` : "选题筹备中";
  return `<span class="fr-strip fr-strip-typo" aria-hidden="true"><span class="fr-typo-kicker tnum">${esc(kicker)}</span><strong class="fr-typo-title">${esc(focus)}</strong><span class="fr-typo-meta tnum">${esc(meta)}</span></span>`;
};

function heatTable(host, v, d, id, kind = "") {
  const one = d.ranked.length === 1, basis = [...new Set(d.ranked.map((r) => r.basis))], same = basis.length === 1 && !one, flat = d.ranked.every((r) => !r.growth);
  const say = (g) => g.split("，").filter((x) => x !== "累计").join(" ");
  host.innerHTML = `<div class="fr-heat">${d.groups.length ? `<div class="lk-tabs" role="group" aria-label="按哪个数字看">${d.groups.map((g) => `<button type="button" data-group="${esc(g.name)}" aria-pressed="${g.name === d.group}">${esc(say(g.name))} <small>${g.count}</small></button>`).join("")}</div>
      <p class="lk-fine">只在同一个平台、同一种数字里比，截至 ${d.asOf}。这是本批作品里的先后，不是全网排名，也不代表好不好。${same ? `数字来自：${esc(basis[0])}。` : ""}${flat ? "目前只看过一次，看不出涨跌。" : ""}</p>
      ${one ? `<p>这种数字只有一件作品有，排不出高低。</p>` : ""}
      <ol class="fr-rank">${d.ranked.map((r) => `<li><span class="fr-value">${num(r.value)} <small>${r.unit}</small></span><span><b>${esc(r.title)}</b>${r.author ? `，${esc(r.author)}` : ""}<small>${same ? "" : `${r.at} 看的，${esc(r.basis)}。`}${r.gone ? "来源已经打不开，这是当时的数字。" : ""}${r.growth ? `从 ${r.growth.from} 到 ${r.growth.to} ${r.growth.delta < 0 ? "少了" : "多了"} ${num(Math.abs(r.growth.delta))} ${r.growth.unit}。` : ""}</small></span>${go(r.url, "看来源")}</li>`).join("")}</ol>` : `<p class="lk-none">这一批还没有能核实的数字，所以不排先后。</p>`}
    ${d.unverified.length && d.groups.length ? `<details class="fr-more"><summary>没有这种数字的 ${d.unverified.length} 件</summary><ul class="fr-plain">${d.unverified.map((r) => `<li><b>${esc(r.title || r.work)}</b> <small>${esc(r.why)}</small></li>`).join("")}</ul></details>` : ""}</div>`;
  host.querySelector(".lk-tabs")?.addEventListener("click", async (e) => {
    const g = e.target.closest("[data-group]")?.dataset.group;
    if (!g) return;
    e.stopPropagation();
    try { heatTable(host, v, await ask({ do: "heat", id, group: g, kind }), id, kind); host.querySelector(`[data-group="${CSS.escape(g)}"]`)?.focus(); } catch (x) { v.ctx.toast(x.message, true); }
  });
}

/** 热门：只收三类视频，只认视频平台上的数字。 */
function hot(host, v, d) {
  host.innerHTML = `<div class="lk-feel"><div role="group" aria-label="哪一类">${[["", "全部"], ...Object.entries(d.kinds)].map(([k, n]) => `<button type="button" data-hot="${k}" aria-pressed="${k === d.kind}">${n}</button>`).join("")}</div></div><div class="fr-hot"></div>`;
  const box = host.querySelector(".fr-hot");
  if (d.ranked.length || d.unverified.length) heatTable(box, v, d, "", d.kind);
  else box.innerHTML = `<div class="lk-none"><p>这一类还没有记到热度。只收视频平台上看得到的数字，GitHub 星标和论坛得分不算。</p></div>`;
  host.querySelector(".lk-feel").onclick = async (e) => {
    const b = e.target.closest("[data-hot]");
    if (!b) return;
    e.stopPropagation();
    try { hot(host, v, await ask({ do: "heat", kind: b.dataset.hot })); host.querySelector(`[data-hot="${b.dataset.hot}"]`).focus(); } catch (x) { v.ctx.toast(x.message, true); }
  };
}

const picks = (v, d) => (d.items.length ? `<p class="lk-fine">按五项各 0 到 2 分评，满 8 分、没有一项是 0 才放进来。只评看过画面的；热度不算分。都是 AI 初评，还没有经人确认。</p>
  <ul class="fr-works">${d.items.map((w) => `<li>${pic(v, w.like)}<div><h2>${esc(w.title)}</h2><p class="fr-by">${esc(w.author)}，${w.total} 分（满分 10）</p><p>${esc(w.take)}</p>
    <details><summary>五项怎么评的</summary><dl class="fr-score">${Object.entries(d.scoreNames).map(([k, n]) => `<div><dt>${n} ${w.review.scores[k]}</dt><dd>${esc(w.review.why[k])}</dd></div>`).join("")}</dl></details>
    <div class="lk-acts">${go(w.links[0].url, "看原作")}<button type="button" class="lk-link" data-front="${w.topic}">看所在专题</button></div></div></li>`).join("")}</ul>` : `<div class="lk-none fr-picks-empty"><h3>还没有作品达到精选标准</h3><p>精选仅收录看过完整成片、五项维度均无短板且总分满 8/10 的真实参考作品。</p><div class="lk-acts"><button type="button" class="btn btn-sm" data-l="">浏览前沿专题</button><button type="button" class="btn btn-ghost btn-sm" data-l="works">查看全部作品</button></div></div>`);

// ---------------------------------------------------------------- 专题页

export async function frontView(v, id) {
  const { body, env, ctx } = v;
  let d;
  try { d = await ask({ do: "get", id }); } catch (e) { body.innerHTML = `<header class="lk-top"><button type="button" class="lk-back" data-a="back">← 返回</button><h1>没有打开</h1></header><p class="lk-none">${esc(e.message)}</p>`; body.onclick = (x) => { if (x.target.closest("[data-a=back]")) env.go({ d: "front" }); }; return; }
  if (!body.isConnected) return;
  const by = Object.fromEntries(d.works.map((w) => [w.id, w])), shown = d.works.filter((w) => w.picked), rest = d.works.filter((w) => !w.picked);
  const from = (ids) => ids.map((i) => `<a href="#fr-${i}" data-jump="${i}">${esc(by[i].title || i)}</a>`).join("、");
  const refs = (r) => r.refs.map((i) => pic(v, i)).join("");
  const line = (r) => `<li><p>${esc(r.text)}</p>${r.works.length ? `<small>看：${from(r.works)}</small>` : ""}</li>`;
  const claim = (c) => `<li><p><b data-l="${c.level}">${c.levelName}</b>${esc(c.text)}</p>${c.missing.length ? `<small>还缺：${c.missing.map(esc).join("；")}</small>` : ""}<details><summary>${Object.keys(c.points).length} 件作品的依据${c.against.length ? `，${c.against.length} 个反例` : ""}</summary><ul class="fr-plain">${Object.entries(c.points).map(([w, s]) => `<li>${from([w])}：${esc(s)}</li>`).join("")}${c.against.map((x) => `<li>反例，${from([x.work])}：${esc(x.why)}</li>`).join("")}</ul>${c.note ? `<p class="lk-fine">${esc(c.note)}</p>` : ""}</details></li>`;
  const work = (w) => `<li id="fr-${w.id}" tabindex="-1">${pic(v, w.like, w.likeSay)}<div><h3>${esc(w.title || "还没有标题")}</h3><p class="fr-by">${esc(w.author || "作者未知")}，${w.published ? `${w.published}${w.dateOf ? `（${esc(w.dateOf)}）` : ""}` : "发布日期未知"}</p>
      ${w.say ? `<p>${esc(w.say)}</p>` : ""}${w.take ? `<p><b>借这一点：</b>${esc(w.take)}</p>` : ""}${w.limits ? `<p class="lk-fine">${esc(w.limits)}</p>` : ""}${w.block ? `<p class="lk-fine">${w.access === "gone" ? "来源已经打不开" : "打不开"}：${esc(w.block)}${w.checkedAt ? `，${w.checkedAt} 试的` : ""}</p>` : ""}
      ${w.maybe.length && d.mine ? `<p class="fr-twin">和「${w.maybe.map((i) => esc(by[i].links[0].platform)).join("、")}」上的那件标题一样。<button type="button" class="lk-link" data-join="${w.id}" data-into="${w.maybe[0]}">是同一件，合起来</button></p>` : ""}
      ${w.clips?.length ? `<ul class="fr-clips">${w.clips.map((c) => `<li><b>${mmss(c.from)}</b> ${esc(c.title)}：${esc(c.see)}</li>`).join("")}</ul>` : ""}
      <div class="lk-acts">${w.work && w.watch ? `<button type="button" class="btn btn-sm" data-work="${w.work}">${w.clips?.length ? "看这几段" : "在这里看"}</button>` : ""}${w.links.map((x) => go(x.url, x.platform)).join("")}<button type="button" class="lk-link" data-keep="${w.id}">存进研究室</button></div></div></li>`;
  const yours = [...(d.answers.yours || [])].sort((x, y) => Boolean(y.demo) - Boolean(x.demo)), borrow = d.answers.borrow || [], drawn = (r) => r.refs.some((i) => v.names[i]);
  const toc = [];
  const sec = (k, html) => {
    if (!d.answers[k]?.length) return "";
    const sid = `fr-sec-${k}`, title = d.asks[k];
    toc.push([sid, title]);
    return `<section class="fr-sec" id="${sid}"><h2>${esc(title)}</h2>${html}</section>`;
  };
  const borrowHtml = sec("borrow", `${borrow.some(drawn) ? `<ul class="fr-borrow">${borrow.filter(drawn).map((r) => `<li>${refs({ refs: r.refs.slice(0, 1) })}<div><p>${esc(r.text)}</p><small>看：${from(r.works)}</small></div></li>`).join("")}</ul>` : ""}${borrow.some((r) => !drawn(r)) ? `<ul class="fr-lines">${borrow.filter((r) => !drawn(r)).map(line).join("")}</ul>` : ""}`);
  const yoursHtml = sec("yours", `<ul class="fr-yours">${yours.map((r, n) => `<li${r.demo ? ` class="has-demo"` : ""}>${r.demo ? `<figure class="fr-demo-bezel"><video src="/files/library/front/media/${esc(r.demo)}.mp4" poster="/files/library/front/media/${esc(r.demo)}.jpg" controls muted loop playsinline preload="none" aria-label="示意：${esc(r.text)}"></video><figcaption>照这段要求自己做的示意，没用原作的画面</figcaption></figure>` : ""}<p>${esc(r.text)}</p><div class="lk-acts">${r.ask ? `<button type="button" class="btn btn-sm" data-ask="${n}">复制给 AI</button><details><summary>看要求全文</summary><pre>${esc(r.ask)}</pre></details>` : ""}</div></li>`).join("")}</ul>`);
  const waysHtml = sec("ways", `<ul class="fr-lines">${(d.answers.ways || []).map(line).join("")}</ul>`);
  if (d.claims.length) toc.push(["fr-sec-claims", "这批作品有什么共同点"]);
  const spreadHtml = sec("spread", `<ul class="fr-lines">${(d.answers.spread || []).map(line).join("")}</ul>`);
  if (d.works.length || d.mine) toc.push(["fr-sec-works", "作品"]);
  if (d.works.length) toc.push(["fr-sec-heat", "热度"]);
  const todo = d.mine && d.steps.some((s) => s.total !== null && s.done < s.total || s.stuck);
  const seenCount = shown.filter((w) => w.seen === "page").length;
  const seenSummary = seenCount ? `其中 ${seenCount} 件看过画面，其余只读了文字。` : shown.length ? "都只读了文字，没有看到成片。" : "";
  body.innerHTML = `<article class="fr">
    <div class="lk-crumb fr-crumb"><button type="button" class="lk-back" data-a="back">← 返回前沿专题</button>${v.darkroomBtn ? v.darkroomBtn() : ""}</div>
    <div class="fr-layout">
      <div class="fr-main">
        <header class="fr-header">
          <span class="fr-kicker">前沿研究专栏</span>
          <h1>${esc(d.title)}</h1>
          <p class="fr-lead">${esc(d.lead || d.range || "")}</p>
          <p class="lk-fine fr-meta-line">${d.works.length ? `${d.works.length} 件作品，` : "还没有作品，"}${d.accessName}，截至 ${d.asOf}。${seenSummary}</p>
        </header>
        ${todo ? `<div class="rs-call"><p><b>${d.works.length ? "还没分析完。" : "先贴几个链接。"}</b>${d.works.length ? `在 Claude Code 或 Codex 里说「${SAY}」，就会接着做。` : ""}</p>${d.works.length ? `<div><button type="button" class="btn btn-sm" data-a="say">复制这句话</button></div>` : ""}</div>` : ""}
        ${borrowHtml}
        ${yoursHtml}
        ${waysHtml}
        ${d.claims.length ? `<section class="fr-sec" id="fr-sec-claims"><h2>这批作品有什么共同点</h2><ul class="fr-claims">${d.claims.map(claim).join("")}</ul></section>` : ""}
        ${spreadHtml}
        <section class="fr-sec" id="fr-sec-works"${d.works.length || d.mine ? "" : " hidden"}><h2>作品</h2>${shown.length ? `<ul class="fr-works">${shown.map(work).join("")}</ul>` : ""}${rest.length ? (shown.length ? `<details class="fr-more"><summary>没有选进来的 ${rest.length} 件</summary><ul class="fr-works">${rest.map(work).join("")}</ul></details>` : `<ul class="fr-works">${rest.map(work).join("")}</ul>`) : ""}
          ${d.mine ? `<form class="fr-paste lk-form"><label>再贴几个链接<textarea class="textarea" name="text" rows="4" placeholder="https://…&#10;一行一个。后面可以写：标题 | 作者 | 发布日期 | 原作链接"></textarea></label><p class="lk-msg" role="alert"></p><button class="btn">加进来</button></form>` : ""}</section>
        ${d.works.length ? `<section class="fr-sec" id="fr-sec-heat"><h2>热度</h2><div class="fr-heatbox"></div></section>` : ""}
        <div class="fr-appendix">
          ${d.lack?.length ? `<details class="fr-more fr-lack-fold"><summary>研究补充与待补清单（${d.lack.length} 项）</summary><div class="fr-lack"><section><h3>还差什么</h3><ul>${d.lack.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>${d.look?.length ? `<section><h3>会看这几点</h3><ul>${d.look.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>` : ""}${d.accept ? `<section><h3>收什么，不收什么</h3><p>收：${esc(d.accept)}。</p><p>不收：${esc(d.reject || "")}。</p></section>` : ""}</div></details>` : ""}
          <details class="fr-more"><summary>怎么收集的</summary><p class="lk-fine">${[d.range && `范围：${d.range}`, (d.from || d.to) && `时间：${d.from || "不限"} 到 ${d.to || "不限"}`].filter(Boolean).map(esc).join("。")}</p><ol class="fr-steps">${d.steps.map((s) => `<li><b>${s.name}</b><span class="tnum">${s.total === null ? s.done : `${s.done} / ${s.total}`}</span><small>${esc(s.stuck)}</small></li>`).join("")}</ol></details>
        </div>
      </div>
      ${toc.length ? `<aside class="fr-toc" aria-label="本篇目录"><div class="fr-toc-card"><span class="fr-toc-title">本篇目录</span><nav>${toc.map(([sid, title]) => `<button type="button" class="fr-toc-link" data-toc="${sid}">${esc(title)}</button>`).join("")}</nav><dl class="fr-toc-meta"><div><dt>收录作品</dt><dd class="tnum">${d.works.length} 件</dd></div><div><dt>更新截至</dt><dd class="tnum">${esc(d.asOf)}</dd></div></dl></div></aside>` : ""}
    </div>
  </article>`;
  if (d.works.length) heatTable(body.querySelector(".fr-heatbox"), v, d.heat, id);
  v.cleanups.push(hoverPlay(body));
  const again = () => frontView(v, id);
  const form = body.querySelector(".fr-paste");
  if (form) form.onsubmit = async (e) => {
    e.preventDefault();
    const msg = form.querySelector(".lk-msg");
    try { const r = await ask({ do: "paste", id, text: form.text.value }); if (r.rejected.length) { msg.textContent = told(r); form.text.value = r.rejected.map((x) => x.text).join("\n"); if (r.added || r.merged) ctx.toast(told({ ...r, rejected: [] })); return; } ctx.toast(told(r)); again(); } catch (x) { msg.textContent = x.message; }
  };
  body.onclick = async (e) => {
    const j = e.target.closest("[data-jump]"), b = e.target.closest("button"), s = b?.dataset || {};
    if (j) { e.preventDefault(); const el = body.querySelector(`#fr-${j.dataset.jump}`), box = el.closest("details"); if (box) box.open = true; el.scrollIntoView({ block: "center" }); el.focus({ preventScroll: true }); }
    if (s.toc) { const el = body.querySelector(`#${s.toc}`); el?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); return; }
    if (s.a === "back") env.go({ d: "front" });
    if (s.a === "say") copy(ctx, SAY, "已复制，去对话里粘贴发送");
    if (s.work) env.go({ work: s.work });
    if (s.open) env.go({ id: s.open });
    if (s.ask) copy(ctx, yours[s.ask].ask, "已复制，把【】里的换成你的内容");
    if (s.keep) { const w = by[s.keep]; carry.fill = { link: w.links[0].url, title: w.title, intent: w.take ? `想借这一点：${w.take}` : "" }; env.go({ r: "new" }); }
    if (s.join) try { await ask({ do: "join", id, work: s.join, into: s.into }); ctx.toast("已合成一件，两边的数字分开留着"); again(); } catch (x) { ctx.toast(x.message, true); }
  };
}

const told = (r) => [r.added && `加了 ${r.added} 件`, r.merged && `${r.merged} 条是同一件，已经合起来`, r.rejected.length && `${r.rejected.length} 行没读懂：第 ${r.rejected.map((x) => x.line).join("、")} 行，${r.rejected[0].error}`].filter(Boolean).join("；");

function createDialog(v) {
  const { ctx, env } = v;
  ctx.openModal("新建研究", `<form class="form-stack lk-form" id="fr-new"><label>想研究什么<input class="input" name="title" maxlength="60" required placeholder="例如：手账类短视频的开头"></label>
    <label>链接，一行一个（可以先不贴）<textarea class="textarea" name="text" rows="5" placeholder="https://…&#10;后面可以写：标题 | 作者 | 发布日期 | 原作链接"></textarea></label>
    <details><summary>范围和数量</summary><label>去哪里找<input class="input" name="range" maxlength="200" placeholder="例如：B 站、小红书"></label><div class="fr-dates"><label>从<input class="input" type="date" name="from"></label><label>到<input class="input" type="date" name="to"></label><label>想要几件<input class="input" type="number" name="target" min="1" max="60" value="10"></label></div>
      <label class="rs-inline"><input type="checkbox" name="agent"> 让 AI 按这个范围帮我找，不只看我贴的</label></details>
    <p class="lk-fine">链接先存在这台电脑，不会自动去抓取。你说「${SAY}」之后，那边的 AI 才会打开看。</p><p class="lk-msg" role="alert"></p><div class="form-foot"><button class="btn btn-primary">建好</button></div></form>`);
  const f = document.getElementById("fr-new");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const g = new FormData(f);
    try { const r = await ask({ do: "create", title: g.get("title"), text: g.get("text"), range: g.get("range"), from: g.get("from"), to: g.get("to"), target: Number(g.get("target")) || 10, access: g.get("agent") ? "agent" : "paste" }); ctx.closeModal(); ctx.toast(told(r) || "建好了"); env.go({ front: r.id }); } catch (x) { f.querySelector(".lk-msg").textContent = x.message; }
  };
}
