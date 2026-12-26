/** 看讲法：事实一样，只换先后。两种讲法并排，点一件事能看到它在另一种讲法里挪到了哪。 */
import { esc } from "../look-api.js";

export const ready = (_item, profile) => Boolean(profile.story);

export function mount(host, { profile }) {
  const s = profile.story, no = Object.fromEntries(s.facts.map((f, i) => [f.id, i + 1])), text = Object.fromEntries(s.facts.map((f) => [f.id, f.text]));
  let pair = s.versions.slice(0, 2).map((v) => v.id);
  const draw = () => {
    host.innerHTML = `<div class="lk2-story">
      <p class="lk2-story-top"><strong>${esc(s.topic)}</strong><span>同样 ${s.facts.length} 件事，只换先后。点一件，看它挪到了哪</span></p>
      <div class="lk2-story-cols">${pair.map((id, n) => { const v = s.versions.find((x) => x.id === id); return `<section>
        <header>${s.versions.length > 2 ? `<select class="lk2-select" data-col="${n}" aria-label="第 ${n + 1} 种讲法">${s.versions.map((x) => `<option value="${x.id}"${x.id === id ? " selected" : ""}>${esc(x.title)}</option>`).join("")}</select>` : `<h3>${esc(v.title)}</h3>`}<p>${esc(v.line || "")}</p></header>
        <ol>${v.beats.map((b) => `<li><button type="button" data-fact="${b.fact}" aria-pressed="false"${b.fact ? "" : " disabled"}><i aria-hidden="true">${b.fact ? no[b.fact] : "·"}</i><span><em>${esc(b.role)}</em>${esc(b.say || text[b.fact] || "")}</span></button></li>`).join("")}</ol></section>`; }).join("")}</div>
      <p class="lk2-meta-text">编号相同就是同一件事。带走的只有排法和每一步的作用，这里的故事不会进你的作品。</p></div>`;
    host.querySelectorAll("[data-fact]").forEach((b) => { b.onclick = () => { const on = b.getAttribute("aria-pressed") !== "true"; host.querySelectorAll("[data-fact]").forEach((x) => x.setAttribute("aria-pressed", on && x.dataset.fact === b.dataset.fact)); }; });
    host.querySelectorAll("[data-col]").forEach((x) => { x.onchange = () => { pair[x.dataset.col] = x.value; draw(); host.querySelector(`[data-col="${x.dataset.col}"]`)?.focus(); }; });
  };
  draw();
}
