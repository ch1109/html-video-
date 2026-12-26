/** 发现页的开场，以及技法的前两个入口：我想要的效果、直接看。 */
import { looks, esc } from "./look-api.js";
import { catalog, wayRow } from "./look-catalog.js";
import { openLike } from "./look-like.js";
import { coverOf } from "./look-media.js";
import { lookStage } from "./look-stage.js";
import { drawWall, isStill, stillButton } from "./look-wall.js";

const day = () => Math.floor(Date.now() / 86400000);

/** 开场：一段真的在跑的样片，不是压过的小视频，所以放大了也清楚。每天换一段，也可以自己换。 */
export async function drawOpen(host, v) {
  let c;
  try { c = await catalog(); } catch { return () => {}; }
  const ids = c.lead.filter((i) => v.names[i] && v.data.samples[i]);
  if (!host.isConnected || !ids.length) return () => {};
  let n = v.memory.lead ?? day() % ids.length, stage = null, t = 0, tries = 0, run = !isStill(), raf = 0, last = 0;
  host.innerHTML = `<section class="lk-open" aria-label="正在播"><div class="lk-open-stage"></div><div class="lk-open-say"><div><h2></h2><p></p></div><div>
    <button type="button" class="btn btn-primary btn-lg" data-o="like">我喜欢这几秒</button><button type="button" class="btn btn-lg" data-o="open">看它怎么做</button>
    <button type="button" class="btn btn-ghost btn-lg" data-o="run"></button><button type="button" class="btn btn-ghost btn-lg" data-o="next">换一段</button></div></div></section>`;
  const $ = (s) => host.querySelector(s), now = () => ids[n], total = () => v.data.samples[now()].duration;
  const label = () => { $("[data-o=run]").textContent = run ? "暂停" : "播放"; };
  const tick = (at) => {
    if (!host.isConnected || !run) return;
    if (!document.hidden) { t = (t + Math.min(0.1, (at - last) / 1000)) % total(); stage?.seek(t); }
    last = at; raf = requestAnimationFrame(tick);
  };
  const go = (on) => { run = on; label(); cancelAnimationFrame(raf); if (on) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  function show() {
    const i = v.names[now()];
    v.memory.lead = n; t = run ? 0 : total() * 0.6;
    $("h2").textContent = i.name; $("p").textContent = `${i.line}。`;
    const still = coverOf(v.data, i).poster, box = $(".lk-open-stage");
    if (!stage && still) box.style.setProperty("--still", `url("${still}")`);
    if (stage) stage.update({ id: i.id, title: i.name });
    else stage = lookStage(box, { id: i.id, title: i.name, onReady: () => { box.dataset.ready = ""; stage.seek(t); }, onError: () => { if (tries++ < ids.length) { n = (n + 1) % ids.length; show(); } } });
  }
  show(); go(run);
  // 滚出去就停，回来接着播
  const eye = new IntersectionObserver(([r]) => { const on = r.isIntersecting && run; cancelAnimationFrame(raf); if (on) { last = performance.now(); raf = requestAnimationFrame(tick); } });
  eye.observe($(".lk-open-stage"));
  host.onclick = (e) => {
    const o = e.target.closest("[data-o]")?.dataset.o || (e.target.closest(".lk-open-stage") ? "run" : "");
    if (!o) return;
    e.stopPropagation();
    if (o === "run") go(!run);
    if (o === "next") { n = (n + 1) % ids.length; show(); }
    if (o === "open") v.open(now());
    if (o === "like") { go(false); openLike(v, { ref: now(), at: t, total: total() }); }
  };
  return () => { cancelAnimationFrame(raf); eye.disconnect(); stage?.destroy(); };
}

const cover = (v, w) => w.shows.map((i) => v.names[i] && coverOf(v.data, v.names[i])).find((c) => c?.poster);

/** 想要的效果：一句人话一行。 */
export async function drawWants(host, v, title = "我想要的效果") {
  let c;
  try { c = await catalog(); } catch { return; }
  if (!host.isConnected) return;
  host.innerHTML = `<section class="lk-band">${title ? `<h2>${title}</h2>` : ""}<ul class="lk-wants">${c.wants.map((w) => { const p = cover(v, w); return `<li><button type="button" data-w="${w.id}">${p ? `<img src="${p.poster}" alt="" width="80" height="45" loading="lazy">` : ""}<span>${esc(w.say)}</span></button></li>`; }).join("")}</ul></section>`;
}

/** 选了一句：先看能做到它的画面，再列出做法。 */
export async function drawWant(host, v, id, card) {
  const c = await catalog(), w = c.wants.find((x) => x.id === id);
  if (!host.isConnected) return () => {};
  if (!w) { drawWants(host, v, ""); return () => {}; }
  const ids = [...new Set([...w.shows, ...["demo", "near"].flatMap((role) => w.ways.flatMap((i) => (c.byId[i]?.links || []).filter((l) => l.role === role).map((l) => l.id)))])];
  const rows = ids.map((i) => v.names[i]).filter((i) => i && coverOf(v.data, i).type !== "none" && i.grade === "applied");
  v.memory.order = rows.map((i) => i.id);
  host.innerHTML = `<header class="lk-want-top"><button type="button" class="lk-back" data-w="">← 换一个效果</button><h2>${esc(w.say)}</h2><p>${esc(w.why)}</p></header><div class="lk-want-wall"></div>
    <section class="lk-band"><h2>有哪些做法</h2><ul class="lk-ways">${w.ways.map((i) => wayRow(v, c, c.byId[i])).join("")}</ul></section>`;
  const wall = host.querySelector(".lk-want-wall");
  if (rows.length) return drawWall(wall, rows, card, v.memory);
  wall.innerHTML = `<p class="lk-none">这个效果还没有像样的画面，先看下面的做法。</p>`;
  return () => {};
}

const FEEL = [["dir", "方向"], ["tempo", "快慢"], ["mood", "气质"]];
/** 直接看：会动的都放出来，按方向、快慢、气质收窄。没标过的不算符合，也说清楚有几条。 */
export async function drawSee(host, v, card) {
  const c = await catalog(), m = v.memory;
  if (!host.isConnected) return () => {};
  const have = (i, n) => (n === 2 ? i.facets.moods || [] : [i.feel[FEEL[n][0]]].filter(Boolean));
  const pool = v.data.items.filter((i) => ["effect", "craft"].includes(i.kind) && coverOf(v.data, i).type === "video" && i.grade), good = (i) => (v.data.samples[i.id] && i.grade === "applied" ? 0 : i.grade === "applied" ? 1 : 2);
  const hit = (i, skip = -1) => m.f.every((x, n) => !x || n === skip || have(i, n).includes(x));
  const rows = pool.filter((i) => hit(i)).sort((a, b) => good(a) - good(b)), blind = m.f.some(Boolean) ? pool.filter((i) => m.f.some((x, n) => x && !have(i, n).length)).length : 0;
  const names = (n) => (n === 2 ? v.data.moods.map((x) => [x, x]) : Object.entries(c.feelNames[FEEL[n][0]]));
  const group = ([, title], n) => { const own = names(n).map(([k, x]) => [k, x, pool.filter((i) => hit(i, n) && have(i, n).includes(k)).length]).filter(([k, , q]) => q || m.f[n] === k); return own.length ? `<div role="group" aria-label="${title}"><span aria-hidden="true">${title}</span>${own.map(([k, x]) => `<button type="button" data-feel="${n}:${k}" aria-pressed="${m.f[n] === k}">${esc(x)}</button>`).join("")}</div>` : ""; };
  m.order = rows.map((i) => i.id);
  host.innerHTML = `<div class="lk-feel">${FEEL.map(group).join("")}<p>${rows.length} 个${stillButton()}</p></div><div class="lk-see-wall"></div>${blind ? `<p class="lk-gap">另有 ${blind} 个还没标过这几项，没有列出来。${`<button type="button" class="lk-link" data-a="nofacet">清空条件</button>`}</p>` : ""}`;
  if (!rows.length) { host.querySelector(".lk-see-wall").innerHTML = `<div class="lk-none"><p>这几个条件加起来没有画面。</p><button type="button" class="btn" data-a="nofacet">清空条件</button></div>`; return () => {}; }
  return drawWall(host.querySelector(".lk-see-wall"), rows, card, m);
}
