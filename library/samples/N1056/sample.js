AVSLook.sample("N1056", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function drawWordmark(cx, cy, scale, fg, accent) {
      // Custom geometric beveled wordmark "KINETA"
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      const letters = "KINETA";
      ctx.font = '900 72px "Helvetica Neue", Arial, sans-serif';
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      const spacing = 58;
      const startX = -((letters.length - 1) * spacing) / 2;
      for (let i = 0; i < letters.length; i++) {
        const lx = startX + i * spacing;
        ctx.fillStyle = fg;
        ctx.fillText(letters[i], lx, 0);
      }
      // Signature bespoke bevel notch + crossbar accent on K and A
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(startX + 12, -26);
      ctx.lineTo(startX + 26, -26);
      ctx.lineTo(startX + 18, -12);
      ctx.lineTo(startX + 4, -12);
      ctx.closePath();
      ctx.fill();

      const lastX = startX + 5 * spacing;
      ctx.fillRect(lastX - 16, 4, 32, 7);
      ctx.restore();
    }

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const clearAmt = AVSLook.ease.io(AVSLook.seg(p, 0.15, 0.42));
      const invertAmt = AVSLook.ease.io(AVSLook.seg(p, 0.52, 0.72));

      const darkBg = invertAmt > 0.5;
      ctx.fillStyle = darkBg ? "#111318" : "#F8F7F4";
      ctx.fillRect(0, 0, w, h);

      const fg = darkBg ? "#F8FAFC" : "#111318";
      const accent = darkBg ? "#38BDF8" : "#E11D48";
      const muted = darkBg ? "#94A3B8" : "#64748B";

      const scale = wide ? Math.min(w / 620, h / 340) : Math.min(w / 460, h / 560);
      const cy = h * 0.44;
      const markW = 360 * scale;
      const markH = 74 * scale;
      const unitX = 36 * scale; // 1X clearspace unit

      // Clearspace exclusion frame
      if (clearAmt > 0.01) {
        ctx.save();
        ctx.globalAlpha = clearAmt;
        const bx = w / 2 - markW / 2 - unitX;
        const by = cy - markH / 2 - unitX;
        const bw = markW + unitX * 2;
        const bh = markH + unitX * 2;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(bx, by, bw, bh);

        // Corner 1X unit squares
        ctx.fillStyle = darkBg ? "rgba(56,189,248,0.18)" : "rgba(225,29,72,0.14)";
        ctx.fillRect(bx, by, unitX, unitX);
        ctx.fillRect(bx + bw - unitX, by + bh - unitX, unitX, unitX);

        ctx.fillStyle = accent;
        ctx.font = `700 ${Math.max(11, Math.round(13 * scale))}px monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("1X", bx + unitX / 2, by + unitX / 2);
        ctx.fillText("CLEARSPACE >= 1X", w / 2, by - 14);
        ctx.restore();
      }

      drawWordmark(w / 2, cy, scale, fg, accent);

      // Bottom specimen strip: positive, mono, minimum size
      const stripY = h * 0.78;
      const boxW = Math.round(w * (wide ? 0.26 : 0.28));
      const boxH = Math.round(h * (wide ? 0.14 : 0.11));
      const gap = Math.round(w * 0.03);
      const startX = Math.round((w - (boxW * 3 + gap * 2)) / 2);

      const specs = [
        { bg: "#FFFFFF", f: "#111318", a: "#E11D48", sc: scale * 0.36, label: "正稿 PRIMARY" },
        { bg: "#111318", f: "#FFFFFF", a: "#FFFFFF", sc: scale * 0.36, label: "单色反白 MONO" },
        { bg: "#E2E8F0", f: "#111318", a: "#111318", sc: scale * 0.22, label: "最小尺寸 64PX" }
      ];
      specs.forEach((sp, i) => {
        const sx = startX + i * (boxW + gap);
        ctx.fillStyle = sp.bg;
        ctx.fillRect(sx, stripY, boxW, boxH);
        ctx.strokeStyle = muted;
        ctx.lineWidth = 1;
        ctx.strokeRect(sx, stripY, boxW, boxH);
        drawWordmark(sx + boxW / 2, stripY + boxH * 0.44, sp.sc, sp.f, sp.a);
        ctx.fillStyle = i === 1 ? "#CBD5E1" : "#475569";
        ctx.font = `700 ${Math.max(9, Math.round(Math.min(w, h) * 0.018))}px monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillText(sp.label, sx + boxW / 2, stripY + boxH - 6);
      });

      // Top bar
      ctx.fillStyle = muted;
      ctx.font = `700 ${Math.max(12, Math.round(Math.min(w, h) * 0.024))}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(darkBg ? "MODE: INVERTED DARK" : "MODE: POSITIVE LIGHT", Math.round(w * 0.05), Math.round(h * 0.06));
    }

    draw(0);
    return { seek: draw };
  }
});
