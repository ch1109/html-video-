/** 只展示与当前成片对应的分镜。所有跳转、循环使用同一条播放器时间轴。 */
import { clock } from "./words.js";
import { userText } from "./ui.js";

export function bindChapters(host, video, map) {
  if (!map?.timelineMatched || (!map.shots.length && !map.sentences.length)) return;
  const { shots, sentences, fps, totalFrames } = map;
  const fmt = (it) => clock(it.startSec);
  const label = (it, i) => it.text || it.title || `镜头 ${i + 1}`;
  const rows = (list, key) => list.map((it, i) => `
    <button type="button" data-${key}="${i}" class="chapter-row">
      <time>${fmt(it)}</time>${userText(label(it, i))}
    </button>`).join("");
  host.innerHTML = `
    <div class="chapter-head">
      <details class="chapter-menu">
        <summary>${[shots.length && `${shots.length} 个镜头`, sentences.length && `${sentences.length} 句台词`].filter(Boolean).join(" · ")}</summary>
        <div class="chapter-flyout">
          <input class="input" type="search" placeholder="找镜头或台词" aria-label="找镜头或台词">
          ${shots.length ? '<label class="loop-context"><input type="checkbox"> 循环时多看前后各 1.5 秒，检查转场</label>' : ""}
          <div class="chapter-list">
            ${rows(shots, "shot")}${rows(sentences, "line")}
            <p class="wz-muted" hidden>没有符合的片段</p>
          </div>
        </div>
      </details>
      <span class="chapter-now" data-user-text></span>
      ${shots.length ? '<button type="button" class="chapter-loop" aria-pressed="false">循环这段</button>' : ""}
    </div>
    <div class="chapter-track" aria-hidden="true">${shots.map((s) =>
      `<i style="left:${s.startFrame * 100 / totalFrames}%;width:${(s.endFrameExclusive - s.startFrame) * 100 / totalFrames}%"></i>`).join("")}</div>`;
  const menu = host.querySelector("details");
  const search = host.querySelector("input");
  const loop = host.querySelector(".chapter-loop");
  const context = host.querySelector(".loop-context input");
  const current = host.querySelector(".chapter-now");
  const bars = [...host.querySelectorAll(".chapter-track i")];
  const buttons = [...host.querySelectorAll(".chapter-row")];
  let segment = null;
  let last = -1;
  let raf = 0;
  const find = (list, frame) => list.findIndex((it) => it.startFrame <= frame && frame < it.endFrameExclusive);
  const frame = () => Math.floor(video.currentTime * fps + 0.0001);
  const sync = () => {
    const f = frame();
    const i = find(shots, f);
    const line = sentences.find((s) => s.startSec <= video.currentTime && video.currentTime < s.endSec);
    const text = line?.text || (shots[i] ? label(shots[i], i) : "");
    if (current.textContent !== text) current.textContent = current.title = text;
    if (last !== i) {
      bars[last]?.classList.remove("active");
      bars[i]?.classList.add("active");
      last = i;
    }
    if (loop) loop.disabled = i < 0 && !segment;
  };
  function setLoop(s) {
    segment = s;
    if (!loop) return;
    loop.setAttribute("aria-pressed", String(Boolean(s)));
    loop.textContent = s ? "停止循环" : "循环这段";
    cancelAnimationFrame(raf);
    if (s && !video.paused) raf = requestAnimationFrame(checkEnd);
  }
  function checkEnd() {
    if (!host.isConnected || !segment || video.paused) return;
    if (!video.seeking && frame() >= segment.endFrameExclusive) video.currentTime = segment.startFrame / fps;
    raf = requestAnimationFrame(checkEnd);
  }
  video.addEventListener("play", () => setLoop(segment));
  video.addEventListener("ended", () => {
    if (!segment || !host.isConnected) return;
    video.currentTime = segment.startFrame / fps;
    video.play().catch(() => setLoop(null));
  });
  video.addEventListener("seeking", () => {
    if (segment && (frame() < segment.startFrame || frame() >= segment.endFrameExclusive)) setLoop(null);
    sync();
  });
  video.addEventListener("timeupdate", sync);
  loop?.addEventListener("click", () => {
    if (segment) return setLoop(null);
    const s = shots[find(shots, frame())];
    if (!s) return;
    const margin = context?.checked ? Math.round(fps * 1.5) : 0;
    const startFrame = Math.max(0, s.startFrame - margin);
    video.currentTime = startFrame / fps;
    setLoop({ startFrame, endFrameExclusive: Math.min(totalFrames, s.endFrameExclusive + margin) });
    video.play().catch(() => setLoop(null));
  });
  context?.addEventListener("change", () => setLoop(null));
  menu.addEventListener("toggle", () => { if (menu.open) search.focus({ preventScroll: true }); });
  menu.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      menu.open = false;
      menu.querySelector("summary").focus();
    }
  });
  menu.addEventListener("focusout", (e) => {
    if (e.relatedTarget && !menu.contains(e.relatedTarget)) menu.open = false;
  });
  search.addEventListener("input", () => {
    const q = search.value.trim().toLowerCase();
    for (const b of buttons) b.hidden = !b.textContent.toLowerCase().includes(q);
    menu.querySelector("p").hidden = buttons.some((b) => !b.hidden);
  });
  for (const btn of buttons) btn.addEventListener("click", () => {
    const target = shots[btn.dataset.shot] || sentences[btn.dataset.line];
    setLoop(null);
    video.pause();
    // 秒数显示会四舍五入，跳转落在目标帧内，避免停到上一帧。
    video.currentTime = Math.max(target.startSec, (target.startFrame + 0.01) / fps);
    menu.open = false;
    menu.querySelector("summary").focus({ preventScroll: true });
    sync();
  });
  sync();
}
