/* S197 任务回执带：暖浅底横向细轨道和等距圆形阶段站点，已完成站点逐个填实打勾并连线着色，正下方槽口垂出锯齿纸质小回执。 */
AVSLook.sample("S197", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const { ease, seg } = AVSLook;
    const headline = String(params.headline ?? "任务回执带").trim();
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
      ctx.fillStyle = "rgba(255,253,249,0.82)";
      ctx.strokeStyle = "rgba(30,127,92,0.22)";
      ctx.lineWidth = Math.max(1, u * 1.2);
      ctx.beginPath(); ctx.roundRect(pad, pad, boxW, boxH, r); ctx.fill(); ctx.stroke();
      const barH = Math.round(fs * 0.86);
      ctx.fillStyle = "#1E7F5C";
      ctx.beginPath(); ctx.roundRect(pad + px, pad + (boxH - barH) * 0.5, barW, barH, barW * 0.5); ctx.fill();
      ctx.fillStyle = "#292524";
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(text, pad + px + barW + gap, pad + boxH * 0.5 + fs * 0.03, maxTextW);
      ctx.restore();
    };

    const steps = [
      { label: "立项", slip: "已确认" },
      { label: "排期", slip: "3天内" },
      { label: "交付", slip: "0报错" },
      { label: "归档", slip: "已入库" },
    ];

    return {
      facts: () => ({ id: "S197", stations: 4 }),
      seek(t) {
        ctx.fillStyle = "#F7F3EB";
        ctx.fillRect(0, 0, w, h);

        const trackY = h * 0.36;
        const leftX = w * 0.14, rightX = w * 0.86;
        const span = rightX - leftX;
        const lineProg = seg(t, 0.4, 5.8, ease.io);

        // 灰底细轨道 + 着色进度线
        ctx.strokeStyle = "#D6CFC2";
        ctx.lineWidth = 6 * u;
        ctx.beginPath(); ctx.moveTo(leftX, trackY); ctx.lineTo(rightX, trackY); ctx.stroke();
        ctx.strokeStyle = "#1E7F5C";
        ctx.beginPath(); ctx.moveTo(leftX, trackY); ctx.lineTo(leftX + span * lineProg, trackY); ctx.stroke();

        steps.forEach((st, i) => {
          const sx = leftX + (span / (steps.length - 1)) * i;
          const t0 = 0.4 + i * 1.65;
          const doneK = seg(t, t0, t0 + 0.45, ease.out);
          const slipK = seg(t, t0 + 0.35, t0 + 1.05, ease.out5);

          // 站点圆圈与打勾
          ctx.fillStyle = doneK > 0.5 ? "#1E7F5C" : "#F7F3EB";
          ctx.strokeStyle = doneK > 0.5 ? "#1E7F5C" : "#A8A29E";
          ctx.lineWidth = 5 * u;
          ctx.beginPath(); ctx.arc(sx, trackY, 26 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          if (doneK > 0.5) {
            ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 4.5 * u; ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(sx - 10 * u, trackY + 1 * u);
            ctx.lineTo(sx - 2 * u, trackY + 9 * u);
            ctx.lineTo(sx + 11 * u, trackY - 8 * u);
            ctx.stroke();
          }

          ctx.fillStyle = "#44403C";
          ctx.font = `700 ${Math.round(26 * u)}px -apple-system, "PingFang SC", sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "bottom";
          ctx.fillText(st.label, sx, trackY - 40 * u);

          // 槽口与锯齿纸质小回执
          const slotY = trackY + 54 * u;
          const rw = 128 * u, rh = 136 * u * slipK;
          ctx.fillStyle = "#78716C";
          ctx.beginPath(); ctx.roundRect(sx - rw * 0.56, slotY - 4 * u, rw * 1.12, 8 * u, 4 * u); ctx.fill();

          if (rh > 6 * u) {
            ctx.save();
            ctx.fillStyle = "#FFFDF9";
            ctx.strokeStyle = "#D6CFC2";
            ctx.lineWidth = 2 * u;
            ctx.beginPath();
            ctx.moveTo(sx - rw * 0.5, slotY);
            ctx.lineTo(sx + rw * 0.5, slotY);
            ctx.lineTo(sx + rw * 0.5, slotY + rh);
            // 底部锯齿边
            const teeth = 6;
            for (let k = teeth - 1; k >= 0; k--) {
              const xMid = sx - rw * 0.5 + ((k + 0.5) / teeth) * rw;
              const xLeft = sx - rw * 0.5 + (k / teeth) * rw;
              ctx.lineTo(xMid, slotY + rh - 10 * u);
              ctx.lineTo(xLeft, slotY + rh);
            }
            ctx.closePath(); ctx.fill(); ctx.stroke();

            if (slipK > 0.55) {
              ctx.fillStyle = "#1E7F5C";
              ctx.font = `800 ${Math.round(28 * u)}px -apple-system, "PingFang SC", sans-serif`;
              ctx.textAlign = "center"; ctx.textBaseline = "middle";
              ctx.fillText(st.slip, sx, slotY + rh * 0.48);
            }
            ctx.restore();
          }
        });
        drawBadge(headline);
      },
    };
  },
});
