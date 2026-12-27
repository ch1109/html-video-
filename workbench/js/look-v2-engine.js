/**
 * 详情页的状态：正在看哪个案例、选了什么、指令台。
 * 浏览和选择分开；指令由后端 look_prompts.desk 生成；写进作品走 look-mix 与 look-apply，和库里其他入口同一条路。
 */

import { findProfileCase } from "./look-v2-profiles.js";
import { looks } from "./look-api.js";
import { getMix, patchMix } from "./look-mix.js";

const CASE_FAV_KEY = "avs.look.v2.casefavs";

/** 规范化局部片段区间 [start, end)（左闭右开数字秒，最多两位小数） */
function normalizeClipRange(raw) {
  if (!Array.isArray(raw) || raw.length !== 2) return null;
  if (typeof raw[0] === "boolean" || typeof raw[1] === "boolean") return null;
  const a = Number(raw[0]), b = Number(raw[1]);
  if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || a >= b) return null;
  const start = Math.round(a * 100) / 100;
  const end = Math.round(b * 100) / 100;
  return start < end ? [start, end] : null;
}

function loadCaseFavs() {
  try {
    const raw = JSON.parse(localStorage.getItem(CASE_FAV_KEY) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function saveCaseFavs(favs) {
  try {
    localStorage.setItem(CASE_FAV_KEY, JSON.stringify(favs));
  } catch {
    /* 忽略无痕模式限制 */
  }
}

export function createV2Store(profile, detailData, userFavIds = [], dims = {}, kept = null) {
  // 先放能马上播的；真实作品要点了才连原网站
  const firstCase = profile.cases.find((c) => c.mediaType !== "film") || profile.cases[0] || null;
  const st = {
    profile,
    detailData,
    viewingCaseId: firstCase?.id || null,
    viewingAspect: firstCase?.availableAspects?.[0] || "16:9",
    stageMode: "video", // video | live
    activeSegmentId: null,
    segmentLoop: false,

    // 换成自己的内容：改过的参数、时长
    params: null,
    paramSec: null,
    soundTrackId: profile.soundLab?.tracks?.[0]?.id || null,
    soundVideoId: profile.soundLab?.scenes?.[0]?.id || null,
    soundLoudnessMatch: false,
    soundMode: "",
    withCut: false,
    at: {},
    soundPlaying: false,
    soundTime: 0,

    // 对照台状态
    compareOpen: false,
    comparePresetId: profile.comparisons?.[0]?.id || null,
    compareA: profile.comparisons?.[0]?.defaultA || null,
    compareB: profile.comparisons?.[0]?.defaultB || null,
    compareViewMode: profile.comparisons?.[0]?.aligned ? "slider" : "side",
    compareSliderPos: 50,
    compareTriggerEl: null,

    // 显式选择状态（不被浏览覆盖）
    includeWholeStyle: true,
    adoptedCaseId: null,
    selectedTraits: [],
    locks: [],
    ...(kept ? structuredClone(kept) : {}),
    undoStack: [],
    pendingConflict: null,

    prompt: { target: "general", lang: "zh", aspect: "16:9", duration: 8, brief: "", keep: "", avoid: "", text: "", error: "", loading: true, edited: null, previous: null },

    // 独立收藏
    favStyle: userFavIds.includes(profile.id),
    favCases: loadCaseFavs(),
    lastReceipt: null,
  };

  const listeners = new Set();
  const emit = (reason = "update") => listeners.forEach((fn) => fn(st, reason));
  const snapshot = () => ({
    includeWholeStyle: st.includeWholeStyle,
    adoptedCaseId: st.adoptedCaseId,
    selectedTraits: st.selectedTraits.map((t) => ({ ...t, clipRange: t.clipRange ? [...t.clipRange] : null })),
    locks: st.locks.map((l) => ({ ...l })),
  });
  const pushUndo = () => {
    st.undoStack.push(snapshot());
    if (st.undoStack.length > 20) st.undoStack.shift();
  };

  return {
    state: st,
    profile,
    live: detailData.sample || null,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    emit,
    snapshot,
    getViewingCase() {
      return findProfileCase(profile, st.viewingCaseId) || profile.cases[0] || null;
    },
    getSelectionMode() {
      if (st.includeWholeStyle && st.selectedTraits.length === 0) return "whole";
      if (st.includeWholeStyle && st.selectedTraits.length > 0) return "whole_plus_partial";
      if (!st.includeWholeStyle && st.selectedTraits.length > 0) return "partial";
      return "empty";
    },
    getSelectionSummary() {
      const m = this.getSelectionMode();
      if (m === "whole") return `整套「${profile.name}」规律`;
      const extras = st.selectedTraits.map((t) => `${t.caseName}的${t.label || t.dimLabel}${t.clipRange ? `（${t.clipRange[0]}–${t.clipRange[1]} 秒）` : ""}`).join("、");
      if (m === "whole_plus_partial") return `整套${profile.name} ＋ ${extras}`;
      if (m === "partial") return `仅使用：${extras}`;
      return "尚未选择任何风格或特点";
    },
    getPrimaryCtaLabel() {
      const m = this.getSelectionMode();
      if (m === "partial") return `使用已选 ${st.selectedTraits.length} 项创作`;
      const what = { style: "这个风格", effect: "这个动效", craft: "这个手法" }[profile.kind] || "这一条";
      if (m === "whole_plus_partial") return `用${what}和 ${st.selectedTraits.length} 项特点创作`;
      if (m === "empty") return "先选整套或一项特点";
      return `用${what}创作`;
    },
    viewCase(caseId) {
      st.viewingCaseId = caseId;
      st.stageMode = "video";
      st.activeSegmentId = null;
      st.segmentLoop = false;
      const c = this.getViewingCase();
      if (c?.availableAspects && !c.availableAspects.includes(st.viewingAspect)) {
        st.viewingAspect = c.availableAspects[0];
      }
      emit("view_case");
    },
    adoptCase(caseId) {
      pushUndo();
      st.adoptedCaseId = caseId;
      st.includeWholeStyle = true;
      emit("selection");
    },
    setIncludeWhole(on) {
      if (st.includeWholeStyle === on) return;
      pushUndo();
      st.includeWholeStyle = on;
      if (!on) st.adoptedCaseId = null;
      emit("selection");
    },
    addTrait(input, { onlyPartial = false, resolution = null } = {}) {
      const incoming = {
        id: `${input.caseId}:${input.dim}:${input.label}`,
        caseId: input.caseId,
        caseName: input.caseName,
        styleId: input.styleId || profile.id,
        dim: input.dim,
        dimLabel: dims[input.dim] || input.dim,
        label: input.label,
        value: input.value,
        scope: input.scope || "全片通用",
        clipRange: normalizeClipRange(input.clipRange),
      };
      const lockObj = st.locks.find((l) => l.dim === incoming.dim);
      const existing = st.selectedTraits.find((t) => t.dim === incoming.dim && t.id !== incoming.id);
      if (!resolution && (lockObj || existing)) {
        st.pendingConflict = { incoming, existing, isLocked: Boolean(lockObj), lockObj, onlyPartial };
        emit("conflict");
        return { conflict: true };
      }
      pushUndo();
      if (onlyPartial) {
        st.includeWholeStyle = false;
        st.adoptedCaseId = null;
      }
      if (resolution === "replace") {
        st.selectedTraits = st.selectedTraits.filter((t) => t.dim !== incoming.dim);
        st.locks = st.locks.filter((l) => l.dim !== incoming.dim);
        st.selectedTraits.push(incoming);
      } else {
        const sameIdx = st.selectedTraits.findIndex((t) => t.id === incoming.id);
        if (sameIdx >= 0) st.selectedTraits[sameIdx] = incoming;
        else st.selectedTraits.push(incoming);
      }
      st.pendingConflict = null;
      emit("selection");
      return { conflict: false };
    },
    resolveConflict(action) {
      const c = st.pendingConflict;
      if (!c) return;
      if (action === "cancel") {
        st.pendingConflict = null;
        emit("conflict");
      } else {
        this.addTrait(c.incoming, { onlyPartial: c.onlyPartial, resolution: action });
      }
    },
    removeTrait(id) {
      pushUndo();
      st.selectedTraits = st.selectedTraits.filter((t) => t.id !== id);
      emit("selection");
    },
    toggleLock(dim, value, label) {
      pushUndo();
      const i = st.locks.findIndex((l) => l.dim === dim);
      if (i >= 0) st.locks.splice(i, 1);
      else st.locks.push({ dim, label: label || dims[dim] || dim, value });
      emit("selection");
    },
    undo() {
      const prev = st.undoStack.pop();
      if (!prev) return false;
      Object.assign(st, prev);
      emit("selection");
      return true;
    },
    toggleCaseFav(caseId) {
      if (st.favCases[caseId]) delete st.favCases[caseId];
      else st.favCases[caseId] = { savedAt: new Date().toISOString() };
      saveCaseFavs(st.favCases);
      emit("fav");
    },
    async toggleStyleFav(vData) {
      const next = !st.favStyle;
      st.favStyle = next;
      emit("fav");
      try {
        const u = await looks.act("favorite", { id: profile.id, on: next });
        if (vData) vData.user = u;
      } catch {
        /* 保持响应 */
      }
    },
    openCompare(presetId, a, b, triggerEl) {
      st.compareTriggerEl = triggerEl || document.activeElement;
      const preset = profile.comparisons.find((p) => p.id === presetId) || profile.comparisons[0];
      if (!preset) return;
      st.comparePresetId = preset.id;
      st.compareA = a || preset.defaultA;
      st.compareB = b || preset.defaultB;
      st.compareViewMode = preset.aligned ? "slider" : "side";
      st.compareOpen = true;
      emit("compare");
    },
    closeCompare() {
      st.compareOpen = false;
      emit("compare");
      const el = st.compareTriggerEl;
      st.compareTriggerEl = null;
      if (el?.focus && document.contains(el)) requestAnimationFrame(() => el.focus({ preventScroll: true }));
    },
    /** 选了什么 → 后端拼出来的指令。请求有先后，只认最后一次。 */
    async refreshPrompt() {
      const p = st.prompt, n = (p.seq = (p.seq || 0) + 1);
      if (this.getSelectionMode() === "empty") { Object.assign(p, { text: "", error: "先选整套风格，或至少选一项特点。", loading: false }); return emit("prompt"); }
      try {
        const r = await looks.act("desk", {
          id: profile.id,
          whole: st.includeWholeStyle,
          picks: st.selectedTraits.map(({ caseId, dim, label, clipRange }) => ({
            caseId,
            dim,
            label,
            ...(clipRange ? { clipRange } : {}),
          })),
          target: p.target,
          lang: p.lang,
          aspect: p.aspect,
          duration: p.duration,
          brief: p.brief,
          keep: p.keep,
          avoid: p.avoid,
        });
        if (n !== p.seq) return;
        Object.assign(p, { text: r.text, error: "", loading: false });
      } catch (e) {
        if (n !== p.seq) return;
        Object.assign(p, { error: e.message, loading: false });
      }
      emit("prompt");
    },
    getActivePromptText: () => st.prompt.edited ?? st.prompt.text,
    /** 设置变了就重新生成；手改过的那一版先留着，可以找回。 */
    setPrompt(patch) {
      const p = st.prompt;
      if (p.edited?.trim()) p.previous = p.edited;
      Object.assign(p, patch, { edited: null });
      return this.refreshPrompt();
    },
    /** 放进组合，交给统一的应用流程：合并原有选择、看冲突、可撤销。 */
    toMix() {
      const p = st.prompt, picks = st.selectedTraits, now = getMix(), whole = st.includeWholeStyle;
      const own = profile.kind === "craft" && whole ? Object.fromEntries(profile.traits.map((x) => [x.dim, profile.id])) : {};
      // 上传的图片只在本机预览，不写进作品
      const small = () => Object.fromEntries(Object.entries({ ...st.params, ...(st.paramSec ? { _duration: st.paramSec } : {}), ...(st.viewingAspect !== "16:9" ? { _aspect: st.viewingAspect } : {}) }).filter(([, x]) => !String(x).startsWith("data:")));
      const cut = (s) => s.split(/[、,，;；\n]+/).map((x) => x.trim()).filter(Boolean);
      const fmtRange = (r) => (r ? `（片段 [${r[0]}, ${r[1]}) 秒）` : "");
      const viewNoteParts = [
        p.brief && `内容：${p.brief}`,
        p.keep && `必须保留：${p.keep}`,
        st.t02Mode && `版式模式：${st.t02Mode}`,
        st.t05Note && `调色要点：${st.t05Note}`,
      ].filter(Boolean);
      const mergedNote = viewNoteParts.length
        ? [...new Set([...(now.note ? [now.note] : []), ...viewNoteParts])].join("；").slice(0, 400)
        : now.note;
      patchMix({
        ...(whole && profile.kind === "style" ? { style: profile.id, params: small() } : {}), ...(whole && profile.kind === "effect" ? { effect: profile.id, params: small() } : {}),
        said: { ...now.said, ...Object.fromEntries(picks.map((x) => [x.dim, `${x.value}${fmtRange(x.clipRange)}`])) }, borrow: { ...now.borrow, ...own, ...Object.fromEntries(picks.map((x) => [x.dim, x.styleId])) },
        locks: [...new Set([...now.locks, ...st.locks.map((l) => l.dim)])], exclude: [...new Set([...now.exclude, ...cut(p.avoid)])],
        note: mergedNote,
      });
    },
    /** 能不能写进作品：技术条目和没有拆出规律的手法只能复制指令。 */
    canApply: () => profile.kind !== "tech" && (profile.kind !== "craft" || profile.traits.length > 0 || st.selectedTraits.length > 0),
  };
}
