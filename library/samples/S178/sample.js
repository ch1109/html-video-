/* S178 视觉小说：夕阳教室里紫发少女说出一句话，两条粉白选项弹到左侧，第一条被选中高亮。 */
AVSLook.sample("S178", {
  duration: 8,
  create({ root, w, h, params = {}, wide }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const line = String(params.headline || "放学后的天台风很舒服，要一起去吗？");

    return {
      facts: () => ({ id: "S178", choices: 2 }),
      seek(t) {
        // 夕阳教室暖橙渐变
        const bg = ctx.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, "#7C3AED");
        bg.addColorStop(0.45, "#F97316");
        bg.addColorStop(1, "#FDBA74");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // 教室窗框光柱
        ctx.fillStyle = "rgba(255, 245, 220, 0.18)";
        for (let i = 0; i < 3; i++) {
          ctx.fillRect(w * (0.08 + i * 0.18), h * 0.10, w * 0.13, h * 0.45);
        }

        // 紫发少女简化二次元立绘（偏右站位）
        const gx = w * (wide ? 0.68 : 0.64), gy = h * 0.56;
        ctx.fillStyle = "#5B21B6";
        ctx.beginPath(); ctx.ellipse(gx, gy - 82 * u, 92 * u, 118 * u, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#FFE4D6";
        ctx.beginPath(); ctx.arc(gx, gy - 90 * u, 60 * u, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#6D28D9";
        ctx.beginPath(); ctx.arc(gx, gy - 102 * u, 62 * u, Math.PI, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#1E293B";
        ctx.beginPath(); ctx.arc(gx - 20 * u, gy - 86 * u, 7 * u, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(gx + 20 * u, gy - 86 * u, 7 * u, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#1E3A8A";
        ctx.beginPath(); ctx.roundRect(gx - 68 * u, gy - 26 * u, 136 * u, 210 * u, 36 * u); ctx.fill();
        ctx.fillStyle = "#F43F5E";
        ctx.beginPath(); ctx.moveTo(gx, gy - 12 * u); ctx.lineTo(gx - 18 * u, gy + 24 * u); ctx.lineTo(gx + 18 * u, gy + 24 * u); ctx.closePath(); ctx.fill();

        // 左侧两条粉白选项弹出（2.6s 起弹出，4.8s 首条选中高亮）
        const choices = ["好呀，现在就出发", "先把值日做完再去"];
        const optW = (wide ? 420 : 380) * u;
        choices.forEach((txt, i) => {
          const popK = seg(t, 2.6 + i * 0.45, 3.3 + i * 0.45, ease.back);
          if (popK <= 0.01) return;
          const sel = i === 0 && t >= 4.8;
          const ox = lerp(-optW, w * 0.06, popK);
          const oy = h * 0.24 + i * 104 * u;
          ctx.fillStyle = sel ? "#F43F5E" : "rgba(255, 245, 248, 0.94)";
          ctx.strokeStyle = sel ? "#FFF1F2" : "#F472B6";
          ctx.lineWidth = 4 * u;
          ctx.beginPath(); ctx.roundRect(ox, oy, optW, 78 * u, 16 * u); ctx.fill(); ctx.stroke();
          ctx.fillStyle = sel ? "#FFFFFF" : "#831843";
          ctx.font = `700 ${Math.round(28 * u)}px -apple-system, "PingFang SC", sans-serif`;
          ctx.textAlign = "left"; ctx.textBaseline = "middle";
          ctx.fillText(txt, ox + 28 * u, oy + 39 * u);
        });

        // 底部半透明对话框逐字显现
        const bx = w * 0.05, bw = w * 0.90, bh = 185 * u, by = h - bh - 36 * u;
        ctx.fillStyle = "rgba(24, 16, 40, 0.86)";
        ctx.strokeStyle = "rgba(251, 182, 206, 0.7)";
        ctx.lineWidth = 3.5 * u;
        ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 18 * u); ctx.fill(); ctx.stroke();

        ctx.fillStyle = "#F472B6";
        ctx.font = `800 ${Math.round(26 * u)}px -apple-system, "PingFang SC", sans-serif`;
        ctx.textAlign = "left"; ctx.textBaseline = "top";
        ctx.fillText("星野 · 教室", bx + 34 * u, by + 24 * u);

        const chars = [...line];
        const shown = Math.ceil(chars.length * seg(t, 0.4, 2.3, ease.lin));
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `500 ${Math.round(34 * u)}px -apple-system, "PingFang SC", sans-serif`;
        ctx.fillText(chars.slice(0, shown).join(""), bx + 34 * u, by + 76 * u, bw - 68 * u);
      },
    };
  },
});
