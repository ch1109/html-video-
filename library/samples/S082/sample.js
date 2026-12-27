/* S082 体育竞技：深蓝动态斜纹背景前，红蓝两块统一倾斜角的色带从两侧冲入夹住中央纯白斜切比分牌，比分跳动瞬间整牌放大震动并迸发短促黄色放射光。 */
AVSLook.sample("S082", {
  duration: 7,
  create({ root, w, h, params = {} }) {
    const { ease, seg, lerp } = AVSLook;
    const headline = String(params.headline ?? "体育竞技").trim();
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const drawBadge = (text) => {
      if (!text) return;
      const pad = Math.round(Math.min(w, h) * 0.045);
      const maxTextW = w * 0.42;
      const minFs = Math.max(12, Math.round(16 * u));
      let fs = Math.max(18, Math.round(30 * u));
      ctx.save();
      ctx.font = `700 ${fs}px "Noto Sans SC", "PingFang SC", -apple-system, sans-serif`;
      let tw = ctx.measureText(text).width;
      if (tw > maxTextW && tw > 0) {
        fs = Math.max(minFs, Math.floor((fs * maxTextW) / tw));
        ctx.font = `700 ${fs}px "Noto Sans SC", "PingFang SC", -apple-system, sans-serif`;
        tw = Math.min(maxTextW, ctx.measureText(text).width);
      }
      const barW = Math.max(3, Math.round(4 * u));
      const gap = Math.round(fs * 0.42);
      const px = Math.round(fs * 0.56);
      const py = Math.round(fs * 0.32);
      const boxW = Math.ceil(px + barW + gap + tw + px);
      const boxH = Math.ceil(fs + py * 2);
      const r = Math.round(Math.min(boxH * 0.28, 10 * u));
      ctx.fillStyle = "rgba(11,25,54,0.62)";
      ctx.strokeStyle = "rgba(250,204,21,0.34)";
      ctx.lineWidth = Math.max(1, u * 1.2);
      ctx.beginPath(); ctx.roundRect(pad, pad, boxW, boxH, r); ctx.fill(); ctx.stroke();
      const barH = Math.round(fs * 0.86);
      ctx.fillStyle = "#FACC15";
      ctx.beginPath(); ctx.roundRect(pad + px, pad + (boxH - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
      ctx.fillStyle = "#F8FAFC";
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(text, pad + px + barW + gap, pad + boxH * 0.5 + fs * 0.03, maxTextW);
      ctx.restore();
    };

    return {
      facts: () => ({ id: "S082", scoreChangeAt: 3.2 }),
      seek(t) {
        ctx.fillStyle = "#0B1936";
        ctx.fillRect(0, 0, w, h);

        // 动态斜纹背景
        ctx.save();
        ctx.strokeStyle = "rgba(59, 130, 246, 0.14)";
        ctx.lineWidth = 22 * u;
        const shift = (t * 90 * u) % (72 * u);
        for (let x = -h; x < w + h; x += 72 * u) {
          ctx.beginPath(); ctx.moveTo(x + shift, 0); ctx.lineTo(x - h * 0.45 + shift, h); ctx.stroke();
        }
        ctx.restore();

        const inK = seg(t, 0.2, 1.1, ease.out5);
        const cx = w * 0.5, cy = h * 0.5;
        const hitK = seg(t, 3.2, 3.85, ease.out);
        const popScale = 1 + Math.sin(hitK * Math.PI) * 0.14;
        const shakeX = Math.sin(hitK * Math.PI * 6) * (1 - hitK) * 14 * u;

        // 黄色放射光
        if (hitK > 0.02 && hitK < 0.95) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.strokeStyle = `rgba(250, 204, 21, ${1 - hitK})`;
          ctx.lineWidth = 8 * u;
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * 140 * u, Math.sin(a) * 90 * u);
            ctx.lineTo(Math.cos(a) * (240 + hitK * 140) * u, Math.sin(a) * (150 + hitK * 90) * u);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 统一斜切红蓝双带 + 中央纯白比分牌
        const drawSkewRect = (x, y, rw, rh, col) => {
          const sk = rh * 0.28;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(x + sk, y); ctx.lineTo(x + rw + sk, y);
          ctx.lineTo(x + rw - sk, y + rh); ctx.lineTo(x - sk, y + rh);
          ctx.closePath(); ctx.fill();
        };

        const bandH = 148 * u;
        const leftX = lerp(-w * 0.5, cx - 390 * u, inK);
        const rightX = lerp(w * 1.1, cx + 130 * u, inK);
        drawSkewRect(leftX, cy - bandH * 0.5, 270 * u, bandH, "#DC2626");
        drawSkewRect(rightX, cy - bandH * 0.5, 270 * u, bandH, "#2563EB");

        ctx.save();
        ctx.translate(cx + shakeX, cy);
        ctx.scale(popScale, popScale);
        drawSkewRect(-145 * u, -bandH * 0.58, 290 * u, bandH * 1.16, "#FFFFFF");
        ctx.fillStyle = "#0F172A";
        ctx.font = `900 ${Math.round(92 * u)}px -apple-system, sans-serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(t < 3.2 ? "2 : 1" : "3 : 1", 0, 4 * u);
        ctx.restore();
        drawBadge(headline);
      },
    };
  },
});
