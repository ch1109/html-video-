/* S097 童话绘本：温润木桌衬托下的居中翻页硬壳跨页绘本，左右页通过中缝翻折实现昼夜切换，配以圆柔手写字。 */
AVSLook.sample("S097", {
  duration: 8,
  create({ root, w, h, params = {}, wide }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline || "星光落进森林屋");

    const drawPageArt = (x, y, pw, ph, night) => {
      ctx.save();
      ctx.beginPath(); ctx.rect(x, y, pw, ph); ctx.clip();
      ctx.fillStyle = night ? "#1F2A48" : "#CFE8F7";
      ctx.fillRect(x, y, pw, ph);
      ctx.fillStyle = night ? "#FDE68A" : "#F59E0B";
      ctx.beginPath(); ctx.arc(x + pw * 0.65, y + ph * 0.28, pw * 0.14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = night ? "#2B4C3F" : "#7FB685";
      ctx.beginPath(); ctx.ellipse(x + pw * 0.5, y + ph * 0.92, pw * 0.7, ph * 0.28, 0, 0, Math.PI * 2); ctx.fill();
      // 小木屋
      ctx.fillStyle = night ? "#7C5236" : "#C48A5A";
      ctx.fillRect(x + pw * 0.34, y + ph * 0.58, pw * 0.32, ph * 0.22);
      ctx.fillStyle = night ? "#9E3B33" : "#D95D4E";
      ctx.beginPath();
      ctx.moveTo(x + pw * 0.28, y + ph * 0.58);
      ctx.lineTo(x + pw * 0.5, y + ph * 0.42);
      ctx.lineTo(x + pw * 0.72, y + ph * 0.58);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = night ? "#FFE58F" : "#FFF8E7";
      ctx.fillRect(x + pw * 0.45, y + ph * 0.65, pw * 0.1, ph * 0.08);
      ctx.restore();
    };

    return {
      facts: () => ({ id: "S097", mode: "book-flip" }),
      seek(t) {
        // 温润木桌
        const wood = ctx.createLinearGradient(0, 0, w, h);
        wood.addColorStop(0, "#704A30");
        wood.addColorStop(1, "#4E321E");
        ctx.fillStyle = wood;
        ctx.fillRect(0, 0, w, h);

        const bw = (wide ? w * 0.72 : w * 0.88);
        const bh = bw * 0.62;
        const bx = (w - bw) * 0.5;
        const by = (h - bh) * 0.48;
        const halfW = bw * 0.5;
        const spineX = bx + halfW;

        // 硬壳封面底托
        ctx.fillStyle = "#3E2618";
        ctx.beginPath(); ctx.roundRect(bx - 14 * u, by - 10 * u, bw + 28 * u, bh + 24 * u, 14 * u); ctx.fill();

        // 静态左页（白昼）与右页（夜晚）
        ctx.fillStyle = "#FCF7EC";
        ctx.fillRect(bx, by, halfW, bh);
        ctx.fillRect(spineX, by, halfW, bh);
        const pad = 26 * u;
        drawPageArt(bx + pad, by + pad, halfW - pad * 1.6, bh - pad * 2.8, false);
        drawPageArt(spineX + pad * 0.6, by + pad, halfW - pad * 1.6, bh - pad * 2.8, true);

        // 中缝翻页动画（2.0..5.0 从右向左翻过中缝）
        const flipK = seg(t, 2.0, 5.2, ease.io);
        const cosA = Math.cos(flipK * Math.PI);
        if (flipK > 0.01 && flipK < 0.99) {
          ctx.save();
          ctx.translate(spineX, by);
          ctx.scale(Math.abs(cosA), 1);
          const onRight = cosA >= 0;
          const px = onRight ? 0 : -halfW;
          ctx.fillStyle = onRight ? "#FAF4E6" : "#F3EBD8";
          ctx.fillRect(px, 0, halfW, bh);
          drawPageArt(px + pad * 0.6, pad, halfW - pad * 1.6, bh - pad * 2.8, !onRight);
          ctx.restore();
        }

        // 书脊阴影
        const sp = ctx.createLinearGradient(spineX - 24 * u, 0, spineX + 24 * u, 0);
        sp.addColorStop(0, "rgba(40,20,10,0)");
        sp.addColorStop(0.5, "rgba(40,20,10,0.3)");
        sp.addColorStop(1, "rgba(40,20,10,0)");
        ctx.fillStyle = sp;
        ctx.fillRect(spineX - 24 * u, by, 48 * u, bh);

        // 底部手写暖心短句
        ctx.fillStyle = "#FFF5E4";
        ctx.font = `600 ${Math.round(38 * u)}px "Kaiti SC", "STKaiti", -apple-system, "PingFang SC", serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(flipK < 0.5 ? "白昼穿过山谷" : headline, w * 0.5, by + bh + 66 * u);
      },
    };
  },
});
