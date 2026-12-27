/* S235 数值仪表纸：米纸仪表上，数字轮从 96.4 滚到 103.7，正号、小数点和 kPa 保持原位，下方红三角同步指向刻度。 */
AVSLook.sample("S235", {
  duration: 7,
  create({ root, w, h, params = {} }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline ?? "数值仪表纸").trim();

    return {
      facts: () => ({ id: "S235", start: 96.4, end: 103.7 }),
      seek(t) {
        // 温润米纸底
        ctx.fillStyle = "#F4EFE4";
        ctx.fillRect(0, 0, w, h);

        const k = seg(t, 0.7, 5.6, ease.io);
        const val = lerp(96.4, 103.7, k);
        const str = val.toFixed(1).padStart(5, " "); // " 96.4" .. "103.7"
        const intPart = str.slice(0, 3);
        const decPart = str.slice(4, 5);

        const cy = h * 0.44;
        const cx = w * 0.5;

        // 仪表外纸框
        const bw = Math.min(w * 0.86, 860 * u), bh = 380 * u;
        ctx.fillStyle = "#FCF9F2";
        ctx.strokeStyle = "#CFC5B4";
        ctx.lineWidth = 3 * u;
        ctx.beginPath(); ctx.roundRect(cx - bw * 0.5, cy - bh * 0.42, bw, bh, 18 * u); ctx.fill(); ctx.stroke();
        if (headline) {
          const npMaxW = bw * 0.72;
          let nfs = Math.round(24 * u);
          const nx = cx - bw * 0.5 + 34 * u;
          const ny = cy - bh * 0.42 + 34 * u;
          ctx.save();
          ctx.fillStyle = "#C9332B";
          ctx.beginPath(); ctx.arc(nx + 5 * u, ny, 5 * u, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#57534E";
          ctx.font = `700 ${nfs}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
          const nw = ctx.measureText(headline).width;
          if (nw > npMaxW && nw > 0) {
            nfs = Math.max(12, Math.floor(nfs * (npMaxW / nw)));
            ctx.font = `700 ${nfs}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
          }
          ctx.textAlign = "left"; ctx.textBaseline = "middle";
          ctx.fillText(headline, nx + 20 * u, ny + 1 * u, npMaxW);
          ctx.restore();
        }

        // 固定原位的 + 号、数字滚轮、固定小数点、固定 kPa
        const fSize = Math.round(126 * u);
        ctx.font = `900 ${fSize}px ui-monospace, "SF Mono", Menlo, monospace`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        const baseY = cy - 10 * u;

        ctx.fillStyle = "#C9332B";
        ctx.fillText("+", cx - 265 * u, baseY);

        ctx.fillStyle = "#1E1B18";
        ctx.fillText(intPart, cx - 80 * u, baseY);
        ctx.fillText(".", cx + 52 * u, baseY);
        ctx.fillText(decPart, cx + 118 * u, baseY);

        ctx.fillStyle = "#6B645A";
        ctx.font = `700 ${Math.round(48 * u)}px -apple-system, sans-serif`;
        ctx.fillText("kPa", cx + 235 * u, baseY + 26 * u);

        // 下方精细刻度尺（95..105）与同步红三角指针
        const scaleX0 = cx - bw * 0.40, scaleW = bw * 0.80, scaleY = cy + 128 * u;
        ctx.strokeStyle = "#57534E";
        ctx.lineWidth = 2.5 * u;
        ctx.beginPath(); ctx.moveTo(scaleX0, scaleY); ctx.lineTo(scaleX0 + scaleW, scaleY); ctx.stroke();
        for (let v = 95; v <= 105; v++) {
          const tx = scaleX0 + ((v - 95) / 10) * scaleW;
          const major = v % 5 === 0;
          ctx.beginPath(); ctx.moveTo(tx, scaleY); ctx.lineTo(tx, scaleY - (major ? 26 : 14) * u); ctx.stroke();
          if (major) {
            ctx.fillStyle = "#57534E";
            ctx.font = `600 ${Math.round(22 * u)}px ui-monospace, monospace`;
            ctx.fillText(`${v}`, tx, scaleY - 40 * u);
          }
        }
        const ptrX = scaleX0 + ((val - 95) / 10) * scaleW;
        ctx.fillStyle = "#DC2626";
        ctx.beginPath();
        ctx.moveTo(ptrX, scaleY + 4 * u);
        ctx.lineTo(ptrX - 18 * u, scaleY + 34 * u);
        ctx.lineTo(ptrX + 18 * u, scaleY + 34 * u);
        ctx.closePath(); ctx.fill();
      },
    };
  },
});
