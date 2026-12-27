AVSLook.sample("N478", {
  duration: 6.0,
  create({ root, w, h, wide, tall }) {
    const { el, ease, seg, rng } = AVSLook;
    const cfg = {"kind": "toggle-switch", "title": "剪辑监看暗室 / 审片亮室切换", "guide": "点击或按 Space 切换工作台配色以匹配环境光；点击「HDR 示波器独占」查看硬件未接入时的禁用提示，按 Esc 复位。", "states": ["idle", "dragging", "hover", "dropped", "cancelled", "error"], "modes": [{"id": "studio-dark", "label": "暗室调色模式", "theme": "dark", "summary": "深灰中性底压低界面干扰，准确判断画面暗部噪点与肤色偏色。"}, {"id": "review-light", "label": "亮室审片模式", "theme": "light", "summary": "高可读浅纸底，适合白天会议室核对脚本、批注与字幕错别字。"}], "lockedOption": "HDR 示波器独占"};
    const rand = rng(478);
    const pad = Math.round(Math.min(w, h) * 0.045);
    const fs = Math.max(13, Math.round(Math.min(w, h) * (tall ? 0.022 : 0.021)));
    const stage = el(root, {
      position: "absolute", inset: 0, overflow: "hidden",
      background: "#0E131B", color: "#F1F5F9",
      fontFamily: '-apple-system, BlinkMacSystemFont, "Noto Sans SC", "PingFang SC", sans-serif',
      boxSizing: "border-box", padding: pad,
      display: "flex", flexDirection: "column", gap: Math.round(pad * 0.42),
      transition: "background 0.2s, color 0.2s"
    });

    const topBar = el(stage, { display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0, gap: 10, flexWrap: "wrap" });
    const titleEl = el(topBar, { fontSize: Math.round(fs * 1.15), fontWeight: 700 }, cfg.title);
    const badge = el(topBar, {
      padding: "6px 14px", borderRadius: 999, fontSize: Math.round(fs * 0.8),
      fontWeight: 600, background: "#1E293B", border: "1px solid #334155", color: "#CBD5E1"
    }, "状态：idle");

    const ctrlRow = el(stage, { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", flexShrink: 0 });
    const modeBtns = cfg.modes.map((m, i) => el(ctrlRow, {
      padding: "8px 16px", borderRadius: 10, fontSize: Math.round(fs * 0.84),
      fontWeight: 600, cursor: "pointer", border: "1.5px solid #334155"
    }, m.label));
    const lockBtn = el(ctrlRow, {
      padding: "8px 14px", borderRadius: 10, fontSize: Math.round(fs * 0.8),
      background: "rgba(239,68,68,0.12)", border: "1.5px dashed #EF4444",
      color: "#FCA5A5", cursor: "pointer"
    }, cfg.lockedOption + "（不可用）");

    const preview = el(stage, {
      flex: 1, minHeight: 0, borderRadius: 16, padding: Math.round(pad * 0.55),
      boxSizing: "border-box", border: "1.5px solid #263348",
      display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12
    });
    const pSummary = el(preview, { fontSize: Math.round(fs * 0.88), lineHeight: 1.5 }, "");
    const pGrid = el(preview, {
      flex: 1, minHeight: 0, display: "grid", gap: 12
    });
    const tiles = [0, 1, 2, 3].map((idx) => {
      const t = el(pGrid, {
        borderRadius: 12, padding: 14, boxSizing: "border-box",
        display: "flex", flexDirection: "column", justifyContent: "space-between"
      });
      el(t, { fontSize: Math.round(fs * 0.82), fontWeight: 700 }, "视图模块 0" + (idx + 1));
      el(t, { height: 8, width: (55 + idx * 10) + "%", borderRadius: 4, background: "rgba(59,130,246,0.45)" });
      return t;
    });
    const toast = el(preview, {
      fontSize: Math.round(fs * 0.78), fontWeight: 600, minHeight: Math.round(fs * 1.2)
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
    let activeIdx = 0;

    function setState(st, msg) {
      curState = st;
      const [bg, bd, fg] = stateColors[st] || stateColors.idle;
      badge.style.background = bg; badge.style.borderColor = bd; badge.style.color = fg;
      badge.textContent = "状态：" + st;
      toast.textContent = msg || "";
      toast.style.color = st === "error" ? "#EF4444" : st === "cancelled" ? "#F59E0B" : "#10B981";
    }

    function applyMode(idx) {
      activeIdx = idx;
      const m = cfg.modes[idx];
      const light = m.theme === "light";
      stage.style.background = light ? "#F1F5F9" : "#0E131B";
      stage.style.color = light ? "#0F172A" : "#F1F5F9";
      preview.style.background = light ? "#FFFFFF" : "#151D2B";
      preview.style.borderColor = light ? "#CBD5E1" : "#263348";
      pSummary.style.color = light ? "#334155" : "#CBD5E1";
      pSummary.textContent = m.label + " — " + m.summary;
      const compact = m.id === "grid-compact" || !tall;
      pGrid.style.gridTemplateColumns = (m.id === "feed-cinema") ? "1fr" : "1fr 1fr";
      tiles.forEach((tl, ti) => {
        tl.style.display = (m.id === "feed-cinema" && ti > 1) ? "none" : "flex";
        tl.style.background = light ? "#F8FAFC" : "#1E293B";
        tl.style.border = light ? "1px solid #E2E8F0" : "1px solid #334155";
        tl.style.color = light ? "#0F172A" : "#F8FAFC";
      });
      modeBtns.forEach((b, bi) => {
        b.style.background = bi === idx ? "#2563EB" : (light ? "#E2E8F0" : "#1E293B");
        b.style.color = bi === idx ? "#FFFFFF" : (light ? "#1E293B" : "#CBD5E1");
        b.style.borderColor = bi === idx ? "#3B82F6" : (light ? "#CBD5E1" : "#334155");
      });
    }

    modeBtns.forEach((b, i) => b.addEventListener("click", () => { applyMode(i); setState("dropped", "已切换至：" + cfg.modes[i].label); }));
    lockBtn.addEventListener("click", () => { setState("error", cfg.lockedOption + " 暂未就绪，已阻止切换"); });
    const onKey = (ev) => {
      if (ev.key === " ") { ev.preventDefault(); applyMode(1 - activeIdx); setState("dropped", "空格切换视图"); }
      if (ev.key === "Escape") { applyMode(0); setState("cancelled", "按 Esc 复位默认模式"); }
    };
    window.addEventListener("keydown", onKey);

    function seek(t) {
      lockBtn.style.transform = "translateX(0)";
      if (t < 1.0) {
        applyMode(0); setState("idle", "");
      } else if (t < 1.6) {
        applyMode(0); modeBtns[1].style.borderColor = "#60A5FA"; setState("hover", "准备切换：" + cfg.modes[1].label);
      } else if (t < 3.4) {
        applyMode(1); setState("dropped", "已切换至：" + cfg.modes[1].label);
      } else if (t < 4.8) {
        applyMode(1);
        const k = seg(t, 3.4, 4.8, ease.out);
        const shake = Math.sin(k * Math.PI * 8) * (1 - k) * 8;
        lockBtn.style.transform = `translateX(${shake}px)`;
        setState("error", cfg.lockedOption + " 条件未满足，不可启用");
      } else {
        applyMode(0); setState("cancelled", "按 Esc 恢复默认模式");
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
