/** 就地选取：盖在当前页面上面打开，不换页、不重画，关掉后原来的播放位置和没保存的内容都还在。 */
import { mountLooks } from "./looks.js";
import { getMix, mixEntry } from "./look-mix.js";

/** 合并 T02 模式、T05 要点与现有备注，确保透传到 note 且不超过后端 400 字上限。 */
export function mergeLookNote(baseNote = "", extra = {}) {
  const parts = [
    String(baseNote || "").trim(),
    extra.viewMode && `版式模式：${String(extra.viewMode).trim()}`,
    extra.gradeNote && `调色要点：${String(extra.gradeNote).trim()}`,
    extra.note && String(extra.note).trim(),
  ].filter(Boolean);
  return [...new Set(parts)].join("；").slice(0, 400);
}

/** 构造统一的选择载荷（供 composer / storyboard / look-picker 共用，向下兼容旧调用）。 */
export function buildLookSelection(extra = {}) {
  const m = getMix();
  const note = mergeLookNote(m.note, extra);
  const exclude = [...new Set([...(m.exclude || []), ...(Array.isArray(extra.exclude) ? extra.exclude : [])])];
  const look = {
    entries: [mixEntry(extra.scope)],
    locks: m.locks.map((dim) => ({ dim })),
    note,
    exclude,
  };
  return { look, mix: m, note, exclude };
}

function ensureCss() {
  return Promise.all(["looks", "research"].filter((n) => !document.querySelector(`link[href$="/assets/${n}.css"]`)).map((n) => new Promise((ok) => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = `/assets/${n}.css`; l.onload = l.onerror = ok; document.head.append(l); })));
}

/** opts: {pid, scope, scopeLabel, onChoose, onApplied, id, note, viewMode, gradeNote, exclude}。返回关闭函数。 */
export async function openLookPicker(ctx, opts = {}) {
  await ensureCss();
  const back = document.activeElement;
  const dlg = document.createElement("dialog");
  dlg.className = "lk-dialog";
  dlg.setAttribute("aria-label", "创作灵感库");
  dlg.innerHTML = `<button type="button" class="lk-close" aria-label="关闭，回到刚才的位置">关闭</button><div class="lk-dialog-body"></div><div class="lk-sub" hidden></div>`;
  document.body.append(dlg);
  const host = dlg.querySelector(".lk-dialog-body"), sub = dlg.querySelector(".lk-sub");
  const close = () => dlg.close();
  // <dialog> 在最上层，页面自己的弹窗会被它盖住，所以确认框也开在这里面
  const inner = {
    ...ctx, state: { ...(ctx.state || {}), params: {} },
    toast: (m, bad) => { ctx.toast(m, bad); say.textContent = m; say.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => { say.hidden = true; }, 3400); },
    openModal: (title, html) => {
      sub.innerHTML = `<div class="modal-dialog" id="modal-dialog-inner" role="group" aria-labelledby="lk-sub-t"><div class="modal-header"><h2 class="modal-title" id="lk-sub-t"></h2><button type="button" class="btn-icon" aria-label="返回">×</button></div><div class="modal-body" id="modal-body-inner">${html}</div></div>`;
      sub.querySelector("h2").textContent = title;
      sub.querySelector(".btn-icon").onclick = () => inner.closeModal();
      sub.hidden = false; host.inert = true;
      sub.querySelector("input,select,textarea,.modal-body button")?.focus();
    },
    closeModal: () => { sub.hidden = true; sub.replaceChildren(); host.inert = false; },
    navigate: (...a) => { close(); ctx.navigate?.(...a); },
  };
  const say = document.createElement("p");
  say.className = "lk-toast"; say.setAttribute("role", "status"); say.hidden = true;
  dlg.append(say);
  dlg.addEventListener("cancel", (e) => { if (!sub.hidden) { e.preventDefault(); inner.closeModal(); } });
  dlg.addEventListener("close", () => { host.lkCleanup?.(); dlg.remove(); back?.isConnected && back.focus({ preventScroll: true }); opts.onClose?.(); });
  dlg.querySelector(".lk-close").onclick = close;
  // 剪辑台有全局快捷键，弹层里的按键不要传出去
  for (const t of ["keydown", "keyup", "keypress", "paste", "copy"]) dlg.addEventListener(t, (e) => e.stopPropagation());
  dlg.showModal();
  const open = (params) => mountLooks(host, inner, {
    embedded: true, ...opts, ...params, id: params.id, compare: params.compare, close,
    go: open, onChoose: opts.onChoose ? (names) => { opts.onChoose(names, buildLookSelection(opts)); close(); } : null, onApplied: opts.onApplied,
  }).then(() => { host.scrollTop = 0; }).catch((e) => inner.toast(e.message, true));
  await open({ id: opts.id });
  return close;
}
