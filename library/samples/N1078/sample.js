AVSLook.sample("N1078", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    const tiers = [
      { wgt: 900, size: 1.55, tag: "800–900 HEAVY", role: "核心主标题", sample: "单一字族构建清晰阅读秩序", color: "#0F172A" },
      { wgt: 600, size: 1.05, tag: "600 SEMIBOLD", role: "章节副标题", sample: "跳开至少两档字重以拉开主次差距", color: "#1E293B" },
      { wgt: 400, size: 0.80, tag: "400 REGULAR", role: "主体正文段", sample: "正文保持舒适中灰与常规字重，适合连续阅读不费眼。", color: "#475569" },
      { wgt: 300, size: 0.68, tag: "300 LIGHT", role: "来源注脚", sample: "注：全屏仅使用同一无衬线字族，免去多字体冲突。", color: "#64748B" }
    ];

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const activeIdx = Math.min(3, Math.floor(p * 4));

      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.065);
      const baseFs = Math.max(14, Math.round(Math.min(w, h) * (wide ? 0.038 : 0.030)));

      ctx.fillStyle = "#2563EB";
      ctx.font = `700 ${Math.max(11, Math.round(baseFs * 0.52))}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("SINGLE-FAMILY WEIGHT SCALE · 同族字重阶梯", padX, Math.round(h * 0.06));

      const startY = Math.round(h * 0.16);
      const rowH = Math.round((h * 0.76) / 4);

      tiers.forEach((tr, i) => {
        const ry = startY + i * rowH;
        const isAct = i === activeIdx;
        ctx.fillStyle = isAct ? "#FFFFFF" : "rgba(255,255,255,0.55)";
        ctx.fillRect(padX, ry, w - padX * 2, rowH - 12);
        ctx.strokeStyle = isAct ? "#2563EB" : "#E2E8F0";
        ctx.lineWidth = isAct ? 2 : 1;
        ctx.strokeRect(padX, ry, w - padX * 2, rowH - 12);

        if (isAct) {
          ctx.fillStyle = "#2563EB";
          ctx.fillRect(padX, ry, 5, rowH - 12);
        }

        // Weight badge
        ctx.fillStyle = isAct ? "#2563EB" : "#94A3B8";
        ctx.font = `700 ${Math.max(10, Math.round(baseFs * 0.44))}px monospace`;
        ctx.fillText(`${tr.tag}  ·  ${tr.role}`, padX + 18, ry + 12);

        // Specimen text in the SAME font family, varying strictly in weight & scale
        ctx.fillStyle = tr.color;
        ctx.font = `${tr.wgt} ${Math.round(baseFs * tr.size)}px "PingFang SC", "Helvetica Neue", sans-serif`;
        ctx.fillText(tr.sample, padX + 18, ry + Math.round(rowH * 0.40));
      });
    }

    draw(0);
    return { seek: draw };
  }
});
