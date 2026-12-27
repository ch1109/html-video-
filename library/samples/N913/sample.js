AVSLook.sample("N913", {
  duration: 6.0,
  create({ root, w, h, wide, tall }) {
    const { el, clamp, ease, seg, rng } = AVSLook;
    const rand = rng(913);
    const pad = Math.round(Math.min(w, h) * 0.045);
    const fs = Math.max(13, Math.round(Math.min(w, h) * (tall ? 0.022 : 0.021)));
    const stage = el(root, {
      position: "absolute", inset: 0, overflow: "hidden",
      background: "#F1F5F9", color: "#0F172A",
      fontFamily: '-apple-system, BlinkMacSystemFont, "Noto Sans SC", "PingFang SC", sans-serif',
      boxSizing: "border-box", padding: pad,
      display: "flex", flexDirection: "column", gap: Math.round(pad * 0.4)
    });

    const header = el(stage, { display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0, gap: 10, flexWrap: "wrap" });
    el(header, { fontSize: Math.round(fs * 1.12), fontWeight: 700 }, "流式呈现示例");
    const ctrl = el(header, { display: "flex", gap: 8, alignItems: "center" });
    const btnStream = el(ctrl, { padding: "5px 12px", borderRadius: 8, background: "#2563EB", color: "#FFF", fontSize: Math.round(fs * 0.76), cursor: "pointer" }, "增量输出");
    const btnErr = el(ctrl, { padding: "5px 12px", borderRadius: 8, background: "#FEE2E2", color: "#B91C1C", border: "1px solid #FCA5A5", fontSize: Math.round(fs * 0.76), cursor: "pointer" }, "模拟中断");
    const badge = el(ctrl, {
      padding: "5px 12px", borderRadius: 999, fontSize: Math.round(fs * 0.76),
      fontWeight: 600, background: "#E2E8F0", color: "#334155"
    }, "状态：idle");

    const grid = el(stage, {
      flex: 1, minHeight: 0, display: "grid",
      gridTemplateColumns: tall ? "1fr" : "repeat(3, 1fr)",
      gridTemplateRows: tall ? "repeat(3, 1fr)" : "1fr",
      gap: Math.round(pad * 0.42)
    });

    const widths = [78, 92, 64, 88, 72, 95, 68, 52];
    const panels = [2, 5, 8].map((maxLines, pi) => {
      const card = el(grid, {
        background: "#FFFFFF", border: "1.5px solid #E2E8F0", borderRadius: 16,
        padding: Math.round(pad * 0.5), boxSizing: "border-box",
        display: "flex", flexDirection: "column", justifyContent: "flex-start", gap: 10,
        boxShadow: "0 6px 20px rgba(15,23,42,0.06)"
      });
      const topAnchor = el(card, { display: "flex", justifyContent: "space-between", alignItems: "center" });
      el(topAnchor, { fontSize: Math.round(fs * 0.78), fontWeight: 700, color: "#475569" }, `阶段 ${pi + 1} · ${maxLines} 行`);
      el(topAnchor, { width: 8, height: 8, borderRadius: 99, background: "#2563EB" });
      const linesWrap = el(card, { display: "flex", flexDirection: "column", gap: Math.max(7, Math.round(fs * 0.55)), marginTop: 4 });
      const lineNodes = [];
      for (let i = 0; i < 8; i++) {
        const row = el(linesWrap, { display: "flex", alignItems: "center", gap: 6, opacity: 0 });
        const bar = el(row, { height: Math.max(9, Math.round(fs * 0.62)), width: widths[i] + "%", borderRadius: 99, background: "#CBD5E1" });
        const caret = el(row, { width: 3, height: Math.max(13, Math.round(fs * 0.9)), borderRadius: 2, background: "#2563EB", opacity: 0 });
        lineNodes.push({ row, bar, caret });
      }
      return { card, maxLines, lineNodes };
    });

    let curState = "idle";
    function setState(st) {
      curState = st;
      badge.textContent = "状态：" + st;
      badge.style.background = st === "error" ? "#FEE2E2" : st === "dropped" ? "#D1FAE5" : st === "cancelled" ? "#FEF3C7" : "#E2E8F0";
      badge.style.color = st === "error" ? "#B91C1C" : st === "dropped" ? "#065F46" : st === "cancelled" ? "#92400E" : "#334155";
    }

    function renderStage(progress, isErr) {
      panels.forEach((p, pi) => {
        const target = Math.round(p.maxLines * clamp(progress * 1.3 - pi * 0.12, 0, 1));
        p.card.style.borderColor = isErr && pi === 2 ? "#EF4444" : target === p.maxLines ? "#2563EB" : "#E2E8F0";
        p.lineNodes.forEach((ln, li) => {
          const vis = li < target;
          ln.row.style.opacity = vis ? "1" : "0";
          ln.bar.style.background = isErr && pi === 2 && li === target - 1 ? "#FCA5A5" : "#CBD5E1";
          ln.caret.style.opacity = vis && li === target - 1 ? "1" : "0";
        });
      });
    }

    btnStream.addEventListener("click", () => { setState("dropped"); renderStage(1, false); });
    btnErr.addEventListener("click", () => { setState("error"); renderStage(0.7, true); });
    const onKey = (ev) => {
      if (ev.key === "Escape") { setState("cancelled"); renderStage(0.15, false); }
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); setState("dropped"); renderStage(1, false); }
    };
    window.addEventListener("keydown", onKey);

    function seek(t) {
      if (t < 0.7) { setState("idle"); renderStage(0.25, false); }
      else if (t < 1.5) { setState("hover"); renderStage(seg(t, 0.7, 1.5, ease.out) * 0.55 + 0.25, false); }
      else if (t < 3.2) { setState("dragging"); renderStage(seg(t, 1.5, 3.2, ease.lin), false); }
      else if (t < 4.2) { setState("dropped"); renderStage(1, false); }
      else if (t < 5.2) { setState("error"); renderStage(0.75, true); }
      else { setState("cancelled"); renderStage(0.25, false); }
    }

    return {
      duration: 6.0,
      seek,
      destroy() { window.removeEventListener("keydown", onKey); },
      facts() { return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", kind: "skeleton-load", state: curState, seed: rand() }; }
    };
  }
});
