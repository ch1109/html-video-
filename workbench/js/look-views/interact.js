/** 拖放交互（T11）与隔离交互沙盒（D4）：仅在 sample.interactive === true 时启用六态可操作沙盒（鼠标/触摸/键盘）与事件回放；否则诚实标「仅录屏演示」。 */
import { esc } from "../look-api.js";
import { player } from "./kit.js";

const STATE_NAME = {
  idle: "待操作",
  dragging: "拖动中",
  hover: "吸附预示",
  dropped: "已吸附落位",
  cancelled: "已取消回弹",
  error: "投放区域不匹配",
};

const acceptsItem = (zone, item) => {
  if (!zone || !item) return false;
  if (zone.accept === "*") return true;
  if (Array.isArray(zone.accept)) return zone.accept.includes(item.group) || zone.accept.includes(item.id);
  return zone.accept === item.group || zone.accept === item.id;
};

export const ready = (item, profile, live) =>
  Boolean((live?.interactive && profile?.interactive?.items?.length && profile?.interactive?.zones?.length) || item?.videoUrl || item?.imageUrl);

export function mount(host, { item, profile, live, base, hasViewLack = false }) {
  const cfg = profile?.interactive || null;
  const canInteract = Boolean(live?.interactive === true && cfg?.items?.length && cfg?.zones?.length);

  // 非交互条目：严禁伪造按钮或可拖拽控件，明确标注「仅录屏演示」
  if (!canInteract) {
    host.innerHTML = `
      <div class="lk2-sb-readonly">
        ${hasViewLack ? "" : `<p class="lk2-lack">仅录屏演示，暂不可直接操作。</p>`}
        <div data-sb-fallback></div>
      </div>`;
    const slot = host.querySelector("[data-sb-fallback]");
    if (base?.src) {
      const p = player(slot, base);
      return () => p.destroy();
    }
    if (item?.imageUrl || item?.posterUrl) {
      const u = item.imageUrl || item.posterUrl;
      slot.innerHTML = `<div class="lk2-stage-frame"><img class="lk2-video" src="${esc(u)}" alt="${esc(item.title || "")}"></div>`;
    }
    return () => {};
  }

  const items = cfg.items;
  const zones = cfg.zones;
  const zoneLabel = (id) => zones.find((z) => z.id === id)?.label || id || "";
  const itemLabel = (id) => items.find((x) => x.id === id)?.label || id || "";
  const acceptText = (z) => (Array.isArray(z.accept) ? z.accept.join(" / ") : z.accept === "*" ? "任意项" : z.accept);

  let status = "idle";
  let statusMsg = cfg.guide || "拖起任意卡片放入对应区域；也可用空格/回车抓起，方向键或 Tab 选区域，回车放下，Esc 取消。";
  let placements = {}; // itemId -> zoneId
  let grabbedId = null;
  let hoverZoneId = null;
  let errorZoneId = null;
  let sessionStart = 0;
  let log = []; // [{ t, type, item, zone, state }]
  let lastLog = [];
  let replaying = false;
  let replayIdx = -1;
  let replayTimers = [];
  let dead = false;
  let dragCleanup = null;

  const clearReplayTimers = () => {
    replayTimers.forEach((id) => clearTimeout(id));
    replayTimers = [];
  };

  const record = (type, itemId, zoneId, nextState) => {
    const now = performance.now();
    if (!log.length) sessionStart = now;
    const ev = { t: Math.round(now - sessionStart), type, item: itemId || "", zone: zoneId || "", state: nextState };
    log.push(ev);
    lastLog = log.slice();
  };

  const setStatus = (nextState, msg) => {
    status = nextState;
    statusMsg = msg;
    const badge = host.querySelector("[data-sb-badge]");
    const note = host.querySelector("[data-sb-msg]");
    const arena = host.querySelector("[data-sb-arena]");
    if (badge) {
      badge.textContent = STATE_NAME[nextState] || nextState;
      badge.dataset.state = nextState;
    }
    if (note) note.textContent = msg;
    if (arena) arena.dataset.sbState = nextState;
  };

  const paintLog = () => {
    const ul = host.querySelector("[data-sb-log]");
    const replayBtn = host.querySelector('[data-sb="replay"]');
    if (replayBtn) replayBtn.disabled = replaying || !lastLog.length;
    if (!ul) return;
    const list = replaying ? lastLog : log;
    if (!list.length) {
      ul.innerHTML = `<li class="lk2-sb-empty">尚未记录操作事件</li>`;
      return;
    }
    ul.innerHTML = list
      .map(
        (ev, idx) => `
        <li class="${replaying && idx === replayIdx ? "is-active" : ""}" data-sb-ev="${idx}">
          <span class="mono lk2-sb-t">${(ev.t / 1000).toFixed(2)}s</span>
          <span class="lk2-sb-st is-${esc(ev.state)}">${esc(STATE_NAME[ev.state] || ev.state)}</span>
          <span>${esc(itemLabel(ev.item))}${ev.zone ? ` → ${esc(zoneLabel(ev.zone))}` : ""}</span>
        </li>`
      )
      .join("");
  };

  const paintBoard = () => {
    const pool = host.querySelector("[data-sb-pool]");
    const zoneWrap = host.querySelector("[data-sb-zones]");
    if (!pool || !zoneWrap) return;

    const freeItems = items.filter((it) => !placements[it.id]);
    pool.innerHTML = freeItems.length
      ? freeItems
          .map(
            (it) => `<button type="button" class="lk2-sb-item${grabbedId === it.id ? " is-grabbed" : ""}" data-sb-item="${esc(it.id)}" aria-grabbed="${grabbedId === it.id}">
              <strong>${esc(it.label)}</strong>
              <small>${esc(it.group)}</small>
            </button>`
          )
          .join("")
      : `<span class="lk2-meta-text">全部卡片已就位，点「重置」可再试一次。</span>`;

    zoneWrap.innerHTML = zones
      .map((z) => {
        const inside = items.filter((it) => placements[it.id] === z.id);
        const cls = [
          "lk2-sb-zone",
          hoverZoneId === z.id ? "is-hover" : "",
          errorZoneId === z.id ? "is-error" : "",
          inside.length ? "is-filled" : "",
        ]
          .filter(Boolean)
          .join(" ");
        return `<div class="${cls}" data-sb-zone="${esc(z.id)}" tabindex="0" role="button" aria-label="${esc(z.label)}（接收 ${esc(acceptText(z))}）">
          <div class="lk2-sb-zone-head">
            <strong>${esc(z.label)}</strong>
            <small>接收：${esc(acceptText(z))}</small>
          </div>
          <div class="lk2-sb-zone-body">
            ${
              inside.length
                ? inside.map((it) => `<span class="lk2-sb-placed">${esc(it.label)}</span>`).join("")
                : `<span class="lk2-sb-placeholder">${hoverZoneId === z.id ? "松开以吸附落位" : "拖到这里"}</span>`
            }
          </div>
        </div>`;
      })
      .join("");

    bindArena();
    paintLog();
  };

  const applyDrop = (itemId, zoneId, { fromReplay = false } = {}) => {
    const it = items.find((x) => x.id === itemId);
    const z = zones.find((x) => x.id === zoneId);
    grabbedId = null;
    hoverZoneId = null;
    if (!it || !z) {
      errorZoneId = null;
      if (!fromReplay) record("cancel", itemId, "", "cancelled");
      setStatus("cancelled", `已取消「${itemLabel(itemId)}」拖动，回弹至原位。`);
      paintBoard();
      return;
    }
    if (acceptsItem(z, it)) {
      errorZoneId = null;
      placements[it.id] = z.id;
      if (!fromReplay) record("drop", it.id, z.id, "dropped");
      setStatus("dropped", `已将「${it.label}」吸附落位到「${z.label}」。`);
      paintBoard();
    } else {
      errorZoneId = z.id;
      if (!fromReplay) record("error", it.id, z.id, "error");
      setStatus("error", `投放失败：「${it.label}」（${it.group}）与「${z.label}」（接收 ${acceptText(z)}）不匹配，已回弹原位。`);
      paintBoard();
    }
  };

  const cancelGrab = (itemId = grabbedId, { fromReplay = false, focusBack = false } = {}) => {
    if (!itemId) return;
    grabbedId = null;
    hoverZoneId = null;
    errorZoneId = null;
    if (!fromReplay) record("cancel", itemId, "", "cancelled");
    setStatus("cancelled", `已取消「${itemLabel(itemId)}」拖动，回弹至原位。`);
    paintBoard();
    if (focusBack) host.querySelector(`[data-sb-item="${CSS.escape(itemId)}"]`)?.focus({ preventScroll: true });
  };

  const startGrab = (itemId, { fromReplay = false, focusZone = false } = {}) => {
    if (replaying && !fromReplay) return;
    grabbedId = itemId;
    hoverZoneId = null;
    errorZoneId = null;
    if (!fromReplay) record("grab", itemId, "", "dragging");
    setStatus("dragging", `正在拖动「${itemLabel(itemId)}」，移入目标区域查看吸附预示。`);
    paintBoard();
    if (focusZone) host.querySelector("[data-sb-zone]")?.focus({ preventScroll: true });
  };

  const hoverZone = (zoneId, { fromReplay = false } = {}) => {
    if (!grabbedId || hoverZoneId === zoneId) return;
    hoverZoneId = zoneId;
    if (!fromReplay) record("hover", grabbedId, zoneId, "hover");
    setStatus("hover", `经过「${zoneLabel(zoneId)}」，松开或按回车尝试吸附落位。`);
    host.querySelectorAll("[data-sb-zone]").forEach((el) => {
      const hit = el.dataset.sbZone === zoneId;
      el.classList.toggle("is-hover", hit);
      const ph = el.querySelector(".lk2-sb-placeholder");
      if (ph) ph.textContent = hit ? "松开以吸附落位" : "拖到这里";
    });
    paintLog();
  };

  const bindArena = () => {
    host.querySelectorAll("[data-sb-item]").forEach((el) => {
      const id = el.dataset.sbItem;
      el.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        if (replaying) return;
        e.preventDefault();
        const startX = e.clientX;
        const startY = e.clientY;
        let moved = false;
        let lastZone = null;

        const ghost = el.cloneNode(true);
        ghost.classList.add("lk2-sb-ghost");
        ghost.style.left = `${e.clientX}px`;
        ghost.style.top = `${e.clientY}px`;
        document.body.append(ghost);

        startGrab(id);

        const zoneAt = (x, y) => {
          ghost.style.display = "none";
          const under = document.elementFromPoint(x, y)?.closest?.("[data-sb-zone]");
          ghost.style.display = "";
          return under && host.contains(under) ? under.dataset.sbZone : null;
        };

        const onMove = (ev) => {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 4) moved = true;
          ghost.style.left = `${ev.clientX}px`;
          ghost.style.top = `${ev.clientY}px`;
          const zid = zoneAt(ev.clientX, ev.clientY);
          if (zid !== lastZone) {
            lastZone = zid;
            if (zid) hoverZone(zid);
            else {
              hoverZoneId = null;
              setStatus("dragging", `正在拖动「${itemLabel(id)}」，移入目标区域查看吸附预示。`);
              host.querySelectorAll("[data-sb-zone]").forEach((zEl) => {
                zEl.classList.remove("is-hover");
                const ph = zEl.querySelector(".lk2-sb-placeholder");
                if (ph) ph.textContent = "拖到这里";
              });
            }
          }
        };

        const cleanupDrag = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onCancel);
          window.removeEventListener("keydown", onEsc);
          ghost.remove();
          dragCleanup = null;
        };

        const onUp = (ev) => {
          const zid = zoneAt(ev.clientX, ev.clientY);
          cleanupDrag();
          if (!moved && !zid) {
            // 单击抓起进入键盘放置模式，方便鼠标+键盘混用
            setStatus("dragging", `已抓起「${itemLabel(id)}」，点击目标区域或按回车放下，Esc 取消。`);
            return;
          }
          if (zid) applyDrop(id, zid);
          else cancelGrab(id);
        };

        const onCancel = () => {
          cleanupDrag();
          cancelGrab(id);
        };

        const onEsc = (ev) => {
          if (ev.key === "Escape") {
            ev.preventDefault();
            cleanupDrag();
            cancelGrab(id, { focusBack: true });
          }
        };

        dragCleanup = cleanupDrag;
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onCancel);
        window.addEventListener("keydown", onEsc);
      });

      el.addEventListener("keydown", (e) => {
        if (replaying) return;
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          if (grabbedId === id) cancelGrab(id, { focusBack: true });
          else startGrab(id, { focusZone: true });
        } else if (e.key === "Escape" && grabbedId === id) {
          e.preventDefault();
          cancelGrab(id, { focusBack: true });
        }
      });
    });

    host.querySelectorAll("[data-sb-zone]").forEach((zEl, zIdx) => {
      const zid = zEl.dataset.sbZone;
      zEl.addEventListener("focus", () => {
        if (grabbedId && !replaying) hoverZone(zid);
      });
      zEl.addEventListener("click", () => {
        if (grabbedId && !replaying) applyDrop(grabbedId, zid);
      });
      zEl.addEventListener("keydown", (e) => {
        if (replaying) return;
        const allZones = [...host.querySelectorAll("[data-sb-zone]")];
        if (e.key === "Escape" && grabbedId) {
          e.preventDefault();
          cancelGrab(grabbedId, { focusBack: true });
        } else if ((e.key === "Enter" || e.key === " ") && grabbedId) {
          e.preventDefault();
          applyDrop(grabbedId, zid);
        } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
          e.preventDefault();
          allZones[(zIdx + 1) % allZones.length]?.focus({ preventScroll: true });
        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
          e.preventDefault();
          allZones[(zIdx - 1 + allZones.length) % allZones.length]?.focus({ preventScroll: true });
        }
      });
    });
  };

  const resetSandbox = ({ keepLast = true } = {}) => {
    clearReplayTimers();
    dragCleanup?.();
    replaying = false;
    replayIdx = -1;
    placements = {};
    grabbedId = null;
    hoverZoneId = null;
    errorZoneId = null;
    log = [];
    if (!keepLast) lastLog = [];
    setStatus("idle", cfg.guide || "已重置。拖起任意卡片放入对应区域，或使用键盘操作。");
    paintBoard();
  };

  const replayLast = () => {
    if (!lastLog.length || replaying) return;
    clearReplayTimers();
    dragCleanup?.();
    const seq = lastLog.slice();
    replaying = true;
    replayIdx = -1;
    placements = {};
    grabbedId = null;
    hoverZoneId = null;
    errorZoneId = null;
    setStatus("idle", "正在回放上次操作…");
    paintBoard();

    seq.forEach((ev, idx) => {
      const delay = 220 + idx * 520;
      const tid = setTimeout(() => {
        if (dead || !host.isConnected) return;
        replayIdx = idx;
        if (ev.type === "grab") startGrab(ev.item, { fromReplay: true });
        else if (ev.type === "hover") {
          if (!grabbedId) grabbedId = ev.item;
          hoverZone(ev.zone, { fromReplay: true });
        } else if (ev.type === "drop" || ev.type === "error") applyDrop(ev.item, ev.zone, { fromReplay: true });
        else if (ev.type === "cancel") cancelGrab(ev.item, { fromReplay: true });
        paintLog();
        if (idx === seq.length - 1) {
          const endTid = setTimeout(() => {
            if (dead || !host.isConnected) return;
            replaying = false;
            replayIdx = -1;
            paintLog();
          }, 450);
          replayTimers.push(endTid);
        }
      }, delay);
      replayTimers.push(tid);
    });
  };

  host.innerHTML = `
    <div class="lk2-sb" data-sb-arena data-sb-state="idle">
      <div class="lk2-sb-head">
        <div>
          <strong>${esc(cfg.title || "拖放吸附交互沙盒")}</strong>
          <span class="lk2-sb-badge" data-sb-badge data-state="idle">${esc(STATE_NAME.idle)}</span>
        </div>
        <div class="lk2-btn-row">
          <button type="button" class="lk2-btn lk2-btn-sm" data-sb="replay" disabled>回放上次操作</button>
          <button type="button" class="lk2-btn lk2-btn-sm" data-sb="reset">重置</button>
        </div>
      </div>
      <p class="lk2-meta-text lk2-sb-msg" data-sb-msg role="status" aria-live="polite">${esc(statusMsg)}</p>
      <div class="lk2-sb-pool-wrap">
        <span class="lk2-eyebrow">待拖放卡片（隔离沙盒，不影响作品）</span>
        <div class="lk2-sb-pool" data-sb-pool></div>
      </div>
      <div class="lk2-sb-zones" data-sb-zones role="group" aria-label="目标投放区域"></div>
      <div class="lk2-sb-log-wrap">
        <span class="lk2-eyebrow">事件时间线</span>
        <ol class="lk2-sb-log" data-sb-log></ol>
      </div>
      ${
        base?.src
          ? `<details class="lk2-sb-rec"><summary>对比原录屏演示</summary><div class="lk2-sb-rec-body"><video src="${esc(base.src)}" poster="${esc(base.poster || "")}" muted loop playsinline controls aria-label="${esc(item?.title || "录屏演示")}"></video></div></details>`
          : ""
      }
    </div>`;

  host.querySelector('[data-sb="reset"]')?.addEventListener("click", () => resetSandbox({ keepLast: true }));
  host.querySelector('[data-sb="replay"]')?.addEventListener("click", replayLast);
  paintBoard();

  return () => {
    dead = true;
    clearReplayTimers();
    dragCleanup?.();
  };
}
