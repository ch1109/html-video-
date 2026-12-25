/**
 * 新版「方案 A 详情页」（正式接入工作台，独立命名空间 .lk2-*，不破坏旧版 .lk-*）。
 * 支持：六类差异化媒介预览、原地展开双栏对照、独立变体组、局部提取与冲突保护、单一指令台、真实项目交接与一键回退旧版。
 */

import { looks, esc } from "./look-api.js";
import { copy } from "./look-apply.js";
import { DIM_LABELS, buildProfile, findProfileCase, mediaKindLabel } from "./look-v2-profiles.js";
import { createV2Store } from "./look-v2-engine.js";
import { renderV2CompareStage, renderV2PrimaryStage, stopAllMedia } from "./look-v2-stage.js";

export async function detailViewV2(v, id, { fallbackLegacy } = {}) {
  const { body, data, env, ctx } = v;
  const d = await looks.get(id);
  if (!body.isConnected) return;
  looks.act("seen", { id }).then((u) => { data.user = u; }, () => {});

  const profile = buildProfile(d, data);
  const store = createV2Store(profile, d, data.user?.favorites || []);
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
                  <div class="lk2-ext-row"><strong>${esc(t.label)}</strong><span class="lk2-tag">${esc(DIM_LABELS[t.dim] || t.dim)}</span></div>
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
        const res = store.addTrait({ caseId: item.id, caseName: item.title, dim: t.dim, label: t.label, value: t.value, scope: t.scope }, { onlyPartial: onlyPartial && idx === 0 });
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
          <button type="button" class="btn" data-cf="split_shot">分配到不同镜头</button>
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

  async function openApplyModal() {
    const mode = store.getSelectionMode();
    if (mode === "empty") return toast("请先选择整套风格或局部特点", true);
    let works = [];
    try {
      works = (await looks.projects()).filter((p) => !p.archived);
    } catch {
      works = [];
    }
    const defaultPid = env.pid || ctx.state?.activeProjectId || works[0]?.projectId || "";
    let pState = null;
    const reqKey = crypto.randomUUID ? crypto.randomUUID() : `req-${Date.now()}`;
    ctx.openModal(
      "保存创作要求到项目",
      `<div class="lk2-stack">
        <div class="lk2-honest"><strong>能力边界说明</strong>：当前仅保存创作要求与指令快照到项目（<strong>assetPolicy: reference_only</strong>，不会复制未授权原图或视频进素材轨）。</div>
        <div class="lk2-apply-grid">
          <label>目标项目（共 ${works.length} 个）
            <select class="select" id="lk2-pa-pid">
              ${works.length ? works.map((p) => `<option value="${esc(p.projectId)}"${p.projectId === defaultPid ? " selected" : ""}>${esc(p.title || p.projectId)}</option>`).join("") : `<option value="">未连项目库（演练模式）</option>`}
            </select>
          </label>
          <label>作用范围
            <select class="select" id="lk2-pa-scope"><option value="project">整部作品</option></select>
          </label>
        </div>
        <div class="lk2-apply-detail">
          <div><b>选择模式</b><span>${mode === "partial" ? "仅局部特点（隔离整套视角）" : mode === "whole_plus_partial" ? "整套风格 ＋ 局部特点" : `整套「${esc(profile.name)}」`}</span></div>
          <div><b>来源策略</b><span>${esc(profile.id)} · reference_only（不含源媒体）</span></div>
          <div><b>我的文案</b><span>${esc(state.prompt.userBrief || "（沿用通用模板变量）")}</span></div>
        </div>
        <label class="lk2-check-inline"><input type="checkbox" id="lk2-pa-dry" checked> <span>演练模式（不改写真实项目文件；取消勾选可真实写入）</span></label>
        <div id="lk2-pa-res" aria-live="polite"></div>
        <div class="form-foot">
          <button type="button" class="btn" data-lk2-close>关闭</button>
          <button type="button" class="btn btn-primary" id="lk2-pa-go">确认保存创作要求</button>
        </div>
      </div>`
    );
    document.getElementById("modal-dialog")?.classList.add("modal-wide");
    document.querySelector("[data-lk2-close]")?.addEventListener("click", () => ctx.closeModal());
    const pidEl = document.getElementById("lk2-pa-pid");
    const scopeEl = document.getElementById("lk2-pa-scope");
    const dryEl = document.getElementById("lk2-pa-dry");
    const resEl = document.getElementById("lk2-pa-res");
    const goBtn = document.getElementById("lk2-pa-go");

    const loadState = async (pid) => {
      scopeEl.innerHTML = `<option value="project">整部作品</option>`;
      if (!pid) { pState = null; return; }
      try {
        pState = await looks.project(pid, "state");
        (pState.timeline?.scenes || []).forEach((sc) => {
          const o = document.createElement("option");
          o.value = `scene:${sc.id}`;
          o.textContent = `第 ${sc.n} 幕：${(sc.text || "").slice(0, 14)}`;
          scopeEl.appendChild(o);
        });
      } catch {
        pState = null;
      }
    };
    pidEl?.addEventListener("change", () => loadState(pidEl.value));
    await loadState(pidEl?.value);

    goBtn?.addEventListener("click", async () => {
      goBtn.disabled = true;
      const pid = pidEl?.value || "local";
      const dry = dryEl?.checked || !pidEl?.value;
      const [lvl, sid] = (scopeEl?.value || "project").split(":");
      const scopeObj = lvl === "scene" ? { level: "scene", sceneId: sid } : { level: "project" };
      try {
        if (dry) {
          resEl.innerHTML = `<div class="lk2-ok">已完成演练交接（幂等 ID：<span class="mono">${esc(reqKey.slice(0, 10))}</span>），未改写真实项目文件，当前文案与选择完整保留。</div>`;
          toast("已完成项目交接演练");
        } else {
          const selection = store.buildBackendSelection(scopeObj);
          pState = await looks.project(pid, "apply", { selection, baseRevision: pState?.revision || 0, requestKey: reqKey });
          resEl.innerHTML = `<div class="lk2-ok">已真实写入项目 ${esc(pid)}（修订 r${esc(pState.revision)}）。<button type="button" class="lk2-link" id="lk2-pa-undo">撤销本次写入</button></div>`;
          document.getElementById("lk2-pa-undo")?.addEventListener("click", async () => {
            try {
              pState = await looks.project(pid, "undo", { baseRevision: pState.revision });
              resEl.innerHTML = `<p class="lk2-meta-text">已撤销本次写入。</p>`;
              toast("已撤销项目写入");
            } catch (ue) {
              toast(ue.message, true);
            }
          });
          toast(`已写入项目 ${pid}`);
        }
      } catch (e) {
        resEl.innerHTML = `<p class="lk2-warn-line">写入失败：${esc(e.message)}。输入与选择已保留，可直接重试。</p>`;
      } finally {
        goBtn.disabled = false;
      }
    });
  }

  function renderPromptDesk(host) {
    const p = state.prompt;
    const generated = store.generatePrompt();
    const curText = store.getActivePromptText();
    const mode = store.getSelectionMode();
    host.innerHTML = `
      <div class="lk2-prompt-desk">
        <div class="lk2-prompt-top">
          <div>
            <h2 class="lk2-sec-h">指令与试做</h2>
            <p class="lk2-meta-text">单一编辑预览区，始终与上方选择一致：<strong>${esc(store.getSelectionSummary())}</strong></p>
          </div>
          <div class="lk2-prompt-ctrls">
            <div class="lk2-seg-group" role="group" aria-label="生成方式">
              <button type="button" class="lk2-seg-btn" data-pe="general" aria-pressed="${p.entryMode === "general"}">通用风格</button>
              <button type="button" class="lk2-seg-btn" data-pe="tool" aria-pressed="${p.entryMode === "tool"}">按工具生成</button>
              <button type="button" class="lk2-seg-btn" data-pe="custom" aria-pressed="${p.entryMode === "custom"}">带入我的内容</button>
            </div>
            <div class="lk2-seg-group" role="group" aria-label="语言">
              <button type="button" class="lk2-seg-btn" data-pl="zh" aria-pressed="${p.lang === "zh"}">中文</button>
              <button type="button" class="lk2-seg-btn" data-pl="en" aria-pressed="${p.lang === "en"}">English</button>
            </div>
          </div>
        </div>
        ${
          p.entryMode === "tool"
            ? `<div class="lk2-subbar">
                <div class="lk2-seg-group">
                  <button type="button" class="lk2-seg-btn" data-pt="video" aria-pressed="${p.toolTarget === "video"}">视频生成</button>
                  <button type="button" class="lk2-seg-btn" data-pt="image" aria-pressed="${p.toolTarget === "image"}">图片生成</button>
                  <button type="button" class="lk2-seg-btn" data-pt="code" aria-pressed="${p.toolTarget === "code"}">代码动画</button>
                </div>
                <div class="lk2-inline-row">
                  <label class="lk2-inline-label">画幅 <select class="lk2-select" data-pf="aspect"><option value="16:9"${p.aspect === "16:9" ? " selected" : ""}>16:9</option><option value="9:16"${p.aspect === "9:16" ? " selected" : ""}>9:16</option><option value="1:1"${p.aspect === "1:1" ? " selected" : ""}>1:1</option></select></label>
                  ${p.toolTarget !== "image" ? `<label class="lk2-inline-label">时长 <select class="lk2-select" data-pf="duration">${[5, 8, 10, 12, 15].map((s) => `<option value="${s}"${Number(p.duration) === s ? " selected" : ""}>${s} 秒</option>`).join("")}</select></label>` : ""}
                </div>
              </div>`
            : ""
        }
        ${
          p.entryMode === "custom"
            ? `<div class="lk2-subform">
                ${
                  profile.id === "S056"
                    ? `<div class="lk2-inline-row"><span class="lk2-meta-text">快捷测试（PRD 6.4）：</span><button type="button" class="lk2-link" data-demo="boutique">服装店 8 秒竖屏（组合）</button><button type="button" class="lk2-link" data-demo="hangtag">纸艺吊牌（反向隔离）</button></div>`
                    : ""
                }
                <div class="lk2-form-grid">
                  <label class="lk2-wide">我想做的内容 / 文案<textarea class="lk2-textarea" rows="2" data-pf="userBrief" placeholder="写下你的主题、场景或核心脚本">${esc(p.userBrief)}</textarea></label>
                  <label>必须保留 / 锁定词<input class="lk2-input" data-pf="mustKeep" value="${esc(p.mustKeep)}" placeholder="如：品牌色深蓝、正面近景"></label>
                  <label>不要出现<input class="lk2-input" data-pf="avoidText" value="${esc(p.avoidText)}" placeholder="如：人物、物流传送带"></label>
                </div>
              </div>`
            : ""
        }
        ${
          p.previousDraft
            ? `<div class="lk2-draft-bar"><span>已保留切换前的手改草稿（${esc(p.previousDraft.savedAt)}）</span><button type="button" class="lk2-link" data-pa="restore">恢复旧稿</button><button type="button" class="lk2-link" data-pa="dismiss">忽略</button></div>`
            : ""
        }
        <textarea class="lk2-prompt-ta" id="lk2-ptext" rows="6" spellcheck="false">${esc(curText)}</textarea>
        <div class="lk2-prompt-foot">
          <span class="lk2-meta-text" data-pstat>${p.dirty ? "已手动修改（复制与项目交接均用改后内容）" : mode === "partial" ? `纯局部指令 · ${curText.length} 字 · 已隔离未选视角` : `规则生成 · ${curText.length} 字`}</span>
          <div class="lk2-btn-row">
            ${p.dirty ? `<button type="button" class="lk2-btn lk2-btn-sm" data-pa="reset">恢复自动生成</button>` : ""}
            <button type="button" class="lk2-btn" data-pa="copy">复制当前指令</button>
            <button type="button" class="lk2-btn lk2-btn-primary" data-pa="apply">带此指令进入项目</button>
          </div>
        </div>
      </div>
    `;

    const ta = host.querySelector("#lk2-ptext");
    ta?.addEventListener("input", () => {
      p.editedText = ta.value;
      p.dirty = ta.value !== generated;
      const stEl = host.querySelector("[data-pstat]");
      if (stEl) stEl.textContent = p.dirty ? `已手动修改（${ta.value.length} 字）` : `规则生成 · ${ta.value.length} 字`;
    });
    host.querySelectorAll("[data-pe]").forEach((b) =>
      b.addEventListener("click", () => { store.snapshotDraft((pr) => { pr.entryMode = b.dataset.pe; }); renderPromptDesk(host); })
    );
    host.querySelectorAll("[data-pl]").forEach((b) =>
      b.addEventListener("click", () => { store.snapshotDraft((pr) => { pr.lang = b.dataset.pl; }); renderPromptDesk(host); })
    );
    host.querySelectorAll("[data-pt]").forEach((b) =>
      b.addEventListener("click", () => { store.snapshotDraft((pr) => { pr.toolTarget = b.dataset.pt; }); renderPromptDesk(host); })
    );
    host.querySelectorAll("[data-pf]").forEach((el) => {
      const k = el.dataset.pf;
      el.addEventListener(el.tagName === "SELECT" ? "change" : "input", () => {
        p[k] = k === "duration" ? Number(el.value) : el.value;
        if (!p.dirty && ta) ta.value = store.generatePrompt();
        if (el.tagName === "SELECT") renderPromptDesk(host);
      });
    });
    host.querySelector("[data-demo=boutique]")?.addEventListener("click", () => { store.applyBoutiqueScenario(); toast("已载入服装店 8 秒竖屏组合"); });
    host.querySelector("[data-demo=hangtag]")?.addEventListener("click", () => { store.applyHangtagReverseScenario(); toast("已载入纸艺吊牌反向隔离测试"); });
    host.querySelector("[data-pa=restore]")?.addEventListener("click", () => { if (!p.previousDraft) return; p.editedText = p.previousDraft.text; p.dirty = true; p.previousDraft = null; renderPromptDesk(host); });
    host.querySelector("[data-pa=dismiss]")?.addEventListener("click", () => { p.previousDraft = null; renderPromptDesk(host); });
    host.querySelector("[data-pa=reset]")?.addEventListener("click", () => { p.dirty = false; p.editedText = null; renderPromptDesk(host); });
    host.querySelector("[data-pa=copy]")?.addEventListener("click", () => {
      copy(ctx, store.getActivePromptText(), store.getSelectionMode() === "partial" ? "已复制局部特点指令" : `已复制「${profile.name}」指令`);
      looks.act("copied", { id: profile.id }).catch(() => {});
    });
    host.querySelector("[data-pa=apply]")?.addEventListener("click", openApplyModal);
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
                : `<span class="lk2-tag">${esc(preset.tag)}</span>`
            }
            <button type="button" class="lk2-btn lk2-btn-sm" data-c-close>退出对照（Esc）</button>
          </div>
        </div>
        <div class="lk2-cmp-note">${esc(preset.fixedNote)}</div>
        <div id="lk2-cmp-stage"></div>
        <div class="lk2-cmp-judge">
          <div class="lk2-cmp-points">
            <div><span class="lk2-eyebrow">共同点</span><p>${esc(preset.commonPoint)}</p></div>
            <div><span class="lk2-eyebrow">关键差异</span><ul>${preset.diffPoints.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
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
        if (c.styleId !== profile.id) toast(`「${c.title}」属独立风格 ${c.styleId}，已记录偏好`);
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
    const showCaseGrid = cases.length > 1 && profile.mediaKind !== "sound_design";
    const showSoundSection = profile.mediaKind === "sound_design" && cases.length > 1;
    const showComparisons = Boolean(profile.comparisons?.length);
    const showNear = Boolean(profile.nearStyles?.length);
    const showSecondSec = showCaseGrid || showSoundSection || showComparisons || showNear;
    const secondHeading = showSoundSection
      ? `可对照音轨 <span class="lk2-count">${cases.length}</span>`
      : showCaseGrid
        ? `精选案例 <span class="lk2-count">${cases.length}</span>`
        : showNear
          ? `对照与相近风格 <span class="lk2-count">${profile.nearStyles.length}</span>`
          : `快速对照`;
    const secondSub = showSoundSection
      ? "切换试听不同音轨不会改动你的选择与文案。"
      : showCaseGrid
        ? "点击切换预览不会覆盖已选特点；受控单变量变体独立归入对照台。"
        : "以下为同专业库下的独立风格参考，可并排对照或点开查看详情。";

    body.innerHTML = `
      <article class="lk2-page" data-id="${esc(id)}">
        <div class="lk2-topbar">
          <div class="lk2-topbar-left">
            <button type="button" class="lk2-back" data-nav="back">← 返回</button>
            ${at >= 0 && order.length > 1 ? `<div class="lk2-step-nav"><button type="button" class="lk2-back" data-step="-1"${at ? "" : " disabled"}>上一条风格</button><button type="button" class="lk2-back" data-step="1"${at < order.length - 1 ? "" : " disabled"}>下一条风格</button></div>` : ""}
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
                  <div id="lk2-primary-stage"></div>
                  ${
                    cases.length > 1 && profile.mediaKind !== "sound_design"
                      ? `<div class="lk2-thumb-strip" style="--cols:${Math.min(cases.length, 4)}" role="group" aria-label="案例切换">
                          ${cases
                            .map(
                              (c) => `<button type="button" class="lk2-thumb${c.id === viewing?.id ? " is-active" : ""}" data-thumb="${esc(c.id)}" aria-pressed="${c.id === viewing?.id}">
                                <img src="${esc(c.posterUrl || c.imageUrl)}" alt="">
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
                    <span class="lk2-kind-label">${esc(mediaKindLabel(profile.mediaKind))}</span>
                    <div class="lk2-name-row">
                      <h1 tabindex="-1">${esc(profile.name)}</h1>
                      ${profile.enName ? `<span class="lk2-en">${esc(profile.enName)}</span>` : ""}
                    </div>
                    <p class="lk2-def">${esc(profile.definition)}</p>
                  </div>
                  <ul class="lk2-traits">${profile.coreTraits.map((t) => `<li><strong>${esc(t.label)}</strong><span>${esc(t.text)}</span></li>`).join("")}</ul>
                  <div class="lk2-fit">
                    <span class="lk2-eyebrow">适合用于</span>
                    <p>${esc(profile.fitTasks.join("、"))}。</p>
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
                    <button type="button" class="lk2-btn lk2-btn-primary lk2-btn-lg" data-act="apply">${esc(store.getPrimaryCtaLabel())}</button>
                    <div class="lk2-cta-sub">
                      <button type="button" class="lk2-btn" data-act="copy">复制提示词</button>
                      <button type="button" class="lk2-btn" data-act="compare"${canCompare ? "" : " disabled"}>并排比较</button>
                      <button type="button" class="lk2-btn" data-act="fav" aria-pressed="${state.favStyle}">${state.favStyle ? "已收藏" : "收藏风格"}</button>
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
                                <img src="${esc(c.posterUrl || c.imageUrl)}" alt="${esc(c.title)}" loading="lazy">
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
                        ${showCaseGrid ? `<h3>相近风格参考（独立风格 ID，不计入上方案例数）</h3>` : ""}
                        <div class="lk2-near-grid" style="--cols:${Math.min(Math.max(profile.nearStyles.length, 2), 4)}">
                          ${profile.nearStyles
                            .map((ns) => {
                              const hasCmp = profile.comparisons.some((p) => p.candidatesB.includes(ns.id));
                              return `<article class="lk2-near-card" data-near-id="${esc(ns.styleId)}">
                                <button type="button" class="lk2-near-card-media" data-open-style="${esc(ns.styleId)}" aria-label="查看 ${esc(ns.styleId)} ${esc(ns.styleName)}">
                                  <img src="${esc(ns.posterUrl || ns.imageUrl)}" alt="${esc(ns.title)}" loading="lazy">
                                </button>
                                <div class="lk2-near-body">
                                  <button type="button" class="lk2-near-title" data-open-style="${esc(ns.styleId)}"><strong>${esc(ns.styleId)} · ${esc(ns.styleName)}</strong></button>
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

        <section class="lk2-sec">
          <h2 class="lk2-sec-h">制作细节与来源</h2>
          <div class="lk2-acc">
            <details><summary>为什么这种做法成立？</summary><div class="lk2-acc-body"><p>${esc(profile.whyItWorks)}</p></div></details>
            ${profile.howToMake?.length ? `<details><summary>怎么做出这种效果？</summary><div class="lk2-acc-body"><ul>${profile.howToMake.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div></details>` : ""}
            ${profile.commonPitfalls?.length ? `<details><summary>常见失败与避坑</summary><div class="lk2-acc-body"><ul>${profile.commonPitfalls.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div></details>` : ""}
            ${profile.techParams?.length ? `<details><summary>常用参数参考（${profile.techParams.length} 项）</summary><div class="lk2-acc-body"><table class="lk2-param-table"><thead><tr><th>参数</th><th>常用值</th><th>改了会怎样</th></tr></thead><tbody>${profile.techParams.map((tp) => `<tr><td><code>${esc(tp.name)}</code></td><td>${esc(tp.value || "")}</td><td>${esc(tp.effect || "")}</td></tr>`).join("")}</tbody></table></div></details>` : ""}
            <details>
              <summary>内部编号、权限与更多操作</summary>
              <div class="lk2-acc-body lk2-stack">
                <p class="lk2-meta-text">编号：<span class="mono">${esc(profile.id)}</span> · 修订 r${esc(d.asset.revision)} · 当前以 <strong>reference_only</strong> 模式对接项目（不拷贝未授权媒体）。</p>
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
    } else {
      renderV2PrimaryStage(body.querySelector("#lk2-primary-stage"), store, toast);
    }
    renderPromptDesk(body.querySelector("#lk2-prompt-host"));

    // 绑定事件
    body.querySelector("[data-nav=back]")?.addEventListener("click", () => env.go({}));
    body.querySelectorAll("[data-step]").forEach((b) =>
      b.addEventListener("click", () => env.go({ id: order[at + Number(b.dataset.step)] }))
    );
    body.querySelectorAll("[data-pilot]").forEach((b) =>
      b.addEventListener("click", () => env.go({ id: b.dataset.pilot }))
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
      b.addEventListener("click", () => store.viewCase(b.dataset.thumb))
    );
    body.querySelector("[data-act=extract]")?.addEventListener("click", () => openExtractor(viewing.id));
    body.querySelector("[data-act=adopt]")?.addEventListener("click", () => { store.adoptCase(viewing.id); toast(`已选用「${viewing.title}」`); });
    body.querySelector("[data-act=apply]")?.addEventListener("click", openApplyModal);
    body.querySelector("[data-act=copy]")?.addEventListener("click", () => copy(ctx, store.getActivePromptText(), `已复制「${profile.name}」指令`));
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
    render();
  });

  render();
}
