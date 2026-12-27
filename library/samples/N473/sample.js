AVSLook.sample("N473", {
  duration: 6.0,
  create({ root, w, h, wide, tall }) {
    const { el, ease, seg, rng } = AVSLook;
    const cfg = {"kind": "card-expand", "title": "信息流灵感卡无缝展开全文", "guide": "点击任意未锁定卡片从缩略图平滑展开为完整拉片笔记，点击待审稿卡片体验禁用反馈，按 Esc 返回瀑布流。", "states": ["idle", "dragging", "hover", "dropped", "cancelled", "error"], "cards": [{"id": "post-matchcut", "title": "圆形物体匹配剪辑", "summary": "用咖啡杯口衔接摩天轮圆环，两帧同心对齐零跳轴。", "tag": "转场手法 · 42秒", "locked": false}, {"id": "post-lighting", "title": "单灯窗边柔光布光", "summary": "45度侧逆光加反光板补暗部，保留皮肤质感不过曝。", "tag": "布光笔记 · 3图", "locked": false}, {"id": "post-pacing", "title": "前5秒信息密度拆解", "summary": "首秒抛反差结果，第3秒切近景道具，避免冗长寒暄。", "tag": "节奏拉片 · 58秒", "locked": false}, {"id": "post-draft", "title": "音频空间混响专题", "summary": "样片仍在校对中，暂未开放正文展开。", "tag": "校对锁定中", "locked": true}]};
    const rand = rng(473);
    const pad = Math.round(Math.min(w, h) * 0.045);
    const fs = Math.max(13, Math.round(Math.min(w, h) * (tall ? 0.022 : 0.021)));
    const stage = el(root, {
      position: "absolute", inset: 0, overflow: "hidden",
      background: "#0E131B", color: "#F1F5F9",
      fontFamily: '-apple-system, BlinkMacSystemFont, "Noto Sans SC", "PingFang SC", sans-serif',
      boxSizing: "border-box", padding: pad,
      display: "flex", flexDirection: "column", gap: Math.round(pad * 0.45)
    });

    const header = el(stage, { display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0, gap: 10, flexWrap: "wrap" });
    const titleBox = el(header, { display: "flex", flexDirection: "column", gap: 4 });
    el(titleBox, { fontSize: Math.round(fs * 1.18), fontWeight: 700 }, cfg.title);
    el(titleBox, { fontSize: Math.round(fs * 0.78), color: "#94A3B8" }, "点击 / Enter 原位展开详情 · 锁定项触发权限反馈 · Esc 收回");
    const badge = el(header, {
      padding: "6px 14px", borderRadius: 999, fontSize: Math.round(fs * 0.8),
      fontWeight: 600, background: "#1E293B", border: "1px solid #334155", color: "#CBD5E1"
    }, "状态：idle");

    const gridWrap = el(stage, {
      position: "relative", flex: 1, minHeight: 0,
      display: "grid",
      gridTemplateColumns: tall ? "1fr" : "1fr 1fr",
      gridTemplateRows: tall ? "repeat(4, 1fr)" : "1fr 1fr",
      gap: Math.round(pad * 0.42)
    });

    const cardNodes = cfg.cards.map((c, idx) => {
      const card = el(gridWrap, {
        background: "#161E2B", border: "1.5px solid #283548", borderRadius: 14,
        padding: Math.round(pad * 0.45), boxSizing: "border-box",
        display: "flex", flexDirection: "column", justifyContent: "space-between",
        cursor: "pointer", outline: "none", transition: "transform 0.15s, border-color 0.15s"
      });
      card.tabIndex = 0;
      const top = el(card, { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 });
      el(top, { fontSize: Math.round(fs * 0.96), fontWeight: 700, color: "#F8FAFC" }, c.title);
      el(top, {
        fontSize: Math.round(fs * 0.7), padding: "3px 9px", borderRadius: 99,
        background: c.locked ? "rgba(239,68,68,0.16)" : "rgba(59,130,246,0.16)",
        color: c.locked ? "#FCA5A5" : "#93C5FD", whiteSpace: "nowrap"
      }, c.locked ? "已锁定" : c.tag);
      el(card, { fontSize: Math.round(fs * 0.8), color: "#94A3B8", lineHeight: 1.45 }, c.summary);
      return { el: card, c, idx };
    });

    const detailOverlay = el(gridWrap, {
      position: "absolute", inset: 0, borderRadius: 16,
      background: "#182233", border: "2px solid #3B82F6",
      padding: Math.round(pad * 0.7), boxSizing: "border-box",
      display: "flex", flexDirection: "column", justifyContent: "space-between",
      opacity: 0, pointerEvents: "none", transform: "scale(0.92)",
      boxShadow: "0 18px 42px rgba(0,0,0,0.52)", zIndex: 20
    });
    const dTop = el(detailOverlay, { display: "flex", justifyContent: "space-between", alignItems: "center" });
    const dTitle = el(dTop, { fontSize: Math.round(fs * 1.25), fontWeight: 700, color: "#F8FAFC" }, "");
    const closeBtn = el(dTop, {
      padding: "5px 12px", borderRadius: 8, background: "#263348", color: "#E2E8F0",
      fontSize: Math.round(fs * 0.78), cursor: "pointer", border: "1px solid #3B4C66"
    }, "Esc 收起");
    const dBody = el(detailOverlay, { fontSize: Math.round(fs * 0.92), color: "#CBD5E1", lineHeight: 1.6 }, "");
    const dMeta = el(detailOverlay, { display: "flex", gap: 10, flexWrap: "wrap" });

    const toast = el(gridWrap, {
      position: "absolute", left: "50%", bottom: 14, transform: "translateX(-50%)",
      padding: "8px 18px", borderRadius: 999, fontSize: Math.round(fs * 0.78),
      fontWeight: 600, opacity: 0, pointerEvents: "none", zIndex: 30, whiteSpace: "nowrap"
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
    let expandedIdx = -1;

    function setState(st, msg) {
      curState = st;
      const [bg, bd, fg] = stateColors[st] || stateColors.idle;
      badge.style.background = bg; badge.style.borderColor = bd; badge.style.color = fg;
      badge.textContent = "状态：" + st;
      if (msg) {
        toast.textContent = msg; toast.style.background = bg; toast.style.border = "1px solid " + bd;
        toast.style.color = fg; toast.style.opacity = "1";
      } else {
        toast.style.opacity = "0";
      }
    }

    function showExpanded(idx, progress) {
      const c = cfg.cards[idx];
      dTitle.textContent = c.title;
      dBody.textContent = c.summary + " 原位展开后保留清晰参数标签与返回锚点，避免整页跳转丢失阅读位置。";
      dMeta.replaceChildren();
      [c.tag, "原位无缝展开", "Esc 立即返回"].forEach(txt => {
        el(dMeta, {
          padding: "5px 12px", borderRadius: 8, background: "#0F172A",
          border: "1px solid #334155", fontSize: Math.round(fs * 0.76), color: "#93C5FD"
        }, txt);
      });
      detailOverlay.style.opacity = String(progress);
      detailOverlay.style.transform = `scale(${0.9 + 0.1 * progress})`;
      detailOverlay.style.pointerEvents = progress > 0.5 ? "auto" : "none";
    }

    cardNodes.forEach((n, idx) => {
      n.el.addEventListener("pointerenter", () => {
        if (expandedIdx < 0) {
          n.el.style.borderColor = n.c.locked ? "#EF4444" : "#3B82F6";
          setState("hover", "预览：" + n.c.title);
        }
      });
      n.el.addEventListener("pointerleave", () => {
        n.el.style.borderColor = "#283548";
      });
      const trigger = () => {
        if (n.c.locked) {
          n.el.style.borderColor = "#EF4444";
          setState("error", "权限不足：" + n.c.title + " 暂未解锁");
        } else {
          expandedIdx = idx;
          showExpanded(idx, 1);
          setState("dropped", "已原位展开：" + n.c.title);
        }
      };
      n.el.addEventListener("click", trigger);
      n.el.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); trigger(); } });
    });
    closeBtn.addEventListener("click", () => {
      expandedIdx = -1; showExpanded(0, 0); setState("cancelled", "已收起回列表");
    });
    const onKey = (ev) => {
      if (ev.key === "Escape") {
        expandedIdx = -1; showExpanded(0, 0); setState("cancelled", "按 Esc 返回卡片列表");
      }
    };
    window.addEventListener("keydown", onKey);

    function seek(t) {
      expandedIdx = -1;
      cardNodes.forEach(n => { n.el.style.borderColor = "#283548"; n.el.style.transform = "translate(0,0)"; });
      detailOverlay.style.opacity = "0"; detailOverlay.style.pointerEvents = "none";

      if (t < 0.8) {
        setState("idle", "");
      } else if (t < 1.5) {
        const k = seg(t, 0.8, 1.5, ease.out);
        cardNodes[0].el.style.borderColor = "#3B82F6";
        cardNodes[0].el.style.transform = `translateY(${-5 * k}px)`;
        setState("hover", "悬停浮起：" + cfg.cards[0].title);
      } else if (t < 3.2) {
        const k = seg(t, 1.5, 2.0, ease.out);
        showExpanded(0, k);
        setState(k < 0.9 ? "dragging" : "dropped", "原位展开：" + cfg.cards[0].title);
      } else if (t < 4.2) {
        const k = 1 - seg(t, 3.2, 3.8, ease.io);
        showExpanded(0, k);
        setState("cancelled", "按 Esc 平滑收回列表");
      } else if (t < 5.4) {
        const k = seg(t, 4.2, 5.4, ease.out);
        const shake = Math.sin(k * Math.PI * 8) * (1 - k) * 9;
        const lockedIdx = cfg.cards.findIndex(c => c.locked);
        const target = cardNodes[lockedIdx >= 0 ? lockedIdx : 3];
        target.el.style.borderColor = "#EF4444";
        target.el.style.transform = `translateX(${shake}px)`;
        setState("error", "锁定卡片无法展开：" + target.c.title);
      } else {
        setState("idle", "");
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
