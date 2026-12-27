AVSLook.sample("N1071", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const reveal = AVSLook.ease.out(AVSLook.seg(p, 0.06, 0.42));
      const tiltGuide = AVSLook.ease.io(AVSLook.seg(p, 0.48, 0.82));

      ctx.fillStyle = "#F9F8F4";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.08);
      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.024));
      const fangFont = '"STFangsong", "FangSong", "Songti SC", Georgia, serif';

      // Top museum placard line
      ctx.fillStyle = "#1F2937";
      ctx.fillRect(padX, Math.round(h * 0.12), w - padX * 2, 1);
      ctx.font = `500 ${Math.round(fs * 0.9)}px ${fangFont}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText("展品签 · 仿宋体清雅排印  FANGSONG", padX, Math.round(h * 0.11));

      // Specimen headline with generous tracking
      const headFs = Math.round(Math.min(w, h) * (wide ? 0.082 : 0.068));
      ctx.save();
      ctx.globalAlpha = reveal;
      ctx.fillStyle = "#111827";
      ctx.font = `400 ${headFs}px ${fangFont}`;
      ctx.textBaseline = "top";
      const titleChars = "清秀修长・横画微扬".split("");
      const track = headFs * 1.12;
      const startX = padX;
      const headY = Math.round(h * 0.22);
      titleChars.forEach((ch, idx) => {
        ctx.fillText(ch, startX + idx * track, headY);
      });

      // 4-degree upward stroke tilt indicator
      if (tiltGuide > 0.01) {
        ctx.save();
        ctx.strokeStyle = `rgba(37,99,235,${0.75 * tiltGuide})`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        const gx0 = startX, gx1 = startX + track * 4.5;
        const gy0 = headY + headFs * 0.56;
        ctx.beginPath();
        ctx.moveTo(gx0, gy0);
        ctx.lineTo(gx1, gy0 - Math.tan(0.07) * (gx1 - gx0));
        ctx.stroke();
        ctx.fillStyle = `rgba(37,99,235,${tiltGuide})`;
        ctx.font = `700 ${Math.max(10, Math.round(fs * 0.72))}px monospace`;
        ctx.fillText("HORIZONTAL +4° TILT · EQUAL STROKE WEIGHT", gx0, headY + headFs * 1.12);
        ctx.restore();
      }

      // Clean body specimen with 1.85 line-height
      const bodyFs = Math.max(14, Math.round(Math.min(w, h) * (wide ? 0.032 : 0.028)));
      ctx.fillStyle = "#374151";
      ctx.font = `400 ${bodyFs}px ${fangFont}`;
      const lines = [
        "横竖笔画粗细近乎均等，起笔收笔留有细微顿点，",
        "适合建筑画册、博物馆展签与克制清雅的文史摘录。",
        "忌用伪粗体或压在杂乱花底图上，须配充裕留白。"
      ];
      lines.forEach((ln, i) => {
        ctx.fillText(ln, padX, Math.round(h * 0.52) + i * Math.round(bodyFs * 1.9));
      });
      ctx.restore();
    }

    draw(0);
    return { seek: draw };
  }
});
