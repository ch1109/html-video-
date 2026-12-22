/* S12 作品包播放器外壳：等比缩放舞台、以音频为时钟逐帧定位、播放控件与键盘。
 * 由 tools/html_package.py 内联进作品包，读取 <script type="application/json" id="avs-meta">。
 * 适配两种作品：
 *   - 导演直写（html-director）：window.seekTo(t) + window.__ready
 *   - HyperFrames 打包：window.__player.seek(t) + window.__playerReady（运行时自带）
 * 播放器的时钟可以用 performance.now()：确定性规则只约束作品自身（画面只由 seek 决定）。 */
(function () {
  "use strict";
  var META = JSON.parse(document.getElementById("avs-meta").textContent);
  var doc = document.documentElement;
  doc.classList.add("avs-pkg");
  doc.style.setProperty("--avs-bg", META.background || "#000");

  // 音轨数据在 JSON 里，播放器自建不入文档的 Audio：文档里的媒体元素会被 HyperFrames 运行时接管，
  // 其元数据事件触发时间轴重新绑定，把已定位的画面拉回各幕开头
  var audio = (function () {
    var holder = document.getElementById("avs-audio");
    if (!holder) return null;
    var a = new Audio();
    a.preload = "auto";
    a.src = JSON.parse(holder.textContent);
    return a;
  })();
  var playing = false, raf = 0, clock0 = 0, pos = 0, scrubbing = false, idleTimer = 0;
  var ui, big, btn, seek, timeEl;

  function engine() {
    if (window.__player && window.__playerReady === true && typeof window.__player.seek === "function") return "hf";
    if (window.__ready === true && typeof window.seekTo === "function") return "dir";
    return null;
  }

  function applySeek(t) {
    t = Math.max(0, Math.min(META.duration, t));
    if (engine() === "hf") window.__player.seek(t);
    else window.seekTo(t);
    return t;
  }

  function fit() {
    var k = Math.min(window.innerWidth / META.width, window.innerHeight / META.height);
    var x = (window.innerWidth - META.width * k) / 2, y = (window.innerHeight - META.height * k) / 2;
    document.body.style.transform = "translate(" + x + "px," + y + "px) scale(" + k + ")";
  }

  function fmt(t) {
    t = Math.max(0, t);
    var m = Math.floor(t / 60), s = Math.floor(t % 60);
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  function now() {
    if (!playing) return pos;
    // 音轨可能比画面短（Safari 会停在 11.98 / 12 秒）：播完后用时钟走完余下的画面
    if (audio && !audio.ended) {
      pos = audio.currentTime;
      clock0 = performance.now();
      return pos;
    }
    return pos + (performance.now() - clock0) / 1000;
  }

  function paintUi(t) {
    if (!ui) return;
    timeEl.textContent = fmt(t) + " / " + fmt(META.duration);
    if (!scrubbing) seek.value = String(t);
    ui.classList.toggle("avs-playing", playing);
    btn.innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
    btn.setAttribute("aria-label", playing ? "暂停" : "播放");
  }

  function tick() {
    var t = now();
    if (t >= META.duration) {
      pause();
      pos = META.duration - 1 / META.fps;  // 停在最后一帧
      applySeek(pos);
      paintUi(META.duration);
      return;
    }
    applySeek(t);
    paintUi(t);
    raf = requestAnimationFrame(tick);
  }

  function play() {
    if (playing) return Promise.resolve();
    if (pos >= META.duration - 1 / META.fps) pos = 0;
    playing = true;
    if (ui) ui.classList.add("avs-started");
    clock0 = performance.now();
    var p = Promise.resolve();
    if (audio && !(pos >= audio.duration)) {
      audio.currentTime = pos;
      p = audio.play().catch(function () {
        audio = null;  // 浏览器拒绝出声时退回浏览器时钟，画面照常播放
        clock0 = performance.now();
      });
    }
    raf = requestAnimationFrame(tick);
    poke();
    return p;
  }

  function pause() {
    if (!playing) return;
    pos = now();
    playing = false;
    cancelAnimationFrame(raf);
    if (audio) audio.pause();
    paintUi(pos);
    poke();
  }

  function seekTo(t) {
    if (ui) ui.classList.add("avs-started");  // 拖动或方向键定位后不再显示中央大按钮
    var was = playing;
    if (was) pause();
    pos = applySeek(t);
    if (audio) audio.currentTime = pos;
    paintUi(pos);
    if (was) play();
  }

  function poke() {
    if (!ui) return;
    ui.classList.remove("avs-idle");
    clearTimeout(idleTimer);
    if (playing) idleTimer = setTimeout(function () { ui.classList.add("avs-idle"); }, 2200);
  }

  var ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg>';
  var ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.5h4.2v15H6zM13.8 4.5H18v15h-4.2z"/></svg>';
  var ICON_FULL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5v2H6v3zm11-5h5v5h-2V6h-3zM6 15v3h3v2H4v-5zm12 0h2v5h-5v-2h3z"/></svg>';

  function buildUi() {
    ui = document.createElement("div");
    ui.id = "avs-ui";
    ui.innerHTML =
      '<button class="avs-big" type="button" aria-label="播放"></button>' +
      '<div class="avs-bar" role="group" aria-label="播放控制">' +
      '<button class="avs-btn avs-toggle" type="button" aria-keyshortcuts="Space"></button>' +
      '<span class="avs-time" aria-live="off"></span>' +
      '<input class="avs-seek" type="range" min="0" step="0.001" aria-label="播放进度">' +
      '<button class="avs-btn avs-full" type="button" aria-label="全屏">' + ICON_FULL + "</button></div>";
    doc.appendChild(ui);  // 挂在 <html> 下、<body> 之外，不随舞台缩放
    big = ui.querySelector(".avs-big");
    btn = ui.querySelector(".avs-toggle");
    seek = ui.querySelector(".avs-seek");
    timeEl = ui.querySelector(".avs-time");
    seek.max = String(META.duration);
    big.addEventListener("click", function () { play(); });
    btn.addEventListener("click", function () { playing ? pause() : play(); });
    seek.addEventListener("input", function () { scrubbing = true; seekTo(Number(seek.value)); });
    seek.addEventListener("change", function () { scrubbing = false; });
    ui.querySelector(".avs-full").addEventListener("click", function () {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (doc.requestFullscreen) doc.requestFullscreen();
      else if (doc.webkitRequestFullscreen) doc.webkitRequestFullscreen();
    });
    window.addEventListener("mousemove", poke, { passive: true });
    window.addEventListener("keydown", function (e) {
      if (e.target && e.target.tagName === "INPUT" && e.key !== " ") return;
      if (e.key === " " || e.code === "Space") { e.preventDefault(); playing ? pause() : play(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); seekTo(now() + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); seekTo(now() - 1); }
    });
  }

  window.__avsPlayer = {
    meta: META,
    ready: false,
    play: play,
    pause: pause,
    seek: seekTo,
    currentTime: now,
    setUiHidden: function (h) { if (ui) ui.hidden = !!h; },
    /* 验证用：定位后等作品画面稳定（HyperFrames 有异步定位完成钩子） */
    seekForTest: function (t) {
      seekTo(t);
      var wait = window.__hfWaitForSeekCompletion ? Promise.resolve(window.__hfWaitForSeekCompletion()) : Promise.resolve();
      return wait.then(function () {
        return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); });
      });
    },
  };

  function boot() {
    if (!engine()) { setTimeout(boot, 30); return; }
    buildUi();
    fit();
    window.addEventListener("resize", fit);
    pos = applySeek(0);
    paintUi(0);
    window.__avsPlayer.ready = true;
  }
  if (document.readyState === "complete") boot();
  else window.addEventListener("load", boot);
})();
