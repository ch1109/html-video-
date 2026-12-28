/** 听声音：波形来自真实文件。有配好的画面时，声音对准动作那一刻响；换声音时画面和位置都不动，永远只有一路声音。 */
import { esc } from "../look-api.js";
import { uiIcon } from "../icons.js";
import { hush, sec, still } from "./kit.js";

/** 试听按钮统一挂载标准 Lucide play/pause 图标（保留原文本供 E2E 断言匹配）。 */
const toggleHtml = (playing, label) => `${uiIcon(playing ? "pause" : "play", { size: 14 })}<span>${label}</span>`;

const waves = new Map();
/** 把真实音频读成一排高度。读不出来就不画，不用假波形顶替。 */
function wave(url) {
  if (!waves.has(url)) waves.set(url, (async () => {
    const buf = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await (await fetch(url)).arrayBuffer()), d = buf.getChannelData(0), n = 220, size = Math.max(1, Math.floor(d.length / n));
    const out = Array.from({ length: n }, (_, i) => { let m = 0; for (let j = i * size; j < (i + 1) * size && j < d.length; j++) m = Math.max(m, Math.abs(d[j])); return m; }), top = Math.max(...out, 0.001);
    return out.map((x) => x / top);
  })().catch(() => null));
  return waves.get(url);
}

export function mount(host, { profile, state, toast }) {
  const lab = profile.soundLab, tracks = lab.tracks, scenes = lab.scenes, level = tracks.every((x) => x.gain);
  const cur = () => tracks.find((t) => t.id === state.soundTrackId) || tracks[0], shot = () => scenes.find((x) => x.id === state.soundVideoId) || scenes[0];
  state.soundMode = scenes.length ? state.soundMode || "with" : "only";
  host.innerHTML = `
    <div class="lk2-listen">
      ${scenes.length ? `<div class="lk2-stage-frame" data-pic><video class="lk2-video" muted playsinline preload="auto" aria-label="配着听的画面"></video></div>` : ""}
      <div class="lk2-wave"><svg viewBox="0 0 220 60" preserveAspectRatio="none" shape-rendering="geometricPrecision" aria-hidden="true"></svg><i class="lk2-wave-now" aria-hidden="true"></i><input type="range" min="0" step="0.01" value="0" aria-label="听到哪里"></div>
      <div class="lk2-stage-controls">
        <div class="lk2-ctrl-left"><button type="button" class="lk2-btn lk2-btn-primary lk2-btn-sm" data-snd="toggle">${toggleHtml(false, "试听")}</button><span class="lk2-time mono" data-snd="time"></span><span class="lk2-meta-text" data-snd="hit"></span></div>
        <div class="lk2-ctrl-right">
          ${scenes.length ? `<div class="lk2-seg-group" role="group" aria-label="怎么听">${[["with", "带着画面听"], ["only", "只听声音"], ["mute", "关掉声音看"]].map(([k, n]) => `<button type="button" class="lk2-seg-btn" data-mode="${k}" aria-pressed="${state.soundMode === k}">${n}</button>`).join("")}</div>` : ""}
          ${scenes.length > 1 ? `<select class="lk2-select" data-snd="video" aria-label="配着哪段画面听">${scenes.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}</select>` : ""}
        </div>
      </div>
      <div class="lk2-sound-tracks" role="group" aria-label="换一个声音听">${tracks.map((t) => `<button type="button" class="lk2-track-btn" data-snd-track="${esc(t.id)}" aria-pressed="false"><strong>${esc(t.title)}</strong><small>${sec(t.duration)}${t.note ? ` · ${esc(t.note)}` : ""}</small></button>`).join("")}</div>
      ${level && tracks.length > 1 ? `<label class="lk2-check-inline"><input type="checkbox" data-snd="norm"${state.soundLoudnessMatch ? " checked" : ""}> <span>调到一样响再比，只影响试听</span></label>` : ""}
    </div>`;
  const $ = (k) => host.querySelector(`[data-snd=${k}]`), v = host.querySelector("video"), bar = host.querySelector(".lk2-wave input"), audio = new Audio();
  audio.preload = "auto";
  let on = false, raf = 0;
  const pic = () => v && state.soundMode !== "only", loud = () => state.soundMode !== "mute", hit = () => (pic() ? shot().hit ?? null : null);
  // 有动作点时画面说了算，声音跟着动作点走；没有动作点就是一段铺底，声音自己走
  const led = () => hit() !== null || state.soundMode === "mute", total = () => (led() ? v.duration || shot().duration || 1 : audio.duration || cur().duration || 1), now = () => (led() ? v.currentTime : audio.currentTime);
  function draw() {
    const t = now(), T = total();
    bar.max = T; bar.value = t; bar.setAttribute("aria-valuetext", `${sec(t)}，共 ${sec(T)}`); host.querySelector(".lk2-wave").style.setProperty("--t", t / T);
    $("time").textContent = `${t.toFixed(1)} / ${T.toFixed(1)}`; state.soundTime = t;
  }
  async function shape() {
    const t = cur(), svg = host.querySelector(".lk2-wave svg"), w = await wave(t.url);
    if (!host.isConnected || cur() !== t) return;
    const x0 = hit() === null ? 0 : (hit() / total()) * 220, wide = led() ? (t.duration / total()) * 220 : 220;
    const hitX = x0.toFixed(2);
    svg.innerHTML = (w || []).map((h, i) => `<rect x="${(x0 + (i / 220) * wide).toFixed(2)}" y="${(30 - h * 28).toFixed(1)}" width="${Math.max(0.2, (wide / 220) * 0.7).toFixed(2)}" height="${Math.max(0.6, h * 56).toFixed(1)}" rx="0.25"/>`).join("") + (hit() === null ? "" : `<line x1="${hitX}" x2="${hitX}" y1="0" y2="60" stroke-linecap="round"/>`);
    svg.classList.toggle("is-off", !loud());
    $("hit").textContent = hit() === null ? (w ? "" : "波形读不出来，声音照样能听") : `动作在 ${hit().toFixed(2)} 秒落定，声音从这里起`;
  }
  /** 有动作点：画面走到哪，声音就在（画面时间 − 动作点）那里。 */
  function follow(force) {
    if (!led()) return;
    const x = v.currentTime - (hit() ?? 1e9), inside = on && loud() && x >= 0 && x < (audio.duration || cur().duration);
    if (!inside) { if (!audio.paused) audio.pause(); return; }
    if (audio.paused || force || Math.abs(audio.currentTime - x) > 0.15) { audio.currentTime = x; hush(audio); audio.play().catch(() => stop()); }
  }
  function tick() {
    if (!host.isConnected) return stop();
    follow(); draw();
    if (on) raf = requestAnimationFrame(tick);
  }
  function start() {
    on = true; state.soundPlaying = true; $("toggle").innerHTML = toggleHtml(true, state.soundMode === "mute" ? "停下" : "停下试听");
    if (pic()) v.play().catch(() => {});
    if (!led()) { hush(audio); audio.play().catch(() => { stop(); toast("浏览器拦住了声音，再点一次", true); }); }
    cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  }
  function stop() { on = false; state.soundPlaying = false; cancelAnimationFrame(raf); audio.pause(); v?.pause(); if ($("toggle")) $("toggle").innerHTML = toggleHtml(false, state.soundMode === "mute" ? "看画面" : "试听"); }
  const volume = () => { audio.volume = state.soundLoudnessMatch && cur().gain ? cur().gain : 1; };
  function load(at = 0) {
    const t = cur();
    audio.src = t.url; volume(); if (at) audio.currentTime = Math.min(at, t.duration - 0.05);
    host.querySelectorAll("[data-snd-track]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.sndTrack === t.id));
    shape();
  }
  const film = () => { if (v && v.getAttribute("src") !== shot().url) { v.src = shot().url; v.poster = shot().poster || ""; } };
  audio.addEventListener("loadedmetadata", () => { shape(); draw(); });
  audio.addEventListener("ended", () => { if (!led() && on) { if (pic()) { audio.currentTime = 0; audio.play(); } else { stop(); audio.currentTime = 0; draw(); } } });
  v?.addEventListener("loadedmetadata", () => { shape(); draw(); });
  v?.addEventListener("ended", () => { if (!on) return; if (led() && state.soundMode !== "mute" && still()) return stop(); v.currentTime = 0; v.play().catch(() => {}); });
  $("toggle").onclick = () => (on ? stop() : start());
  bar.oninput = () => { const t = Number(bar.value); if (led()) { v.currentTime = t; follow(true); } else audio.currentTime = t; draw(); };
  host.querySelectorAll("[data-snd-track]").forEach((b) => { b.onclick = () => {
    if (b.dataset.sndTrack === cur().id) return on ? undefined : start();
    const was = on, at = led() ? 0 : audio.currentTime; audio.pause(); state.soundTrackId = b.dataset.sndTrack; load(at); if (was) { if (led()) follow(true); else { hush(audio); audio.play().catch(() => stop()); } } else start();
  }; });
  host.querySelectorAll("[data-mode]").forEach((b) => { b.onclick = () => {
    stop(); state.soundMode = b.dataset.mode; host.querySelectorAll("[data-mode]").forEach((x) => x.setAttribute("aria-pressed", x === b)); host.querySelector("[data-pic]").hidden = state.soundMode === "only"; if (v) v.currentTime = 0; audio.currentTime = 0; shape(); start();
  }; });
  if ($("norm")) $("norm").onchange = (e) => { state.soundLoudnessMatch = e.target.checked; volume(); };
  if ($("video")) { $("video").value = shot().id; $("video").onchange = (e) => { const was = on; stop(); state.soundVideoId = e.target.value; film(); shape(); if (was) start(); }; }
  if (v) host.querySelector("[data-pic]").hidden = state.soundMode === "only";
  film(); load(); stop(); draw();
  return stop;
}
