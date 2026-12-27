AVSLook.sample("N1065", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    function drawArrowPath(pts, prog, color) {
      if (prog <= 0.01) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const segs = pts.length - 1;
      const total = prog * segs;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 0; i < segs; i++) {
        const sp = AVSLook.clamp(total - i, 0, 1);
        if (sp <= 0) break;
        const nx = AVSLook.lerp(pts[i][0], pts[i + 1][0], sp);
        const ny = AVSLook.lerp(pts[i][1], pts[i + 1][1], sp);
        ctx.lineTo(nx, ny);
      }
      ctx.stroke();

      // Anchor nodes
      pts.forEach((pt, idx) => {
        if (total >= idx - 0.05) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#FFFFFF";
          ctx.font = "800 11px monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(idx + 1), pt[0], pt[1]);
        }
      });
      ctx.restore();
    }

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const isF = p >= 0.5;
      const localP = isF ? (p - 0.5) * 2 : p * 2;
      const pathProg = AVSLook.ease.io(AVSLook.seg(localP, 0.08, 0.85));

      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.06);
      const padY = Math.round(h * 0.07);
      const fs = Math.max(12, Math.round(Math.min(w, h) * 0.026));

      // Mode title
      ctx.fillStyle = "#0F172A";
      ctx.font = `800 ${fs}px "PingFang SC", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(isF ? "F形扫读 · 多字资讯列表（重点前置左沿）" : "Z形扫读 · 少字落地首屏（四拐点引导）", padX, padY);

      const boxX = padX, boxY = Math.round(h * 0.16), boxW = w - padX * 2, boxH = Math.round(h * 0.74);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeStyle = "#CBD5E1";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(boxX, boxY, boxW, boxH);

      if (!isF) {
        // Z-pattern wireframe
        const p1 = [boxX + boxW * 0.12, boxY + boxH * 0.14];
        const p2 = [boxX + boxW * 0.86, boxY + boxH * 0.14];
        const p3 = [boxX + boxW * 0.16, boxY + boxH * 0.82];
        const p4 = [boxX + boxW * 0.82, boxY + boxH * 0.82];

        // Brand mark TL, Nav CTA TR, Hero Center, Summary BL, Primary CTA BR
        ctx.fillStyle = "#0F172A";
        ctx.fillRect(p1[0] - 32, p1[1] - 12, 86, 24);
        ctx.fillStyle = "#E2E8F0";
        ctx.fillRect(p2[0] - 52, p2[1] - 12, 86, 24);

        ctx.fillStyle = "#EFF6FF";
        ctx.fillRect(boxX + boxW * 0.14, boxY + boxH * 0.28, boxW * 0.72, boxH * 0.36);
        ctx.fillStyle = "#1E3A8A";
        ctx.font = `800 ${Math.round(fs * 1.1)}px "PingFang SC", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("核心主视觉与单句价值主张", boxX + boxW * 0.5, boxY + boxH * 0.46);

        ctx.fillStyle = "#94A3B8";
        ctx.fillRect(p3[0] - 28, p3[1] - 10, boxW * 0.34, 20);
        ctx.fillStyle = "#2563EB";
        ctx.fillRect(p4[0] - 58, p4[1] - 18, 116, 36);
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `700 ${Math.round(fs * 0.78)}px "PingFang SC", sans-serif`;
        ctx.fillText("立即体验 ->", p4[0], p4[1]);

        drawArrowPath([p1, p2, p3, p4], pathProg, "#E11D48");
      } else {
        // F-pattern wireframe
        const rows = [
          { kw: "核心结论：", rest: "第一横条全宽扫读，承载页面主标题与最重要事实" },
          { kw: "关键数据：", rest: "第二横条缩短扫读，快速核验支撑数字与时间" },
          { kw: "01 规范", rest: "随后视线紧贴左侧垂直下滑，仅抓取每行前 4 字" },
          { kw: "02 校验", rest: "次要说明退居右侧，避免干扰左沿快速筛选" },
          { kw: "03 交付", rest: "前置动词与数字让多字列表在 3 秒内完成定位" }
        ];
        const rh = (boxH - 40) / rows.length;
        rows.forEach((r, i) => {
          const ry = boxY + 22 + i * rh;
          ctx.fillStyle = i < 2 ? "#EFF6FF" : "#F8FAFC";
          ctx.fillRect(boxX + 22, ry, boxW - 44, rh - 10);
          ctx.fillStyle = "#0F172A";
          ctx.font = `800 ${Math.round(fs * 0.85)}px "PingFang SC", sans-serif`;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(r.kw, boxX + 36, ry + (rh - 10) / 2);
          ctx.fillStyle = "#64748B";
          ctx.font = `500 ${Math.max(10, Math.round(fs * 0.7))}px "PingFang SC", sans-serif`;
          ctx.fillText(r.rest.slice(0, wide ? 28 : 14), boxX + 36 + Math.round(fs * 4.5), ry + (rh - 10) / 2);
        });

        // F path strokes
        const lx = boxX + 42;
        const y1 = boxY + 22 + (rh - 10) / 2;
        const y2 = boxY + 22 + rh + (rh - 10) / 2;
        const yBot = boxY + 22 + 4 * rh + (rh - 10) / 2;
        drawArrowPath([[lx, y1], [boxX + boxW - 44, y1]], AVSLook.seg(pathProg, 0, 0.35), "#2563EB");
        drawArrowPath([[lx, y2], [boxX + boxW * 0.65, y2]], AVSLook.seg(pathProg, 0.35, 0.65), "#2563EB");
        drawArrowPath([[lx, y1], [lx, yBot]], AVSLook.seg(pathProg, 0.65, 1), "#2563EB");
      }
    }

    draw(0);
    return { seek: draw };
  }
});
