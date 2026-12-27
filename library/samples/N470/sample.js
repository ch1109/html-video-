AVSLook.sample("N470", {
  duration: 6.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, ease, seg, rng } = AVSLook;
    const cfg = {"kind": "drag-snap", "title": "把分镜素材卡拖入对应轨道", "guide": "用鼠标拖动或 Tab 聚焦素材卡 → Space 抓起 → 方向键切换轨道 → Enter 吸附落位 / Esc 取消回原位；拖到错误轨道触发弹回提示。", "states": ["idle", "dragging", "hover", "dropped", "cancelled", "error"], "items": [{"id": "shot-a-roll", "label": "A 机位访谈镜头", "group": "video"}, {"id": "sfx-whoosh", "label": "转场风声效", "group": "audio"}, {"id": "sub-cn-main", "label": "中文字幕条", "group": "caption"}], "zones": [{"id": "track-video", "label": "主画面轨 V1", "accept": "video", "x": 74.0, "y": 24.0}, {"id": "track-audio", "label": "音效轨 A2", "accept": "audio", "x": 74.0, "y": 52.0}, {"id": "track-caption", "label": "字幕轨 T1", "accept": "caption", "x": 74.0, "y": 80.0}]};
    const rand = rng(470);
    const pad = Math.round(Math.min(w, h) * 0.045);
    const fs = Math.max(13, Math.round(Math.min(w, h) * (tall ? 0.022 : 0.021)));
    const stage = el(root, {
      position: "absolute", inset: 0, overflow: "hidden",
      background: "#0E131B", color: "#F1F5F9",
      fontFamily: '-apple-system, BlinkMacSystemFont, "Noto Sans SC", "PingFang SC", sans-serif',
      userSelect: "none", boxSizing: "border-box", padding: pad,
      display: "flex", flexDirection: "column", gap: Math.round(pad * 0.45)
    });

    const header = el(stage, {
      display: "flex", justifyContent: "space-between", alignItems: "center",
      flexShrink: 0, gap: 12, flexWrap: "wrap"
    });
    const titleBox = el(header, { display: "flex", flexDirection: "column", gap: 4 });
    el(titleBox, { fontSize: Math.round(fs * 1.18), fontWeight: 700, letterSpacing: "0.02em" }, cfg.title);
    el(titleBox, { fontSize: Math.round(fs * 0.78), color: "#94A3B8" }, "鼠标拖动 / Tab+Space+方向键+Enter 落位 / Esc 取消");
    const badge = el(header, {
      padding: "6px 14px", borderRadius: 999, fontSize: Math.round(fs * 0.8),
      fontWeight: 600, background: "#1E293B", border: "1px solid #334155", color: "#CBD5E1"
    }, "状态：idle");

    const board = el(stage, {
      position: "relative", flex: 1, minHeight: 0,
      background: "#131A24", border: "1px solid #243044", borderRadius: 16,
      overflow: "hidden"
    });

    const cv = el(board, { position: "absolute", inset: 0, pointerEvents: "none" }, null, "canvas");
    const bw = w - pad * 2;
    const bh = h - pad * 2 - Math.round(fs * 3.6);
    cv.width = Math.max(200, bw);
    cv.height = Math.max(200, bh);
    const g = cv.getContext("2d");

    const colors = ["#3B82F6", "#10B981", "#F59E0B"];
    const cardEls = [];
    const zoneEls = [];
    const cardRects = [];
    const zoneRects = [];

    const colL = tall ? 0.06 : 0.05;
    const cardW = tall ? 0.40 : 0.34;
    const zoneL = tall ? 0.52 : 0.50;
    const zoneW = tall ? 0.42 : 0.45;
    const rowH = 0.22;
    const rowYs = [0.12, 0.40, 0.68];

    cfg.zones.forEach((z, i) => {
      const rx = Math.round(bw * zoneL);
      const ry = Math.round(bh * rowYs[i]);
      const rw = Math.round(bw * zoneW);
      const rh = Math.round(bh * rowH);
      zoneRects.push({ x: rx, y: ry, w: rw, h: rh, z });
      const zn = el(board, {
        position: "absolute", left: rx, top: ry, width: rw, height: rh,
        borderRadius: 12, border: "2px dashed #334155", background: "#0F1622",
        boxSizing: "border-box", padding: "12px 16px",
        display: "flex", flexDirection: "column", justifyContent: "space-between",
        transition: "border-color 0.12s, background 0.12s"
      });
      el(zn, { fontSize: Math.round(fs * 0.88), fontWeight: 700, color: "#E2E8F0" }, z.label);
      const slot = el(zn, { fontSize: Math.round(fs * 0.74), color: "#64748B" }, "接收类型：" + z.accept);
      zoneEls.push({ el: zn, slot, z });
    });

    cfg.items.forEach((it, i) => {
      const rx = Math.round(bw * colL);
      const ry = Math.round(bh * rowYs[i]);
      const rw = Math.round(bw * cardW);
      const rh = Math.round(bh * rowH);
      cardRects.push({ x: rx, y: ry, w: rw, h: rh, it });
      const cn = el(board, {
        position: "absolute", left: rx, top: ry, width: rw, height: rh,
        borderRadius: 12, border: "1.5px solid #334155", background: "#1B2434",
        boxSizing: "border-box", padding: "12px 16px", cursor: "grab",
        display: "flex", flexDirection: "column", justifyContent: "space-between",
        boxShadow: "0 6px 18px rgba(0,0,0,0.32)", outline: "none"
      });
      cn.tabIndex = 0;
      const topRow = el(cn, { display: "flex", justifyContent: "space-between", alignItems: "center" });
      el(topRow, {
        width: 10, height: 10, borderRadius: 99, background: colors[i % 3]
      });
      el(topRow, { fontSize: Math.round(fs * 0.7), color: "#94A3B8", fontFamily: "monospace" }, it.group.toUpperCase());
      el(cn, { fontSize: Math.round(fs * 0.9), fontWeight: 600, color: "#F8FAFC" }, it.label);
      cardEls.push({ el: cn, it, idx: i });
    });

    const toast = el(board, {
      position: "absolute", left: "50%", bottom: 14, transform: "translateX(-50%)",
      padding: "8px 18px", borderRadius: 999, fontSize: Math.round(fs * 0.78),
      fontWeight: 600, background: "#1E293B", border: "1px solid #334155",
      color: "#E2E8F0", opacity: 0, pointerEvents: "none", whiteSpace: "nowrap"
    }, "");

    const cursor = el(board, {
      position: "absolute", width: 20, height: 20, borderRadius: 99,
      border: "2px solid #F8FAFC", background: "rgba(59,130,246,0.45)",
      pointerEvents: "none", opacity: 0, transform: "translate(-50%,-50%)", zIndex: 30
    });

    const stateColors = {
      idle: ["#1E293B", "#334155", "#CBD5E1"],
      hover: ["#1E3A5F", "#3B82F6", "#93C5FD"],
      dragging: ["#172554", "#60A5FA", "#BFDBFE"],
      dropped: ["#064E3B", "#10B981", "#6EE7B7"],
      error: ["#450A0A", "#EF4444", "#FCA5A5"],
      cancelled: ["#451A03", "#F59E0B", "#FCD34D"]
    };

    let manual = false;
    let curState = "idle";
    let droppedMap = {};
    let dragIdx = -1;
    let dragPos = null;
    let hoverZone = -1;
    let kbGrab = false;
    let kbCard = 0;
    let kbZone = 0;

    function setState(st, msg) {
      curState = st;
      const [bg, bd, fg] = stateColors[st] || stateColors.idle;
      badge.style.background = bg;
      badge.style.borderColor = bd;
      badge.style.color = fg;
      badge.textContent = "状态：" + st;
      if (msg) {
        toast.textContent = msg;
        toast.style.background = bg;
        toast.style.borderColor = bd;
        toast.style.color = fg;
        toast.style.opacity = "1";
      } else {
        toast.style.opacity = "0";
      }
    }

    function drawGuide(ax, ay, bx, by, color, dashed) {
      g.clearRect(0, 0, cv.width, cv.height);
      if (ax === null) return;
      g.save();
      g.strokeStyle = color;
      g.lineWidth = 2.5;
      if (dashed) g.setLineDash([7, 6]);
      g.beginPath();
      g.moveTo(ax, ay);
      g.quadraticCurveTo((ax + bx) * 0.5, Math.min(ay, by) - 28, bx, by);
      g.stroke();
      g.restore();
    }

    function renderManual() {
      drawGuide(null, 0, 0, 0, "#3B82F6", false);
      cursor.style.opacity = "0";
      zoneEls.forEach((zObj, zi) => {
        const matched = Object.values(droppedMap).includes(zi);
        const isH = zi === hoverZone;
        zObj.el.style.borderColor = isH ? "#3B82F6" : matched ? "#10B981" : "#334155";
        zObj.el.style.background = isH ? "rgba(59,130,246,0.14)" : matched ? "rgba(16,185,129,0.10)" : "#0F1622";
      });
      cardEls.forEach((cObj, ci) => {
        const base = cardRects[ci];
        let x = base.x, y = base.y, z = 5, scale = 1, bd = "#334155";
        if (droppedMap[ci] !== undefined) {
          const zr = zoneRects[droppedMap[ci]];
          x = zr.x + 10; y = zr.y + 8; bd = "#10B981";
        }
        if (ci === dragIdx && dragPos) {
          x = dragPos.x; y = dragPos.y; z = 25; scale = 1.03; bd = "#60A5FA";
          drawGuide(base.x + base.w / 2, base.y + base.h / 2, x + base.w / 2, y + base.h / 2, "#60A5FA", true);
        }
        cObj.el.style.left = x + "px";
        cObj.el.style.top = y + "px";
        cObj.el.style.zIndex = String(z);
        cObj.el.style.transform = `scale(${scale})`;
        cObj.el.style.borderColor = bd;
      });
    }

    cardEls.forEach((cObj, ci) => {
      cObj.el.addEventListener("pointerenter", () => {
        if (!manual && dragIdx < 0) { manual = true; setState("hover", "悬停素材卡：" + cObj.it.label); renderManual(); }
      });
      cObj.el.addEventListener("pointerdown", (ev) => {
        manual = true;
        dragIdx = ci;
        const br = board.getBoundingClientRect();
        dragPos = { x: ev.clientX - br.left - cardRects[ci].w / 2, y: ev.clientY - br.top - cardRects[ci].h / 2 };
        setState("dragging", "拖动中：" + cObj.it.label);
        cObj.el.setPointerCapture?.(ev.pointerId);
        renderManual();
      });
      cObj.el.addEventListener("pointermove", (ev) => {
        if (dragIdx !== ci) return;
        const br = board.getBoundingClientRect();
        const cx = ev.clientX - br.left, cy = ev.clientY - br.top;
        dragPos = { x: cx - cardRects[ci].w / 2, y: cy - cardRects[ci].h / 2 };
        hoverZone = zoneRects.findIndex(zr => cx >= zr.x && cx <= zr.x + zr.w && cy >= zr.y && cy <= zr.y + zr.h);
        renderManual();
      });
      cObj.el.addEventListener("pointerup", () => {
        if (dragIdx !== ci) return;
        if (hoverZone >= 0) {
          if (zoneRects[hoverZone].z.accept === cObj.it.group) {
            droppedMap[ci] = hoverZone;
            setState("dropped", "已吸附落位：" + zoneRects[hoverZone].z.label);
          } else {
            setState("error", "类型不匹配，已弹回原位");
          }
        } else {
          setState("cancelled", "未落入目标区，已取消返回");
        }
        dragIdx = -1; dragPos = null; hoverZone = -1;
        renderManual();
      });
    });

    const onKey = (ev) => {
      if (ev.key === "Escape") {
        manual = true; dragIdx = -1; dragPos = null; kbGrab = false; hoverZone = -1;
        setState("cancelled", "按 Esc 取消并复位");
        renderManual();
      } else if (ev.key === " " && document.activeElement) {
        const idx = cardEls.findIndex(c => c.el === document.activeElement);
        if (idx >= 0) {
          ev.preventDefault(); manual = true; kbGrab = true; kbCard = idx; kbZone = idx; hoverZone = kbZone;
          setState("dragging", "键盘抓起：" + cardEls[idx].it.label);
          renderManual();
        }
      } else if (kbGrab && (ev.key === "ArrowDown" || ev.key === "ArrowUp")) {
        ev.preventDefault();
        kbZone = (kbZone + (ev.key === "ArrowDown" ? 1 : 2)) % zoneRects.length;
        hoverZone = kbZone;
        setState("hover", "切换目标：" + zoneRects[kbZone].z.label);
        renderManual();
      } else if (kbGrab && ev.key === "Enter") {
        ev.preventDefault();
        if (zoneRects[kbZone].z.accept === cardEls[kbCard].it.group) {
          droppedMap[kbCard] = kbZone;
          setState("dropped", "键盘确认落位：" + zoneRects[kbZone].z.label);
        } else {
          setState("error", "目标不匹配，弹回原位");
        }
        kbGrab = false; hoverZone = -1;
        renderManual();
      }
    };
    window.addEventListener("keydown", onKey);

    function seek(t) {
      manual = false; dragIdx = -1; dragPos = null; hoverZone = -1; droppedMap = {};
      drawGuide(null, 0, 0, 0, "#3B82F6", false);
      zoneEls.forEach((zObj) => {
        zObj.el.style.borderColor = "#334155";
        zObj.el.style.background = "#0F1622";
      });
      cardEls.forEach((cObj, ci) => {
        const b = cardRects[ci];
        cObj.el.style.left = b.x + "px";
        cObj.el.style.top = b.y + "px";
        cObj.el.style.zIndex = "5";
        cObj.el.style.transform = "scale(1)";
        cObj.el.style.borderColor = "#334155";
      });

      const c0 = cardRects[0], z0 = zoneRects[0];
      const c1 = cardRects[1], z2 = zoneRects[2];
      const c2 = cardRects[2], z1 = zoneRects[1];

      if (t < 0.8) {
        setState("idle", "");
        cursor.style.opacity = "0";
      } else if (t < 1.4) {
        const k = seg(t, 0.8, 1.4, ease.out);
        setState("hover", "聚焦：" + c0.it.label);
        cardEls[0].el.style.borderColor = "#3B82F6";
        cardEls[0].el.style.transform = `scale(${1 + 0.03 * k})`;
        cursor.style.opacity = "1";
        cursor.style.left = (c0.x + c0.w * 0.55) + "px";
        cursor.style.top = (c0.y + c0.h * 0.5) + "px";
      } else if (t < 2.5) {
        const k = seg(t, 1.4, 2.5, ease.io);
        setState("dragging", "磁吸拖动中：" + c0.it.label);
        const cx = c0.x + (z0.x + 10 - c0.x) * k;
        const cy = c0.y + (z0.y + 8 - c0.y) * k - Math.sin(k * Math.PI) * 26;
        cardEls[0].el.style.left = cx + "px";
        cardEls[0].el.style.top = cy + "px";
        cardEls[0].el.style.zIndex = "20";
        cardEls[0].el.style.borderColor = "#60A5FA";
        cardEls[0].el.style.transform = "scale(1.04)";
        if (k > 0.55) {
          zoneEls[0].el.style.borderColor = "#3B82F6";
          zoneEls[0].el.style.background = "rgba(59,130,246,0.16)";
        }
        drawGuide(c0.x + c0.w / 2, c0.y + c0.h / 2, cx + c0.w / 2, cy + c0.h / 2, "#60A5FA", true);
        cursor.style.opacity = "1";
        cursor.style.left = (cx + c0.w * 0.55) + "px";
        cursor.style.top = (cy + c0.h * 0.5) + "px";
      } else if (t < 3.5) {
        setState("dropped", "吸附落位成功：" + z0.z.label);
        cardEls[0].el.style.left = (z0.x + 10) + "px";
        cardEls[0].el.style.top = (z0.y + 8) + "px";
        cardEls[0].el.style.borderColor = "#10B981";
        zoneEls[0].el.style.borderColor = "#10B981";
        zoneEls[0].el.style.background = "rgba(16,185,129,0.12)";
        cursor.style.opacity = "0";
      } else if (t < 4.8) {
        cardEls[0].el.style.left = (z0.x + 10) + "px";
        cardEls[0].el.style.top = (z0.y + 8) + "px";
        cardEls[0].el.style.borderColor = "#10B981";
        zoneEls[0].el.style.borderColor = "#10B981";
        if (t < 4.15) {
          const k = seg(t, 3.5, 4.15, ease.io);
          setState("dragging", "拖入错误目标：" + z2.z.label);
          const cx = c1.x + (z2.x - c1.x) * k;
          const cy = c1.y + (z2.y - c1.y) * k;
          cardEls[1].el.style.left = cx + "px";
          cardEls[1].el.style.top = cy + "px";
          cardEls[1].el.style.zIndex = "20";
          cardEls[1].el.style.borderColor = "#F59E0B";
          zoneEls[2].el.style.borderColor = "#EF4444";
          zoneEls[2].el.style.background = "rgba(239,68,68,0.14)";
          cursor.style.opacity = "1";
          cursor.style.left = (cx + c1.w * 0.55) + "px";
          cursor.style.top = (cy + c1.h * 0.5) + "px";
        } else {
          const k = seg(t, 4.15, 4.8, ease.out);
          const shake = Math.sin(k * Math.PI * 6) * (1 - k) * 10;
          const cx = z2.x + (c1.x - z2.x) * k + shake;
          const cy = z2.y + (c1.y - z2.y) * k;
          setState("error", "类型不符，触发弹回提示");
          cardEls[1].el.style.left = cx + "px";
          cardEls[1].el.style.top = cy + "px";
          cardEls[1].el.style.zIndex = "20";
          cardEls[1].el.style.borderColor = "#EF4444";
          zoneEls[2].el.style.borderColor = "#EF4444";
          drawGuide(z2.x + c1.w / 2, z2.y + c1.h / 2, cx + c1.w / 2, cy + c1.h / 2, "#EF4444", true);
          cursor.style.opacity = "0";
        }
      } else {
        cardEls[0].el.style.left = (z0.x + 10) + "px";
        cardEls[0].el.style.top = (z0.y + 8) + "px";
        cardEls[0].el.style.borderColor = "#10B981";
        zoneEls[0].el.style.borderColor = "#10B981";
        const k = seg(t, 4.8, 6.0, ease.out);
        const pull = Math.sin(k * Math.PI);
        const cx = c2.x + (z1.x - c2.x) * 0.42 * pull;
        const cy = c2.y + (z1.y - c2.y) * 0.42 * pull;
        setState("cancelled", "按 Esc 取消操作，返回原位");
        cardEls[2].el.style.left = cx + "px";
        cardEls[2].el.style.top = cy + "px";
        cardEls[2].el.style.borderColor = "#F59E0B";
        drawGuide(c2.x + c2.w / 2, c2.y + c2.h / 2, cx + c2.w / 2, cy + c2.h / 2, "#F59E0B", true);
        cursor.style.opacity = "0";
      }
    }

    return {
      duration: 6.0,
      seek,
      destroy() { window.removeEventListener("keydown", onKey); },
      facts() { return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", kind: cfg.kind, state: curState, seed: rand() }; }
    };
  }
});
