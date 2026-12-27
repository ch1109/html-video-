/* S234 语气字幕谱：深蓝底上三段短句阶梯式落下，关键两字被橙色块压过后收成下划线，中间用一段空白做停顿。 */
AVSLook.sample("S234", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline ?? "语气字幕谱").trim();
    const drawHeadlineBadge = (text, { pos = "tl", dark = true, accent = "#F8C860", bg = null, border = null, ink = null, dy = 0 } = {}) => {
      if (!text) return;
      const pad = Math.round(Math.min(w, h) * 0.045);
      const maxTextW = w * 0.42;
      let fs = Math.round(Math.max(15, Math.min(34, Math.min(w, h) * 0.028)));
      const family = '-apple-system, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
      ctx.save();
      ctx.font = `700 ${fs}px ${family}`;
      let tw = ctx.measureText(text).width;
      if (tw > maxTextW && tw > 0) {
        fs = Math.max(12, Math.floor(fs * (maxTextW / tw)));
        ctx.font = `700 ${fs}px ${family}`;
        tw = Math.min(ctx.measureText(text).width, maxTextW);
      }
      const dotR = Math.max(3, Math.round(fs * 0.17));
      const gap = Math.round(fs * 0.45);
      const hPad = Math.round(fs * 0.72);
      const vPad = Math.round(fs * 0.42);
      const bh = fs + vPad * 2;
      const bw = Math.min(w - pad * 2, hPad * 2 + dotR * 2 + gap + tw);
      const bx = pad;
      const by = (pos === "bl" ? h - pad - bh : pad) + dy;
      ctx.fillStyle = bg || (dark ? "rgba(15, 20, 30, 0.74)" : "rgba(255, 252, 248, 0.82)");
      ctx.strokeStyle = border || (dark ? "rgba(255, 255, 255, 0.18)" : "rgba(30, 41, 59, 0.16)");
      ctx.lineWidth = Math.max(1, Math.round(fs * 0.06));
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, bh * 0.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(bx + hPad + dotR, by + bh * 0.5, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ink || (dark ? "#F8FAFC" : "#1E293B");
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(text, bx + hPad + dotR * 2 + gap, by + bh * 0.5 + 0.5, maxTextW);
      ctx.restore();
    };

    const rows = [
      { pre: "先听见", key: "停顿", post: "，再接下一句", t0: 0.4, xOff: 0.12, yFrac: 0.28 },
      { pre: "把重音压在", key: "核心", post: "两个字", t0: 2.8, xOff: 0.20, yFrac: 0.52 },
      { pre: "情绪自然", key: "落地", post: "不抢拍", t0: 5.0, xOff: 0.28, yFrac: 0.74 },
    ];

    return {
      facts: () => ({ id: "S234", phrases: 3 }),
      seek(t) {
        ctx.fillStyle = "#0D1B3E";
        ctx.fillRect(0, 0, w, h);

        // 中段空白停顿节拍标尺
        const pauseAlpha = seg(t, 2.0, 2.7, ease.out) * (1 - seg(t, 2.7, 3.1, ease.out));
        if (pauseAlpha > 0.01) {
          ctx.fillStyle = `rgba(147, 197, 253, ${pauseAlpha * 0.55})`;
          ctx.font = `600 ${Math.round(24 * u)}px ui-monospace, monospace`;
          ctx.textAlign = "center";
          ctx.fillText("— 0.6s 气口停顿 —", w * 0.5, h * 0.41);
        }

        const fSize = Math.round(50 * u);
        ctx.font = `800 ${fSize}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";

        rows.forEach((r) => {
          const inK = seg(t, r.t0, r.t0 + 0.55, ease.out5);
          if (inK <= 0.01) return;
          const x0 = w * r.xOff;
          const y0 = h * r.yFrac - (1 - inK) * 44 * u;
          const wPre = ctx.measureText(r.pre).width;
          const wKey = ctx.measureText(r.key).width;

          ctx.save();
          ctx.globalAlpha = inK;
          // 橙色块压过后再收成下划线
          const boxIn = seg(t, r.t0 + 0.45, r.t0 + 0.85, ease.out);
          const toLine = seg(t, r.t0 + 1.05, r.t0 + 1.55, ease.io);
          if (boxIn > 0.01) {
            const boxH = lerp(fSize * 1.18, 8 * u, toLine);
            const boxY = lerp(y0 - fSize * 0.59, y0 + fSize * 0.54, toLine);
            ctx.fillStyle = "#F97316";
            ctx.beginPath();
            ctx.roundRect(x0 + wPre - 6 * u, boxY, (wKey + 12 * u) * boxIn, boxH, 4 * u);
            ctx.fill();
          }

          ctx.fillStyle = "#E2E8F0";
          ctx.fillText(r.pre, x0, y0);
          ctx.fillStyle = toLine < 0.5 && boxIn > 0.2 ? "#0D1B3E" : "#FDBA74";
          ctx.fillText(r.key, x0 + wPre, y0);
          ctx.fillStyle = "#E2E8F0";
          ctx.fillText(r.post, x0 + wPre + wKey, y0);
          ctx.restore();
        });
        drawHeadlineBadge(headline, { pos: "tl", dark: true, accent: "#F97316", bg: "rgba(13, 27, 62, 0.78)", border: "rgba(147, 197, 253, 0.26)" });
      },
    };
  },
});
