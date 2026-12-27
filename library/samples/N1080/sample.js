AVSLook.sample("N1080", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    const cards = [
      { id: "DOC_01", date: "2026.10.12", status: "LIVE", title: "分布式渲染管线架构", sub: "多节点任务调度与帧级状态回放规范" },
      { id: "DOC_02", date: "2026.10.18", status: "SPEC", title: "色彩空间映射与校准", sub: "广色域素材至标准屏输出的一致性基线" },
      { id: "DOC_03", date: "2026.10.24", status: "DONE", title: "自动化质检校验流程", sub: "零外链、确定性步进与响应式画幅核验" }
    ];

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const activeIdx = Math.min(2, Math.floor(p * 3));

      ctx.fillStyle = "#0F172A";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.065);
      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.025));

      ctx.fillStyle = "#38BDF8";
      ctx.font = `700 ${Math.round(fs * 0.82)}px "SF Mono", Menlo, Consolas, monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("MONO_TAG + SANS_HEADLINE // 角色分工清晰", padX, Math.round(h * 0.065));

      const startY = Math.round(h * 0.17);
      const gap = Math.round(h * 0.032);
      const rowH = Math.round((h * 0.74 - gap * 2) / 3);

      cards.forEach((c, i) => {
        const ry = startY + i * (rowH + gap);
        const isAct = i === activeIdx;
        ctx.fillStyle = isAct ? "#1E293B" : "#161E2E";
        ctx.fillRect(padX, ry, w - padX * 2, rowH);
        ctx.strokeStyle = isAct ? "#38BDF8" : "#334155";
        ctx.lineWidth = isAct ? 2 : 1;
        ctx.strokeRect(padX, ry, w - padX * 2, rowH);

        // Monospace metadata row (fixed-width alignment)
        const mfs = Math.max(10, Math.round(fs * 0.76));
        ctx.font = `700 ${mfs}px "SF Mono", Menlo, Consolas, monospace`;
        ctx.fillStyle = "#38BDF8";
        ctx.fillText(`[${c.id}]`, padX + 18, ry + 14);
        ctx.fillStyle = "#94A3B8";
        ctx.fillText(`${c.date}  //  STATUS: ${c.status}`, padX + 18 + Math.round(mfs * 6.2), ry + 14);

        // Clean proportional Sans-Serif headline
        ctx.fillStyle = "#F8FAFC";
        ctx.font = `800 ${Math.round(fs * 1.25)}px "PingFang SC", "Helvetica Neue", sans-serif`;
        ctx.fillText(c.title, padX + 18, ry + Math.round(rowH * 0.36));

        ctx.fillStyle = "#94A3B8";
        ctx.font = `500 ${Math.max(11, Math.round(fs * 0.78))}px "PingFang SC", sans-serif`;
        ctx.fillText(c.sub, padX + 18, ry + Math.round(rowH * 0.70));
      });
    }

    draw(0);
    return { seek: draw };
  }
});
