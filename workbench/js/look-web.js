/** 收来的网页代码：点了才运行，跑不了就退回录屏、截图或代码，并一直写明现在能不能操作。 */
import { esc } from "./look-api.js";

const WAIT = 4000; // 这么久没有回音，就当脚本没跑起来
function hasGpu() {
  try { const g = document.createElement("canvas").getContext("webgl2") || document.createElement("canvas").getContext("webgl"); g?.getExtension("WEBGL_lose_context")?.loseContext(); return Boolean(g); } catch { return false; }
}

/** o: {run 运行地址, gpu 要不要图形加速, outside 要联网取几处, video 录屏, image 截图, source 有没有代码可看, name} */
export function webPreview(host, o) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const kind = () => (o.video && !(calm.matches && o.image) ? "录屏" : o.image ? "截图" : o.source ? "代码" : "来源");
  let frame = null, timer = 0, alive = false, trouble = "", blocked = 0;
  host.innerHTML = `<div class="wp"><div class="wp-view"></div><div class="wp-bar"><p role="status"></p><button type="button" class="btn btn-sm" data-wp></button></div></div>`;
  const view = host.querySelector(".wp-view"), say = host.querySelector("[role=status]"), b = host.querySelector("[data-wp]"), can = !o.gpu || hasGpu();
  const seeing = () => ({ 录屏: "现在看到的是录屏，不能操作。", 截图: "现在看到的是截图，不能操作。", 代码: "没有录屏和截图，先看下面的代码。", 来源: "没有录屏和截图，去来源看。" })[kind()];

  function rest(why = "") {
    clearTimeout(timer); frame?.remove(); frame = null; alive = false;
    view.innerHTML = kind() === "录屏" ? `<video src="${esc(o.video)}"${o.image ? ` poster="${esc(o.image)}"` : ""} controls muted playsinline preload="metadata" aria-label="${esc(o.name)}的录屏"></video>` : o.image ? `<img src="${esc(o.image)}" alt="${esc(o.name)}的截图">` : "";
    view.hidden = !view.firstChild;
    say.textContent = [why, seeing(), !can ? "这个网页要用图形加速，当前浏览器没有，所以没法在这里运行。" : calm.matches && !why ? "你的系统设了减弱动态效果，点了才会动。" : ""].filter(Boolean).join("");
    b.hidden = !can; b.textContent = why ? "再试一次" : "运行这个网页";
  }
  const tell = () => { say.textContent = ["正在运行，可以操作。它不能联网，也读不到工作台里的内容。", o.outside || blocked ? "它要联网取的东西没有加载，画面可能不完整。" : "", trouble ? `运行时报错：${trouble}` : ""].filter(Boolean).join(""); };
  function start() {
    trouble = ""; blocked = 0;
    frame = Object.assign(document.createElement("iframe"), { title: `${o.name}，正在运行`, src: o.run, referrerPolicy: "no-referrer" });
    frame.setAttribute("sandbox", "allow-scripts");
    view.hidden = false; view.replaceChildren(frame);
    say.textContent = "正在打开…"; b.textContent = "停下";
    timer = setTimeout(() => { if (!alive) rest("脚本没能运行。"); }, WAIT);
  }
  const hear = (e) => {
    if (!frame || e.source !== frame.contentWindow || e.data?.avs !== "web") return;
    if (e.data.k === "alive") { alive = true; clearTimeout(timer); }
    if (e.data.k === "error") trouble ||= String(e.data.m);
    if (e.data.k === "blocked") blocked += 1;
    if (alive) tell();
  };
  const turn = () => { if (!frame) rest(); };
  window.addEventListener("message", hear); calm.addEventListener("change", turn);
  b.onclick = (e) => { e.stopPropagation(); frame ? rest() : start(); };
  rest();
  return { destroy() { clearTimeout(timer); window.removeEventListener("message", hear); calm.removeEventListener("change", turn); frame?.remove(); host.replaceChildren(); } };
}
