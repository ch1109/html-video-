AVSLook.sample("N914", {
  duration: 6.0,
  create({ root, w, h, wide, tall }) {
    const { el, ease, seg, rng } = AVSLook;
    const rand = rng(914);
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
    el(header, { fontSize: Math.round(fs * 1.12), fontWeight: 700 }, "即时撤销示例");
    const ctrl = el(header, { display: "flex", gap: 8, alignItems: "center" });
    const btnDel = el(ctrl, { padding: "5px 12px", borderRadius: 8, background: "#EF4444", color: "#FFF", fontSize: Math.round(fs * 0.76), cursor: "pointer" }, "移除第 2 项");
    const btnUndo = el(ctrl, { padding: "5px 12px", borderRadius: 8, background: "#0F172A", color: "#FFF", fontSize: Math.round(fs * 0.76), cursor: "pointer" }, "↩ 即时撤销");
    const badge = el(ctrl, {
      padding: "5px 12px", borderRadius: 999, fontSize: Math.round(fs * 0.76),
      fontWeight: 600, background: "#E2E8F0", color: "#334155"
    }, "状态：idle");

    const board = el(stage, {
      position: "relative", flex: 1, minHeight: 0,
      background: "#E2E8F0", borderRadius: 16, padding: Math.round(pad * 0.5),
      boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 12, overflow: "hidden"
    });

    const cards = [0, 1, 2, 3].map((i) => {
      const c = el(board, {
        flex: 1, background: "#FFFFFF", borderRadius: 12, border: "2px solid #FFFFFF",
        padding: "0 18px", display: "flex", alignItems: "center", justifyContent: "space-between",
        boxShadow: "0 4px 12px rgba(15,23,42,0.06)", cursor: "pointer",
        transition: "transform 0.2s, opacity 0.2s, border-color 0.2s"
      });
      const left = el(c, { display: "flex", alignItems: "center", gap: 12 });
      el(left, { width: 18, height: 18, borderRadius: 6, background: i === 1 ? "#EF4444" : "#CBD5E1" });
      el(left, { height: 11, width: (120 + i * 24), borderRadius: 6, background: "#94A3B8" });
      el(c, { fontSize: Math.round(fs * 0.8), color: i === 1 ? "#EF4444" : "#94A3B8", fontWeight: 700 }, i === 1 ? "♥ 已收藏" : "0" + (i + 1));
      return c;
    });

    const undoToast = el(board, {
      position: "absolute", left: "50%", bottom: 16, transform: "translateX(-50%)",
      padding: "10px 20px", borderRadius: 999, background: "#0F172A", color: "#F8FAFC",
      fontSize: Math.round(fs * 0.82), fontWeight: 600, display: "flex", alignItems: "center", gap: 12,
      opacity: 0, boxShadow: "0 10px 24px rgba(15,23,42,0.3)", cursor: "pointer"
    });
    el(undoToast, {}, "已移出第 2 张收藏卡");
    el(undoToast, { color: "#38BDF8", fontWeight: 700 }, "↩ 撤销");

    let curState = "idle";
    function setState(st) {
      curState = st;
      badge.textContent = "状态：" + st;
      badge.style.background = st === "error" ? "#FEE2E2" : st === "dropped" ? "#D1FAE5" : st === "cancelled" ? "#FEF3C7" : "#E2E8F0";
      badge.style.color = st === "error" ? "#B91C1C" : st === "dropped" ? "#065F46" : st === "cancelled" ? "#92400E" : "#334155";
    }

    function applyCard2(slideX, opacity, borderColor, toastOp) {
      cards[1].style.transform = `translateX(${slideX}px)`;
      cards[1].style.opacity = String(opacity);
      cards[1].style.borderColor = borderColor;
      undoToast.style.opacity = String(toastOp);
    }

    btnDel.addEventListener("click", () => { setState("dragging"); applyCard2(260, 0.08, "#EF4444", 1); });
    const doUndo = () => { setState("dropped"); applyCard2(0, 1, "#10B981", 0); };
    btnUndo.addEventListener("click", doUndo);
    undoToast.addEventListener("click", doUndo);
    const onKey = (ev) => {
      if (ev.key === "Escape") { setState("cancelled"); applyCard2(0, 1, "#FFFFFF", 0); }
      if (ev.key === "Enter" || ev.key.toLowerCase() === "z") { doUndo(); }
    };
    window.addEventListener("keydown", onKey);

    function seek(t) {
      if (t < 1.0) {
        setState("idle"); applyCard2(0, 1, "#FFFFFF", 0);
      } else if (t < 1.6) {
        setState("hover"); applyCard2(0, 1, "#3B82F6", 0);
      } else if (t < 3.0) {
        const k = seg(t, 1.6, 2.3, ease.io);
        setState("dragging"); applyCard2(k * 280, 1 - k * 0.92, "#EF4444", seg(t, 2.0, 2.5, ease.out));
      } else if (t < 4.4) {
        const k = seg(t, 3.0, 3.6, ease.out);
        setState("dropped"); applyCard2((1 - k) * 280, 0.08 + 0.92 * k, "#10B981", 1 - k);
      } else if (t < 5.3) {
        setState("error"); applyCard2(0, 1, "#EF4444", 0);
      } else {
        setState("cancelled"); applyCard2(0, 1, "#FFFFFF", 0);
      }
    }

    return {
      duration: 6.0,
      seek,
      destroy() { window.removeEventListener("keydown", onKey); },
      facts() { return { aspect: wide ? "16:9" : tall ? "9:16" : "1:1", kind: "toggle-switch", state: curState, seed: rand() }; }
    };
  }
});
