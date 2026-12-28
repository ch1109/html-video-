/** 调色前后（T05）：有原图时提供拖着比/并排/只看原来/只看结果四模式与观测部位标签；缺原图时诚实降级为单图，绝不伪造滑杆。 */
import { esc } from "../look-api.js";
import { player } from "./kit.js";

export const ready = (item) => Boolean(item && ((item.beforeUrl && item.afterUrl) || item.videoUrl || item.imageUrl || item.posterUrl));

export function mount(host, { item, profile, onZoom, base, hasViewLack = false }) {
  const hasPair = Boolean(item.beforeUrl && item.afterUrl);
  const notes = profile?.gradeNotes || null;
  const checks = Array.isArray(notes?.checks) ? notes.checks : [];
  let mode = "drag";
  let split = 50;
  let activeZone = checks[0]?.zone || "";
  let vidPlayer = null;

  const zoom = (url, alt, cap) => {
    if (onZoom) onZoom(url, alt, cap);
  };

  const notesHtml = () => {
    if (!notes?.summary && !checks.length) return "";
    const cur = checks.find((x) => x.zone === activeZone) || null;
    return `
      <div class="lk2-gr-notes">
        ${notes.summary ? `<p class="lk2-gr-summary">${esc(notes.summary)}</p>` : ""}
        ${
          checks.length
            ? `<div class="lk2-gr-zones" role="group" aria-label="观测部位">
                ${checks.map((ch) => `<button type="button" class="lk2-seg-chip" data-gr-zone="${esc(ch.zone)}" aria-pressed="${ch.zone === activeZone}">${esc(ch.label)}</button>`).join("")}
              </div>`
            : ""
        }
        ${
          cur
            ? `<div class="lk2-gr-detail" role="region" aria-label="${esc(cur.label)}前后对比说明">
                <div><span class="lk2-eyebrow">调色前</span><p>${esc(cur.before)}</p></div>
                <div class="is-after"><span class="lk2-eyebrow">调色后</span><p>${esc(cur.after)}</p></div>
              </div>`
            : ""
        }
      </div>`;
  };

  const bindNotes = () => {
    host.querySelectorAll("[data-gr-zone]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const z = btn.dataset.grZone;
        activeZone = activeZone === z ? "" : z;
        draw(`[data-gr-zone="${CSS.escape(z)}"]`);
      })
    );
  };

  const draw = (focusSel = "") => {
    if (!hasPair) {
      vidPlayer?.destroy();
      vidPlayer = null;
      const lackHtml = hasViewLack ? "" : `<p class="lk2-lack">没有处理前的原图，只能看结果。</p>`;
      if (item.videoUrl) {
        host.innerHTML = `<div class="lk2-gr">${lackHtml}<div data-gr-vid></div>${notesHtml()}</div>`;
        vidPlayer = player(host.querySelector("[data-gr-vid]"), base || { src: item.videoUrl, poster: item.posterUrl, label: item.title, badge: item.sourceLabel, duration: item.duration, segments: item.segments });
        bindNotes();
        if (focusSel) host.querySelector(focusSel)?.focus({ preventScroll: true });
        return;
      }
      const url = item.afterUrl || item.imageUrl || item.posterUrl || "";
      const alt = item.afterLabel || item.title || "结果画面";
      host.innerHTML = `
        <div class="lk2-gr">
          ${lackHtml}
          <div class="lk2-bezel">
            <div class="lk2-stage-frame">
              <button type="button" class="lk2-img-zoom-btn" data-gr-zoom="${esc(url)}" data-gr-alt="${esc(alt)}" aria-label="放大看 ${esc(alt)}">
                <img src="${esc(url)}" alt="${esc(alt)}">
              </button>
              <div class="lk2-stage-badges"><span class="lk2-badge lk2-badge-muted">仅结果图</span></div>
            </div>
          </div>
          ${notesHtml()}
        </div>`;
      host.querySelector("[data-gr-zoom]")?.addEventListener("click", (e) => {
        const el = e.currentTarget;
        zoom(el.dataset.grZoom, el.dataset.grAlt, `${item.title} · 仅结果图`);
      });
      bindNotes();
      if (focusSel) host.querySelector(focusSel)?.focus({ preventScroll: true });
      return;
    }

    const drag = mode === "drag";
    const side = mode === "side";
    const panels = [
      ["before", item.beforeUrl, item.beforeLabel || "调色前"],
      ["after", item.afterUrl, item.afterLabel || "调色后"],
    ].filter(([k]) => side || k === mode);

    host.innerHTML = `
      <div class="lk2-gr">
        <div class="lk2-bezel">
          ${
            drag
              ? `<div class="lk2-slider-stage is-hero" style="--split:${split}%">
                  <img class="lk2-slider-base" src="${esc(item.afterUrl)}" alt="${esc(item.afterLabel || "调色后")}">
                  <div class="lk2-slider-top"><img src="${esc(item.beforeUrl)}" alt="${esc(item.beforeLabel || "调色前")}"></div>
                  <div class="lk2-slider-divider" aria-hidden="true"><span>↔</span></div>
                  <div class="lk2-slider-tag is-left">${esc(item.beforeLabel || "调色前")}</div>
                  <div class="lk2-slider-tag is-right">${esc(item.afterLabel || "调色后")}</div>
                  <input type="range" class="lk2-slider-input" min="0" max="100" value="${split}" aria-label="拖动分界线，对比处理前后">
                </div>`
              : `<div class="lk2-cmp-grid${side ? "" : " is-one"}">
                  ${panels
                    .map(
                      ([, u, n]) => `
                    <figure class="lk2-cmp-pane">
                      <div class="lk2-cmp-media">
                        <button type="button" class="lk2-img-zoom-btn" data-gr-zoom="${esc(u)}" data-gr-alt="${esc(n)}">
                          <img src="${esc(u)}" alt="${esc(n)}">
                        </button>
                        <span class="lk2-cmp-tag">${esc(n)}</span>
                      </div>
                    </figure>`
                    )
                    .join("")}
                </div>`
          }
          <div class="lk2-stage-controls">
            <div class="lk2-seg-group" role="group" aria-label="怎么比">
              ${[
                ["drag", "拖着比"],
                ["side", "并排"],
                ["before", "只看原来"],
                ["after", "只看结果"],
              ]
                .map(([k, n]) => `<button type="button" class="lk2-seg-btn" data-pair="${k}" aria-pressed="${k === mode}">${n}</button>`)
                .join("")}
            </div>
            <span class="lk2-meta-text tnum" data-gr-readout>${drag ? `对比中轴 ${split}% · 左右拖拽核对` : "同一张底图，只有处理不同"}</span>
          </div>
        </div>
        ${notesHtml()}
      </div>`;

    const slider = host.querySelector(".lk2-slider-input");
    slider?.addEventListener("input", () => {
      split = Number(slider.value);
      host.querySelector(".lk2-slider-stage")?.style.setProperty("--split", `${split}%`);
      const rd = host.querySelector("[data-gr-readout]");
      if (rd) rd.textContent = `对比中轴 ${split}% · 左右拖拽核对`;
    });
    host.querySelectorAll("[data-pair]").forEach((b) =>
      b.addEventListener("click", () => {
        mode = b.dataset.pair;
        draw(`[data-pair="${mode}"]`);
      })
    );
    host.querySelectorAll("[data-gr-zoom]").forEach((b) =>
      b.addEventListener("click", () => zoom(b.dataset.grZoom, b.dataset.grAlt, `${item.title} · ${b.dataset.grAlt}`))
    );
    bindNotes();
    if (focusSel) host.querySelector(focusSel)?.focus({ preventScroll: true });
  };

  draw();
  return () => {
    vidPlayer?.destroy();
    vidPlayer = null;
  };
}
