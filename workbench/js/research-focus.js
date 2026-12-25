/** 看原作和圈重点：视频选时间、画面圈一块、代码选行、网页写哪一块。收录页和核对页共用。 */
import { esc } from "./look-api.js";

export const sec = (ms) => (ms / 1000).toFixed(1).replace(/\.0$/, "");
export const label = (f) => ({ time: `${sec(f.startMs)}–${sec(f.endMs)} 秒`, rect: `画面里圈的一块${f.atMs != null ? `（${sec(f.atMs)} 秒）` : ""}`, lines: `第 ${f.startLine}–${f.endLine} 行`, component: f.locator, whole: "整个" })[f.kind];
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

/** x 是一件素材（kind、url、尺寸、时长），focus 是它的选区。onChange 收到新的选区列表；不传就只看。 */
export function focusEditor(host, x, { focus = [], onChange = null } = {}) {
  let items = focus.filter((f) => f.kind !== "whole").map((f) => ({ ...f })), at = items.findIndex((f) => f.kind === "time"), adding = false, loop = true, frame = 0, dead = false;
  const edit = Boolean(onChange), moving = x.kind === "video" || x.kind === "audio", seen = x.kind === "video" || x.kind === "image";
  const src = x.play || x.url;
  host.innerHTML = `<div class="rs-ed" data-kind="${x.kind}">
    ${seen ? `<div class="rs-view"><div class="rs-canvas"${x.width ? ` style="aspect-ratio:${x.width}/${x.height};--r:${x.width / x.height}"` : ""}>${x.kind === "video" ? `<video src="${esc(src)}" aria-label="原片：${esc(x.name)}" playsinline preload="auto"${x.poster ? ` poster="${esc(x.poster)}"` : ""}></video>` : `<img src="${esc(src)}" alt="${esc(x.name)}" draggable="false">`}<div class="rs-rects"></div></div></div>` : ""}
    ${x.kind === "audio" ? `<audio src="${esc(src)}" aria-label="原声：${esc(x.name)}" preload="auto"></audio><p class="rs-file">${esc(x.name)}</p>` : ""}
    ${moving ? `<div class="rs-track" data-track aria-hidden="true"><i class="rs-range"></i><i class="rs-head"></i><b data-h="a"></b><b data-h="b"></b></div>
      <div class="rs-bar"><button type="button" class="btn btn-sm" data-e="play">播放</button><output class="mono" aria-live="off"></output><button type="button" class="btn btn-ghost btn-sm" data-e="prev" aria-label="退一帧">‹ 帧</button><button type="button" class="btn btn-ghost btn-sm" data-e="next" aria-label="进一帧">帧 ›</button>
        <label class="rs-rate">速度 <select data-e="rate"><option value="1">原速</option><option value="0.5">0.5 倍</option><option value="0.25">0.25 倍</option></select></label>${x.hasAudio && x.kind === "video" ? `<button type="button" class="btn btn-ghost btn-sm" data-e="mute" aria-pressed="false">静音</button>` : ""}</div>` : ""}
    ${x.kind === "image" ? `<div class="rs-bar"><button type="button" class="btn btn-ghost btn-sm" data-e="zoom" aria-pressed="false">放大看</button></div>` : ""}
    ${["code", "web"].includes(x.kind) ? `<div class="rs-code" tabindex="0" aria-label="代码，只读，不会运行"><ol></ol></div>` : ""}
    ${x.kind === "link" ? `<p class="rs-file"><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.url)}</a></p><p class="lk-fine">只保存了链接，没有抓取网页内容。想让它被分析，请补一张截图或一段录屏。</p>` : ""}
    ${x.kind === "text" ? `<blockquote class="rs-quote">${esc(x.text)}</blockquote>` : ""}
    <div class="rs-sel"></div></div>`;
  const root = host.firstElementChild, $ = (s) => root.querySelector(s), film = $("video, audio"), rects = $(".rs-rects");
  const total = () => x.durationMs || Math.round((film?.duration || 0) * 1000), one = () => 1000 / (x.fps || 30);
  const span = () => (items[at]?.kind === "time" ? items[at] : null);
  const tell = () => onChange?.(items.map((f) => ({ ...f, inputId: x.id })));

  /** 重画会换掉按钮和输入框，把焦点还给原来那一个，键盘操作不会中断。 */
  function draw() {
    const a = document.activeElement, k = root.contains(a) && ["num", "e", "add", "n", "del"].find((d) => a.dataset[d] !== undefined);
    const back = k && `${a.classList.contains("rs-rect") ? ".rs-rect" : k === "n" ? ".rs-pick" : ""}[data-${k}="${a.dataset[k]}"]`;
    paint();
    if (back && !a.isConnected) (root.querySelector(back) || root.querySelector("[data-add]"))?.focus({ preventScroll: true });
  }
  function paint() {
    if (rects) rects.innerHTML = items.map((f, n) => (f.kind === "rect" ? `<button type="button" class="rs-rect" data-n="${n}" aria-pressed="${n === at}" style="left:${f.x * 100}%;top:${f.y * 100}%;width:${f.w * 100}%;height:${f.h * 100}%" aria-label="第 ${n + 1} 处圈选${edit ? "。方向键移动，按住 Shift 改大小，Delete 删除" : ""}"><span>${n + 1}</span></button>` : "")).join("");
    rects?.toggleAttribute("data-adding", adding);
    const s = span(), T = total() || 1, code = ["code", "web"].includes(x.kind), kinds = [moving && ["time", items.some((f) => f.kind === "time") ? "再选一段" : "只要其中一段"], seen && ["rect", adding ? "在画面上拖出一块" : "圈出一块"], code && ["lines", "只要其中几行"], ["link", "web"].includes(x.kind) && ["component", "说明是哪一块"]].filter(Boolean);
    if (moving) { $(".rs-range").style.cssText = s ? `left:${(s.startMs / T) * 100}%;width:${((s.endMs - s.startMs) / T) * 100}%` : "display:none"; for (const [k, v] of [["a", s?.startMs], ["b", s?.endMs]]) $(`[data-h=${k}]`).style.cssText = s && edit ? `left:${(v / T) * 100}%` : "display:none"; }
    root.querySelectorAll(".rs-code li").forEach((li, n) => li.toggleAttribute("data-on", items.some((f) => f.kind === "lines" && n + 1 >= f.startLine && n + 1 <= f.endLine)));
    const num = (k, v, more) => `<input type="number" data-num="${k}" value="${v}" ${more}>`;
    $(".rs-sel").innerHTML = `${items.length ? `<ul>${items.map((f, n) => `<li${n === at ? " data-on" : ""}><button type="button" class="rs-pick" data-n="${n}" aria-pressed="${n === at}">${f.kind === "rect" ? `${n + 1} · ` : ""}${esc(label(f))}</button>${edit ? `<button type="button" class="rs-x" data-del="${n}" aria-label="去掉 ${esc(label(f))}">×</button>` : ""}</li>`).join("")}</ul>` : `<p class="lk-fine">${edit ? "没选就是整个都喜欢。" : "整个都要看。"}</p>`}
      ${edit && s ? `<div class="rs-nums"><label>从 ${num("startMs", sec(s.startMs), `min="0" max="${sec(T)}" step="0.1"`)} 秒</label><label>到 ${num("endMs", sec(s.endMs), `min="0" max="${sec(T)}" step="0.1"`)} 秒</label><button type="button" class="lk-link" data-e="from">从现在这一刻开始</button><button type="button" class="lk-link" data-e="to">到现在这一刻结束</button></div>` : ""}
      ${edit && items[at]?.kind === "lines" ? `<div class="rs-nums"><label>从第 ${num("startLine", items[at].startLine, `min="1" max="${x.lines}"`)} 行</label><label>到第 ${num("endLine", items[at].endLine, `min="1" max="${x.lines}"`)} 行</label></div>` : ""}
      ${edit && items[at]?.kind === "component" ? `<div class="rs-nums"><label class="rs-wide">页面上的哪一块<input type="text" data-num="locator" maxlength="200" value="${esc(items[at].locator)}" placeholder="例如：首屏打开时的书页"></label></div>` : ""}
      ${edit ? `<div class="rs-adds">${kinds.map(([k, n]) => `<button type="button" class="btn btn-sm" data-add="${k}"${k === "rect" ? ` aria-pressed="${adding}"` : ""}>${n}</button>`).join("")}</div>` : ""}`;
    clock();
  }
  function clock() {
    if (!moving) return;
    const t = film.currentTime * 1000, T = total() || 1;
    $(".rs-head").style.left = `${clamp(t / T, 0, 1) * 100}%`;
    $("output").textContent = `${(t / 1000).toFixed(2)} / ${(T / 1000).toFixed(2)} 秒`;
    $("[data-e=play]").textContent = film.paused ? (span() ? "播这一段" : "播放") : "暂停";
  }
  // 逐帧判断：下一帧到了结束点就回到开头，结束点那一帧不会出现
  function tick(_, meta) {
    if (dead) return;
    const s = span(), t = (meta?.mediaTime ?? film.currentTime) * 1000;
    if (s && loop && !film.paused && t + one() > s.endMs - 1) { film.pause(); film.currentTime = s.startMs / 1000; film.addEventListener("seeked", () => { if (!dead) film.play().catch(() => {}); }, { once: true }); }
    clock(); next();
  }
  const next = () => { if (dead || !moving) return; frame = film.requestVideoFrameCallback ? film.requestVideoFrameCallback(tick) : requestAnimationFrame((t) => tick(t)); };
  const seek = (ms) => { if (moving) film.currentTime = clamp(ms, 0, Math.max(0, total() - one())) / 1000; };
  function pick(n) { at = n; const f = items[n]; if (f?.kind === "time") seek(f.startMs); if (f?.kind === "rect" && f.atMs != null) { film?.pause(); seek(f.atMs); } draw(); }
  /** later：输入框失焦时先让焦点走到下一格，再重画。 */
  function set(patch, later) { items[at] = { ...items[at], ...patch }; if (later) setTimeout(() => dead || draw()); else draw(); tell(); }
  function add(k, keys) {
    const T = total(), now = moving ? Math.round(film.currentTime * 10) * 100 : 0;
    if (k === "rect" && keys) { // 键盘拖不了，先放一块在正中，再用方向键调
      film?.pause(); items.push({ kind: "rect", x: 0.3, y: 0.3, w: 0.4, h: 0.4, ...(x.kind === "video" ? { atMs: Math.round(film.currentTime * 1000) } : {}) });
      at = items.length - 1; draw(); tell(); return rects.querySelector(`[data-n="${at}"]`)?.focus();
    }
    if (k === "rect") { adding = !adding; film?.pause(); return draw(); }
    if (k === "time") { const a = clamp(now, 0, Math.max(0, T - 500)); items.push({ kind: "time", startMs: a, endMs: Math.min(T, a + 3000) }); }
    if (k === "lines") items.push({ kind: "lines", startLine: 1, endLine: Math.min(x.lines, 20) });
    if (k === "component") items.push({ kind: "component", locator: "", snapshotId: "", state: "" });
    at = items.length - 1; draw(); tell(); root.querySelector("[data-num]")?.focus();
  }
  root.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const a = b.dataset.e;
    if (b.dataset.n) pick(Number(b.dataset.n));
    if (b.dataset.del) { items.splice(Number(b.dataset.del), 1); at = Math.min(at, items.length - 1); draw(); tell(); }
    if (b.dataset.add) add(b.dataset.add, e.detail === 0 && e.isTrusted);
    if (a === "play") { const s = span(), t = film.currentTime * 1000; if (!film.paused) film.pause(); else { if (s && (t < s.startMs - 1 || t + one() > s.endMs)) seek(s.startMs); film.play().catch(() => {}); } }
    if (a === "prev" || a === "next") { film.pause(); seek(film.currentTime * 1000 + (a === "next" ? one() : -one())); }
    if (a === "from") { const s = span(), t = Math.round(film.currentTime * 1000); set({ startMs: Math.min(t, total() - 100), endMs: Math.max(s.endMs, Math.min(total(), t + 100)) }); }
    if (a === "to") { const s = span(), t = Math.round(film.currentTime * 1000); set({ endMs: Math.max(100, t), startMs: Math.min(s.startMs, Math.max(0, t - 100)) }); }
    if (a === "mute") { film.muted = !film.muted; b.setAttribute("aria-pressed", film.muted); }
    if (a === "zoom") { const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on); b.textContent = on ? "缩回来" : "放大看"; $(".rs-view").toggleAttribute("data-zoom", on); }
  });
  root.addEventListener("change", (e) => {
    const k = e.target.dataset.num, v = e.target.value;
    if (e.target.dataset.e === "rate") film.playbackRate = Number(v);
    if (!k) return;
    if (k === "locator") return set({ locator: v.trim() }, true);
    const f = items[at], n = k.endsWith("Ms") ? Math.round(Number(v) * 1000) : Math.round(Number(v));
    if (k === "startMs") set({ startMs: clamp(n, 0, f.endMs - 100) }, true);
    if (k === "endMs") set({ endMs: clamp(n, f.startMs + 100, total()) }, true);
    if (k === "startLine") set({ startLine: clamp(n, 1, f.endLine) }, true);
    if (k === "endLine") set({ endLine: clamp(n, f.startLine, x.lines) }, true);
    if (k === "startMs") seek(items[at].startMs);
  });
  // 拖时间轴：拖把手改范围，拖别处跳时间
  $("[data-track]")?.addEventListener("pointerdown", (e) => {
    const track = e.currentTarget, h = e.target.dataset.h, box = track.getBoundingClientRect(), ms = (ev) => Math.round((clamp((ev.clientX - box.left) / box.width, 0, 1) * total()) / 100) * 100;
    track.setPointerCapture(e.pointerId);
    const move = (ev) => { const t = ms(ev), s = span(); if (h === "a") { items[at] = { ...s, startMs: clamp(t, 0, s.endMs - 100) }; seek(items[at].startMs); draw(); } else if (h === "b") { items[at] = { ...s, endMs: clamp(t, s.startMs + 100, total()) }; seek(items[at].endMs - one()); draw(); } else seek(t); clock(); };
    move(e); track.onpointermove = move; track.onpointerup = track.onpointercancel = () => { track.onpointermove = null; if (h) tell(); };
  });
  // 在画面上拖出一块。坐标按画面比例存，缩放、旋转后位置都不变
  rects?.addEventListener("pointerdown", (e) => {
    if (!edit || e.target.closest(".rs-rect") || (e.pointerType !== "mouse" && !adding) || (x.kind === "video" && !adding)) return;
    const box = rects.getBoundingClientRect(), p = (ev) => [clamp((ev.clientX - box.left) / box.width, 0, 1), clamp((ev.clientY - box.top) / box.height, 0, 1)], [ax, ay] = p(e);
    e.preventDefault(); rects.setPointerCapture(e.pointerId);
    items.push({ kind: "rect", x: ax, y: ay, w: 0, h: 0, ...(x.kind === "video" ? { atMs: Math.round(film.currentTime * 1000) } : {}) }); at = items.length - 1;
    rects.onpointermove = (ev) => { const [bx, by] = p(ev); items[at] = { ...items[at], x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay) }; draw(); };
    rects.onpointerup = rects.onpointercancel = () => { rects.onpointermove = rects.onpointerup = null; adding = false; if (items[at].w < 0.01 || items[at].h < 0.01) { items.pop(); at = items.length - 1; draw(); return; } draw(); tell(); };
  });
  rects?.addEventListener("keydown", (e) => {
    const n = e.target.dataset?.n, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!edit || n === undefined) return;
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); items.splice(Number(n), 1); at = -1; draw(); tell(); return; }
    if (!d) return;
    e.preventDefault(); at = Number(n);
    const f = items[at], q = 0.01;
    set(e.shiftKey ? { w: clamp(f.w + d[0] * q, 0.02, 1 - f.x), h: clamp(f.h + d[1] * q, 0.02, 1 - f.y) } : { x: clamp(f.x + d[0] * q, 0, 1 - f.w), y: clamp(f.y + d[1] * q, 0, 1 - f.h) });
    rects.querySelector(`[data-n="${n}"]`)?.focus();
  });
  if ($(".rs-code")) fetch(src).then((r) => (r.ok ? r.text() : Promise.reject(new Error("读不到")))).then((t) => {
    if (dead) return;
    const rows = t.split("\n"); x.lines ||= rows.length;
    $(".rs-code ol").innerHTML = rows.slice(0, 3000).map((l) => `<li>${esc(l) || " "}</li>`).join(""); draw();
  }).catch(() => { if (!dead) $(".rs-code").textContent = "代码暂时读不到"; });
  /** 放不出来时说清原因：文件没了，还是浏览器不认识这个格式。 */
  async function lost(why) {
    const gone = await fetch(src, { headers: { Range: "bytes=0-0" } }).then((r) => r.status === 404 || r.status === 410, () => false);
    if (dead) return;
    root.toggleAttribute("data-gone", gone);
    $(".rs-view, .rs-file")?.insertAdjacentHTML("afterend", `<p class="lk-fine" role="status">${gone ? "原件找不到了。你写的话和已确认的规则都还在，可以重新放一份素材。" : why}</p>`);
  }
  if (film) {
    film.onloadedmetadata = () => { if (!x.width && film.videoWidth) { x.width = film.videoWidth; x.height = film.videoHeight; $(".rs-canvas").style.cssText = `aspect-ratio:${x.width}/${x.height};--r:${x.width / x.height}`; } if (span()) seek(span().startMs); draw(); };
    film.onplay = film.onpause = film.onseeked = clock;
    film.onerror = () => lost(`浏览器放不了这个格式。${x.converting ? "正在转一份能播放的，过一会儿刷新就能看。" : "收录后会自动转一份能播放的。"}`);
    next();
  } else if ($("img")) $("img").onerror = () => lost("图片打不开。");
  if (!film && $("img")) $("img").onload = (e) => { if (!x.width) { x.width = e.target.naturalWidth; x.height = e.target.naturalHeight; $(".rs-canvas").style.cssText = `aspect-ratio:${x.width}/${x.height};--r:${x.width / x.height}`; } };
  draw();
  return {
    show(f, ms) { const n = items.findIndex((i) => i.id === f?.id); if (n >= 0) pick(n); else { at = -1; draw(); } if (ms != null) { film?.pause(); seek(ms); } else if (span()) film?.play().catch(() => {}); root.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); },
    destroy() { dead = true; if (film) { film.cancelVideoFrameCallback?.(frame); film.pause(); film.removeAttribute("src"); film.load(); } },
  };
}
