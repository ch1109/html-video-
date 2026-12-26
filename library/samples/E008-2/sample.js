/* E008-2 推开锈门便是晨光：动作接剪实际应用样片（确定性 Canvas 2D + 建筑感排版）
 * 核心原则：0.0–0.85s 停稳立景 → 0.85–3.00s 门扇向左加速推扫（easeIn）→
 * t=3.00s 峰值速度硬切（零叠化，冷锈铁门→晨光长廊）→ 3.00–4.65s 门扇同向减速敞开（easeOut）→
 * 4.65–8.00s 新景稳稳停留超过 3 秒。横竖版独立构图，绝不简单裁切。 */
AVSLook.sample("E008-2", {
  duration: 8,
  async create({ root, w, h, params, wide }) {
    const { clamp, lerp, rng, el, set, seg, ease, fit } = AVSLook;
    const D = AVSDraw;

    const DUR = 8.0;
    const CUT = 3.0;
    const ACC = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(params.accent || "") ? params.accent : "#D94832";
    const u = Math.min(w, h) / 1080;

    // 并行加载前后两张原创实拍素材
    const [imgA, imgB] = await Promise.all([D.load(params.from), D.load(params.to)]);

    // 预生成确定性 35mm 胶片颗粒与胡桃木门扇离屏贴图，杜绝每帧重算
    const grain = D.paint(256, 256, (c, gw, gh) => {
      const r = rng(8002);
      const id = c.createImageData(gw, gh);
      for (let i = 0; i < id.data.length; i += 4) {
        const v = Math.floor(110 + (r() - 0.5) * 90);
        id.data[i] = v;
        id.data[i + 1] = v - 2;
        id.data[i + 2] = v - 4;
        id.data[i + 3] = Math.floor(r() * 20);
      }
      c.putImageData(id, 0, 0);
    });

    const woodTex = D.paint(420, 1080, (c, ww, wh) => {
      const r = rng(2008);
      // 深胡桃木与烟熏铜门底色
      const baseGrad = c.createLinearGradient(0, 0, ww, 0);
      baseGrad.addColorStop(0, "#1E1612");
      baseGrad.addColorStop(0.18, "#2C1F17");
      baseGrad.addColorStop(0.55, "#37261C");
      baseGrad.addColorStop(0.86, "#281C15");
      baseGrad.addColorStop(1, "#18110D");
      c.fillStyle = baseGrad;
      c.fillRect(0, 0, ww, wh);
      // 细腻竖向木纹纤维
      for (let i = 0; i < 240; i++) {
        const x = r() * ww;
        const alpha = 0.025 + r() * 0.06;
        c.fillStyle = r() > 0.45 ? `rgba(12,7,4,${alpha})` : `rgba(120,86,56,${alpha * 0.65})`;
        c.fillRect(x, 0, 0.8 + r() * 2.4, wh);
      }
      // 凹陷嵌板（建筑门扇质感）
      const drawPanel = (px, py, pw, ph) => {
        c.fillStyle = "rgba(10,6,4,0.34)";
        c.fillRect(px, py, pw, ph);
        c.strokeStyle = "rgba(195,152,102,0.16)";
        c.lineWidth = 2;
        c.strokeRect(px + 2, py + 2, pw - 4, ph - 4);
        c.strokeStyle = "rgba(0,0,0,0.52)";
        c.lineWidth = 3;
        c.strokeRect(px, py, pw, ph);
      };
      drawPanel(54, 72, ww - 108, wh * 0.36);
      drawPanel(54, wh * 0.47, ww - 108, wh * 0.45);
      // 水平铜压条
      c.fillStyle = "#5A432D";
      c.fillRect(0, wh * 0.435, ww, 10);
      c.fillStyle = "rgba(235,204,154,0.22)";
      c.fillRect(0, wh * 0.435, ww, 2);
      // 竖向拉丝黄铜门把（位于门扇前缘）
      const hx = 42, hy = wh * 0.46, hh = wh * 0.18;
      // 把手投影
      c.fillStyle = "rgba(0,0,0,0.55)";
      c.fillRect(hx + 8, hy + 10, 14, hh);
      // 黄铜主体渐变
      const brass = c.createLinearGradient(hx, hy, hx + 16, hy);
      brass.addColorStop(0, "#6E532E");
      brass.addColorStop(0.35, "#D9B982");
      brass.addColorStop(0.65, "#9E7843");
      brass.addColorStop(1, "#4E391E");
      c.fillStyle = brass;
      c.fillRect(hx, hy, 14, hh);
      // 上下固定底座与铆钉
      c.fillRect(hx - 6, hy - 8, 26, 18);
      c.fillRect(hx - 6, hy + hh - 10, 26, 18);
      // 门扇侧缘切角高光与厚度
      c.fillStyle = "rgba(244,218,176,0.24)";
      c.fillRect(0, 0, 5, wh);
      c.fillStyle = "rgba(0,0,0,0.68)";
      c.fillRect(ww - 12, 0, 12, wh);
    });

    root.style.background = "#0D0C0B";
    const ctx = D.canvas(root, w, h);

    // 竖版专用底部深色海报承载区，横版为全画幅宽银幕电影构图
    const stageH = wide ? h : Math.round(h * 0.72);
    const padX = Math.round((wide ? 86 : 64) * u);

    // ---- 建筑感无框文字层（全部使用 DOM + AVSLook.fit 严防溢出） ----
    const uiLayer = el(root, { position: "absolute", inset: 0, pointerEvents: "none" });

    // 左上/顶部章节与地点标（无胶囊底框，克制排版）
    const locTop = wide ? 58 * u : 68 * u;
    const locWrap = el(uiLayer, {
      position: "absolute", left: padX, top: locTop, right: padX,
      display: "flex", alignItems: "center", justifyContent: "space-between",
      color: "#F3EDE2", textShadow: "0 2px 14px rgba(0,0,0,0.62)",
    });
    const locLeft = el(locWrap, { display: "flex", alignItems: "center", gap: 14 * u, minWidth: 0 });
    const locDot = el(locLeft, { width: 10 * u, height: 10 * u, borderRadius: "50%", background: ACC, flexShrink: 0 });
    const locText = el(locLeft, { fontSize: 30 * u, fontWeight: 400, letterSpacing: "0.08em", whiteSpace: "nowrap" }, params.locA);
    const shotTag = el(locWrap, { fontSize: 26 * u, fontWeight: 400, letterSpacing: "0.14em", opacity: 0.84, whiteSpace: "nowrap" }, "01 / 02");

    // 底部标题区与速度指示尺
    const meterH = (wide ? 64 : 88) * u;
    const meterBottom = (wide ? 54 : 84) * u;
    const meterW = wide ? Math.round(w * 0.34) : w - padX * 2;
    const meterLeft = wide ? w - padX - meterW : padX;
    const meterTop = h - meterBottom - meterH;

    const titleBoxW = wide ? Math.round(w * 0.48) : w - padX * 2;
    const titleBoxTop = wide ? h - meterBottom - 208 * u : stageH + 44 * u;
    const titleBox = el(uiLayer, {
      position: "absolute", left: padX, top: titleBoxTop, width: titleBoxW,
      color: "#F6F1E8",
      textShadow: wide ? "0 6px 32px rgba(0,0,0,0.68)" : "none",
    });

    const titleWrap = el(titleBox, { position: "relative", height: (wide ? 124 : 132) * u, overflow: "hidden" });
    const titleAEl = el(titleWrap, {
      position: "absolute", left: 0, bottom: 4 * u, fontWeight: 900, lineHeight: 1.08,
      letterSpacing: "-0.02em", whiteSpace: "nowrap",
    }, params.titleA);
    const titleBEl = el(titleWrap, {
      position: "absolute", left: 0, bottom: 4 * u, fontWeight: 900, lineHeight: 1.08,
      letterSpacing: "-0.02em", whiteSpace: "nowrap",
    }, params.titleB);

    const subEl = el(titleBox, {
      marginTop: (wide ? 14 : 22) * u,
      width: titleBoxW,
      fontSize: (wide ? 28 : 30) * u,
      fontWeight: 400, lineHeight: 1.45,
      color: "rgba(244,238,228,0.82)",
    }, params.sub);

    fit(titleAEl, titleBoxW, (wide ? 116 : 124) * u, (wide ? 96 : 108) * u, 28 * u);
    fit(titleBEl, titleBoxW, (wide ? 116 : 124) * u, (wide ? 96 : 108) * u, 28 * u);
    // 副标题限高防超长文案溢出
    const maxSubH = wide ? 86 * u : Math.max(120 * u, meterTop - (titleBoxTop + (wide ? 124 : 132) * u + 40 * u));
    if (subEl.scrollHeight > maxSubH) {
      let s = (wide ? 28 : 30) * u;
      while (s > 20 * u && subEl.scrollHeight > maxSubH) {
        s = Math.max(20 * u, Math.floor(s * 0.94));
        subEl.style.fontSize = s + "px";
      }
    }

    // 右下 / 底部极细速度曲线与切点标尺（SVG 精准呈现“在峰值速度硬切”）
    const meter = el(uiLayer, {
      position: "absolute", left: meterLeft, top: meterTop, width: meterW, height: meterH,
      color: "rgba(244,238,228,0.88)",
    });
    const mHead = el(meter, {
      display: "flex", justifyContent: "space-between", alignItems: "baseline",
      fontSize: 22 * u, letterSpacing: "0.08em", marginBottom: 8 * u,
    });
    const mLabel = el(mHead, { fontWeight: 400, opacity: 0.78 }, "动作速度曲线");
    const mTime = el(mHead, { fontWeight: 900, fontVariantNumeric: "tabular-nums" }, "00.00 s");

    const track = el(meter, { position: "relative", width: meterW, height: 34 * u });
    // SVG 速度钟形曲线，峰值精准落在 x = CUT / DUR
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", `0 0 ${meterW} ${34 * u}`);
    svg.style.cssText = "position:absolute;inset:0;width:100%;height:100%;overflow:visible";
    const baseLine = document.createElementNS(ns, "line");
    baseLine.setAttribute("x1", "0"); baseLine.setAttribute("x2", String(meterW));
    baseLine.setAttribute("y1", String(30 * u)); baseLine.setAttribute("y2", String(30 * u));
    baseLine.setAttribute("stroke", "rgba(244,238,228,0.28)"); baseLine.setAttribute("stroke-width", String(1.5 * u));
    svg.appendChild(baseLine);

    const speedAt = (tt) => {
      if (tt < 0.85 || tt > 4.65) return 0;
      if (tt < CUT) {
        const k = (tt - 0.85) / (CUT - 0.85);
        return Math.min(1, 3 * k * k * 0.92 + 0.08 * k); // 加速冲向峰值
      }
      const k = (tt - CUT) / (4.65 - CUT);
      return Math.max(0, (1 - k) * (1 - k)); // 同速接续平滑减速
    };
    const pathPts = [];
    for (let i = 0; i <= 120; i++) {
      const tt = (i / 120) * DUR;
      const x = (i / 120) * meterW;
      const y = 30 * u - speedAt(tt) * 24 * u;
      pathPts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    const curve = document.createElementNS(ns, "path");
    curve.setAttribute("d", pathPts.join(" "));
    curve.setAttribute("fill", "none");
    curve.setAttribute("stroke", "rgba(244,238,228,0.68)");
    curve.setAttribute("stroke-width", String(2 * u));
    svg.appendChild(curve);

    const cutX = (CUT / DUR) * meterW;
    const cutMark = document.createElementNS(ns, "line");
    cutMark.setAttribute("x1", String(cutX)); cutMark.setAttribute("x2", String(cutX));
    cutMark.setAttribute("y1", String(0)); cutMark.setAttribute("y2", String(34 * u));
    cutMark.setAttribute("stroke", ACC); cutMark.setAttribute("stroke-width", String(2.5 * u));
    svg.appendChild(cutMark);

    const playDot = document.createElementNS(ns, "circle");
    playDot.setAttribute("r", String(4.8 * u));
    playDot.setAttribute("fill", "#F6F1E8");
    svg.appendChild(playDot);

    track.appendChild(svg);

    const cutTag = el(meter, {
      position: "absolute", left: cutX, top: 76 * u, transform: "translateX(-50%)",
      fontSize: 19 * u, fontWeight: 900, letterSpacing: "0.06em", color: ACC,
      whiteSpace: "nowrap",
    }, wide ? "硬切 3.00s" : "峰值硬切 3.00s");
    if (wide) set(cutTag, { top: "auto", bottom: (-30 * u) + "px" });

    // 门扇位置计算：全程单向向左，t=CUT 恰处于画面水平正中且速度连续
    const doorPos = (tt) => {
      const startX = w * 0.88;     // 右侧半掩等待
      const cutPosX = w * 0.44;    // 切点帧门扇主体扫过中轴
      const endX = -w * (wide ? 0.08 : 0.16); // 左侧停稳成框景
      if (tt <= 0.85) return startX;
      if (tt < CUT) {
        const k = clamp((tt - 0.85) / (CUT - 0.85));
        return lerp(startX, cutPosX, k * k * k);
      }
      if (tt < 4.65) {
        const k = clamp((tt - CUT) / (4.65 - CUT));
        // 匹配斜率并柔和阻尼停稳
        return lerp(cutPosX, endX, 1 - Math.pow(1 - k, 2.7));
      }
      return endX;
    };

    const drawDoorAt = (dx, doorW, speed, isWarm, alpha) => {
      if (dx + doorW < -40 || dx > w + 40) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      // 门扇投射到背景上的动态接触阴影（随速度略软）
      const shW = (isWarm ? 95 : 130) * u + speed * 42 * u;
      const shGrad = ctx.createLinearGradient(dx - shW, 0, dx + 20 * u, 0);
      shGrad.addColorStop(0, "rgba(0,0,0,0)");
      shGrad.addColorStop(1, isWarm ? "rgba(20,12,6,0.52)" : "rgba(0,0,0,0.68)");
      ctx.fillStyle = shGrad;
      ctx.fillRect(dx - shW, 0, shW + 24 * u, stageH);

      // 门扇本体
      ctx.drawImage(woodTex, dx, 0, doorW, stageH);

      // 暖光场景下门扇前缘吃一缕金色晨光轮廓，冷调场景下吃冷青侧光
      const rimGrad = ctx.createLinearGradient(dx, 0, dx + 42 * u, 0);
      rimGrad.addColorStop(0, isWarm ? "rgba(255,222,164,0.42)" : "rgba(176,208,214,0.22)");
      rimGrad.addColorStop(1, "rgba(255,222,164,0)");
      ctx.fillStyle = rimGrad;
      ctx.fillRect(dx, 0, 42 * u, stageH);

      // 右侧门后压暗遮挡，让“推开旧门见新景”空间感极强
      if (!isWarm) {
        const rightCover = dx + doorW;
        if (rightCover < w) {
          ctx.fillStyle = "rgba(8,12,13,0.46)";
          ctx.fillRect(rightCover, 0, w - rightCover, stageH);
        }
      }
      ctx.restore();
    };

    const drawScene = (img, zoom, panX, tintWarm) => {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const baseScale = Math.max(w / iw, stageH / ih) * zoom;
      const sw = iw * baseScale;
      const sh = ih * baseScale;
      const ox = (w - sw) / 2 + panX;
      const oy = (stageH - sh) / 2;
      ctx.drawImage(img, ox, oy, sw, sh);

      // 电影色阶与暗角（保底文字高对比度，且增强两场冷暖反差）
      if (tintWarm) {
        const light = ctx.createRadialGradient(w * 0.62, stageH * 0.28, w * 0.06, w * 0.62, stageH * 0.28, Math.max(w, stageH) * 0.78);
        light.addColorStop(0, "rgba(255,214,148,0.16)");
        light.addColorStop(0.55, "rgba(255,190,120,0.03)");
        light.addColorStop(1, "rgba(12,10,9,0.42)");
        ctx.fillStyle = light;
        ctx.fillRect(0, 0, w, stageH);
      } else {
        const cold = ctx.createRadialGradient(w * 0.35, stageH * 0.45, w * 0.08, w * 0.5, stageH * 0.5, Math.max(w, stageH) * 0.72);
        cold.addColorStop(0, "rgba(92,132,140,0.06)");
        cold.addColorStop(1, "rgba(6,10,12,0.52)");
        ctx.fillStyle = cold;
        ctx.fillRect(0, 0, w, stageH);
      }

      // 顶部与底部柔顺可读性渐变（无硬边框）
      const topG = ctx.createLinearGradient(0, 0, 0, 190 * u);
      topG.addColorStop(0, "rgba(0,0,0,0.54)");
      topG.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = topG;
      ctx.fillRect(0, 0, w, 190 * u);

      if (wide) {
        const botG = ctx.createLinearGradient(0, h - 340 * u, 0, h);
        botG.addColorStop(0, "rgba(0,0,0,0)");
        botG.addColorStop(1, "rgba(8,7,6,0.78)");
        ctx.fillStyle = botG;
        ctx.fillRect(0, h - 340 * u, w, 340 * u);
      }
    };

    const grainPattern = ctx.createPattern(grain, "repeat");

    return {
      facts: () => ({ cutAt: CUT, duration: DUR, wide }),
      seek(t) {
        const isAfter = t >= CUT; // 硬切：绝对无叠化！
        ctx.fillStyle = "#0D0C0B";
        ctx.fillRect(0, 0, w, h);

        // 限制主画面区（竖版留出底部杂志文案区）
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, w, stageH);
        ctx.clip();

        if (!isAfter) {
          const z = 1.02 + 0.045 * (t / CUT);
          const px = -14 * u * seg(t, 0.85, CUT, ease.in);
          drawScene(imgA, z, px, false);
        } else {
          const z = 1.07 - 0.045 * clamp((t - CUT) / (DUR - CUT));
          const px = 28 * u * (1 - seg(t, CUT, 4.85, ease.out));
          drawScene(imgB, z, px, true);
        }

        // 门扇绘制：高速度时做确定性多采样光学方向拖影（真实快门运动模糊感）
        const doorW = (wide ? 310 : 280) * u;
        const dx = doorPos(t);
        const spd = speedAt(t);
        if (spd > 0.14) {
          const samples = 6;
          const blurSpan = spd * 0.068; // 约 2 帧快门模糊跨度
          for (let i = samples; i >= 1; i--) {
            const bt = clamp(t - (i / samples) * blurSpan, 0, DUR);
            drawDoorAt(doorPos(bt), doorW, spd, isAfter, 0.11 * (1 - i / (samples + 1.5)));
          }
        }
        drawDoorAt(dx, doorW, spd, isAfter, 1.0);

        // 硬切瞬帧极克制胶片剪点细刻线（仅 0.06s，杜绝任何叠化感）
        if (t >= CUT && t < CUT + 0.06) {
          const flash = 1 - (t - CUT) / 0.06;
          ctx.fillStyle = `rgba(255,248,236,${0.06 * flash})`;
          ctx.fillRect(0, 0, w, stageH);
          ctx.fillStyle = ACC;
          ctx.fillRect(w * 0.44 - 1.5 * u, 0, 3 * u, stageH);
        }

        // 胶片微颗粒纹理
        if (grainPattern) {
          ctx.save();
          ctx.globalAlpha = 0.52;
          ctx.fillStyle = grainPattern;
          ctx.fillRect(0, 0, w, stageH);
          ctx.restore();
        }
        ctx.restore();

        // 竖版上下区之间极细 1px 建筑分隔线
        if (!wide) {
          ctx.fillStyle = "rgba(244,238,228,0.14)";
          ctx.fillRect(padX, stageH, w - padX * 2, 1.5 * u);
        }

        // UI 文字硬切与优雅进退（保持动作节奏一致）
        locText.textContent = isAfter ? params.locB : params.locA;
        shotTag.textContent = isAfter ? "02 / 02 · 硬切后" : "01 / 02 · 动作前";
        set(locDot, { background: isAfter ? "#E9BC73" : ACC });

        const aIn = seg(t, 0.15, 0.55, ease.out);
        set(titleAEl, {
          opacity: isAfter ? 0 : aIn,
          transform: `translateY(${lerp(28 * u, 0, aIn)}px)`,
        });
        const bIn = seg(t, CUT, CUT + 0.34, ease.out5);
        set(titleBEl, {
          opacity: isAfter ? lerp(0.88, 1.0, bIn) : 0,
          transform: `translateY(${lerp(14 * u, 0, bIn)}px)`,
        });
        set(subEl, {
          opacity: isAfter ? 0.9 : seg(t, 0.25, 0.65, ease.out) * 0.86,
        });

        // 速度曲线游标
        mTime.textContent = `${t.toFixed(2).padStart(5, "0")} s`;
        const dotX = (clamp(t, 0, DUR) / DUR) * meterW;
        const dotY = 30 * u - spd * 24 * u;
        playDot.setAttribute("cx", dotX.toFixed(1));
        playDot.setAttribute("cy", dotY.toFixed(1));
        playDot.setAttribute("fill", Math.abs(t - CUT) < 0.18 ? ACC : "#F6F1E8");
        mLabel.textContent = t < 0.85 ? "静止立景" : t < CUT ? "加速推门 ↑" : t < 4.65 ? "同速延续 ↓" : "新景停稳";
      },
    };
  },
});
