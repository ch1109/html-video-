/* S236 改稿现场：写作页面上，“很厉害的工具”被一格格删掉，红色光标等一拍，改成“你会再打开的工具”。 */
AVSLook.sample("S236", {
  duration: 7,
  create({ root, w, h, params = {}, wide }) {
    const { seg, ease } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;

    const oldStr = [...String(params.oldText || "很厉害的工具")];
    const newStr = [...String(params.newText || "你会再打开的工具")];

    return {
      facts: () => ({ id: "S236", oldLen: oldStr.length, newLen: newStr.length }),
      seek(t) {
        ctx.fillStyle = "#ECEAE4";
        ctx.fillRect(0, 0, w, h);

        const pw = wide ? w * 0.72 : w * 0.88;
        const ph = wide ? h * 0.68 : h * 0.52;
        const px = (w - pw) * 0.5;
        const py = (h - ph) * 0.5;

        // 纸面文档卡片
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.08)";
        ctx.shadowBlur = 28 * u;
        ctx.shadowOffsetY = 12 * u;
        ctx.fillStyle = "#FFFDF9";
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 16 * u);
        ctx.fill();
        ctx.restore();

        // 顶部状态栏
        ctx.fillStyle = "#B8B2A6";
        ctx.font = `600 ${Math.round(22 * u)}px -apple-system, "PingFang SC", sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText("草稿修订 · 第 2 版", px + 44 * u, py + 34 * u);
        ctx.strokeStyle = "#EFECE5";
        ctx.lineWidth = 2 * u;
        ctx.beginPath();
        ctx.moveTo(px + 44 * u, py + 76 * u);
        ctx.lineTo(px + pw - 44 * u, py + 76 * u);
        ctx.stroke();

        // 计算当前显示文本：0..1.0 原句 -> 1.0..2.8 逐字回删 -> 2.8..3.6 红光标停顿 -> 3.6..6.0 逐字打出新句
        let activeText = "";
        let isNew = false;
        if (t < 1.0) {
          activeText = oldStr.join("");
        } else if (t < 2.8) {
          const del = Math.floor(seg(t, 1.0, 2.8, ease.lin) * oldStr.length);
          activeText = oldStr.slice(0, Math.max(0, oldStr.length - del)).join("");
        } else if (t < 3.6) {
          activeText = "";
        } else {
          isNew = true;
          const add = Math.min(newStr.length, Math.ceil(seg(t, 3.6, 5.9, ease.lin) * newStr.length));
          activeText = newStr.slice(0, add).join("");
        }

        const prefix = "我们想做的不是";
        const fSize = Math.round((wide ? 50 : 42) * u);
        const tx = px + 48 * u;
        const ty = py + ph * 0.44;
        ctx.textBaseline = "middle";
        ctx.font = `500 ${fSize}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
        ctx.fillStyle = "#8C877E";
        ctx.fillText(prefix, tx, ty - 56 * u);

        ctx.font = `800 ${fSize}px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`;
        ctx.fillStyle = isNew ? "#1A1918" : "#6E6A63";
        ctx.fillText(activeText, tx, ty + 28 * u);
        const tw = ctx.measureText(activeText).width;

        // 红色闪烁光标
        const blink = Math.floor(t * 2.4) % 2 === 0 || (t > 1.0 && t < 2.8) || (t > 3.6 && t < 5.9);
        if (blink) {
          ctx.fillStyle = "#E63946";
          ctx.fillRect(tx + tw + 6 * u, ty + 28 * u - fSize * 0.56, 5 * u, fSize * 1.12);
        }
      },
    };
  },
});
