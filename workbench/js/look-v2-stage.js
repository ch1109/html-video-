/** 详情页的画面区：样片、图片、前后对照、前后镜头、声音、纯文字，以及并排比较。 */

import { esc } from "./look-api.js";
import { paramPanel } from "./look-params.js";
import { lookStage, transport } from "./look-stage.js";

const prefersReduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function stopAllMedia(root) {
  if (!root) return;
  if (root.__lk2StageStop) {
    root.__lk2StageStop();
    root.__lk2StageStop = null;
  }
  root.querySelectorAll("video, audio").forEach((m) => {
    try {
      m.pause();
      m.removeAttribute("src");
      m.load();
    } catch {
      /* 忽略 */
    }
  });
  root.querySelectorAll("iframe").forEach((f) => {
    try {
      f.src = "about:blank";
    } catch {
      /* 忽略 */
    }
  });
}

export function openZoomDialog(url, alt, caption = "") {
  const opener = document.activeElement;
  const dlg = document.createElement("dialog");
  dlg.className = "lk2-zoom-dialog";
  dlg.setAttribute("aria-label", alt || "放大查看");
  dlg.innerHTML = `
    <div class="lk2-zoom-bar">
      <span>${esc(caption || alt)}</span>
      <button type="button" class="lk2-btn lk2-btn-sm" data-z-close>关闭（Esc）</button>
    </div>
    <div class="lk2-zoom-body"><img src="${esc(url)}" alt="${esc(alt)}"></div>
  `;
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg || e.target.closest("[data-z-close]")) dlg.close();
  });
  dlg.addEventListener("close", () => {
    dlg.remove();
    if (opener?.focus && document.contains(opener)) opener.focus({ preventScroll: true });
  });
  document.body.append(dlg);
  dlg.showModal();
}

/** 渲染声音设计专属舞台（T15：默认静音不自动播，同画面同时间点无缝切换声音，始终只听一轨） */
function renderSoundStage(host, store, toast) {
  const { state, profile } = store;
  const lab = profile.soundLab;
  const curTrack = lab.tracks.find((t) => t.id === state.soundTrackId) || lab.tracks[0];
  const curVideo = lab.scenes.find((x) => x.id === state.soundVideoId) || lab.scenes[0];

  host.innerHTML = `
    <div class="lk2-stage-frame lk2-sound-frame">
      ${curVideo ? `<video class="lk2-video" src="${esc(curVideo.url)}" poster="${esc(curVideo.poster)}" muted loop playsinline ${prefersReduced() ? "" : "autoplay"}></video>` : ""}
      <div class="lk2-stage-badges">
        <span class="lk2-badge">配乐试听：${esc(curTrack.title)}</span>
        <span class="lk2-badge lk2-badge-muted">${state.soundPlaying ? "正在发声（仅单轨）" : "默认静音 · 点击下方试听"}</span>
      </div>
      <div class="lk2-sound-overlay">
        <div class="lk2-sound-now">
          <strong>${esc(curTrack.title)}</strong>
          <span>${esc(curTrack.note)}</span>
        </div>
        <audio id="lk2-active-audio" preload="metadata" src="${esc(curTrack.url)}"></audio>
      </div>
    </div>
    <div class="lk2-sound-controls">
      <div class="lk2-ctrl-left">
        <button type="button" class="lk2-btn lk2-btn-primary lk2-btn-sm" data-snd="toggle">${state.soundPlaying ? "暂停试听" : "开启试听"}</button>
        <input type="range" class="lk2-scrub" data-snd="scrub" min="0" max="${curTrack.duration}" step="0.1" value="0" aria-label="试听进度">
        <span class="lk2-time mono" data-snd="time">0.0 / ${curTrack.duration.toFixed(1)}s</span>
      </div>
      <div class="lk2-ctrl-right">
        ${lab.tracks.every((x) => x.gain) ? `<label class="lk2-check-inline"><input type="checkbox" data-snd="norm"${state.soundLoudnessMatch ? " checked" : ""}> <span>调到一样响再比</span></label>` : ""}
        ${lab.scenes.length ? `<select class="lk2-select" data-snd="video" aria-label="配着哪段画面听">${lab.scenes.map((x) => `<option value="${esc(x.id)}"${x.id === curVideo.id ? " selected" : ""}>配着「${esc(x.name)}」听</option>`).join("")}</select>` : ""}
      </div>
    </div>
    <div class="lk2-sound-tracks" role="group" aria-label="同画面切换音轨">
      ${lab.tracks
        .map(
          (t) => `
          <button type="button" class="lk2-track-btn" data-snd-track="${esc(t.id)}" aria-pressed="${t.id === curTrack.id}">
            <strong>${esc(t.title)}</strong>
            <small>${t.duration.toFixed(1)}s · ${esc(t.note)}</small>
          </button>`
        )
        .join("")}
    </div>
  `;

  const audio = host.querySelector("#lk2-active-audio");
  const toggleBtn = host.querySelector("[data-snd=toggle]");
  const scrub = host.querySelector("[data-snd=scrub]");
  const timeEl = host.querySelector("[data-snd=time]");
  const badgeMuted = host.querySelector(".lk2-badge-muted");

  const applyVolume = (tr) => {
    audio.volume = state.soundLoudnessMatch ? tr.gain : 1.0;
  };
  applyVolume(curTrack);
  if (state.soundTime > 0) {
    const resumeAt = state.soundTime % curTrack.duration;
    audio.addEventListener("loadedmetadata", () => {
      audio.currentTime = resumeAt;
      if (state.soundPlaying) audio.play().catch(() => {});
    }, { once: true });
    if (audio.readyState >= 1) {
      audio.currentTime = resumeAt;
      if (state.soundPlaying) audio.play().catch(() => {});
    }
  } else if (state.soundPlaying) {
    audio.play().catch(() => {});
  }

  audio.addEventListener("timeupdate", () => {
    state.soundTime = audio.currentTime;
    if (scrub) scrub.value = String(audio.currentTime);
    if (timeEl) timeEl.textContent = `${audio.currentTime.toFixed(1)} / ${(audio.duration || curTrack.duration).toFixed(1)}s`;
  });
  audio.addEventListener("play", () => {
    state.soundPlaying = true;
    // 确保页面内绝无其他带声音媒体同时播放
    document.querySelectorAll("audio, video").forEach((m) => {
      if (m !== audio && !m.muted) m.pause();
    });
    if (toggleBtn) toggleBtn.textContent = "暂停试听";
    if (badgeMuted) badgeMuted.textContent = "正在发声（仅单轨）";
  });
  audio.addEventListener("pause", () => {
    if (toggleBtn) toggleBtn.textContent = "开启试听";
    if (badgeMuted) badgeMuted.textContent = "已暂停";
  });

  toggleBtn?.addEventListener("click", () => {
    if (audio.paused) {
      state.soundPlaying = true;
      audio.play().catch(() => toast("浏览器阻止自动播放，请再次点击", true));
    } else {
      state.soundPlaying = false;
      audio.pause();
    }
  });
  scrub?.addEventListener("input", () => {
    audio.currentTime = Number(scrub.value);
    state.soundTime = audio.currentTime;
  });
  host.querySelector("[data-snd=norm]")?.addEventListener("change", (e) => {
    state.soundLoudnessMatch = e.target.checked;
    applyVolume(curTrack);
    toast(state.soundLoudnessMatch ? "已按实测响度调到一样响" : "已恢复原始音量");
  });
  host.querySelector("[data-snd=video]")?.addEventListener("change", (e) => {
    state.soundVideoId = e.target.value;
    state.soundTime = audio.currentTime;
    renderSoundStage(host, store, toast);
  });
  host.querySelectorAll("[data-snd-track]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const nextId = btn.dataset.sndTrack;
      if (nextId === state.soundTrackId) return;
      state.soundTime = audio.currentTime || state.soundTime;
      const wasPlaying = !audio.paused || state.soundPlaying;
      audio.pause();
      state.soundTrackId = nextId;
      state.soundPlaying = wasPlaying;
      renderSoundStage(host, store, toast);
      const next = lab.tracks.find((t) => t.id === nextId);
      toast(`已切到「${next.title}」（延续 ${ (state.soundTime % next.duration).toFixed(1) }s 位置）`);
    })
  );
}

/** 渲染主预览舞台（根据 mediaKind 差异化） */
export function renderV2PrimaryStage(host, store, toast) {
  stopAllMedia(host);
  const { state, profile } = store;

  // 声音设计专用舞台
  if (profile.mode === "sound" && profile.soundLab) {
    renderSoundStage(host, store, toast);
    return;
  }

  const item = store.getViewingCase();
  // 纯文字手法结构板（绝不放置假播放器）
  if (!item) {
    const ts = profile.text || { plain: profile.definition, steps: [], detail: [] };
    host.innerHTML = `
      <div class="lk2-text-board">
        <div class="lk2-tb-head">
          <span class="lk2-tag">只有文字说明</span>
          <h2>${esc(profile.name)}</h2>
        </div>
        <p class="lk2-tb-plain">${esc(ts.plain || profile.definition)}</p>
        ${
          ts.steps?.length
            ? `<ol class="lk2-tb-steps">${ts.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>`
            : ""
        }
        ${
          ts.detail?.length
            ? `<dl class="lk2-tb-dl">${ts.detail.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`
            : ""
        }
        <p class="lk2-meta-text">还没有配套画面。</p>
      </div>
    `;
    return;
  }

  // 前后像素对齐滑杆对比主舞台（N069 青橙调色等 C03/C05/M04）
  if (item.mediaType === "before_after") {
    host.innerHTML = `
      <div class="lk2-slider-stage is-hero" style="--split:50%">
        <img class="lk2-slider-base" src="${esc(item.afterUrl)}" alt="${esc(item.afterLabel)}">
        <div class="lk2-slider-top"><img src="${esc(item.beforeUrl)}" alt="${esc(item.beforeLabel)}"></div>
        <div class="lk2-slider-divider" aria-hidden="true"><span>↔</span></div>
        <div class="lk2-slider-tag is-left">${esc(item.beforeLabel)}</div>
        <div class="lk2-slider-tag is-right">${esc(item.afterLabel)}</div>
        <input type="range" class="lk2-slider-input" min="0" max="100" value="50" aria-label="拖动滑杆对比处理前后">
      </div>
      <div class="lk2-stage-controls">
        <span class="lk2-meta-text">左右拖动分割线，直观查看处理前后差异</span>
        <button type="button" class="lk2-ctrl-btn" data-ba-zoom>放大看效果</button>
      </div>
    `;
    const wrap = host.querySelector(".lk2-slider-stage");
    host.querySelector(".lk2-slider-input")?.addEventListener("input", (e) => {
      wrap.style.setProperty("--split", `${e.target.value}%`);
    });
    host.querySelector("[data-ba-zoom]")?.addEventListener("click", () => openZoomDialog(item.afterUrl, item.title, `${item.title} · ${item.afterLabel}`));
    return;
  }

  // A/B 前后双镜头连播舞台
  if (item.mediaType === "ab_video") {
    host.innerHTML = `
      <div class="lk2-cmp-grid">
        <figure class="lk2-cmp-pane"><div class="lk2-cmp-media"><video src="${esc(item.shotAUrl)}" poster="${esc(item.shotAPoster || "")}" muted playsinline controls></video><span class="lk2-cmp-tag">前镜头 · ${esc(item.shotALabel)}</span></div></figure>
        <figure class="lk2-cmp-pane"><div class="lk2-cmp-media"><video src="${esc(item.shotBUrl)}" poster="${esc(item.shotBPoster || "")}" muted playsinline controls></video><span class="lk2-cmp-tag">后镜头 · ${esc(item.shotBLabel)}</span></div></figure>
      </div>
      <div class="lk2-stage-controls">
        <span class="lk2-meta-text">${esc(item.storyNote)}</span>
        <button type="button" class="lk2-btn lk2-btn-primary lk2-btn-sm" data-ab-join>连着播，看切点</button>
      </div>
    `;
    const [va, vb] = host.querySelectorAll("video");
    host.querySelector("[data-ab-join]")?.addEventListener("click", () => {
      vb.pause(); vb.currentTime = 0; va.currentTime = 0;
      va.onended = () => { va.onended = null; vb.play().catch(() => {}); };
      va.play().catch(() => {});
    });
    return;
  }

  // 高清图片舞台
  if (item.mediaType === "image") {
    host.innerHTML = `
      <div class="lk2-stage-frame">
        <button type="button" class="lk2-img-zoom-btn" data-zoom aria-label="放大查看 ${esc(item.title)}">
          <img src="${esc(item.imageUrl)}" alt="${esc(item.title)}">
        </button>
        <div class="lk2-stage-badges">
          <span class="lk2-badge">正在看：${esc(item.title)}</span>
          <span class="lk2-badge lk2-badge-muted">${esc(item.sourceLabel)}</span>
        </div>
      </div>
      <div class="lk2-stage-controls">
        <span class="lk2-meta-text">${esc(item.storyNote)}</span>
        <button type="button" class="lk2-ctrl-btn" data-zoom>放大查看</button>
      </div>
    `;
    host.querySelectorAll("[data-zoom]").forEach((b) =>
      b.addEventListener("click", () => openZoomDialog(item.imageUrl, item.title, `${item.title} · ${item.sourceLabel}`))
    );
    return;
  }

  if (item.mediaType === "film") {
    filmStage(host, item);
    return;
  }

  const own = Boolean(item.stageUrl && item.styleId === profile.id && (item.sample || store.live)?.params?.length);
  const activeSeg = item.segments?.find((s) => s.id === state.activeSegmentId) || null;

  if (own && state.stageMode === "live") {
    renderLive(host, store, toast, item);
    return;
  } else {
    host.innerHTML = `
      <div class="lk2-stage-frame">
        <video class="lk2-video" src="${esc(item.videoUrl)}" poster="${esc(item.posterUrl || "")}" muted playsinline ${state.segmentLoop ? "" : "loop"} ${prefersReduced() ? "" : "autoplay"} preload="metadata"></video>
        <div class="lk2-stage-badges">
          <span class="lk2-badge">正在看：${esc(item.title)}</span>
          <span class="lk2-badge lk2-badge-muted">${esc([item.durationLabel, item.sourceLabel].filter(Boolean).join(" · "))}</span>
        </div>
      </div>
      <div class="lk2-stage-controls">
        <div class="lk2-ctrl-left">
          <button type="button" class="lk2-ctrl-btn" data-vid="play">暂停</button>
          <button type="button" class="lk2-ctrl-btn" data-vid="replay">重播</button>
          <input type="range" class="lk2-scrub" data-vid="scrub" min="0" max="${item.duration || 10}" step="0.05" value="0" aria-label="播放进度">
          <span class="lk2-time mono" data-vid="time">0.0 / ${(item.duration || 10).toFixed(1)}s</span>
        </div>
        <div class="lk2-ctrl-right">
          ${own ? `<button type="button" class="lk2-ctrl-btn" data-st="to-live">换成我的内容</button>` : ""}
          <button type="button" class="lk2-ctrl-btn" data-vid="full">全屏</button>
        </div>
      </div>
      ${
        item.segments?.length
          ? `<div class="lk2-segments" role="group" aria-label="关键动作段落">
              ${item.segments
                .map(
                  (s) => `<button type="button" class="lk2-seg-chip" data-seg-id="${s.id}" aria-pressed="${s.id === state.activeSegmentId}">
                    <span>${esc(s.label)}</span><span class="lk2-seg-time mono">${s.start.toFixed(1)}–${s.end.toFixed(1)}s</span>
                  </button>`
                )
                .join("")}
              ${
                activeSeg
                  ? `<button type="button" class="lk2-seg-loop" data-seg-loop aria-pressed="${state.segmentLoop}">${state.segmentLoop ? "取消区间循环" : "循环本段"}</button>`
                  : ""
              }
            </div>`
          : ""
      }
    `;

    const video = host.querySelector("video");
    const playBtn = host.querySelector("[data-vid=play]");
    const scrub = host.querySelector("[data-vid=scrub]");
    const timeEl = host.querySelector("[data-vid=time]");
    if (video) {
      let curSeg = activeSeg;
      if (curSeg && state.segmentLoop) video.currentTime = curSeg.start;
      video.addEventListener("play", () => { if (playBtn) playBtn.textContent = "暂停"; });
      video.addEventListener("pause", () => { if (playBtn) playBtn.textContent = "播放"; });
      video.addEventListener("timeupdate", () => {
        if (curSeg && state.segmentLoop && video.currentTime >= curSeg.end) video.currentTime = curSeg.start;
        if (scrub) scrub.value = String(video.currentTime);
        if (timeEl) timeEl.textContent = `${video.currentTime.toFixed(1)} / ${(video.duration || item.duration || 10).toFixed(1)}s`;
      });
      playBtn?.addEventListener("click", () => (video.paused ? video.play().catch(() => {}) : video.pause()));
      host.querySelector("[data-vid=replay]")?.addEventListener("click", () => {
        video.currentTime = curSeg && state.segmentLoop ? curSeg.start : 0;
        video.play().catch(() => {});
      });
      scrub?.addEventListener("input", () => { video.currentTime = Number(scrub.value); });
      host.querySelector("[data-vid=full]")?.addEventListener("click", () => {
        if (document.fullscreenElement) document.exitFullscreen();
        else host.querySelector(".lk2-stage-frame")?.requestFullscreen?.().catch(() => {});
      });
      host.querySelectorAll("[data-seg-id]").forEach((b) =>
        b.addEventListener("click", () => {
          const seg = item.segments.find((x) => x.id === b.dataset.segId);
          if (!seg) return;
          curSeg = seg;
          state.activeSegmentId = seg.id;
          video.currentTime = seg.start;
          video.play().catch(() => {});
          renderV2PrimaryStage(host, store, toast);
        })
      );
      host.querySelector("[data-seg-loop]")?.addEventListener("click", () => {
        state.segmentLoop = !state.segmentLoop;
        renderV2PrimaryStage(host, store, toast);
      });
    }
  }

  host.querySelector("[data-st=to-live]")?.addEventListener("click", () => {
    state.stageMode = "live";
    renderV2PrimaryStage(host, store, toast);
    host.querySelector(".lk-params :is(input,textarea,select)")?.focus({ preventScroll: true });
  });
}

/** 真实作品：点了才加载官方播放器，直接从那几秒开始。不下载，也不存副本。 */
function filmStage(host, item) {
  host.innerHTML = `
    <div class="lk2-stage-frame lk2-film" data-film>
      <button type="button" class="lk2-film-go"><strong>播放这一段</strong><span>${esc(clock(item.from))} 到 ${esc(clock(item.to))} · 画面由${esc({ bilibili: "哔哩哔哩", youtube: "YouTube", vimeo: "Vimeo", tiktok: "TikTok", douyin: "抖音" }[item.player?.site] || "原网站")}提供，点了才连接</span></button>
    </div>
    <div class="lk2-stage-controls"><span class="lk2-meta-text">${esc(item.storyNote)}</span><a class="lk2-link" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">去原网站看</a></div>`;
  const go = host.querySelector(".lk2-film-go");
  go.addEventListener("click", () => {
    if (!item.player?.src) return window.open(item.url, "_blank", "noopener,noreferrer");
    const f = document.createElement("iframe");
    Object.assign(f, { src: item.player.src, title: item.title, allowFullscreen: true, referrerPolicy: "strict-origin-when-cross-origin" });
    f.allow = "autoplay; fullscreen; encrypted-media";
    host.querySelector("[data-film]").replaceChildren(f);
    f.focus();
  });
}
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** 换成自己的内容：参数来自样片清单，画面实时重算。改过的设置会一起写进作品。 */
function renderLive(host, store, toast, item) {
  const { state, profile } = store, live = item.sample || store.live, main = !item.sample;
  // 同一条的第二个样片有自己的可调项，只用来看；写进作品的始终是第一个的设置
  const mine = main ? state : (state.other ||= {});
  const aspects = item.availableAspects;
  if (!aspects.includes(state.viewingAspect)) state.viewingAspect = aspects[0];
  host.innerHTML = `
    <div class="lk2-live">
      <div class="lk2-live-stage"><div data-live></div><div class="lk-transport" data-bar></div></div>
      <div class="lk2-live-side">
        <div class="lk2-lab-head"><strong>换成我的内容</strong><button type="button" class="lk2-link" data-st="to-video">看原样片</button></div>
        ${aspects.length > 1 ? `<div class="lk2-seg-group" role="group" aria-label="画幅">${aspects.map((a) => `<button type="button" class="lk2-seg-btn" data-aspect="${a}" aria-pressed="${a === state.viewingAspect}">${{ "16:9": "横屏", "9:16": "竖屏", "1:1": "方形" }[a] || a}</button>`).join("")}</div>` : ""}
        <div class="lk-tune" data-params></div>
        <button type="button" class="lk2-btn lk2-btn-sm" data-live-reset>恢复默认</button>
      </div>
    </div>`;
  const $ = (s) => host.querySelector(s);
  const now = () => ({ params: mine.params || {}, duration: mine.paramSec || null });
  let bar;
  const stage = lookStage($("[data-live]"), { id: live.id, title: item.title, aspect: state.viewingAspect, ...now(), onReady: (i) => bar?.setDuration(i.duration) });
  bar = transport($("[data-bar]"), { duration: live.duration, targets: () => [stage], fullscreen: () => stage.frame, audioUrl: live.audio, extra: true, marks: () => item.segments.map((s) => s.start), onTime: () => {} });
  const panel = paramPanel($("[data-params]"), live, {
    onError: (m) => toast(m, true),
    onChange: (_all, changed, sec) => { mine.params = changed; mine.paramSec = sec; stage.update({ params: changed, duration: sec }, 300); },
  });
  if (mine.params && Object.keys(mine.params).length || mine.paramSec) panel.set(mine.params || {}, mine.paramSec);
  host.__lk2StageStop = () => { bar.stop(); stage.destroy(); };
  $("[data-live-reset]").addEventListener("click", () => panel.set({}, null));
  $("[data-st=to-video]").addEventListener("click", () => { state.stageMode = "video"; renderV2PrimaryStage(host, store, toast); });
  host.querySelectorAll("[data-aspect]").forEach((b) => b.addEventListener("click", () => {
    state.viewingAspect = b.dataset.aspect;
    host.querySelectorAll("[data-aspect]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    stage.update({ aspect: state.viewingAspect });
  }));
}

/** 渲染双栏对照舞台（并排独立原速播放 / 像素对齐滑杆分割） */
export function renderV2CompareStage(host, { itemA, itemB, aligned, viewMode, sliderPos, onSliderChange }) {
  stopAllMedia(host);
  if (!itemA || !itemB) {
    host.innerHTML = `<div class="lk2-stage-fallback">请选择两个有效对象进行对照。</div>`;
    return;
  }
  const canSlide = Boolean(aligned && itemA.mediaType === "image" && itemB.mediaType === "image");
  if (canSlide && viewMode === "slider") {
    host.innerHTML = `
      <div class="lk2-slider-stage" style="--split:${sliderPos}%">
        <img class="lk2-slider-base" src="${esc(itemB.imageUrl)}" alt="B：${esc(itemB.title)}">
        <div class="lk2-slider-top"><img src="${esc(itemA.imageUrl)}" alt="A：${esc(itemA.title)}"></div>
        <div class="lk2-slider-divider" aria-hidden="true"><span>↔</span></div>
        <div class="lk2-slider-tag is-left">A · ${esc(itemA.variantLabel || itemA.shortTitle)}</div>
        <div class="lk2-slider-tag is-right">B · ${esc(itemB.variantLabel || itemB.shortTitle)}</div>
        <input type="range" class="lk2-slider-input" min="0" max="100" value="${sliderPos}" aria-label="拖动分割线对比 A 与 B">
      </div>
    `;
    const wrap = host.querySelector(".lk2-slider-stage");
    const inp = host.querySelector(".lk2-slider-input");
    inp.addEventListener("input", () => {
      wrap.style.setProperty("--split", `${inp.value}%`);
      onSliderChange?.(Number(inp.value));
    });
    return;
  }

  const pane = (item, tag) => {
    const isVid = item.mediaType === "live_video" || item.mediaType === "video";
    return `
      <figure class="lk2-cmp-pane">
        <div class="lk2-cmp-media">
          ${
            isVid
              ? `<video src="${esc(item.videoUrl)}" poster="${esc(item.posterUrl || "")}" muted loop playsinline ${prefersReduced() ? "" : "autoplay"} controls aria-label="${esc(item.title)}"></video>`
              : `<button type="button" class="lk2-img-zoom-btn" data-z-src="${esc(item.imageUrl)}" data-z-alt="${esc(item.title)}"><img src="${esc(item.imageUrl)}" alt="${esc(item.title)}"></button>`
          }
          <span class="lk2-cmp-tag">${tag} · ${esc(item.shortTitle || item.title)}</span>
        </div>
        <figcaption class="lk2-cmp-cap"><strong>${esc(item.title)}</strong><span>${esc(item.durationLabel || item.sourceLabel)}</span></figcaption>
      </figure>
    `;
  };

  const bothVideos = (itemA.mediaType === "live_video" || itemA.mediaType === "video") && (itemB.mediaType === "live_video" || itemB.mediaType === "video");
  host.innerHTML = `
    <div class="lk2-cmp-grid">${pane(itemA, "A")}${pane(itemB, "B")}</div>
    ${
      bothVideos
        ? `<div class="lk2-cmp-vidbar">
            <span class="lk2-meta-text">各按原速播放</span>
            <div class="lk2-btn-row">
              <button type="button" class="lk2-btn lk2-btn-sm" data-cv="restart">同时从头开始</button>
              <button type="button" class="lk2-btn lk2-btn-sm" data-cv="pause-all">全部暂停</button>
            </div>
          </div>`
        : ""
    }
  `;

  host.querySelectorAll("[data-z-src]").forEach((b) =>
    b.addEventListener("click", () => openZoomDialog(b.dataset.zSrc, b.dataset.zAlt))
  );
  const vids = [...host.querySelectorAll("video")];
  // 严格保证播放速率为 1.0 且防串音
  vids.forEach((v) => {
    v.playbackRate = 1.0;
    v.addEventListener("volumechange", () => {
      if (!v.muted) vids.forEach((o) => { if (o !== v) o.muted = true; });
    });
  });
  host.querySelector("[data-cv=restart]")?.addEventListener("click", () => {
    vids.forEach((v) => {
      v.playbackRate = 1.0;
      v.currentTime = 0;
      v.play().catch(() => {});
    });
  });
  host.querySelector("[data-cv=pause-all]")?.addEventListener("click", () => {
    vids.forEach((v) => v.pause());
  });
}
