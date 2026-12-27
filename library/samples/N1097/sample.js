AVSLook.sample("N1097", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, null, "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    const cues = [
      { zh: "主字幕占 100% 字号与纯白高对比", en: "Primary line leads with full scale and pure white clarity" },
      { zh: "副字幕缩至 68% 并降为柔灰紧贴下方", en: "Secondary line steps down to 68% scale and muted gray" }
    ];

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const cueIdx = p < 0.5 ? 0 : 1;
      const localP = (p * 2) % 1;
      const fadeIn = AVSLook.ease.out(AVSLook.seg(localP, 0, 0.14));
      const fadeOut = 1 - AVSLook.ease.in(AVSLook.seg(localP, 0.88, 1));
      const alpha = Math.max(0.28, fadeIn * fadeOut);
      const c = cues[cueIdx];

      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#1E293B");
      grad.addColorStop(0.58, "#334155");
      grad.addColorStop(1, "#0F172A");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural backdrop silhouettes for filmic framing
      ctx.fillStyle = "rgba(15,23,42,0.48)";
      ctx.fillRect(0, h * 0.62, w, h * 0.38);
      ctx.fillStyle = "rgba(56,189,248,0.08)";
      ctx.beginPath(); ctx.arc(w * 0.72, h * 0.32, Math.min(w, h) * 0.22, 0, Math.PI * 2); ctx.fill();

      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.022));
      ctx.fillStyle = "#CBD5E1";
      ctx.font = `700 ${fs}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("BILINGUAL SUBTITLE HIERARCHY · 1.47:1 SCALE & LUMA RATIO", Math.round(w * 0.05), Math.round(h * 0.06));

      const zhFs = Math.max(18, Math.round(Math.min(w, h) * (wide ? 0.052 : 0.042)));
      const enFs = Math.round(zhFs * 0.68);
      const baseY = wide ? Math.round(h * 0.76) : Math.round(h * 0.72);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      ctx.fillStyle = "rgba(10,14,22,0.72)";
      const boxW = Math.min(w * 0.90, Math.max(zhFs * 18.5, enFs * 30));
      const boxH = zhFs * 2.55;
      ctx.beginPath();
      ctx.roundRect((w - boxW) / 2, baseY - zhFs * 0.85, boxW, boxH, 10);
      ctx.fill();

      ctx.fillStyle = "#FFFFFF";
      ctx.font = `700 ${zhFs}px "Noto Sans SC", "PingFang SC", sans-serif`;
      ctx.fillText(c.zh, w / 2, baseY);

      ctx.fillStyle = "rgba(226,232,240,0.78)";
      ctx.font = `500 ${enFs}px "Helvetica Neue", Arial, sans-serif`;
      ctx.fillText(c.en, w / 2, baseY + Math.round(zhFs * 1.05));
      ctx.restore();
    }

    draw(0);
    return { duration: 6, seek: draw };
  }
});
