/** 详情页的画面区：样片、图片、前后对照、前后镜头、声音、纯文字，以及并排比较。 */

import { esc } from "./look-api.js";
import { paramPanel } from "./look-params.js";
import { lookStage, transport } from "./look-stage.js";
import { player, hush } from "./look-views/kit.js";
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
  if (profile.mode === "sound" && profile.soundLab) { host.__lk2StageStop = VIEWS.T09.mount(host, { profile, state, toast }); return; }
  if (type === "T09" && profile.soundLab) { host.__lk2StageStop = VIEWS.T09.mount(host, { profile, state, toast }); return; }
  if (type === "T10" && profile.story) { host.__lk2StageStop = VIEWS.T10.mount(host, { profile }); return; }
  if (profile.mode === "text" || !item) return textStage(host, profile);
  if (item.mediaType === "before_after") return pairStage(host, item);
  if (item.mediaType === "image") return imageStage(host, item);
  if (item.mediaType === "film") return filmStage(host, item);

  const own = Boolean(item.stageUrl && item.styleId === profile.id && (item.sample || store.live)?.params?.length), live = own ? item.sample || store.live : null;
  const base = {
    src: item.videoUrl, poster: item.posterUrl, label: item.title, badge: item.sourceLabel, duration: item.duration, segments: item.segments, at: state.at?.[item.id], range: o.seg,
    right: own ? `<button type="button" class="lk2-ctrl-btn" data-st="to-live">${o.view?.try || "换成我的内容"}</button>` : "",
    onTime: (t) => { (state.at ||= {})[item.id] = t; }, onRange: o.onRange,
  };
  const one = VIEWS[type === "T04" || item.mediaType === "ab_video" ? "T04" : type];
  if (one?.ready?.(item, profile, live) && (type === "T04" || state.stageMode !== "live")) { host.__lk2StageStop = one.mount(host, { item, profile, state, live, base, toast, redraw }); }
  else if (live && state.stageMode === "live") return renderLive(host, store, toast, item, redraw, type);
  else { const p = player(host, base); host.__lk2StageStop = () => p.destroy(); }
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

/** 同一张底图处理前后：拖着看、并排看，或只看一边。 */
function pairStage(host, item) {
  const show = (m) => {
    const drag = m === "drag", side = m === "side";
    host.innerHTML = `
      ${drag ? `<div class="lk2-slider-stage is-hero" style="--split:50%">
        <img class="lk2-slider-base" src="${esc(item.afterUrl)}" alt="${esc(item.afterLabel)}">
        <div class="lk2-slider-top"><img src="${esc(item.beforeUrl)}" alt="${esc(item.beforeLabel)}"></div>
        <div class="lk2-slider-divider" aria-hidden="true"><span>↔</span></div>
        <div class="lk2-slider-tag is-left">${esc(item.beforeLabel)}</div>
        <div class="lk2-slider-tag is-right">${esc(item.afterLabel)}</div>
        <input type="range" class="lk2-slider-input" min="0" max="100" value="50" aria-label="拖动分界线，对比处理前后">
      </div>` : `<div class="lk2-cmp-grid${side ? "" : " is-one"}">${[["before", item.beforeUrl, item.beforeLabel], ["after", item.afterUrl, item.afterLabel]].filter(([k]) => side || k === m).map(([, u, n]) => `<figure class="lk2-cmp-pane"><div class="lk2-cmp-media"><button type="button" class="lk2-img-zoom-btn" data-big="${esc(u)}" data-alt="${esc(n)}"><img src="${esc(u)}" alt="${esc(n)}"></button><span class="lk2-cmp-tag">${esc(n)}</span></div></figure>`).join("")}</div>`}
      <div class="lk2-stage-controls"><div class="lk2-seg-group" role="group" aria-label="怎么比">${[["drag", "拖着比"], ["side", "并排"], ["before", "只看原来"], ["after", "只看结果"]].map(([k, n]) => `<button type="button" class="lk2-seg-btn" data-pair="${k}" aria-pressed="${k === m}">${n}</button>`).join("")}</div>
        <span class="lk2-meta-text">同一张底图，只有处理不同</span></div>`;
    host.querySelector(".lk2-slider-input")?.addEventListener("input", (e) => host.querySelector(".lk2-slider-stage").style.setProperty("--split", `${e.target.value}%`));
    host.querySelectorAll("[data-pair]").forEach((b) => b.addEventListener("click", () => { show(b.dataset.pair); host.querySelector(`[data-pair=${b.dataset.pair}]`).focus({ preventScroll: true }); }));
    host.querySelectorAll("[data-big]").forEach((b) => b.addEventListener("click", () => openZoomDialog(b.dataset.big, b.dataset.alt, `${item.title} · ${b.dataset.alt}`)));
  };
  show("drag");
}

function imageStage(host, item) {
  host.innerHTML = `
      <div class="lk2-stage-frame">
        <button type="button" class="lk2-img-zoom-btn" data-zoom aria-label="放大看 ${esc(item.title)}"><img src="${esc(item.imageUrl)}" alt="${esc(item.title)}"></button>
        <div class="lk2-stage-badges"><span class="lk2-badge lk2-badge-muted">${esc(item.sourceLabel)}</span></div>
      </div>
      <div class="lk2-stage-controls"><span class="lk2-meta-text">点画面放大看细节</span><button type="button" class="lk2-ctrl-btn" data-zoom>放大看</button></div>`;
  host.querySelectorAll("[data-zoom]").forEach((b) => b.addEventListener("click", () => openZoomDialog(item.imageUrl, item.title, `${item.title} · ${item.sourceLabel}`)));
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
function renderLive(host, store, toast, item, redraw, type) {
  const { state, profile } = store, live = item.sample || store.live, main = !item.sample;
  // 同一条的第二个样片有自己的可调项，只用来看；写进作品的始终是第一个的设置
  const mine = main ? state : (state.other ||= {});
  const aspects = item.availableAspects;
  if (!aspects.includes(state.viewingAspect)) state.viewingAspect = aspects[0];
  host.innerHTML = `
    <div class="lk2-live">
      <div class="lk2-live-stage"><div data-live></div><div class="lk-transport" data-bar></div></div>
      <div class="lk2-live-side">
        <div class="lk2-lab-head"><strong>${type === "T03" ? "改参数试试" : "换成我的内容"}</strong><button type="button" class="lk2-link" data-st="to-video">看原样片</button></div>
        ${type === "T03" ? `<p class="lk2-meta-text">这里改的是动作本身。画面下方的倍速只影响你看的快慢</p>` : ""}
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
  $("[data-st=to-video]").addEventListener("click", () => { state.stageMode = "video"; redraw(); });
  host.querySelectorAll("[data-aspect]").forEach((b) => b.addEventListener("click", () => {
    state.viewingAspect = b.dataset.aspect;
    host.querySelectorAll("[data-aspect]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    stage.update({ aspect: state.viewingAspect });
  }));
}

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

  scrub.addEventListener("pointerdown", () => { scrubbing = true; });
  scrub.addEventListener("pointerup", () => { scrubbing = false; });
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
  };
  paintTime();
  if (!vA.paused) raf = requestAnimationFrame(tick);
}
