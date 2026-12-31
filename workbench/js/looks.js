/** 创作灵感库：入口、主动暗房切换（D 键）、比较、组合托盘、收录与修改。发现页在 look-browse.js，详情在 look-detail.js。整页与弹层共用。 */
import { looks, esc } from "./look-api.js";
import { uiIcon } from "./icons.js";
import { lookStage, ownWords, transport } from "./look-stage.js";
import { detailView } from "./look-detail.js";
import { getMix, patchMix, clearMix, onMix, toggleBorrow, toggleLock, isEmpty, dropRule } from "./look-mix.js";
import { openApply } from "./look-apply.js";
import { discover, memory, params, readParams } from "./look-browse.js";
import { alikeBox, coverOf, mediaCompare, sameTopic, topicNote } from "./look-media.js";
import { entryView, versusView } from "./look-catalog.js";
import { comboView, termView } from "./look-atlas.js";
import { chooseView } from "./look-choose.js";
import { captureView } from "./research-capture.js";
import { labView } from "./research-detail.js";
import { trialView } from "./look-trials.js";
import { frontView } from "./look-front.js";
import { workView } from "./look-works.js";

const DARKROOM_KEY = "avs.looks.darkroom";
const DARKROOM_ICON = '<svg class="ui-icon ui-icon-sm" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
const DAYLIGHT_ICON = '<svg class="ui-icon ui-icon-sm" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';

/** 读取用户持久化的灵感库暗房浏览偏好（默认 false → 纯白画廊态）。 */
export function isLooksDarkroom() {
  try { return localStorage.getItem(DARKROOM_KEY) === "1"; } catch { return false; }
}

/** 同步全局 studioMode 与页面内全部「暗房浏览 D」切换按钮状态。 */
export function applyLooksDarkroom(on) {
  document.documentElement.dataset.studioMode = on ? "darkroom" : "editorial";
  document.querySelectorAll('[data-a="darkroom"]').forEach((btn) => {
    btn.setAttribute("aria-pressed", String(on));
    btn.setAttribute("aria-label", on ? "返回纯白画廊（快捷键 D）" : "切换暗房浏览（快捷键 D）");
    const lbl = btn.querySelector(".lk-lamp-label");
    if (lbl) lbl.textContent = on ? "亮态画廊" : "暗房";
    const iconSlot = btn.querySelector(".lk-lamp-icon");
    if (iconSlot) iconSlot.innerHTML = on ? DAYLIGHT_ICON : DARKROOM_ICON;
  });
}

/** 生成精致的「暗房 D」顶栏控光按钮（供画廊顶栏与详情页顶栏共用）。 */
export function darkroomButton() {
  const on = isLooksDarkroom();
  return `<button type="button" class="lk-lamp-toggle" data-a="darkroom" aria-pressed="${on}" aria-label="${on ? "返回纯白画廊（快捷键 D）" : "切换暗房浏览（快捷键 D）"}" title="按 D 键在纯白画廊与暗房浏览之间切换"><span class="lk-lamp-icon">${on ? DAYLIGHT_ICON : DARKROOM_ICON}</span><span class="lk-lamp-label">${on ? "亮态画廊" : "暗房"}</span><kbd class="lk-kbd" aria-hidden="true">D</kbd></button>`;
}

function toggleLooksDarkroom(ctx) {
  const next = document.documentElement.dataset.studioMode !== "darkroom";
  try { localStorage.setItem(DARKROOM_KEY, next ? "1" : "0"); } catch { /* 沙箱存储受限时仅本次生效 */ }
  applyLooksDarkroom(next);
  ctx?.toast?.(next ? "已进入暗房浏览（按 D 返回）" : "已切回纯白画廊");
}

function isEditableTarget(el) {
  if (!el || !(el instanceof Element)) return false;
  if (el.isContentEditable) return true;
  return Boolean(el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'));
}


export async function renderLooksView(container, ctx) {
  const p = ctx.state.params || {};
  const routeSeq = ctx.renderSeq;
  // 剪辑台把这一页放进弹层 iframe 里用：带上作品和时间段，隐去导航并立刻进入暗房防闪白
  const pick = p.pick ? { pick: 1, pid: p.pid, from: p.from, to: p.to, label: p.label } : {};
  document.body.classList.toggle("lk-pick", Boolean(p.pick));
  if (p.pick) document.documentElement.dataset.studioMode = "darkroom";
  if (!p.id && !p.compare && !p.entry && !p.r && !p.see && !p.try && !p.front && !p.work && !p.term && !p.combo) readParams(p);
  await mountLooks(container, ctx, {
    plate: String(p.plates || ""),
    id: p.id, compare: p.compare, entry: p.entry, r: p.r, see: p.see, trial: p.try, rules: p.rules, front: p.front, work: p.work, term: p.term, combo: p.combo, view: p.view, seg: p.seg, embedded: Boolean(p.pick), pid: p.pid || "",
    isRouteCurrent: () => ctx.renderSeq === routeSeq,
    ...(p.from ? { seconds: [Number(p.from), Number(p.to)], scopeLabel: p.label } : {}),
    // 不带编号就是回到发现页，把原来的条件带回去
    go: (to) => ctx.navigate("looks", null, true, { ...pick, ...(to.id || to.compare || to.entry || to.r || to.see || to.try || to.front || to.work || to.term || to.combo || to.d ? to : params()) }),
    sync: (q) => history.replaceState(null, "", `#looks?${new URLSearchParams(Object.entries({ ...pick, ...q }).filter(([, x]) => x))}`.replace(/\?$/, "")),
  });
}

/** host 里打开整个模块。env: {id, compare, go(params), pid, scope, scopeLabel, onApplied, embedded, close} */
export async function mountLooks(host, ctx, env) {
  // 单调递增代际 token：连续快速切页时严格隔离旧挂载的异步回调、清理函数与 URL 同步
  const mountSeq = (host.__lkMountSeq = (host.__lkMountSeq || 0) + 1);
  const isCurrent = () => host.__lkMountSeq === mountSeq && (!env.isRouteCurrent || env.isRouteCurrent());
  host.lkCleanup?.();
  const cleanups = [];
  const myCleanup = () => { cleanups.splice(0).forEach((f) => f()); };
  host.lkCleanup = myCleanup;
  // 非嵌入式整页进入 #looks 时：初始化纯白画廊（或已持久化暗房），绑定全局 D 键并确保离开路由清理
  if (!env.embedded) {
    document.body.classList.add("is-looks-view");
    applyLooksDarkroom(isLooksDarkroom());
    const onDarkKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.key !== "d" && e.key !== "D") return;
      if (isEditableTarget(e.target) || isEditableTarget(document.activeElement)) return;
      const modal = document.getElementById("modal-backdrop");
      if ((modal && !modal.hidden) || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      toggleLooksDarkroom(ctx);
    };
    window.addEventListener("keydown", onDarkKey);
    cleanups.push(() => {
      window.removeEventListener("keydown", onDarkKey);
      // 离开 #looks 路由时自动恢复暖棉纸态与默认 toast 位置（不打断同属 #looks 的子页切换，也不覆盖 #watch 暗房）
      queueMicrotask(() => {
        const h = location.hash || "";
        if (!document.querySelector(".main-canvas > .lk") && !/^#looks\b/.test(h)) {
          document.body.classList.remove("is-looks-view");
          if (!/^#watch\b/.test(h)) document.documentElement.dataset.studioMode = "editorial";
        }
      });
    });
  } else if (document.body.classList.contains("lk-pick")) {
    // 剪辑台嵌入式 iframe 选取态默认与剪辑台暗房保持一致，杜绝反向闪白
    document.documentElement.dataset.studioMode = "darkroom";
  }
  const guard = new MutationObserver(() => {
    // 严格仅清理当前代际自身，绝不误杀后来者的 host.lkCleanup
    if (isCurrent() && (!host.isConnected || !host.querySelector(".lk"))) {
      myCleanup();
    }
  });
  cleanups.push(() => guard.disconnect());
  host.innerHTML = `<div class="lk"><div class="loading-state">正在打开…</div></div>`;
  const shell = host.firstElementChild; // 切页时容器还是同一个，配合 mountSeq 双重校验晚到旧页不覆盖新页
  const data = await looks.list({ pid: env.pid });
  if (!isCurrent() || !shell.isConnected) return;
  await adoptOldFavorites(data);
  if (!isCurrent() || !shell.isConnected) return;
  const root = document.createElement("div");
  root.className = `lk${env.embedded ? " lk-embedded" : ""}`;
  root.innerHTML = `<div class="lk-body"></div><aside class="lk-tray" aria-label="当前组合" hidden></aside>`;
  host.replaceChildren(root);
  guard.observe(host, { childList: true });
  // 捕获阶段统一接管「暗房浏览 D」按钮点击，覆盖画廊/详情/专题/研究室全部子页
  if (!env.embedded) {
    const onLampClick = (e) => {
      const btn = e.target.closest?.('[data-a="darkroom"]');
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      toggleLooksDarkroom(ctx);
    };
    root.addEventListener("click", onLampClick, true);
    cleanups.push(() => root.removeEventListener("click", onLampClick, true));
  }
  const body = root.querySelector(".lk-body"), names = Object.fromEntries(data.items.map((i) => [i.id, i]));
  // 离开后还在播的视频不会被浏览器回收，要主动停掉
  cleanups.push(() => root.querySelectorAll("video").forEach((x) => { x.pause(); x.removeAttribute("src"); x.load(); }));
  const safeEnv = {
    ...env,
    sync: env.sync ? (q) => { if (isCurrent()) env.sync(q); } : undefined,
  };
  const view = { data, names, ctx, env: safeEnv, cleanups, body, host, memory, isCurrent, edit: (a) => editDialog(view, a), darkroomBtn: () => (env.embedded ? "" : darkroomButton()) };
  tray(root.querySelector(".lk-tray"), view);
  if (env.embedded && env.d) readParams({ d: env.d }); // 弹层里没有网址，去哪一页直接带进来
  if (/^[VMCDAX]\d{2}-\d{2}/.test(env.compare || "")) return versusView(view, env.compare.split(","));
  if (env.compare) return compareView(view, env.compare.split(",").filter((i) => names[i]).slice(0, 3));
  if (env.id && names[env.id]) return detailView(view, env.id);
  if (env.id) ctx.toast("未找到该条目，已返回列表", true);
  if (env.entry) return entryView(view, env.entry);
  if (env.term) return termView(view, env.term);
  if (env.combo) return comboView(view, env.combo);
  if (env.see) return chooseView(view);
  if (env.front) return frontView(view, env.front);
  if (env.work) return workView(view, env.work);
  if (env.r === "new") return captureView(view);
  if (env.r) return labView(view, env.r);
  if (env.trial) return trialView(view, env.trial, env.rules ? env.rules.split(",") : undefined);
  discover(view, { add: () => env.go({ r: "new" }), asset: addDialog, pending: pendingDialog });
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

// ---------------------------------------------------------------- 比较

function compareView(v, ids) {
  const { body, data, env, ctx, names } = v;
  if (!ids.length) return env.go({});
  // 都有样片、又是同一类，才能用同一段文案比；其余并排看示例
  if (!ids.every((i) => data.samples[i] && i[0] === ids[0][0])) {
    body.innerHTML = `<div class="lk-compare"><header class="lk-top"><button type="button" class="lk-back" data-a="back">← 返回</button><h1>并排看</h1></header><div class="lk-topic"></div><div class="lk-cmpbox"></div><div class="lk-alikebox"></div></div>`;
    alikeBox(body.querySelector(".lk-alikebox"), ids, names, ids.every((i) => coverOf(data, names[i]).type !== "video" || names[i].cover?.type === "image"));
    sameTopic(ids.map((i) => [i])).then((t) => {
      if (!body.isConnected || !body.querySelector(".lk-topic")) return;
      body.querySelector(".lk-topic").innerHTML = ids.length > 1 ? topicNote(t) : "";
      v.cleanups.push(mediaCompare(body.querySelector(".lk-cmpbox"), ids.map((i, n) => ({ item: names[i], cover: t ? { type: "image", src: t.items[n].url, poster: t.items[n].url, alt: t.items[n].alt, tag: "AI 示例" } : coverOf(data, names[i]) }))));
    });
    body.onclick = (e) => {
      const b = e.target.closest("button"), s = b?.dataset || {};
      if (s.a === "back") env.go({});
      if (s.open) env.go({ id: s.open });
      if (s.drop) { memory.compare = ids.filter((x) => x !== s.drop); env.go(memory.compare.length ? { compare: memory.compare.join(",") } : {}); }
    };
    return;
  }
  const kind = ids[0][0], pool = Object.keys(data.samples).filter((i) => i[0] === kind);
  const mine = memory.own || "", state = { test: mine ? "own" : "long", aspect: "16:9", duration: 8, words: mine };
  const common = () => ["16:9", "9:16", "1:1"].filter((x) => ids.every((i) => data.samples[i].aspects.includes(x)));
  if (!common().includes(state.aspect)) state.aspect = common()[0];
  body.innerHTML = `<div class="lk-compare"><header class="lk-top"><button type="button" class="lk-back" data-a="back">← 返回</button><h1>同一段内容，换个${kind === "S" ? "风格" : "动作"}看</h1></header>
    <div class="lk-locks"><span>锁定不变：</span><label>文案 <select data-c="test">${data.tests.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join("")}<option value="own">自己写一句</option></select></label>
      <label>画幅 <select data-c="aspect">${common().map((x) => `<option>${x}</option>`).join("")}</select></label><label>时长 <select data-c="duration">${[6, 8, 10].map((x) => `<option value="${x}">${x} 秒</option>`).join("")}</select></label><small class="lk-fine"></small></div>
    <form class="lk-own" hidden><label>你的一句话 <input class="input" name="own" maxlength="90" value="${esc(mine)}" placeholder="例如：雨停之前，先别急着走"></label><button class="btn">换上这句</button></form>
    <p class="lk-now" role="status"><span></span><button type="button" class="lk-link" data-a="cancel" hidden>不换了</button></p>
    <div class="lk-panes" style="--n:${ids.length}">${ids.map((i, n) => `<section><div class="lk-stage" data-s="${n}"></div><div class="lk-pane-head"><select data-swap="${n}" aria-label="第 ${n + 1} 个">${pool.map((x) => `<option value="${x}"${x === i ? " selected" : ""}${ids.includes(x) && x !== i ? " disabled" : ""}>${esc(names[x].name)}</option>`).join("")}</select><button type="button" class="btn btn-sm" data-use="${i}">${kind === "S" ? "用作主风格" : "加上"}</button>${ids.length > 1 ? `<button type="button" class="btn btn-ghost btn-sm" data-drop="${i}">移除</button>` : ""}</div><p>${esc(names[i].line)}</p><small class="lk-fine" data-fit="${n}"></small></section>`).join("")}</div>
    <div class="lk-transport"></div>${ids.length < 3 && pool.length > ids.length ? `<button type="button" class="btn" data-a="more">再加一个</button>` : ""}<div class="lk-alikebox"></div></div>`;
  alikeBox(body.querySelector(".lk-alikebox"), ids, names);
  const $ = (s) => body.querySelector(s), form = $(".lk-own"), now = $(".lk-now span"), stop = $("[data-a=cancel]"), busy = new Set();
  /** 每支样片收到的内容。自己的话按各处用途填进去，填不了的照实说。 */
  const give = (i) => (state.test === "own" ? { ...state, test: "long", params: ownWords(data.samples[i], state.words).params } : { ...state, params: {} });
  const stages = [], shown = () => stages.map((s) => s.shown);
  // 三支要一起换：有一支没换好，就还不算同一段内容
  function tell() {
    const now3 = shown(), same = now3.every((x) => x && ["test", "aspect", "duration", "words"].every((k) => x[k] === now3[0]?.[k])), at = now3[0];
    const typed = form.own.value.trim(), stale = !form.hidden && typed !== (at?.words || "");
    now.textContent = busy.size ? "正在换，下面还是上一版。" : !now3.every(Boolean) ? "" : !same ? "有一支没换成，现在不是同一段内容，先别直接比。" : stale ? "这句还没换上，下面是上一版。" : "";
    stop.hidden = !busy.size || !now3.some(Boolean);
    const t = data.tests.find((x) => x.id === at?.test);
    $(".lk-locks small").textContent = `${at?.words ? "用的是你写的这句" : t?.note || ""}。每支样片按同一时长等比播放，因此动作速度会与原片略有不同。`;
    ids.forEach((i, n) => { const w = now3[n]?.words, r = w ? ownWords(data.samples[i], w) : null; $(`[data-fit="${n}"]`).textContent = r ? [r.cut.length && `「${r.cut.join("」「")}」放不下整句，只放了一部分`, r.kept.length && `「${r.kept.join("」「")}」还是示例的字`].filter(Boolean).join("。") : ""; });
  }
  ids.forEach((i, n) => stages.push(lookStage($(`[data-s="${n}"]`), { id: i, title: names[i].name, ...give(i), onBusy: (on) => { on ? busy.add(n) : busy.delete(n); if (stages.length === ids.length) { tell(); if (!on && !busy.size) settle(); } } })));
  const bar = transport($(".lk-transport"), { duration: state.duration, targets: () => stages, fullscreen: () => $(".lk-panes") });
  /** 换完或取消以后，上面的选项跟画面对上。 */
  function settle() {
    const at = shown()[0];
    if (!at) return;
    state.aspect = at.aspect; state.duration = at.duration; state.words = at.words || ""; state.test = at.words ? "own" : at.test;
    $('[data-c="aspect"]').value = state.aspect; $('[data-c="duration"]').value = state.duration;
    if (form.hidden || at.words) $('[data-c="test"]').value = state.test;
    bar.setDuration(state.duration); tell();
  }
  const run = () => ids.forEach((i, n) => { busy.add(n); stages[n].update(give(i)); });
  $('[data-c="test"]').value = state.test; $('[data-c="duration"]').value = state.duration; $('[data-c="aspect"]').value = state.aspect; form.hidden = !mine;
  v.cleanups.push(() => { bar.stop(); stages.forEach((s) => s.destroy()); });
  form.own.oninput = tell;
  form.onsubmit = (e) => { e.preventDefault(); const w = form.own.value.trim(); if (!w) return form.own.focus(); memory.own = w; state.test = "own"; state.words = w; run(); tell(); };
  body.onchange = (e) => {
    const c = e.target.dataset.c;
    if (c === "test") {
      form.hidden = e.target.value !== "own";
      if (!form.hidden) { form.own.focus(); tell(); return; }
      memory.own = ""; state.test = e.target.value; state.words = "";
    } else if (c) state[c] = c === "duration" ? Number(e.target.value) : e.target.value;
    if (c) { run(); tell(); }
    if (e.target.dataset.swap) env.go({ compare: ids.map((x, n) => (n === Number(e.target.dataset.swap) ? e.target.value : x)).join(",") });
  };
  body.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.a === "back") env.go({});
    if (b.dataset.a === "cancel") { stages.forEach((s) => s.cancel()); busy.clear(); settle(); }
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
        ${m.style ? chip(`主风格 ${names[m.style]?.name || m.style}`, "style") : ""}${Object.entries(m.borrow).map(([d, i]) => chip(`${data.dims[d]}借自 ${names[i]?.name || i}`, `borrow:${d}`)).join("")}${m.effect ? chip(`动效 ${names[m.effect]?.name || m.effect}`, "effect") : ""}${m.rules.map((r) => chip(`借用 ${r.name || r.ref}`, `rule:${r.ref}`)).join("")}${m.exclude.map((x) => chip(`不要 ${x}`, `not:${x}`)).join("")}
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
    if (d === "cmp") { memory.compare = []; draw(); v.host.querySelectorAll("[data-cmp]").forEach((x) => { x.setAttribute("aria-pressed", false); }); }
    else if (d?.startsWith("borrow:")) toggleBorrow(d.slice(7), m.borrow[d.slice(7)]);
    else if (d?.startsWith("rule:")) dropRule(d.slice(5));
    else if (d?.startsWith("not:")) patchMix({ exclude: m.exclude.filter((x) => x !== d.slice(4)) });
    else if (d) patchMix(d === "effect" ? { effect: "", params: {} } : { [d]: "" });
    if (b.dataset.lock) toggleLock(b.dataset.lock);
    if (b.dataset.a === "locks") { open = !open; draw(); el.querySelector("[data-a=locks]")?.focus(); }
    if (b.dataset.a === "clear") clearMix();
    if (b.dataset.a === "compare") env.go({ compare: memory.compare.join(",") });
    if (b.dataset.a === "apply") env.onChoose ? env.onChoose([m.style, ...new Set(Object.values(m.borrow)), m.effect, ...m.rules.map((r) => r.name)].filter(Boolean).map((i) => names[i]?.name || i).join(" + ")) : openApply(v);
  };
  draw();
  v.cleanups.push(onMix(draw));
}

// ---------------------------------------------------------------- 收录、修改、确认

function addDialog(v) {
  const { ctx, env } = v;
  ctx.openModal("收录灵感", `<form class="form-stack lk-form" id="lk-add"><label>写一句就行<textarea name="text" class="textarea" rows="3" maxlength="4000" placeholder="例如：雨夜车窗上的字，被雨刷一下一下擦亮"></textarea></label>
    <div class="lk-two"><label>这是<select name="kind" class="select"><option value="style">一种风格</option><option value="effect">一个动作</option><option value="craft">一种手法（构图、灯光、运镜、剪辑、声音等）</option></select></label><label>归到哪里（可以以后再定）<select name="lib" class="select"><option value="">先放待整理</option>${v.data.taxonomy.libs.filter((x) => x.media.length).map((x) => `<option value="${x.code}">${esc(x.name)}</option>`).join("")}</select></label></div><div class="lk-two"><label>参考链接（可不填）<input name="link" class="input" type="url" placeholder="https://"></label></div>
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
      const a = await looks.act("add", { text: g.text.trim(), kind: g.kind, ...(g.code.trim() ? { code: g.code } : {}), ...(g.link ? { links: [g.link] } : {}), ...(g.lib ? { lib: g.lib } : {}) });
      ctx.closeModal(); ctx.toast(`已收录为 ${a.id}`); env.go({ id: a.id });
    } catch (err) { msg.textContent = err instanceof SyntaxError ? "JSON 格式不对，请检查括号和引号" : err.message; }
  };
}

const LINES = { core: "不能丢的特征", adaptable: "可以调整", free: "留给 Agent 发挥", avoid: "避免", limits: "做不到的", checks: "可以客观核对的", judge: "要人看片判断的" };
function editDialog(v, a) {
  const { ctx, env, data } = v, spec = a.spec || {}, main = { style: "visual", effect: "action", tech: "role", craft: "summary" }[a.kind], tax = data.taxonomy, place = a.place || {};
  ctx.openModal(`修改 ${a.id}`, `<form class="form-stack lk-form" id="lk-edit"><label>名称<input name="name" class="input" required value="${esc(a.name)}"></label><label>一句话说明<textarea name="main" class="textarea" rows="2" required>${esc(a[main])}</textarea></label>
    ${a.kind === "tech" ? "" : `<div class="lk-two"><label>主库<select name="lib" class="select"><option value="">待整理</option>${tax.libs.filter((x) => x.media.length).map((x) => `<option value="${x.code}"${x.code === place.lib ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label><label>二级分类<select name="sub" class="select"></select></label></div>`}${a.kind === "craft" ? `<label>通用提示词（要替换的内容写成【主题】这样）<textarea name="prompt" class="textarea" rows="5">${esc(a.prompt || "")}</textarea></label>` : ""}${a.kind === "style" ? `<label>适合<input name="use" class="input" value="${esc(a.use)}"></label>` : ""}<label>标签（用顿号分开）<input name="tags" class="input" value="${esc((a.tags || []).join("、"))}"></label>
    ${a.kind === "tech" ? "" : `<details><summary>规格（每行一条）</summary>${Object.entries(LINES).map(([k, n]) => `<label>${n}<textarea class="textarea" rows="3" name="s.${k}">${esc((spec[k] || []).join("\n"))}</textarea></label>`).join("")}${Object.entries(data.dims).map(([k, n]) => `<label>${n}<textarea class="textarea" rows="2" name="d.${k}">${esc(spec.dims?.[k] || "")}</textarea></label>`).join("")}</details>`}
    <p class="lk-msg" role="alert"></p><p class="lk-fine">保存后成为新的一版，旧版随时可以恢复；已经用在作品里的仍保持原来那一版。</p><div class="form-foot"><button class="btn btn-primary">保存为新版本</button></div></form>`);
  const f = document.getElementById("lk-edit");
  const subs = (cur) => { const x = tax.libs.find((y) => y.code === f.elements.lib?.value); if (f.elements.sub) f.elements.sub.innerHTML = `<option value="">未分</option>${(x?.subs || []).map((y) => `<option${y === cur ? " selected" : ""}>${esc(y)}</option>`).join("")}`; };
  subs(place.sub); if (f.elements.lib) f.elements.lib.onchange = () => subs("");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const g = Object.fromEntries(new FormData(f)), patch = {};
    const put = (k, x, old) => { if (JSON.stringify(x) !== JSON.stringify(old)) patch[k] = x; };
    put("name", g.name.trim(), a.name); put(main, g.main.trim(), a[main]);
    if ("use" in g) put("use", g.use.trim(), a.use || "");
    if ("prompt" in g) put("prompt", g.prompt.trim(), a.prompt || "");
    if ("lib" in g && (g.lib !== (place.lib || "") || g.sub !== (place.sub || ""))) { patch.lib = g.lib; patch.sub = g.sub; if (g.lib) patch.also = (place.also || []).filter((x) => x !== g.lib); }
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
