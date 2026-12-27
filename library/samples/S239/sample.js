/* S239 图解代码剧场：左侧代码一行行执行，橙线牵到右侧结果；六片花瓣从灰变红黄，最终执行“显示花”时外环亮起。 */
AVSLook.sample("S239", {
  duration: 8,
  create({ root, w, h, wide }) {
    const { ease, seg } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const lines = [
      "1  花瓣列表 = 新建(6)",
      "2  循环 i = 1..3: 涂色(红)",
      "3  循环 i = 4..6: 涂色(黄)",
      "4  设置花芯(暖白)",
      "5  显示花(亮起外环)",
    ];

    return {
      facts: () => ({ id: "S239", lines: lines.length }),
      seek(t) {
        ctx.fillStyle = "#0F172A";
        ctx.fillRect(0, 0, w, h);

        const activeLine = Math.min(4, Math.floor((t / 7.2) * 5));
        const codeX = wide ? w * 0.06 : w * 0.08;
        const codeY = wide ? h * 0.22 : h * 0.08;
        const codeW = wide ? w * 0.42 : w * 0.84;
        const lineH = 68 * u;

        // 左侧代码区
        ctx.fillStyle = "#1E293B";
        ctx.beginPath(); ctx.roundRect(codeX, codeY, codeW, lineH * 5 + 36 * u, 16 * u); ctx.fill();

        lines.forEach((ln, i) => {
          const ly = codeY + 18 * u + i * lineH;
          if (i === activeLine) {
            ctx.fillStyle = "rgba(249, 115, 22, 0.22)";
            ctx.beginPath(); ctx.roundRect(codeX + 12 * u, ly + 4 * u, codeW - 24 * u, lineH - 8 * u, 10 * u); ctx.fill();
          }
          ctx.fillStyle = i === activeLine ? "#FDBA74" : "#94A3B8";
          ctx.font = `600 ${Math.round(25 * u)}px ui-monospace, "SF Mono", monospace`;
          ctx.textAlign = "left"; ctx.textBaseline = "middle";
          ctx.fillText(ln, codeX + 26 * u, ly + lineH * 0.5, codeW - 52 * u);
        });

        // 右侧/下方结果舞台
        const fx = wide ? w * 0.74 : w * 0.5;
        const fy = wide ? h * 0.50 : h * 0.72;

        // 橙色牵引线
        const fromX = wide ? codeX + codeW : codeX + codeW * 0.5;
        const fromY = wide ? codeY + 18 * u + activeLine * lineH + lineH * 0.5 : codeY + lineH * 5 + 36 * u;
        ctx.strokeStyle = "#F97316";
        ctx.lineWidth = 4 * u;
        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.quadraticCurveTo((fromX + fx) * 0.5, fromY, fx - (wide ? 140 * u : 0), fy);
        ctx.stroke();

        // 最终外环亮起（第 5 行执行）
        const ringK = seg(t, 5.7, 6.8, ease.out);
        if (ringK > 0.01) {
          ctx.strokeStyle = `rgba(250, 204, 21, ${ringK})`;
          ctx.lineWidth = 8 * u;
          ctx.beginPath(); ctx.arc(fx, fy, 148 * u * ringK, 0, Math.PI * 2); ctx.stroke();
        }

        // 六片花瓣从灰依次变红、黄
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2 - Math.PI / 2;
          let col = "#475569";
          if (i < 3 && activeLine >= 1) col = "#EF4444";
          if (i >= 3 && activeLine >= 2) col = "#FACC15";
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(fx + Math.cos(ang) * 74 * u, fy + Math.sin(ang) * 74 * u, 42 * u, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = activeLine >= 3 ? "#FFFBEB" : "#64748B";
        ctx.beginPath(); ctx.arc(fx, fy, 36 * u, 0, Math.PI * 2); ctx.fill();
      },
    };
  },
});
