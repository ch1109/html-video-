/** 提示词工作区：选种类、选语言、编辑、复制。正文由后端按当前参数生成，页面不自己拼。 */
import { looks, esc } from "./look-api.js";
import { copy } from "./look-apply.js";

const USE = { image: "给生图工具，先出静态画面", replica: "给任何能做动画的 AI 或人看", general: "换自己的题材时用", quick: "先看一版大概", html: "给会写代码的 AI，做出来能逐帧导出", template: "文案、颜色已写成变量", borrow: "只把勾选的部分带进现有作品", variant: "保留核心，换个方向", negative: "接在任何提示词后面" };

/** setup() 返回 {params, duration, aspect}；返回 {refresh, pick(kind, extra), text}。 */
export function promptDesk(host, v, d, setup) {
  const { ctx, data } = v, id = d.asset.id, spec = d.asset.spec || {}, kinds = d.prompts.zh;
  if (!kinds.length) {
    host.innerHTML = `<p class="lk-empty">这一条还没拆解，生成不了可以独立使用的提示词。${d.missing.length ? `缺：${esc(d.missing.join("、"))}。` : ""}</p>${d.asset.prompt ? `<p class="lk-fine">原库的一句话提示：${esc(d.asset.prompt)}</p>` : ""}`;
    return { refresh() {}, pick() {}, text: () => "", dims: [] };
  }
  const wanted = (v.memory.dims || []).filter((x) => spec.dims?.[x]);
  const st = { kind: wanted.length && kinds.includes("borrow") ? "borrow" : kinds[0], lang: "zh", dims: new Set(wanted), variant: 0, demo: "", now: null, dirty: false };
  if (!st.dims.size && spec.dims) st.dims.add(["camera", "motion", "layout"].find((x) => spec.dims[x]) || Object.keys(spec.dims)[0]);
  host.innerHTML = `<div class="lk-kinds" role="group" aria-label="提示词种类">${kinds.map((k) => `<button type="button" data-pk="${k}">${d.promptNames[k][0]}</button>`).join("")}</div>
    <div class="lk-desk"><div class="lk-desk-top"><p class="lk-desk-use"></p><div class="lk-tabs" role="group" aria-label="语言"><button type="button" data-lang="zh">中文</button><button type="button" data-lang="en"${d.prompts.en.length ? "" : " disabled"}>${d.prompts.en.length ? "English" : "英文待补"}</button></div></div>
      <div class="lk-desk-opts"></div>
      <label class="sr-only" for="lk-ptext">提示词正文，可以直接修改</label><textarea id="lk-ptext" class="lk-ptext" spellcheck="false" rows="7"></textarea>
      <div class="lk-desk-foot"><button type="button" class="btn btn-primary" data-p="copy">复制</button><button type="button" class="btn" data-p="save" hidden>保存我的修改</button><button type="button" class="btn btn-ghost" data-p="reset" hidden>恢复默认</button><span class="lk-fine lk-desk-note" role="status"></span></div></div>`;
  const $ = (s) => host.querySelector(s), box = $("#lk-ptext"), note = $(".lk-desk-note");
  let seq = 0, timer = 0;
  function options() {
    const o = $(".lk-desk-opts");
    if (st.kind === "borrow") o.innerHTML = `<fieldset class="lk-borrow"><legend>借哪几项（没勾的不会带进去）</legend>${Object.keys(data.dims).filter((k) => spec.dims?.[k]).map((k) => `<button type="button" data-pd="${k}" aria-pressed="${st.dims.has(k)}">${data.dims[k]}</button>`).join("")}</fieldset>`;
    else if (st.kind === "variant") o.innerHTML = `<fieldset class="lk-borrow"><legend>往哪个方向变</legend>${spec.variants.map((x, i) => `<button type="button" data-pv="${i}" aria-pressed="${st.variant === i}">${esc(x.name)}</button>`).join("")}</fieldset>`;
    else if (d.demos.length && st.kind !== "negative") o.innerHTML = `<fieldset class="lk-borrow"><legend>哪条示例</legend>${d.demos.map((x, i) => `<button type="button" data-pm="${x.id}" aria-pressed="${st.demo ? st.demo === x.id : !i}">${esc(x.name)}</button>`).join("")}</fieldset>`;
    else o.replaceChildren();
  }
  function marks() {
    host.querySelectorAll("[data-pk]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.pk === st.kind));
    host.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.lang === st.lang));
    $(".lk-desk-use").textContent = `${d.promptNames[st.kind][1]}。${USE[st.kind]}。`;
  }
  async function load(original = false) {
    const n = ++seq, set = setup();
    const body = { id, kind: st.kind, lang: st.lang, original, ...set, ...(st.kind === "borrow" ? { dims: [...st.dims] } : {}), ...(st.kind === "variant" ? { variant: st.variant } : {}), ...(st.demo ? { demo: st.demo } : {}) };
    // 图片不进提示词，只告诉后端“换过图了”
    body.params = Object.fromEntries(Object.entries(set.params || {}).map(([k, x]) => [k, String(x).startsWith("data:") ? "1" : x]));
    try {
      const r = await looks.act("prompt", body);
      if (n !== seq || !host.isConnected) return;
      st.now = r; st.dirty = false; box.value = r.text;
      const custom = Object.keys(set.params || {}).length || set.duration;
      $("[data-p=save]").hidden = true; $("[data-p=reset]").hidden = !r.edited;
      note.textContent = r.edited ? (r.outdated ? "这是你改过的版本；自动生成的那份后来更新过，可以恢复默认查看" : "这是你改过的版本") : custom ? "已按你当前的设置生成" : `约 ${r.text.length} 字`;
    } catch (e) { if (n === seq) { box.value = ""; note.textContent = e.message; } }
  }
  const pick = (kind, extra = {}) => {
    if (!kinds.includes(kind)) return;
    st.kind = kind; Object.assign(st, extra);
    if (!d.prompts[st.lang].includes(kind)) st.lang = "zh";
    marks(); options(); return load();
  };
  host.addEventListener("input", (e) => { if (e.target === box) { st.dirty = true; $("[data-p=save]").hidden = Boolean(st.demo) || ["borrow", "variant"].includes(st.kind); note.textContent = "改动只在这里，复制会用改后的文字"; } });
  host.addEventListener("click", async (e) => {
    const b = e.target.closest("button"), s = b?.dataset;
    if (!b || b.disabled) return;
    if (s.pk) pick(s.pk);
    if (s.lang) { if (!d.prompts[s.lang].includes(st.kind)) return ctx.toast("这一种还没有英文"); st.lang = s.lang; marks(); load(); }
    if (s.pd) { st.dims.has(s.pd) ? st.dims.size > 1 && st.dims.delete(s.pd) : st.dims.add(s.pd); options(); host.querySelector(`[data-pd="${s.pd}"]`)?.focus(); load(); }
    if (s.pv) { st.variant = Number(s.pv); options(); host.querySelector(`[data-pv="${s.pv}"]`)?.focus(); load(); }
    if (s.pm) { st.demo = s.pm; options(); host.querySelector(`[data-pm="${s.pm}"]`)?.focus(); load(); }
    if (s.p === "copy") { copy(ctx, box.value, `已复制${d.promptNames[st.kind][0]}提示词`); looks.act("copied", { id }).catch(() => {}); }
    if (s.p === "save" || s.p === "reset") {
      try { await looks.act("promptedit", { id, kind: st.kind, lang: st.lang, text: s.p === "save" ? box.value : "" }); ctx.toast(s.p === "save" ? "已保存你的版本" : "已恢复默认"); load(); } catch (x) { ctx.toast(x.message, true); }
    }
  });
  marks(); options(); load();
  return {
    pick, get dims() { return [...st.dims]; },
    refresh() {
      clearTimeout(timer);
      // 通用版不带具体文案。用户改了文字和颜色，就换到能写进这些改动的复刻版
      const set = setup(); if (!st.dirty && st.kind === "general" && kinds.includes("replica") && (Object.keys(set.params || {}).length || set.duration)) return void pick("replica");
      if (!st.dirty) timer = setTimeout(load, 400); else note.textContent = "你正在改这份提示词，设置的变化没有写进来"; },
    /** 首屏一键复制：默认取通用版，不受下方选中的种类影响 */
    async copyMain(want = "general") {
      const set = setup(), custom = Object.keys(set.params || {}).length || set.duration, kind = [custom ? "replica" : want, want, "quick", "html"].find((k) => kinds.includes(k)) || kinds[0];
      const r = await looks.act("prompt", { id, kind, ...set, params: Object.fromEntries(Object.entries(set.params || {}).map(([k, x]) => [k, String(x).startsWith("data:") ? "1" : x])) });
      looks.act("copied", { id }).catch(() => {});
      return copy(ctx, r.text, `已复制${d.promptNames[kind][0]}提示词，约 ${r.text.length} 字`);
    },
  };
}
