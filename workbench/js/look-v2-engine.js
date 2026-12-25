/**
 * 新版「方案 A 详情页」泛化状态与提示词引擎。
 * 复用并泛化 S056 原型已验证的全部约束：浏览/选择分离、冲突保护、单一提示词、反向隔离、草稿保护、真实项目幂等交接。
 */

import { DIM_LABELS, findProfileCase } from "./look-v2-profiles.js";
import { looks } from "./look-api.js";

const CASE_FAV_KEY = "avs.look.v2.casefavs";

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

export function createV2Store(profile, detailData, userFavIds = []) {
  const firstCase = profile.cases[0] || null;
  const st = {
    profile,
    detailData,
    viewingCaseId: firstCase?.id || null,
    viewingAspect: firstCase?.availableAspects?.[0] || "16:9",
    stageMode: "video", // video | live_iframe
    activeSegmentId: null,
    segmentLoop: false,

    // 媒介专属互动状态
    textLabPresetId: profile.textLab?.presets?.[0]?.id || "short",
    textLabValues: profile.textLab ? { ...profile.textLab.presets[0].values } : null,
    transLabDir: "right",
    transLabPower: 1.0,
    transLabLooping: false,
    soundTrackId: profile.soundLab?.tracks?.[0]?.id || null,
    soundVideoId: profile.soundLab?.videoOptions?.[0]?.id || null,
    soundLoudnessMatch: false,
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
    undoStack: [],
    pendingConflict: null,

    // 单一提示词状态
    prompt: {
      entryMode: "general", // general | tool | custom
      toolTarget: profile.mediaKind === "image_style" ? "image" : profile.mediaKind === "sound_design" ? "video" : "video",
      lang: "zh",
      aspect: firstCase?.availableAspects?.[0] || "16:9",
      duration: 8,
      userBrief: "",
      mustKeep: "",
      avoidText: "",
      editedText: null,
      dirty: false,
      previousDraft: null,
    },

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
    selectedTraits: st.selectedTraits.map((t) => ({ ...t })),
    locks: st.locks.map((l) => ({ ...l })),
  });
  const pushUndo = () => {
    st.undoStack.push(snapshot());
    if (st.undoStack.length > 20) st.undoStack.shift();
  };

  return {
    state: st,
    profile,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    emit,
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
      const extras = st.selectedTraits.map((t) => `${t.caseName}的${t.label || t.dimLabel}`).join("、");
      if (m === "whole_plus_partial") return `整套${profile.name} ＋ ${extras}`;
      if (m === "partial") return `仅使用：${extras}`;
      return "尚未选择任何风格或特点";
    },
    getPrimaryCtaLabel() {
      const m = this.getSelectionMode();
      if (m === "partial") return `使用已选 ${st.selectedTraits.length} 项创作`;
      if (m === "whole_plus_partial") return `使用风格＋${st.selectedTraits.length} 项特点创作`;
      if (m === "empty") return "先选择风格或特点";
      return "使用此风格创作";
    },
    viewCase(caseId) {
      if (st.viewingCaseId === caseId) return;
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
        dim: input.dim,
        dimLabel: DIM_LABELS[input.dim] || input.dim,
        label: input.label,
        value: input.value,
        scope: input.scope || "全片通用",
        clipRange: input.clipRange || null,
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
      } else if (resolution === "split_shot") {
        st.selectedTraits.push({ ...incoming, scope: "指定镜头（独立）", id: `${incoming.id}:shot` });
      } else if (!st.selectedTraits.some((t) => t.id === incoming.id)) {
        st.selectedTraits.push(incoming);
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
      else st.locks.push({ dim, label: label || DIM_LABELS[dim] || dim, value });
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
    generatePrompt() {
      const p = st.prompt;
      const isZh = p.lang !== "en";
      const lines = [];
      const userLocks = String(p.mustKeep || "").split(/[、,，;；\n]+/).map((s) => s.trim()).filter(Boolean);
      const avoids = String(p.avoidText || "").split(/[、,，;；\n]+/).map((s) => s.trim()).filter(Boolean);

      if (!st.includeWholeStyle && st.selectedTraits.length === 0) {
        return isZh ? "尚未选择风格或局部特点，请先勾选至少一项。" : "No style or trait selected yet.";
      }

      // 纯局部模式（严格隔离，绝不带入整套风格定义或原案例内容）
      if (!st.includeWholeStyle) {
        if (isZh) {
          lines.push(p.entryMode === "custom" && p.userBrief.trim() ? `按以下要求创作：${p.userBrief.trim()}。` : "为【主题】创作画面，仅采用以下明确选定的局部特点。");
          if (userLocks.length || st.locks.length) {
            lines.push("", `必须保持：${[...userLocks, ...st.locks.map((l) => `${l.label}：${l.value}`)].join("、")}。`);
          }
          lines.push("", "选定的局部特点：", ...st.selectedTraits.map((t) => `- ${t.dimLabel}：${t.value}`));
          if (avoids.length) lines.push("", `不要出现：${avoids.join("、")}。`);
          lines.push("", "未勾选的其他特征与原案例场景、物体、配色均不得自动带入。");
        } else {
          lines.push(p.entryMode === "custom" && p.userBrief.trim() ? `Create for brief (keep quoted Chinese verbatim): "${p.userBrief.trim()}".` : "Create visuals for [SUBJECT] using ONLY the selected local trait(s) below.");
          if (userLocks.length || st.locks.length) {
            lines.push("", `Must keep: ${[...userLocks.map((w) => `"${w}"`), ...st.locks.map((l) => `${l.label}: "${l.value}"`)].join(", ")}.`);
          }
          lines.push("", "Selected traits only:", ...st.selectedTraits.map((t) => `- ${t.dimLabel}: ${t.value}`));
          if (avoids.length) lines.push("", `Avoid: ${avoids.map((w) => `"${w}"`).join(", ")}.`);
          lines.push("", "Do not carry over any unselected perspective, scene, objects, palette, or story from the reference case.");
        }
        return lines.join("\n").trim();
      }

      // 整套风格模式
      if (p.entryMode === "general") {
        lines.push(isZh ? profile.generalPromptZh : profile.generalPromptEn);
        if (isZh && profile.generalMotionZh) lines.push("", profile.generalMotionZh);
        if (st.selectedTraits.length) {
          lines.push("", isZh ? "叠加的局部特点：" : "Added local traits:", ...st.selectedTraits.map((t) => `- ${t.dimLabel}：${t.value}（来源：${t.caseName}）`));
        }
        return lines.join("\n").trim();
      }

      if (p.entryMode === "tool") {
        const aspectStr = p.aspect;
        lines.push(isZh ? profile.generalPromptZh : profile.generalPromptEn);
        lines.push("");
        if (p.toolTarget === "image") {
          lines.push(isZh ? `【图片生成 · ${aspectStr}】强调构图边界、光影对比与核心材质肌理，画面干净不加多余文字或水印。` : `[Image target · ${aspectStr}] Emphasize composition, lighting contrast, and tactile material quality without watermarks.`);
        } else if (p.toolTarget === "code") {
          lines.push(isZh ? `【代码动画 · ${aspectStr} · ${p.duration} 秒】交付单文件 HTML，暴露 window.seekTo(秒) 且同一时间输出严格一致；把主题文字、主强调色与时长做成可调参数；首帧就绪后设置 window.__ready = true。` : `[Code animation · ${aspectStr} · ${p.duration}s] Deliver one self-contained HTML exposing deterministic window.seekTo(seconds) and configurable copy/colour/duration parameters.`);
        } else {
          lines.push(isZh ? `【视频生成 · ${aspectStr} · ${p.duration} 秒】保持核心视角与风格规则稳定连续，给关键信息留足停稳阅读时间。` : `[Video target · ${aspectStr} · ${p.duration}s] Keep visual rules consistent throughout with readable holds.`);
        }
        if (st.selectedTraits.length) {
          lines.push("", isZh ? "叠加的局部特点：" : "Added local traits:", ...st.selectedTraits.map((t) => `- ${t.dimLabel}：${t.value}`));
        }
        return lines.join("\n").trim();
      }

      // custom 带入我的内容
      if (isZh) {
        lines.push(`制作 ${p.duration} 秒、${p.aspect} 的内容：${p.userBrief.trim() || "【请填写你的主题与画面内容】"}。`);
        if (userLocks.length || st.locks.length) {
          lines.push(`必须保留与锁定：${[...userLocks, ...st.locks.map((l) => `${l.label}「${l.value}」`)].join("、")}。`);
        }
        lines.push("", profile.generalPromptZh.replace("【主题】", "上述主题").replace("【主要信息】", "核心重点"));
        if (st.selectedTraits.length) {
          lines.push("", "已选用的局部特点：", ...st.selectedTraits.map((t) => `- ${t.dimLabel}：${t.value}`));
        }
        if (avoids.length) lines.push("", `不要出现：${avoids.join("、")}。`);
      } else {
        lines.push(`Create a ${p.duration}-second, ${p.aspect} piece for: ${p.userBrief.trim() ? `"${p.userBrief.trim()}"` : "[YOUR_BRIEF]"}.`);
        if (userLocks.length || st.locks.length) {
          lines.push(`Must keep / locked: ${[...userLocks.map((w) => `"${w}"`), ...st.locks.map((l) => `${l.label} "${l.value}"`)].join(", ")}.`);
        }
        lines.push("", profile.generalPromptEn);
        if (st.selectedTraits.length) {
          lines.push("", "Selected local traits:", ...st.selectedTraits.map((t) => `- ${t.dimLabel}: ${t.value}`));
        }
        if (avoids.length) lines.push("", `Avoid: ${avoids.map((w) => `"${w}"`).join(", ")}.`);
      }
      return lines.join("\n").trim();
    },
    getActivePromptText() {
      return st.prompt.dirty && st.prompt.editedText !== null ? st.prompt.editedText : this.generatePrompt();
    },
    snapshotDraft(updater) {
      const p = st.prompt;
      if (p.dirty && p.editedText !== null && p.editedText.trim()) {
        p.previousDraft = { text: p.editedText, savedAt: new Date().toLocaleTimeString("zh-CN") };
      }
      updater(p);
      p.dirty = false;
      p.editedText = null;
    },
    applyBoutiqueScenario() {
      st.includeWholeStyle = true;
      st.adoptedCaseId = "boutique";
      st.selectedTraits = [
        {
          id: "boutique:material:纸板质感",
          caseId: "boutique",
          caseName: "微缩服装店",
          dim: "material",
          dimLabel: "表面材质",
          label: "纸板质感",
          value: "哑光纸板，薄层边缘露出厚度，层间有柔和接触阴影",
          scope: "全片材质",
        },
      ];
      st.locks = [{ dim: "color", label: "品牌色", value: "深蓝" }];
      Object.assign(st.prompt, { entryMode: "custom", lang: "zh", aspect: "9:16", duration: 8, userBrief: "介绍一家微缩服装店的布局，只要陈列区、试衣区和收银台", mustKeep: "不出镜", avoidText: "人物、物流传送带", dirty: false, editedText: null });
      emit("selection");
    },
    applyHangtagReverseScenario() {
      st.includeWholeStyle = false;
      st.adoptedCaseId = null;
      st.selectedTraits = [
        {
          id: "boutique:material:纸板质感",
          caseId: "boutique",
          caseName: "微缩服装店",
          dim: "material",
          dimLabel: "表面材质",
          label: "纸板质感",
          value: "哑光纸板，薄层边缘露出厚度，层间有柔和接触阴影",
          scope: "仅材质参考",
        },
      ];
      st.locks = [];
      Object.assign(st.prompt, { entryMode: "custom", lang: "zh", userBrief: "正面近景的纸艺服装吊牌", mustKeep: "正面近景", avoidText: "", dirty: false, editedText: null });
      emit("selection");
    },
    buildBackendSelection(scopeObj) {
      const VALID = new Set(["layout", "type", "color", "material", "motion", "camera", "rhythm", "transition", "sound", "narrative"]);
      const dims = [...new Set(st.selectedTraits.map((t) => (VALID.has(t.dim) ? t.dim : "material")))];
      const entry = { scope: scopeObj };
      if (st.includeWholeStyle) entry.style = profile.id;
      else if (dims.length) entry.borrow = [{ asset: profile.id, dims }];
      else entry.style = profile.id;
      const mode = this.getSelectionMode();
      return {
        entries: [entry],
        locks: st.locks.filter((l) => VALID.has(l.dim)).map((l) => ({ dim: l.dim, note: `${l.label}：${l.value}`.slice(0, 120) })),
        exclude: String(st.prompt.avoidText || "").split(/[、,，;；\n]+/).map((s) => s.trim()).filter(Boolean),
        note: `[${profile.id}新版详情:${mode}] ${st.prompt.userBrief.trim() ? `文案:${st.prompt.userBrief.trim()} | ` : ""}策略:reference_only(不含未授权原媒体)`.slice(0, 380),
      };
    },
  };
}
