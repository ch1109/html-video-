/** 详情页里点开才用的几块：只借几项、冲突提示、提示词、并排比较。 */
import { looks, esc } from "./look-api.js";
import { copy } from "./look-apply.js";
import { findProfileCase } from "./look-v2-profiles.js";
import { renderV2CompareStage } from "./look-v2-stage.js";

export function panels({ ctx, env, body, store, profile, DIMS, toast }) {
  const { state } = store;

  const round2 = (n) => Math.round(n * 100) / 100;
  function openExtractor(caseId, opts = {}) {
    const item = findProfileCase(profile, caseId);
    if (!item?.traits?.length) return toast("该案例暂无可单独提取的结构化特点");
    const isVideo = ["video", "live_video", "ab_video"].includes(item.mediaType);
    const maxDur = isVideo && Number.isFinite(Number(item.duration)) && Number(item.duration) > 0 ? Number(item.duration) : 0;
    const maxDurInput = maxDur > 0 ? Math.floor(maxDur * 100) / 100 : 0;
    const rawPre = Array.isArray(opts.clipRange) && opts.clipRange.length === 2 ? opts.clipRange.map(Number) : null;
    const prefill = maxDur > 0 && rawPre && Number.isFinite(rawPre[0]) && Number.isFinite(rawPre[1]) && rawPre[0] >= 0 && rawPre[0] < rawPre[1] && rawPre[1] <= maxDur + 1e-6
      ? [round2(rawPre[0]), round2(Math.min(rawPre[1], maxDur))]
      : null;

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
        ${
          maxDur > 0
            ? `<div class="lk2-ext-clip">
                <label class="lk2-check-inline">
                  <input type="checkbox" id="lk2-clip-on"${prefill ? " checked" : ""}>
                  <span>只借用其中一段（左闭右开 [起点, 终点)）</span>
                </label>
                <div class="lk2-ext-clip-row" id="lk2-clip-fields"${prefill ? "" : " hidden"}>
                  <label>起点（秒）<input type="number" class="lk2-input" id="lk2-clip-start" min="0" max="${maxDurInput}" step="0.01" value="${prefill ? prefill[0] : 0}"></label>
                  <span class="lk2-meta-text" aria-hidden="true">≤ t &lt;</span>
                  <label>终点（秒）<input type="number" class="lk2-input" id="lk2-clip-end" min="0" max="${maxDurInput}" step="0.01" value="${prefill ? prefill[1] : maxDurInput}"></label>
                </div>
                <p class="lk2-ext-clip-hint">片长 ${maxDur.toFixed(2)} 秒，须满足 0 ≤ 起点 &lt; 终点 ≤ ${maxDur.toFixed(2)} 秒。</p>
              </div>`
            : ""
        }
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
    const clipToggle = document.getElementById("lk2-clip-on");
    const clipFields = document.getElementById("lk2-clip-fields");
    clipToggle?.addEventListener("change", () => {
      if (clipFields) clipFields.hidden = !clipToggle.checked;
    });
    document.getElementById("lk2-ext-ok")?.addEventListener("click", () => {
      const picks = [...document.querySelectorAll("[data-ti]:checked")].map((el) => item.traits[Number(el.dataset.ti)]);
      if (!picks.length) return toast("请至少勾选一项", true);
      let clipRange = null;
      if (maxDur > 0 && clipToggle?.checked) {
        const sRaw = document.getElementById("lk2-clip-start")?.value?.trim() ?? "";
        const eRaw = document.getElementById("lk2-clip-end")?.value?.trim() ?? "";
        const sNum = sRaw === "" ? NaN : Number(sRaw);
        const eNum = eRaw === "" ? NaN : Number(eRaw);
        if (!Number.isFinite(sNum) || !Number.isFinite(eNum)) {
          return toast("请输入有效的起止秒数", true);
        }
        const start = round2(sNum);
        const end = round2(eNum);
        if (start < 0 || start >= end || end > maxDur + 1e-6) {
          return toast(`片段范围须满足 0 ≤ 起点 < 终点 ≤ ${maxDur.toFixed(2)} 秒（左闭右开）`, true);
        }
        clipRange = [start, end];
      }
      const onlyPartial = document.querySelector('input[name="lk2-em"]:checked')?.value === "partial";
      ctx.closeModal();
      let conflict = false;
      picks.forEach((t, idx) => {
        const res = store.addTrait(
          { styleId: item.styleId, caseId: item.id, caseName: item.title, dim: t.dim, label: t.label, value: t.value, scope: t.scope, clipRange },
          { onlyPartial: onlyPartial && idx === 0 }
        );
        if (res.conflict) conflict = true;
      });
      const rangeMsg = clipRange ? `（${clipRange[0]}–${clipRange[1]} 秒）` : "";
      if (!conflict) toast(onlyPartial ? `仅使用「${item.title}」的 ${picks.map((x) => x.label).join("、")}${rangeMsg}` : `已叠加 ${picks.length} 项特点${rangeMsg}`);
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

  const TARGETS = [["general", "通用"], ["video", "视频生成"], ["image", "图片生成"], ["code", "代码动画"]];
  function renderPromptDesk(host) {
    const p = state.prompt, press = (k, x, name) => `<button type="button" class="lk2-seg-btn" data-set="${k}:${x}" aria-pressed="${p[k] === x}">${name}</button>`;
    const pick = (k, name, rows) => `<label class="lk2-inline-label">${name} <select class="lk2-select" data-pf="${k}">${rows.map(([x, n]) => `<option value="${x}"${String(p[k]) === String(x) ? " selected" : ""}>${n}</option>`).join("")}</select></label>`;
    host.innerHTML = `
      <div class="lk2-prompt-desk">
        <div class="lk2-prompt-top">
          <div><p class="lk2-meta-text">现在选的是：<strong data-now>${esc(store.getSelectionSummary())}</strong></p></div>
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
      ${p.error ? `<p class="lk2-warn-line" role="alert"><span>${esc(p.error)}</span>${p.lang === "en" ? ` <button type="button" class="lk2-link" data-pa="to-zh">切回中文</button>` : ""}</p>` : `<textarea class="lk2-prompt-ta" id="lk2-ptext" rows="10" spellcheck="false" aria-label="提示词，可以直接改"${p.loading ? " aria-busy=\"true\"" : ""}>${esc(now)}</textarea>`}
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
    on("to-zh", () => {
      store.setPrompt({ lang: "zh" });
      const desk = body.querySelector("#lk2-prompt-host");
      if (desk) {
        renderPromptDesk(desk);
        desk.querySelector('[data-set="lang:zh"]')?.focus();
      }
    });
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
      syncMode: preset.syncMode, anchors: preset.anchors,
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
        else { store.viewCase(c.id); store.adoptCase(c.id); toast(`已选用「${c.title}」`); }
      })
    );
    host.querySelectorAll("[data-ext]").forEach((b) => b.addEventListener("click", () => openExtractor(b.dataset.ext)));
  }

  const selected = () => { const n = body.querySelector("[data-now]"); if (n) n.textContent = store.getSelectionSummary(); };
  return { selected, openExtractor, showConflictModal, renderPromptDesk, drawPrompt, copyPrompt, renderComparePanel };
}
