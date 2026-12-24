/** 风格与动效：发现、详情、比较、收录。整页与弹层共用同一套代码。 */
import { looks, esc } from "./look-api.js";
import { lookStage, transport } from "./look-stage.js";
import { getMix, patchMix, clearMix, onMix, toggleBorrow, toggleLock, isEmpty, loadSelection } from "./look-mix.js";
import { copy, openApply } from "./look-apply.js";
import { api } from "./api.js";
import { bindPlateGallery, plateGallery } from "./plate-gallery.js";
import { openPromoteStyleModal, renderStyleDetail } from "./style-detail.js";

const KIND = { style: "风格", effect: "动效", tech: "技术" };
const memory = { q: "", kind: "", mood: "", content: "", only: "", category: "", ready: "", scroll: 0, found: null, compare: [] };

export async function renderLooksView(container, ctx) {
  const p = ctx.state.params || {};
  // 剪辑台把这一页放进弹层里用：带上作品和时间段，隐去导航
  const pick = p.pick ? { pick: 1, pid: p.pid, from: p.from, to: p.to, label: p.label } : {};
  document.body.classList.toggle("lk-pick", Boolean(p.pick));
  if (p.plates) memory.only = "plates";
  await mountLooks(container, ctx, {
    plate: String(p.plates || ""),
    id: p.id, compare: p.compare, embedded: Boolean(p.pick), pid: p.pid || "",
    ...(p.from ? { seconds: [Number(p.from), Number(p.to)], scopeLabel: p.label } : {}),
    go: (params) => ctx.navigate("looks", null, true, { ...pick, ...params }),
  });
}

/** host 里打开整个模块。env: {id, compare, go(params), pid, scope, scopeLabel, onApplied, embedded, close} */
export async function mountLooks(host, ctx, env) {
  host.lkCleanup?.();
  const cleanups = [];
  host.lkCleanup = () => { cleanups.splice(0).forEach((f) => f()); };
  const guard = new MutationObserver(() => { if (!host.isConnected || !host.querySelector(".lk")) { host.lkCleanup?.(); } });
  cleanups.push(() => guard.disconnect());
  host.innerHTML = `<div class="lk"><div class="loading-state">正在打开…</div></div>`;
  const data = await looks.list();
  if (!host.isConnected) return;
  await adoptOldFavorites(data);
  const root = document.createElement("div");
  root.className = `lk${env.embedded ? " lk-embedded" : ""}`;
  root.innerHTML = `<div class="lk-body"></div><aside class="lk-tray" aria-label="当前组合" hidden></aside>`;
  host.replaceChildren(root);
  guard.observe(host, { childList: true });
  const body = root.querySelector(".lk-body"), names = Object.fromEntries(data.items.map((i) => [i.id, i]));
  // 离开后还在播的视频不会被浏览器回收，要主动停掉
  cleanups.push(() => root.querySelectorAll("video").forEach((x) => { x.pause(); x.removeAttribute("src"); x.load(); }));
  const view = { data, names, ctx, env, cleanups, body, host };
  tray(root.querySelector(".lk-tray"), view);
  if (env.compare) return compareView(view, env.compare.split(",").filter((i) => data.samples[i]).slice(0, 3));
  if (env.id && names[env.id]) return detailView(view, env.id);
  discover(view);
}

/** 旧集锦的收藏只存在浏览器里：按名称关联迁进来，只做一次，原记录不动。 */
async function adoptOldFavorites(data) {
  try {
    if (localStorage.getItem("avs.favorites.moved")) return;
    const old = JSON.parse(localStorage.getItem("avs.favorites") || "[]").map((r) => String(r).split("@")[0]);
    const ids = Object.entries(data.bindings).filter(([, b]) => b.some((x) => old.includes(x.ref))).map(([i]) => i);
    if (ids.length) data.user = await looks.act("favorite", { merge: ids });
    localStorage.setItem("avs.favorites.moved", "1");
  } catch { /* 读不到旧收藏就算了，不影响使用 */ }
}

// ---------------------------------------------------------------- 发现

function discover(v) {
  const { data, body, env, ctx } = v, m = memory;
  if (env.embedded && m.only === "plates") m.only = "";
  const option = (list, cur, all) => `<option value="">${all}</option>` + list.map((x) => `<option${x === cur ? " selected" : ""}>${esc(x)}</option>`).join("");
  body.innerHTML = `
    <header class="lk-top">
      <h1>${env.embedded ? esc(env.scopeLabel ? `给${env.scopeLabel}选风格` : "选风格与动效") : "风格与动效"}</h1>
      <form class="lk-ask" role="search">
        <label class="sr-only" for="lk-q">描述想要的感觉，或输入编号、名称</label>
        <input id="lk-q" autocomplete="off" maxlength="300" value="${esc(m.q)}" placeholder="说说内容和感觉，也说说不要什么；或直接输入编号、名称">
        <button class="btn btn-primary" type="submit">给我三个方向</button>
      </form>
      <div class="lk-top-acts"><button type="button" class="btn btn-ghost" data-a="add">收录灵感</button>
        ${data.pending ? `<button type="button" class="btn btn-ghost" data-a="pending">待确认的建议 ${data.pending}</button>` : ""}</div>
    </header>
    <section class="lk-found" aria-live="polite"></section>
    <section class="lk-wall" aria-label="可以直接播放的样片"></section>
    ${data.recipes.length ? `<section class="lk-recipes"><h2>我的配方</h2>${data.recipes.map((r) => `<button type="button" data-recipe="${esc(r.id)}"><b>${esc(r.name)}</b><small>${esc(r.note || "")}</small></button>`).join("")}</section>` : ""}
    <section class="lk-index">
      <div class="lk-filter">
        <div class="lk-tabs" role="group" aria-label="范围">
          ${[["", "全部"], ["style", "风格"], ["effect", "动效"], ["tech", "技术"]].map(([k, n]) => `<button type="button" data-kind="${k}" aria-pressed="${m.kind === k && !m.only}">${n}</button>`).join("")}
          <button type="button" data-only="favorites" aria-pressed="${m.only === "favorites"}">收藏</button><button type="button" data-only="recent" aria-pressed="${m.only === "recent"}">最近用过</button>
          ${env.embedded ? "" : `<button type="button" data-only="plates" aria-pressed="${m.only === "plates"}">旧集锦</button>`}
        </div>
        <select aria-label="分类" data-f="category">${option(data.categories, m.category, "全部分类")}</select>
        <select aria-label="气质" data-f="mood">${option(data.moods, m.mood, "全部气质")}</select>
        <select aria-label="内容" data-f="content">${option(data.contents, m.content, "全部内容")}</select>
        <select aria-label="状态" data-f="ready"><option value="">全部状态</option>${Object.entries(data.summary.stateNames).map(([k, n]) => `<option value="${k}"${m.ready === k ? " selected" : ""}>${n}</option>`).join("")}</select>
        <output class="lk-count"></output>
      </div>
      <div class="lk-list"></div>
    </section>`;
  const input = body.querySelector("#lk-q"), list = body.querySelector(".lk-list"), wall = body.querySelector(".lk-wall"), found = body.querySelector(".lk-found");
  const local = (i) => {
    const s = m.ready, tags = [...(i.facets.moods || []), ...i.tags], cs = [...(i.facets.contents || []), ...i.tags];
    return (!m.kind || i.kind === m.kind) && (!m.category || i.category === m.category) && (!m.mood || tags.includes(m.mood)) && (!m.content || cs.includes(m.content))
      && (!s || i.states[s]) && (!m.only || data.user[m.only].includes(i.id));
  };
  let hits = null, seq = 0;
  /** 旧集锦：另一套画法的 30 张试样，整块搬来，按需才加载。 */
  async function plates() {
    wall.replaceChildren(); v.wallStop?.();
    body.querySelector(".lk-count").textContent = "30 款旧版试样";
    list.innerHTML = `<div class="loading-state">正在打开旧集锦…</div>`;
    let styles;
    try { styles = (await api.listStyles()).styles || []; } catch (e) { list.innerHTML = `<p class="lk-list-note">旧集锦没能打开：${esc(e.message)}</p>`; return; }
    if (!body.isConnected || m.only !== "plates") return;
    list.innerHTML = `<p class="lk-list-note">这些是早期做的试样，画面比上面的样片简单，可以直接拿来开新片。与新风格的对应关系还没经你确认。</p>${plateGallery(styles)}`;
    bindPlateGallery(list, ctx, styles, renderStyleDetail, (st) => openPromoteStyleModal(ctx, st, plates));
    const card = env.plate && list.querySelector(`#style-card-${CSS.escape(env.plate)}`);
    if (card) { card.scrollIntoView({ block: "center" }); card.focus({ preventScroll: true }); }
  }
  function draw() {
    const old = m.only === "plates" && !env.embedded;
    body.querySelectorAll(".lk-filter select").forEach((x) => { x.hidden = old; });
    if (old) return plates();
    const rows = (hits || data.items).filter(local), plain = !hits && !m.only && !m.category && !m.mood && !m.content && !m.ready;
    if (m.only) rows.sort((a, b) => data.user[m.only].indexOf(a.id) - data.user[m.only].indexOf(b.id));
    const live = rows.filter((i) => data.samples[i.id]), rest = rows.filter((i) => !data.samples[i.id]);
    // 看得见动态的占画面；没有样片的只列文字，不做假封面
    drawWall(wall, live, v);
    body.querySelector(".lk-count").textContent = plain && !m.kind ? `${data.items.length} 条，${live.length} 条有完整样片` : `${rows.length} 条，${live.length} 条有完整样片`;
    const groups = new Map();
    rest.forEach((i) => { const g = hits || m.only ? "" : i.kind === "style" ? i.category : i.kind === "tech" ? (data.sketches[i.id] ? "技术：有动态示例" : "技术：先有提示词，视频待做") : KIND[i.kind]; groups.set(g, [...(groups.get(g) || []), i]); });
    list.innerHTML = rest.length ? `<p class="lk-list-note">${rest.some((i) => data.sketches[i.id]) ? "以下是几秒的动态示意，只用来看个大概，不能换文案；技术条目点开有五条典型示例和提示词。" : "以下只有文字资料；可以推荐、借用、生成指令。"}</p>` + [...groups].map(([g, items]) =>
      `<div class="lk-group">${g ? `<h2>${esc(g)}</h2>` : ""}<ul${items.some((i) => data.sketches[i.id]) ? ' class="lk-sketches"' : ""}>${items.map((i) => `<li><button type="button" data-open="${i.id}">${data.sketches[i.id] ? `<video muted loop playsinline preload="none" aria-hidden="true" data-poster="${data.sketches[i.id].poster}" data-src="${data.sketches[i.id].loop}"></video>` : ""}<b>${esc(i.name)}</b><span class="mono">${i.id}</span><small>${esc(i.line)}</small></button></li>`).join("")}</ul></div>`).join("")
      : rows.length ? "" : `<div class="lk-none"><p>${m.only === "favorites" ? "还没有收藏。打开任意一条，点“收藏”就会出现在这里。" : m.only === "recent" ? "还没有用过。应用到作品后会记在这里。" : "没有符合的条目。"}</p>${m.only ? "" : `<button type="button" class="btn" data-a="reset">清除条件</button>`}</div>`;
    v.listStop?.();
    v.listStop = playSeen(list);
    if (!v.listBound) { v.listBound = true; v.cleanups.push(() => v.listStop?.()); }
  }
  async function lookup() {
    const q = input.value.trim(), n = ++seq;
    m.q = input.value;
    // 长句是在描述需求，等按下按钮再推荐；短词和编号边输边找
    if (!q || q.length > 14) { hits = null; if (!q) { m.found = null; found.replaceChildren(); } return draw(); }
    try { const r = await looks.list({ q }); if (n === seq && body.isConnected) { hits = r.items; draw(); } } catch (e) { ctx.toast(e.message, true); }
  }
  let wait = 0;
  input.oninput = () => { clearTimeout(wait); wait = setTimeout(lookup, 180); };
  body.querySelector(".lk-ask").onsubmit = async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    clearTimeout(wait);
    if (!q) return input.focus();
    if (/^[set]\d{3,5}$/i.test(q) && v.names[q.toUpperCase()]) return env.go({ id: q.toUpperCase() });
    try { m.q = q; m.found = await looks.act("recommend", { text: q }); hits = null; drawFound(found, v); draw(); found.scrollIntoView({ block: "nearest" }); } catch (err) { ctx.toast(err.message, true); }
  };
  body.addEventListener("change", (e) => { const f = e.target.dataset.f; if (f) { m[f] = e.target.value; draw(); } });
  body.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.open) { m.scroll = scroller(body)?.scrollTop || 0; return env.go({ id: b.dataset.open }); }
    if (b.dataset.cmp) { const on = m.compare.includes(b.dataset.cmp); if (!on && m.compare.length > 2) return ctx.toast("最多同时比较三个"); m.compare = on ? m.compare.filter((x) => x !== b.dataset.cmp) : [...m.compare, b.dataset.cmp]; patchMix({}); body.querySelectorAll(`[data-cmp="${b.dataset.cmp}"]`).forEach((x) => { x.setAttribute("aria-pressed", !on); x.textContent = on ? "加入比较" : "已加入比较"; }); }
    if ("kind" in b.dataset || b.dataset.only) {
      m.kind = b.dataset.kind || ""; m.only = b.dataset.only || "";
      body.querySelectorAll(".lk-tabs button").forEach((x) => x.setAttribute("aria-pressed", x === b));
      if (m.only !== "plates") env.plate = "";
      draw();
    }
    if (b.dataset.a === "reset") { Object.assign(m, { q: "", kind: "", mood: "", content: "", only: "", category: "", ready: "", found: null }); discover(v); }
    if (b.dataset.recipe) { const r = data.recipes.find((x) => x.id === b.dataset.recipe); loadSelection(r.selection); ctx.toast(`已载入配方「${r.name}」`); }
    if (b.dataset.a === "add") addDialog(v);
    if (b.dataset.a === "pending") pendingDialog(v);
    if (b.dataset.a === "cmp3") env.go({ compare: b.dataset.ids });
  });
  drawFound(found, v);
  draw();
  if (m.q && m.q.trim().length <= 14) lookup();
  if (m.scroll) { const s = scroller(body); if (s) s.scrollTop = m.scroll; }
}
const scroller = (el) => { for (let n = el; n; n = n.parentElement) if (/(auto|scroll)/.test(getComputedStyle(n).overflowY)) return n; return null; };

/** 封面快滚到时才取，画面看得见才播放；离开就停并放掉视频，几百条也不会一起解码。返回停止函数。 */
function playSeen(host) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches, films = [...host.querySelectorAll("video")];
  const drop = (x) => { x.pause(); if (x.getAttribute("src")) { x.removeAttribute("src"); x.load(); } };
  const near = new IntersectionObserver((es) => es.forEach(({ target: x, isIntersecting }) => {
    if (!isIntersecting) drop(x); else if (x.dataset.poster && !x.poster) x.poster = x.dataset.poster;
  }), { rootMargin: "400px" });
  const seen = new IntersectionObserver((es) => es.forEach(({ target: x, isIntersecting }) => {
    if (isIntersecting && !still) { if (!x.getAttribute("src")) x.src = x.dataset.src; x.play().catch(() => {}); } else x.pause();
  }), { threshold: 0.25 });
  films.forEach((x) => { near.observe(x); seen.observe(x); });
  return () => { near.disconnect(); seen.disconnect(); films.forEach(drop); };
}

function drawWall(wall, items, v) {
  const { samples } = v.data;
  v.wallStop?.();
  const styles = items.filter((i) => i.kind === "style"), effects = items.filter((i) => i.kind !== "style");
  const tile = (i) => {
    const s = samples[i.id], on = memory.compare.includes(i.id);
    return `<figure class="lk-tile"><button type="button" class="lk-play-area" data-open="${i.id}" aria-label="打开 ${esc(i.name)}">
      ${s.loop ? `<video muted loop playsinline preload="none" poster="${s.poster}" data-src="${s.loop}"></video>` : `<span class="lk-noloop">点开播放</span>`}</button>
      <figcaption><b>${esc(i.name)}</b><span class="mono">${i.id}</span><button type="button" data-cmp="${i.id}" aria-pressed="${on}">${on ? "已加入比较" : "加入比较"}</button><small>${esc(i.line)}</small></figcaption></figure>`;
  };
  wall.innerHTML = (styles.length > 2 ? `<div class="lk-lead">${styles.slice(0, 3).map(tile).join("")}</div><div class="lk-films">${styles.slice(3).map(tile).join("")}</div>` : styles.length ? `<div class="lk-films">${styles.map(tile).join("")}</div>` : "") + (effects.length ? `<h2>单独的动作</h2><div class="lk-moves">${effects.map(tile).join("")}</div>` : "");
  v.wallStop = playSeen(wall);
  v.cleanups.push(v.wallStop);
}

function drawFound(host, v) {
  const r = memory.found;
  if (!r) return host.replaceChildren();
  const films = r.items.map((i) => v.data.samples[i.id] || v.data.sketches[i.id]), canCompare = r.items.filter((i) => i.hasSample).map((i) => i.id);
  host.innerHTML = `<div class="lk-heard">${(r.heard || []).map((h) => `<span>${esc(h)}</span>`).join("")}${r.excluded ? `<small>按“不要”排除了 ${r.excluded} 种</small>` : ""}</div>
    ${r.message ? `<p class="lk-list-note">${esc(r.message)}</p>` : ""}
    <div class="lk-three">${r.items.map((i, n) => `<article>
      ${films[n]?.loop ? `<button type="button" class="lk-play-area" data-open="${i.id}" aria-label="打开 ${esc(i.name)}"><video muted loop playsinline${matchMedia("(prefers-reduced-motion: reduce)").matches ? "" : " autoplay"} src="${films[n].loop}" poster="${films[n].poster}"></video></button>` : `<div class="lk-blank"><p>${esc(i.visual)}</p><small>还没有动态样片</small></div>`}
      <h2><button type="button" data-open="${i.id}">${esc(i.name)}</button> <span class="mono">${i.id}</span>${!i.hasSample && films[n] ? ` <small class="lk-tag">示意</small>` : ""}</h2>
      <p>${esc(i.why.join("；"))}。</p>
      <dl><dt>不同在</dt><dd>${esc(i.difference)}</dd>${i.conditions.length ? `<dt>前提</dt><dd>${esc(i.conditions.join("；"))}</dd>` : ""}${i.risks.length ? `<dt>要留意</dt><dd>${esc(i.risks.join("；"))}</dd>` : ""}<dt>制作成本</dt><dd>${esc(i.cost)}，${esc(i.costNote)}</dd></dl></article>`).join("")}</div>
    <p class="lk-fine">推荐由本机规则按标签匹配，标签来自 AI 推断，未逐条经人确认。${canCompare.length > 1 ? `<button type="button" class="btn btn-sm" data-a="cmp3" data-ids="${canCompare.join(",")}">用同一段文案比较</button>` : ""}</p>`;
}

// ---------------------------------------------------------------- 详情

/** 换上统一测试内容；与后端 test_params 同一规则：数字没给就归零，不让旧数字配上新文案。 */
function testValue(p, t) {
  const x = t && p.role ? t.text[p.role] : undefined;
  if (p.type === "number") return t && p.role && "max" in p ? Math.min(p.max, Math.max(p.min, typeof x === "number" ? x : 0)) : null;
  return x ? String(x).slice(0, p.max || 200) : t && p.role === "quote" ? "" : null;
}

/** 技术示例怎么来的，如实写在画面下面 */
const BASIS = { real: "由这项技术真实运行", asset: "运行官方示例素材", simulated: "模拟画面，不是这项技术的真实输出", pending: "还没有视频，先看提示词" };
const basisOf = (x) => BASIS[x.loop ? x.basis : "pending"];
const demoNote = (x) => [basisOf(x), x.loop && x.note.replace(/。$/, ""), x.package && `所用工具：${x.package}`, x.license && `授权：${x.license}`].filter(Boolean).join("。") + "。";
const demoFilm = (a, x) => x.loop ? `<video class="lk-sketch" muted loop playsinline controls${matchMedia("(prefers-reduced-motion: reduce)").matches ? "" : " autoplay"} aria-label="${esc(a.name)}：${esc(x.name)}" poster="${x.poster}" src="${x.loop}"></video>`
  : `<div class="lk-blank"><p>${esc(x.text)}</p><small>这条还没有视频</small></div>`;
const demoStage = (a, demos) => { const x = demos.find((q) => q.loop) || demos[0]; return `<div class="lk-stage lk-demo-stage">${demoFilm(a, x)}</div><p class="lk-fine lk-demo-note">${esc(demoNote(x))}</p>`; };
function demoList(demos) {
  const on = demos.find((q) => q.loop) || demos[0];
  return `<section class="lk-demos" aria-label="典型示例"><h2>五条典型示例</h2><ol>${demos.map((x) => `<li><button type="button" class="lk-demo" data-demo="${x.id}" aria-pressed="${x === on}">
      ${x.poster ? `<img src="${x.poster}" alt="" width="96" height="54" loading="lazy">` : `<span class="lk-demo-none" aria-hidden="true">待做</span>`}<b>${esc(x.name)}</b><small>${esc(x.text)}</small></button>
      <button type="button" class="lk-link" data-prompt="${x.id}" aria-label="复制「${esc(x.name)}」的提示词">复制提示词</button></li>`).join("")}</ol></section>`;
}

async function detailView(v, id) {
  const { body, data, env, ctx } = v;
  const d = await looks.get(id), a = d.asset, s = d.sample, k = d.sketch, spec = a.spec || {};
  if (!body.isConnected) return;
  const fav = data.user.favorites.includes(id);
  const basis = data.basis[a.provenance?.spec?.basis] || "";
  const listOf = (title, rows) => rows?.length ? `<h3>${title}</h3><ul>${rows.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
  const rel = (title, rows) => rows.length ? `<div><h3>${title}</h3><p>${rows.map((r) => `<button type="button" data-open="${r.id}"${r.hasSample ? ' class="has"' : ""}>${esc(r.name)}</button>`).join("")}</p></div>` : "";
  body.innerHTML = `
    <div class="lk-detail">
      <div class="lk-stage-col">
        <button type="button" class="lk-back" data-a="back">← 返回</button>
        ${s ? `<div class="lk-stage"></div><div class="lk-transport"></div>
          <div class="lk-stage-opts">
            <div class="lk-tabs" role="group" aria-label="画幅">${s.aspects.map((x, i) => `<button type="button" data-aspect="${x}" aria-pressed="${!i}">${{ "16:9": "横屏", "9:16": "竖屏", "1:1": "方形" }[x]}</button>`).join("")}</div>
            ${s.params.some((p) => p.role) ? `<label>测试内容 <select data-test><option value="">样片原文案</option>${data.tests.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join("")}</select></label>` : ""}
          </div><p class="lk-fine lk-testnote">${esc(s.note)}</p>`
        : d.hasCode ? `<div class="lk-stage lk-code"><div class="lk-blank"><p>这条收录了外部代码</p><small>会在隔离环境里运行：不能联网，也读不到工作台的内容。如果代码卡死，关掉这一页即可。</small><button type="button" class="btn" data-a="run">运行代码</button></div></div>`
        : d.demos.length ? demoStage(a, d.demos)
        : k ? `<div class="lk-stage"><video class="lk-sketch" muted loop playsinline controls${matchMedia("(prefers-reduced-motion: reduce)").matches ? "" : " autoplay"} aria-label="${esc(a.name)} 效果示意" poster="${k.poster}" src="${k.loop}"></video></div>
          <p class="lk-fine">效果示意：只用来看个大概，不能换文案，也不代表最终画质。${k.from !== id ? `画面取自配套风格「${esc(data.items.find((x) => x.id === k.from)?.name || k.from)}」。` : ""}${k.simplified ? "这是简化画面，不是真实渲染或实拍。" : ""}</p>`
        : `<div class="lk-stage"><div class="lk-blank"><p>${esc(a.visual || a.action || a.role)}</p><small>还没有动态样片，这里只展示文字资料</small></div></div>`}
        ${d.bindings.map((b) => `<p class="lk-fine">旧集锦里有一张同类试样「${esc(b.name)}」，关联待你确认。<button type="button" class="lk-link" data-a="plate" data-ref="${esc(b.ref)}">去看</button></p>`).join("")}
      </div>
      <div class="lk-info">
        <p class="lk-id"><span class="mono">${id}</span> ${esc(a.category || KIND[a.kind])} · 第 ${a.revision} 版</p>
        <h1>${esc(a.name)}</h1>
        <p class="lk-line">${esc(a.visual || a.action || a.role)}</p>
        ${a.use ? `<p class="lk-use">适合${esc(a.use)}</p>` : ""}${a.constraint ? `<p class="lk-use">约束：${esc(a.constraint)}</p>` : ""}
        <div class="lk-acts">
          ${a.kind === "style" ? `<button type="button" class="btn btn-primary" data-a="main">用作主风格</button>` : a.kind === "effect" ? `<button type="button" class="btn btn-primary" data-a="effect">加上这个动效</button>` : ""}
          <button type="button" class="btn" data-a="fav" aria-pressed="${fav}">${fav ? "已收藏" : "收藏"}</button>
          ${s ? `<button type="button" class="btn" data-a="cmp">比较</button>` : ""}
          <button type="button" class="btn btn-ghost" data-a="edit">修改</button>
        </div>
        ${a.kind === "style" ? `<fieldset class="lk-borrow"><legend>只借其中一项</legend>${Object.entries(data.dims).filter(([k]) => !spec.dims || spec.dims[k]).map(([k, n]) => `<button type="button" data-dim="${k}" aria-pressed="${getMix().borrow[k] === id}" title="${esc(spec.dims?.[k] || "这一项还没有单独拆解，Agent 会按整体描述理解")}">${n}</button>`).join("")}</fieldset>` : ""}
        ${s?.params.length ? `<details class="lk-fold" ${env.embedded ? "" : "open"}><summary>换成自己的文案</summary><form class="lk-params">${s.params.map((p) => field(p)).join("")}</form></details>` : ""}
        ${d.demos.length ? demoList(d.demos) : Object.keys(spec).length ? `<details class="lk-fold"><summary>完整规格${basis ? `<small>${esc(basis)}</small>` : ""}</summary><div class="lk-spec">
          ${spec.strategy ? `<p>${esc(spec.strategy)}</p>` : ""}${listOf("不能丢的特征", spec.core)}${listOf("可以调整", spec.adaptable)}
          ${spec.dims ? `<h3>各项规则</h3><dl>${Object.entries(spec.dims).map(([k, x]) => `<dt>${data.dims[k]}</dt><dd>${esc(x)}</dd>`).join("")}</dl>` : ""}
          ${spec.phases ? `<h3>动作顺序</h3><ol>${spec.phases.map((p) => `<li><span class="mono">${Math.round(p.from * 100)}–${Math.round(p.to * 100)}%</span> ${esc(p.action)}${p.trigger ? `<small>触发：${esc(p.trigger)}</small>` : ""}</li>`).join("")}</ol>` : ""}
          ${listOf("留给 Agent 发挥", spec.free)}${listOf("避免", spec.avoid)}${listOf("做不到的", spec.limits)}</div></details>`
          : `<p class="lk-fine">规格还没拆解，只有上面这句话。可以自己补，也可以请 Agent 拆解后由你确认。</p>`}
        <details class="lk-fold"><summary>完成情况与来源</summary><ul class="lk-states">${Object.entries(d.stateNames).map(([k, n]) => `<li class="${d.states[k] ? "yes" : ""}">${n}<span class="sr-only">${d.states[k] ? "：是" : "：否"}</span></li>`).join("")}</ul>
          <p class="lk-fine">来源：${esc(a.origin || "你收录的")}${a.license ? `；授权：${esc(a.license)}` : ""}${a.tech?.length ? `；可用技术：${esc(a.tech.join("、"))}` : ""}</p>
          ${d.history.length ? `<ol class="lk-history">${d.history.slice().reverse().map((h) => `<li>第 ${h.revision} 版 · ${esc(h.at.slice(0, 16).replace("T", " "))} · ${esc(data.basis[h.basis] || "")} ${esc(h.note || "")}${h.revision !== a.revision ? ` <button type="button" class="lk-link" data-restore="${h.revision}">恢复这一版</button>` : ""}</li>`).join("")}${d.history[0].revision > 1 ? `<li>第 1 版 · 原库 <button type="button" class="lk-link" data-restore="1">恢复这一版</button></li>` : ""}</ol>` : ""}</details>
        <div class="lk-related">${rel("搭配的动效", d.related.effects)}${rel("示例风格", d.related.example)}${rel("用到它的风格", d.related.usedByStyles)}${rel("用到它的动效", d.related.usedByEffects)}${rel("相近的", d.related.similar)}</div>
      </div>
    </div>`;
  let stage, bar;
  if (s) {
    const host = body.querySelector(".lk-stage"), box = body.querySelector(".lk-transport"), cfg = { id, title: a.name, aspect: s.aspects[0], params: {} };
    stage = lookStage(host, { ...cfg, onReady: (i) => bar?.setDuration(i.duration) });
    bar = transport(box, { duration: s.duration, targets: () => [stage], fullscreen: () => stage.frame, audioUrl: s.audio });
    v.cleanups.push(() => { bar.stop(); stage.destroy(); });
    const form = body.querySelector(".lk-params");
    body.querySelectorAll("[data-aspect]").forEach((b) => { b.onclick = () => { body.querySelectorAll("[data-aspect]").forEach((x) => x.setAttribute("aria-pressed", x === b)); stage.update({ aspect: b.dataset.aspect }); }; });
    const test = body.querySelector("[data-test]");
    if (test) test.onchange = () => {
      const t = data.tests.find((x) => x.id === test.value);
      s.params.forEach((p) => { const el = form.elements[p.key]; el.value = testValue(p, t) ?? p.default; });
      if (t?.text.quote) for (const k of ["before", "after"]) if (form.elements[k]) form.elements[k].value = t.text[k] || "";
      body.querySelector(".lk-testnote").textContent = [t?.note, s.note].filter(Boolean).join(" ");
      form.oninput();
    };
    if (form) {
      form.oninput = () => stage.update({ params: readParams(form, s.params) }, 350);
      form.onsubmit = (e) => e.preventDefault();
    }
  }
  body.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const act = b.dataset.a;
    try {
      if (b.dataset.open) return env.go({ id: b.dataset.open });
      if (b.dataset.prompt) return copy(ctx, d.demos.find((x) => x.id === b.dataset.prompt).prompt, "已复制提示词");
      if (b.dataset.demo) {
        const x = d.demos.find((q) => q.id === b.dataset.demo), host = body.querySelector(".lk-demo-stage"), old = host.querySelector("video");
        if (old) { old.pause(); old.removeAttribute("src"); old.load(); }
        host.innerHTML = demoFilm(a, x);
        body.querySelector(".lk-demo-note").textContent = demoNote(x);
        body.querySelectorAll("[data-demo]").forEach((q) => q.setAttribute("aria-pressed", q === b));
        // 窄屏时画面在列表上方，切换后要看得见
        if (host.getBoundingClientRect().bottom < 80) host.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        return;
      }
      if (b.dataset.dim && getMix().style === id) return ctx.toast("它已经是主风格，各项都会用到");
      if (b.dataset.dim) { toggleBorrow(b.dataset.dim, id); b.setAttribute("aria-pressed", getMix().borrow[b.dataset.dim] === id); }
      if (b.dataset.restore) { await looks.act("restore", { id, revision: Number(b.dataset.restore), baseRevision: a.revision }); ctx.toast("已恢复，成为新的一版"); return env.go({ id }); }
      if (act === "back") return env.go({});
      if (act === "main") { patchMix({ style: id }); body.querySelectorAll("[data-dim]").forEach((x) => x.setAttribute("aria-pressed", false)); ctx.toast(`主风格换成「${a.name}」`); }
      if (act === "effect") { const f = body.querySelector(".lk-params"); patchMix({ effect: id, params: f ? changedParams(f, s.params) : {} }); ctx.toast(`已加上「${a.name}」`); }
      if (act === "fav") { const on = b.getAttribute("aria-pressed") !== "true"; data.user = await looks.act("favorite", { id, on }); b.setAttribute("aria-pressed", on); b.textContent = on ? "已收藏" : "收藏"; }
      if (act === "cmp") { const other = [...memory.compare.filter((x) => x !== id), ...Object.keys(data.samples).filter((x) => x[0] === id[0] && x !== id)].slice(0, 1); return env.go({ compare: [id, ...other].join(",") }); }
      if (act === "edit") editDialog(v, a);
      if (act === "plate") { env.close?.(); ctx.navigate("looks", null, true, { plates: b.dataset.ref }); }
      if (act === "run") { const f = document.createElement("iframe"); f.setAttribute("sandbox", "allow-scripts"); f.title = "外部代码"; f.src = `/looks/code/${id}.html`; const box = body.querySelector(".lk-code"); box.replaceChildren(f); v.cleanups.push(() => f.remove()); }
    } catch (err) { ctx.toast(err.message, true); }
  };
  body.onkeydown = (e) => { if (bar && e.key === " " && !/INPUT|TEXTAREA|SELECT|BUTTON|SUMMARY/.test(e.target.tagName)) { e.preventDefault(); bar.toggle(); } };
}
const field = (p) => p.type === "choice" ? `<label>${esc(p.label)}<select name="${p.key}">${Object.entries(p.options).map(([k, n]) => `<option value="${k}"${k === p.default ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>`
  : p.type === "number" ? `<label>${esc(p.label)}<input type="${p.max > 100 ? "number" : "range"}" name="${p.key}" min="${p.min}" max="${p.max}" step="${p.step}" value="${p.default}"></label>`
  : (p.max || 0) > 40 ? `<label>${esc(p.label)}<textarea name="${p.key}" rows="2" maxlength="${p.max}">${esc(p.default)}</textarea></label>` : `<label>${esc(p.label)}<input name="${p.key}" maxlength="${p.max}" value="${esc(p.default)}"></label>`;
const readParams = (form, params) => Object.fromEntries(params.map((p) => [p.key, p.type === "number" ? Number(form.elements[p.key].value) : form.elements[p.key].value]));
const changedParams = (form, params) => Object.fromEntries(Object.entries(readParams(form, params)).filter(([k, x]) => x !== params.find((p) => p.key === k).default));

// ---------------------------------------------------------------- 比较

function compareView(v, ids) {
  const { body, data, env, ctx, names } = v;
  if (!ids.length) return env.go({});
  const kind = ids[0][0], pool = Object.keys(data.samples).filter((i) => i[0] === kind);
  const state = { test: "long", aspect: "16:9", duration: 8 };
  const common = () => ["16:9", "9:16", "1:1"].filter((x) => ids.every((i) => data.samples[i].aspects.includes(x)));
  if (!common().includes(state.aspect)) state.aspect = common()[0];
  body.innerHTML = `<div class="lk-compare"><header class="lk-top"><button type="button" class="lk-back" data-a="back">← 返回</button><h1>同一段内容，换个${kind === "S" ? "风格" : "动作"}看</h1></header>
    <div class="lk-locks"><span>锁定不变：</span><label>文案 <select data-c="test">${data.tests.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join("")}</select></label>
      <label>画幅 <select data-c="aspect">${common().map((x) => `<option>${x}</option>`).join("")}</select></label><label>时长 <select data-c="duration">${[6, 8, 10].map((x) => `<option value="${x}"${x === 8 ? " selected" : ""}>${x} 秒</option>`).join("")}</select></label><small class="lk-fine"></small></div>
    <div class="lk-panes" style="--n:${ids.length}">${ids.map((i, n) => `<section><div class="lk-stage" data-s="${n}"></div><div class="lk-pane-head"><select data-swap="${n}" aria-label="第 ${n + 1} 个">${pool.map((x) => `<option value="${x}"${x === i ? " selected" : ""}${ids.includes(x) && x !== i ? " disabled" : ""}>${esc(names[x].name)}</option>`).join("")}</select><button type="button" class="btn btn-sm" data-use="${i}">${kind === "S" ? "用作主风格" : "加上"}</button>${ids.length > 1 ? `<button type="button" class="btn btn-ghost btn-sm" data-drop="${i}">移除</button>` : ""}</div><p>${esc(names[i].line)}</p></section>`).join("")}</div>
    <div class="lk-transport"></div>${ids.length < 3 && pool.length > ids.length ? `<button type="button" class="btn" data-a="more">再加一个</button>` : ""}</div>`;
  const note = () => { const t = data.tests.find((x) => x.id === state.test); body.querySelector(".lk-locks small").textContent = `${t.note}。每支样片按同一时长等比播放，因此动作速度会与原片略有不同。`; };
  note();
  const stages = ids.map((i, n) => lookStage(body.querySelector(`[data-s="${n}"]`), { id: i, title: names[i].name, ...state }));
  const bar = transport(body.querySelector(".lk-transport"), { duration: state.duration, targets: () => stages, fullscreen: () => body.querySelector(".lk-panes") });
  v.cleanups.push(() => { bar.stop(); stages.forEach((s) => s.destroy()); });
  body.onchange = (e) => {
    const c = e.target.dataset.c;
    if (c) { state[c] = c === "duration" ? Number(e.target.value) : e.target.value; stages.forEach((s) => s.update(state)); bar.setDuration(state.duration); note(); }
    if (e.target.dataset.swap) env.go({ compare: ids.map((x, n) => (n === Number(e.target.dataset.swap) ? e.target.value : x)).join(",") });
  };
  body.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.a === "back") env.go({});
    if (b.dataset.a === "more") env.go({ compare: [...ids, pool.find((x) => !ids.includes(x))].join(",") });
    if (b.dataset.drop) env.go({ compare: ids.filter((x) => x !== b.dataset.drop).join(",") });
    if (b.dataset.use) { patchMix(kind === "S" ? { style: b.dataset.use } : { effect: b.dataset.use }); ctx.toast(`已选「${names[b.dataset.use].name}」`); }
  };
}

// ---------------------------------------------------------------- 组合托盘

function tray(el, v) {
  const { names, data, env, ctx } = v;
  let open = false;
  const draw = () => {
    const m = getMix(), cmp = memory.compare;
    el.hidden = isEmpty() && !cmp.length;
    if (el.hidden) return;
    const chip = (text, drop) => `<span class="lk-chip">${esc(text)}<button type="button" data-drop="${drop}" aria-label="移除 ${esc(text)}">×</button></span>`;
    el.innerHTML = `<div class="lk-tray-row"><div class="lk-chips">
        ${m.style ? chip(`主风格 ${names[m.style]?.name || m.style}`, "style") : ""}${Object.entries(m.borrow).map(([d, i]) => chip(`${data.dims[d]}借自 ${names[i]?.name || i}`, `borrow:${d}`)).join("")}${m.effect ? chip(`动效 ${names[m.effect]?.name || m.effect}`, "effect") : ""}
        ${cmp.length ? `<span class="lk-chip">比较 ${cmp.map((i) => esc(names[i]?.name)).join("、")}<button type="button" data-drop="cmp" aria-label="清空比较">×</button></span>` : ""}</div>
        ${cmp.length > 1 ? `<button type="button" class="btn btn-sm" data-a="compare">开始比较</button>` : ""}
        ${isEmpty() ? "" : `<button type="button" class="btn btn-sm btn-ghost" data-a="locks" aria-expanded="${open}">锁定 ${m.locks.length || ""}</button><button type="button" class="btn btn-sm btn-ghost" data-a="clear">清空</button>
        <button type="button" class="btn btn-sm btn-primary" data-a="apply">${env.onChoose ? "用于这个任务" : "看看会改什么"}</button>`}</div>
      ${open && !isEmpty() ? `<div class="lk-lockset" role="group" aria-label="保持作品现在的样子，不许改"><span>不许改：</span>${Object.entries(data.locks).map(([k, n]) => `<button type="button" data-lock="${k}" aria-pressed="${m.locks.includes(k)}">${n}</button>`).join("")}</div>` : ""}`;
  };
  el.onclick = (e) => {
    const b = e.target.closest("button"), m = getMix();
    if (!b) return;
    const d = b.dataset.drop;
    if (d === "cmp") { memory.compare = []; draw(); v.host.querySelectorAll("[data-cmp]").forEach((x) => { x.setAttribute("aria-pressed", false); x.textContent = "加入比较"; }); }
    else if (d?.startsWith("borrow:")) toggleBorrow(d.slice(7), m.borrow[d.slice(7)]);
    else if (d) patchMix(d === "effect" ? { effect: "", params: {} } : { [d]: "" });
    if (b.dataset.lock) toggleLock(b.dataset.lock);
    if (b.dataset.a === "locks") { open = !open; draw(); el.querySelector("[data-a=locks]")?.focus(); }
    if (b.dataset.a === "clear") clearMix();
    if (b.dataset.a === "compare") env.go({ compare: memory.compare.filter((x) => x[0] === memory.compare[0][0]).join(",") });
    if (b.dataset.a === "apply") env.onChoose ? env.onChoose([m.style, ...new Set(Object.values(m.borrow)), m.effect].filter(Boolean).map((i) => names[i]?.name || i).join(" + ")) : openApply(v);
  };
  draw();
  v.cleanups.push(onMix(draw));
}

// ---------------------------------------------------------------- 收录、修改、确认

function addDialog(v) {
  const { ctx, env } = v;
  ctx.openModal("收录灵感", `<form class="form-stack lk-form" id="lk-add"><label>写一句就行<textarea name="text" class="textarea" rows="3" maxlength="4000" placeholder="例如：雨夜车窗上的字，被雨刷一下一下擦亮"></textarea></label>
    <div class="lk-two"><label>这是<select name="kind" class="select"><option value="style">一种风格</option><option value="effect">一个动作</option></select></label><label>参考链接（可不填）<input name="link" class="input" type="url" placeholder="https://"></label></div>
    <details><summary>附上代码</summary><label>HTML 或脚本<textarea name="code" class="textarea mono" rows="5" maxlength="200000"></textarea></label><p class="lk-fine">默认不运行，打开后点“运行代码”才会在隔离环境里执行。</p></details>
    <details><summary>一次收录多条</summary><label>每行一条，或粘贴 JSON 列表<textarea name="bulk" class="textarea" rows="5"></textarea></label></details>
    <p class="lk-msg" role="alert"></p><div class="form-foot"><button class="btn btn-primary">收录</button></div></form>`);
  const f = document.getElementById("lk-add");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const g = Object.fromEntries(new FormData(f)), msg = f.querySelector(".lk-msg");
    try {
      if (g.bulk.trim()) {
        const t = g.bulk.trim(), rows = t[0] === "[" ? JSON.parse(t) : t.split("\n").map((x) => x.trim()).filter(Boolean);
        const r = await looks.act("bulk", { rows });
        ctx.toast(`收录 ${r.added.length} 条${r.skipped.length ? `，${r.skipped.length} 条已有` : ""}`);
        if (r.failed.length) { msg.textContent = r.failed.map((x) => `第 ${x.row} 条：${x.error}`).join("；"); return; }
        ctx.closeModal(); return env.go({});
      }
      if (!g.text.trim()) { msg.textContent = "先写一句描述"; return; }
      const a = await looks.act("add", { text: g.text.trim(), kind: g.kind, ...(g.code.trim() ? { code: g.code } : {}), ...(g.link ? { links: [g.link] } : {}) });
      ctx.closeModal(); ctx.toast(`已收录为 ${a.id}`); env.go({ id: a.id });
    } catch (err) { msg.textContent = err instanceof SyntaxError ? "JSON 格式不对，请检查括号和引号" : err.message; }
  };
}

const LINES = { core: "不能丢的特征", adaptable: "可以调整", free: "留给 Agent 发挥", avoid: "避免", limits: "做不到的", checks: "可以客观核对的", judge: "要人看片判断的" };
function editDialog(v, a) {
  const { ctx, env, data } = v, spec = a.spec || {}, main = a.kind === "style" ? "visual" : a.kind === "effect" ? "action" : "role";
  ctx.openModal(`修改 ${a.id}`, `<form class="form-stack lk-form" id="lk-edit"><label>名称<input name="name" class="input" required value="${esc(a.name)}"></label><label>一句话说明<textarea name="main" class="textarea" rows="2" required>${esc(a[main])}</textarea></label>
    ${a.kind === "style" ? `<label>适合<input name="use" class="input" value="${esc(a.use)}"></label>` : ""}<label>标签（用顿号分开）<input name="tags" class="input" value="${esc((a.tags || []).join("、"))}"></label>
    ${a.kind === "tech" ? "" : `<details><summary>规格（每行一条）</summary>${Object.entries(LINES).map(([k, n]) => `<label>${n}<textarea class="textarea" rows="3" name="s.${k}">${esc((spec[k] || []).join("\n"))}</textarea></label>`).join("")}${Object.entries(data.dims).map(([k, n]) => `<label>${n}<textarea class="textarea" rows="2" name="d.${k}">${esc(spec.dims?.[k] || "")}</textarea></label>`).join("")}</details>`}
    <p class="lk-msg" role="alert"></p><p class="lk-fine">保存后成为新的一版，旧版随时可以恢复；已经用在作品里的仍保持原来那一版。</p><div class="form-foot"><button class="btn btn-primary">保存为新版本</button></div></form>`);
  const f = document.getElementById("lk-edit");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const g = Object.fromEntries(new FormData(f)), patch = {};
    const put = (k, x, old) => { if (JSON.stringify(x) !== JSON.stringify(old)) patch[k] = x; };
    put("name", g.name.trim(), a.name); put(main, g.main.trim(), a[main]);
    if ("use" in g) put("use", g.use.trim(), a.use || "");
    put("tags", g.tags.split(/[、,，]/).map((x) => x.trim()).filter(Boolean), a.tags || []);
    if (a.kind !== "tech") {
      const next = { ...spec };
      for (const k of Object.keys(LINES)) { const r = g[`s.${k}`].split("\n").map((x) => x.trim()).filter(Boolean); if (r.length) next[k] = r; else delete next[k]; }
      const dims = Object.fromEntries(Object.keys(data.dims).map((k) => [k, g[`d.${k}`].trim()]).filter(([, x]) => x));
      if (Object.keys(dims).length) next.dims = dims; else delete next.dims;
      // 键的先后不影响内容，按键比较，避免没改动也产生新版本
      const flat = (o) => JSON.stringify(Object.entries(o).sort(([x], [y]) => (x < y ? -1 : 1)));
      if (flat({ ...next, dims: flat(next.dims || {}) }) !== flat({ ...spec, dims: flat(spec.dims || {}) })) patch.spec = next;
    }
    if (!Object.keys(patch).length) return ctx.closeModal();
    try { await looks.act("save", { id: a.id, patch, baseRevision: a.revision }); ctx.closeModal(); ctx.toast("已保存为新版本"); env.go({ id: a.id }); } catch (err) { f.querySelector(".lk-msg").textContent = err.message; }
  };
}

async function pendingDialog(v) {
  const { ctx, env } = v;
  const rows = (await looks.act("proposals")).filter((p) => p.status === "pending");
  ctx.openModal("待确认的建议", `<div class="lk-proposals">${rows.map((p) => `<article><h3>${esc(v.names[p.assetId]?.name || p.assetId)}</h3><p>${esc(p.reason)}</p><details><summary>要改的内容</summary><pre>${esc(JSON.stringify(p.patch, null, 1))}</pre></details><div><button type="button" class="btn btn-sm btn-primary" data-yes="${p.id}">采纳为新版本</button> <button type="button" class="btn btn-sm" data-no="${p.id}">不采纳</button></div></article>`).join("") || "<p>都处理完了。</p>"}</div>`);
  document.querySelector(".lk-proposals").onclick = async (e) => {
    const id = e.target.dataset.yes || e.target.dataset.no;
    if (!id) return;
    try { await looks.act("decide", { proposalId: id, accept: Boolean(e.target.dataset.yes) }); ctx.closeModal(); env.go({}); } catch (err) { ctx.toast(err.message, true); }
  };
}
