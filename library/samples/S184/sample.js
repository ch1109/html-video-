/* S184 窄栏校样：暖米白双栏版面上原文压成深灰横条，朱红绘制插入符与批注框，随后原文在插入点撑开空白槽位让修改批注落位变实黑大字。 */
AVSLook.sample("S184", {
  duration: 8,
  create({ root, w, h, wide }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    return {
      facts: () => ({ id: "S184", accent: "#C83228" }),
      seek(t) {
        ctx.fillStyle = "#F5EFE4";
        ctx.fillRect(0, 0, w, h);

        const pad = 74 * u;
        const gap = 52 * u;
        const colW = (w - pad * 2 - gap) * 0.5;
        const openK = seg(t, 3.2, 5.2, ease.io);
        const dropK = seg(t, 4.6, 6.2, ease.out5);
        const markK = seg(t, 0.5, 2.2, ease.out);
        const slotH = openK * 92 * u;

        // 绘制左右双栏深灰底稿横条
        for (let col = 0; col < 2; col++) {
          const cx = pad + col * (colW + gap);
          for (let row = 0; row < 11; row++) {
            const extraY = (col === 0 && row >= 4) ? slotH : 0;
            const ry = pad + 40 * u + row * 48 * u + extraY;
            if (ry > h - pad) continue;
            const rw = colW * (row % 3 === 2 ? 0.72 : 0.96);
            ctx.fillStyle = "#52525B";
            ctx.beginPath(); ctx.roundRect(cx, ry, rw, 18 * u, 4 * u); ctx.fill();
          }
        }

        // 朱红色插入符、斜引线与批注框
        const insX = pad + colW * 0.42;
        const insY = pad + 40 * u + 3.65 * 48 * u;
        const noteX = pad + colW + gap + 18 * u;
        const noteY = pad + 72 * u;
        if (markK > 0.01) {
          ctx.save();
          ctx.globalAlpha = markK;
          ctx.strokeStyle = "#C83228";
          ctx.lineWidth = 4 * u;
          // 插入符 ^
          ctx.beginPath();
          ctx.moveTo(insX - 16 * u, insY + 18 * u);
          ctx.lineTo(insX, insY - 4 * u);
          ctx.lineTo(insX + 16 * u, insY + 18 * u);
          ctx.stroke();
          // 斜引线
          ctx.beginPath(); ctx.moveTo(insX, insY - 4 * u); ctx.lineTo(noteX, noteY + 26 * u); ctx.stroke();
          // 批注框
          ctx.strokeRect(noteX, noteY, 210 * u, 56 * u);
          ctx.fillStyle = "#C83228";
          ctx.font = `700 ${Math.round(28 * u)}px -apple-system, "PingFang SC", sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText("补充：实证数据", noteX + 105 * u, noteY + 28 * u);
          ctx.restore();
        }

        // 修改批注落位撑开槽位变实黑大字
        if (dropK > 0.01) {
          const tx = lerp(noteX + 105 * u, pad + colW * 0.48, dropK);
          const ty = lerp(noteY + 28 * u, insY + 52 * u, dropK);
          ctx.fillStyle = dropK > 0.7 ? "#111111" : "#C83228";
          ctx.font = `900 ${Math.round(lerp(28, 42, dropK) * u)}px -apple-system, "PingFang SC", sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText("补充实证数据", tx, ty);
        }
      },
    };
  },
});
