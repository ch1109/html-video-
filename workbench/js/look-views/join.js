/** 看衔接：先连着看前一段→过渡→后一段，再停在三个时刻，还能和直接切并排比。两段画面和切点都一样，只有过渡不同。 */
import { esc } from "../look-api.js";
import { paramPanel } from "../look-params.js";
import { lookStage, transport } from "../look-stage.js";
import { player } from "./kit.js";

const SIDE = { 向左: "往左", 向右: "往右", 向上: "往上", 向下: "往下" }, BACK = { 向左: "向右", 向右: "向左", 向上: "向下", 向下: "向上" };
const swaps = (item, live) => Boolean(live) && ["from", "to"].every((k) => live.params.some((p) => p.key === k && p.type === "image"));
export const ready = (item, profile, live) => item?.mediaType === "ab_video" || swaps(item, live);

export function mount(host, { item, state, live, base, toast, redraw }) {
  if (item.mediaType === "ab_video") return pairOfShots(host, item, base);
  const P = Object.fromEntries(live.params.map((p) => [p.key, p])), val = (k) => state.params?.[k] ?? P[k]?.default, url = (k) => val(k) || `/files/${P[k].file}`;
  const total = () => state.paramSec || live.duration, long = () => Number(val("seconds") ?? live.duration / 3) * (total() / live.duration), span = () => [(total() - long()) / 2, (total() + long()) / 2];
  const open = state.stageMode === "live";
  host.innerHTML = `<div class="lk2-join${open ? " is-open" : ""}">
    <div class="lk2-join-main">
      <div class="lk2-join-pics${state.withCut ? " is-two" : ""}">
        <figure><div class="lk2-join-stage" data-live></div><figcaption>${esc(item.title)}</figcaption></figure>
        <figure data-cutpic${state.withCut ? "" : " hidden"}><div class="lk2-hardcut"><img data-h="from" alt="前一段"><img data-h="to" alt="后一段"></div><figcaption>直接切，不加过渡</figcaption></figure>
      </div>
      <div class="lk-transport" data-bar></div>
      <div class="lk2-nodes" role="group" aria-label="停在哪一刻">${[["before", "切之前"], ["mid", "过渡正中"], ["after", "切之后"]].map(([k, n]) => `<button type="button" class="lk2-seg-chip" data-node="${k}">${n}<span class="lk2-seg-time mono"></span></button>`).join("")}
        <button type="button" class="lk2-btn lk2-btn-sm" data-k="near" aria-pressed="false">只循环过渡</button>
        <button type="button" class="lk2-btn lk2-btn-sm" data-k="cut" aria-pressed="${Boolean(state.withCut)}">和直接切比</button></div>
      <form class="lk2-suit"><span>你的两段素材：</span><label>前一段的画面在${dirs("a")}</label><label>后一段在${dirs("b")}</label><output role="status"></output></form>
    </div>
    ${open ? `<div class="lk2-live-side"><div class="lk2-lab-head"><strong>换成我的两段</strong><button type="button" class="lk2-link" data-k="close">收起</button></div><div class="lk-tune" data-params></div><button type="button" class="lk2-btn lk2-btn-sm" data-k="reset">恢复默认</button></div>` : ""}</div>`;
  const $ = (s) => host.querySelector(s), hard = $(".lk2-hardcut");
  const pics = () => ["from", "to"].forEach((k) => { hard.querySelector(`[data-h=${k}]`).src = url(k); });
  let near = false, bar;
  const cut = { seek(t) { hard.classList.toggle("is-after", t >= total() / 2); if (near && bar && (t > span()[1] + 0.15 || t < span()[0] - 0.2)) queueMicrotask(() => near && bar.go(span()[0] - 0.15)); } };
  const now = () => ({ params: state.params || {}, duration: state.paramSec || null });
  const stage = lookStage($("[data-live]"), { id: live.id, title: item.title, aspect: "16:9", ...now(), onReady: (i) => { bar?.setDuration(i.duration); times(); } });
  bar = transport($("[data-bar]"), { duration: live.duration, targets: () => [stage, cut], fullscreen: () => stage.frame, extra: true, marks: span, onTime: base.onTime });
  const node = { before: () => span()[0] - 0.02, mid: () => total() / 2, after: () => span()[1] + 0.02 };
  function times() { host.querySelectorAll("[data-node]").forEach((b) => { b.querySelector("span").textContent = node[b.dataset.node]().toFixed(1); }); }
  pics(); times();
  host.querySelectorAll("[data-node]").forEach((b) => { b.onclick = () => { near = false; $("[data-k=near]").setAttribute("aria-pressed", false); bar.set(false); bar.go(node[b.dataset.node]()); }; });
  $("[data-k=near]").onclick = (e) => { near = !near; e.currentTarget.setAttribute("aria-pressed", near); if (near) { bar.go(span()[0] - 0.15); bar.set(true); } };
  $("[data-k=cut]").onclick = (e) => { state.withCut = !state.withCut; e.currentTarget.setAttribute("aria-pressed", state.withCut); $("[data-cutpic]").hidden = !state.withCut; $(".lk2-join-pics").classList.toggle("is-two", state.withCut); };
  $("[data-k=close]")?.addEventListener("click", () => { state.stageMode = "video"; redraw(); });
  // 按用户自己说的方向判断，不假装看过她的素材
  const suit = () => {
    const f = $(".lk2-suit"), a = f.a.value, b = f.b.value, mine = val("direction"), out = f.querySelector("output"), bad = a && b && a !== "none" && b !== "none" && BACK[a] === b;
    out.dataset.bad = Boolean(bad || (mine && a && BACK[a] === mine));
    out.textContent = !a || !b ? "选好方向，看看接不接得上" : bad ? `两段一个${SIDE[a]}、一个${SIDE[b]}，接上会像撞了一下。换一段同方向的，或者把后一段左右翻过来` : mine && BACK[a] === mine ? `这个过渡是${SIDE[mine]}走的，和你的画面相反。先在参数里把移动方向改成${a}` : a === "none" && b === "none" ? "两段都不动，靠过渡自己带过去，时长别超过 1 秒" : a === b ? "方向一致，接得上" : "一段动一段不动，切在动作快停的时候";
  };
  $(".lk2-suit").onchange = suit; $(".lk2-suit").onsubmit = (e) => e.preventDefault(); suit();
  if (open) {
    const panel = paramPanel($("[data-params]"), live, { onError: (m) => toast(m, true), onChange: (_all, changed, sec) => { state.params = changed; state.paramSec = sec; pics(); times(); suit(); stage.update({ params: changed, duration: sec }, 300); } });
    if (Object.keys(state.params || {}).length || state.paramSec) panel.set(state.params || {}, state.paramSec);
    $("[data-k=reset]").onclick = () => panel.set({}, null);
  }
  return () => { near = false; bar.stop(); stage.destroy(); };
}
const dirs = (name) => ` <select class="lk2-select" name="${name}"><option value="">选一个</option>${Object.entries(SIDE).map(([k, n]) => `<option value="${k}">${n}动</option>`).join("")}<option value="none">不动</option></select>`;

/** 只有前后两个镜头、没有过渡本身：连着播，看切点。 */
function pairOfShots(host, item, base) {
  host.innerHTML = `<div class="lk2-cmp-grid"><div data-a></div><div data-b></div></div><div class="lk2-cutbar"><button type="button" class="lk2-btn lk2-btn-primary lk2-btn-sm" data-k="join">连着播，看切点</button><span class="lk2-meta-text">先播前一段，播完立刻接后一段</span></div>`;
  const a = player(host.querySelector("[data-a]"), { ...base, src: item.shotAUrl, poster: item.shotAPoster, badge: item.shotALabel || "前一段", segments: [], autoplay: false, loop: false, onPlay: (on) => { if (!on && a.video.ended && chain) { chain = false; b.go(0); b.play(); } } });
  const b = player(host.querySelector("[data-b]"), { ...base, src: item.shotBUrl, poster: item.shotBPoster, badge: item.shotBLabel || "后一段", segments: [], autoplay: false, loop: false });
  let chain = false;
  host.querySelector("[data-k=join]").onclick = () => { chain = true; b.pause(); b.go(0); a.go(0); a.play(); };
  return () => { a.destroy(); b.destroy(); };
}
