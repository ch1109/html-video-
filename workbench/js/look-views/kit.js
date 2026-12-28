/** 各种看法共用的播放器和小工具。一个播放器管：播放、拖动、逐帧、放慢、按段循环、开关声音。 */
import { esc } from "../look-api.js";

export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const sec = (t) => `${(Math.round(t * 100) / 100).toFixed(1)} 秒`;
const FPS = 30, RATES = [0.25, 0.5, 1, 1.5];

/** 一次只有一处出声 */
export function hush(except) {
  document.querySelectorAll("audio, video").forEach((m) => { if (m !== except && !m.muted) { m.tagName === "AUDIO" ? m.pause() : (m.muted = true); m.dispatchEvent(new Event("avs-hush")); } });
}

/** 校验并规范化左闭右开区间 [start, end)，满足 0 <= start < end。 */
function normRange(r, max = 0) {
  if (!Array.isArray(r) || r.length !== 2) return null;
  const start = Number(r[0]), end = Number(r[1]);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= end) return null;
  if (max > 0 && start >= max) return null;
  const hi = max > 0 ? Math.min(end, max) : end;
  return start < hi ? [start, hi] : null;
}

/** o: {src, poster, label, badge, duration, segments, seg, range, at, sound, audio, right, autoplay, fit}
 *  onTime(t, total) 每次画面变化时回报；onRange(范围, 段编号) 在选段变化时回报。 */
export function player(host, o) {
  const segs = o.segments || [];
  let total = o.duration || 0, range = normRange(o.range, total), raf = 0, dead = false;
  host.innerHTML = `
    <div class="lk2-bezel">
      <div class="lk2-stage-frame">
        <video class="lk2-video" src="${esc(o.src)}" poster="${esc(o.poster || "")}" muted playsinline preload="auto" aria-label="${esc(o.label || "")}"></video>
        ${o.badge ? `<div class="lk2-stage-badges"><span class="lk2-badge lk2-badge-muted">${esc(o.badge)}</span></div>` : ""}
      </div>
      <div class="lk2-stage-controls">
        <div class="lk2-ctrl-left">
          <button type="button" class="lk2-ctrl-btn lk2-ctrl-play" data-vid="play">播放</button>
          <button type="button" class="lk2-ctrl-btn" data-vid="replay">重播</button>
          <input type="range" class="lk2-scrub" data-vid="scrub" min="0" max="${total || 1}" step="0.01" value="0" aria-label="播放位置">
          <span class="lk2-time mono" data-vid="time"></span>
        </div>
        <div class="lk2-ctrl-right">
          <button type="button" class="lk2-ctrl-btn" data-vid="prev" aria-label="后退一帧">‹</button><button type="button" class="lk2-ctrl-btn" data-vid="next" aria-label="前进一帧">›</button>
          <label class="lk2-rate"><span class="sr-only">播放快慢，只影响观看</span><select data-vid="rate">${RATES.map((x) => `<option value="${x}"${x === 1 ? " selected" : ""}>${x === 1 ? "原速" : `${x}×`}</option>`).join("")}</select></label>
          ${o.audio ? `<button type="button" class="lk2-ctrl-btn" data-vid="sound" aria-pressed="false">声音</button>` : ""}
          ${o.right || ""}
          <button type="button" class="lk2-ctrl-btn" data-vid="full">全屏</button>
        </div>
      </div>
    </div>
    ${segs.length ? `<div class="lk2-segments" role="group" aria-label="关键段落，点一下只循环这一段">${segs.map((s) => `<button type="button" class="lk2-seg-chip" data-seg-id="${s.id}" aria-pressed="false"><span>${esc(s.label)}</span><span class="lk2-seg-time mono">${s.start.toFixed(1)}–${s.end.toFixed(1)}</span></button>`).join("")}<button type="button" class="lk2-link" data-vid="whole" hidden>看整段</button></div>` : ""}`;
  const $ = (k) => host.querySelector(`[data-vid=${k}]`), v = host.querySelector("video"), scrub = $("scrub");
  const draw = () => {
    const t = v.currentTime;
    if (document.activeElement !== scrub || !v.paused) scrub.value = t;
    scrub.setAttribute("aria-valuetext", `${sec(t)}，共 ${sec(total)}`);
    $("time").textContent = `${t.toFixed(1)} / ${total.toFixed(1)}`;
    o.onTime?.(t, total);
  };
  const go = (t) => { v.currentTime = Math.min(Math.max(0, t), Math.max(0, total - 0.01)); draw(); };
  const play = () => v.play().catch(() => {});
  function tick() {
    if (dead) return;
    if (!host.isConnected) return api.destroy();
    if (range && (v.currentTime >= range[1] || v.currentTime < range[0] - 0.05)) v.currentTime = range[0];
    draw();
    if (!v.paused) raf = requestAnimationFrame(tick);
  }
  function mark(id) {
    host.querySelectorAll("[data-seg-id]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.segId === id));
    if ($("whole")) $("whole").hidden = !range;
  }
  const setRange = (r, id = "", run = true) => { range = normRange(r, total); mark(id); o.onRange?.(range, id); if (range) go(range[0]); if (run) play(); };
  v.addEventListener("loadedmetadata", () => { if (Number.isFinite(v.duration)) { total = v.duration; scrub.max = total; } if (range) range = normRange(range, total); if (range || o.at) go(range ? range[0] : o.at); draw(); }, { once: true });
  v.addEventListener("play", () => { $("play").textContent = "暂停"; cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); o.onPlay?.(true); });
  v.addEventListener("pause", () => { $("play").textContent = "播放"; draw(); if (!v.ended) o.onPlay?.(false); });
  v.addEventListener("ended", () => { if (o.loop === false) return o.onPlay?.(false); v.currentTime = range ? range[0] : 0; play(); });
  v.addEventListener("seeked", draw);
  v.addEventListener("avs-hush", () => $("sound")?.setAttribute("aria-pressed", false));
  $("play").onclick = () => (v.paused ? play() : v.pause());
  $("replay").onclick = () => { go(range ? range[0] : 0); play(); };
  const step = (n) => { v.pause(); go((Math.round(v.currentTime * FPS) + n) / FPS + 0.001); };
  $("prev").onclick = () => step(-1); $("next").onclick = () => step(1);
  $("rate").onchange = (e) => { v.playbackRate = Number(e.target.value); };
  $("full").onclick = () => (document.fullscreenElement ? document.exitFullscreen() : host.querySelector(".lk2-stage-frame").requestFullscreen?.().catch(() => {}));
  if ($("sound")) $("sound").onclick = () => { const on = v.muted; if (on) hush(v); v.muted = !on; $("sound").setAttribute("aria-pressed", on); if (on) play(); };
  scrub.oninput = () => { const val = Number(scrub.value); if (range && (val < range[0] || val >= range[1])) { range = null; mark(""); o.onRange?.(null, ""); } go(val); };
  if ($("whole")) $("whole").onclick = () => setRange(null);
  host.querySelectorAll("[data-seg-id]").forEach((b) => { b.onclick = () => { const s = segs.find((x) => x.id === b.dataset.segId); setRange([s.start, s.end], s.id); }; });
  const api = { video: v, go, play, pause: () => v.pause(), range: setRange, get total() { return total; }, get t() { return v.currentTime; }, destroy() { dead = true; cancelAnimationFrame(raf); v.pause(); } };
  mark(segs.find((s) => range && s.start === range[0] && s.end === range[1])?.id || "");
  draw();
  if (o.autoplay !== false && !still()) play();
  return api;
}

/** 停在某一刻的一张画面。t 为负表示从结尾往回数。 */
export function freeze(src, t, caption, attrs = "") {
  return `<button type="button" class="lk2-freeze" data-t="${t}" ${attrs}><video src="${esc(src)}" data-freeze="${t}" muted playsinline preload="auto" tabindex="-1" aria-hidden="true"></video><span>${esc(caption)}</span></button>`;
}
export function settle(host) {
  host.querySelectorAll("video[data-freeze]").forEach((v) => {
    const set = () => { const t = Number(v.dataset.freeze); v.currentTime = t < 0 ? Math.max(0, v.duration + t) : t; };
    v.readyState ? set() : v.addEventListener("loadedmetadata", set, { once: true });
  });
}
