/* S171 暗黑奇幻动作：血红圆月下，持剑骑士三次向角兽斩出蓝白弧光，伤害数字跳起，顶部血条连续下降。 */
AVSLook.sample("S171", {
  duration: 7,
  create({ root, w, h, params = {} }) {
    const { ease, seg, lerp } = AVSLook;
    const headline = String(params.headline ?? "暗黑奇幻动作").trim();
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
      const by = h - pad - boxH;
      const r = Math.round(Math.min(boxH * 0.28, 10 * u));
      ctx.fillStyle = "rgba(18,7,20,0.68)";
      ctx.strokeStyle = "rgba(239,68,68,0.34)";
      ctx.lineWidth = Math.max(1, u * 1.2);
      ctx.beginPath(); ctx.roundRect(pad, by, boxW, boxH, r); ctx.fill(); ctx.stroke();
      const barH = Math.round(fs * 0.86);
      ctx.fillStyle = "#EF4444";
      ctx.beginPath(); ctx.roundRect(pad + px, by + (boxH - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
      ctx.fillStyle = "#FEF2F2";
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(text, pad + px + barW + gap, by + boxH * 0.5 + fs * 0.03, maxTextW);
      ctx.restore();
    };

    const hits = [
      { t0: 1.0, dmg: "-320", ang: -0.4 },
      { t0: 2.9, dmg: "-480", ang: 0.35 },
      { t0: 4.8, dmg: "-760!", ang: -0.15 },
    ];

    return {
      facts: () => ({ id: "S171", slashes: 3 }),
      seek(t) {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#120714");
        bg.addColorStop(1, "#2A0D1C");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // 血红圆月
        ctx.fillStyle = "#B91C1C";
        ctx.beginPath(); ctx.arc(w * 0.5, h * 0.30, 148 * u, 0, Math.PI * 2); ctx.fill();

        // 地面
        ctx.fillStyle = "#180B18";
        ctx.fillRect(0, h * 0.76, w, h * 0.24);

        // 顶部 BOSS 血条连续下降
        let hp = 1.0;
        hits.forEach((h0, idx) => {
          hp -= seg(t, h0.t0 + 0.1, h0.t0 + 0.55, ease.out) * (idx === 2 ? 0.38 : 0.26);
        });
        const barW = w * 0.56, barX = (w - barW) * 0.5, barY = 48 * u;
        ctx.fillStyle = "#2E1022";
        ctx.beginPath(); ctx.roundRect(barX, barY, barW, 26 * u, 8 * u); ctx.fill();
        ctx.fillStyle = "#EF4444";
        ctx.beginPath(); ctx.roundRect(barX, barY, Math.max(0, barW * hp), 26 * u, 8 * u); ctx.fill();
        ctx.strokeStyle = "#FCA5A5"; ctx.lineWidth = 2.5 * u;
        ctx.strokeRect(barX, barY, barW, 26 * u);

        // 持剑骑士剪影（左侧冲刺）
        let dash = 0;
        hits.forEach((h0) => {
          dash += Math.sin(seg(t, h0.t0 - 0.15, h0.t0 + 0.45, ease.io) * Math.PI) * 70 * u;
        });
        const kx = w * 0.30 + dash, ky = h * 0.76;
        ctx.fillStyle = "#0F172A";
        ctx.beginPath(); ctx.arc(kx, ky - 110 * u, 22 * u, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.roundRect(kx - 22 * u, ky - 86 * u, 44 * u, 86 * u, 10 * u); ctx.fill();

        // 角兽剪影（右侧受击微退）
        let recoil = 0;
        hits.forEach((h0) => {
          recoil += Math.sin(seg(t, h0.t0, h0.t0 + 0.35, ease.out) * Math.PI) * 28 * u;
        });
        const bx = w * 0.68 + recoil, by = h * 0.76;
        ctx.fillStyle = "#1E1024";
        ctx.beginPath(); ctx.ellipse(bx, by - 95 * u, 74 * u, 95 * u, 0, 0, Math.PI * 2); ctx.fill();
        // 双角
        ctx.strokeStyle = "#7F1D1D"; ctx.lineWidth = 12 * u; ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(bx - 30 * u, by - 165 * u); ctx.lineTo(bx - 64 * u, by - 225 * u);
        ctx.moveTo(bx + 30 * u, by - 165 * u); ctx.lineTo(bx + 64 * u, by - 225 * u);
        ctx.stroke();

        // 三次蓝白弧光斩击与跳起伤害数字
        hits.forEach((h0) => {
          const sk = seg(t, h0.t0, h0.t0 + 0.42, ease.out);
          if (sk > 0.01 && sk < 0.99) {
            ctx.save();
            ctx.translate(bx - 20 * u, by - 105 * u);
            ctx.rotate(h0.ang);
            ctx.strokeStyle = `rgba(125, 211, 252, ${1 - sk})`;
            ctx.lineWidth = 22 * u * (1 - sk * 0.5);
            ctx.beginPath();
            ctx.arc(0, 0, 125 * u, -Math.PI * 0.55, lerp(-Math.PI * 0.55, Math.PI * 0.45, sk));
            ctx.stroke();
            ctx.strokeStyle = `rgba(255, 255, 255, ${1 - sk})`;
            ctx.lineWidth = 8 * u;
            ctx.stroke();
            ctx.restore();
          }
          const dk = seg(t, h0.t0 + 0.05, h0.t0 + 1.1, ease.out);
          if (dk > 0.01 && dk < 0.99) {
            ctx.save();
            ctx.globalAlpha = 1 - dk;
            ctx.fillStyle = "#FEF08A";
            ctx.font = `900 ${Math.round(48 * u)}px -apple-system, sans-serif`;
            ctx.textAlign = "center";
            ctx.fillText(h0.dmg, bx, by - 180 * u - dk * 90 * u);
            ctx.restore();
          }
        });
        drawBadge(headline);
      },
    };
  },
});
