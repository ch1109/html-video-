/* S066 数学演示：深靛黑底色与固定灰细坐标系中，利萨如/正弦曲线按参数平滑变形，并同步高亮公式对应符号。 */
AVSLook.sample("S066", {
  duration: 8,
  create({ root, w, h, params = {}, wide }) {
    const { clamp, lerp, ease, seg } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline || "参数方程联动");
    const sub = String(params.sub || "曲线随 ω 与 φ 平滑变形并同步高亮公式项");

    const drawGrid = (gx, gy, gw, gh, alpha) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      const step = Math.round(Math.min(gw, gh) / 8);
      ctx.strokeStyle = "rgba(130, 148, 185, 0.16)";
      ctx.lineWidth = Math.max(1, 1.2 * u);
      const cx = gx + gw * 0.5;
      const cy = gy + gh * 0.5;
      for (let dx = -gw * 0.5; dx <= gw * 0.5; dx += step) {
        ctx.beginPath();
        ctx.moveTo(cx + dx, gy);
        ctx.lineTo(cx + dx, gy + gh);
        ctx.stroke();
      }
      for (let dy = -gh * 0.5; dy <= gh * 0.5; dy += step) {
        ctx.beginPath();
        ctx.moveTo(gx, cy + dy);
        ctx.lineTo(gx + gw, cy + dy);
        ctx.stroke();
      }
      // 主坐标轴
      ctx.strokeStyle = "rgba(176, 194, 228, 0.52)";
      ctx.lineWidth = Math.max(1.5, 2.2 * u);
      ctx.beginPath();
      ctx.moveTo(gx, cy);
      ctx.lineTo(gx + gw, cy);
      ctx.moveTo(cx, gy);
      ctx.lineTo(cx, gy + gh);
      ctx.stroke();
      // 坐标箭头与刻度标签
      ctx.fillStyle = "rgba(176, 194, 228, 0.7)";
      ctx.font = `600 ${Math.round(22 * u)}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillText("x", gx + gw - 8 * u, cy - 8 * u);
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("y", cx + 10 * u, gy + 8 * u);
      ctx.restore();
    };

    return {
      facts: () => ({ id: "S066", wide }),
      seek(t) {
        ctx.clearRect(0, 0, w, h);
        // 深靛黑底色
        const bg = ctx.createRadialGradient(w * 0.35, h * 0.45, 20 * u, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
        bg.addColorStop(0, "#151b33");
        bg.addColorStop(1, "#090c18");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        const pad = 64 * u;
        const headerH = 110 * u;
        const graphRect = wide
          ? { x: pad, y: pad + headerH, w: w * 0.56 - pad * 1.2, h: h - pad * 2 - headerH }
          : { x: pad, y: pad + headerH, w: w - pad * 2, h: (h - pad * 2 - headerH) * 0.54 };
        const panelRect = wide
          ? { x: graphRect.x + graphRect.w + 40 * u, y: graphRect.y, w: w - (graphRect.x + graphRect.w + 40 * u) - pad, h: graphRect.h }
          : { x: pad, y: graphRect.y + graphRect.h + 36 * u, w: w - pad * 2, h: h - (graphRect.y + graphRect.h + 36 * u) - pad };

        // 顶部标题
        const intro = seg(t, 0, 0.7, ease.out);
        ctx.save();
        ctx.globalAlpha = intro;
        ctx.fillStyle = "#F2F5FF";
        ctx.font = `800 ${Math.round(44 * u)}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(headline, pad, pad - 6 * u);
        ctx.fillStyle = "#8B9BC2";
        ctx.font = `500 ${Math.round(24 * u)}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
        ctx.fillText(sub, pad, pad + 52 * u, w - pad * 2);
        ctx.restore();

        // 坐标系出现
        drawGrid(graphRect.x, graphRect.y, graphRect.w, graphRect.h, seg(t, 0.1, 0.9, ease.out));

        // 参数随时间分三段变化：A（振幅）→ ω（频率）→ φ（相位）
        const kA = seg(t, 1.0, 2.8, ease.io);
        const kW = seg(t, 3.0, 5.2, ease.io);
        const kP = seg(t, 5.4, 7.6, ease.io);
        const A = lerp(0.55, 0.92, kA);
        const omega = lerp(1.0, 3.0, kW);
        const phi = lerp(0.0, Math.PI * 1.5, kP);
        const activeTerm = t < 2.9 ? 0 : t < 5.3 ? 1 : 2;

        // 绘制参数曲线
        const cx = graphRect.x + graphRect.w * 0.5;
        const cy = graphRect.y + graphRect.h * 0.5;
        const rx = graphRect.w * 0.42;
        const ry = graphRect.h * 0.40;
        const drawProg = seg(t, 0.4, 1.3, ease.out);

        ctx.save();
        ctx.beginPath();
        ctx.rect(graphRect.x, graphRect.y, graphRect.w, graphRect.h);
        ctx.clip();

        // 参考淡灰虚线圆
        ctx.strokeStyle = "rgba(148, 163, 200, 0.18)";
        ctx.lineWidth = 1.5 * u;
        ctx.setLineDash([6 * u, 6 * u]);
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx * A, ry * A, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // 主曲线
        const N = 220;
        const maxI = Math.max(2, Math.floor(N * drawProg));
        ctx.lineWidth = 4.2 * u;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = "#48C9FF";
        ctx.shadowColor = "rgba(72, 201, 255, 0.55)";
        ctx.shadowBlur = 14 * u;
        ctx.beginPath();
        for (let i = 0; i <= maxI; i++) {
          const s = (i / N) * Math.PI * 2;
          const x = cx + rx * A * Math.sin(s * 1 + phi * 0.35);
          const y = cy - ry * A * Math.sin(s * omega + phi);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;

        // 运动追踪点与投影辅助线
        const theta = t * 1.45;
        const px = cx + rx * A * Math.sin(theta + phi * 0.35);
        const py = cy - ry * A * Math.sin(theta * omega + phi);
        ctx.strokeStyle = "rgba(255, 196, 86, 0.55)";
        ctx.lineWidth = 1.8 * u;
        ctx.setLineDash([5 * u, 5 * u]);
        ctx.beginPath();
        ctx.moveTo(px, cy);
        ctx.lineTo(px, py);
        ctx.lineTo(cx, py);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = "#FFC456";
        ctx.beginPath();
        ctx.arc(px, py, 8.5 * u, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(px, py, 3.5 * u, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 右侧/下方公式联动面板
        ctx.save();
        ctx.fillStyle = "rgba(20, 27, 50, 0.88)";
        ctx.strokeStyle = "rgba(120, 146, 205, 0.28)";
        ctx.lineWidth = 1.6 * u;
        const r = 18 * u;
        ctx.beginPath();
        ctx.roundRect(panelRect.x, panelRect.y, panelRect.w, panelRect.h, r);
        ctx.fill();
        ctx.stroke();

        const px0 = panelRect.x + 32 * u;
        const py0 = panelRect.y + 34 * u;
        ctx.fillStyle = "#7D91BF";
        ctx.font = `700 ${Math.round(22 * u)}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText("解析式同步映射", px0, py0);

        // 公式主体：y(s) = A · sin( ω·s + φ )
        const fSize = Math.round((wide ? 42 : 40) * u);
        const fy = py0 + 56 * u;
        const tokens = [
          { text: "y(s) = ", hi: false, color: "#D6E0F5" },
          { text: "A", hi: activeTerm === 0, color: "#FF6B8B" },
          { text: " · sin(", hi: false, color: "#D6E0F5" },
          { text: "ω", hi: activeTerm === 1, color: "#48C9FF" },
          { text: "·s + ", hi: false, color: "#D6E0F5" },
          { text: "φ", hi: activeTerm === 2, color: "#FFC456" },
          { text: ")", hi: false, color: "#D6E0F5" },
        ];
        let curX = px0;
        ctx.textBaseline = "middle";
        tokens.forEach((tk) => {
          ctx.font = `${tk.hi ? 900 : 600} ${fSize}px ui-monospace, "SF Mono", Menlo, monospace`;
          const tw = ctx.measureText(tk.text).width;
          if (tk.hi) {
            ctx.fillStyle = tk.color + "30";
            ctx.beginPath();
            ctx.roundRect(curX - 6 * u, fy - fSize * 0.68, tw + 12 * u, fSize * 1.36, 10 * u);
            ctx.fill();
            ctx.strokeStyle = tk.color;
            ctx.lineWidth = 2 * u;
            ctx.stroke();
          }
          ctx.fillStyle = tk.hi ? tk.color : "#D6E0F5";
          ctx.fillText(tk.text, curX, fy);
          curX += tw;
        });

        // 三个参数读数条
        const rows = [
          { sym: "A", name: "振幅", val: A.toFixed(2), norm: clamp((A - 0.55) / 0.37), color: "#FF6B8B", active: activeTerm === 0 },
          { sym: "ω", name: "频率", val: omega.toFixed(2), norm: clamp((omega - 1.0) / 2.0), color: "#48C9FF", active: activeTerm === 1 },
          { sym: "φ", name: "相位", val: `${Math.round((phi / Math.PI) * 180)}°`, norm: clamp(phi / (Math.PI * 1.5)), color: "#FFC456", active: activeTerm === 2 },
        ];
        const rowStart = fy + 74 * u;
        const rowGap = Math.min(84 * u, (panelRect.h - (rowStart - panelRect.y) - 24 * u) / 3);
        rows.forEach((row, i) => {
          const ry0 = rowStart + i * rowGap;
          const bw = panelRect.w - 64 * u;
          ctx.fillStyle = row.active ? row.color : "#8A9BC0";
          ctx.font = `700 ${Math.round(24 * u)}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
          ctx.textAlign = "left";
          ctx.textBaseline = "top";
          ctx.fillText(`${row.sym}  ${row.name}`, px0, ry0);
          ctx.textAlign = "right";
          ctx.font = `700 ${Math.round(24 * u)}px ui-monospace, "SF Mono", Menlo, monospace`;
          ctx.fillText(row.val, px0 + bw, ry0);

          const trackY = ry0 + 36 * u;
          ctx.fillStyle = "rgba(130, 148, 185, 0.2)";
          ctx.beginPath();
          ctx.roundRect(px0, trackY, bw, 10 * u, 5 * u);
          ctx.fill();
          ctx.fillStyle = row.color;
          ctx.beginPath();
          ctx.roundRect(px0, trackY, Math.max(12 * u, bw * row.norm), 10 * u, 5 * u);
          ctx.fill();
        });
        ctx.restore();
      },
    };
  },
});
