/** 样片舞台：沙箱 iframe + 外部时钟。一个时钟可以同时带动多个舞台，比较时画面严格同步。 */

export const SIZES = { "16:9": [1920, 1080], "9:16": [1080, 1920], "1:1": [1080, 1080] };
const LOAD_LIMIT = 15000;

/** 载入一个样片。opts: {id, aspect, params, test, duration, onReady(info), onError(message), onBusy(bool)}
 *  换内容时新画面先在后面装好再替上来；取消、失败或来晚了，都不影响正在看的这一版。 */
export function lookStage(host, opts) {
  let o = { aspect: "16:9", params: {}, ...opts }, t = 0, live = null, next = null, debounce = 0, dead = false;
  const frame = document.createElement("div");
  frame.className = "lk-frame";
  const note = document.createElement("p");
  note.className = "lk-frame-note";
  note.setAttribute("role", "status");
  frame.append(note);
  host.replaceChildren(frame);
  const say = (text) => { note.textContent = text; note.hidden = !text; };
  const fit = () => [live, next].forEach((x) => { if (x) x.el.style.transform = `scale(${frame.clientWidth / SIZES[x.o.aspect][0]})`; });
  const ro = new ResizeObserver(fit);
  ro.observe(frame);
  const post = (x, m) => x?.el.contentWindow?.postMessage(m, "*"); // 沙箱页是不透明源，只传秒数
  /** 图片太大，不能写进网址；页面装好后再递进去 */
  const split = (p) => {
    const all = Object.entries(p || {}), big = ([, x]) => String(x).startsWith("data:image/");
    return { images: Object.fromEntries(all.filter(big)), rest: Object.fromEntries(all.filter((x) => !big(x))) };
  };
  const shape = (x) => { const [w, h] = SIZES[x.o.aspect]; frame.style.setProperty("--ar", w / h); frame.style.aspectRatio = `${w} / ${h}`; };
  function drop(x) {
    if (!x) return;
    clearTimeout(x.timer);
    post(x, { avs: "destroy" });
    x.el.src = "about:blank"; // 让浏览器释放样片里的 WebGL 与图片
    x.el.remove();
  }
  function fail(x, text) {
    const was = x === next;
    if (was) { next = null; drop(x); }
    say(was && live ? `没换成，现在还是上一版。${text}` : text);
    if (was && live) o = live.o;
    x.o.onError?.(text);
    if (was) x.o.onBusy?.(false);
  }
  function onMessage(e) {
    const x = dead || !e.data ? null : [next, live].find((y) => y && e.source === y.el.contentWindow);
    if (!x) return; // 已经取消或被替换的画面，来了也不用
    if (e.data.avs === "ready" && x === next) {
      clearTimeout(x.timer);
      next = null; const old = live; live = x; shape(x); fit(); drop(old); say("");
      post(x, { avs: "seek", t });
      const over = e.data.facts?.overflow || [];
      if (over.length) say(`文字偏长，「${over[0]}」放不下，请缩短`);
      x.o.onReady?.(e.data); x.o.onBusy?.(false);
    } else if (e.data.avs === "images?") post(x, { avs: "images", images: split(x.o.params).images });
    else if (e.data.avs === "error") fail(x, `样片没能运行：${e.data.message}`);
  }
  window.addEventListener("message", onMessage);
  function load() {
    drop(next);
    const [w, h] = SIZES[o.aspect], el = document.createElement("iframe"), { images, rest } = split(o.params);
    el.setAttribute("sandbox", "allow-scripts");
    el.referrerPolicy = "no-referrer";
    el.tabIndex = -1;
    el.title = `${o.title || o.id} 动态样片`;
    Object.assign(el.style, { width: `${w}px`, height: `${h}px` });
    const x = next = { el, o, timer: 0 };
    if (!live) shape(x);
    say(live ? "正在换…" : "正在载入样片…");
    const q = new URLSearchParams({ aspect: o.aspect, params: JSON.stringify(rest) });
    if (Object.keys(images).length) q.set("images", 1);
    if (o.test) q.set("test", o.test);
    if (o.duration) q.set("duration", o.duration);
    x.timer = setTimeout(() => fail(x, "15 秒内没有载入完成，已停止"), LOAD_LIMIT);
    el.src = `/looks/stage/${o.id}.html?${q}`;
    frame.prepend(el); // 垫在旧画面后面
    fit();
    o.onBusy?.(true);
  }
  load();
  return {
    seek(x) { t = x; post(live, { avs: "seek", t }); },
    update(patch, wait = 0) { o = { ...o, ...patch }; clearTimeout(debounce); debounce = setTimeout(load, wait); },
    /** 不换了：扔掉还没装好的，留着现在这一版。 */
    cancel() { clearTimeout(debounce); if (!live) return; drop(next); next = null; o = live.o; say(""); o.onBusy?.(false); },
    get shown() { return live?.o || null; },
    frame,
    destroy() {
      dead = true;
      clearTimeout(debounce);
      window.removeEventListener("message", onMessage);
      ro.disconnect();
      drop(next); drop(live); next = live = null;
      frame.remove();
    },
  };
}

/** 把一句话按样片各处的用途填进去。返回 {params, kept: 还是示例的字, cut: 放不下只放了一部分的}。 */
export function ownWords(sample, sentence) {
  const whole = sentence.trim(), parts = whole.split(/[，。；：、！？,.;:!?\n]+/).map((x) => x.trim()).filter(Boolean), n = (i) => parts[i] || "";
  const by = { headline: parts.slice(0, 2).join("/"), title: n(0), quote: whole, body: whole, sub: whole, close: parts.at(-1), key: [...n(0)][0], stamp: "",
    beat1: n(0), beat2: n(1), beat3: n(2), beat4: n(3), p1: n(0), p2: n(1), p3: n(2) };
  const params = {}, kept = [], cut = [];
  for (const p of (sample.params || []).filter((x) => x.type === "text")) {
    if (!(p.role in by)) { kept.push(p.label); continue; }
    const max = p.max || 200; let v = by[p.role] || "";
    if (v.length > max && p.role === "headline") v = n(0);
    if (v.length > max && parts.length > 1) { let k = ""; for (const x of parts) { if ((k + x).length + 1 > max) break; k += (k ? "，" : "") + x; } if (k) { v = k; cut.push(p.label); } }
    if (v.length > max) { v = v.slice(0, max); cut.push(p.label); }
    params[p.key] = v;
  }
  return { params, kept, cut: [...new Set(cut)] };
}

/** 播放条。targets() 返回要带动的舞台；audio 可选，静音开始。
 *  marks 为可跳转的时刻（秒），extra 为真时多出重播、倍速和关键帧跳转；onTime 每次画面更新时回报秒数。 */
export function transport(host, { duration, targets, fullscreen, audioUrl, autoplay = true, fps = 30, extra = false, marks = () => [], onTime }) {
  let total = duration, t = 0, playing = false, loop = true, last = 0, raf = 0, rate = 1;
  const audio = audioUrl ? new Audio(audioUrl) : null;
  let sound = false;
  host.innerHTML = `<div class="lk-bar" role="group" aria-label="播放控制">
    <button type="button" class="lk-play" data-a="play" aria-label="播放"></button>
    ${extra ? `<button type="button" data-a="again">重播</button>` : ""}
    <button type="button" data-a="prev" aria-label="后退一帧" title="后退一帧">‹</button><button type="button" data-a="next" aria-label="前进一帧" title="前进一帧">›</button>
    <input type="range" min="0" step="0.001" value="0" aria-label="播放位置">
    <output class="mono"></output>
    ${extra ? `<button type="button" data-a="mark" title="跳到下一个关键时刻">下一关键帧</button><label class="lk-rate"><span class="sr-only">播放速度</span><select data-rate>${[0.25, 0.5, 1, 1.5, 2].map((x) => `<option value="${x}"${x === 1 ? " selected" : ""}>${x}×</option>`).join("")}</select></label>` : ""}
    <button type="button" data-a="loop" aria-pressed="true">循环</button>
    ${audio ? `<button type="button" data-a="sound" aria-pressed="false">声音</button>` : ""}
    <button type="button" data-a="full">全屏</button></div>`;
  const $ = (s) => host.querySelector(s), range = $("input"), out = $("output"), btn = $("[data-a=play]");
  const draw = () => {
    range.max = total; range.value = t;
    range.setAttribute("aria-valuetext", `${t.toFixed(1)} 秒，共 ${total.toFixed(1)} 秒`);
    out.textContent = `${t.toFixed(extra ? 2 : 1)} / ${total.toFixed(1)}`;
    onTime?.(t, total);
  };
  const push = () => { targets().forEach((s) => s.seek(t)); draw(); };
  const syncAudio = () => {
    if (!audio) return;
    if (playing && sound && t < audio.duration) { audio.playbackRate = rate; audio.currentTime = t; audio.play().catch(() => {}); } else audio.pause();
  };
  function tick(now) {
    if (!playing) return;
    if (!host.isConnected) return stop();
    t += Math.min(0.1, (now - last) / 1000) * rate; last = now;
    if (t >= total) { if (loop) { t = 0; syncAudio(); } else { t = total; set(false); } }
    push();
    if (playing) raf = requestAnimationFrame(tick);
  }
  function set(on) {
    playing = on;
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-label", on ? "暂停" : "播放");
    cancelAnimationFrame(raf);
    if (on) { if (t >= total) t = 0; last = performance.now(); raf = requestAnimationFrame(tick); }
    syncAudio();
  }
  function stop() { playing = false; cancelAnimationFrame(raf); audio?.pause(); }
  const go = (x) => { t = Math.min(total, Math.max(0, x)); push(); syncAudio(); };
  host.onclick = (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a === "play") set(!playing);
    if (a === "again") { go(0); set(true); }
    if (a === "prev" || a === "next") { set(false); go((Math.round(t * fps) + (a === "next" ? 1 : -1)) / fps); }
    if (a === "mark") { const m = marks(); set(false); go(m.find((x) => x > t + 0.02) ?? m[0] ?? 0); }
    if (a === "loop") { loop = !loop; e.target.setAttribute("aria-pressed", loop); }
    if (a === "sound") { sound = !sound; e.target.setAttribute("aria-pressed", sound); syncAudio(); }
    if (a === "full") { document.fullscreenElement ? document.exitFullscreen() : fullscreen()?.requestFullscreen?.().catch(() => {}); }
  };
  if (extra) $("[data-rate]").onchange = (e) => { rate = Number(e.target.value); syncAudio(); };
  let was = false;
  range.onpointerdown = () => { was = playing; set(false); };
  range.oninput = () => go(Number(range.value));
  range.onpointerup = () => { if (was) set(true); was = false; };
  draw();
  if (autoplay && !matchMedia("(prefers-reduced-motion: reduce)").matches) set(true);
  return { set, go, stop, toggle: () => set(!playing), get t() { return t; }, get playing() { return playing; }, get total() { return total; }, setDuration(d) { total = d; go(Math.min(t, d)); }, refresh: push };
}
