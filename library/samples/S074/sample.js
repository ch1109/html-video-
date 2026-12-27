/* S074 快闪：高饱和纯色背景按均匀节拍硬切，每屏1-3字特粗标题，在整屏缩放、四行重复描边跳跃与左右半屏反色撞字三种版式间高频轮换。 */
AVSLook.sample("S074", {
  duration: 6,
  create({ root, w, h, params = {} }) {
    const { ease, lerp } = AVSLook;
    const headline = String(params.headline ?? "快闪").trim();
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const beats = [
      { mode: 0, bg: "#E11D48", fg: "#FFFFFF", text: headline, isHeadline: true },
      { mode: 1, bg: "#111827", fg: "#FACC15", text: "节奏感" },
      { mode: 2, bg: "#2563EB", fg: "#FFFFFF", text: "硬切" },
      { mode: 0, bg: "#FACC15", fg: "#111827", text: headline, isHeadline: true },
      { mode: 1, bg: "#7C3AED", fg: "#FFFFFF", text: "高饱和" },
      { mode: 2, bg: "#10B981", fg: "#0F172A", text: "撞字" },
      { mode: 0, bg: "#F97316", fg: "#FFFFFF", text: "直给" },
      { mode: 1, bg: "#0F172A", fg: "#38BDF8", text: "一秒抓人" },
    ];

    return {
      facts: () => ({ id: "S074", beats: beats.length }),
      seek(t) {
        const dur = 6 / beats.length;
        const idx = Math.min(beats.length - 1, Math.floor(t / dur));
        const local = (t - idx * dur) / dur;
        const B = beats[idx];

        ctx.fillStyle = B.bg;
        ctx.fillRect(0, 0, w, h);

        if (B.mode === 0) {
          // 整屏缩放特粗大字（主标题传入空串时隐藏不留空框）
          if (!B.text) return;
          const sc = lerp(1.38, 1.0, ease.out5(local));
          const maxW = w * 0.86;
          let fs = Math.round(240 * u);
          ctx.save();
          ctx.translate(w * 0.5, h * 0.5);
          ctx.scale(sc, sc);
          ctx.font = `900 ${fs}px "Noto Sans SC", -apple-system, "PingFang SC", sans-serif`;
          const tw = ctx.measureText(B.text).width;
          if (tw > maxW && tw > 0) {
            fs = Math.max(Math.round(48 * u), Math.floor((fs * maxW) / tw));
            ctx.font = `900 ${fs}px "Noto Sans SC", -apple-system, "PingFang SC", sans-serif`;
          }
          ctx.fillStyle = B.fg;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(B.text, 0, 0, maxW);
          ctx.restore();
        } else if (B.mode === 1) {
          // 四行重复描边跳跃
          const activeRow = Math.min(3, Math.floor(local * 4));
          const rowH = h / 4;
          ctx.font = `900 ${Math.round(146 * u)}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          for (let r = 0; r < 4; r++) {
            const ry = rowH * (r + 0.5);
            if (r === activeRow) {
              ctx.fillStyle = B.fg;
              ctx.fillText(B.text, w * 0.5, ry, w * 0.9);
            } else {
              ctx.strokeStyle = B.fg;
              ctx.lineWidth = 4 * u;
              ctx.strokeText(B.text, w * 0.5, ry, w * 0.9);
            }
          }
        } else {
          // 左右半屏反色撞字
          ctx.fillStyle = B.fg;
          ctx.fillRect(w * 0.5, 0, w * 0.5, h);
          const k = ease.out5(local);
          const chars = [...B.text];
          const leftCh = chars[0] || "撞";
          const rightCh = chars[1] || "字";
          ctx.font = `900 ${Math.round(260 * u)}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillStyle = B.fg;
          ctx.fillText(leftCh, lerp(w * 0.12, w * 0.28, k), h * 0.5);
          ctx.fillStyle = B.bg;
          ctx.fillText(rightCh, lerp(w * 0.88, w * 0.72, k), h * 0.5);
        }
      },
    };
  },
});
