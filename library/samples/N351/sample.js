/* N351 口型同步表演：音素嘴形库（M/A/O/E/F/L）对位底部波形峰值与音素块。
 * 严格遵循离散帧防跳帧容差 +1e-4。纯 Canvas 2D 离线确定性实现。 */
AVSLook.sample("N351", {
  duration: 4.8,
  create({ root, w, h, params }) {
    const DURATION = 4.8;
    const FPS = 24;
    const leadFrames = Number(params?.leadFrames) === 0 ? 0 : 2;
    const lineKey = ["hello", "wow", "beat"].includes(params?.line) ? params.line : "hello";
    const paletteKey = params?.palette === "dark" ? "dark" : "cream";

    const PALETTES = {
      cream: {
        bg: "#f6f0e4",
        card: "#ffffff",
        text: "#1e252e",
        muted: "rgba(42, 52, 64, 0.65)",
        skin: "#ffd8b8",
        hair: "#3c3242",
        cheek: "rgba(242, 128, 120, 0.38)",
        wave: "#2b7a78",
        wavePeak: "#e05a3a",
        accent: "#d95b2b",
      },
      dark: {
        bg: "#131924",
        card: "#1b2433",
        text: "#eef4ff",
        muted: "rgba(195, 214, 240, 0.68)",
        skin: "#f3c7a2",
        hair: "#252b3b",
        cheek: "rgba(245, 118, 126, 0.34)",
        wave: "#45d4c6",
        wavePeak: "#ff9b42",
        accent: "#ff9b42",
      },
    };
    const pal = PALETTES[paletteKey];

    // 音素嘴形定义库
    const VISEMES = {
      M: { name: "闭口", code: "M/B/P", open: 0.04, wide: 0.88, round: 0.0, teeth: 0.0, tongue: 0.0 },
      A: { name: "宽开", code: "A", open: 1.00, wide: 0.86, round: 0.15, teeth: 0.85, tongue: 0.65 },
      O: { name: "圆唇", code: "O/U", open: 0.72, wide: 0.44, round: 0.95, teeth: 0.15, tongue: 0.30 },
      E: { name: "扁笑", code: "E/I", open: 0.42, wide: 1.18, round: 0.0, teeth: 0.95, tongue: 0.18 },
      F: { name: "齿唇", code: "F/V", open: 0.22, wide: 0.88, round: 0.0, teeth: 1.0, tongue: 0.0 },
      L: { name: "轻开", code: "L/N", open: 0.56, wide: 0.80, round: 0.10, teeth: 0.65, tongue: 0.95 },
    };

    // 三条确定性音素时间轴序列（合计 4.8s）
    const SCRIPTS = {
      hello: [
        [0.00, 0.42, "M", 0.06], [0.42, 0.78, "E", 0.72], [0.78, 1.12, "A", 0.95],
        [1.12, 1.48, "O", 0.82], [1.48, 1.88, "M", 0.10], [1.88, 2.24, "L", 0.78],
        [2.24, 2.66, "A", 0.92], [2.66, 3.04, "E", 0.74], [3.04, 3.42, "F", 0.56],
        [3.42, 3.84, "O", 0.86], [3.84, 4.24, "A", 0.88], [4.24, 4.80, "M", 0.05],
      ],
      wow: [
        [0.00, 0.38, "M", 0.05], [0.38, 0.86, "O", 0.90], [0.86, 1.38, "A", 1.00],
        [1.38, 1.72, "O", 0.78], [1.72, 2.12, "M", 0.08], [2.12, 2.48, "E", 0.80],
        [2.48, 2.94, "A", 0.94], [2.94, 3.30, "F", 0.60], [3.30, 3.74, "L", 0.76],
        [3.74, 4.20, "E", 0.84], [4.20, 4.80, "M", 0.05],
      ],
      beat: [
        [0.00, 0.40, "M", 0.06], [0.40, 0.80, "A", 0.95], [0.80, 1.20, "O", 0.84],
        [1.20, 1.60, "E", 0.78], [1.60, 2.00, "M", 0.08], [2.00, 2.40, "F", 0.58],
        [2.40, 2.80, "L", 0.74], [2.80, 3.20, "A", 0.98], [3.20, 3.60, "O", 0.86],
        [3.60, 4.00, "E", 0.80], [4.00, 4.40, "A", 0.92], [4.40, 4.80, "M", 0.06],
      ],
    };
    const seq = SCRIPTS[lineKey];

    const getVisemeAt = (tRaw) => {
      const tt = Math.max(0, Math.min(DURATION - 0.001, tRaw));
      for (let i = 0; i < seq.length; i++) {
        const [s, e, code, amp] = seq[i];
        if (tt >= s && tt < e) return { code, amp, idx: i, s, e };
      }
      return { code: "M", amp: 0.05, idx: seq.length - 1, s: 4.2, e: 4.8 };
    };

    // 生成确定性波形包络（120 柱状采样）
    const BARS = 96;
    const waveBars = [];
    for (let i = 0; i < BARS; i++) {
      const tt = (i / BARS) * DURATION;
      const seg = getVisemeAt(tt);
      const localU = (tt - seg.s) / Math.max(0.05, seg.e - seg.s);
      const env = Math.sin(localU * Math.PI);
      const ripple = 0.65 + 0.35 * Math.abs(Math.sin(i * 1.9 + 0.7));
      waveBars.push(Math.max(0.05, seg.amp * (0.45 + 0.55 * env) * ripple));
    }

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.style.cssText = "display:block;width:100%;height:100%";
    root.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    const minDim = Math.min(w, h);
    const pad = Math.round(minDim * 0.055);
    const waveH = Math.round(minDim * 0.22);
    const faceCx = w * 0.5;
    const faceCy = (h - waveH - pad) * 0.52;
    const faceR = Math.min(w * 0.23, (h - waveH) * 0.34);

    // 绘制精致嘴形组件
    const drawMouth = (cx, cy, size, vKey, scaleFactor) => {
      const v = VISEMES[vKey];
      const mw = size * v.wide * scaleFactor;
      const mh = Math.max(size * 0.08, size * 0.85 * v.open * scaleFactor);

      ctx.save();
      ctx.translate(cx, cy);

      if (vKey === "M") {
        // 柔和闭合唇线
        ctx.strokeStyle = "#6e322e";
        ctx.lineWidth = Math.max(2.5, size * 0.09);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-mw * 0.72, 0);
        ctx.quadraticCurveTo(0, size * 0.09, mw * 0.72, 0);
        ctx.stroke();
        ctx.restore();
        return;
      }

      // 口腔外轮廓路径
      ctx.beginPath();
      if (v.round > 0.6) {
        ctx.ellipse(0, 0, mw * 0.78, mh * 0.78, 0, 0, Math.PI * 2);
      } else {
        ctx.moveTo(-mw * 0.78, -mh * 0.16);
        ctx.quadraticCurveTo(0, -mh * 0.68, mw * 0.78, -mh * 0.16);
        ctx.quadraticCurveTo(mw * 0.66, mh * 0.88, 0, mh * 0.82);
        ctx.quadraticCurveTo(-mw * 0.66, mh * 0.88, -mw * 0.78, -mh * 0.16);
        ctx.closePath();
      }
      ctx.fillStyle = "#591e23";
      ctx.fill();

      // 裁切内腔画舌头与牙齿
      ctx.save();
      ctx.clip();
      if (v.tongue > 0.1) {
        ctx.fillStyle = "#e06d73";
        ctx.beginPath();
        ctx.ellipse(0, mh * (0.68 - v.tongue * 0.25), mw * 0.56, mh * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (v.teeth > 0.1) {
        ctx.fillStyle = "#fffdf8";
        ctx.fillRect(-mw * 0.72, -mh * 0.52, mw * 1.44, mh * 0.42);
      }
      ctx.restore();

      // 嘴唇描边
      ctx.strokeStyle = "#8a3634";
      ctx.lineWidth = Math.max(2.2, size * 0.085);
      ctx.stroke();
      ctx.restore();
    };

    const fontSm = Math.max(11, Math.round(minDim * 0.022));
    const fontMd = Math.max(14, Math.round(minDim * 0.027));

    return {
      seek(rawT) {
        const t = Math.max(0, Math.min(DURATION, rawT));
        // 防浮点跳帧铁律：加 1e-4 容差并钳位 frac
        const fPos = t * FPS + 1e-4;
        const frame = Math.floor(fPos);
        const frac = Math.max(0, fPos - frame);

        // 声音波形按当前 t 播放，嘴形提前 leadFrames 帧
        const tMouth = t + leadFrames / FPS;
        const audioSeg = getVisemeAt(t);
        const mouthSeg = getVisemeAt(tMouth);
        const vInfo = VISEMES[mouthSeg.code];

        ctx.fillStyle = pal.bg;
        ctx.fillRect(0, 0, w, h);

        // 顶部标题（窄屏/竖屏自动换行避免与右侧音素字重叠）
        ctx.font = `700 ${fontMd}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.text;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText("口型同步表演 · 音素嘴形库对位音频波形", pad, pad);

        ctx.font = `600 ${fontSm}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.accent;
        const statusTxt = `口型提前 ${leadFrames} 帧  ·  当前音素：${vInfo.name} (${vInfo.code})`;
        if (w < h * 1.15) {
          ctx.textAlign = "left";
          ctx.fillText(statusTxt, pad, pad + fontMd * 1.48);
        } else {
          ctx.textAlign = "right";
          ctx.fillText(statusTxt, w - pad, pad + 3);
        }

        // 绘制角色头部特写
        const headBob = Math.sin(t * 6.5) * faceR * 0.02 - (mouthSeg.amp * faceR * 0.03);
        const cy = faceCy + headBob;
        const browLift = mouthSeg.amp * faceR * 0.11;
        const blinkCycle = (t % 3.2);
        const isBlink = blinkCycle > 2.98 && blinkCycle < 3.12;

        // 后层头发
        ctx.fillStyle = pal.hair;
        ctx.beginPath();
        ctx.arc(faceCx, cy - faceR * 0.06, faceR * 1.07, Math.PI * 0.9, Math.PI * 2.1);
        ctx.fill();

        // 耳朵
        ctx.fillStyle = pal.skin;
        ctx.beginPath();
        ctx.arc(faceCx - faceR * 0.94, cy + faceR * 0.05, faceR * 0.22, 0, Math.PI * 2);
        ctx.arc(faceCx + faceR * 0.94, cy + faceR * 0.05, faceR * 0.22, 0, Math.PI * 2);
        ctx.fill();

        // 脸庞
        ctx.fillStyle = pal.skin;
        ctx.beginPath();
        ctx.ellipse(faceCx, cy, faceR * 0.92, faceR, 0, 0, Math.PI * 2);
        ctx.fill();

        // 腮红
        ctx.fillStyle = pal.cheek;
        ctx.beginPath();
        ctx.ellipse(faceCx - faceR * 0.50, cy + faceR * 0.20, faceR * 0.18, faceR * 0.10, 0, 0, Math.PI * 2);
        ctx.ellipse(faceCx + faceR * 0.50, cy + faceR * 0.20, faceR * 0.18, faceR * 0.10, 0, 0, Math.PI * 2);
        ctx.fill();

        // 刘海弧
        ctx.fillStyle = pal.hair;
        ctx.beginPath();
        ctx.arc(faceCx, cy - faceR * 0.22, faceR * 0.92, Math.PI * 1.04, Math.PI * 1.96);
        ctx.closePath();
        ctx.fill();

        // 眉毛（随音素重音抬升）
        ctx.strokeStyle = pal.hair;
        ctx.lineWidth = Math.max(3, faceR * 0.075);
        ctx.lineCap = "round";
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(faceCx + s * faceR * 0.22, cy - faceR * 0.34 - browLift);
          ctx.quadraticCurveTo(faceCx + s * faceR * 0.38, cy - faceR * 0.43 - browLift, faceCx + s * faceR * 0.52, cy - faceR * 0.33 - browLift * 0.7);
          ctx.stroke();
        }

        // 眼睛（自然眨眼）
        const eyeY = cy - faceR * 0.10;
        for (const s of [-1, 1]) {
          const ex = faceCx + s * faceR * 0.36;
          if (isBlink) {
            ctx.strokeStyle = "#222";
            ctx.lineWidth = Math.max(2.5, faceR * 0.06);
            ctx.beginPath();
            ctx.moveTo(ex - faceR * 0.11, eyeY);
            ctx.lineTo(ex + faceR * 0.11, eyeY);
            ctx.stroke();
          } else {
            ctx.fillStyle = "#23252c";
            ctx.beginPath();
            ctx.arc(ex, eyeY, faceR * 0.105, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(ex - faceR * 0.035, eyeY - faceR * 0.035, faceR * 0.035, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 鼻子
        ctx.strokeStyle = "rgba(130, 74, 52, 0.38)";
        ctx.lineWidth = Math.max(2, faceR * 0.04);
        ctx.beginPath();
        ctx.arc(faceCx, cy + faceR * 0.08, faceR * 0.07, 0.2 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();

        // 当前同步嘴形
        drawMouth(faceCx, cy + faceR * 0.44, faceR * 0.44, mouthSeg.code, 1.0);

        // 右侧/上方 6 枚标准音素嘴形库卡片（横屏放右侧，竖屏放下方上方）
        const keys = ["M", "A", "O", "E", "F", "L"];
        if (w >= h * 1.15) {
          const boxW = Math.min(w * 0.24, 240);
          const bx = w - pad - boxW;
          const byTop = pad + minDim * 0.11;
          const rowH = (h - waveH - pad * 2 - minDim * 0.12) / 6;
          keys.forEach((k, i) => {
            const ry = byTop + i * rowH;
            const active = k === mouthSeg.code;
            ctx.fillStyle = active ? pal.accent : pal.card;
            ctx.globalAlpha = active ? 0.96 : 0.84;
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(bx, ry + 3, boxW, rowH - 6, 8);
            else ctx.rect(bx, ry + 3, boxW, rowH - 6);
            ctx.fill();
            ctx.globalAlpha = 1;
            drawMouth(bx + rowH * 0.62, ry + rowH * 0.5, Math.min(18, rowH * 0.32), k, 1.0);
            ctx.font = `600 ${fontSm}px "Noto Sans SC", sans-serif`;
            ctx.fillStyle = active ? "#ffffff" : pal.text;
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(`${VISEMES[k].name}  ${VISEMES[k].code}`, bx + rowH * 1.25, ry + rowH * 0.5);
          });
        }

        // 底部音频波形与音素时间轨
        const wx = pad;
        const wy = h - pad - waveH;
        const ww = w - pad * 2;
        ctx.fillStyle = pal.card;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(wx, wy, ww, waveH, 12);
        else ctx.rect(wx, wy, ww, waveH);
        ctx.fill();

        const waveTop = wy + 12;
        const waveMid = waveTop + waveH * 0.34;
        const innerW = ww - 28;
        const startX = wx + 14;
        const barStep = innerW / BARS;

        // 波形柱
        for (let i = 0; i < BARS; i++) {
          const bt = (i / BARS) * DURATION;
          const bh = waveBars[i] * waveH * 0.56;
          const passed = bt <= t;
          ctx.fillStyle = passed ? pal.wavePeak : pal.wave;
          ctx.globalAlpha = passed ? 0.92 : 0.42;
          ctx.fillRect(startX + i * barStep, waveMid - bh * 0.5, Math.max(2, barStep - 2), bh);
        }
        ctx.globalAlpha = 1;

        // 音素色块轨道
        const tagY = wy + waveH * 0.66;
        const tagH = waveH * 0.24;
        seq.forEach(([s, e, code], i) => {
          const x0 = startX + (s / DURATION) * innerW;
          const bw = ((e - s) / DURATION) * innerW - 2;
          const isCur = i === mouthSeg.idx;
          ctx.fillStyle = isCur ? pal.accent : "rgba(128,140,156,0.22)";
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(x0, tagY, Math.max(4, bw), tagH, 4);
          else ctx.rect(x0, tagY, Math.max(4, bw), tagH);
          ctx.fill();

          if (bw > 18) {
            ctx.font = `600 ${Math.max(10, Math.round(fontSm * 0.85))}px "Noto Sans SC", sans-serif`;
            ctx.fillStyle = isCur ? "#ffffff" : pal.text;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(VISEMES[code].name, x0 + bw * 0.5, tagY + tagH * 0.5);
          }
        });

        // 声音播放头（实线）与口型采样头（提前虚线）
        const playX = startX + (t / DURATION) * innerW;
        const mouthX = startX + (Math.min(DURATION, tMouth) / DURATION) * innerW;
        ctx.strokeStyle = pal.text;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(playX, wy + 6);
        ctx.lineTo(playX, wy + waveH - 6);
        ctx.stroke();

        if (leadFrames > 0) {
          ctx.save();
          ctx.strokeStyle = pal.accent;
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(mouthX, wy + 6);
          ctx.lineTo(mouthX, wy + waveH - 6);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        // 底部微小帧信息
        ctx.font = `400 ${Math.max(10, Math.round(fontSm * 0.82))}px "Noto Sans SC", sans-serif`;
        ctx.fillStyle = pal.muted;
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        ctx.fillText(`音频音素：${audioSeg.code}  |  显示嘴形：${mouthSeg.code}（提前 ${leadFrames} 帧）`, pad, h - pad * 0.15);
        ctx.textAlign = "right";
        ctx.fillText(`F${String(frame).padStart(3, "0")} (${(frac * 100).toFixed(0)}%)`, w - pad, h - pad * 0.15);
      },
      facts: () => ({ leadFrames, lineKey, deterministic: true }),
      destroy() {
        canvas.remove();
      },
    };
  },
});
