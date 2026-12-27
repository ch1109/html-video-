/* S081 竖屏种草：柔和浅米粉底上并排浮出三张纯白圆角推荐卡，居中主卡明显放大并按图、名、五星逐亮、标签与红心顺序展示，两秒后整卡滑出换下一件。 */
AVSLook.sample("S081", {
  duration: 8,
  create({ root, w, h, params = {}, wide }) {
    const { ease, seg, lerp } = AVSLook;
    const headline = String(params.headline ?? "竖屏种草").trim();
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
      const r = Math.round(Math.min(boxH * 0.28, 10 * u));
      ctx.fillStyle = "rgba(255,255,255,0.78)";
      ctx.strokeStyle = "rgba(225,29,72,0.18)";
      ctx.lineWidth = Math.max(1, u * 1.2);
      ctx.beginPath(); ctx.roundRect(pad, pad, boxW, boxH, r); ctx.fill(); ctx.stroke();
      const barH = Math.round(fs * 0.86);
      ctx.fillStyle = "#E11D48";
      ctx.beginPath(); ctx.roundRect(pad + px, pad + (boxH - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
      ctx.fillStyle = "#3F2E32";
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(text, pad + px + barW + gap, pad + boxH * 0.5 + fs * 0.03, maxTextW);
      ctx.restore();
    };

    const items = [
      { name: "轻雾润唇膏", tag: "日常通勤", col: "#F9A8D4" },
      { name: "白茶香氛护手霜", tag: "清爽不黏", col: "#A7F3D0" },
      { name: "柔光便携折镜", tag: "随身补妆", col: "#FDE68A" },
    ];

    const drawCard = (cx, cy, cw, ch, item, isMain, localT) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.shadowColor = "rgba(180, 120, 130, 0.18)";
      ctx.shadowBlur = 24 * u;
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath(); ctx.roundRect(-cw * 0.5, -ch * 0.5, cw, ch, 24 * u); ctx.fill();
      ctx.shadowBlur = 0;

      // 1. 产品图块
      const imgK = isMain ? seg(localT, 0.0, 0.35, ease.out) : 1;
      ctx.globalAlpha = imgK;
      ctx.fillStyle = item.col;
      ctx.beginPath(); ctx.roundRect(-cw * 0.42, -ch * 0.43, cw * 0.84, ch * 0.46, 16 * u); ctx.fill();

      // 2. 名称
      const nameK = isMain ? seg(localT, 0.25, 0.55, ease.out) : 1;
      ctx.globalAlpha = nameK;
      ctx.fillStyle = "#3F2E32";
      ctx.font = `800 ${Math.round(cw * 0.105)}px -apple-system, "PingFang SC", sans-serif`;
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText(item.name, -cw * 0.40, ch * 0.08);

      // 3. 五星逐亮
      const starY = ch * 0.21;
      for (let s = 0; s < 5; s++) {
        const lit = !isMain || localT >= 0.55 + s * 0.14;
        ctx.fillStyle = lit ? "#F59E0B" : "#E5E7EB";
        ctx.font = `700 ${Math.round(cw * 0.085)}px -apple-system, sans-serif`;
        ctx.fillText("★", -cw * 0.40 + s * cw * 0.11, starY);
      }

      // 4. 标签与红心
      const tagK = isMain ? seg(localT, 1.25, 1.55, ease.back) : 1;
      ctx.globalAlpha = tagK;
      ctx.fillStyle = "#FFF1F2";
      ctx.beginPath(); ctx.roundRect(-cw * 0.40, ch * 0.33, cw * 0.46, ch * 0.10, 10 * u); ctx.fill();
      ctx.fillStyle = "#E11D48";
      ctx.font = `700 ${Math.round(cw * 0.068)}px -apple-system, "PingFang SC", sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(item.tag, -cw * 0.17, ch * 0.38);

      ctx.fillStyle = "#F43F5E";
      ctx.font = `700 ${Math.round(cw * 0.12)}px -apple-system, sans-serif`;
      ctx.fillText("♥", cw * 0.32, ch * 0.38);
      ctx.restore();
    };

    return {
      facts: () => ({ id: "S081", cards: 3 }),
      seek(t) {
        ctx.fillStyle = "#FDF2F4";
        ctx.fillRect(0, 0, w, h);

        const cycle = Math.floor(t / 2.6);
        const localT = t % 2.6;
        const slideK = seg(localT, 2.0, 2.6, ease.io);
        const mainW = (wide ? 380 : 480) * u;
        const mainH = mainW * 1.32;
        const sideW = mainW * 0.72, sideH = mainH * 0.72;
        const stepX = mainW * 0.96;

        [-1, 1, 0].forEach((slot) => {
          const idx = (cycle + slot + 3) % 3;
          const isMain = slot === 0;
          const x = w * 0.5 + (slot - slideK) * stepX;
          drawCard(x, h * 0.5, isMain ? lerp(mainW, sideW, slideK) : sideW, isMain ? lerp(mainH, sideH, slideK) : sideH, items[idx], isMain, localT);
        });
        drawBadge(headline);
      },
    };
  },
});
