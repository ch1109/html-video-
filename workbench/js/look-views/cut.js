/** 看剪点：画面和声音各一条线，切在哪、声音差多少一眼看见。可以只循环切点前后各一秒。 */
import { esc } from "../look-api.js";
import { freeze, player, settle } from "./kit.js";

export const ready = (item) => Boolean(item?.cut);

export function mount(host, { item, state, base }) {
  const { at, sound, note } = item.cut, gap = Math.round((sound - at) * 100) / 100, F = 1 / 30;
  const how = Math.abs(gap) < 0.04 ? "声音和画面同时换" : gap < 0 ? `后一段的声音提前 ${-gap} 秒进来` : `前一段的声音多留 ${gap} 秒`;
  host.innerHTML = `<div data-p></div>
    <div class="lk2-tracks" style="--cut:0;--snd:0">
      <div class="lk2-lane"><b>画面</b><i class="a">前一段</i><i class="b">后一段</i></div>
      <div class="lk2-lane is-sound"><b>声音</b><i class="a"></i><i class="b"></i></div>
      <span class="lk2-now" aria-hidden="true"></span>
    </div>
    <div class="lk2-cutbar">
      <button type="button" class="lk2-btn lk2-btn-sm" data-c="near" aria-pressed="false">只循环切点前后 1 秒</button>
      <button type="button" class="lk2-btn lk2-btn-sm" data-c="hide" aria-pressed="false">遮住画面只听</button>
      <span class="lk2-meta-text">画面在 <b class="mono">${at.toFixed(2)}</b> 秒切，${esc(how)}</span>
    </div>
    <div class="lk2-freezes">${freeze(item.videoUrl, at - F, "切之前最后一帧")}${freeze(item.videoUrl, at + F / 2, "切之后第一帧")}${note ? `<p>${esc(note)}</p>` : ""}</div>`;
  const lanes = host.querySelector(".lk2-tracks"), near = host.querySelector("[data-c=near]");
  const lay = (total) => { lanes.style.setProperty("--cut", at / total); lanes.style.setProperty("--snd", sound / total); };
  lay(item.duration || at * 2);
  const p = player(host.querySelector("[data-p]"), {
    ...base, audio: true,
    onTime: (t, total) => { lay(total); lanes.style.setProperty("--t", t / total); base.onTime?.(t, total); },
    onRange: (r, id) => { near.setAttribute("aria-pressed", Boolean(r) && !id); base.onRange?.(r, id); },
  });
  settle(host);
  near.onclick = () => (near.getAttribute("aria-pressed") === "true" ? p.range(null) : p.range([Math.max(0, at - 1), Math.min(p.total, at + 1)]));
  host.querySelector("[data-c=hide]").onclick = (e) => {
    const on = e.currentTarget.getAttribute("aria-pressed") !== "true";
    e.currentTarget.setAttribute("aria-pressed", on); host.querySelector(".lk2-stage-frame").classList.toggle("is-hidden", on);
    if (on && p.video.muted) host.querySelector("[data-vid=sound]").click();
  };
  host.querySelectorAll("[data-t]").forEach((b) => { b.onclick = () => { p.pause(); p.go(Number(b.dataset.t)); }; });
  return () => p.destroy();
}
