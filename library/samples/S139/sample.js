/* S139 四季列车：红色列车在画面中匀速前行，窗外树景每秒由春花变夏绿、秋红和冬雪，左上字标同步更换。 */
AVSLook.sample("S139", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const headline = String(params.headline ?? "四季列车").trim();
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
      ctx.fillStyle = "rgba(15,23,42,0.74)";
      ctx.strokeStyle = "rgba(255,255,255,0.20)";
      ctx.lineWidth = Math.max(1, u * 1.2);
      ctx.beginPath(); ctx.roundRect(pad, by, boxW, boxH, r); ctx.fill(); ctx.stroke();
      const barH = Math.round(fs * 0.86);
      ctx.fillStyle = "#DC2626";
      ctx.beginPath(); ctx.roundRect(pad + px, by + (boxH - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(text, pad + px + barW + gap, by + boxH * 0.5 + fs * 0.03, maxTextW);
      ctx.restore();
    };

    const seasons = [
      { label: "春 · 樱花", sky: "#DDF1FA", hill: "#A7D7A9", tree: "#F9A8D4", ground: "#86C28A" },
      { label: "夏 · 浓绿", sky: "#87CEFA", hill: "#4ADE80", tree: "#16A34A", ground: "#22C55E" },
      { label: "秋 · 红枫", sky: "#FDE6C4", hill: "#D97706", tree: "#DC2626", ground: "#B45309" },
      { label: "冬 · 初雪", sky: "#CBD5E1", hill: "#E2E8F0", tree: "#F8FAFC", ground: "#F1F5F9" },
    ];

    return {
      facts: () => ({ id: "S139", seasons: 4 }),
      seek(t) {
        const sIdx = Math.min(3, Math.floor((t / 8) * 4));
        const S = seasons[sIdx];

        ctx.fillStyle = S.sky;
        ctx.fillRect(0, 0, w, h);

        // 远山与滚动树景
        ctx.fillStyle = S.hill;
        ctx.beginPath();
        ctx.ellipse(w * 0.3, h * 0.68, w * 0.45, h * 0.22, 0, 0, Math.PI * 2);
        ctx.ellipse(w * 0.8, h * 0.70, w * 0.45, h * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();

        const scroll = (t * 240 * u) % (w + 180 * u);
        for (let i = 0; i < 8; i++) {
          const tx = ((i * 220 * u - scroll) % (w + 180 * u) + (w + 180 * u)) % (w + 180 * u) - 90 * u;
          const ty = h * 0.60;
          ctx.fillStyle = "#6B4423";
          ctx.fillRect(tx - 8 * u, ty, 16 * u, 54 * u);
          ctx.fillStyle = S.tree;
          ctx.beginPath(); ctx.arc(tx, ty - 14 * u, 44 * u, 0, Math.PI * 2); ctx.fill();
        }

        // 地面与铁轨
        ctx.fillStyle = S.ground;
        ctx.fillRect(0, h * 0.66, w, h * 0.34);
        ctx.fillStyle = "#475569";
        ctx.fillRect(0, h * 0.72, w, 12 * u);

        // 红色列车匀速前行
        const trainX = w * 0.16;
        const trainY = h * 0.54 + Math.sin(t * 16) * 2.5 * u;
        for (let c = 0; c < 3; c++) {
          const cx = trainX + c * 225 * u;
          ctx.fillStyle = "#DC2626";
          ctx.beginPath(); ctx.roundRect(cx, trainY, 208 * u, 118 * u, 14 * u); ctx.fill();
          ctx.fillStyle = "#FEF3C7";
          for (let j = 0; j < 3; j++) {
            ctx.beginPath(); ctx.roundRect(cx + (20 + j * 60) * u, trainY + 26 * u, 44 * u, 42 * u, 6 * u); ctx.fill();
          }
          ctx.fillStyle = "#1E293B";
          ctx.beginPath(); ctx.arc(cx + 46 * u, trainY + 124 * u, 18 * u, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(cx + 162 * u, trainY + 124 * u, 18 * u, 0, Math.PI * 2); ctx.fill();
        }

        // 左上季节字标
        ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
        ctx.beginPath(); ctx.roundRect(48 * u, 48 * u, 210 * u, 64 * u, 12 * u); ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `800 ${Math.round(30 * u)}px -apple-system, "PingFang SC", sans-serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(S.label, 153 * u, 80 * u);
        drawBadge(headline);
      },
    };
  },
});
