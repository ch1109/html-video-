/**
 * S14 实时舞台：带声音地播放任意区间。
 * - html 模式：导演直写工程经 /preview/<pid>/stage.html 载入沙箱 iframe（只开 allow-scripts），
 *   以配音音轨为时钟，每帧 postMessage 让作品 seekTo(t)；未保存的可调块改动通过 URL 传给服务端在内存里套用。
 * - video 模式：其他引擎用最新导出的 MP4 代替（能看能听，不能即时改）。
 */

const READY_TIMEOUT_MS = 30000;

export function createStage(host, opts) {
  const { pid, width = 1080, height = 1920, fps = 30, duration = 0 } = opts;
  let mode = opts.mode || "html";
  let overrides = { cues: {}, text: {} };
  let ready = false;
  let playing = false;
  let range = null; // {from, to, loop}
  let cur = 0;
  let raf = 0;
  let clock0 = 0;
  let from0 = 0;
  let reloadTimer = 0;
  const listeners = new Set();
  const total = Number(duration) || 0;

  host.innerHTML = `
    <div class="stage-frame" style="aspect-ratio:${width} / ${height};--fw:${width};--fh:${height}">
      ${mode === "html"
        ? `<iframe class="stage-iframe" title="实时舞台" sandbox="allow-scripts" referrerpolicy="no-referrer"
             style="width:${width}px;height:${height}px"></iframe>`
        : `<video class="stage-video" preload="auto" playsinline></video>`}
      <div class="stage-safe" hidden aria-hidden="true"><div class="stage-safe-action"></div><div class="stage-safe-caption"></div></div>
      <div class="stage-loading" role="status">正在载入舞台…</div>
    </div>`;
  const frame = host.querySelector(".stage-frame");
  const iframe = host.querySelector(".stage-iframe");
  const video = host.querySelector(".stage-video");
  const loading = host.querySelector(".stage-loading");
  const audio = mode === "html" && opts.audioUrl ? new Audio(opts.audioUrl) : null;
  // 作品按原生画幅（如 1080×1920）排版，不自适应：iframe 保持原尺寸，整体按舞台框缩放
  let ro = null;
  if (iframe) {
    const fit = () => { iframe.style.transform = `scale(${frame.clientWidth / width})`; };
    ro = new ResizeObserver(fit);
    ro.observe(frame);
    fit();
  }
  if (audio) audio.preload = "auto";

  function emit() {
    listeners.forEach((fn) => { try { fn(cur, playing); } catch { /* 单个监听出错不影响播放 */ } });
  }

  function post(t) {
    if (mode !== "html" || !ready || !iframe?.contentWindow) return;
    // 沙箱 iframe 是不透明源，只能用 "*"；消息只含秒数
    iframe.contentWindow.postMessage({ avs: "seek", t }, "*");
  }

  function apply(t) {
    cur = Math.max(0, total ? Math.min(total, t) : t);
    if (mode === "html") post(cur);
    emit();
  }

  function onMessage(e) {
    if (!iframe || e.source !== iframe.contentWindow) return;
    if (e.data && e.data.avs === "ready") {
      ready = true;
      loading.hidden = true;
      post(cur);
      if (pendingPlay) { const p = pendingPlay; pendingPlay = null; play(p); }
    }
  }
  window.addEventListener("message", onMessage);

  let readyGuard = 0;
  function stageUrl() {
    const q = new URLSearchParams({ export: "1" });
    if (Object.keys(overrides.cues).length) q.set("cues", JSON.stringify(overrides.cues));
    if (Object.keys(overrides.text).length) q.set("text", JSON.stringify(overrides.text));
    return `/preview/${encodeURIComponent(pid)}/stage.html?${q.toString()}`;
  }

  function load() {
    if (mode === "html") {
      ready = false;
      loading.hidden = false;
      loading.textContent = "正在载入舞台…";
      iframe.src = stageUrl();
      clearTimeout(readyGuard);
      readyGuard = setTimeout(() => {
        if (!ready) loading.textContent = "舞台没有就绪（作品未暴露 seekTo / __ready），可改用审片页的成片播放";
      }, READY_TIMEOUT_MS);
    } else if (video) {
      video.src = opts.videoUrl || "";
      video.addEventListener("loadeddata", () => { loading.hidden = true; ready = true; video.currentTime = cur; }, { once: true });
      video.addEventListener("error", () => { loading.textContent = "没有可播放的成片"; }, { once: true });
    }
  }

  function now() {
    if (mode === "video") return video.currentTime;
    if (audio && !audio.paused) return audio.currentTime;
    return from0 + (performance.now() - clock0) / 1000;
  }

  function tick() {
    if (!playing) return;
    let t = now();
    if (range && t >= range.to) {
      if (range.loop) {
        seekClock(range.from);
        t = range.from;
      } else {
        apply(range.to);
        pause();
        return;
      }
    } else if (total && t >= total) {
      apply(total);
      pause();
      return;
    }
    apply(t);
    raf = requestAnimationFrame(tick);
  }

  function seekClock(t) {
    from0 = t;
    clock0 = performance.now();
    if (audio) { try { audio.currentTime = t; } catch { /* 元数据未就绪时忽略 */ } }
    if (video) video.currentTime = t;
  }

  let pendingPlay = null;
  function play(r = null) {
    if (mode === "html" && !ready) { pendingPlay = r || {}; return; }
    range = r && typeof r.from === "number" ? { from: Math.max(0, r.from), to: r.to, loop: Boolean(r.loop) } : null;
    const start = range ? range.from : (total && cur >= total - 0.02 ? 0 : cur);
    seekClock(start);
    playing = true;
    if (audio) audio.play().catch(() => { /* 无音轨或被浏览器拦截时退回 performance 时钟 */ });
    if (video) video.play().catch(() => {});
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
    emit();
  }

  function pause() {
    playing = false;
    pendingPlay = null;
    cancelAnimationFrame(raf);
    if (audio) audio.pause();
    if (video) video.pause();
    emit();
  }

  function seek(t) {
    const wasPlaying = playing;
    if (wasPlaying) pause();
    seekClock(t);
    apply(t);
  }

  function step(frames) {
    seek(Math.round((cur + frames / fps) * fps) / fps);
  }

  function setOverrides(next) {
    if (mode !== "html") return;
    overrides = { cues: { ...(next.cues || {}) }, text: { ...(next.text || {}) } };
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(load, 180);
  }

  load();

  return {
    get mode() { return mode; },
    get time() { return cur; },
    get playing() { return playing; },
    get frameEl() { return frame; },
    play,
    pause,
    seek,
    step,
    setOverrides,
    reload: load,
    setSafeZones(on) { host.querySelector(".stage-safe").hidden = !on; },
    onTime(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    destroy() {
      pause();
      clearTimeout(readyGuard);
      clearTimeout(reloadTimer);
      window.removeEventListener("message", onMessage);
      ro?.disconnect();
      listeners.clear();
      if (audio) audio.src = "";
    },
  };
}

/** 用 WebAudio 把音轨压成 n 个峰值（0–1），供时间线画波形；失败返回 null。 */
export async function loadPeaks(url, n = 1200) {
  try {
    const buf = await (await fetch(url)).arrayBuffer();
    const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ac = new Ctx(1, 2, 44100);
    const audioBuf = await ac.decodeAudioData(buf);
    const ch = audioBuf.getChannelData(0);
    const per = Math.max(1, Math.floor(ch.length / n));
    const peaks = new Float32Array(n);
    let max = 0;
    for (let i = 0; i < n; i++) {
      let m = 0;
      const end = Math.min(ch.length, (i + 1) * per);
      for (let j = i * per; j < end; j += 4) m = Math.max(m, Math.abs(ch[j]));
      peaks[i] = m;
      max = Math.max(max, m);
    }
    if (max > 0) for (let i = 0; i < n; i++) peaks[i] /= max;
    return { peaks, duration: audioBuf.duration };
  } catch {
    return null;
  }
}
