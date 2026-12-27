/* S226 表情播报间：蓝色演播间左下的卡通讲师先转眼、再转头，右侧柱状图随后弹出，橙色第四柱最突出。 */
AVSLook.sample("S226", {
  duration: 7,
  create({ root, w, h, wide, params = {} }) {
    const headline = String(params.headline ?? "表情播报间").trim();
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    return {
      facts: () => ({ id: "S226", bars: 5 }),
      seek(t) {
        const bg = ctx.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, "#1E3A8A");
        bg.addColorStop(1, "#172554");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // 左下卡通讲师：0.5..1.4 先转眼 -> 1.4..2.3 再转头
        const eyeShift = seg(t, 0.5, 1.4, ease.io) * 10 * u;
        const headShift = seg(t, 1.4, 2.3, ease.io) * 18 * u;
        const hx = wide ? w * 0.22 : w * 0.30;
        const hy = wide ? h * 0.72 : h * 0.78;

        ctx.fillStyle = "#3B82F6";
        ctx.beginPath(); ctx.roundRect(hx - 78 * u, hy + 20 * u, 156 * u, 160 * u, 36 * u); ctx.fill();
        ctx.fillStyle = "#FDE6C4";
        ctx.beginPath(); ctx.arc(hx, hy - 36 * u, 74 * u, 0, Math.PI * 2); ctx.fill();
        // 眼睛与微笑随转眼+转头偏向右方
        const fx = hx + headShift;
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath(); ctx.arc(fx - 22 * u, hy - 44 * u, 14 * u, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(fx + 22 * u, hy - 44 * u, 14 * u, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#0F172A";
        ctx.beginPath(); ctx.arc(fx - 22 * u + eyeShift, hy - 44 * u, 6 * u, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(fx + 22 * u + eyeShift, hy - 44 * u, 6 * u, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#9A3412"; ctx.lineWidth = 5 * u; ctx.lineCap = "round";
        ctx.beginPath(); ctx.arc(fx, hy - 14 * u, 20 * u, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();

        // 右侧/上方柱状图弹出（2.2s 起），橙色第四柱最突出
        const cx = wide ? w * 0.44 : w * 0.10;
        const cy = wide ? h * 0.18 : h * 0.12;
        const cw = wide ? w * 0.48 : w * 0.80;
        const ch = wide ? h * 0.62 : h * 0.40;
        ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
        ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, 18 * u); ctx.fill();

        const vals = [0.36, 0.52, 0.46, 0.92, 0.58];
        const gap = cw / (vals.length + 1);
        vals.forEach((v, i) => {
          const k = seg(t, 2.2 + i * 0.25, 3.1 + i * 0.25, ease.back);
          const bh = ch * 0.72 * v * Math.max(0, k);
          const bx = cx + gap * (i + 1) - gap * 0.3;
          const by = cy + ch * 0.86 - bh;
          ctx.fillStyle = i === 3 ? "#F97316" : "#60A5FA";
          ctx.beginPath(); ctx.roundRect(bx, by, gap * 0.6, bh, [10 * u, 10 * u, 0, 0]); ctx.fill();
        });

        if (headline) {
          const pad = Math.round(Math.min(w, h) * 0.045);
          const maxTextW = w * 0.42;
          const fontFamily = '"Noto Sans SC", "PingFang SC", sans-serif';
          let fontSize = Math.round(Math.max(18, 28 * u));
          const minFont = Math.round(Math.max(12, 16 * u));
          ctx.save();
          ctx.font = `400 ${fontSize}px ${fontFamily}`;
          while (fontSize > minFont && ctx.measureText(headline).width > maxTextW) {
            fontSize -= 1;
            ctx.font = `400 ${fontSize}px ${fontFamily}`;
          }
          const tw = Math.min(ctx.measureText(headline).width, maxTextW);
          const padX = Math.round(18 * u), barW = Math.round(3.5 * u), gapX = Math.round(10 * u);
          const bh = Math.round(fontSize * 1.72), bw = Math.round(padX + barW + gapX + tw + padX);
          const bx = pad, by = pad, barH = Math.round(fontSize * 0.78);
          ctx.globalAlpha = 1;
          ctx.fillStyle = "rgba(15, 23, 42, 0.62)";
          ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh * 0.5); ctx.fill();
          ctx.strokeStyle = "rgba(96, 165, 250, 0.36)";
          ctx.lineWidth = Math.max(1, 1.5 * u);
          ctx.stroke();
          ctx.fillStyle = "#F97316";
          ctx.beginPath(); ctx.roundRect(bx + padX, by + (bh - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
          ctx.fillStyle = "#F8FAFC";
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          ctx.fillText(headline, bx + padX + barW + gapX, by + bh * 0.5 + 0.5 * u, maxTextW);
          ctx.restore();
        }
      },
    };
  },
});
