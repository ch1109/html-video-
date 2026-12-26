/** 新版详情页：大画面、案例切换、并排比较、只取几项特点、提示词，再用到作品。内容来自后端 page，缺的照实写。 */

import { looks, esc } from "./look-api.js";
import { copy, openApply } from "./look-apply.js";
import { openLike } from "./look-like.js";
import { buildProfile, findProfileCase } from "./look-v2-profiles.js";
import { createV2Store } from "./look-v2-engine.js";
import { renderV2CompareStage, renderV2PrimaryStage, stopAllMedia } from "./look-v2-stage.js";

export async function detailViewV2(v, id, { fallbackLegacy } = {}) {
  const { body, data, env, ctx } = v;
  const d = await looks.get(id);
  if (!body.isConnected) return;
  looks.act("seen", { id }).then((u) => { data.user = u; }, () => {});

  const profile = buildProfile(d), DIMS = data.dims;
  const store = createV2Store(profile, d, data.user?.favorites || [], DIMS);
  const { state } = store;
  const order = v.memory.order || [];
  const at = order.indexOf(id);

  const toast = (msg, err = false) => ctx.toast(msg, err);

  // Esc 优先退出对照模式（不干扰 modal）
  const onKeyDown = (e) => {
    if (e.key !== "Escape") return;
    const modal = document.getElementById("modal-backdrop");
    if (modal && !modal.hidden) return;
    if (state.compareOpen) {
      e.preventDefault();
      store.closeCompare();
    }
  };
  document.addEventListener("keydown", onKeyDown);

  const cleanup = () => {
    document.removeEventListener("keydown", onKeyDown);
    stopAllMedia(body);
  };
  v.cleanups.push(cleanup);

  function renderSelectionHtml() {
    const mode = store.getSelectionMode();
    const adopted = state.adoptedCaseId ? findProfileCase(profile, state.adoptedCaseId) : null;
    const chips = [];
    if (state.includeWholeStyle) {
      chips.push(`<span class="lk2-sel-chip is-whole">整套${esc(profile.name)}${adopted ? ` · 参考「${esc(adopted.shortTitle || adopted.title)}」` : ""}<button type="button" data-sel="drop-whole" aria-label="移出整套风格">×</button></span>`);
    }
    state.selectedTraits.forEach((t) => {
      chips.push(`<span class="lk2-sel-chip is-trait">${esc(t.caseName)}的${esc(t.label || t.dimLabel)}<button type="button" data-rm-trait="${esc(t.id)}" aria-label="移除">×</button></span>`);
    });
    state.locks.forEach((l) => {
      chips.push(`<span class="lk2-sel-chip is-lock">已锁：${esc(l.label)}「${esc(l.value)}」<button type="button" data-unlock="${esc(l.dim)}" aria-label="解除锁定">×</button></span>`);
    });
    return `
      <div class="lk2-sel-box mode-${mode}" data-testid="lk2-selection">
        <div class="lk2-sel-head">
          <span>${mode === "partial" ? "仅使用局部特点（不带入未选视角与原案例内容）" : "当前创作选择"}</span>
          ${state.undoStack.length ? `<button type="button" class="lk2-link" data-sel="undo">撤销上次</button>` : ""}
        </div>
        <div class="lk2-sel-chips">
          ${chips.length ? chips.join("") : `<span class="lk2-meta-text">暂未选择任何内容</span>`}
          ${!state.includeWholeStyle ? `<button type="button" class="lk2-link" data-sel="add-whole">＋ 加回整套风格</button>` : ""}
        </div>
      </div>
    `;
  }

  // 技法分三个版本，风格分三层。有几份放几份，缺的写明缺什么，不拿别的画面顶替
  const GAP = {
    applied: ["还没有像样的实际应用", "现在能看的只有原理。做一段能换成你内容的样片，已经列进待办。"],
    film: ["还没找到用到它的真实作品", "要有人看过原片、写明从第几秒看起，才会放在这里。"],
    principle: ["没有单独的原理演示", "直接看实际应用就能明白它怎么动。"],
    watch: ["还没有真实作品", "目前只有库里自己的画面。真实作品要看过原片、标好时间才放进来。"],
  };
  const LAYER = profile.kind === "style", films = profile.cases.filter((c) => c.grade === "film");
  let gap = "";
  const grade = () => gap || store.getViewingCase()?.grade || "";
  function versionTabs() {
    const st = profile.slots.state || {}, keys = LAYER ? ["watch", "read", "make"] : ["principle", "applied", "film"].filter((k) => k in st);
    if (profile.kind === "tech" || !keys.length || profile.mode === "sound") return "";
    const n = (k) => profile.cases.filter((c) => c.grade === k).length, note = (k) => (LAYER ? (k === "watch" ? (films.length ? `${films.length} 段` : "缺真实作品") : { full: "", part: "不完整", none: "缺" }[st[k]]) : n(k) ? `${n(k)} 个` : "缺");
    const on = (k) => (LAYER ? k === "watch" && state.stageMode !== "live" || k === "make" && state.stageMode === "live" : grade() === k);
    return `<div class="lk2-versions" role="group" aria-label="${LAYER ? "三层看法" : "三个版本"}">${keys.map((k) => `<button type="button" data-ver="${k}" aria-pressed="${on(k)}"><b>${esc(profile.slots.names[k])}</b><small>${note(k)}</small></button>`).join("")}</div>`;
  }
  function openVersion(k) {
    if (LAYER && k === "read") return body.querySelector("#lk2-read")?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    if (LAYER && k === "make") {
      gap = "";
      const own = profile.cases.find((c) => c.stageUrl && c.styleId === profile.id && c.params);
      if (!own) { render(); return body.querySelector("#lk2-prompt-host").scrollIntoView({ block: "start" }); }
      state.viewingCaseId = own.id; state.stageMode = "live"; return render();
    }
    const hit = LAYER ? films[0] : profile.cases.find((c) => c.grade === k);
    gap = hit ? "" : k;
    if (hit && store.getViewingCase()?.id !== hit.id) return store.viewCase(hit.id);
    state.stageMode = "video"; render();
  }
  // 真实作品不存截图，用时间和作品名代替
  const pic = (c, alt = "") => (c.posterUrl || c.imageUrl ? `<img src="${esc(c.posterUrl || c.imageUrl)}" alt="${esc(alt)}" loading="lazy">` : `<i class="lk2-nopic">${esc(c.by || c.title)}</i>`);
  const gapBox = () => `<div class="lk2-stage-frame lk2-gap"><h2>${GAP[gap][0]}</h2><p>${GAP[gap][1]}</p></div>`;
  const likeName = () => { const k = store.getViewingCase()?.mediaType; return k === "image" || k === "before_after" ? "我喜欢这个画面" : profile.mode === "sound" ? "我喜欢这个声音" : "我喜欢这几秒"; };
  function like() {
    const c = store.getViewingCase(), film = c?.mediaType === "film", el = body.querySelector(".lk2-video");
    openLike(v, { title: likeName(), ...(film ? { ref: c.media.slice(5), range: [c.from, c.to], name: c.title, url: c.url } : { ref: c?.styleId || profile.id, at: el?.currentTime, total: profile.mode === "sound" ? 0 : el?.duration || 0, name: c?.title }) });
  }

  function openExtractor(caseId) {
    const item = findProfileCase(profile, caseId);
    if (!item?.traits?.length) return toast("该案例暂无可单独提取的结构化特点");
    ctx.openModal(
      `只用「${item.title}」的部分特点`,
      `<div class="lk2-ext">
        <div class="lk2-ext-head">
          ${item.posterUrl || item.imageUrl ? `<img src="${esc(item.posterUrl || item.imageUrl)}" alt="${esc(item.title)}">` : ""}
          <div><strong>${esc(item.title)}</strong><p class="lk2-meta-text">勾选你想借鉴的部分。未勾选的特征与原案例题材、剧情都不会进入提示词或项目。</p></div>
        </div>
        <div class="lk2-ext-list">
          ${item.traits
            .map(
              (t, i) => `
              <label class="lk2-ext-item">
                <input type="checkbox" data-ti="${i}">
                <div>
                  <div class="lk2-ext-row"><strong>${esc(t.label)}</strong><span class="lk2-tag">${esc(DIMS[t.dim] || t.dim)}</span></div>
                  <p>${esc(t.value)}</p>
                  <small>范围：${esc(t.scope || "通用")}</small>
                </div>
              </label>`
            )
            .join("")}
        </div>
        <div class="lk2-ext-mode">
          <label><input type="radio" name="lk2-em" value="partial" checked> <strong>只用所选特点</strong>（移出整套风格，严格隔离）</label>
          <label><input type="radio" name="lk2-em" value="overlay"> <strong>叠加到当前选择</strong>（保留整套风格）</label>
        </div>
        <div class="form-foot">
          <button type="button" class="btn" data-lk2-close>取消</button>
          <button type="button" class="btn btn-primary" id="lk2-ext-ok">确认使用所选特点</button>
        </div>
      </div>`
    );
    document.getElementById("modal-dialog")?.classList.add("modal-wide");
    document.querySelector("[data-lk2-close]")?.addEventListener("click", () => ctx.closeModal());
    document.getElementById("lk2-ext-ok")?.addEventListener("click", () => {
      const picks = [...document.querySelectorAll("[data-ti]:checked")].map((el) => item.traits[Number(el.dataset.ti)]);
      if (!picks.length) return toast("请至少勾选一项", true);
      const onlyPartial = document.querySelector('input[name="lk2-em"]:checked')?.value === "partial";
      ctx.closeModal();
      let conflict = false;
      picks.forEach((t, idx) => {
        const res = store.addTrait({ styleId: item.styleId, caseId: item.id, caseName: item.title, dim: t.dim, label: t.label, value: t.value, scope: t.scope }, { onlyPartial: onlyPartial && idx === 0 });
        if (res.conflict) conflict = true;
      });
      if (!conflict) toast(onlyPartial ? `仅使用「${item.title}」的 ${picks.map((x) => x.label).join("、")}` : `已叠加 ${picks.length} 项特点`);
    });
  }

  function showConflictModal() {
    const c = state.pendingConflict;
    if (!c) return;
    const { incoming, existing, isLocked, lockObj } = c;
    ctx.openModal(
      isLocked ? `「${incoming.dimLabel}」已被锁定` : `「${incoming.dimLabel}」已有选择`,
      `<div class="lk2-stack">
        <p>准备从「<strong>${esc(incoming.caseName)}</strong>」加入新的${esc(incoming.dimLabel)}，与现有设置冲突：</p>
        <div class="lk2-conflict-grid">
          <div class="lk2-conflict-box"><span class="lk2-eyebrow">${isLocked ? "当前锁定项" : "当前已选"}</span><strong>${esc(isLocked ? lockObj.label : existing.label)}</strong><p>${esc(isLocked ? lockObj.value : existing.value)}</p></div>
          <div class="lk2-conflict-box is-new"><span class="lk2-eyebrow">准备加入</span><strong>${esc(incoming.label)}</strong><p>${esc(incoming.value)}</p></div>
        </div>
        <div class="form-foot">
          <button type="button" class="btn" data-cf="cancel">保留原值</button>
          <button type="button" class="btn btn-primary" data-cf="replace">${isLocked ? "解锁并替换" : "替换为新值"}</button>
        </div>
      </div>`
    );
    document.querySelectorAll("[data-cf]").forEach((b) =>
      b.addEventListener("click", () => {
        const act = b.dataset.cf;
        ctx.closeModal();
        store.resolveConflict(act);
        if (act === "cancel") toast("已保留原值，未改动现有设置");
      })
    );
  }

  /** 用到作品：和库里其他入口同一条路，先看会改什么、有没有冲突，再写入，写完可撤销。 */
  async function use() {
    if (store.getSelectionMode() === "empty") return toast("先选整套风格，或至少选一项特点", true);
    if (!store.canApply()) { toast("这一条还不能直接写进作品，先复制指令用"); return body.querySelector("#lk2-prompt-host")?.scrollIntoView({ block: "start" }); }
    store.toMix();
    if (env.onChoose) return env.onChoose([profile.name]);
    try { await openApply(v); } catch (e) { toast(e.message, true); }
  }

  const TARGETS = [["general", "通用"], ["video", "视频生成"], ["image", "图片生成"], ["code", "代码动画"]];
  function renderPromptDesk(host) {
    const p = state.prompt, press = (k, x, name) => `<button type="button" class="lk2-seg-btn" data-set="${k}:${x}" aria-pressed="${p[k] === x}">${name}</button>`;
    const pick = (k, name, rows) => `<label class="lk2-inline-label">${name} <select class="lk2-select" data-pf="${k}">${rows.map(([x, n]) => `<option value="${x}"${String(p[k]) === String(x) ? " selected" : ""}>${n}</option>`).join("")}</select></label>`;
    host.innerHTML = `
      <div class="lk2-prompt-desk">
        <div class="lk2-prompt-top">
          <div><h2 class="lk2-sec-h">提示词</h2><p class="lk2-meta-text">现在选的是：<strong>${esc(store.getSelectionSummary())}</strong></p></div>
          <div class="lk2-prompt-ctrls">
            <div class="lk2-seg-group" role="group" aria-label="给什么工具用">${TARGETS.map(([k, n]) => press("target", k, n)).join("")}</div>
            <div class="lk2-seg-group" role="group" aria-label="语言">${press("lang", "zh", "中文")}${press("lang", "en", "English")}</div>
          </div>
        </div>
        ${p.target === "general" ? "" : `<div class="lk2-subbar"><div class="lk2-inline-row">${pick("aspect", "画幅", [["16:9", "横屏 16:9"], ["9:16", "竖屏 9:16"], ["1:1", "方形 1:1"]])}${p.target === "image" ? "" : pick("duration", "时长", [5, 8, 10, 12, 15].map((s) => [s, `${s} 秒`]))}</div></div>`}
        <div class="lk2-form-grid">
          <label class="lk2-wide">我要做的内容<textarea class="lk2-textarea" rows="2" maxlength="2000" data-pf="brief" placeholder="主题、场景或脚本。不填就留【主题】给你替换">${esc(p.brief)}</textarea></label>
          <label>必须保留<input class="lk2-input" maxlength="600" data-pf="keep" value="${esc(p.keep)}" placeholder="例如：品牌色深蓝"></label>
          <label>不要出现<input class="lk2-input" maxlength="600" data-pf="avoid" value="${esc(p.avoid)}" placeholder="例如：人物、翻页"></label>
        </div>
        <div data-pbox></div>
      </div>`;
    host.querySelectorAll("[data-set]").forEach((b) => b.addEventListener("click", () => { const [k, x] = b.dataset.set.split(":"); store.setPrompt({ [k]: x }); renderPromptDesk(host); host.querySelector(`[data-set="${k}:${x}"]`)?.focus(); }));
    let wait = 0;
    host.querySelectorAll("[data-pf]").forEach((el) => el.addEventListener(el.tagName === "SELECT" ? "change" : "input", () => {
      clearTimeout(wait);
      const next = { [el.dataset.pf]: el.dataset.pf === "duration" ? Number(el.value) : el.value };
      if (el.tagName === "SELECT") return store.setPrompt(next);
      p[el.dataset.pf] = el.value;
      wait = setTimeout(() => store.setPrompt(next), 350);
    }));
    drawPrompt();
  }

  /** 只换指令那一块，正在打字的输入框不动。 */
  function drawPrompt() {
    const box = body.querySelector("[data-pbox]"), p = state.prompt;
    if (!box) return;
    const now = store.getActivePromptText();
    box.innerHTML = `
      ${p.previous ? `<div class="lk2-draft-bar"><span>你改过的那一版还留着</span><button type="button" class="lk2-link" data-pa="restore">找回</button><button type="button" class="lk2-link" data-pa="dismiss">不要了</button></div>` : ""}
      ${p.error ? `<p class="lk2-warn-line" role="alert">${esc(p.error)}</p>` : `<textarea class="lk2-prompt-ta" id="lk2-ptext" rows="10" spellcheck="false" aria-label="提示词，可以直接改"${p.loading ? " aria-busy=\"true\"" : ""}>${esc(now)}</textarea>`}
      <div class="lk2-prompt-foot">
        <span class="lk2-meta-text" data-pstat>${p.edited === null ? "改上面的选项会重新生成" : "已手动修改，只影响复制，不写进作品"}</span>
        <div class="lk2-btn-row"><button type="button" class="lk2-btn" data-pa="reset"${p.edited === null ? " hidden" : ""}>恢复自动生成</button><button type="button" class="lk2-btn" data-pa="copy"${p.error || p.loading ? " disabled" : ""}>复制提示词</button></div>
      </div>`;
    const ta = box.querySelector("#lk2-ptext"), on = (k, f) => box.querySelector(`[data-pa=${k}]`)?.addEventListener("click", f);
    ta?.addEventListener("input", () => { p.edited = ta.value === p.text ? null : ta.value; box.querySelector("[data-pa=reset]").hidden = p.edited === null; box.querySelector("[data-pstat]").textContent = p.edited === null ? "改上面的选项会重新生成" : "已手动修改，只影响复制，不写进作品"; });
    on("restore", () => { p.edited = p.previous; p.previous = null; drawPrompt(); });
    on("dismiss", () => { p.previous = null; drawPrompt(); });
    on("reset", () => { p.edited = null; drawPrompt(); });
    on("copy", copyPrompt);
  }
  function copyPrompt() {
    if (!store.getActivePromptText()) return toast("提示词还在生成，稍等一下再点", true);
    copy(ctx, store.getActivePromptText(), "已复制提示词");
    looks.act("copied", { id: profile.id }).catch(() => {});
  }

  function renderComparePanel(host) {
    const preset = profile.comparisons.find((p) => p.id === state.comparePresetId) || profile.comparisons[0];
    if (!preset) return;
    const itemA = findProfileCase(profile, state.compareA) || findProfileCase(profile, preset.defaultA);
    const itemB = findProfileCase(profile, state.compareB) || findProfileCase(profile, preset.defaultB);
    const canSlide = Boolean(preset.aligned && itemA?.mediaType === "image" && itemB?.mediaType === "image");

    host.innerHTML = `
      <section class="lk2-cmp-panel" aria-label="并排对照台">
        <div class="lk2-cmp-bar">
          <div class="lk2-seg-group">
            ${profile.comparisons
              .map((pr) => `<button type="button" class="lk2-seg-btn" data-cp="${pr.id}" aria-pressed="${pr.id === preset.id}">${esc(pr.title)}<small> · ${esc(pr.subtitle)}</small></button>`)
              .join("")}
          </div>
          <div class="lk2-inline-row">
            ${
              canSlide
                ? `<div class="lk2-seg-group"><button type="button" class="lk2-seg-btn" data-cm="side" aria-pressed="${state.compareViewMode === "side"}">并排</button><button type="button" class="lk2-seg-btn" data-cm="slider" aria-pressed="${state.compareViewMode === "slider"}">滑杆分割</button></div>`
                : ""
            }
            <button type="button" class="lk2-btn lk2-btn-sm" data-c-close>退出对照（Esc）</button>
          </div>
        </div>
        ${preset.fixedNote ? `<div class="lk2-cmp-note">${esc(preset.fixedNote)}</div>` : ""}
        <div id="lk2-cmp-stage"></div>
        <div class="lk2-cmp-judge">
          <div class="lk2-cmp-points">
            ${preset.commonPoint ? `<div><span class="lk2-eyebrow">共同点</span><p>${esc(preset.commonPoint)}</p></div>` : ""}
            ${preset.diffPoints.length ? `<div><span class="lk2-eyebrow">差在哪</span><ul>${preset.diffPoints.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
          </div>
          <div class="lk2-cmp-acts">
            <div class="lk2-cmp-side">
              <span class="lk2-meta-text">A：${esc(itemA?.title || "")}</span>
              <div class="lk2-btn-row">
                <button type="button" class="lk2-btn lk2-btn-sm" data-pick="${esc(itemA?.id)}">选用 A</button>
                ${itemA?.traits?.length ? `<button type="button" class="lk2-btn lk2-btn-sm" data-ext="${esc(itemA.id)}">只用 A 特点</button>` : ""}
              </div>
            </div>
            <div class="lk2-cmp-side">
              <select class="lk2-select" data-swap-b aria-label="更换对照 B">
                ${preset.candidatesB.map((cid) => { const c = findProfileCase(profile, cid); return c ? `<option value="${esc(cid)}"${cid === itemB?.id ? " selected" : ""}>${esc(c.title)}</option>` : ""; }).join("")}
              </select>
              <div class="lk2-btn-row">
                <button type="button" class="lk2-btn lk2-btn-sm" data-pick="${esc(itemB?.id)}">选用 B</button>
                ${itemB?.traits?.length ? `<button type="button" class="lk2-btn lk2-btn-sm" data-ext="${esc(itemB.id)}">只用 B 特点</button>` : ""}
              </div>
            </div>
          </div>
        </div>
      </section>
    `;
    renderV2CompareStage(host.querySelector("#lk2-cmp-stage"), {
      itemA, itemB, aligned: preset.aligned, viewMode: state.compareViewMode, sliderPos: state.compareSliderPos,
      onSliderChange: (val) => { state.compareSliderPos = val; },
    });
    host.querySelectorAll("[data-cp]").forEach((b) =>
      b.addEventListener("click", () => {
        const pr = profile.comparisons.find((x) => x.id === b.dataset.cp);
        if (!pr) return;
        state.comparePresetId = pr.id;
        state.compareA = pr.defaultA;
        state.compareB = pr.defaultB;
        state.compareViewMode = pr.aligned ? "slider" : "side";
        renderComparePanel(host);
      })
    );
    host.querySelectorAll("[data-cm]").forEach((b) =>
      b.addEventListener("click", () => { state.compareViewMode = b.dataset.cm; renderComparePanel(host); })
    );
    host.querySelector("[data-swap-b]")?.addEventListener("change", (e) => {
      state.compareB = e.target.value;
      renderComparePanel(host);
      toast("已更换右侧对照项，原选择不受影响");
    });
    host.querySelector("[data-c-close]")?.addEventListener("click", () => store.closeCompare());
    host.querySelectorAll("[data-pick]").forEach((b) =>
      b.addEventListener("click", () => {
        const c = findProfileCase(profile, b.dataset.pick);
        if (!c) return;
        if (c.styleId !== profile.id) env.go({ id: c.styleId });
        else { store.adoptCase(c.id); store.viewCase(c.id); toast(`已选用「${c.title}」`); }
      })
    );
    host.querySelectorAll("[data-ext]").forEach((b) => b.addEventListener("click", () => openExtractor(b.dataset.ext)));
  }

  function render() {
    stopAllMedia(body);
    const viewing = store.getViewingCase();
    const cases = profile.cases || [];
    const canCompare = profile.comparisons?.length > 0;
    const isAdopted = viewing && state.adoptedCaseId === viewing.id;
    const showCaseGrid = cases.length > 1 && profile.mode !== "sound";
    const showSoundSection = false;
    const showComparisons = Boolean(profile.comparisons?.length);
    const showNear = Boolean(profile.nearStyles?.length);
    const showSecondSec = showCaseGrid || showSoundSection || showComparisons || showNear;
    const secondHeading = showSoundSection
      ? `可对照音轨 <span class="lk2-count">${cases.length}</span>`
      : showCaseGrid
        ? `精选案例 <span class="lk2-count">${cases.length}</span>`
        : showNear
          ? `${LAYER ? "对照与相近风格" : "容易混的几条"} <span class="lk2-count">${profile.nearStyles.length}</span>`
          : `快速对照`;
    const secondSub = showSoundSection
      ? "切换试听不同音轨不会改动你的选择与文案。"
      : showCaseGrid
        ? "切换着看，不会改动你已经选的。"
        : "同一个专业库里的几条，可以并排比。";

    body.innerHTML = `
      <article class="lk2-page" data-id="${esc(id)}">
        <div class="lk2-topbar">
          <div class="lk2-topbar-left">
            <button type="button" class="lk2-back" data-nav="back">← 返回</button>
            ${at >= 0 && order.length > 1 ? `<div class="lk2-step-nav"><button type="button" class="lk2-back" data-step="-1"${at ? "" : " disabled"}>上一条</button><button type="button" class="lk2-back" data-step="1"${at < order.length - 1 ? "" : " disabled"}>下一条</button></div>` : ""}
          </div>
          <div class="lk2-topbar-right">
            <span class="lk2-meta-text">${esc(profile.category)}</span>
            <button type="button" class="lk2-back lk2-fallback-btn" data-nav="legacy">切回旧版详情</button>
          </div>
        </div>

        ${
          state.compareOpen && canCompare
            ? `<div id="lk2-compare-host"></div>`
            : `<section class="lk2-hero">
                <div class="lk2-stage-col">
                  ${versionTabs()}
                  <div id="lk2-primary-stage">${gap ? gapBox() : ""}</div>
                  ${
                    cases.length > 1 && profile.mode !== "sound"
                      ? `<div class="lk2-thumb-strip" role="group" aria-label="换一个画面看">
                          ${cases
                            .map(
                              (c) => `<button type="button" class="lk2-thumb${c.id === viewing?.id ? " is-active" : ""}" data-thumb="${esc(c.id)}" aria-pressed="${c.id === viewing?.id}">
                                ${pic(c)}
                                <span>${esc(c.shortTitle || c.title)}</span>
                              </button>`
                            )
                            .join("")}
                        </div>`
                      : ""
                  }
                </div>
                <aside class="lk2-summary-col">
                  <div>
                    <span class="lk2-kind-label">${esc(`${profile.kindName} · ${profile.category}`)}</span>
                    <div class="lk2-name-row">
                      <h1 tabindex="-1">${esc(profile.name)}</h1>
                      ${profile.enName ? `<span class="lk2-en">${esc(profile.enName)}</span>` : ""}
                    </div>
                    <p class="lk2-def">${esc(profile.definition)}</p>
                  </div>
                  <ul class="lk2-traits">${profile.coreTraits.map((t) => `<li${t.label ? "" : ` class="is-plain"`}>${t.label ? `<strong>${esc(t.label)}</strong>` : ""}<span>${esc(t.text)}</span></li>`).join("")}</ul>
                  <div class="lk2-fit">
                    <span class="lk2-eyebrow">适合用于</span>
                    <p>${profile.fitTasks.length ? `${esc(profile.fitTasks.join("、"))}。` : "还没写。"}</p>
                    ${profile.fitLimit ? `<p class="lk2-meta-text">不适合：${esc(profile.fitLimit.replace(/^不适合/, ""))}</p>` : ""}
                  </div>
                  ${
                    viewing
                      ? `<div class="lk2-cur-case">
                          <div class="lk2-cur-head"><span class="lk2-eyebrow">正在看</span><span class="lk2-meta-text">${esc(viewing.sourceLabel)}</span></div>
                          <div class="lk2-cur-title"><strong>${esc(viewing.title)}</strong><span>${esc(viewing.durationLabel || "")}</span></div>
                          <p>${esc(viewing.storyNote)}</p>
                          <div class="lk2-cur-acts">
                            ${viewing.traits?.length ? `<button type="button" class="lk2-link" data-act="extract">只用这一版的部分特点</button>` : ""}
                            <button type="button" class="lk2-link" data-act="adopt">${isAdopted ? "已选用此版参考" : "选用此版"}</button>
                          </div>
                        </div>`
                      : ""
                  }
                  ${renderSelectionHtml()}
                  <div class="lk2-cta-wrap">
                    ${store.canApply() ? `<button type="button" class="lk2-btn lk2-btn-primary lk2-btn-lg" data-act="apply">${esc(store.getPrimaryCtaLabel())}</button>` : `<button type="button" class="lk2-btn lk2-btn-primary lk2-btn-lg" data-act="copy">复制提示词</button>`}
                    ${viewing && profile.kind !== "tech" ? `<button type="button" class="lk2-btn lk2-btn-lg" data-act="like">${likeName()}</button>` : ""}
                    <div class="lk2-cta-sub">
                      ${store.canApply() ? `<button type="button" class="lk2-btn" data-act="copy">复制提示词</button>` : ""}
                      <button type="button" class="lk2-btn" data-act="compare"${canCompare ? "" : " disabled"}>并排比较</button>
                      <button type="button" class="lk2-btn" data-act="fav" aria-pressed="${state.favStyle}">${state.favStyle ? "已收藏" : "收藏"}</button>
                    </div>
                  </div>
                </aside>
              </section>`
        }

        ${
          showSecondSec
            ? `<section class="lk2-sec">
                <div class="lk2-sec-head">
                  <div>
                    <h2 class="lk2-sec-h">${secondHeading}</h2>
                    <p class="lk2-meta-text">${secondSub}</p>
                  </div>
                </div>
                ${
                  showComparisons
                    ? `<div class="lk2-preset-strip"><span class="lk2-meta-text">快速对照：</span>${profile.comparisons.map((pr) => `<button type="button" class="lk2-preset-btn" data-open-pr="${pr.id}"><strong>${esc(pr.title)}</strong><span>${esc(pr.subtitle)}</span></button>`).join("")}</div>`
                    : ""
                }
                ${
                  showCaseGrid
                    ? `<div class="lk2-card-grid" style="--cols:${Math.min(cases.length, 4)}">
                        ${cases
                          .map(
                            (c) => `<article class="lk2-card${c.id === viewing?.id ? " is-viewing" : ""}${c.id === state.adoptedCaseId ? " is-adopted" : ""}">
                              <button type="button" class="lk2-card-media" data-thumb="${esc(c.id)}">
                                ${pic(c, c.title)}
                                <span class="lk2-card-badge">${esc(c.durationLabel || c.topicTag || "")}</span>
                                ${c.id === state.adoptedCaseId ? `<span class="lk2-state-dot is-on">已选用</span>` : c.id === viewing?.id ? `<span class="lk2-state-dot">正在看</span>` : ""}
                              </button>
                              <div class="lk2-card-body">
                                <strong>${esc(c.title)}</strong>
                                <span class="lk2-meta-text">${esc(c.sourceLabel)}</span>
                                <p>${esc(c.highlights || c.storyNote || "")}</p>
                                <div class="lk2-card-acts">
                                  ${c.traits?.length ? `<button type="button" class="lk2-mini-btn" data-card-ext="${esc(c.id)}">只用部分特点</button>` : ""}
                                  ${canCompare ? `<button type="button" class="lk2-mini-btn" data-card-cmp="${esc(c.id)}">比较</button>` : ""}
                                  <button type="button" class="lk2-mini-btn" data-card-fav="${esc(c.id)}" aria-pressed="${Boolean(state.favCases[c.id])}">${state.favCases[c.id] ? "已藏" : "收藏"}</button>
                                </div>
                              </div>
                            </article>`
                          )
                          .join("")}
                      </div>`
                    : ""
                }
                ${
                  showNear
                    ? `<div class="lk2-near-wrap${showCaseGrid ? "" : " is-solo"}">
                        ${showCaseGrid ? `<h3>相近的几条</h3>` : ""}
                        <div class="lk2-near-grid" style="--cols:${Math.min(Math.max(profile.nearStyles.length, 2), 4)}">
                          ${profile.nearStyles
                            .map((ns) => {
                              const hasCmp = profile.comparisons.some((p) => p.candidatesB.includes(ns.id));
                              return `<article class="lk2-near-card" data-near-id="${esc(ns.styleId)}">
                                <button type="button" class="lk2-near-card-media" data-open-style="${esc(ns.styleId)}" aria-label="查看 ${esc(ns.styleId)} ${esc(ns.styleName)}">
                                  <img src="${esc(ns.posterUrl || ns.imageUrl)}" alt="${esc(ns.title)}" loading="lazy">
                                </button>
                                <div class="lk2-near-body">
                                  <button type="button" class="lk2-near-title" data-open-style="${esc(ns.styleId)}"><strong>${esc(ns.styleName)}</strong></button>
                                  <span class="lk2-meta-text">${esc(ns.sourceLabel || "")}</span>
                                  <p>${esc(ns.diffSummary)}</p>
                                  <div class="lk2-near-acts">
                                    ${hasCmp ? `<button type="button" class="lk2-link" data-near-cmp="${esc(ns.id)}">并排比较</button>` : ""}
                                    <button type="button" class="lk2-link" data-open-style="${esc(ns.styleId)}">查看详情</button>
                                  </div>
                                </div>
                              </article>`;
                            })
                            .join("")}
                        </div>
                      </div>`
                    : ""
                }
              </section>`
            : ""
        }

        <section class="lk2-sec" id="lk2-prompt-host"></section>

        <section class="lk2-sec" id="lk2-read">
          <h2 class="lk2-sec-h">制作细节与来源</h2>
          <div class="lk2-acc">
            ${profile.whyItWorks ? `<details open><summary>为什么有效</summary><div class="lk2-acc-body"><p>${esc(profile.whyItWorks)}</p></div></details>` : ""}
            ${profile.howToMake?.length ? `<details><summary>怎么做</summary><div class="lk2-acc-body"><ul>${profile.howToMake.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div></details>` : ""}
            ${profile.commonPitfalls?.length ? `<details><summary>常见失败</summary><div class="lk2-acc-body"><ul>${profile.commonPitfalls.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div></details>` : ""}
            ${profile.techParams?.length ? `<details><summary>常用参数参考（${profile.techParams.length} 项）</summary><div class="lk2-acc-body"><table class="lk2-param-table"><thead><tr><th>参数</th><th>常用值</th><th>改了会怎样</th></tr></thead><tbody>${profile.techParams.map((tp) => `<tr><td><code>${esc(tp.name)}</code></td><td>${esc(tp.value || "")}</td><td>${esc(tp.effect || "")}</td></tr>`).join("")}</tbody></table></div></details>` : ""}
            <details>
              <summary>来源、授权和更多操作</summary>
              <div class="lk2-acc-body lk2-stack">
                ${viewing ? `<p class="lk2-meta-text">正在看的画面：${esc(viewing.sourceLabel)}${viewing.rightsName ? `，${esc(viewing.rightsName)}` : ""}${viewing.by ? `，${esc(viewing.by)}` : ""}</p>` : ""}
                <p class="lk2-meta-text">编号：<span class="mono">${esc(profile.id)}</span> · 修订 r${esc(d.asset.revision)}</p>${profile.blank.length || profile.slots.lack.length ? `<p class="lk2-meta-text">还缺：${esc([...profile.blank, ...profile.slots.lack].join("、"))}</p>` : ""}
                <div class="lk2-btn-row">
                  ${profile.hasSample ? `<button type="button" class="lk2-btn lk2-btn-sm" data-more="export-mp4">导出样片 MP4</button><button type="button" class="lk2-btn lk2-btn-sm" data-more="export-html">下载离线 HTML</button>` : ""}
                  <button type="button" class="lk2-btn lk2-btn-sm" data-nav="legacy">切回旧版完整详情</button>
                </div>
              </div>
            </details>
          </div>
        </section>
      </article>
    `;

    if (state.compareOpen && canCompare) {
      renderComparePanel(body.querySelector("#lk2-compare-host"));
    } else if (!gap) {
      renderV2PrimaryStage(body.querySelector("#lk2-primary-stage"), store, toast);
    }
    body.querySelectorAll("[data-ver]").forEach((b) => b.addEventListener("click", () => { openVersion(b.dataset.ver); body.querySelector(`[data-ver="${b.dataset.ver}"]`)?.focus({ preventScroll: true }); }));
    body.querySelector("[data-act=like]")?.addEventListener("click", like);
    renderPromptDesk(body.querySelector("#lk2-prompt-host"));

    // 绑定事件
    body.querySelector("[data-nav=back]")?.addEventListener("click", () => env.go({}));
    body.querySelectorAll("[data-step]").forEach((b) =>
      b.addEventListener("click", () => env.go({ id: order[at + Number(b.dataset.step)] }))
    );
    body.querySelector("[data-more=export-html]")?.addEventListener("click", async () => {
      try {
        toast("正在打包离线 HTML…");
        const r = await looks.act("clone", { id: profile.id, params: {}, aspect: state.viewingAspect });
        const u = URL.createObjectURL(new Blob([r.html], { type: "text/html" }));
        const a = document.createElement("a"); a.href = u; a.download = r.filename || `${profile.id}.html`; a.click();
        setTimeout(() => URL.revokeObjectURL(u), 4000);
        toast("已下载离线 HTML 模板");
      } catch (e) { toast(e.message, true); }
    });
    body.querySelector("[data-more=export-mp4]")?.addEventListener("click", async () => {
      try {
        toast("正在导出 MP4…");
        const r = await looks.act("export", { id: profile.id, params: {}, aspect: state.viewingAspect });
        toast(`导出完成：${r.width}×${r.height}`);
        window.open(r.url, "_blank", "noopener");
      } catch (e) { toast(e.message, true); }
    });
    body.querySelectorAll("[data-nav=legacy]").forEach((b) =>
      b.addEventListener("click", () => {
        try { localStorage.setItem("avs.look.detail.mode", "legacy"); } catch {}
        cleanup();
        const i = v.cleanups.indexOf(cleanup);
        if (i >= 0) v.cleanups.splice(i, 1);
        fallbackLegacy?.();
      })
    );
    body.querySelectorAll("[data-thumb]").forEach((b) =>
      b.addEventListener("click", () => { const back = gap; gap = ""; if (back && store.getViewingCase()?.id === b.dataset.thumb) render(); else store.viewCase(b.dataset.thumb); })
    );
    body.querySelector("[data-act=extract]")?.addEventListener("click", () => openExtractor(viewing.id));
    body.querySelector("[data-act=adopt]")?.addEventListener("click", () => { store.adoptCase(viewing.id); toast(`已选用「${viewing.title}」`); });
    body.querySelector("[data-act=apply]")?.addEventListener("click", use);
    body.querySelector("[data-act=copy]")?.addEventListener("click", copyPrompt);
    body.querySelector("[data-act=compare]")?.addEventListener("click", (e) => store.openCompare(profile.comparisons[0]?.id, null, null, e.currentTarget));
    body.querySelector("[data-act=fav]")?.addEventListener("click", () => store.toggleStyleFav(data));
    body.querySelector("[data-sel=drop-whole]")?.addEventListener("click", () => store.setIncludeWhole(false));
    body.querySelector("[data-sel=add-whole]")?.addEventListener("click", () => store.setIncludeWhole(true));
    body.querySelector("[data-sel=undo]")?.addEventListener("click", () => store.undo());
    body.querySelectorAll("[data-rm-trait]").forEach((b) => b.addEventListener("click", () => store.removeTrait(b.dataset.rmTrait)));
    body.querySelectorAll("[data-unlock]").forEach((b) => b.addEventListener("click", () => store.toggleLock(b.dataset.unlock, "")));
    body.querySelectorAll("[data-open-pr]").forEach((b) =>
      b.addEventListener("click", (e) => { store.openCompare(b.dataset.openPr, null, null, e.currentTarget); body.scrollIntoView({ behavior: "smooth" }); })
    );
    body.querySelectorAll("[data-card-ext]").forEach((b) => b.addEventListener("click", () => openExtractor(b.dataset.cardExt)));
    body.querySelectorAll("[data-card-cmp]").forEach((b) =>
      b.addEventListener("click", (e) => {
        const pr = profile.comparisons[0];
        if (pr) { store.openCompare(pr.id, viewing?.id === b.dataset.cardCmp ? pr.defaultA : viewing?.id, b.dataset.cardCmp, e.currentTarget); body.scrollIntoView({ behavior: "smooth" }); }
      })
    );
    body.querySelectorAll("[data-card-fav]").forEach((b) => b.addEventListener("click", () => store.toggleCaseFav(b.dataset.cardFav)));
    body.querySelectorAll("[data-near-cmp]").forEach((b) =>
      b.addEventListener("click", (e) => {
        const nearPr = profile.comparisons.find((p) => p.candidatesB.includes(b.dataset.nearCmp));
        if (nearPr) { store.openCompare(nearPr.id, nearPr.defaultA, b.dataset.nearCmp, e.currentTarget); body.scrollIntoView({ behavior: "smooth" }); }
      })
    );
    body.querySelectorAll("[data-open-style]").forEach((b) =>
      b.addEventListener("click", () => env.go({ id: b.dataset.openStyle }))
    );
  }

  store.subscribe((_s, reason) => {
    if (reason === "conflict") return showConflictModal();
    if (reason === "prompt") return drawPrompt();
    render();
    if (reason === "selection") store.setPrompt({});
  });

  render();
  store.refreshPrompt();
}
