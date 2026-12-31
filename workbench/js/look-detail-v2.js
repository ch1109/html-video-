/** 详情页：先给能判断“我想用这个”的证据，再决定带走什么。先看哪种由后端按条目和真实素材定，缺的照实写。 */

import { looks, esc } from "./look-api.js";
import { openApply, copy } from "./look-apply.js";
import { openLike } from "./look-like.js";
import { buildProfile, findProfileCase } from "./look-v2-profiles.js";
import { createV2Store } from "./look-v2-engine.js";
import { panels } from "./look-v2-panels.js";
import { renderV2PrimaryStage, stopAllMedia } from "./look-v2-stage.js";
import { F01_AXIS_NAMES, F01_AXIS_ORDER } from "./look-atlas.js";

const STRIP = 6; // 首屏缩略条最多放几张，多的收进“全部”
const TRY = ["T03", "T04"]; // 能当场改时，先试再用
const smooth = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

/** 智能收口过长案例短标题，避免在缩略条里截断成残缺病句（如“一个有三个摊位的”）。 */
function compactCaseTitle(c) {
  const raw = String(c?.shortTitle || c?.title || "").trim();
  if (!raw) return "";
  const cleaned = raw
    .replace(/^一个(?:拥有|带有|有)?/, "")
    .replace(/^一座(?:拥有|带有|有)?/, "")
    .replace(/^(?:一张|一段|一组|一款)/, "")
    .replace(/[的之]$/, "")
    .trim();
  const base = cleaned.length >= 2 ? cleaned : raw;
  return base.length > 10 ? `${base.slice(0, 9)}…` : base;
}

export async function detailViewV2(v, id, { fallbackLegacy } = {}) {
  const { body, data, env, ctx } = v;
  const d = await looks.get(id, null, { view: env.view, entry: env.entry });
  if (!body.isConnected || (v.isCurrent && !v.isCurrent())) return;
  looks.act("seen", { id }).then((u) => { data.user = u; }, () => {});

  const profile = buildProfile(d), views = profile.view?.others || [];
  // 换个入口再进来，已经选好的还在；只是看过的不算选
  const kept = (v.memory.picks ||= {});
  const store = createV2Store(profile, d, data.user?.favorites || [], data.dims, kept[id]);
  const { state } = store, toast = (msg, err = false) => ctx.toast(msg, err);
  const box = panels({ ctx, env, body, store, profile, DIMS: data.dims, toast });
  const order = v.memory.order || [], at = order.indexOf(id);
  let view = null, seg = null, all = false;

  const onKeyDown = (e) => {
    if (e.key !== "Escape" || !state.compareOpen) return;
    const modal = document.getElementById("modal-backdrop");
    if ((modal && !modal.hidden) || document.querySelector("dialog[open]")) return;
    e.preventDefault(); store.closeCompare();
  };
  document.addEventListener("keydown", onKeyDown);
  const cleanup = () => { document.removeEventListener("keydown", onKeyDown); stopStage(); stopAllMedia(body); };
  v.cleanups.push(cleanup);
  const stopStage = () => stopAllMedia(body.querySelector("#lk2-primary-stage"));

  /** 网址跟着看法和选段走，刷新、收藏、发给自己都能回到这里 */
  const sync = () => {
    if (!body.isConnected || (v.isCurrent && !v.isCurrent())) return;
    env.sync?.({ id, entry: env.entry, view: view && view.type !== profile.view?.base ? view.type : "", seg: seg ? seg.map((x) => Math.round(x * 100) / 100).join("-") : "" });
  };

  function enter(type, first = false) {
    view = views.find((x) => x.type === type) || profile.view;
    if (!view) return;
    const at = view.at || {}, c = profile.cases.find((x) => x.id === at.case);
    if (c) state.viewingCaseId = c.id;
    else if (["T04", "T07", "T08", "T05"].includes(view.type)) { // 先放最能说明问题的那个画面
      const fit = { T04: (x) => x.mediaType === "ab_video", T07: (x) => x.cut, T08: (x) => x.mediaType === "film", T05: (x) => x.mediaType === "before_after" }[view.type], hit = profile.cases.find(fit);
      if (hit && !(first && view.type === "T08")) state.viewingCaseId = hit.id;
    }
    state.stageMode = view.type === "T12" && ownCase() ? "live" : "video";
    if (view.type === "T12" && ownCase()) state.viewingCaseId = ownCase().id;
    const s = at.seg !== undefined && store.getViewingCase()?.segments?.[at.seg];
    seg = s ? [s.start, s.end] : null;
  }
  const ownCase = () => profile.cases.find((c) => c.stageUrl && c.styleId === profile.id && c.params);

  // ---------------------------------------------------------------- 零件
  // 双图对照优先取效果图（afterUrl），真实外站无图参考以优雅排印书签呈现，告别死黑文字砖
  const pic = (c, alt = "") => {
    const src = c.afterUrl || c.posterUrl || c.imageUrl;
    if (src) return `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy">`;
    return `<span class="lk2-nopic"><small class="lk2-nopic-kicker">外站参考</small><b>${esc(compactCaseTitle(c) || c.by || c.title)}</b></span>`;
  };
  const likeName = () => { const k = store.getViewingCase()?.mediaType; return profile.mode === "sound" ? "我喜欢这个声音" : k === "image" || k === "before_after" ? "我喜欢这个画面" : "我喜欢这几秒"; };
  function like() {
    const c = store.getViewingCase(), film = c?.mediaType === "film", el = body.querySelector(".lk2-video");
    openLike(v, { title: likeName(), ...(film ? { ref: c.media.slice(5), range: [c.from, c.to], name: c.title, url: c.url } : { ref: c?.styleId || profile.id, at: el?.currentTime, total: profile.mode === "sound" ? 0 : el?.duration || 0, name: c?.title }) });
  }
  /** 写进作品：先看会改什么、有没有冲突，确认后才写，写完可撤销。 */
  async function use() {
    if (store.getSelectionMode() === "empty") return toast("先选整套，或至少选一项特点", true);
    store.toMix();
    if (env.onChoose) return env.onChoose([profile.name]);
    try { await openApply(v); } catch (e) { toast(e.message, true); }
  }

  function selection() {
    const m = store.getSelectionMode(), adopted = state.adoptedCaseId ? findProfileCase(profile, state.adoptedCaseId) : null, x = (attr, name) => `<button type="button" ${attr} aria-label="去掉${esc(name)}">×</button>`, chips = [];
    if (state.includeWholeStyle) chips.push(`<span class="lk2-sel-chip is-whole">整套规律${adopted ? `，参考「${esc(adopted.shortTitle || adopted.title)}」` : ""}${x('data-sel="drop-whole"', "整套规律")}</span>`);
    state.selectedTraits.forEach((t) => {
      const rangeTxt = t.clipRange ? `（${t.clipRange[0]}–${t.clipRange[1]} 秒）` : "";
      chips.push(`<span class="lk2-sel-chip is-trait">${esc(t.caseName)}的${esc(t.label || t.dimLabel)}${esc(rangeTxt)}${x(`data-rm-trait="${esc(t.id)}"`, t.label)}</span>`);
    });
    state.locks.forEach((l) => chips.push(`<span class="lk2-sel-chip is-lock">锁住：${esc(l.label)}${x(`data-unlock="${esc(l.dim)}"`, `${l.label}的锁`)}</span>`));
    return `<div class="lk2-sel-box mode-${m}" data-testid="lk2-selection"><span class="lk2-eyebrow">${m === "partial" ? "已选用，只带走这几项" : "已选用"}</span>
      <div class="lk2-sel-chips">${chips.join("") || `<span class="lk2-meta-text">还没选</span>`}${state.includeWholeStyle ? "" : `<button type="button" class="lk2-link" data-sel="add-whole">加回整套规律</button>`}${state.undoStack.length ? `<button type="button" class="lk2-link" data-sel="undo">撤销</button>` : ""}</div></div>`;
  }

  /** 生成差异化补充元信息（主辅色板、F01 九维标签、摄影建议值、隔离状态）。 */
  function diffMeta() {
    const item = v.names?.[id] || d.asset || {};
    const parts = [];
    const isQuarantined = Boolean(d.quarantined ?? item.quarantined);
    const qInfo = d.quarantine || item.quarantineInfo || null;
    const tier = d.qualityTier || item.qualityTier || "";
    if (isQuarantined) {
      const qReason = qInfo?.reason ? `，原因：${esc(qInfo.reason)}` : "";
      parts.push(`<div class="lk2-quarantine-note" role="note">已隔离（质量等级 ${esc(tier || "C")}${qReason}）：历史直链仍可访问，默认列表已隐藏。</div>`);
    } else if (tier === "C" || qInfo) {
      const qReason = qInfo?.reason ? `，${esc(qInfo.reason)}` : "";
      const prot = qInfo?.protected ? "（受引用保护，仅降权不隐藏）" : "";
      parts.push(`<div class="lk2-quarantine-note" role="note">质量提示：等级 ${esc(tier || "C")}${qReason}${prot}。</div>`);
    }
    const rawColors = Array.isArray(d.dominantColors) && d.dominantColors.length ? d.dominantColors : item.dominantColors;
    const colors = Array.isArray(rawColors)
      ? rawColors.filter((h) => typeof h === "string" && /^#[0-9a-f]{3,8}$/i.test(h.trim())).slice(0, 6)
      : [];
    if (colors.length) {
      parts.push(`<div class="lk2-dm-row"><span class="lk2-eyebrow">主辅色板</span><div class="lk2-dm-swatches">${colors.map((h) => `<button type="button" class="lk-qp-swatch" data-hex="${esc(h)}" title="复制色值 ${esc(h)}"><span class="lk-qp-chip" style="--c:${esc(h)}" aria-hidden="true"></span><code>${esc(h)}</code></button>`).join("")}</div></div>`);
    }
    const dims = item.f01Dims || {};
    const dimEntries = F01_AXIS_ORDER.filter((k) => Array.isArray(dims[k]) && dims[k].length);
    if (dimEntries.length) {
      parts.push(`<div class="lk2-dm-row"><span class="lk2-eyebrow">视觉维度</span><div class="lk2-dm-tags">${dimEntries.slice(0, 6).map((k) => `<span class="lk-qp-tag"><em>${esc(F01_AXIS_NAMES[k])}</em>${esc(dims[k].slice(0, 2).join("、"))}</span>`).join("")}</div></div>`);
    }
    const isPhoto = (Array.isArray(item.fieldIds) && item.fieldIds.includes("11")) || ["C01", "C02", "C06"].includes(item.lib);
    if (isPhoto) {
      const cam = item.camera || null;
      const hasReal = Boolean(cam && (cam.lens || cam.focal || cam.aperture));
      parts.push(`<div class="lk2-dm-row"><span class="lk2-eyebrow">镜头与用光 ${hasReal ? "" : `<span class="lk-suggest-badge">建议值</span>`}</span><p class="lk2-meta-text">${esc(hasReal ? [cam.lens, cam.focal, cam.aperture].filter(Boolean).join(" · ") : "35–50mm 定焦 · 柔和侧逆光 · 中浅景深（无实拍 EXIF，仅供参考）")}</p></div>`);
    }
    return parts.length ? `<div class="lk2-diff-meta">${parts.join("")}</div>` : "";
  }

  function side() {
    const c = store.getViewingCase(), m = store.getSelectionMode(), can = store.canApply(), whole = m === "whole";
    const tryIt = whole && view?.try && TRY.includes(view.type) && ownCase() && state.stageMode !== "live", main = whole && view ? view.use : store.getPrimaryCtaLabel();
    const words = profile.mode !== "sound" && !["T04", "T07", "T09", "T11"].includes(view?.type), only = c && ["reference", "unknown"].includes(c.rights) && c.grade !== "principle";
    return `
      ${profile.coreTraits.length ? `<ul class="lk2-traits">${profile.coreTraits.slice(0, 3).map((t) => `<li${t.label ? "" : ` class="is-plain"`}>${t.label ? `<strong>${esc(t.label)}</strong>` : ""}<span>${esc(t.text)}</span></li>`).join("")}</ul>` : ""}
      ${diffMeta()}
      <dl class="lk2-terms">${view ? `<div><dt>会带走</dt><dd>${esc(view.take)}</dd></div>` : ""}${profile.fitLimit ? `<div><dt>不适合</dt><dd>${esc(profile.fitLimit.replace(/^不适合/, ""))}</dd></div>` : ""}${only ? `<div><dt>注意</dt><dd>正在看的画面只能参考，不能放进作品</dd></div>` : ""}</dl>
      ${selection()}
      <div class="lk2-cta-wrap">
        ${can ? tryIt ? `<button type="button" class="lk2-btn lk2-btn-primary lk2-btn-lg" data-act="try">${esc(view.try)}</button><button type="button" class="lk2-btn lk2-btn-lg" data-act="apply">${esc(main)}</button>` : `<button type="button" class="lk2-btn lk2-btn-primary lk2-btn-lg" data-act="apply"${m === "empty" ? " disabled" : ""}>${esc(main)}</button>`
          : `<button type="button" class="lk2-btn lk2-btn-primary lk2-btn-lg" data-act="copy">复制做法说明</button>`}
        <div class="lk2-cta-sub">
          ${profile.comparisons.length ? `<button type="button" class="lk2-btn" data-act="compare">并排比较</button>` : ""}
          ${can && words ? `<button type="button" class="lk2-btn" data-act="copy">复制提示词</button>` : ""}
          <button type="button" class="lk2-btn" data-act="fav" aria-pressed="${state.favStyle}">${state.favStyle ? "已收藏" : "收藏"}</button>
        </div>
      </div>`;
  }

  /** 画面下面一行：精炼单行展示正在看什么与轻操作，终结五层堆叠腰斩。 */
  function caption() {
    const c = store.getViewingCase();
    if (!c || view?.type === "T10" && profile.story) return "";
    const on = state.adoptedCaseId === c.id, many = profile.cases.length > 1 && profile.mode !== "sound";
    return `<div class="lk2-cap"><div class="lk2-cap-info">${profile.cases.length < 2 ? "" : `<span class="lk2-cap-title"><span class="lk2-eyebrow">正在看</span> <strong>${esc(c.title)}</strong>${c.durationLabel ? ` <span class="lk2-meta-text tnum">${esc(c.durationLabel)}</span>` : ""}</span>`}${c.storyNote && !longNote(c) ? `<span class="lk2-cap-note">${esc(c.storyNote)}</span>` : ""}</div>
      <div class="lk2-cur-acts">${many ? `<button type="button" class="lk2-link" data-act="adopt"${on ? " disabled" : ""}>${on ? "已选用这一版" : "选用这一版"}</button>` : ""}${c.traits?.length ? `<button type="button" class="lk2-link" data-act="extract">只借其中几项</button>` : ""}${profile.kind !== "tech" ? `<button type="button" class="lk2-link" data-act="like">${likeName()}</button>` : ""}${many ? `<button type="button" class="lk2-link" data-act="favcase" aria-pressed="${Boolean(state.favCases[c.id])}">${state.favCases[c.id] ? "已收藏这个画面" : "收藏这个画面"}</button>` : ""}</div></div>`;
  }

  /** 长的、已经有大白话看点的说明收进最后，首屏不重复讲。 */
  const longNote = (c) => c.storyNote?.length > 60 || (view?.type === "T06" && profile.camera?.note);

  function strip() {
    const rows = profile.cases;
    if (rows.length < 2 || profile.mode === "sound" || view?.type === "T10" && profile.story) return "";
    const now = store.getViewingCase()?.id, some = all ? rows : rows.slice(0, STRIP);
    return `<div class="lk2-thumb-strip${all ? " is-all" : ""}" role="group" aria-label="换一个画面看">${some.map((c) => `<button type="button" class="lk2-thumb${c.id === now ? " is-active" : ""}" data-thumb="${esc(c.id)}" aria-pressed="${c.id === now}" title="${esc(c.title)}">${pic(c)}<span>${esc(compactCaseTitle(c))}${c.id === state.adoptedCaseId ? " · 已选" : ""}</span></button>`).join("")}</div>
      ${rows.length > STRIP ? `<button type="button" class="lk2-link lk2-strip-more" data-act="all" aria-expanded="${all}">${all ? "收起" : `看全部 ${rows.length} 个`}</button>` : ""}`;
  }

  const near = () => (profile.nearStyles.length ? `<section class="lk2-sec"><div class="lk2-sec-head"><h2 class="lk2-sec-h">容易混的几条</h2><span class="lk2-meta-text">同专业库相近对照 · 优先展示成片效果</span></div>
      <div class="lk2-near-grid" style="--cols:${Math.min(Math.max(profile.nearStyles.length, 2), 4)}">${profile.nearStyles.map((n) => `<article class="lk2-near-card" data-near-id="${esc(n.styleId)}">
        <button type="button" class="lk2-near-card-media" data-open-style="${esc(n.styleId)}" aria-label="看 ${esc(n.styleName)}">${pic(n)}</button>
        <div class="lk2-near-body"><div class="lk2-near-name"><strong>${esc(n.styleName)}</strong><span class="mono">${esc(n.styleId)}</span></div><p>${esc(n.diffSummary)}</p>
          ${profile.comparisons.some((p) => p.candidatesB.includes(n.id)) ? `<div class="lk2-near-acts"><button type="button" class="lk2-link" data-near-cmp="${esc(n.id)}">并排比较</button></div>` : ""}</div></article>`).join("")}</div></section>` : "");

  function more() {
    const c = store.getViewingCase(), rows = (x) => `<ul>${x.map((y) => `<li>${esc(y)}</li>`).join("")}</ul>`, fold = (name, html) => (html ? `<details><summary>${name}</summary><div class="lk2-acc-body">${html}</div></details>` : "");
    const lack = [...new Set([...profile.blank, ...profile.slots.lack])];
    return `<section class="lk2-sec" id="lk2-read"><div class="lk2-acc">
        <details id="lk2-prompt"><summary>提示词，可以带上我的内容</summary><div class="lk2-acc-body" id="lk2-prompt-host"></div></details>
        ${fold("为什么有效", profile.whyItWorks && `<p>${esc(profile.whyItWorks)}</p>`)}
        ${fold("怎么做", profile.howToMake?.length && rows(profile.howToMake))}
        ${fold("常见失败", profile.commonPitfalls?.length && rows(profile.commonPitfalls))}
        ${fold(`常用参数（${profile.techParams?.length} 项）`, profile.techParams?.length && `<table class="lk2-param-table"><thead><tr><th>参数</th><th>常用值</th><th>改了会怎样</th></tr></thead><tbody>${profile.techParams.map((x) => `<tr>${[x.name || x.key, x.value ?? x.default ?? x.range, x.effect || x.note].map((y) => `<td>${esc(y ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table>`)}
        <details><summary>来源和更多操作</summary><div class="lk2-acc-body lk2-stack">
          ${c ? `<p class="lk2-meta-text">正在看的画面：${esc([c.sourceLabel, c.rightsName, c.by].filter(Boolean).join("，"))}</p>` : ""}
          ${c?.storyNote && longNote(c) ? `<p class="lk2-meta-text">画面说明：${esc(c.storyNote)}</p>` : ""}
          ${profile.fitTasks.length ? `<p class="lk2-meta-text">适合：${esc(profile.fitTasks.join("、"))}</p>` : ""}
          ${lack.length ? `<p class="lk2-meta-text">还缺：${esc(lack.join("、"))}</p>` : ""}
          <p class="lk2-meta-text">编号 <span class="mono">${esc(profile.id)}</span>，第 ${esc(d.asset.revision)} 次修订</p>
          <div class="lk2-btn-row">${profile.hasSample ? `<button type="button" class="lk2-btn lk2-btn-sm" data-more="export-mp4">导出样片视频</button><button type="button" class="lk2-btn lk2-btn-sm" data-more="export-html">下载离线网页</button>` : ""}<button type="button" class="lk2-btn lk2-btn-sm" data-nav="legacy">切回旧版详情</button></div>
        </div></details></div></section>`;
  }

  /** 按当前静态单图的真实宽高比为详情页展框切换 .is-portrait / .is-square，消除竖幅与方幅左右过宽黑边。 */
  function fitImageStageAspect(host, c) {
    const bezel = host.querySelector(".lk2-bezel");
    const frame = host.querySelector(".lk2-stage-frame");
    const img = frame?.querySelector(".lk2-img-zoom-btn img");
    if (!bezel || !frame || !img || c?.mediaType !== "image" || state.stageMode === "live") return;

    const apply = (rawAr) => {
      bezel.classList.remove("is-portrait", "is-square");
      frame.classList.remove("is-portrait", "is-square");
      const ar = Number(rawAr);
      if (!Number.isFinite(ar) || ar <= 0) {
        frame.style.removeProperty("--ar");
        return;
      }
      const rounded = Math.round(Math.min(2.6, Math.max(0.45, ar)) * 10000) / 10000;
      if (ar < 0.9) {
        bezel.classList.add("is-portrait");
        frame.classList.add("is-portrait");
        frame.style.setProperty("--ar", String(rounded));
      } else if (ar <= 1.15) {
        bezel.classList.add("is-square");
        frame.classList.add("is-square");
        frame.style.setProperty("--ar", String(rounded));
      } else {
        frame.style.removeProperty("--ar");
      }
    };

    const metaAr = Number(c.width) > 0 && Number(c.height) > 0
      ? Number(c.width) / Number(c.height)
      : Number(c.aspectRatio) > 0
        ? Number(c.aspectRatio)
        : (c.id === profile.cases[0]?.id ? Number(d.mediaMeta?.aspectRatio || v.names?.[id]?.mediaMeta?.aspectRatio || 0) : 0);
    if (metaAr > 0) apply(metaAr);

    if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      apply(img.naturalWidth / img.naturalHeight);
    } else {
      img.addEventListener("load", () => {
        if (img.isConnected && img.naturalWidth > 0 && img.naturalHeight > 0) {
          apply(img.naturalWidth / img.naturalHeight);
        }
      }, { once: true });
    }
  }

  // ---------------------------------------------------------------- 画
  function stage() {
    const host = body.querySelector("#lk2-primary-stage");
    body.querySelector(".lk2-page").toggleAttribute("data-live", state.stageMode === "live");
    if (host) {
      renderV2PrimaryStage(host, store, toast, { view, seg, redraw: () => { stage(); redo(); }, onRange: (r) => { seg = r; sync(); } });
      fitImageStageAspect(host, store.getViewingCase());
    }
  }
  /** 只刷新选择和说明，正在播的画面不动 */
  function redo() {
    const put = (s, html) => { const n = body.querySelector(s); if (n && n.innerHTML !== html) n.innerHTML = html; };
    const f = document.activeElement?.closest?.(".lk2-page button"), key = f && Object.entries(f.dataset).map(([k, x]) => `[data-${k.replace(/[A-Z]/g, (y) => `-${y.toLowerCase()}`)}="${CSS.escape(x)}"]`).join("");
    put("[data-side]", side()); put("[data-cap]", caption()); put("[data-strip]", strip());
    if (key && !f.isConnected) (body.querySelector(`button${key}`) || body.querySelector("[data-act=apply], [data-act=copy]"))?.focus({ preventScroll: true });
  }
  function render() {
    stopStage(); stopAllMedia(body);
    const comparing = state.compareOpen && profile.comparisons.length > 0;
    body.innerHTML = `
      <article class="lk2-page" data-id="${esc(id)}" data-view="${view?.type || ""}">
        <div class="lk2-topbar">
          <div class="lk2-topbar-left">
            <button type="button" class="lk2-back" data-nav="back">← 返回${env.entry ? "做法" : "画廊"}</button>
            <span class="lk2-crumb-sep" aria-hidden="true">/</span>
            <span class="lk2-crumb-meta"><span class="mono">${esc(profile.id)}</span> · ${esc(profile.category)}</span>
            ${at >= 0 && order.length > 1 ? `<div class="lk2-step-nav"><button type="button" class="lk2-back" data-step="-1"${at ? "" : " disabled"}>上一条</button><button type="button" class="lk2-back" data-step="1"${at < order.length - 1 ? "" : " disabled"}>下一条</button></div>` : ""}
          </div>
          <div class="lk2-topbar-right">${v.darkroomBtn ? v.darkroomBtn() : ""}</div>
        </div>
        ${comparing ? `<div id="lk2-compare-host"></div>` : `<section class="lk2-hero">
          <div class="lk2-stage-col">
            ${views.length > 1 ? `<div class="lk2-versions" role="group" aria-label="换个角度看">${views.map((x) => `<button type="button" data-view="${x.type}" aria-pressed="${x.type === view.type}"><b>${esc(x.name)}</b></button>`).join("")}</div>` : ""}
            ${view ? `<p class="lk2-ask">${esc(view.at?.line || view.ask)}</p>` : ""}
            ${profile.view?.note && view === views[0] ? `<p class="lk2-lack">${esc(profile.view.note)}</p>` : ""}
            <div id="lk2-primary-stage"></div>
            ${view?.lack ? `<p class="lk2-lack">${esc(view.lack)}</p>` : ""}
            <div data-strip></div><div data-cap></div>
          </div>
          <aside class="lk2-inspector" aria-label="技法拆解与决策面板">
            <header class="lk2-head">
              <span class="lk2-kind-label"><span class="mono">${esc(profile.id)}</span> · ${esc(profile.category)}</span>
              <div class="lk2-name-row"><h1 tabindex="-1">${esc(profile.name)}</h1>${profile.enName ? `<span class="lk2-en">${esc(profile.enName)}</span>` : ""}</div>
              <p class="lk2-def">${esc(profile.definition)}</p>
            </header>
            <div class="lk2-summary-col" data-side></div>
          </aside></section>`}
        ${near()}${more()}
      </article>`;
    if (comparing) box.renderComparePanel(body.querySelector("#lk2-compare-host")); else { stage(); redo(); }
    box.renderPromptDesk(body.querySelector("#lk2-prompt-host"));
  }

  const top = () => body.scrollIntoView({ block: "start", behavior: smooth() });
  const done = {
    back: () => env.go(env.entry ? { entry: env.entry } : {}),
    legacy() {
      try { localStorage.setItem("avs.look.detail.mode", "legacy"); } catch { /* 存不了就只切这一次 */ }
      cleanup(); body.onclick = null;
      const i = v.cleanups.indexOf(cleanup); if (i >= 0) v.cleanups.splice(i, 1);
      fallbackLegacy?.();
    },
    apply: use, copy: () => box.copyPrompt(), like, compare: (b) => { store.openCompare(profile.comparisons[0]?.id, null, null, b); top(); },
    try() { state.viewingCaseId = ownCase().id; state.stageMode = "live"; stage(); redo(); document.querySelector(".lk-params :is(input,textarea,select)")?.focus({ preventScroll: true }); const el = body.querySelector("#lk2-primary-stage"); if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start", behavior: smooth() }); },
    fav: () => store.toggleStyleFav(data), favcase: () => store.toggleCaseFav(store.getViewingCase().id),
    adopt() { const c = store.getViewingCase(); store.adoptCase(c.id); toast(`已选用「${c.title}」`); }, extract: () => box.openExtractor(store.getViewingCase().id, { clipRange: seg }), all() { all = !all; redo(); },
    async "export-html"() {
      toast("正在打包离线网页…");
      const r = await looks.act("clone", { id: profile.id, params: state.params || {}, aspect: state.viewingAspect }), u = URL.createObjectURL(new Blob([r.html], { type: "text/html" }));
      Object.assign(document.createElement("a"), { href: u, download: r.filename || `${profile.id}.html` }).click(); setTimeout(() => URL.revokeObjectURL(u), 4000);
    },
    async "export-mp4"() { toast("正在导出视频…"); const r = await looks.act("export", { id: profile.id, params: state.params || {}, duration: state.paramSec || null, aspect: state.viewingAspect }); toast(`导出完成：${r.width}×${r.height}`); window.open(r.url, "_blank", "noopener"); },
  };
  body.onclick = (e) => {
    const hexBtn = e.target.closest?.("[data-hex]");
    if (hexBtn) { copy(ctx, hexBtn.dataset.hex, `已复制色值 ${hexBtn.dataset.hex}`); return; }
    const b = e.target.closest("button"), s = b?.dataset;
    if (!b || b.closest("#lk2-primary-stage, #lk2-compare-host, #lk2-prompt-host")) return;
    const act = s.act || s.nav || s.more;
    if (act && done[act]) Promise.resolve(done[act](b)).catch((err) => toast(err.message, true));
    else if (s.view) { if (s.view === view.type) return; enter(s.view); render(); sync(); body.querySelector(`[data-view="${s.view}"][aria-pressed]`)?.focus({ preventScroll: true }); }
    else if (s.step) env.go({ id: order[at + Number(s.step)] });
    else if (s.thumb) { seg = null; store.viewCase(s.thumb); }
    else if (s.openStyle) env.go({ id: s.openStyle });
    else if (s.nearCmp) { const p = profile.comparisons.find((x) => x.candidatesB.includes(s.nearCmp)); store.openCompare(p.id, p.defaultA, s.nearCmp, b); top(); }
    else if (s.rmTrait) store.removeTrait(s.rmTrait);
    else if (s.unlock) store.toggleLock(s.unlock, "");
    else if (s.sel) ({ "drop-whole": () => store.setIncludeWhole(false), "add-whole": () => store.setIncludeWhole(true), undo: () => store.undo() })[s.sel]();
  };

  store.subscribe((_s, reason) => {
    if (reason === "conflict") return box.showConflictModal();
    if (reason === "prompt") return box.drawPrompt();
    if (reason === "compare") return render();
    if (reason === "view_case") { stage(); redo(); return sync(); }
    redo();
    if (reason === "selection") { kept[id] = store.snapshot(); box.selected(); store.setPrompt({}); }
  });

  enter(profile.view?.type, true);
  const want = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(env.seg || ""), c = store.getViewingCase();
  if (want && Number(want[1]) < Number(want[2]) && (!c?.duration || Number(want[2]) <= c.duration + 0.05)) seg = [Number(want[1]), Number(want[2])];
  else if (env.seg) toast("网址里的那一段超出了片长，先从头放", true);
  render();
  store.refreshPrompt();
}
