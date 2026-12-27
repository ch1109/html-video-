AVSLook.sample("N1096", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    const rows = [
      { oldNo: "14", newNo: "14", type: "ctx", code: "export function formatPrice(val) {" },
      { oldNo: "15", newNo: "",   type: "del", code: "  return '$' + val.toFixed(1);" },
      { oldNo: "",   newNo: "15", type: "add", code: "  const n = Number(val).toFixed(2);" },
      { oldNo: "",   newNo: "16", type: "add", code: "  return `¥${n}`; // 统一两位小数" },
      { oldNo: "16", newNo: "17", type: "ctx", code: "}" }
    ];

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const highlightAmt = AVSLook.ease.out(AVSLook.seg(p, 0.12, 0.46));

      ctx.fillStyle = "#0D1117";
      ctx.fillRect(0, 0, w, h);

      const pad = Math.round(Math.min(w, h) * 0.06);
      const bw = w - pad * 2;
      const bh = h - pad * 2;

      ctx.fillStyle = "#161B22";
      ctx.fillRect(pad, pad, bw, bh);
      ctx.strokeStyle = "#30363D";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(pad, pad, bw, bh);

      const hdrH = Math.round(bh * 0.13);
      ctx.fillStyle = "#1F242C";
      ctx.fillRect(pad, pad, bw, hdrH);
      const fs = Math.max(11, Math.round(Math.min(w, h) * 0.022));
      ctx.fillStyle = "#C9D1D9";
      ctx.font = `700 ${fs}px "SF Mono", Menlo, monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("diff --git a/price.js b/price.js", pad + 16, pad + hdrH / 2);

      ctx.textAlign = "right";
      ctx.fillStyle = "#3FB950";
      ctx.fillText("+2", pad + bw - 48, pad + hdrH / 2);
      ctx.fillStyle = "#F85149";
      ctx.fillText("-1", pad + bw - 16, pad + hdrH / 2);

      const codeFs = Math.max(12, Math.round(Math.min(bw * 0.024, bh * 0.064)));
      const rowH = Math.round((bh - hdrH - 42) / rows.length);
      const g1 = pad + 42;
      const g2 = pad + 82;
      const symX = pad + 102;
      const codeX = pad + 120;

      // Subtle gutter divider
      ctx.strokeStyle = "#30363D";
      ctx.beginPath();
      ctx.moveTo(g2 + 8, pad + hdrH);
      ctx.lineTo(g2 + 8, pad + bh - 34);
      ctx.stroke();

      rows.forEach((r, i) => {
        const ry = pad + hdrH + 8 + i * rowH;
        const midY = ry + rowH / 2;

        if (r.type === "del") {
          ctx.fillStyle = `rgba(248,81,73,${0.20 * highlightAmt})`;
          ctx.fillRect(pad + 1, ry, bw - 2, rowH);
        } else if (r.type === "add") {
          ctx.fillStyle = `rgba(46,160,67,${0.22 * highlightAmt})`;
          ctx.fillRect(pad + 1, ry, bw - 2, rowH);
        }

        // Right-aligned low-contrast line numbers
        ctx.font = `500 ${Math.round(codeFs * 0.88)}px "SF Mono", Menlo, monospace`;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#6E7681";
        if (r.oldNo) ctx.fillText(r.oldNo, g1, midY);
        if (r.newNo) ctx.fillText(r.newNo, g2, midY);

        // Explicit +/- symbol for colorblind accessibility
        ctx.textAlign = "center";
        ctx.font = `800 ${codeFs}px "SF Mono", Menlo, monospace`;
        if (r.type === "del") {
          ctx.fillStyle = "#F85149";
          ctx.fillText("-", symX, midY);
        } else if (r.type === "add") {
          ctx.fillStyle = "#3FB950";
          ctx.fillText("+", symX, midY);
        }

        ctx.textAlign = "left";
        ctx.font = `500 ${codeFs}px "SF Mono", Menlo, monospace`;
        ctx.fillStyle = r.type === "ctx" ? "#8B949E" : "#F0F6FC";
        ctx.fillText(r.code, codeX, midY);
      });

      ctx.fillStyle = "#8B949E";
      ctx.font = `600 ${Math.max(10, Math.round(fs * 0.86))}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText("RIGHT-ALIGNED GUTTER  ·  +/- PREFIXES  ·  SOFT GREEN/RED TINT", pad + 16, pad + bh - 10);
    }

    draw(0);
    return { seek: draw };
  }
});
