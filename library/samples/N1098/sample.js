AVSLook.sample("N1098", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    const lines = [
      "短句时暗底条自动收缩贴宽",
      "长句切换时半透明底条顺滑延展，始终在花背景下稳稳托住白字"
    ];

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const idx = p < 0.48 ? 0 : 1;
      const boxAlpha = AVSLook.ease.io(AVSLook.seg(p, 0.12, 0.36));

      // High-contrast bright/busy documentary scene simulation
      ctx.fillStyle = "#E2E8F0";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 14; i++) {
        ctx.fillStyle = i % 2 === 0 ? "#FFFFFF" : "#94A3B8";
        ctx.fillRect(i * (w / 14), 0, w / 14, h);
      }

      const fs = Math.max(11, Math.round(Math.min(w, h) * 0.022));
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(Math.round(w * 0.05), Math.round(h * 0.05), Math.round(w * (wide ? 0.44 : 0.78)), 28);
      ctx.fillStyle = "#F8FAFC";
      ctx.font = `700 ${fs}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("SEMI-TRANSPARENT BOXED SUBTITLES · RGBA(10,14,22,0.74)", Math.round(w * 0.05) + 10, Math.round(h * 0.05) + 14);

      // Fit-to-content semi-transparent dark bar
      const subFs = Math.max(16, Math.round(Math.min(w, h) * (wide ? 0.042 : 0.030)));
      const text = wide ? lines[idx] : (idx === 0 ? "短句贴宽暗底条" : "长句自适应延展稳托白字");
      ctx.font = `700 ${subFs}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      const tw = ctx.measureText(text).width;
      const padX = Math.round(subFs * 0.72);
      const padY = Math.round(subFs * 0.42);
      const bw = tw + padX * 2;
      const bh = subFs + padY * 2;
      const bx = (w - bw) / 2;
      const by = (wide ? h * 0.78 : h * 0.72) - bh / 2;

      ctx.fillStyle = `rgba(10,14,22,${0.74 * boxAlpha})`;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 6);
      ctx.fill();

      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, w / 2, by + bh / 2 + 1);

      // Readout
      ctx.fillStyle = "#0F172A";
      ctx.font = `700 ${Math.max(10, Math.round(fs * 0.88))}px monospace`;
      ctx.fillText(`FIT-CONTENT WIDTH: ${Math.round(bw)}PX  ·  OPACITY: ${Math.round(74 * boxAlpha)}%`, w / 2, by + bh + 22);
    }

    draw(0);
    return { seek: draw };
  }
});
