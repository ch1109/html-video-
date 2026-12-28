/** 效果墙：每行两三个，进入视野才静音播放，同时最多 6 个。随时可以全部停住。 */
import { hoverPlay } from "./look-media.js";

export const MAX_LIVE = 6;
const KEY = "avs.look.still", STEP = 36;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let stopped = null;
export const isStill = () => { if (stopped === null) try { stopped = localStorage.getItem(KEY) === "1"; } catch { stopped = false; } return stopped || calm(); };
export function setStill(on) { stopped = on; try { localStorage.setItem(KEY, on ? "1" : ""); } catch { /* 记不住就只管这一次 */ } }
/** 系统要求少动时不给开关：默认就是停住的，点卡片上的播放钮才动。 */
export const stillButton = () => (calm() ? "" : `<button type="button" class="lk-link lk-still" data-a="still" aria-pressed="${isStill()}">${isStill() ? "让画面动起来" : "停住画面"}</button>`);

/** 看得见的里面，离屏幕中间最近的几个在播；鼠标停着的那个优先。 */
function autoPlay(host) {
  const seen = new Set(), live = new Map();
  let hot = null, raf = 0;
  const off = (pic) => { const x = live.get(pic); if (!x) return; live.delete(pic); x.pause(); x.removeAttribute("src"); x.load(); x.remove(); delete pic.dataset.on; };
  const on = (pic) => {
    const x = Object.assign(document.createElement("video"), { muted: true, loop: true, playsInline: true, src: pic.dataset.src });
    x.setAttribute("aria-hidden", "true"); x.tabIndex = -1;
    // 第一帧出来之前先看海报，不闪黑
    x.addEventListener("playing", () => { pic.dataset.on = ""; }, { once: true });
    live.set(pic, x); pic.append(x); x.play().catch(() => {});
  };
  const mid = (pic) => { const r = pic.getBoundingClientRect(); return Math.abs(r.top + r.height / 2 - innerHeight / 2) + Math.abs(r.left + r.width / 2 - innerWidth / 2) * 0.2; };
  const pick = () => {
    raf = 0;
    const want = document.hidden ? [] : [...seen].filter((p) => p.isConnected).sort((a, b) => (b === hot) - (a === hot) || mid(a) - mid(b)).slice(0, MAX_LIVE);
    [...live.keys()].filter((p) => !want.includes(p)).forEach(off);
    want.filter((p) => !live.has(p)).forEach(on);
  };
  const soon = () => { raf ||= requestAnimationFrame(pick); };
  const eye = new IntersectionObserver((rows) => { rows.forEach((r) => (r.intersectionRatio >= 0.55 ? seen.add(r.target) : seen.delete(r.target))); soon(); }, { threshold: [0, 0.55] });
  const watch = (root) => root.querySelectorAll(".lk-pic[data-src]").forEach((p) => eye.observe(p));
  const over = (e) => { const p = e.target.closest?.(".lk-pic[data-src]"); if (p && p !== hot) { hot = p; soon(); } };
  watch(host);
  host.addEventListener("pointerover", over);
  document.addEventListener("visibilitychange", soon);
  return { watch, stop() { cancelAnimationFrame(raf); eye.disconnect(); [...live.keys()].forEach(off); seen.clear(); host.removeEventListener("pointerover", over); document.removeEventListener("visibilitychange", soon); } };
}

/** 让一块区域里的画面动起来。停住时改成鼠标停上去才播。 */
export function wallPlay(host) {
  if (!isStill()) return autoPlay(host);
  return { watch() {}, stop: hoverPlay(host) };
}

/** 非对称杂志画册节奏：首行 7:5 策展双主打（等高齐平），其余三列 4/4/4 呼吸排布，尾行不留大空。 */
export function spans(n) {
  const out = [];
  let left = n;
  if (left >= 5) {
    out.push(7, 5);
    left -= 2;
  } else if (left === 2) {
    return [7, 5];
  } else if (left === 4) {
    return [6, 6, 6, 6];
  } else if (left === 1) {
    return [12];
  }
  for (let k = 0; left > 0; k++) {
    let c = 3;
    if (left === 4) c = 2;
    else if (left === 2) c = 2;
    else if (left < c) c = left;
    const span = c === 1 ? 12 : c === 2 ? 6 : 4;
    for (let i = 0; i < c; i++) out.push(span);
    left -= c;
  }
  return out;
}

/** 一面墙：先放一屏多，往下看再接着放。shown 记住放到哪，返回时能回到原位。 */
export function drawWall(host, rows, card, memory = {}) {
  const size = spans(rows.length), ul = document.createElement("ul");
  ul.className = "lk-wall lk-cards-grid";
  let at = 0, play = null, eye = null;
  const add = (to) => {
    const box = document.createElement("template");
    box.innerHTML = rows.slice(at, to).map((x, i) => card(x, size[at + i], at + i)).join("");
    ul.append(box.content);
    at = Math.min(to, rows.length); memory.shown = at;
    play?.watch(ul);
    more.hidden = at >= rows.length;
    more.firstChild.textContent = `再看 ${Math.min(STEP, rows.length - at)} 个`;
  };
  const more = document.createElement("div");
  more.className = "lk-more-wall";
  more.innerHTML = `<button type="button" class="btn">再看</button>`;
  more.firstChild.onclick = (e) => { e.stopPropagation(); const n = at; add(at + STEP); ul.children[n]?.querySelector("button")?.focus(); };
  add(Math.max(STEP, Math.min(memory.shown || 0, rows.length)));
  host.append(ul, more);
  play = wallPlay(host);
  eye = new IntersectionObserver(([r]) => { if (r.isIntersecting && at < rows.length) add(at + STEP); }, { rootMargin: "600px" });
  eye.observe(more);
  return () => { eye.disconnect(); play.stop(); };
}
