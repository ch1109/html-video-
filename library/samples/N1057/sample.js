AVSLook.sample("N1057", {
  duration: 6,
  create({ root, w, h, wide }) {
    const cvs = AVSLook.el(root, { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }, "", "canvas");
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext("2d");

    const slides = [
      {
        sec: "01 / 营收结构",
        head: "第四季度订阅收入同比增长 28.4%，企业大客续约率创新高",
        kpis: [["¥4.82亿", "季度总营收", "+28.4%"], ["118.6%", "净留存率 NDR", "+4.2pt"], ["64.2%", "综合毛利率", "+1.8pt"]],
        bars: [42, 54, 61, 74, 88],
        page: "04 / 24"
      },
      {
        sec: "02 / 交付效率",
        head: "自动化流水线将单项目平均交付周期压缩至 11.2 天",
        kpis: [["11.2天", "平均交付周期", "-31.0%"], ["98.4%", "首检一次通过", "+5.6pt"], ["¥1,420", "单包制作成本", "-19.5%"]],
        bars: [86, 72, 63, 49, 38],
        page: "05 / 24"
      },
      {
        sec: "03 / 区域扩张",
        head: "华东与华南核心城市群贡献全年 71% 新增合同额",
        kpis: [["71.0%", "核心区占比", "+6.1pt"], ["142家", "新增签约客户", "+34家"], ["2.9倍", "线索转化 ROI", "+0.6x"]],
        bars: [35, 48, 66, 79, 92],
        page: "06 / 24"
      }
    ];

    function draw(t) {
      const p = AVSLook.clamp(t / 6, 0, 1);
      const idx = Math.min(2, Math.floor(p * 3));
      const localP = (p * 3) % 1;
      const enter = AVSLook.ease.out(AVSLook.seg(localP, 0, 0.25));
      const s = slides[idx];

      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(0, 0, w, h);

      const padX = Math.round(w * 0.055);
      const headerH = Math.round(h * 0.085);
      const footerH = Math.round(h * 0.075);

      // LOCKED Header brand band
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(0, 0, w, headerH);
      ctx.fillStyle = "#38BDF8";
      ctx.fillRect(0, headerH - 3, w, 3);

      const hfs = Math.max(11, Math.round(Math.min(w, h) * 0.022));
      ctx.fillStyle = "#F8FAFC";
      ctx.font = `700 ${hfs}px "PingFang SC", sans-serif`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillText("NORTHSTAR CORP  |  Q4 EXECUTIVE BRIEF", padX, headerH / 2);
      ctx.fillStyle = "#38BDF8";
      ctx.textAlign = "right";
      ctx.fillText(s.sec, w - padX, headerH / 2);

      // LOCKED Main title baseline
      const titleY = headerH + Math.round(h * 0.055);
      const tfs = Math.max(15, Math.round(Math.min(w, h) * (wide ? 0.036 : 0.032)));
      ctx.fillStyle = "#0F172A";
      ctx.font = `800 ${tfs}px "PingFang SC", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.save();
      ctx.globalAlpha = enter;
      ctx.fillText(s.head, padX, titleY);
      ctx.restore();

      // Master baseline hairline
      const ruleY = titleY + Math.round(tfs * 1.55);
      ctx.fillStyle = "#CBD5E1";
      ctx.fillRect(padX, ruleY, w - padX * 2, 1.5);

      // LOCKED KPI slots (3 cards)
      const kpiY = ruleY + Math.round(h * 0.035);
      const kpiH = Math.round(h * (wide ? 0.22 : 0.16));
      const gap = Math.round(w * 0.022);
      const kpiW = Math.round((w - padX * 2 - gap * 2) / 3);

      s.kpis.forEach((k, i) => {
        const kx = padX + i * (kpiW + gap);
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(kx, kpiY, kpiW, kpiH);
        ctx.strokeStyle = "#E2E8F0";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(kx, kpiY, kpiW, kpiH);
        ctx.fillStyle = "#2563EB";
        ctx.fillRect(kx, kpiY, 4, kpiH);

        ctx.save();
        ctx.globalAlpha = enter;
        ctx.fillStyle = "#64748B";
        ctx.font = `600 ${Math.max(10, Math.round(hfs * 0.85))}px "PingFang SC", sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(k[1], kx + 14, kpiY + 12);

        ctx.fillStyle = "#0F172A";
        ctx.font = `800 ${Math.max(16, Math.round(Math.min(kpiW * 0.19, kpiH * 0.34)))}px "SF Mono", Menlo, sans-serif`;
        ctx.fillText(k[0], kx + 14, kpiY + Math.round(kpiH * 0.38));

        ctx.fillStyle = k[2].startsWith("-") ? "#0D9488" : "#2563EB";
        ctx.font = `700 ${Math.max(10, Math.round(hfs * 0.85))}px monospace`;
        ctx.fillText(k[2], kx + 14, kpiY + kpiH - Math.round(hfs * 1.45));
        ctx.restore();
      });

      // LOCKED Chart slot
      const chY = kpiY + kpiH + Math.round(h * 0.035);
      const chH = h - footerH - chY - Math.round(h * 0.03);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(padX, chY, w - padX * 2, chH);
      ctx.strokeStyle = "#E2E8F0";
      ctx.strokeRect(padX, chY, w - padX * 2, chH);

      const barAreaW = w - padX * 2 - 60;
      const bw = Math.round(barAreaW / 7);
      const bGap = Math.round((barAreaW - bw * 5) / 4);
      s.bars.forEach((v, i) => {
        const bh = Math.round((chH - 44) * (v / 100) * enter);
        const bx = padX + 30 + i * (bw + bGap);
        const by = chY + chH - 24 - bh;
        ctx.fillStyle = i === 4 ? "#2563EB" : "#94A3B8";
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = "#475569";
        ctx.font = `600 ${Math.max(9, Math.round(hfs * 0.78))}px monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(`M${i + 1}`, bx + bw / 2, chY + chH - 18);
      });

      // LOCKED Footer anchor
      const fy = h - footerH;
      ctx.fillStyle = "#E2E8F0";
      ctx.fillRect(padX, fy, w - padX * 2, 1);
      ctx.fillStyle = "#64748B";
      ctx.font = `600 ${Math.max(10, Math.round(hfs * 0.82))}px monospace`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillText("SOURCE: INTERNAL BI WAREHOUSE · MASTER LOCKED", padX, fy + footerH / 2);
      ctx.textAlign = "right";
      ctx.fillText(`PAGE ${s.page}`, w - padX, fy + footerH / 2);
    }

    draw(0);
    return { seek: draw };
  }
});
