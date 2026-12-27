/* S228 固定舞台长文案：左侧花盆始终站着，从泥土长出叶子再开花；右侧三段文字像翻页一样依次经过，背景色随章节改变。 */
AVSLook.sample("S228", {
  duration: 9,
  create({ root, w, h, params = {}, wide }) {
    const { ease, seg, lerp } = AVSLook;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    root.appendChild(cv);
    const ctx = cv.getContext("2d");
    const u = Math.min(w, h) / 1080;
    const headline = String(params.headline ?? "固定舞台长文案").trim();
    const drawHeadlineBadge = (text, { pos = "tl", dark = true, accent = "#F8C860", bg = null, border = null, ink = null, dy = 0 } = {}) => {
      if (!text) return;
      const pad = Math.round(Math.min(w, h) * 0.045);
      const maxTextW = w * 0.42;
      let fs = Math.round(Math.max(15, Math.min(34, Math.min(w, h) * 0.028)));
      const family = '-apple-system, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
      ctx.save();
      ctx.font = `700 ${fs}px ${family}`;
      let tw = ctx.measureText(text).width;
      if (tw > maxTextW && tw > 0) {
        fs = Math.max(12, Math.floor(fs * (maxTextW / tw)));
        ctx.font = `700 ${fs}px ${family}`;
        tw = Math.min(ctx.measureText(text).width, maxTextW);
      }
      const dotR = Math.max(3, Math.round(fs * 0.17));
      const gap = Math.round(fs * 0.45);
      const hPad = Math.round(fs * 0.72);
      const vPad = Math.round(fs * 0.42);
      const bh = fs + vPad * 2;
      const bw = Math.min(w - pad * 2, hPad * 2 + dotR * 2 + gap + tw);
      const bx = pad;
      const by = (pos === "bl" ? h - pad - bh : pad) + dy;
      ctx.fillStyle = bg || (dark ? "rgba(15, 20, 30, 0.74)" : "rgba(255, 252, 248, 0.82)");
      ctx.strokeStyle = border || (dark ? "rgba(255, 255, 255, 0.18)" : "rgba(30, 41, 59, 0.16)");
      ctx.lineWidth = Math.max(1, Math.round(fs * 0.06));
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, bh * 0.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(bx + hPad + dotR, by + bh * 0.5, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ink || (dark ? "#F8FAFC" : "#1E293B");
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(text, bx + hPad + dotR * 2 + gap, by + bh * 0.5 + 0.5, maxTextW);
      ctx.restore();
    };

    const chapters = [
      { bg: "#F4EFE6", title: "第一步 · 埋下种子", body: "先选一盆透气的疏松泥土，保持表层微微湿润。" },
      { bg: "#E7F2EC", title: "第二步 · 抽芽舒叶", body: "连续七天柔和散射光，两片嫩叶稳稳顶出盆面。" },
      { bg: "#F9ECEF", title: "第三步 · 静待花开", body: "枝茎挺直后花苞饱满绽放，整株进入盛花期。" },
    ];

    return {
      facts: () => ({ id: "S228", chapters: 3 }),
      seek(t) {
        const chIdx = Math.min(2, Math.floor((t / 9) * 3));
        ctx.fillStyle = chapters[chIdx].bg;
        ctx.fillRect(0, 0, w, h);

        // 左侧固定花盆舞台
        const px = wide ? w * 0.26 : w * 0.5;
        const py = wide ? h * 0.72 : h * 0.42;

        // 茎叶花生长进度
        const stemK = seg(t, 1.2, 5.2, ease.out);
        const leafK = seg(t, 3.0, 5.4, ease.back);
        const bloomK = seg(t, 5.8, 7.6, ease.back);

        // 绿茎
        if (stemK > 0.01) {
          ctx.strokeStyle = "#2F855A";
          ctx.lineWidth = 10 * u;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(px, py - 46 * u);
          ctx.lineTo(px, py - 46 * u - 190 * u * stemK);
          ctx.stroke();
        }
        // 两片叶子
        if (leafK > 0.01) {
          ctx.fillStyle = "#48BB78";
          ctx.save(); ctx.translate(px, py - 125 * u); ctx.rotate(-0.55);
          ctx.beginPath(); ctx.ellipse(-36 * u * leafK, 0, 42 * u * leafK, 18 * u * leafK, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
          ctx.save(); ctx.translate(px, py - 150 * u); ctx.rotate(0.55);
          ctx.beginPath(); ctx.ellipse(36 * u * leafK, 0, 42 * u * leafK, 18 * u * leafK, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        }
        // 盛开花朵
        if (bloomK > 0.01) {
          const fy = py - 242 * u;
          ctx.fillStyle = "#F472B6";
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            ctx.beginPath(); ctx.arc(px + Math.cos(a) * 26 * u * bloomK, fy + Math.sin(a) * 26 * u * bloomK, 22 * u * bloomK, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = "#FACC15";
          ctx.beginPath(); ctx.arc(px, fy, 18 * u * bloomK, 0, Math.PI * 2); ctx.fill();
        }
        // 陶土花盆（始终站定）
        ctx.fillStyle = "#C06C47";
        ctx.beginPath();
        ctx.moveTo(px - 86 * u, py - 46 * u);
        ctx.lineTo(px + 86 * u, py - 46 * u);
        ctx.lineTo(px + 62 * u, py + 76 * u);
        ctx.lineTo(px - 62 * u, py + 76 * u);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#A45534";
        ctx.beginPath(); ctx.roundRect(px - 96 * u, py - 68 * u, 192 * u, 28 * u, 8 * u); ctx.fill();

        // 右侧/下方翻页式三段文案
        const tx = wide ? w * 0.48 : w * 0.10;
        const tw = wide ? w * 0.44 : w * 0.80;
        const ty = wide ? h * 0.38 : h * 0.62;
        const localT = t - chIdx * 3;
        const inK = seg(localT, 0, 0.55, ease.out);
        const outK = chIdx < 2 ? seg(localT, 2.45, 3.0, ease.in) : 0;
        const slideY = (1 - inK) * 48 * u - outK * 48 * u;
        ctx.save();
        ctx.globalAlpha = inK * (1 - outK);
        ctx.fillStyle = "#1E293B";
        ctx.font = `800 ${Math.round(44 * u)}px -apple-system, "PingFang SC", sans-serif`;
        ctx.textAlign = "left"; ctx.textBaseline = "top";
        ctx.fillText(chapters[chIdx].title, tx, ty + slideY, tw);
        ctx.fillStyle = "#475569";
        ctx.font = `500 ${Math.round(28 * u)}px -apple-system, "PingFang SC", sans-serif`;
        ctx.fillText(chapters[chIdx].body, tx, ty + 74 * u + slideY, tw);
        ctx.restore();
        drawHeadlineBadge(headline, { pos: "tl", dark: false, accent: "#C06C47", bg: "rgba(255, 253, 250, 0.78)", border: "rgba(164, 85, 52, 0.22)" });
      },
    };
  },
});
