/* S102 游戏任务：深色俯视简化关卡地图上串连编号节点与路径，以高亮定位标推进、经验条增长及底部金框向导对话框完成游戏化进度引导。 */
AVSLook.sample("S102", {
  duration: 8,
  create({ root, w, h, params = {} }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const msg = String(params.headline || "已抵达第 4 站：解锁星穹工坊");

    const nodes = [
      { nx: 0.14, ny: 0.58 },
      { nx: 0.34, ny: 0.36 },
      { nx: 0.56, ny: 0.54 },
      { nx: 0.76, ny: 0.32 },
      { nx: 0.88, ny: 0.48 },
    ];

    return {
      facts: () => ({ id: "S102", nodes: nodes.length }),
      seek(t) {
        ctx.fillStyle = "#101624";
        ctx.fillRect(0, 0, w, h);

        // 俯视战术网格
        ctx.strokeStyle = "rgba(96, 130, 190, 0.1)";
        ctx.lineWidth = 1.2 * u;
        for (let x = 0; x < w; x += 56 * u) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
        for (let y = 0; y < h; y += 56 * u) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

        const prog = seg(t, 0.5, 6.2, ease.io); // 0..1 沿 4 段路径推进
        const segFloat = prog * (nodes.length - 1);
        const curSeg = Math.min(nodes.length - 2, Math.floor(segFloat));
        const localK = segFloat - curSeg;

        // 顶部经验条
        const expW = w * 0.46, expX = w * 0.06, expY = 48 * u;
        ctx.fillStyle = "#1C2740";
        ctx.beginPath(); ctx.roundRect(expX, expY, expW, 24 * u, 12 * u); ctx.fill();
        ctx.fillStyle = "#F5B82E";
        ctx.beginPath(); ctx.roundRect(expX, expY, Math.max(24 * u, expW * prog), 24 * u, 12 * u); ctx.fill();
        ctx.fillStyle = "#F8FAFC";
        ctx.font = `700 ${Math.round(22 * u)}px ui-monospace, monospace`;
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        ctx.fillText(`EXP ${Math.round(prog * 100)}%`, expX + expW + 18 * u, expY + 12 * u);

        // 路径连线
        ctx.strokeStyle = "rgba(130, 155, 200, 0.35)";
        ctx.lineWidth = 6 * u;
        ctx.setLineDash([12 * u, 10 * u]);
        ctx.beginPath();
        nodes.forEach((n, i) => { if (i === 0) ctx.moveTo(n.nx * w, n.ny * h); else ctx.lineTo(n.nx * w, n.ny * h); });
        ctx.stroke();
        ctx.setLineDash([]);

        // 已解锁高亮金线
        const markerX = lerp(nodes[curSeg].nx, nodes[curSeg + 1].nx, localK) * w;
        const markerY = lerp(nodes[curSeg].ny, nodes[curSeg + 1].ny, localK) * h;
        ctx.strokeStyle = "#F5B82E";
        ctx.lineWidth = 7 * u;
        ctx.beginPath();
        ctx.moveTo(nodes[0].nx * w, nodes[0].ny * h);
        for (let i = 1; i <= curSeg; i++) ctx.lineTo(nodes[i].nx * w, nodes[i].ny * h);
        ctx.lineTo(markerX, markerY);
        ctx.stroke();

        // 编号关卡节点
        nodes.forEach((n, i) => {
          const done = segFloat >= i - 0.05;
          ctx.fillStyle = done ? "#F5B82E" : "#1E293B";
          ctx.strokeStyle = done ? "#FFF3C4" : "#64748B";
          ctx.lineWidth = 4 * u;
          ctx.beginPath(); ctx.arc(n.nx * w, n.ny * h, 28 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = done ? "#101624" : "#CBD5E1";
          ctx.font = `800 ${Math.round(26 * u)}px -apple-system, sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(`${i + 1}`, n.nx * w, n.ny * h);
        });

        // 高亮定位标
        const pulse = 1 + 0.18 * Math.sin(t * 7);
        ctx.strokeStyle = "rgba(245, 184, 46, 0.65)";
        ctx.lineWidth = 4 * u;
        ctx.beginPath(); ctx.arc(markerX, markerY, 38 * u * pulse, 0, Math.PI * 2); ctx.stroke();

        // 底部金框向导对话框
        const boxW = w * 0.88, boxH = 148 * u, boxX = (w - boxW) * 0.5, boxY = h - boxH - 44 * u;
        ctx.fillStyle = "rgba(18, 25, 42, 0.94)";
        ctx.strokeStyle = "#EAB308";
        ctx.lineWidth = 4 * u;
        ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 16 * u); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#FACC15";
        ctx.font = `800 ${Math.round(24 * u)}px -apple-system, "PingFang SC", sans-serif`;
        ctx.textAlign = "left"; ctx.textBaseline = "top";
        ctx.fillText("向导提示 · QUEST", boxX + 30 * u, boxY + 24 * u);
        ctx.fillStyle = "#F8FAFC";
        ctx.font = `600 ${Math.round(32 * u)}px -apple-system, "PingFang SC", sans-serif`;
        ctx.fillText(msg, boxX + 30 * u, boxY + 70 * u, boxW - 60 * u);
      },
    };
  },
});
