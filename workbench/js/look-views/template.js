/** 模板试换（T12）：分区展示可替换槽位、锁定项、依赖与输出边界，并复用实时参数舞台试换文字/配色/画幅；同步导出给普通 live 视图共用。 */
import { esc } from "../look-api.js";
import { paramPanel } from "../look-params.js";
import { lookStage, transport } from "../look-stage.js";

export const ready = (item, _profile, live) => Boolean(live && item?.stageUrl);

/** 通用实时调参舞台（供 T12 与 T03 等入口共用，避免重复实现） */
export function mountLive(host, { store, toast, item, redraw, type = "", showBack = true, extraHtml = "" }) {
  const { state } = store;
  const live = item.sample || store.live;
  const main = !item.sample;
  // 同一条的第二个样片有自己的可调项，只用来看；写进作品的始终是第一个的设置
  const mine = main ? state : (state.other ||= {});
  const aspects = item.availableAspects || ["16:9"];
  if (!aspects.includes(state.viewingAspect)) state.viewingAspect = aspects[0];

  host.innerHTML = `
    <div class="lk2-live">
      <div class="lk2-live-stage"><div data-live></div><div class="lk-transport" data-bar></div></div>
      <div class="lk2-live-side">
        <div class="lk2-lab-head">
          <strong>${type === "T03" ? "改参数试试" : "换成我的内容"}</strong>
          ${showBack ? `<button type="button" class="lk2-link" data-st="to-video">看原样片</button>` : ""}
        </div>
        ${type === "T03" ? `<p class="lk2-meta-text">这里改的是动作本身。画面下方的倍速只影响你看的快慢</p>` : ""}
        ${
          aspects.length > 1
            ? `<div class="lk2-seg-group" role="group" aria-label="画幅">${aspects
                .map(
                  (a) =>
                    `<button type="button" class="lk2-seg-btn" data-aspect="${a}" aria-pressed="${a === state.viewingAspect}">${
                      { "16:9": "横屏", "9:16": "竖屏", "1:1": "方形" }[a] || a
                    }</button>`
                )
                .join("")}</div>`
            : ""
        }
        <div class="lk-tune" data-params></div>
        <div class="lk2-btn-row">
          <button type="button" class="lk2-btn lk2-btn-sm" data-live-reset>恢复默认</button>
        </div>
        ${extraHtml}
      </div>
    </div>`;

  const $ = (s) => host.querySelector(s);
  const now = () => ({ params: mine.params || {}, duration: mine.paramSec || null });
  let bar;
  const stage = lookStage($("[data-live]"), {
    id: live.id,
    title: item.title,
    aspect: state.viewingAspect,
    ...now(),
    onReady: (i) => bar?.setDuration(i.duration),
  });
  bar = transport($("[data-bar]"), {
    duration: live.duration,
    targets: () => [stage],
    fullscreen: () => stage.frame,
    audioUrl: live.audio,
    extra: true,
    marks: () => (item.segments || []).map((s) => s.start),
    onTime: () => {},
  });
  const panel = paramPanel($("[data-params]"), live, {
    onError: (m) => toast(m, true),
    onChange: (_all, changed, sec) => {
      mine.params = changed;
      mine.paramSec = sec;
      stage.update({ params: changed, duration: sec }, 300);
    },
  });
  if ((mine.params && Object.keys(mine.params).length) || mine.paramSec) {
    panel.set(mine.params || {}, mine.paramSec);
  }

  $("[data-live-reset]")?.addEventListener("click", () => panel.set({}, null));
  $("[data-st=to-video]")?.addEventListener("click", () => {
    state.stageMode = "video";
    redraw();
  });
  host.querySelectorAll("[data-aspect]").forEach((b) =>
    b.addEventListener("click", () => {
      state.viewingAspect = b.dataset.aspect;
      host.querySelectorAll("[data-aspect]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      stage.update({ aspect: state.viewingAspect });
    })
  );

  return () => {
    bar.stop();
    stage.destroy();
  };
}

export function mount(host, { store, toast, item, profile, live, redraw }) {
  const meta = profile?.templateMeta || null;
  const slots = meta?.slots?.length
    ? meta.slots
    : (live?.params || []).map((p) => ({
        key: p.key,
        label: p.label || p.key,
        effect: p.note || "实时替换预览画面中的对应内容",
        example: p.default != null ? String(p.default) : "",
      }));
  const locked = Array.isArray(meta?.locked) ? meta.locked : [];
  const deps = Array.isArray(meta?.deps) ? meta.deps : [];
  const outputNote = meta?.outputNote || "实时预览仅用于试看；点击「保存要求」才写进作品。";

  const extraHtml = `
    <div class="lk2-tpl-acts" role="group" aria-label="试换与交付动作">
      <button type="button" class="lk2-btn lk2-btn-sm" data-tpl="preview">实时试做预览</button>
      <button type="button" class="lk2-btn lk2-btn-sm lk2-btn-primary" data-tpl="save">保存要求（写进作品）</button>
      <button type="button" class="lk2-btn lk2-btn-sm" data-tpl="export-mp4">导出视频</button>
      <button type="button" class="lk2-btn lk2-btn-sm" data-tpl="export-html">导出离线网页</button>
    </div>
    <p class="lk2-meta-text lk2-tpl-note">${esc(outputNote)}</p>
    <div class="lk2-tpl-grid">
      <section class="lk2-tpl-box is-slot">
        <span class="lk2-eyebrow">可替换槽位（${slots.length} 项）</span>
        ${
          slots.length
            ? `<ul>${slots
                .map(
                  (s) =>
                    `<li><strong>${esc(s.label)}</strong><span>${esc(s.effect || "")}</span>${s.example ? `<small>示例：${esc(s.example)}</small>` : ""}</li>`
                )
                .join("")}</ul>`
            : `<p class="lk2-meta-text">当前样片暂无声明槽位。</p>`
        }
      </section>
      <section class="lk2-tpl-box is-lock">
        <span class="lk2-eyebrow">固定不可改</span>
        ${
          locked.length
            ? `<ul>${locked.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`
            : `<p class="lk2-meta-text">视角、结构规律与核心动画节奏随模板固定。</p>`
        }
      </section>
      <section class="lk2-tpl-box is-deps">
        <span class="lk2-eyebrow">依赖与输出边界</span>
        ${
          deps.length
            ? `<ul>${deps.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`
            : `<p class="lk2-meta-text">离线运行，无外部网络依赖。</p>`
        }
      </section>
    </div>`;

  const stop = mountLive(host, { store, toast, item, redraw, type: "T12", showBack: true, extraHtml });

  host.querySelector('[data-tpl="preview"]')?.addEventListener("click", () => {
    host.querySelector(".lk-params :is(input,textarea,select)")?.focus({ preventScroll: true });
    host.querySelector(".lk2-live-stage")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    toast("已定位到实时试做参数区，修改即刻刷新左侧画面");
  });
  host.querySelector('[data-tpl="save"]')?.addEventListener("click", () => {
    document.querySelector('.lk2-page [data-act="apply"]')?.click();
  });
  host.querySelector('[data-tpl="export-mp4"]')?.addEventListener("click", () => {
    document.querySelector('.lk2-page [data-more="export-mp4"]')?.click();
  });
  host.querySelector('[data-tpl="export-html"]')?.addEventListener("click", () => {
    document.querySelector('.lk2-page [data-more="export-html"]')?.click();
  });

  return stop;
}
