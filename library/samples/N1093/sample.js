AVSLook.sample("N1093", {
  duration: 6,
  create({ root, w, h }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, null, "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function measureColHeight(cell, items, combine) {
      let acc = 0;
      items.forEach((it) => {
        if (it.num && !combine) acc += cell * 1.38;
        else acc += cell * 1.12;
      });
      return acc;
    }

    function drawVerticalCol(cx, topY, cell, items, combine) {
      let y = topY;
      items.forEach((it) => {
        if (it.num) {
          if (combine) {
            ctx.fillStyle = "rgba(217,119,6,0.16)";
            ctx.fillRect(cx - cell * 0.52, y - cell * 0.48, cell * 1.04, cell * 0.96);
            ctx.strokeStyle = "#D97706";
            ctx.lineWidth = 1.5;
            ctx.strokeRect(cx - cell * 0.52, y - cell * 0.48, cell * 1.04, cell * 0.96);
            ctx.fillStyle = "#B45309";
            ctx.font = `800 ${Math.round(cell * 0.66)}px "Helvetica Neue", sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(it.t, cx, y + 1);
            y += cell * 1.12;
          } else {
            ctx.save();
            ctx.translate(cx, y + cell * 0.14);
            ctx.rotate(Math.PI / 2);
            ctx.fillStyle = "#DC2626";
            ctx.font = `700 ${Math.round(cell * 0.78)}px "Helvetica Neue", sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(it.t, 0, 0);
            ctx.restore();
            y += cell * 1.38;
          }
        } else {
          ctx.fillStyle = "#1E293B";
          ctx.font = `500 ${Math.round(cell * 0.84)}px "Noto Sans SC", "Songti SC", serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(it.t, cx, y);
          y += cell * 1.12;
        }
      });
    }

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const activeCombine = p > 0.30;

      ctx.fillStyle = "#F7F3EA";
      ctx.fillRect(0, 0, w, h);

      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.024));
      ctx.fillStyle = "#475569";
      ctx.font = `700 ${fs}px "Noto Sans SC", monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("TATE-CHU-YOKO · 竖排纵中横短数字排布", Math.round(w * 0.06), Math.round(h * 0.055));

      const colItems = [
        { t: "秋" }, { t: "季" }, { t: "特" }, { t: "展" },
        { t: "10", num: true }, { t: "月" }, { t: "24", num: true }, { t: "日" }
      ];
      // Guaranteed bottom margin >= 8% of height
      const availH = h * 0.70;
      const cell = Math.max(18, Math.round(Math.min(w * 0.075, availH / 10.6)));
      const boxTop = Math.round(h * 0.19);
      const boxH = Math.round(Math.max(measureColHeight(cell, colItems, false), measureColHeight(cell, colItems, true)) + cell * 0.8);
      const topY = boxTop + Math.round(cell * 0.85);

      const lx = w * 0.34;
      const rx = w * 0.66;

      ctx.strokeStyle = "rgba(15,23,42,0.18)";
      ctx.lineWidth = 1.5;
      [lx, rx].forEach((x) => {
        ctx.strokeRect(x - cell * 0.68, boxTop, cell * 1.36, boxH);
      });

      drawVerticalCol(lx, topY, cell, colItems, false);
      drawVerticalCol(rx, topY, cell, colItems, activeCombine);

      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.font = `700 ${Math.max(12, Math.round(fs * 0.92))}px "Noto Sans SC", sans-serif`;
      ctx.fillStyle = "#DC2626";
      ctx.fillText("常规侧转 90°（歪头读）", lx, boxTop - 10);
      ctx.fillStyle = activeCombine ? "#B45309" : "#64748B";
      ctx.fillText(activeCombine ? "纵中横嵌格（直读不鼓包）" : "切换中...", rx, boxTop - 10);
    }

    draw(0);
    return { duration: 6, seek: draw };
  }
});
