/** 示例媒体：图片、前后对照、镜头 A/B、视频、试听。卡片、详情和对比共用。这些只是示例，不能换文案。 */
import { looks, esc } from "./look-api.js";
import { cutStage } from "./look-cuts.js";
import { addRules } from "./look-mix.js";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const clock = (s) => (s ? (s < 60 ? `${Math.round(s * 10) / 10} 秒` : `${Math.floor(s / 60)} 分 ${Math.round(s % 60)} 秒`) : "");

/** 一条资产在列表里拿什么当封面、能做什么。样片最优先，其次示例媒体，最后才是动态示意。 */
export function coverOf(data, i) {
  const s = data.samples[i.id], c = i.cover, k = data.sketches[i.id];
  if (s && s.poster) return { type: "video", src: s.loop, poster: s.poster, tag: s.params.some((p) => p.type === "text") ? "完整样片，可换文案" : "完整样片", time: clock(s.duration) };
  if (c) return { type: c.type, src: c.url, poster: c.pair?.[1] || (c.type === "image" ? c.url : c.poster), pair: c.pair, tag: [c.ai ? "AI 示例" : "示例", c.pair ? "前后对照" : c.type === "audio" ? "试听" : ""].filter(Boolean).join("，"), time: c.type === "image" ? "" : clock(c.seconds), alt: c.alt };
  if (k && k.poster) return { type: "video", src: k.loop, poster: k.poster, tag: i.kind === "tech" ? "技术示例" : k.from === i.id ? "动态示意" : "借用配套画面", time: "" };
  return { type: "none", tag: s ? "实时样片" : "只有文字" };
}

/** 哪里一样、哪里不一样。喜欢其中一处，可以只要那一处。 */
export async function alikeBox(host, ids, names, still = false) {
  if (!host || ids.length < 2) return;
  let d; try { d = await looks.act("alike", { ids, still }); } catch { return; }
  if (!host.isConnected) return;
  const want = (x, n) => (x.ref ? `<button type="button" class="lk-link" data-want="${x.ref}" data-name="${esc(n)}：${esc(x.name)}" title="只要这一处，加入组合">${esc(x.name)}</button>` : esc(x.name));
  host.innerHTML = !d.same.length && !d.diff.length ? `<p class="lk-fine">${d.blank.length ? `「${d.blank.map(esc).join("」「")}」还没有标过特征，` : ""}没法列出哪里一样、哪里不一样，直接看画面吧。</p>` : `<table class="lk-alike"><caption>哪里一样，哪里不一样</caption><thead><tr><td></td>${d.ids.map((i) => `<th scope="col">${esc(names[i].name)}</th>`).join("")}</tr></thead><tbody>
      ${d.diff.map((r) => `<tr><th scope="row">${esc(r.dim)}</th>${r.values.map((x) => `<td>${want(x, r.dim)}</td>`).join("")}</tr>`).join("")}${d.same.map((r) => `<tr class="is-same"><th scope="row">${esc(r.dim)}</th><td colspan="${d.ids.length}">都是${want(r, r.dim)}</td></tr>`).join("")}</tbody></table><p class="lk-fine">点带下划线的，可以只要那一处。${esc(d.basis)}。</p>`;
  host.onclick = (e) => { const b = e.target.closest("[data-want]"); if (!b) return; e.stopPropagation(); addRules([{ ref: b.dataset.want, name: b.dataset.name }]); b.setAttribute("aria-pressed", "true"); };
}

/** 鼠标停约 0.3 秒才播，移开就停；整页同时只播一个。返回停止函数。 */
export function hoverPlay(host) {
  let timer = 0, live = null;
  const stop = () => { clearTimeout(timer); if (live) { live.pause(); live.removeAttribute("src"); live.load(); live.closest(".lk-pic")?.removeAttribute("data-on"); live.remove(); live = null; } };
  const play = (pic) => {
    stop();
    if (!pic?.dataset.src) return;
    live = Object.assign(document.createElement("video"), { muted: true, loop: true, playsInline: true, src: pic.dataset.src });
    live.setAttribute("aria-hidden", "true"); pic.append(live); pic.dataset.on = "";
    live.play().catch(() => {});
  };
  const over = (e) => {
    const pic = e.target.closest?.(".lk-pic");
    if (e.pointerType === "touch" || !pic || pic.contains(live) || still()) return;
    clearTimeout(timer); timer = setTimeout(() => play(pic), 300);
  };
  const out = (e) => { const pic = e.target.closest?.(".lk-pic"); if (pic && !pic.contains(e.relatedTarget)) stop(); };
  host.addEventListener("pointerover", over); host.addEventListener("pointerout", out);
  const click = (e) => { const b = e.target.closest?.("[data-peek]"); if (!b) return; e.stopPropagation(); const pic = b.closest(".lk-card").querySelector(".lk-pic"); pic.contains(live) ? stop() : play(pic); };
  host.addEventListener("click", click, true);
  return () => { stop(); host.removeEventListener("pointerover", over); host.removeEventListener("pointerout", out); host.removeEventListener("click", click, true); };
}

/** 并排比较时要说清楚：是同一个题目，还是各画各的。groups 每组是一条做法的候选作品。 */
export const sameTopic = (groups) => (groups.length < 2 || groups.some((g) => !g.length) ? Promise.resolve(null) : looks.act("same", { groups }).then((r) => r.match).catch(() => null));
export const topicNote = (t) => (t ? `<p class="lk-differ is-same"><b>同一题目：${esc(t.subject)}。</b>题目原文和画幅一样，各由 AI 画一次。构图是它自己定的，会有出入，重点看画法。</p>` : `<p class="lk-differ"><b>当前为不同题材。</b>内容各不相同，只能用来认做法，不能直接比谁更好看。</p>`);

const credit = (x) => [x.sourceName, x.tool && `工具：${x.tool}`, x.licenseName].filter(Boolean).join("。") + "。";

/** 详情页首屏的示例区。返回 {html, bind(root, ctx, copy)}。 */
export function mediaStage(files, name) {
  const ok = files.filter((f) => !f.missing), by = (r, t) => ok.find((f) => f.role === r && (!t || f.type === t));
  const before = by("before", "image"), after = by("after", "image"), a = by("a", "video"), b = by("b", "video"), used = new Set();
  const tabs = [], cuts = ok.filter((f) => f.role === "cut" && f.cut);
  if (cuts.length > 1) { tabs.push({ label: "几种剪法", kind: "cuts", files: cuts }); cuts.forEach((f) => used.add(f)); }
  if (before && after) { tabs.push({ label: "前后对照", kind: "pair", files: [before, after] }); used.add(before).add(after); }
  if (a && b) { tabs.push({ label: "前后镜头", kind: "ab", files: [a, b] }); used.add(a).add(b); }
  ok.filter((f) => !used.has(f)).forEach((f) => tabs.push({ label: f.subject || f.roleName, kind: f.type, files: [f] }));
  const lost = files.length - ok.length;
  const html = `<div class="lk-media" data-n="0"><div class="lk-media-main"></div>${tabs.length > 1 ? `<div class="lk-tabs lk-media-tabs" role="group" aria-label="示例">${tabs.map((t, i) => `<button type="button" data-m="${i}" aria-pressed="${!i}">${esc(t.label)}</button>`).join("")}</div>` : ""}<p class="lk-fine lk-media-note"></p>${lost ? `<p class="lk-msg" role="alert">有 ${lost} 个示例文件找不到了，没有计入上面的内容。</p>` : ""}</div>`;
  function bind(root, ctx, copy) {
    const box = root.querySelector(".lk-media"), main = box.querySelector(".lk-media-main"), note = box.querySelector(".lk-media-note");
    let halt = null;
    const quiet = () => { halt?.(); halt = null; clear(); }, clear = () => main.querySelectorAll("video,audio").forEach((m) => { m.pause(); m.removeAttribute("src"); m.load(); });
    function show(n) {
      quiet();
      const t = tabs[n], [f, g] = t.files;
      box.querySelectorAll("[data-m]").forEach((x) => x.setAttribute("aria-pressed", Number(x.dataset.m) === n));
      const alt = (x) => esc(x.alt || `${name}：${x.subject || x.roleName}`);
      if (t.kind === "cuts") halt = cutStage(main, t.files);
      else if (t.kind === "pair") {
        main.innerHTML = `<div class="lk-pair" style="--ar:${f.width / f.height}"><img src="${g.url}" alt="${alt(g)}"><img class="lk-pair-top" src="${f.url}" alt="${alt(f)}"><i aria-hidden="true"></i><span>${esc(f.subject || "处理前")}</span><span>${esc(g.subject || "处理后")}</span><input type="range" min="0" max="100" value="50" aria-label="左右拖动，对照前后"></div>`;
        const p = main.firstChild; p.querySelector("input").oninput = (e) => p.style.setProperty("--x", `${e.target.value}%`);
      } else if (t.kind === "ab") {
        main.innerHTML = `<div class="lk-ab">${[f, g].map((x, i) => `<figure><video src="${x.url}" poster="${x.poster}" muted playsinline controls aria-label="${alt(x)}"></video><figcaption>${i ? "后一个镜头" : "前一个镜头"}${x.subject ? `：${esc(x.subject)}` : ""}</figcaption></figure>`).join("")}</div><button type="button" class="btn btn-sm lk-joined">连着播，看切点</button>`;
        const [x, y] = main.querySelectorAll("video");
        main.querySelector(".lk-joined").onclick = () => { y.pause(); y.currentTime = 0; x.currentTime = 0; x.onended = () => { x.onended = null; y.play().catch(() => {}); }; x.play().catch(() => {}); };
      } else if (t.kind === "image") {
        main.innerHTML = `<button type="button" class="lk-zoom" aria-label="放大查看"><img src="${f.url}" alt="${alt(f)}" width="${f.width}" height="${f.height}"></button>`;
        main.firstChild.onclick = () => zoom(f, alt(f));
      } else if (t.kind === "video") main.innerHTML = `<video class="lk-film" src="${f.url}" poster="${f.poster}" ${still() ? "" : "autoplay"} muted loop playsinline controls aria-label="${alt(f)}" style="--ar:${f.width / f.height}"></video>`;
      else main.innerHTML = `<div class="lk-sound"><b>${esc(f.subject || name)}</b><audio src="${f.url}" controls preload="metadata" aria-label="${alt(f)}"></audio></div>`;
      note.innerHTML = `${esc(credit(f))}${f.prompt ? `<button type="button" class="lk-link" data-mp>${f.codeUrl ? "复制画面说明" : "复制这个示例的生成提示词"}</button>` : ""}${f.codeUrl ? `<button type="button" class="lk-link" data-mc>复制 HTML 源码</button>` : ""}`;
      const c = note.querySelector("[data-mp]"); if (c) c.onclick = (e) => { e.stopPropagation(); copy(ctx, t.files.map((x) => x.prompt).filter(Boolean).join("\n\n"), "已复制生成提示词"); };
      const h = note.querySelector("[data-mc]"); if (h) h.onclick = async (e) => { e.stopPropagation(); const r = await fetch(f.codeUrl).catch(() => null); if (r?.ok) copy(ctx, await r.text(), "已复制 HTML 源码"); else { h.textContent = "源码读不到，刷新后再试"; } };
    }
    box.addEventListener("click", (e) => { const m = e.target.closest("[data-m]"); if (m) { e.stopPropagation(); show(Number(m.dataset.m)); } });
    // 同一时间只放一路声音
    main.addEventListener("play", (e) => document.querySelectorAll("audio,video").forEach((m) => { if (m !== e.target && !m.muted) m.pause(); }), true);
    show(0);
    return { stop: quiet, seek(x) { const v = main.querySelector("video,audio"); if (v) { v.currentTime = x; v.play().catch(() => {}); } } };
  }
  return { html, bind, tabs };
}

function zoom(f, alt) {
  const back = document.activeElement, d = document.createElement("dialog");
  d.className = "lk-zoomed"; d.setAttribute("aria-label", "放大查看");
  d.innerHTML = `<button type="button" class="lk-close">关闭</button><div tabindex="0"><img src="${f.url}" alt="${alt}"></div><p>点一下图片切换原始大小</p>`;
  d.querySelector("button").onclick = () => d.close();
  d.querySelector("img").onclick = () => d.toggleAttribute("data-full");
  d.addEventListener("close", () => { d.remove(); back?.focus({ preventScroll: true }); });
  document.body.append(d); d.showModal();
}

/** 并排看两三条。都是视频时一起播、暂停和逐帧；类型不同只并列，不假装同步。 */
export function mediaCompare(host, rows) {
  const kinds = new Set(rows.map((r) => r.cover.type)), films = kinds.size === 1 && kinds.has("video");
  host.innerHTML = `<div class="lk-panes" style="--n:${rows.length}">${rows.map(({ item: i, cover: c }) => `<section><div class="lk-cmp">${c.type === "video" ? `<video src="${c.src}" poster="${c.poster}" muted loop playsinline${films ? "" : " controls"} aria-label="${esc(i.name)}"></video>` : c.type === "image" ? `<img src="${c.src}" alt="${esc(c.alt || i.name)}">` : c.type === "audio" ? `<audio src="${c.src}" controls aria-label="${esc(i.name)}"></audio>` : `<p>${esc(i.line)}</p>`}</div><div class="lk-pane-head"><b>${esc(i.name)}</b><span class="lk-tag">${esc(c.tag)}</span><button type="button" class="btn btn-sm" data-open="${i.id}">看详情</button><button type="button" class="btn btn-ghost btn-sm" data-drop="${i.id}">移除</button></div><p>${esc(i.line)}</p></section>`).join("")}</div>
    ${films ? `<div class="lk-bar" role="group" aria-label="一起播放"><button type="button" data-v="play">播放</button><button type="button" data-v="prev">后退一帧</button><button type="button" data-v="next">前进一帧</button><label class="lk-rate"><span class="sr-only">播放速度</span><select data-v="rate"><option value="0.25">0.25×</option><option value="0.5">0.5×</option><option value="1" selected>1×</option></select></label><input type="range" min="0" max="1" step="0.001" value="0" aria-label="播放位置"><label><input type="checkbox" data-v="fit"> 按相对进度对齐</label></div>` : ""}
    <p class="lk-fine">${films ? "这些画面内容不同，只比较动作和节奏。默认按原速播放；时长不同时可以改成按相对进度对齐。" : kinds.size > 1 ? "类型不同，只并列看，不做同步。" : ""}</p>`;
  const vs = [...host.querySelectorAll("video")], audios = [...host.querySelectorAll("audio")];
  audios.forEach((a) => { a.onplay = () => audios.forEach((b) => b !== a && b.pause()); });
  if (!films) return () => [...vs, ...audios].forEach((x) => { x.pause(); x.removeAttribute("src"); x.load(); });
  const bar = host.querySelector(".lk-bar"), btn = bar.querySelector("[data-v=play]"), range = bar.querySelector("input[type=range]"), fit = bar.querySelector("[data-v=fit]"), rate = bar.querySelector("[data-v=rate]");
  const longest = () => Math.max(...vs.map((v) => v.duration || 0)) || 1;
  let raf = 0;
  const speeds = () => vs.forEach((v) => { v.playbackRate = Math.min(4, Math.max(0.1, Number(rate.value) * (fit.checked ? (v.duration || 1) / longest() : 1))); });
  const at = (x) => { vs.forEach((v) => { if (v.duration) v.currentTime = fit.checked ? x * v.duration : Math.min(x * longest(), v.duration - 0.01); }); range.value = x; };
  const tick = () => { const v = vs.find((x) => x.duration === longest()) || vs[0]; range.value = v.currentTime / (v.duration || 1); raf = requestAnimationFrame(tick); };
  const set = (on) => { btn.textContent = on ? "暂停" : "播放"; cancelAnimationFrame(raf); speeds(); vs.forEach((v) => (on ? v.play().catch(() => {}) : v.pause())); if (on) tick(); };
  bar.onclick = (e) => { const k = e.target.dataset.v; if (k === "play") set(btn.textContent === "播放"); if (k === "prev" || k === "next") { set(false); vs.forEach((v) => { v.currentTime = Math.max(0, v.currentTime + (k === "next" ? 1 : -1) / 30); }); } };
  bar.onchange = (e) => { if (e.target === fit) at(Number(range.value)); speeds(); };
  range.oninput = () => { set(false); at(Number(range.value)); };
  if (!still()) set(true);
  return () => { cancelAnimationFrame(raf); vs.forEach((v) => { v.pause(); v.removeAttribute("src"); v.load(); }); };
}
