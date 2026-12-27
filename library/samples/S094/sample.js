/* S094 治愈系：低对比暖奶油与浅米沙配色、无硬黑描边的圆润扁平造型，配以呼吸般微动与缓慢飘落的花瓣。 */
AVSLook.sample("S094", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const { ease, seg } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline || "慢慢来，今天也很好");

    const petals = Array.from({ length: 18 }, (_, i) => ({
      x0: ((i * 73) % 100) / 100,
      y0: ((i * 37) % 100) / 100,
      speed: 0.06 + (i % 4) * 0.02,
      sway: 24 + (i % 5) * 10,
      size: (10 + (i % 4) * 4) * u,
      phase: i * 1.1,
    }));

    return {
      facts: () => ({ id: "S094", petals: petals.length }),
      seek(t) {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#FDF8F0");
        bg.addColorStop(1, "#F3E6D3");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        const breath = 1 + Math.sin(t * 1.4) * 0.03;
        // 暖日晕
        ctx.fillStyle = "rgba(255, 226, 179, 0.55)";
        ctx.beginPath(); ctx.arc(w * 0.72, h * 0.24, 120 * u * breath, 0, Math.PI * 2); ctx.fill();

        // 远近柔和扁平圆丘（无硬黑描边）
        ctx.fillStyle = "#E7DAC6";
        ctx.beginPath();
        ctx.ellipse(w * 0.28, h * 0.86, w * 0.48, h * 0.26 * breath, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#DCE3D0";
        ctx.beginPath();
        ctx.ellipse(w * 0.74, h * 0.90, w * 0.52, h * 0.28 / breath, 0, 0, Math.PI * 2);
        ctx.fill();

        // 圆润小茶杯（居中偏下，微微呼吸起伏）
        const cx = w * 0.5, cy = h * 0.62 + Math.sin(t * 1.4) * 6 * u;
        ctx.fillStyle = "#E8B4A2";
        ctx.beginPath();
        ctx.roundRect(cx - 72 * u, cy - 42 * u, 144 * u, 108 * u, [18 * u, 18 * u, 54 * u, 54 * u]);
        ctx.fill();
        ctx.strokeStyle = "#E8B4A2";
        ctx.lineWidth = 14 * u;
        ctx.beginPath();
        ctx.arc(cx + 72 * u, cy + 4 * u, 28 * u, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.stroke();

        // 柔和飘落花瓣
        petals.forEach((p) => {
          const py = ((p.y0 + t * p.speed) % 1.15 - 0.08) * h;
          const px = p.x0 * w + Math.sin(t * 1.1 + p.phase) * p.sway * u;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(t * 0.6 + p.phase);
          ctx.fillStyle = "rgba(244, 178, 178, 0.72)";
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });

        // 居中柔和标题
        ctx.save();
        ctx.globalAlpha = seg(t, 0.3, 1.3, ease.out);
        ctx.fillStyle = "#6F5A4B";
        ctx.font = `600 ${Math.round(46 * u)}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(headline, w * 0.5, h * 0.36);
        ctx.restore();
      },
    };
  },
});
