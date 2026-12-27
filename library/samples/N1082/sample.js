AVSLook.sample("N1082", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const fixAmt = AVSLook.ease.io(AVSLook.seg(p, 0.25, 0.62));

      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.065);
      const fs = Math.max(13, Math.round(Math.min(w, h) * (wide ? 0.036 : 0.028)));

      ctx.fillStyle = "#0F172A";
      ctx.font = `800 ${Math.round(fs * 0.85)}px "PingFang SC", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("中文避头尾禁则与连续全角标点挤压", padX, Math.round(h * 0.06));

      // Card 1: Line-break rule (no comma/period at line start, no opening quote at line end)
      const c1Y = Math.round(h * 0.16);
      const cH = Math.round(h * 0.34);
      const cW = w - padX * 2;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(padX, c1Y, cW, cH);
      ctx.strokeStyle = fixAmt > 0.5 ? "#15803D" : "#DC2626";
      ctx.lineWidth = 2;
      ctx.strokeRect(padX, c1Y, cW, cH);

      ctx.fillStyle = fixAmt > 0.5 ? "#15803D" : "#DC2626";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.52))}px monospace`;
      ctx.fillText(fixAmt > 0.5 ? "RULE 1: 避头尾生效 · 句号归并上行，前引号下移" : "BEFORE: 违反避头尾 · 逗号落行首、前引号挂行尾", padX + 16, c1Y + 14);

      const tx = padX + 18;
      const ly1 = c1Y + Math.round(cH * 0.38);
      const ly2 = c1Y + Math.round(cH * 0.68);
      ctx.font = `500 ${fs}px "PingFang SC", "Songti SC", sans-serif`;
      if (fixAmt <= 0.5) {
        ctx.fillStyle = "#0F172A";
        ctx.fillText("专业中文排印严守行首行尾禁则「", tx, ly1);
        // Highlight bad hanging opening bracket
        const wBadEnd = ctx.measureText("专业中文排印严守行首行尾禁则").width;
        ctx.fillStyle = "rgba(239,68,68,0.25)";
        ctx.fillRect(tx + wBadEnd, ly1 - 2, fs, fs + 4);
        ctx.fillStyle = "#DC2626";
        ctx.fillText("，", tx, ly2);
        ctx.fillStyle = "rgba(239,68,68,0.25)";
        ctx.fillRect(tx, ly2 - 2, fs, fs + 4);
        ctx.fillStyle = "#0F172A";
        ctx.fillText("绝不允许孤立标点掉在行首。", tx + fs, ly2);
      } else {
        ctx.fillStyle = "#0F172A";
        ctx.fillText("专业中文排印严守行首行尾禁则，", tx, ly1);
        ctx.fillText("「绝不允许孤立标点掉在行首。」", tx, ly2);
        ctx.fillStyle = "rgba(22,163,74,0.22)";
        ctx.fillRect(tx, ly2 - 2, fs, fs + 4);
      }

      // Card 2: Consecutive full-width punctuation compression
      const c2Y = c1Y + cH + Math.round(h * 0.05);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(padX, c2Y, cW, cH);
      ctx.strokeStyle = "#2563EB";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(padX, c2Y, cW, cH);

      ctx.fillStyle = "#2563EB";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.52))}px monospace`;
      ctx.fillText(`RULE 2: 连续标点挤压 · COMPRESSION ${Math.round(fixAmt * 50)}%`, padX + 16, c2Y + 14);

      const py = c2Y + Math.round(cH * 0.48);
      const parts = ["参见", "《", "排印规范", "》", "、", "《", "字距指南", "》", "。"];
      let cx = tx;
      ctx.font = `600 ${Math.round(fs * 1.1)}px "PingFang SC", sans-serif`;
      const pFs = Math.round(fs * 1.1);
      parts.forEach((seg, i) => {
        const isPunc = "《》、。".includes(seg);
        const prevPunc = i > 0 && "《》、。".includes(parts[i - 1]);
        if (isPunc && prevPunc) {
          const squeeze = pFs * 0.45 * fixAmt;
          cx -= squeeze;
          ctx.fillStyle = "rgba(37,99,235,0.18)";
          ctx.fillRect(cx, py - 4, pFs * 0.65, pFs + 8);
        }
        ctx.fillStyle = isPunc ? "#2563EB" : "#0F172A";
        ctx.fillText(seg, cx, py);
        cx += ctx.measureText(seg).width;
      });
    }

    draw(0);
    return { seek: draw };
  }
});
