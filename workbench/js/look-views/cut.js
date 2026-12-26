/** 看剪点：支持单切点与多切点节奏模式；有音轨时并列显示画面轨与声音轨，无音轨时隐藏声音轨并明示；可只循环当前切点前后各一秒。 */
import { esc } from "../look-api.js";
import { freeze, player, settle } from "./kit.js";

export const ready = (item) => Boolean(item?.cut && item.cut.kind !== "na");

export function mount(host, { item, base }) {
  const c = item.cut, F = 1 / 30;
  const isRhythm = c.kind === "rhythm" && Array.isArray(c.cuts) && c.cuts.length >= 2;
  const points = isRhythm ? c.cuts : [c.at];
  const hasAudio = c.hasAudio !== undefined ? Boolean(c.hasAudio) : c.sound != null;
  const sound = hasAudio && c.sound != null ? c.sound : null;
  const note = c.note || "";
  let active = isRhythm && !points.includes(c.at) ? points[0] : c.at;
  let totalSec = item.duration || Math.max(...points) * 1.5;

  const soundText = () => {
    if (!hasAudio) return "本演示无音轨";
    if (sound == null) return "含音轨，声音无独立切点";
    const gap = Math.round((sound - active) * 100) / 100;
    return Math.abs(gap) < 0.04 ? "声音和画面同时换" : gap < 0 ? `后一段的声音提前 ${-gap} 秒进来` : `前一段的声音多留 ${gap} 秒`;
  };
  const summaryHtml = () => (isRhythm
    ? `共 <b class="mono">${points.length}</b> 处切点，当前看第 ${points.indexOf(active) + 1} 处（<b class="mono">${active.toFixed(2)}</b> 秒），${esc(soundText())}`
    : `画面在 <b class="mono">${active.toFixed(2)}</b> 秒切，${esc(soundText())}`);

  const buildVideoLane = (total) => {
    if (!isRhythm) return `<b>画面</b><i class="a">前一段</i><i class="b">后一段</i>`;
    const bounds = [0, ...points, total];
    const segs = bounds.slice(0, -1).map((a, i) => {
      const b = bounds[i + 1], left = (a / total) * 100, width = Math.max(0.4, ((b - a) / total) * 100);
      return `<i class="${i % 2 === 0 ? "a" : "b"} is-seg" style="left:calc(48px + var(--w) * ${(left / 100).toFixed(5)});width:calc(var(--w) * ${(width / 100).toFixed(5)} - 1px)">${i + 1}</i>`;
    }).join("");
    const pins = points.map((t) => `<span class="lk2-cut-pin${t === active ? " is-on" : ""}" data-pin="${t}" style="left:calc(48px + var(--w) * ${(t / total).toFixed(5)})" aria-hidden="true"></span>`).join("");
    return `<b>画面</b>${segs}${pins}`;
  };

  host.innerHTML = `<div data-p></div>
    <div class="lk2-tracks${isRhythm ? " is-rhythm" : ""}" style="--cut:0;--snd:0">
      <div class="lk2-lane" data-lane="video">${buildVideoLane(totalSec)}</div>
      ${hasAudio && sound != null ? `<div class="lk2-lane is-sound"><b>声音</b><i class="a"></i><i class="b"></i></div>` : ""}
      <span class="lk2-now" aria-hidden="true"></span>
    </div>
    ${isRhythm ? `<div class="lk2-cut-jumps" role="group" aria-label="点击跳转到某一处切点">${points.map((t, i) => `<button type="button" class="lk2-seg-chip" data-cut-jump="${t}" aria-pressed="${t === active}"><span>第 ${i + 1} 切</span><span class="lk2-seg-time mono">${t.toFixed(2)}s</span></button>`).join("")}</div>` : ""}
    <div class="lk2-cutbar">
      <button type="button" class="lk2-btn lk2-btn-sm" data-c="near" aria-pressed="false">只循环切点前后 1 秒</button>
      ${hasAudio ? `<button type="button" class="lk2-btn lk2-btn-sm" data-c="hide" aria-pressed="false">遮住画面只听</button>` : ""}
      <span class="lk2-meta-text" data-c="summary">${summaryHtml()}</span>
    </div>
    <div class="lk2-freezes" data-c="freezes">${freeze(item.videoUrl, active - F, "切之前最后一帧")}${freeze(item.videoUrl, active + F / 2, "切之后第一帧")}${note ? `<p>${esc(note)}</p>` : ""}</div>`;

  const lanes = host.querySelector(".lk2-tracks"), near = host.querySelector("[data-c=near]");
  const lay = (total) => {
    if (!total || total <= 0) return;
    if (isRhythm && Math.abs(total - totalSec) > 0.05) {
      totalSec = total;
      host.querySelector("[data-lane=video]").innerHTML = buildVideoLane(totalSec);
    } else {
      totalSec = total;
    }
    lanes.style.setProperty("--cut", active / total);
    if (sound != null) lanes.style.setProperty("--snd", sound / total);
  };
  lay(totalSec);

  const p = player(host.querySelector("[data-p]"), {
    ...base, audio: hasAudio,
    onTime: (t, total) => { lay(total); lanes.style.setProperty("--t", t / total); base.onTime?.(t, total); },
    onRange: (r, id) => { near.setAttribute("aria-pressed", Boolean(r) && !id); base.onRange?.(r, id); },
  });

  const bindFreezes = () => {
    settle(host);
    host.querySelectorAll("[data-t]").forEach((b) => { b.onclick = () => { p.pause(); p.go(Number(b.dataset.t)); }; });
  };
  bindFreezes();

  const focusCut = (t, loop = false) => {
    active = t;
    host.querySelectorAll("[data-cut-jump]").forEach((b) => b.setAttribute("aria-pressed", Number(b.dataset.cutJump) === active));
    host.querySelectorAll("[data-pin]").forEach((el) => el.classList.toggle("is-on", Number(el.dataset.pin) === active));
    host.querySelector("[data-c=summary]").innerHTML = summaryHtml();
    const box = host.querySelector("[data-c=freezes]");
    box.innerHTML = `${freeze(item.videoUrl, active - F, "切之前最后一帧")}${freeze(item.videoUrl, active + F / 2, "切之后第一帧")}${note ? `<p>${esc(note)}</p>` : ""}`;
    bindFreezes();
    lay(p.total || totalSec);
    if (loop) p.range([Math.max(0, active - 1), Math.min(p.total || totalSec, active + 1)]);
    else { p.range(null, "", false); p.pause(); p.go(active); }
  };

  near.onclick = () => (near.getAttribute("aria-pressed") === "true" ? p.range(null) : p.range([Math.max(0, active - 1), Math.min(p.total || totalSec, active + 1)]));
  const hideBtn = host.querySelector("[data-c=hide]");
  if (hideBtn) {
    hideBtn.onclick = (e) => {
      const on = e.currentTarget.getAttribute("aria-pressed") !== "true";
      e.currentTarget.setAttribute("aria-pressed", on);
      host.querySelector(".lk2-stage-frame").classList.toggle("is-hidden", on);
      if (on && p.video.muted) host.querySelector("[data-vid=sound]")?.click();
    };
  }
  host.querySelectorAll("[data-cut-jump]").forEach((b) => {
    b.onclick = () => focusCut(Number(b.dataset.cutJump), near.getAttribute("aria-pressed") === "true");
  });
  return () => p.destroy();
}
