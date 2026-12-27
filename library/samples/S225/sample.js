/* S225 桌面机械偶：纸板小人转头看向右边照片，抬起带金属铆钉的手臂指过去，“目的地”照片随后出现红框。 */
AVSLook.sample("S225", {
  duration: 7,
  create({ root, w, h, params = {}, wide }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline ?? "桌面机械偶").trim();

    return {
      facts: () => ({ id: "S225", rivetJoints: 2 }),
      seek(t) {
        ctx.fillStyle = "#E9DFCF";
        ctx.fillRect(0, 0, w, h);
        // 桌面木边
        ctx.fillStyle = "#CBB597";
        ctx.fillRect(0, h * 0.76, w, h * 0.24);

        const headK = seg(t, 0.7, 1.8, ease.io);
        const armK = seg(t, 1.9, 3.3, ease.out5);
        const boxK = seg(t, 3.6, 4.6, ease.out);

        // 左侧纸板小人
        const px = wide ? w * 0.30 : w * 0.28;
        const py = h * 0.76;
        ctx.fillStyle = "#C69C6D"; ctx.strokeStyle = "#7D5A36"; ctx.lineWidth = 4 * u;
        ctx.beginPath(); ctx.roundRect(px - 56 * u, py - 180 * u, 112 * u, 180 * u, 12 * u); ctx.fill(); ctx.stroke();

        // 转头看向右侧
        ctx.save();
        ctx.translate(px, py - 240 * u);
        ctx.fillStyle = "#D4AD80";
        ctx.beginPath(); ctx.roundRect(-48 * u, -48 * u, 96 * u, 96 * u, 16 * u); ctx.fill(); ctx.stroke();
        const eyeShift = headK * 18 * u;
        ctx.fillStyle = "#1E1B18";
        ctx.beginPath(); ctx.arc(-14 * u + eyeShift, -6 * u, 7 * u, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(16 * u + eyeShift, -6 * u, 7 * u, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        // 带金属铆钉的抬起手臂
        ctx.save();
        ctx.translate(px + 42 * u, py - 138 * u);
        ctx.rotate(lerp(1.15, -0.18, armK));
        ctx.fillStyle = "#C69C6D";
        ctx.beginPath(); ctx.roundRect(-12 * u, -14 * u, 155 * u, 28 * u, 10 * u); ctx.fill(); ctx.stroke();
        // 金属铆钉
        ctx.fillStyle = "#CBD5E1"; ctx.strokeStyle = "#475569"; ctx.lineWidth = 3 * u;
        ctx.beginPath(); ctx.arc(0, 0, 9 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(72 * u, 0, 7 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();

        // 右侧“目的地”照片卡片与随后亮起的红框
        const cx = wide ? w * 0.68 : w * 0.66;
        const cy = h * 0.48;
        const cw = 260 * u, ch = 220 * u;
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath(); ctx.roundRect(cx - cw * 0.5, cy - ch * 0.5, cw, ch, 10 * u); ctx.fill();
        ctx.fillStyle = "#60A5FA";
        ctx.fillRect(cx - cw * 0.42, cy - ch * 0.42, cw * 0.84, ch * 0.62);
        if (headline) {
          const capMaxW = cw * 0.84;
          let cfs = Math.round(28 * u);
          ctx.fillStyle = "#1E293B";
          ctx.font = `700 ${cfs}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
          const capW = ctx.measureText(headline).width;
          if (capW > capMaxW && capW > 0) {
            cfs = Math.max(12, Math.floor(cfs * (capMaxW / capW)));
            ctx.font = `700 ${cfs}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
          }
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(headline, cx, cy + ch * 0.34, capMaxW);
        }

        if (boxK > 0.01) {
          ctx.save();
          ctx.globalAlpha = boxK;
          ctx.strokeStyle = "#DC2626";
          ctx.lineWidth = 8 * u;
          ctx.strokeRect(cx - cw * 0.54, cy - ch * 0.54, cw * 1.08, ch * 1.08);
          ctx.restore();
        }
      },
    };
  },
});
