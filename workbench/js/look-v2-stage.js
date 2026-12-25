/**
 * 新版「方案 A 详情页」差异化媒体舞台（PRD 07）。
 * 覆盖：3D空间 / 图片放大镜 / 动态文字实时中文试排 / 转场三段区间精调 / 整片视频独立时长对照 / 声音同画面无缝切轨。
 */

import { esc } from "./look-api.js";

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
  const curVideo = lab.videoOptions.find((v) => v.id === state.soundVideoId) || lab.videoOptions[0];

  host.innerHTML = `
    <div class="lk2-stage-frame lk2-sound-frame">
      <video class="lk2-video" src="${esc(curVideo.url)}" poster="${esc(curVideo.poster)}" muted loop playsinline ${prefersReduced() ? "" : "autoplay"}></video>
      <div class="lk2-stage-badges">
        <span class="lk2-badge">配乐试听：${esc(curTrack.title)}</span>
        <span class="lk2-badge lk2-badge-muted">${state.soundPlaying ? "正在发声（仅单轨）" : "默认静音 · 点击下方试听"}</span>
      </div>
      <div class="lk2-sound-overlay">
        <div class="lk2-sound-now">
          <strong>${esc(curTrack.id)} · ${esc(curTrack.title)}</strong>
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
        <label class="lk2-check-inline">
          <input type="checkbox" data-snd="norm"${state.soundLoudnessMatch ? " checked" : ""}>
          <span>响度匹配试听</span>
        </label>
        <select class="lk2-select" data-snd="video" aria-label="搭配参考画面">
          ${lab.videoOptions.map((vo) => `<option value="${esc(vo.id)}"${vo.id === curVideo.id ? " selected" : ""}>${esc(vo.label)}</option>`).join("")}
        </select>
      </div>
    </div>
    <div class="lk2-sound-tracks" role="group" aria-label="同画面切换音轨">
      ${lab.tracks
        .map(
          (t) => `
          <button type="button" class="lk2-track-btn" data-snd-track="${esc(t.id)}" aria-pressed="${t.id === curTrack.id}">
            <strong>${esc(t.id)} · ${esc(t.title)}</strong>
            <small>${t.duration.toFixed(1)}s · ${esc(t.note)}</small>
          </button>`
        )
        .join("")}
    </div>
    <p class="lk2-meta-text" style="margin-top:6px;">提示：切换音轨会保留当前播放时间点（按目标轨时长取模），并立刻停止旧轨，始终只听一路声音。</p>
  `;

  const audio = host.querySelector("#lk2-active-audio");
  const toggleBtn = host.querySelector("[data-snd=toggle]");
  const scrub = host.querySelector("[data-snd=scrub]");
  const timeEl = host.querySelector("[data-snd=time]");
  const badgeMuted = host.querySelector(".lk2-badge-muted");

  const applyVolume = (tr) => {
    audio.volume = state.soundLoudnessMatch ? tr.normGain : 1.0;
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
    toast(state.soundLoudnessMatch ? "已开启响度匹配试听（均衡各轨音量）" : "已恢复原始音量");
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
  if (profile.mediaKind === "sound_design" && profile.soundLab) {
    renderSoundStage(host, store, toast);
    return;
  }

  const item = store.getViewingCase();
  // 纯文字手法结构板（绝不放置假播放器）
  if (!item || profile.mediaKind === "text_craft") {
    const ts = profile.textStructure || { plain: profile.definition, steps: [], detail: [] };
    host.innerHTML = `
      <div class="lk2-text-board">
        <div class="lk2-tb-head">
          <span class="lk2-tag">纯结构 / 叙事手法 · 无须示例视频</span>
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
        <p class="lk2-meta-text">本条暂无配套视频或图片；右侧可直接查看适用场景、复制通用指令或带入项目。</p>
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

  // 视频 / 实时沙箱舞台
  const isIframe = state.stageMode === "live_iframe" && item.stageUrl;
  const activeSeg = item.segments?.find((s) => s.id === state.activeSegmentId) || null;
  const isPortrait = state.viewingAspect === "9:16";

  if (isIframe) {
    const q = new URLSearchParams({ aspect: state.viewingAspect });
    const extraParams = {};
    if (profile.mediaKind === "motion_text" && state.textLabValues) {
      Object.assign(extraParams, state.textLabValues);
    }
    if (profile.mediaKind === "transition") {
      extraParams.dir = state.transLabDir;
      extraParams.power = state.transLabPower;
    }
    if (Object.keys(extraParams).length) q.set("params", JSON.stringify(extraParams));
    const iframeSrc = `${item.stageUrl}?${q}`;
    host.innerHTML = `
      <div class="lk2-stage-frame ${isPortrait ? "is-portrait" : ""}">
        <div class="lk2-iframe-wrap ${isPortrait ? "is-9-16" : ""}">
          <iframe src="${esc(iframeSrc)}" sandbox="allow-scripts" title="${esc(item.title)} 实时试演"></iframe>
        </div>
        <div class="lk2-stage-badges">
          <span class="lk2-badge">实时沙箱：${esc(item.title)}</span>
          <span class="lk2-badge lk2-badge-muted">${esc(state.viewingAspect)}</span>
        </div>
      </div>
      <div class="lk2-stage-controls">
        <div class="lk2-ctrl-left">
          <button type="button" class="lk2-btn lk2-btn-sm" data-st="to-video">切回流畅视频</button>
          <div class="lk2-seg-group" role="group" aria-label="画幅切换">
            ${(item.availableAspects || ["16:9"])
              .map((a) => `<button type="button" class="lk2-seg-btn" data-aspect="${a}" aria-pressed="${a === state.viewingAspect}">${a}</button>`)
              .join("")}
          </div>
        </div>
        <span class="lk2-meta-text">参数实时注入 ${esc(item.stageUrl)}</span>
      </div>
    `;
    // 驱动工作台沙箱页外部时钟：按 1920×1080/1080×1920 逻辑尺寸等比缩放，并在 ready 后循环发送 seek
    const iframe = host.querySelector("iframe");
    const wrap = host.querySelector(".lk2-iframe-wrap");
    const dur = item.duration || 10;
    const [lw, lh] = isPortrait ? [1080, 1920] : state.viewingAspect === "1:1" ? [1080, 1080] : [1920, 1080];
    if (iframe && wrap) {
      iframe.style.position = "absolute";
      iframe.style.left = "0";
      iframe.style.top = "0";
      iframe.style.width = `${lw}px`;
      iframe.style.height = `${lh}px`;
      iframe.style.transformOrigin = "0 0";
      wrap.style.position = "relative";
      wrap.style.overflow = "hidden";
      const fit = () => {
        const w = wrap.clientWidth || 1;
        iframe.style.transform = `scale(${w / lw})`;
      };
      fit();
      const ro = new ResizeObserver(fit);
      ro.observe(wrap);
      let raf = 0;
      let startTs = 0;
      let alive = true;
      const onMsg = (e) => {
        if (!alive || e.source !== iframe.contentWindow) return;
        if (e.data?.avs === "ready") {
          startTs = performance.now() - 800; // 从 0.8s 处开始直接呈现清晰文字/画面
          const tick = (now) => {
            if (!alive || !iframe.isConnected) return;
            const t = ((now - startTs) / 1000) % dur;
            iframe.contentWindow?.postMessage({ avs: "seek", t }, "*");
            if (!prefersReduced()) raf = requestAnimationFrame(tick);
          };
          iframe.contentWindow?.postMessage({ avs: "seek", t: 0.8 }, "*");
          if (!prefersReduced()) raf = requestAnimationFrame(tick);
        }
      };
      window.addEventListener("message", onMsg);
      host.__lk2StageStop = () => {
        alive = false;
        cancelAnimationFrame(raf);
        ro.disconnect();
        window.removeEventListener("message", onMsg);
      };
    }
  } else {
    host.innerHTML = `
      <div class="lk2-stage-frame">
        <video class="lk2-video" src="${esc(item.videoUrl)}" poster="${esc(item.posterUrl || "")}" muted playsinline ${state.segmentLoop ? "" : "loop"} ${prefersReduced() ? "" : "autoplay"} preload="metadata"></video>
        <div class="lk2-stage-badges">
          <span class="lk2-badge">正在看：${esc(item.title)}</span>
          <span class="lk2-badge lk2-badge-muted">${esc(item.durationLabel || "")} · 静音默认</span>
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
          ${item.stageUrl ? `<button type="button" class="lk2-ctrl-btn" data-st="to-live">实时沙箱</button>` : ""}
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
    state.stageMode = "live_iframe";
    renderV2PrimaryStage(host, store, toast);
  });
  host.querySelector("[data-st=to-video]")?.addEventListener("click", () => {
    state.stageMode = "video";
    renderV2PrimaryStage(host, store, toast);
  });
  host.querySelectorAll("[data-aspect]").forEach((b) =>
    b.addEventListener("click", () => {
      state.viewingAspect = b.dataset.aspect;
      renderV2PrimaryStage(host, store, toast);
    })
  );

  // 追加动态文字专属「中文试排面板」（PRD T13）
  if (profile.mediaKind === "motion_text" && profile.textLab) {
    renderTextLabPanel(host, store, toast);
  }
  // 追加转场专属「过渡区间精调」（PRD T14）
  if (profile.mediaKind === "transition" && profile.transitionLab) {
    renderTransitionLabPanel(host, store, toast);
  }
}

function renderTextLabPanel(host, store, toast) {
  const { state, profile } = store;
  const lab = profile.textLab;
  const key = lab.paramKey || "beat1";
  const curVal = state.textLabValues?.[key] || "";
  const isOverflow = curVal.length > lab.maxRecommended;
  const wrap = document.createElement("div");
  wrap.className = "lk2-lab-box";
  wrap.innerHTML = `
    <div class="lk2-lab-head">
      <strong>中文文案实时试排</strong>
      <div class="lk2-seg-group" role="group" aria-label="文案预设">
        ${lab.presets
          .map((pr) => `<button type="button" class="lk2-seg-btn" data-tl-preset="${pr.id}" aria-pressed="${pr.id === state.textLabPresetId}">${esc(pr.label)}</button>`)
          .join("")}
      </div>
    </div>
    <div class="lk2-lab-row">
      <input type="text" class="lk2-input" id="lk2-tl-input" value="${esc(curVal)}" aria-label="试排文案" placeholder="输入短标题、长中文或中英混排">
      <button type="button" class="lk2-btn lk2-btn-primary lk2-btn-sm" data-tl-apply>更新画面并重播</button>
    </div>
    ${
      isOverflow
        ? `<div class="lk2-warn-line" role="alert">当前共 ${curVal.length} 字（超过单句上限 ${lab.maxRecommended} 字）：为避免画面截断或报错，请精简后再渲染，或点「精简试排」用前 ${lab.maxRecommended} 字预览（原文保留不丢失）。
            <button type="button" class="lk2-link" data-tl-fit style="margin-left:8px;">按 ${lab.maxRecommended} 字精简试排</button></div>`
        : `<p class="lk2-meta-text">当前 ${curVal.length} 字（符合单句上限 ${lab.maxRecommended} 字）。点击「更新画面并重播」将在沙箱中实时渲染。</p>`
    }
  `;
  host.append(wrap);

  wrap.querySelectorAll("[data-tl-preset]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const pr = lab.presets.find((p) => p.id === btn.dataset.tlPreset);
      if (!pr) return;
      state.textLabPresetId = pr.id;
      state.textLabValues = { ...pr.values };
      renderV2PrimaryStage(host, store, toast);
    })
  );
  wrap.querySelector("[data-tl-fit]")?.addEventListener("click", () => {
    const src = wrap.querySelector("#lk2-tl-input").value.trim() || curVal;
    const fitted = src.slice(0, lab.maxRecommended);
    state.textLabValues = { ...(state.textLabValues || {}), [key]: fitted };
    if (key === "beat1") Object.assign(state.textLabValues, { beat2: "再拉近客户", beat3: "推掉旧流程", beat4: "挤出新时间", close: "先精简重点动词" });
    state.stageMode = "live_iframe";
    renderV2PrimaryStage(host, store, toast);
    toast(`已用精简版「${fitted}」刷新实时沙箱`);
  });
  wrap.querySelector("[data-tl-apply]")?.addEventListener("click", () => {
    const val = wrap.querySelector("#lk2-tl-input").value.trim();
    if (!val) return;
    if (val.length > lab.maxRecommended) {
      state.textLabValues = { ...(state.textLabValues || {}), [key]: val };
      renderV2PrimaryStage(host, store, toast);
      toast(`「${val.slice(0, 8)}…」共 ${val.length} 字，超出本模板单句上限 ${lab.maxRecommended} 字，请先精简再渲染`, true);
      return;
    }
    const base = state.textLabValues || {};
    state.textLabValues = key === "beat1"
      ? {
          beat1: val,
          beat2: (base.beat2 || "再拉近客户").slice(0, 8),
          beat3: (base.beat3 || "推掉旧流程").slice(0, 8),
          beat4: (base.beat4 || "挤出新时间").slice(0, 8),
          close: (base.close || "方案都是动词").slice(0, 12),
        }
      : { ...base, [key]: val };
    state.stageMode = "live_iframe";
    renderV2PrimaryStage(host, store, toast);
    toast("已用新中文文案刷新实时沙箱并重播");
  });
}

function renderTransitionLabPanel(host, store, toast) {
  const { state, profile } = store;
  const lab = profile.transitionLab;
  const wrap = document.createElement("div");
  wrap.className = "lk2-lab-box";
  wrap.innerHTML = `
    <div class="lk2-lab-head">
      <strong>转场三段结构与过渡精调（T14）</strong>
      <button type="button" class="lk2-btn lk2-btn-sm ${state.segmentLoop && state.activeSegmentId === "tr2" ? "lk2-btn-primary" : ""}" data-tr-loop-mid>
        ${state.segmentLoop && state.activeSegmentId === "tr2" ? "正在循环过渡区间（1.3–3.7s）" : "单独循环过渡区间（1.3–3.7s）"}
      </button>
    </div>
    <div class="lk2-tr-steps">
      <div class="lk2-tr-step"><span>前镜头</span><strong class="mono">${lab.beforeSeg.start}–${lab.beforeSeg.end}s</strong><small>${esc(lab.beforeSeg.label)}</small></div>
      <div class="lk2-tr-step is-mid"><span>过渡核心</span><strong class="mono">${lab.transSeg.start}–${lab.transSeg.end}s</strong><small>${esc(lab.transSeg.label)}</small></div>
      <div class="lk2-tr-step"><span>后镜头</span><strong class="mono">${lab.afterSeg.start}–${lab.afterSeg.end}s</strong><small>${esc(lab.afterSeg.label)}</small></div>
    </div>
    <div class="lk2-lab-row">
      <label class="lk2-inline-label">方向
        <select class="lk2-select" data-tr-dir>${lab.directions.map((d) => `<option value="${d.value}"${d.value === state.transLabDir ? " selected" : ""}>${esc(d.label)}</option>`).join("")}</select>
      </label>
      <label class="lk2-inline-label">扭曲强度
        <select class="lk2-select" data-tr-pow>${lab.powers.map((p) => `<option value="${p.value}"${Number(p.value) === Number(state.transLabPower) ? " selected" : ""}>${esc(p.label)}</option>`).join("")}</select>
      </label>
      <button type="button" class="lk2-btn lk2-btn-sm" data-tr-apply>应用到实时沙箱</button>
    </div>
  `;
  host.append(wrap);

  wrap.querySelector("[data-tr-loop-mid]")?.addEventListener("click", () => {
    const active = state.segmentLoop && state.activeSegmentId === "tr2";
    state.stageMode = "video";
    state.activeSegmentId = active ? null : "tr2";
    state.segmentLoop = !active;
    renderV2PrimaryStage(host, store, toast);
  });
  wrap.querySelector("[data-tr-apply]")?.addEventListener("click", () => {
    state.transLabDir = wrap.querySelector("[data-tr-dir]").value;
    state.transLabPower = Number(wrap.querySelector("[data-tr-pow]").value);
    state.stageMode = "live_iframe";
    renderV2PrimaryStage(host, store, toast);
    toast("已按新方向与扭曲强度刷新转场沙箱");
  });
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
          <span class="lk2-cmp-tag">${tag} · ${esc(item.styleId)} · ${esc(item.shortTitle || item.title)}</span>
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
            <span class="lk2-meta-text">独立原速播放（不强行变速、不伪造逐帧同步）</span>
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
