/* S149 多米诺连锁：一百多块由红到青的骨牌沿螺旋从外圈倒向中心，最后一块碰到白球，白球亮起变大。 */
AVSLook.sample("S149", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const headline = String(params.headline ?? "多米诺连锁").trim();
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const cx = w * 0.5, cy = h * 0.5;
    const maxR = Math.min(w, h) * 0.43;
    const minR = 54 * u;
    const N = 120;
    const tiles = [];
    for (let i = 0; i < N; i++) {
      const f = i / (N - 1); // 0 = 外圈, 1 = 中心
      const r = lerp(maxR, minR, f);
      const ang = f * Math.PI * 6.5;
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      const hue = lerp(6, 188, f);
      tiles.push({ x, y, ang, f, hue });
    }

    return {
      facts: () => ({ id: "S149", dominoes: N }),
      seek(t) {
        ctx.fillStyle = "#11131B";
        ctx.fillRect(0, 0, w, h);

        // 螺旋轨道浅线
        ctx.strokeStyle = "rgba(255,255,255,0.07)";
        ctx.lineWidth = 2 * u;
        ctx.beginPath();
        tiles.forEach((d, i) => { if (i === 0) ctx.moveTo(d.x, d.y); else ctx.lineTo(d.x, d.y); });
        ctx.stroke();

        const waveFront = seg(t, 0.25, 6.4, ease.lin) * N;

        for (let i = 0; i < N; i++) {
          const d = tiles[i];
          const fall = Math.max(0, Math.min(1, (waveFront - i) / 3.5));
          const k = ease.out(fall);
          ctx.save();
          ctx.translate(d.x, d.y);
          ctx.rotate(d.ang + Math.PI * 0.5);
          const standH = 26 * u;
          const tileW = 11 * u;
          const len = lerp(standH * 0.45, standH * 1.15, k);
          ctx.fillStyle = `hsl(${d.hue}, 82%, ${lerp(56, 44, k)}%)`;
          ctx.beginPath();
          ctx.roundRect(-tileW * 0.5, -len * 0.15, tileW, len, 3 * u);
          ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.4)";
          ctx.fillRect(-tileW * 0.35, -len * 0.1, tileW * 0.7, 3 * u);
          ctx.restore();
        }

        // 中心白球：最后一块撞到后亮起变大
        const hitK = seg(t, 6.35, 7.6, ease.back);
        const ballR = lerp(24, 58, hitK) * u;
        if (hitK > 0.01) {
          const glow = ctx.createRadialGradient(cx, cy, ballR * 0.3, cx, cy, ballR * 2.8);
          glow.addColorStop(0, `rgba(255, 255, 255, ${0.85 * hitK})`);
          glow.addColorStop(0.5, `rgba(140, 235, 255, ${0.35 * hitK})`);
          glow.addColorStop(1, "rgba(140, 235, 255, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath(); ctx.arc(cx, cy, ballR * 2.8, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath(); ctx.arc(cx, cy, ballR, 0, Math.PI * 2); ctx.fill();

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
          const padX = Math.round(18 * u), dotD = Math.round(7 * u), gap = Math.round(10 * u);
          const bh = Math.round(fontSize * 1.72), bw = Math.round(padX + dotD + gap + tw + padX);
          const bx = pad, by = pad;
          ctx.globalAlpha = 1;
          ctx.fillStyle = "rgba(17, 19, 27, 0.72)";
          ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh * 0.5); ctx.fill();
          ctx.strokeStyle = "rgba(34, 211, 238, 0.35)";
          ctx.lineWidth = Math.max(1, 1.5 * u);
          ctx.stroke();
          ctx.fillStyle = "#22D3EE";
          ctx.beginPath(); ctx.arc(bx + padX + dotD * 0.5, by + bh * 0.5, dotD * 0.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#F1F5F9";
          ctx.textBaseline = "middle";
          ctx.textAlign = "left";
          ctx.fillText(headline, bx + padX + dotD + gap, by + bh * 0.5 + 0.5 * u, maxTextW);
          ctx.restore();
        }
      },
    };
  },
});
