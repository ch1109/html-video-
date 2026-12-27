AVSLook.sample("N1063", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    const levels = [
      { dp: "DP 00", hex: "#121212", name: "底层画布 Base", desc: "深炭灰替代纯黑，消除 OLED 拖影" },
      { dp: "DP 04", hex: "#1E1E1E", name: "内容卡片 Card", desc: "明度抬升 +5%，清晰分离底板" },
      { dp: "DP 08", hex: "#272727", name: "悬浮栏 Popover", desc: "配合 1px 微亮边替代黑色投影" },
      { dp: "DP 16", hex: "#333333", name: "顶层弹窗 Modal", desc: "最高明度表面，聚焦当前任务" }
    ];

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const lift = AVSLook.ease.out(AVSLook.seg(p, 0.1, 0.55));
      const activeIdx = Math.min(3, Math.floor(p * 4));

      // Base DP00 surface (#121212)
      ctx.fillStyle = "#121212";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.06);
      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.026));

      ctx.fillStyle = "#E2E8F0"; // 87% soft white
      ctx.font = `800 ${fs}px "PingFang SC", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("暗黑模式表面明度阶梯 (Elevation)", padX, Math.round(h * 0.055));

      ctx.fillStyle = "#94A3B8";
      ctx.font = `600 ${Math.max(10, Math.round(fs * 0.72))}px monospace`;
      ctx.fillText("TEXT #E2E8F0 (87%)  ·  DESATURATED ACCENT #60A5FA", padX, Math.round(h * 0.055) + Math.round(fs * 1.45));

      // Stacked elevated surfaces
      const stackY = Math.round(h * 0.20);
      const stackH = Math.round(h * (wide ? 0.54 : 0.48));
      const stepX = Math.round((w - padX * 2) * (wide ? 0.11 : 0.065) * lift);
      const stepY = Math.round(stackH * 0.11 * lift);
      const cardW = Math.round((w - padX * 2) - stepX * 3);
      const cardH = Math.round(stackH - stepY * 3);

      levels.forEach((lv, i) => {
        const x = padX + i * stepX;
        const y = stackY + i * stepY;
        const isAct = i === activeIdx;
        ctx.fillStyle = lv.hex;
        ctx.fillRect(x, y, cardW, cardH);
        ctx.strokeStyle = isAct ? "#60A5FA" : "rgba(255,255,255,0.12)";
        ctx.lineWidth = isAct ? 2 : 1;
        ctx.strokeRect(x, y, cardW, cardH);

        ctx.fillStyle = isAct ? "#60A5FA" : "#94A3B8";
        ctx.font = `700 ${Math.max(10, Math.round(fs * 0.72))}px monospace`;
        ctx.fillText(`${lv.dp}  ${lv.hex}`, x + 16, y + 14);

        ctx.fillStyle = "#E2E8F0";
        ctx.font = `700 ${Math.round(fs * 0.92)}px "PingFang SC", sans-serif`;
        ctx.fillText(lv.name, x + 16, y + 14 + Math.round(fs * 1.25));

        if (i === 3) {
          ctx.fillStyle = "#94A3B8";
          ctx.font = `500 ${Math.max(10, Math.round(fs * 0.72))}px "PingFang SC", sans-serif`;
          ctx.fillText(lv.desc, x + 16, y + 14 + Math.round(fs * 2.65));
          // Desaturated primary CTA inside top modal
          const bw = Math.min(148, cardW * 0.42);
          const bh = Math.round(fs * 1.8);
          ctx.fillStyle = "#60A5FA";
          ctx.fillRect(x + 16, y + cardH - bh - 16, bw, bh);
          ctx.fillStyle = "#0F172A";
          ctx.font = `800 ${Math.max(10, Math.round(fs * 0.72))}px "PingFang SC", sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("退彩主操作", x + 16 + bw / 2, y + cardH - bh / 2 - 16);
          ctx.textAlign = "left";
          ctx.textBaseline = "top";
        }
      });

      // Bottom swatch comparison: Desaturated vs Harsh Neon on #000
      const swY = Math.round(h * 0.81);
      const swH = Math.round(h * 0.12);
      const halfW = Math.round((w - padX * 2 - 16) / 2);

      // Left: Good desaturated palette
      ctx.fillStyle = "#1E1E1E";
      ctx.fillRect(padX, swY, halfW, swH);
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.strokeRect(padX, swY, halfW, swH);
      ["#60A5FA", "#34D399", "#FBBF24", "#F87171"].forEach((c, idx) => {
        ctx.fillStyle = c;
        ctx.fillRect(padX + 12 + idx * 30, swY + swH * 0.48, 22, 16);
      });
      ctx.fillStyle = "#E2E8F0";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.68))}px "PingFang SC", sans-serif`;
      ctx.fillText("推荐：炭灰底 + 退彩语义色", padX + 12, swY + 10);

      // Right: Bad pure black + neon glare
      const rx = padX + halfW + 16;
      ctx.fillStyle = "#000000";
      ctx.fillRect(rx, swY, halfW, swH);
      ctx.strokeStyle = "#333333";
      ctx.strokeRect(rx, swY, halfW, swH);
      ["#0000FF", "#00FF00", "#FFFF00", "#FF0000"].forEach((c, idx) => {
        ctx.fillStyle = c;
        ctx.fillRect(rx + 12 + idx * 30, swY + swH * 0.48, 22, 16);
      });
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText("避免：#000 纯黑 + 荧光眩光", rx + 12, swY + 10);
    }

    draw(0);
    return { seek: draw };
  }
});
