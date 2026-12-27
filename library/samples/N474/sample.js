AVSLook.sample("N474", {
  duration: 6.0,
  create({ root, w, h, wide, tall }) {
    const { el, ease, seg, rng } = AVSLook;
    const cfg = {"kind": "skeleton-load", "title": "工作台工程面板骨架占位", "guide": "切换「正常加载」与「弱网失败重试」观察各功能区灰块如何在不跳版的前提下原位填充，按 Esc 回到初始骨架态。", "states": ["idle", "dragging", "hover", "dropped", "cancelled", "error"], "blocks": [{"id": "preview-canvas", "kind": "hero", "title": "16:9 监看预览区", "meta": "预先锁死画布高宽比，首帧渲染到位时零高度跳动。", "fail": false}, {"id": "render-stats", "kind": "stat", "title": "导出耗时与帧率指标", "meta": "双栏短灰条占位，接口返回后原位填入 60fps 与预计秒数。", "fail": false}, {"id": "asset-grid", "kind": "card", "title": "最近使用素材卡", "meta": "固定三列卡片高度，缩略图逐张淡入不挤压下方时间线。", "fail": false}, {"id": "cloud-presets", "kind": "list", "title": "云端同步预设列表", "meta": "模拟远端超时报错态，展示原位重试按钮且不影响本地剪辑。", "fail": true}], "modes": [{"id": "normal", "label": "正常加载"}, {"id": "retry", "label": "弱网失败重试"}]};
    const rand = rng(474);
    const pad = Math.round(Math.min(w, h) * 0.045);
    const fs = Math.max(13, Math.round(Math.min(w, h) * (tall ? 0.022 : 0.021)));
    const stage = el(root, {
      position: "absolute", inset: 0, overflow: "hidden",
      background: "#0E131B", color: "#F1F5F9",
      fontFamily: '-apple-system, BlinkMacSystemFont, "Noto Sans SC", "PingFang SC", sans-serif',
      boxSizing: "border-box", padding: pad,
      display: "flex", flexDirection: "column", gap: Math.round(pad * 0.4)
    });

    const header = el(stage, { display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0, gap: 10, flexWrap: "wrap" });
    const leftH = el(header, { display: "flex", flexDirection: "column", gap: 4 });
    el(leftH, { fontSize: Math.round(fs * 1.15), fontWeight: 700 }, cfg.title);
    const modeBar = el(leftH, { display: "flex", gap: 8 });
    const modeBtns = cfg.modes.map((m, i) => {
      const b = el(modeBar, {
        padding: "4px 12px", borderRadius: 8, fontSize: Math.round(fs * 0.76),
        background: i === 0 ? "#2563EB" : "#1E293B", color: "#F8FAFC",
        border: "1px solid #334155", cursor: "pointer"
      }, m.label);
      return { el: b, m, i };
    });
    const badge = el(header, {
      padding: "6px 14px", borderRadius: 999, fontSize: Math.round(fs * 0.8),
      fontWeight: 600, background: "#1E293B", border: "1px solid #334155", color: "#CBD5E1"
    }, "状态：idle");

    const grid = el(stage, {
      flex: 1, minHeight: 0, display: "grid",
      gridTemplateColumns: tall ? "1fr" : "1.25fr 1fr",
      gridTemplateRows: tall ? "1.3fr 0.7fr 1fr 1fr" : "1.15fr 1fr",
      gap: Math.round(pad * 0.4)
    });

    const blockEls = cfg.blocks.map((blk) => {
      const box = el(grid, {
        position: "relative", borderRadius: 14, background: "#151D2B",
        border: "1.5px solid #263348", padding: Math.round(pad * 0.45),
        boxSizing: "border-box", overflow: "hidden",
        display: "flex", flexDirection: "column", justifyContent: "space-between"
      });
      const skel = el(box, {
        position: "absolute", inset: Math.round(pad * 0.45),
        display: "flex", flexDirection: "column", gap: 10
      });
      const bar1 = el(skel, { height: blk.kind === "hero" ? "58%" : "28%", borderRadius: 8, background: "#243044" });
      const bar2 = el(skel, { height: 14, width: "68%", borderRadius: 6, background: "#243044" });
      const bar3 = el(skel, { height: 12, width: "44%", borderRadius: 6, background: "#1E293B" });
      const shimmer = el(skel, {
        position: "absolute", top: 0, bottom: 0, width: "36%",
        background: "linear-gradient(90deg, transparent, rgba(148,163,184,0.18), transparent)",
        pointerEvents: "none"
      });

      const real = el(box, {
        position: "relative", zIndex: 2, opacity: 0, height: "100%",
        display: "flex", flexDirection: "column", justifyContent: "space-between"
      });
      const rTop = el(real, { display: "flex", justifyContent: "space-between", alignItems: "center" });
      el(rTop, { fontSize: Math.round(fs * 0.92), fontWeight: 700, color: "#F8FAFC" }, blk.title);
      const tag = el(rTop, {
        fontSize: Math.round(fs * 0.7), padding: "3px 8px", borderRadius: 99,
        background: "rgba(16,185,129,0.16)", color: "#6EE7B7"
      }, "CLS 0.00");
      el(real, { fontSize: Math.round(fs * 0.78), color: "#94A3B8", lineHeight: 1.45 }, blk.meta);
      const retryBtn = el(real, {
        alignSelf: "flex-start", padding: "4px 10px", borderRadius: 6,
        background: "#7F1D1D", border: "1px solid #EF4444", color: "#FECACA",
        fontSize: Math.round(fs * 0.72), cursor: "pointer", display: "none"
      }, "原位重试");
      return { box, skel, shimmer, real, tag, retryBtn, blk, bars: [bar1, bar2, bar3] };
    });

    const stateColors = {
      idle: ["#1E293B", "#334155", "#CBD5E1"],
      hover: ["#1E3A5F", "#3B82F6", "#93C5FD"],
      dragging: ["#172554", "#60A5FA", "#BFDBFE"],
      dropped: ["#064E3B", "#10B981", "#6EE7B7"],
      error: ["#450A0A", "#EF4444", "#FCA5A5"],
      cancelled: ["#451A03", "#F59E0B", "#FCD34D"]
    };
    let curState = "idle";
    function setState(st) {
      curState = st;
      const [bg, bd, fg] = stateColors[st] || stateColors.idle;
      badge.style.background = bg; badge.style.borderColor = bd; badge.style.color = fg;
      badge.textContent = "状态：" + st;
    }

    function applyVisual(modeIdx, loadP, failActive, shimmerPos) {
      modeBtns.forEach((mb, i) => {
        mb.el.style.background = i === modeIdx ? "#2563EB" : "#1E293B";
      });
      blockEls.forEach((b, i) => {
        const p = Math.max(0, Math.min(1, loadP * 1.4 - i * 0.14));
        b.shimmer.style.left = (shimmerPos * 140 - 36) + "%";
        if (failActive && b.blk.fail) {
          b.skel.style.opacity = "0";
          b.real.style.opacity = "1";
          b.box.style.borderColor = "#EF4444";
          b.tag.textContent = "请求超时";
          b.tag.style.background = "rgba(239,68,68,0.18)";
          b.tag.style.color = "#FCA5A5";
          b.retryBtn.style.display = "inline-block";
        } else {
          b.skel.style.opacity = String(1 - p);
          b.real.style.opacity = String(p);
          b.box.style.borderColor = p > 0.8 ? "#10B981" : "#263348";
          b.tag.textContent = "CLS 0.00";
          b.tag.style.background = "rgba(16,185,129,0.16)";
          b.tag.style.color = "#6EE7B7";
          b.retryBtn.style.display = "none";
        }
      });
    }

    modeBtns.forEach((mb, i) => {
      mb.el.addEventListener("click", () => {
        if (i === 0) { setState("dropped"); applyVisual(0, 1, false, 0.5); }
        else { setState("error"); applyVisual(1, 1, true, 0.5); }
      });
    });
    blockEls.forEach((b) => {
      b.retryBtn.addEventListener("click", () => { setState("dropped"); applyVisual(0, 1, false, 0.5); });
    });
    const onKey = (ev) => {
      if (ev.key === "Escape") { setState("cancelled"); applyVisual(0, 0, false, 0.2); }
    };
    window.addEventListener("keydown", onKey);

    function seek(t) {
      const shim = (t * 0.85) % 1;
      if (t < 1.3) {
        setState("idle");
        applyVisual(0, 0, false, shim);
      } else if (t < 2.2) {
        setState("hover");
        applyVisual(0, seg(t, 1.3, 2.2, ease.io), false, shim);
      } else if (t < 3.4) {
        setState("dropped");
        applyVisual(0, 1, false, shim);
      } else if (t < 4.9) {
        setState("error");
        applyVisual(1, 1, true, shim);
      } else if (t < 5.5) {
        setState("dragging");
        applyVisual(1, seg(t, 4.9, 5.5, ease.out), false, shim);
      } else {
        setState("cancelled");
        applyVisual(0, 0, false, shim);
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
