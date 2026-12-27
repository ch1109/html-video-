AVSLook.sample("N1094", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const rubyAmt = AVSLook.ease.out(AVSLook.seg(p, 0.16, 0.48));
      const interAmt = AVSLook.ease.out(AVSLook.seg(p, 0.50, 0.82));

      ctx.fillStyle = "#F9F6EE";
      ctx.fillRect(0, 0, w, h);

      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.023));
      ctx.fillStyle = "#78716C";
      ctx.font = `700 ${fs}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("RUBY & INTERLINEAR NOTE · 旁注注音与双行夹注", Math.round(w * 0.06), Math.round(h * 0.06));

      // Section 1: Ruby annotation above rare CJK characters (clean 50% scale)
      const mainFs = Math.round(Math.min(w, h) * (wide ? 0.088 : 0.068));
      const y1 = Math.round(h * 0.36);
      const chars = [
        { ch: "青", py: "" }, { ch: "铜", py: "" },
        { ch: "饕", py: "tāo" }, { ch: "餮", py: "tiè" },
        { ch: "纹", py: "" }, { ch: "鼎", py: "dǐng" }
      ];
      const step = mainFs * 1.18;
      const startX = w / 2 - ((chars.length - 1) * step) / 2;

      chars.forEach((item, i) => {
        const cx = startX + i * step;
        ctx.fillStyle = "#1C1917";
        ctx.font = `500 ${mainFs}px "Songti SC", "STSong", serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(item.ch, cx, y1);

        if (item.py && rubyAmt > 0.01) {
          ctx.save();
          ctx.globalAlpha = rubyAmt;
          ctx.fillStyle = "#B91C1C";
          ctx.font = `700 ${Math.max(11, Math.round(mainFs * 0.34))}px "Helvetica Neue", sans-serif`;
          ctx.fillText(item.py, cx, y1 - mainFs * 0.68 - (1 - rubyAmt) * 8);
          ctx.restore();
        }
      });

      // Section 2: Double-row interlinear note (双行夹注) inside single main line height
      const y2 = Math.round(h * 0.68);
      const bodyFs = Math.round(Math.min(w, h) * (wide ? 0.046 : 0.036));
      const leftText = "器身铸有兽面纹";
      const rightText = "，工艺精绝。";
      const noteTop = "商代晚期常见礼器纹饰";
      const noteBot = "双行夹注不撑开主行距";

      ctx.font = `500 ${bodyFs}px "Songti SC", "STSong", serif`;
      const wL = ctx.measureText(leftText).width;
      const wR = ctx.measureText(rightText).width;
      const noteFs = Math.max(10, Math.round(bodyFs * 0.46));
      ctx.font = `500 ${noteFs}px "Songti SC", "PingFang SC", sans-serif`;
      const noteW = Math.max(ctx.measureText(noteTop).width, ctx.measureText(noteBot).width) + 14;
      const totalW = wL + noteW + wR;
      const sx = (w - totalW) / 2;

      // Guide rails proving line height is preserved
      ctx.strokeStyle = "rgba(185,28,28,0.22)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(sx - 12, y2 - bodyFs * 0.56); ctx.lineTo(sx + totalW + 12, y2 - bodyFs * 0.56);
      ctx.moveTo(sx - 12, y2 + bodyFs * 0.56); ctx.lineTo(sx + totalW + 12, y2 + bodyFs * 0.56);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#1C1917";
      ctx.font = `500 ${bodyFs}px "Songti SC", "STSong", serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(leftText, sx, y2);
      ctx.fillText(rightText, sx + wL + noteW, y2);

      // Interlinear dual-row small note
      ctx.save();
      ctx.globalAlpha = interAmt;
      ctx.fillStyle = "rgba(185,28,28,0.08)";
      ctx.fillRect(sx + wL + 2, y2 - bodyFs * 0.54, noteW - 4, bodyFs * 1.08);
      ctx.fillStyle = "#7F1D1D";
      ctx.font = `500 ${noteFs}px "Songti SC", "PingFang SC", sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(noteTop, sx + wL + noteW / 2, y2 - noteFs * 0.58);
      ctx.fillText(noteBot, sx + wL + noteW / 2, y2 + noteFs * 0.58);
      ctx.restore();
    }

    draw(0);
    return { seek: draw };
  }
});
