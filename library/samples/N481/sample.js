AVSLook.sample("N481", {
  duration: 6.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, ease, seg, rng } = AVSLook;
    const cfg = {"kind": "compare-wipe", "title": "竖屏封面精修前后滑动对比", "guide": "拖动分割线或点选对比要点查看人像去杂物、标题留白与背景压暗效果；点击锁定原图提示受保护，按 Esc 回到 50%。", "states": ["idle", "dragging", "hover", "dropped", "cancelled", "error"], "beforeLabel": "直出抓帧图", "afterLabel": "封面精修版", "stops": [{"id": "top-space", "label": "顶部标题留白区", "at": 20.0, "before": "天花板杂乱灯线抢眼，压字后难以辨认。", "after": "清理杂线并做轻微暗角压暗，白字标题一目了然。", "locked": false}, {"id": "subject-pop", "label": "人物主体分离度", "at": 54.0, "before": "人物肩线与杂乱背景色温接近，缺乏焦点。", "after": "微提人物轮廓光并略虚化背景，主体立刻跳出。", "locked": false}, {"id": "bottom-safe", "label": "底部避让安全区", "at": 80.0, "before": "关键道具落在底部字幕与点赞按钮遮挡区。", "after": "构图整体上移 12%，避开移动端底部 UI 遮挡。", "locked": false}, {"id": "source-lock", "label": "原始抓帧备份", "at": 96.0, "before": "原帧已归档锁定，不可直接覆写。", "after": "如需重新裁切请另存副本操作。", "locked": true}]};
    const rand = rng(481);
    const pad = Math.round(Math.min(w, h) * 0.042);
    const fs = Math.max(13, Math.round(Math.min(w, h) * (tall ? 0.021 : 0.02)));
    const stage = el(root, {
      position: "absolute", inset: 0, overflow: "hidden",
      background: "#0E131B", color: "#F1F5F9",
      fontFamily: '-apple-system, BlinkMacSystemFont, "Noto Sans SC", "PingFang SC", sans-serif',
      boxSizing: "border-box", padding: pad,
      display: "flex", flexDirection: "column", gap: Math.round(pad * 0.38)
    });

    const header = el(stage, { display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0, gap: 10, flexWrap: "wrap" });
    el(header, { fontSize: Math.round(fs * 1.12), fontWeight: 700 }, cfg.title);
    const badge = el(header, {
      padding: "5px 13px", borderRadius: 999, fontSize: Math.round(fs * 0.78),
      fontWeight: 600, background: "#1E293B", border: "1px solid #334155", color: "#CBD5E1"
    }, "状态：idle");

    const viewBox = el(stage, {
      position: "relative", flex: 1, minHeight: 0, borderRadius: 14,
      overflow: "hidden", border: "1.5px solid #263348", cursor: "ew-resize"
    });
    const cv = el(viewBox, { position: "absolute", inset: 0, width: "100%", height: "100%" }, null, "canvas");
    const cw = Math.max(240, w - pad * 2);
    const ch = Math.max(200, Math.round((h - pad * 2) * 0.66));
    cv.width = cw; cv.height = ch;
    const g = cv.getContext("2d");

    const stopRow = el(stage, { display: "flex", gap: 8, flexWrap: "wrap", flexShrink: 0 });
    const stopBtns = cfg.stops.map((s) => el(stopRow, {
      padding: "6px 12px", borderRadius: 8, fontSize: Math.round(fs * 0.76),
      background: s.locked ? "rgba(239,68,68,0.14)" : "#1E293B",
      border: s.locked ? "1px dashed #EF4444" : "1px solid #334155",
      color: s.locked ? "#FCA5A5" : "#E2E8F0", cursor: "pointer"
    }, s.label));
    const noteBar = el(stage, {
      fontSize: Math.round(fs * 0.78), color: "#94A3B8", flexShrink: 0, minHeight: Math.round(fs * 1.3)
    }, "");

    const stateColors = {
      idle: ["#1E293B", "#334155", "#CBD5E1"],
      hover: ["#1E3A5F", "#3B82F6", "#93C5FD"],
      dragging: ["#172554", "#60A5FA", "#BFDBFE"],
      dropped: ["#064E3B", "#10B981", "#6EE7B7"],
      error: ["#450A0A", "#EF4444", "#FCA5A5"],
      cancelled: ["#451A03", "#F59E0B", "#FCD34D"]
    };
    let curState = "idle";
    let splitPct = 50;
    let dragging = false;

    function setState(st, msg) {
      curState = st;
      const [bg, bd, fg] = stateColors[st] || stateColors.idle;
      badge.style.background = bg; badge.style.borderColor = bd; badge.style.color = fg;
      badge.textContent = "状态：" + st;
      if (msg !== undefined) noteBar.textContent = msg;
    }

    function drawScene(isAfter) {
      const grd = g.createLinearGradient(0, 0, 0, ch);
      if (!isAfter) {
        grd.addColorStop(0, "#59636E");
        grd.addColorStop(1, "#3A424B");
      } else {
        grd.addColorStop(0, "#1D3557");
        grd.addColorStop(0.55, "#2A4A6F");
        grd.addColorStop(1, "#0B1320");
      }
      g.fillStyle = grd;
      g.fillRect(0, 0, cw, ch);

      // Window highlight block
      g.fillStyle = isAfter ? "#FDE68A" : "#9AA3AC";
      g.fillRect(cw * 0.56, ch * 0.12, cw * 0.30, ch * 0.34);
      g.strokeStyle = isAfter ? "#0F172A" : "#4E5760";
      g.lineWidth = 4;
      g.strokeRect(cw * 0.56, ch * 0.12, cw * 0.30, ch * 0.34);

      // Subject silhouette + face circle
      g.fillStyle = isAfter ? "#E9A87C" : "#8F9499";
      g.beginPath();
      g.arc(cw * 0.32, ch * 0.40, Math.min(cw, ch) * 0.13, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = isAfter ? "#1E293B" : "#5A6066";
      g.beginPath();
      g.roundRect(cw * 0.18, ch * 0.54, cw * 0.28, ch * 0.42, 26);
      g.fill();

      // Corner label
      g.fillStyle = "rgba(15,23,42,0.72)";
      const lbl = isAfter ? cfg.afterLabel : cfg.beforeLabel;
      const lx = isAfter ? cw - 190 : 16;
      g.fillRect(lx, 14, 174, 30);
      g.fillStyle = isAfter ? "#6EE7B7" : "#CBD5E1";
      g.font = "600 14px sans-serif";
      g.fillText(lbl, lx + 12, 34);
    }

    function render(pct) {
      splitPct = clamp(pct, 4, 96);
      const sx = cw * (splitPct / 100);
      g.clearRect(0, 0, cw, ch);
      g.save(); g.beginPath(); g.rect(0, 0, sx, ch); g.clip(); drawScene(false); g.restore();
      g.save(); g.beginPath(); g.rect(sx, 0, cw - sx, ch); g.clip(); drawScene(true); g.restore();

      g.strokeStyle = "#F8FAFC"; g.lineWidth = 3;
      g.beginPath(); g.moveTo(sx, 0); g.lineTo(sx, ch); g.stroke();
      g.fillStyle = "#3B82F6";
      g.beginPath(); g.arc(sx, ch * 0.5, 16, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#FFFFFF"; g.lineWidth = 2; g.stroke();
      g.fillStyle = "#FFFFFF"; g.font = "700 12px monospace"; g.textAlign = "center";
      g.fillText("↔", sx, ch * 0.5 + 4);
      g.textAlign = "start";
    }

    viewBox.addEventListener("pointerdown", (ev) => {
      dragging = true;
      const r = viewBox.getBoundingClientRect();
      setState("dragging", "拖动卷帘对比中");
      render(((ev.clientX - r.left) / r.width) * 100);
    });
    window.addEventListener("pointermove", (ev) => {
      if (!dragging) return;
      const r = viewBox.getBoundingClientRect();
      render(((ev.clientX - r.left) / r.width) * 100);
    });
    window.addEventListener("pointerup", () => {
      if (!dragging) return;
      dragging = false;
      setState("dropped", `当前分割位：${Math.round(splitPct)}%`);
    });
    stopBtns.forEach((b, i) => {
      b.addEventListener("click", () => {
        const s = cfg.stops[i];
        if (s.locked) { setState("error", s.label + " — " + s.before); }
        else { render(s.at); setState("dropped", s.label + "：" + s.after); }
      });
    });
    const onKey = (ev) => {
      if (ev.key === "Escape") { render(50); setState("cancelled", "按 Esc 回到 50% 中位"); }
      if (ev.key === "ArrowLeft") { render(splitPct - 6); setState("dragging", "左移分割线"); }
      if (ev.key === "ArrowRight") { render(splitPct + 6); setState("dragging", "右移分割线"); }
    };
    window.addEventListener("keydown", onKey);

    function seek(t) {
      if (t < 0.8) {
        render(50); setState("idle", "50% 初始对比位");
      } else if (t < 1.4) {
        render(50); setState("hover", "聚焦中线滑块");
      } else if (t < 2.8) {
        const k = seg(t, 1.4, 2.8, ease.io);
        render(20 + 62 * k); setState("dragging", "拖动核对明暗与肤色差异");
      } else if (t < 3.9) {
        const s = cfg.stops[1];
        render(s.at); setState("dropped", s.label + "：" + s.after);
      } else if (t < 5.0) {
        const s = cfg.stops[3];
        render(88); setState("error", s.label + "（只读保护）：" + s.before);
      } else {
        const k = seg(t, 5.0, 5.8, ease.out);
        render(88 + (50 - 88) * k); setState("cancelled", "按 Esc 复位 50% 中位");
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
