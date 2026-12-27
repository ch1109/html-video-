AVSLook.sample("N1139", {
  duration: 6.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, seg, ease } = AVSLook;
    const cv = el(root, { position: "absolute", inset: 0, cursor: "grab", outline: "none" }, null, "canvas");
    cv.width = w;
    cv.height = h;
    cv.tabIndex = 0;
    const g = cv.getContext("2d");

    const unit = Math.min(w, h);
    const slots = wide
      ? [
          { id: 0, label: "待排槽位", x: w * 0.08, y: h * 0.24, w: w * 0.24, h: h * 0.56, locked: false },
          { id: 1, label: "目标投放槽", x: w * 0.38, y: h * 0.24, w: w * 0.24, h: h * 0.56, locked: false },
          { id: 2, label: "锁定槽（不可投）", x: w * 0.68, y: h * 0.24, w: w * 0.24, h: h * 0.56, locked: true }
        ]
      : [
          { id: 0, label: "待排槽位", x: w * 0.10, y: h * 0.14, w: w * 0.80, h: h * 0.22, locked: false },
          { id: 1, label: "目标投放槽", x: w * 0.10, y: h * 0.41, w: w * 0.80, h: h * 0.22, locked: false },
          { id: 2, label: "锁定槽（不可投）", x: w * 0.10, y: h * 0.68, w: w * 0.80, h: h * 0.22, locked: true }
        ];

    const cardW = slots[0].w * 0.84;
    const cardH = Math.min(slots[0].h * 0.48, unit * 0.20);
    const slotCenter = (i) => ({ x: slots[i].x + slots[i].w * 0.5, y: slots[i].y + slots[i].h * 0.56 });

    // Interactive user state (overrides seek preview once interacted)
    let userMode = false;
    let curState = "idle";
    let homeSlot = 0;
    let cardPos = slotCenter(0);
    let dragOff = { x: 0, y: 0 };
    let hoverSlot = -1;

    function hitSlot(px, py) {
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        if (px >= s.x - 16 && px <= s.x + s.w + 16 && py >= s.y - 16 && py <= s.y + s.h + 16) return i;
      }
      return -1;
    }

    function render(state, cx, cy, lift, previewSlot, originSlot, errShake) {
      g.fillStyle = "#0B1120";
      g.fillRect(0, 0, w, h);

      const fs = Math.round(unit * 0.026);
      const badgeMap = {
        idle: ["idle · 静止待命", "#94A3B8"],
        hover: ["hover · 悬停预备", "#38BDF8"],
        dragging: ["dragging · 抬升拖动", "#FBBF24"],
        dropped: ["dropped · 吸附落位", "#34D399"],
        cancelled: ["cancelled · 取消弹回", "#A78BFA"],
        error: ["error · 锁定槽拒收", "#F43F5E"]
      };
      const [bTxt, bCol] = badgeMap[state] || badgeMap.idle;

      g.fillStyle = bCol;
      g.font = `700 ${fs}px "Noto Sans SC", sans-serif`;
      g.textAlign = "left";
      g.fillText(`当前状态：${bTxt}`, slots[0].x, wide ? h * 0.13 : h * 0.08);

      // Draw 3 slots
      slots.forEach((s, i) => {
        const isPreview = previewSlot === i;
        g.fillStyle = s.locked ? "rgba(244,63,94,0.06)" : isPreview ? "rgba(56,189,248,0.12)" : "rgba(255,255,255,0.03)";
        g.strokeStyle = isPreview ? (s.locked ? "#F43F5E" : "#38BDF8") : "rgba(148,163,184,0.28)";
        g.lineWidth = isPreview ? 3 : 1.5;
        if (isPreview) g.setLineDash([8, 6]); else g.setLineDash([]);
        g.beginPath();
        g.roundRect(s.x, s.y, s.w, s.h, 16);
        g.fill();
        g.stroke();
        g.setLineDash([]);

        g.fillStyle = s.locked ? "#FDA4AF" : "#CBD5E1";
        g.font = `600 ${Math.round(fs * 0.88)}px "Noto Sans SC", sans-serif`;
        g.fillText(s.label, s.x + 16, s.y + fs + 10);

        // Origin placeholder while dragging
        if (lift > 0.05 && i === originSlot) {
          const oc = slotCenter(i);
          g.save();
          g.setLineDash([6, 6]);
          g.strokeStyle = "rgba(148,163,184,0.35)";
          g.lineWidth = 2;
          g.beginPath();
          g.roundRect(oc.x - cardW * 0.5, oc.y - cardH * 0.5, cardW, cardH, 12);
          g.stroke();
          g.restore();
        }

        // Snap target dashed preview box
        if (isPreview && !s.locked && lift > 0.05) {
          const tc = slotCenter(i);
          g.save();
          g.setLineDash([7, 5]);
          g.strokeStyle = "#38BDF8";
          g.fillStyle = "rgba(56,189,248,0.14)";
          g.lineWidth = 2.5;
          g.beginPath();
          g.roundRect(tc.x - cardW * 0.5, tc.y - cardH * 0.5, cardW, cardH, 12);
          g.fill();
          g.stroke();
          g.restore();
        }
      });

      // Draw draggable card
      const sc = 1 + 0.055 * lift;
      g.save();
      g.translate(cx + errShake, cy - lift * 10);
      g.scale(sc, sc);
      g.shadowColor = "rgba(0,0,0,0.55)";
      g.shadowBlur = 10 + lift * 24;
      g.shadowOffsetY = 4 + lift * 14;
      g.fillStyle = state === "error" ? "#BE123C" : state === "dropped" ? "#059669" : "#2563EB";
      g.beginPath();
      g.roundRect(-cardW * 0.5, -cardH * 0.5, cardW, cardH, 14);
      g.fill();

      g.shadowColor = "transparent";
      g.strokeStyle = "rgba(255,255,255,0.4)";
      g.lineWidth = 2;
      g.stroke();

      g.fillStyle = "#FFFFFF";
      g.font = `700 ${Math.round(fs * 0.95)}px "Noto Sans SC", sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("可拖拽任务卡片", 0, -8);
      g.fillStyle = "rgba(255,255,255,0.75)";
      g.font = `500 ${Math.round(fs * 0.72)}px monospace`;
      g.fillText("Drag / Arrows / Esc", 0, 16);
      g.restore();
    }

    function toLocal(e) {
      const r = cv.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (w / r.width), y: (e.clientY - r.top) * (h / r.height) };
    }

    function onDown(e) {
      const p = toLocal(e);
      if (Math.abs(p.x - cardPos.x) <= cardW * 0.55 && Math.abs(p.y - cardPos.y) <= cardH * 0.55) {
        userMode = true;
        curState = "dragging";
        dragOff = { x: cardPos.x - p.x, y: cardPos.y - p.y };
        cv.style.cursor = "grabbing";
        cv.focus();
        render(curState, cardPos.x, cardPos.y, 1, hitSlot(cardPos.x, cardPos.y), homeSlot, 0);
      }
    }
    function onMove(e) {
      const p = toLocal(e);
      if (curState === "dragging") {
        cardPos = { x: clamp(p.x + dragOff.x, cardW * 0.5, w - cardW * 0.5), y: clamp(p.y + dragOff.y, cardH * 0.5, h - cardH * 0.5) };
        hoverSlot = hitSlot(cardPos.x, cardPos.y);
        render("dragging", cardPos.x, cardPos.y, 1, hoverSlot, homeSlot, 0);
      } else if (userMode) {
        const over = Math.abs(p.x - cardPos.x) <= cardW * 0.55 && Math.abs(p.y - cardPos.y) <= cardH * 0.55;
        curState = over ? "hover" : "idle";
        render(curState, cardPos.x, cardPos.y, over ? 0.25 : 0, -1, homeSlot, 0);
      }
    }
    function onUp() {
      if (curState !== "dragging") return;
      cv.style.cursor = "grab";
      const target = hitSlot(cardPos.x, cardPos.y);
      if (target >= 0 && !slots[target].locked) {
        homeSlot = target;
        cardPos = slotCenter(target);
        curState = "dropped";
      } else if (target >= 0 && slots[target].locked) {
        cardPos = slotCenter(homeSlot);
        curState = "error";
      } else {
        cardPos = slotCenter(homeSlot);
        curState = "cancelled";
      }
      render(curState, cardPos.x, cardPos.y, 0, target, homeSlot, curState === "error" ? 8 : 0);
    }
    function onKey(e) {
      userMode = true;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        const next = Math.min(2, homeSlot + 1);
        if (slots[next].locked) { curState = "error"; } else { homeSlot = next; curState = "dropped"; }
        cardPos = slotCenter(homeSlot);
        render(curState, cardPos.x, cardPos.y, 0, next, homeSlot, curState === "error" ? 8 : 0);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        homeSlot = Math.max(0, homeSlot - 1);
        cardPos = slotCenter(homeSlot);
        curState = "dropped";
        render(curState, cardPos.x, cardPos.y, 0, homeSlot, homeSlot, 0);
      } else if (e.key === "Escape") {
        homeSlot = 0;
        cardPos = slotCenter(0);
        curState = "cancelled";
        render(curState, cardPos.x, cardPos.y, 0, -1, 0, 0);
      } else if (e.key === "Enter" || e.key === " ") {
        curState = curState === "dragging" ? "dropped" : "dragging";
        render(curState, cardPos.x, cardPos.y, curState === "dragging" ? 1 : 0, homeSlot, homeSlot, 0);
      }
    }

    cv.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    cv.addEventListener("keydown", onKey);

    return {
      duration: 6.0,
      seek(t) {
        userMode = false;
        const c0 = slotCenter(0), c1 = slotCenter(1), c2 = slotCenter(2);
        let state = "idle", cx = c0.x, cy = c0.y, lift = 0, prev = -1, orig = 0, shake = 0;

        if (t < 0.6) {
          state = "idle";
        } else if (t < 1.1) {
          state = "hover";
          lift = 0.25 * seg(t, 0.6, 0.9, ease.out);
        } else if (t < 2.3) {
          state = "dragging";
          const k = seg(t, 1.1, 2.2, ease.io);
          cx = c0.x + (c1.x - c0.x) * k;
          cy = c0.y + (c1.y - c0.y) * k - Math.sin(k * Math.PI) * 28;
          lift = 1;
          prev = k > 0.45 ? 1 : 0;
        } else if (t < 3.1) {
          state = "dropped";
          cx = c1.x; cy = c1.y;
          lift = 1 - seg(t, 2.3, 2.55, ease.out);
          orig = 1;
        } else if (t < 4.4) {
          // Drag toward locked slot -> error -> bounce back
          const kGo = seg(t, 3.1, 3.85, ease.io);
          const kBack = seg(t, 3.95, 4.35, ease.out);
          orig = 1;
          if (t < 3.85) {
            state = "dragging";
            cx = c1.x + (c2.x - c1.x) * kGo;
            cy = c1.y + (c2.y - c1.y) * kGo;
            lift = 1;
            prev = kGo > 0.45 ? 2 : 1;
          } else {
            state = "error";
            cx = c2.x + (c1.x - c2.x) * kBack;
            cy = c2.y + (c1.y - c2.y) * kBack;
            lift = 1 - kBack;
            prev = 2;
            shake = Math.sin((t - 3.85) * 45) * 10 * (1 - kBack);
          }
        } else {
          // Cancelled return to slot 0
          const k = seg(t, 4.4, 5.1, ease.out);
          state = "cancelled";
          cx = c1.x + (c0.x - c1.x) * k;
          cy = c1.y + (c0.y - c1.y) * k;
          lift = (1 - k) * 0.5;
        }
        curState = state;
        cardPos = { x: cx, y: cy };
        render(state, cx, cy, lift, prev, orig, shake);
      },
      destroy() {
        cv.removeEventListener("pointerdown", onDown);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        cv.removeEventListener("keydown", onKey);
      },
      facts() {
        return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", interactive: true, state: curState };
      }
    };
  }
});
