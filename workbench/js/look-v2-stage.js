/** 详情页的画面区：样片、图片、前后对照、前后镜头、声音、纯文字，以及并排比较。 */

import { esc } from "./look-api.js";
import { player, hush } from "./look-views/kit.js";
import { mountLive } from "./look-views/template.js";
import { VIEWS } from "./look-views/index.js";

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

/** 主画面。o: {view, seg, redraw, onRange}。看法有自己的画面且素材够，就用它；不够就用普通画面。 */
export function renderV2PrimaryStage(host, store, toast, o = {}) {
  stopAllMedia(host);
  const { state, profile } = store, item = store.getViewingCase(), type = o.view?.type || "", redraw = o.redraw || (() => renderV2PrimaryStage(host, store, toast, o));
  const hasViewLack = Boolean(o.view?.lack);
  const sampleCandidate = item && item.styleId === profile.id ? (item.sample || store.live) : null;
  if (profile.mode === "sound" && profile.soundLab) { host.__lk2StageStop = VIEWS.T09.mount(host, { profile, state, toast }); return; }
  if (type === "T09" && profile.soundLab) { host.__lk2StageStop = VIEWS.T09.mount(host, { profile, state, toast }); return; }
  if (type === "T10" && profile.story) { host.__lk2StageStop = VIEWS.T10.mount(host, { profile }); return; }
  if (type === "T12" && profile?.recipeProof && !(state.stageMode === "live" && VIEWS.T12.ready(item, profile, sampleCandidate))) {
    host.__lk2StageStop = VIEWS.T12.mountRecipe(host, { profile, toast, onZoom: openZoomDialog });
    return;
  }
  if (type === "T02" && VIEWS.T02.ready(item, profile)) {
    const stop = VIEWS.T02.mount(host, { item, profile });
    state.t05Note = "";
    const syncT02 = () => {
      const m = host.querySelector('[data-ly-mode][aria-pressed="true"]')?.textContent?.trim() || "";
      const isLong = host.querySelector('[data-ly-opt="long"][aria-pressed="true"]');
      state.t02Mode = m ? `${m}${isLong ? "（长中文）" : ""}` : "";
    };
    const onT02Click = () => queueMicrotask(syncT02);
    syncT02();
    host.addEventListener("click", onT02Click);
    host.__lk2StageStop = () => { host.removeEventListener("click", onT02Click); stop?.(); };
    return;
  }
  if (type !== "T02") state.t02Mode = "";
  if (profile.mode === "text" || !item) { state.t05Note = ""; return textStage(host, profile); }
  if (item.mediaType === "before_after" || (type === "T05" && item.mediaType === "image")) {
    const stop = VIEWS.T05.mount(host, { item, profile, onZoom: openZoomDialog, hasViewLack });
    const syncT05 = () => {
      const zone = host.querySelector('[data-gr-zone][aria-pressed="true"]')?.textContent?.trim() || "";
      const summary = host.querySelector(".lk2-gr-summary")?.textContent?.trim() || "";
      state.t05Note = zone || (summary ? summary.slice(0, 60) : "");
    };
    const onT05Click = () => queueMicrotask(syncT05);
    syncT05();
    host.addEventListener("click", onT05Click);
    host.__lk2StageStop = () => { host.removeEventListener("click", onT05Click); stop?.(); };
    return;
  }
  state.t05Note = "";
  if (type === "T11" && sampleCandidate?.interactive) {
    host.__lk2StageStop = VIEWS.T11.mount(host, { item, profile, state, live: sampleCandidate, base: { src: item.videoUrl, poster: item.posterUrl, label: item.title, badge: item.sourceLabel, duration: item.duration, segments: item.segments }, toast, redraw, hasViewLack });
    return;
  }
  if (item.mediaType === "html_demo") {
    htmlDemoStage(host, item);
    return;
  }
  if (item.mediaType === "image") {
    imageStage(host, item);
    if (type === "T02") host.insertAdjacentHTML("beforeend", `<p class="lk2-lack">当前条目暂无版式对照排法，暂展示普通画面。</p>`);
    return;
  }
  if (item.mediaType === "film") return filmStage(host, item);

  const own = Boolean(item.stageUrl && sampleCandidate?.params?.length), live = own ? sampleCandidate : null;
  const liveForView = live || (sampleCandidate?.interactive ? sampleCandidate : null);
  const base = {
    src: item.videoUrl, poster: item.posterUrl, label: item.title, badge: item.sourceLabel, duration: item.duration, segments: item.segments, at: state.at?.[item.id], range: o.seg,
    right: own ? `<button type="button" class="lk2-ctrl-btn" data-st="to-live">${o.view?.try || "换成我的内容"}</button>` : "",
    onTime: (t) => { (state.at ||= {})[item.id] = t; }, onRange: o.onRange,
  };
  const one = VIEWS[type === "T04" || item.mediaType === "ab_video" ? "T04" : type];
  if (type === "T12" && state.stageMode === "live" && VIEWS.T12.ready(item, profile, sampleCandidate)) {
    host.__lk2StageStop = VIEWS.T12.mount(host, { store, item, profile, state, live: sampleCandidate, base, toast, redraw });
    return;
  }
  if (type !== "T05" && type !== "T12" && one?.ready?.(item, profile, liveForView) && (type === "T04" || state.stageMode !== "live")) {
    host.__lk2StageStop = one.mount(host, { item, profile, state, live: liveForView, base, toast, redraw, onZoom: openZoomDialog, hasViewLack });
  } else if (live && state.stageMode === "live") {
    host.__lk2StageStop = mountLive(host, { store, toast, item, redraw, type });
    return;
  } else {
    const p = player(host, base);
    host.__lk2StageStop = () => p.destroy();
  }
  if (type === "T02") host.insertAdjacentHTML("beforeend", `<p class="lk2-lack">当前条目暂无版式对照排法，暂展示普通画面。</p>`);
  host.querySelector("[data-st=to-live]")?.addEventListener("click", () => {
    state.stageMode = "live"; redraw();
    document.querySelector(".lk-params :is(input,textarea,select)")?.focus({ preventScroll: true });
  });
}

function textStage(host, profile) {
  const t = profile.text || { plain: "", steps: [], detail: [] };
  host.innerHTML = `
      <div class="lk2-textstage">
        ${t.plain ? `<p class="lk2-ts-plain">${esc(t.plain)}</p>` : ""}
        ${t.steps?.length ? `<ol>${t.steps.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>` : ""}
        ${t.detail?.length ? `<dl>${t.detail.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : ""}
      </div>`;
}

function htmlDemoStage(host, item) {
  host.innerHTML = `
    <div class="lk2-bezel">
      <div class="lk2-stage-frame lk2-html-demo-frame-wrap">
        <iframe class="lk2-html-demo-frame" src="${esc(item.htmlUrl)}" title="${esc(item.title)}" sandbox="allow-scripts" loading="lazy"></iframe>
      </div>
      <div class="lk2-stage-controls"><span class="lk2-meta-text">互动 HTML 示范 · ${esc(item.sourceLabel)} · 离线单文件可交互</span><a class="lk2-ctrl-btn" href="${esc(item.htmlUrl)}" target="_blank" rel="noopener">新窗口打开</a></div>
    </div>`;
}

function imageStage(host, item) {
  host.innerHTML = `
    <div class="lk2-bezel">
      <div class="lk2-stage-frame">
        <button type="button" class="lk2-img-zoom-btn" data-zoom aria-label="放大看 ${esc(item.title)}"><img src="${esc(item.imageUrl)}" alt="${esc(item.title)}"></button>
        <div class="lk2-stage-badges"><span class="lk2-badge lk2-badge-muted">${esc(item.sourceLabel)}</span></div>
      </div>
      <div class="lk2-stage-controls"><span class="lk2-meta-text">点击画面放大查看细节 · ${esc(item.sourceLabel)}</span><button type="button" class="lk2-ctrl-btn" data-zoom>放大看</button></div>
    </div>`;
  host.querySelectorAll("[data-zoom]").forEach((b) => b.addEventListener("click", () => openZoomDialog(item.imageUrl, item.title, `${item.title} · ${item.sourceLabel}`)));
}

/** 真实作品：点了才加载官方播放器，直接从那几秒开始。不下载，也不存副本。 */
function filmStage(host, item) {
  const siteName = { bilibili: "哔哩哔哩", youtube: "YouTube", vimeo: "Vimeo", tiktok: "TikTok", douyin: "抖音", x: "X" }[item.player?.site] || "原网站";
  const hasEmbed = Boolean(item.player?.src);
  const noSeek = item.player?.seek === false;
  const fromAt = clock(item.from);
  const rangeTxt = `${fromAt} 到 ${clock(item.to)}`;
  const btnTitle = hasEmbed ? "播放这一段" : "去原网站看这一段";
  const btnSub = !hasEmbed
    ? `${rangeTxt} · 暂不支持站内嵌入播放，打开原网站后请手动拖到 ${fromAt}`
    : noSeek
      ? `${rangeTxt} · 画面由${siteName}提供，该平台不支持直接跳秒，打开后请手动拖到 ${fromAt}`
      : `${rangeTxt} · 画面由${siteName}提供，点了才连接`;
  const ctrlNote = noSeek
    ? `该平台不支持直接跳秒，打开后请手动拖到 ${fromAt}${item.storyNote ? ` · ${item.storyNote}` : ""}`
    : !hasEmbed
      ? `需在原网站观看，请手动拖到 ${fromAt}${item.storyNote ? ` · ${item.storyNote}` : ""}`
      : item.storyNote || "";
  host.innerHTML = `
    <div class="lk2-bezel">
      <div class="lk2-stage-frame lk2-film" data-film>
        <button type="button" class="lk2-film-go"><strong>${esc(btnTitle)}</strong><span>${esc(btnSub)}</span></button>
      </div>
      <div class="lk2-stage-controls"><span class="lk2-meta-text">${esc(ctrlNote)}</span><a class="lk2-link" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">去原网站看</a></div>
    </div>`;
  const go = host.querySelector(".lk2-film-go");
  go.addEventListener("click", () => {
    if (!hasEmbed) return window.open(item.url, "_blank", "noopener,noreferrer");
    const f = document.createElement("iframe");
    Object.assign(f, { src: item.player.src, title: item.title, allowFullscreen: true, referrerPolicy: "strict-origin-when-cross-origin" });
    f.allow = "autoplay; fullscreen; encrypted-media";
    host.querySelector("[data-film]").replaceChildren(f);
    f.focus();
  });
}
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** 严格解析有限数字（排除布尔与空串） */
const toFinite = (x) => {
  if (typeof x === "boolean" || x === null || x === undefined || x === "") return null;
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
};
const isVidCase = (it) => Boolean(it && (it.mediaType === "live_video" || it.mediaType === "video"));
const clampTo = (t, dur) => (dur > 0 ? Math.min(Math.max(0, t), dur) : Math.max(0, t));

/** 渲染双栏对照舞台（锚点/同时间轴同步或独立原速播放，音频单路保位） */
export function renderV2CompareStage(host, { itemA, itemB, aligned, viewMode, sliderPos, syncMode, anchors, onSliderChange }) {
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

  const bothVideos = isVidCase(itemA) && isVidCase(itemB);
  const rawA = toFinite(anchors?.a);
  const rawB = toFinite(anchors?.b);
  const hasAnchors = rawA !== null && rawB !== null && rawA >= 0 && rawB >= 0;
  const initDurA = toFinite(itemA.duration) || 0;
  const initDurB = toFinite(itemB.duration) || 0;
  const diffLen = initDurA > 0 && initDurB > 0 && Math.abs(initDurA - initDurB) > 0.5;

  let mode = "independent";
  let anchorA = 0;
  let anchorB = 0;
  if (bothVideos) {
    if (syncMode === "anchor" && hasAnchors) {
      mode = "anchor";
      anchorA = rawA;
      anchorB = rawB;
    } else if (syncMode === "same_timeline") {
      if (hasAnchors) {
        mode = "anchor";
        anchorA = rawA;
        anchorB = rawB;
      } else if (!diffLen) {
        mode = "same_timeline";
      }
    } else if (syncMode === "same_start") {
      mode = "same_start";
    }
  }
  const synced = mode === "anchor" || mode === "same_timeline";

  const pane = (item, tag) => {
    const isVid = isVidCase(item);
    return `
      <figure class="lk2-cmp-pane">
        <div class="lk2-cmp-media">
          ${
            isVid
              ? `<video data-cmp-side="${tag.toLowerCase()}" src="${esc(item.videoUrl)}" poster="${esc(item.posterUrl || "")}" muted ${synced ? "" : "loop"} playsinline ${prefersReduced() ? "" : "autoplay"} controls aria-label="${esc(item.title)}"></video>`
              : `<button type="button" class="lk2-img-zoom-btn" data-z-src="${esc(item.imageUrl)}" data-z-alt="${esc(item.title)}"><img src="${esc(item.imageUrl)}" alt="${esc(item.title)}"></button>`
          }
          <span class="lk2-cmp-tag">${tag} · ${esc(item.shortTitle || item.title)}</span>
        </div>
        <figcaption class="lk2-cmp-cap"><strong>${esc(item.title)}</strong><span>${esc(item.durationLabel || item.sourceLabel)}</span></figcaption>
      </figure>
    `;
  };

  const audioGroupHtml = `
    <div class="lk2-seg-group lk2-cmp-audio" role="group" aria-label="监听音频">
      <button type="button" class="lk2-seg-btn" data-audio="a" aria-pressed="false">听 A</button>
      <button type="button" class="lk2-seg-btn" data-audio="b" aria-pressed="false">听 B</button>
      <button type="button" class="lk2-seg-btn" data-audio="mute" aria-pressed="true">静音</button>
    </div>`;

  const modeLabel =
    mode === "anchor"
      ? `锚点同步（A ${anchorA.toFixed(1)}s ↔ B ${anchorB.toFixed(1)}s）· 原速 1.0×`
      : mode === "same_timeline"
        ? "同时间轴同步 · 原速 1.0×"
        : mode === "same_start"
          ? "同起点独立播放 · 各按原速 1.0×"
          : "独立播放 · 各按原速 1.0×";

  host.innerHTML = `
    <div class="lk2-cmp-grid">${pane(itemA, "A")}${pane(itemB, "B")}</div>
    ${
      bothVideos
        ? synced
          ? `<div class="lk2-cmp-vidbar is-synced" data-sync-mode="${esc(mode)}">
              <div class="lk2-cmp-sync">
                <button type="button" class="lk2-btn lk2-btn-sm" data-cv="toggle-sync">播放</button>
                <button type="button" class="lk2-btn lk2-btn-sm" data-cv="from-anchor">从锚点开始</button>
                <input type="range" class="lk2-cmp-scrub" data-cv="sync-scrub" min="0" max="${initDurA || 10}" step="0.01" value="0" aria-label="同步进度条">
                <span class="lk2-cmp-time mono" data-cv="sync-time">A 0.0 / B 0.0</span>
              </div>
              <div class="lk2-btn-row lk2-cmp-right">
                <span class="lk2-cmp-mode-badge">${esc(modeLabel)}</span>
                ${audioGroupHtml}
              </div>
            </div>`
          : `<div class="lk2-cmp-vidbar" data-sync-mode="${esc(mode)}">
              <span class="lk2-cmp-mode-badge">${esc(modeLabel)}</span>
              <div class="lk2-btn-row lk2-cmp-right">
                <button type="button" class="lk2-btn lk2-btn-sm" data-cv="restart">同时从头开始</button>
                <button type="button" class="lk2-btn lk2-btn-sm" data-cv="pause-all">全部暂停</button>
                ${audioGroupHtml}
              </div>
            </div>`
        : ""
    }
  `;

  host.querySelectorAll("[data-z-src]").forEach((b) =>
    b.addEventListener("click", () => openZoomDialog(b.dataset.zSrc, b.dataset.zAlt))
  );
  if (!bothVideos) return;

  const vA = host.querySelector('video[data-cmp-side="a"]');
  const vB = host.querySelector('video[data-cmp-side="b"]');
  if (!vA || !vB) return;
  const vids = [vA, vB];

  // 严守双方 playbackRate === 1.0，绝不强行变速
  vids.forEach((v) => {
    v.playbackRate = 1.0;
    v.addEventListener("ratechange", () => {
      if (v.playbackRate !== 1.0) v.playbackRate = 1.0;
    });
  });

  // 单路音频监听保位：切听不归零、不跳帧、不中断播放
  const audioBtns = [...host.querySelectorAll("[data-audio]")];
  const updateAudioBtns = (active) => {
    audioBtns.forEach((btn) => btn.setAttribute("aria-pressed", btn.dataset.audio === active));
  };
  let audioGuard = false;
  const setAudio = (target) => {
    audioGuard = true;
    try {
      if (target === "a") {
        hush(vA);
        vA.muted = false;
        vB.muted = true;
        updateAudioBtns("a");
      } else if (target === "b") {
        hush(vB);
        vB.muted = false;
        vA.muted = true;
        updateAudioBtns("b");
      } else {
        vA.muted = true;
        vB.muted = true;
        updateAudioBtns("mute");
      }
    } finally {
      audioGuard = false;
    }
  };
  audioBtns.forEach((btn) => btn.addEventListener("click", () => setAudio(btn.dataset.audio)));

  vids.forEach((v) => {
    v.addEventListener("volumechange", () => {
      if (audioGuard) return;
      audioGuard = true;
      try {
        if (!v.muted) {
          hush(v);
          vids.forEach((o) => { if (o !== v) o.muted = true; });
          updateAudioBtns(v === vA ? "a" : "b");
        } else {
          updateAudioBtns(!vA.muted ? "a" : !vB.muted ? "b" : "mute");
        }
      } finally {
        audioGuard = false;
      }
    });
    v.addEventListener("avs-hush", () => {
      if (audioGuard) return;
      updateAudioBtns(!vA.muted ? "a" : !vB.muted ? "b" : "mute");
    });
  });

  if (!synced) {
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
    return;
  }

  // 同步模式（same_timeline / anchor）：按 tB = tA - anchorA + anchorB 并钳位 [0, durationB]
  const durA = () => (Number.isFinite(vA.duration) && vA.duration > 0 ? vA.duration : initDurA);
  const durB = () => (Number.isFinite(vB.duration) && vB.duration > 0 ? vB.duration : initDurB);
  const toggleBtn = host.querySelector("[data-cv=toggle-sync]");
  const scrub = host.querySelector("[data-cv=sync-scrub]");
  const timeEl = host.querySelector("[data-cv=sync-time]");
  let raf = 0;
  let dead = false;
  let scrubbing = false;
  let syncingB = false;

  const paintTime = () => {
    const dA = durA();
    if (dA > 0) scrub.max = String(dA);
    if (!scrubbing) scrub.value = String(vA.currentTime || 0);
    timeEl.textContent = `A ${(vA.currentTime || 0).toFixed(1)} / B ${(vB.currentTime || 0).toFixed(1)}`;
    toggleBtn.textContent = vA.paused ? "播放" : "暂停";
  };

  const alignB = (tA, keepPlayState = true) => {
    const rawTarget = tA - anchorA + anchorB;
    const dB = durB();
    const clamped = clampTo(rawTarget, dB);
    const inRange = rawTarget >= 0 && (dB <= 0 || rawTarget < dB - 0.02);
    syncingB = true;
    try {
      vB.playbackRate = 1.0;
      if (Math.abs((vB.currentTime || 0) - clamped) > 0.03) vB.currentTime = clamped;
      if (keepPlayState) {
        if (!vA.paused && inRange) {
          if (vB.paused) vB.play().catch(() => {});
        } else if (!vB.paused) {
          vB.pause();
        }
      }
    } finally {
      syncingB = false;
    }
  };

  const tick = () => {
    if (dead || !host.isConnected) {
      cancelAnimationFrame(raf);
      return;
    }
    const rawTarget = (vA.currentTime || 0) - anchorA + anchorB;
    const dB = durB();
    const clamped = clampTo(rawTarget, dB);
    const inRange = rawTarget >= 0 && (dB <= 0 || rawTarget < dB - 0.02);
    if (!vA.paused) {
      if (inRange) {
        if (vB.paused) {
          vB.currentTime = clamped;
          vB.play().catch(() => {});
        } else if (Math.abs(vB.currentTime - clamped) > 0.25) {
          vB.currentTime = clamped;
        }
      } else if (!vB.paused) {
        vB.pause();
        vB.currentTime = clamped;
      }
    }
    paintTime();
    if (!vA.paused) raf = requestAnimationFrame(tick);
  };

  const playSync = () => {
    vA.playbackRate = 1.0;
    vB.playbackRate = 1.0;
    if (durA() > 0 && vA.currentTime >= durA() - 0.02) vA.currentTime = 0;
    alignB(vA.currentTime, false);
    const rawTarget = vA.currentTime - anchorA + anchorB;
    const dB = durB();
    vA.play().catch(() => {});
    if (rawTarget >= 0 && (dB <= 0 || rawTarget < dB - 0.02)) vB.play().catch(() => {});
    else vB.pause();
    paintTime();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  };

  const pauseSync = () => {
    vA.pause();
    vB.pause();
    cancelAnimationFrame(raf);
    paintTime();
  };

  toggleBtn.addEventListener("click", () => (vA.paused ? playSync() : pauseSync()));
  host.querySelector("[data-cv=from-anchor]")?.addEventListener("click", () => {
    vA.playbackRate = 1.0;
    vB.playbackRate = 1.0;
    vA.currentTime = clampTo(anchorA, durA());
    vB.currentTime = clampTo(anchorB, durB());
    playSync();
  });

  const endScrub = () => { scrubbing = false; };
  scrub.addEventListener("pointerdown", () => { scrubbing = true; });
  window.addEventListener("pointerup", endScrub);
  window.addEventListener("pointercancel", endScrub);
  window.addEventListener("blur", endScrub);
  scrub.addEventListener("input", () => {
    const tA = clampTo(Number(scrub.value), durA());
    vA.currentTime = tA;
    alignB(tA, true);
    paintTime();
  });

  vA.addEventListener("loadedmetadata", () => {
    alignB(vA.currentTime || 0, true);
    paintTime();
  });
  vB.addEventListener("loadedmetadata", () => {
    alignB(vA.currentTime || 0, true);
    paintTime();
  });
  vA.addEventListener("play", () => {
    alignB(vA.currentTime, true);
    paintTime();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  });
  vA.addEventListener("pause", () => {
    if (!syncingB && !vB.paused) vB.pause();
    paintTime();
  });
  vA.addEventListener("seeked", () => {
    if (!scrubbing) alignB(vA.currentTime, true);
    paintTime();
  });
  vA.addEventListener("ended", () => {
    vB.pause();
    paintTime();
  });

  host.__lk2StageStop = () => {
    dead = true;
    cancelAnimationFrame(raf);
    window.removeEventListener("pointerup", endScrub);
    window.removeEventListener("pointercancel", endScrub);
    window.removeEventListener("blur", endScrub);
  };
  paintTime();
  if (!vA.paused) raf = requestAnimationFrame(tick);
}
