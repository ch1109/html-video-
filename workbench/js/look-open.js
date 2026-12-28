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
  host.innerHTML = `<section class="lk-open" aria-label="正在播">
    <div class="lk-open-bezel"><div class="lk-open-stage"></div></div>
    <div class="lk-open-say">
      <div class="lk-open-copy"><span class="lk-open-eyebrow">策展放映 · 每日精选</span><h2></h2><p></p></div>
      <div class="lk-open-acts">
        <button type="button" class="btn btn-primary" data-o="like">我喜欢这几秒</button>
        <button type="button" class="btn" data-o="open">看它怎么做</button>
        <div class="lk-open-sub">
          <button type="button" class="btn btn-ghost btn-sm" data-o="run"></button>
          <button type="button" class="btn btn-ghost btn-sm" data-o="next">换一段</button>
        </div>
      </div>
    </div>
  </section>`;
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

/** 想要的效果：一句人话一行。缺图项补齐统一 80×45 排印缩略框，保持全列严格左对齐。 */
export async function drawWants(host, v, title = "我想要的效果") {
  let c;
  try { c = await catalog(); } catch { return; }
  if (!host.isConnected) return;
  host.innerHTML = `<section class="lk-band">${title ? `<h2>${title}</h2>` : ""}<ul class="lk-wants">${c.wants.map((w) => {
    const p = cover(v, w);
    const thumb = p ? `<img src="${p.poster}" alt="" width="80" height="45" loading="lazy">` : `<span class="lk-want-mono" aria-hidden="true">${esc(w.say.slice(0, 2))}</span>`;
    return `<li><button type="button" data-w="${w.id}">${thumb}<span>${esc(w.say)}</span></button></li>`;
  }).join("")}</ul></section>`;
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
/** 光学色系微点映射至常见气质特征，外包 24×24px 透明点击热区、内显 14px 色点。 */
const SEE_SWATCHES = [
  ["warm", "is-warm", "暖意氛围", ["温暖", "复古", "手绘", "欢快"]],
  ["cool", "is-cool", "冷调科技", ["科技", "赛博", "冷峻", "夜间"]],
  ["sand", "is-sand", "纸感编辑", ["极简", "克制", "杂志", "文艺"]],
  ["mono", "is-mono", "高反差硬影", ["硬朗", "高反差", "悬疑", "戏剧"]],
];

/** 直接看：重构 33 枚椭圆胶囊墙为单行素字方向筛选 + 光学色系微点 + 可折叠高级特征抽屉。 */
export async function drawSee(host, v, card) {
  const c = await catalog(), m = v.memory;
  if (!host.isConnected) return () => {};
  const have = (i, n) => (n === 2 ? i.facets.moods || [] : [i.feel[FEEL[n][0]]].filter(Boolean));
  const pool = v.data.items.filter((i) => ["effect", "craft"].includes(i.kind) && coverOf(v.data, i).type === "video" && i.grade);
  // 策展排序：完整成片样片优先，白底原理演示退后不抢主位
  const good = (i) => (v.data.samples[i.id] && i.grade === "applied" ? 0 : i.grade === "applied" ? 1 : 2);
  const hit = (i, skip = -1) => m.f.every((x, n) => !x || n === skip || have(i, n).includes(x));
  const rows = pool.filter((i) => hit(i)).sort((a, b) => good(a) - good(b));
  const blind = m.f.some(Boolean) ? pool.filter((i) => m.f.some((x, n) => x && !have(i, n).length)).length : 0;
  const names = (n) => (n === 2 ? v.data.moods.map((x) => [x, x]) : Object.entries(c.feelNames[FEEL[n][0]]));
  const itemsOf = (n) => names(n).map(([k, x]) => [k, x, pool.filter((i) => hit(i, n) && have(i, n).includes(k)).length]).filter(([k, , q]) => q || m.f[n] === k);
  const dirRows = itemsOf(0);
  const tempoRows = itemsOf(1);
  const moodRows = itemsOf(2);
  const advCount = Number(Boolean(m.f[1])) + Number(Boolean(m.f[2]));
  const advOpen = Boolean(m.seeDrawer || advCount > 0);
  const swatchBtns = SEE_SWATCHES.map(([, cls, label, cands]) => {
    const target = moodRows.find(([k]) => cands.some((w) => k.includes(w)));
    if (!target) return "";
    const on = m.f[2] === target[0];
    return `<button type="button" class="lk-swatch-btn${on ? " is-active" : ""}" data-feel="2:${esc(target[0])}" aria-pressed="${on}" aria-label="${esc(label)}（${esc(target[1])}）" title="${esc(label)} · ${esc(target[1])}"><span class="lk-swatch-dot ${cls}" aria-hidden="true"></span></button>`;
  }).filter(Boolean).join("");
  const subGroup = (title, n, list) => (list.length ? `<div class="lk-feel-row" role="group" aria-label="${title}"><span class="lk-feel-label" aria-hidden="true">${title}</span><div class="lk-feel-opts">${list.map(([k, x]) => `<button type="button" class="lk-plain-opt" data-feel="${n}:${esc(k)}" aria-pressed="${m.f[n] === k}">${esc(x)}</button>`).join("")}</div></div>` : "");
  m.order = rows.map((i) => i.id);
  host.innerHTML = `<div class="lk-feel lk-feel-slim">
    <div class="lk-micro-filter">
      <div class="lk-filter-links" role="group" aria-label="方向">
        <button type="button" class="lk-filter-link${!m.f[0] ? " is-active" : ""}" data-a="nofacet" aria-pressed="${!m.f[0]}">全部方向</button>
        ${dirRows.map(([k, x]) => `<button type="button" class="lk-filter-link" data-feel="0:${esc(k)}" aria-pressed="${m.f[0] === k}">${esc(x)}</button>`).join("")}
      </div>
      <div class="lk-micro-tools">
        ${swatchBtns ? `<div class="lk-swatches" role="group" aria-label="氛围色系"><span>色系</span>${swatchBtns}</div>` : ""}
        <button type="button" class="lk-drawer-btn" data-see-drawer aria-expanded="${advOpen}">更多特征${advCount ? ` (${advCount})` : ""}</button>
      </div>
    </div>
    <div class="lk-feel-drawer"${advOpen ? "" : " hidden"}>${subGroup("快慢", 1, tempoRows)}${subGroup("气质", 2, moodRows)}</div>
    <p class="lk-feel-meta"><span>${rows.length} 个动态画面</span>${m.f.some(Boolean) ? `<button type="button" class="lk-link" data-a="nofacet">清空条件</button>` : ""}${stillButton()}</p>
  </div><div class="lk-see-wall"></div>${blind ? `<p class="lk-gap">另有 ${blind} 个还没标过这几项，没有列出来。<button type="button" class="lk-link" data-a="nofacet">清空条件</button></p>` : ""}`;
  host.querySelector("[data-see-drawer]")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const dr = host.querySelector(".lk-feel-drawer"), btn = e.currentTarget;
    if (!dr) return;
    dr.hidden = !dr.hidden;
    m.seeDrawer = !dr.hidden;
    btn.setAttribute("aria-expanded", String(!dr.hidden));
  });
  if (!rows.length) { host.querySelector(".lk-see-wall").innerHTML = `<div class="lk-none"><p>这几个条件加起来没有画面。</p><button type="button" class="btn" data-a="nofacet">清空条件</button></div>`; return () => {}; }
  return drawWall(host.querySelector(".lk-see-wall"), rows, card, m);
}
