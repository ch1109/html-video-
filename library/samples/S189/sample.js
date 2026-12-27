/* S189 声先画后：开场几乎全黑，居中弧形声波纹、括号声音提示和底部波形条先建立听觉线索，随后黑幕横向撕开窄亮缝上下扩开露出完整景致。 */
AVSLook.sample("S189", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const { ease, seg } = AVSLook;
    const headline = String(params.headline ?? "声先画后").trim();
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    return {
      facts: () => ({ id: "S189", revealAt: 3.4 }),
      seek(t) {
        // 底层晨光山海景致
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "#1D4ED8");
        sky.addColorStop(0.55, "#F97316");
        sky.addColorStop(1, "#FDE68A");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#FEF9C3";
        ctx.beginPath(); ctx.arc(w * 0.5, h * 0.50, 96 * u, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#1E293B";
        ctx.beginPath();
        ctx.moveTo(0, h); ctx.lineTo(0, h * 0.68); ctx.lineTo(w * 0.28, h * 0.56);
        ctx.lineTo(w * 0.54, h * 0.66); ctx.lineTo(w * 0.82, h * 0.54); ctx.lineTo(w, h * 0.65); ctx.lineTo(w, h);
        ctx.closePath(); ctx.fill();

        // 上下黑幕：3.4..4.2 横向撕开窄亮缝 -> 4.2..6.2 上下扩开露出全画
        const slitK = seg(t, 3.4, 4.2, ease.out);
        const openK = seg(t, 4.2, 6.2, ease.io);
        const halfGap = slitK * 14 * u + openK * (h * 0.52);
        ctx.fillStyle = "#06070A";
        ctx.fillRect(0, 0, w, Math.max(0, h * 0.5 - halfGap));
        ctx.fillRect(0, Math.min(h, h * 0.5 + halfGap), w, Math.max(0, h * 0.5 - halfGap));

        // 听觉线索层（开场清晰，画面展开后渐隐）
        const cueAlpha = 1 - seg(t, 4.6, 5.8, ease.out);
        if (cueAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = cueAlpha;
          // 居中弧形声波纹
          for (let i = 0; i < 3; i++) {
            const r = (70 + i * 48 + (t * 40) % 48) * u;
            ctx.strokeStyle = "rgba(255,255,255,0.45)";
            ctx.lineWidth = 3 * u;
            ctx.beginPath(); ctx.arc(w * 0.5, h * 0.44, r, -0.7, 0.7); ctx.stroke();
            ctx.beginPath(); ctx.arc(w * 0.5, h * 0.44, r, Math.PI - 0.7, Math.PI + 0.7); ctx.stroke();
          }
          // 括号声音提示（绑定 headline，空串隐藏不留空括号）
          if (headline) {
            const label = `（${headline}）`;
            const maxW = w * 0.72;
            let fs = Math.round(34 * u);
            ctx.font = `600 ${fs}px "Noto Sans SC", -apple-system, "PingFang SC", sans-serif`;
            const tw = ctx.measureText(label).width;
            if (tw > maxW && tw > 0) {
              fs = Math.max(Math.round(18 * u), Math.floor((fs * maxW) / tw));
              ctx.font = `600 ${fs}px "Noto Sans SC", -apple-system, "PingFang SC", sans-serif`;
            }
            ctx.fillStyle = "#E2E8F0";
            ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText(label, w * 0.5, h * 0.44, maxW);
          }

          // 底部跳动波形条
          const bars = 28;
          const bw = 12 * u, gap = 10 * u;
          const totalW = bars * (bw + gap);
          const bx0 = (w - totalW) * 0.5;
          for (let i = 0; i < bars; i++) {
            const bh = (16 + Math.abs(Math.sin(t * 7 + i * 0.55)) * 68) * u;
            ctx.fillStyle = "#38BDF8";
            ctx.fillRect(bx0 + i * (bw + gap), h * 0.84 - bh * 0.5, bw, bh);
          }
          ctx.restore();
        }
      },
    };
  },
});
