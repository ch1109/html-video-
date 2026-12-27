AVSLook.sample("N1067", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    const notes = [
      { id: "01", title: "主区零遮挡", desc: "核心演示完整保留 70% 空间" },
      { id: "02", title: "侧栏同步要点", desc: "右侧 30% 独立承载步骤与注解" },
      { id: "03", title: "联动高亮切换", desc: "随主画面进度自动追踪当前项" }
    ];

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const activeIdx = Math.min(2, Math.floor(p * 3));
      const slideIn = AVSLook.ease.out(AVSLook.seg(p, 0, 0.22));

      ctx.fillStyle = "#0F172A";
      ctx.fillRect(0, 0, w, h);

      const pad = Math.round(Math.min(w, h) * 0.04);
      const gap = Math.round(Math.min(w, h) * 0.025);
      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.025));

      let mainRect, railRect;
      if (wide) {
        const usableW = w - pad * 2 - gap;
        const mw = Math.round(usableW * 0.70);
        const rw = usableW - mw;
        mainRect = { x: pad, y: pad, w: mw, h: h - pad * 2 };
        railRect = { x: pad + mw + gap, y: pad, w: rw, h: h - pad * 2 };
      } else {
        const usableH = h - pad * 2 - gap;
        const mh = Math.round(usableH * 0.64);
        const rh = usableH - mh;
        mainRect = { x: pad, y: pad, w: w - pad * 2, h: mh };
        railRect = { x: pad, y: pad + mh + gap, w: w - pad * 2, h: rh };
      }

      // 70% Main visual canvas (clean, unobstructed)
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(mainRect.x, mainRect.y, mainRect.w, mainRect.h);
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(mainRect.x, mainRect.y, mainRect.w, mainRect.h);

      // Animated geometric chart inside main canvas
      const mcx = mainRect.x + mainRect.w / 2;
      const mcy = mainRect.y + mainRect.h / 2;
      const maxR = Math.min(mainRect.w, mainRect.h) * 0.30;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(mcx, mcy, maxR * (0.45 + i * 0.28), 0, Math.PI * 2);
        ctx.strokeStyle = i === activeIdx ? "#38BDF8" : "rgba(148,163,184,0.28)";
        ctx.lineWidth = i === activeIdx ? 4 : 1.5;
        ctx.stroke();
      }
      ctx.fillStyle = "#F8FAFC";
      ctx.font = `800 ${Math.round(fs * 1.15)}px "PingFang SC", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`MAIN CANVAS · 70%`, mcx, mcy);

      // Ratio pill in top-left of main
      ctx.fillStyle = "#38BDF8";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.7))}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("UNOBSTRUCTED PRIMARY AREA (7:3)", mainRect.x + 14, mainRect.y + 14);

      // 30% Side-rail inset
      ctx.save();
      ctx.globalAlpha = slideIn;
      ctx.fillStyle = "#111827";
      ctx.fillRect(railRect.x, railRect.y, railRect.w, railRect.h);
      ctx.strokeStyle = "#38BDF8";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(railRect.x, railRect.y, railRect.w, railRect.h);

      ctx.fillStyle = "#38BDF8";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.72))}px monospace`;
      ctx.fillText("SIDE RAIL · 30%", railRect.x + 14, railRect.y + 14);

      const listTop = railRect.y + Math.round(fs * 2.2);
      const itemH = (railRect.h - Math.round(fs * 2.8)) / 3;
      notes.forEach((n, i) => {
        const iy = listTop + i * itemH;
        const isAct = i === activeIdx;
        ctx.fillStyle = isAct ? "rgba(56,189,248,0.16)" : "rgba(255,255,255,0.03)";
        ctx.fillRect(railRect.x + 10, iy, railRect.w - 20, itemH - 8);
        if (isAct) {
          ctx.fillStyle = "#38BDF8";
          ctx.fillRect(railRect.x + 10, iy, 4, itemH - 8);
        }
        ctx.fillStyle = isAct ? "#F8FAFC" : "#94A3B8";
        ctx.font = `800 ${Math.max(11, Math.round(fs * 0.78))}px "PingFang SC", sans-serif`;
        ctx.fillText(`${n.id}  ${n.title}`, railRect.x + 22, iy + 10);
        ctx.fillStyle = "#94A3B8";
        ctx.font = `500 ${Math.max(9, Math.round(fs * 0.62))}px "PingFang SC", sans-serif`;
        ctx.fillText(n.desc, railRect.x + 22, iy + 12 + Math.round(fs * 1.05));
      });
      ctx.restore();
    }

    draw(0);
    return { seek: draw };
  }
});
