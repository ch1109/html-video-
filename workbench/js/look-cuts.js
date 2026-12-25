/** 剪法对照：同一段画面切在不同地方，或同一个切点声音先后不同。
 *  每种剪法一条画面轨、几条声音轨和一根切线；几段一起走，声音只放一路。 */
import { esc } from "./look-api.js";

const FPS = 30;
const pct = (x, all) => `${(100 * x / all).toFixed(3)}%`;

function lane(l, total) {
  const bar = (p) => {
    const w = p.to - p.from, a = 100 * (p.in || 0) / w, b = 100 - 100 * (p.out || 0) / w; // 渐入渐出画成斜边
    return `<span style="left:${pct(p.from, total)};width:${pct(w, total)};clip-path:polygon(0 100%,${a}% 0,${b}% 0,100% 100%)"><i>${esc(p.name)}</i></span>`;
  };
  return `<div class="lk-lane${l.name === "画面" ? " is-pic" : ""}"><small>${esc(l.name)}</small><div>${l.parts.map(bar).join("")}${(l.marks || []).map((m) => `<em style="left:${pct(m, total)}"></em>`).join("")}</div></div>`;
}
/** 给读屏软件和看不清图的人一句话。 */
export function sayCut(c) {
  const at = c.at.map((x) => `${x} 秒`).join("、"), parts = c.lanes.filter((l) => l.name !== "画面").flatMap((l) => (l.marks ? [`${c.markName || l.name}在 ${l.marks.join("、")} 秒`] : l.parts.map((p) => `${p.name}从 ${p.from} 到 ${p.to} 秒`)));
  return `画面在 ${at} 切。${parts.join("，")}。`;
}

/** files 每个带 cut：{name, why, at, lanes, same}。返回停止函数。 */
export function cutStage(host, files) {
  const same = files.every((f) => f.cut.same), total = Math.max(...files.map((f) => f.seconds));
  host.innerHTML = `<div class="lk-cuts"><div class="lk-cuts-films" style="--n:${same ? 1 : files.length}">${files.map((f, n) => `<figure${same && n ? " hidden" : ""}><video src="${f.url}" poster="${f.poster}" muted playsinline preload="auto" aria-label="${esc(f.alt || f.cut.name)}"></video>${same ? "" : `<figcaption>${esc(f.cut.name)}</figcaption>`}</figure>`).join("")}</div>
    <div class="lk-bar" role="group" aria-label="几种剪法一起播放"><button type="button" class="lk-play" data-c="play" aria-label="播放"></button><button type="button" data-c="prev" aria-label="后退一帧">‹</button><button type="button" data-c="next" aria-label="前进一帧">›</button><input type="range" min="0" max="${total}" step="0.001" value="0" aria-label="播放位置"><output class="mono"></output><button type="button" data-c="slow">慢放切点</button></div>
    <ul class="lk-cuts-rows">${files.map((f, n) => `<li data-n="${n}"><div class="lk-cuts-head"><b>${esc(f.cut.name)}</b><button type="button" class="btn btn-sm" data-hear="${n}" aria-pressed="false" aria-label="听「${esc(f.cut.name)}」">听这个</button></div><p>${esc(f.cut.why)}</p>
      <div class="lk-lanes" role="img" aria-label="${esc(sayCut(f.cut))}">${f.cut.lanes.map((l) => lane(l, total)).join("")}<div class="lk-lines">${f.cut.at.map((x) => `<b style="left:${pct(x, total)}"><i>切</i></b>`).join("")}<s></s></div></div></li>`).join("")}</ul></div>`;
  const $ = (s) => host.querySelector(s), vs = [...host.querySelectorAll("video")], figs = [...host.querySelectorAll("figure")], heads = [...host.querySelectorAll(".lk-lines s")], range = $("input"), out = $("output"), btn = $("[data-c=play]");
  let on = false, hear = -1, raf = 0, slow = false;
  const lead = () => vs[Math.max(0, hear)], cut = (n) => files[n].cut.at[0];
  function paint() {
    const t = lead().currentTime;
    range.value = t; range.setAttribute("aria-valuetext", `${t.toFixed(1)} 秒，共 ${total} 秒`); out.textContent = `${t.toFixed(2)} / ${total.toFixed(1)}`;
    heads.forEach((h, n) => { h.style.left = pct((same ? lead() : vs[n]).currentTime, total); });
  }
  // 慢放时每一段都从自己的切点前半秒开始，切的那一下就对在一起
  const want = (n) => (slow ? lead().currentTime - cut(Math.max(0, hear)) + cut(n) : lead().currentTime);
  function tick() {
    if (!host.isConnected) return stop();
    const l = lead(), n0 = Math.max(0, hear);
    if (slow ? l.currentTime >= cut(n0) + 0.5 : l.ended || l.currentTime >= total - 0.02) { if (slow) { slow = false; set(false); vs.forEach((v, n) => { v.currentTime = cut(n) + 0.001; }); lead().addEventListener("seeked", paint, { once: true }); return; } at(0); vs.forEach((v) => v.play().catch(() => {})); }
    else vs.forEach((v, n) => { if (v !== l && Math.abs(v.currentTime - want(n)) > 0.06) v.currentTime = want(n); });
    paint();
    raf = requestAnimationFrame(tick);
  }
  function set(x) { on = x; btn.classList.toggle("on", on); btn.setAttribute("aria-label", on ? "暂停" : "播放"); cancelAnimationFrame(raf); vs.forEach((v) => { v.playbackRate = slow ? 0.25 : 1; if (on) v.play().catch(() => {}); else v.pause(); }); if (on) raf = requestAnimationFrame(tick); }
  function at(t) { vs.forEach((v) => { v.currentTime = Math.min(total - 0.001, Math.max(0, t)); }); lead().addEventListener("seeked", paint, { once: true }); paint(); }
  function listen(n) {
    hear = hear === n ? -1 : n;
    if (hear >= 0) document.querySelectorAll("audio,video").forEach((m) => { if (!vs.includes(m)) m.pause(); });
    vs.forEach((v, i) => { v.muted = i !== hear; });
    host.querySelectorAll("[data-hear]").forEach((b, i) => { b.setAttribute("aria-pressed", i === hear); b.textContent = i === hear ? "正在听" : "听这个"; });
    if (same) figs.forEach((f, i) => { f.hidden = i !== Math.max(0, hear); });
    if (hear >= 0) { slow = false; at(0); set(true); }
  }
  function stop() { on = false; cancelAnimationFrame(raf); vs.forEach((v) => { v.pause(); v.muted = true; }); }
  host.querySelector(".lk-cuts").onclick = (e) => {
    const b = e.target.closest("button"), c = b?.dataset.c;
    if (!b) return;
    e.stopPropagation();
    if (b.dataset.hear) listen(Number(b.dataset.hear));
    if (c === "play") { slow = false; set(!on); }
    if (c === "prev" || c === "next") { slow = false; set(false); at((Math.round(lead().currentTime * FPS) + (c === "next" ? 1 : -1)) / FPS + 0.001); }
    if (c === "slow") { set(false); slow = true; vs.forEach((v, n) => { v.currentTime = cut(n) - 0.5; }); set(true); }
  };
  range.oninput = () => { slow = false; set(false); at(Number(range.value)); };
  paint();
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) set(true);
  return stop;
}
