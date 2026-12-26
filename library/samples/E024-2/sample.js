/* E024-2 合同关键条款荧光笔原句牵出：原句牵出实际应用样片（确定性 Canvas 2D + DOM）
 * 严格遵循：原页全程保留 → 荧光笔扫画原句 → 逐字副本沿贝塞尔连线牵出到放大引文卡 → 原页留虚框。
 * 零动态 filter: blur，零动态插值 boxShadow，全部坐标/字号 .toFixed(1)。 */
AVSLook.sample("E024-2", {
  duration: 7.5,
  create({ root, w, h, params: p, wide }) {
    const { el, set, seg, ease, lerp, clamp, fit } = AVSLook;
    const D = AVSDraw;
    const u = Math.min(w, h) / 1080;
    const ACC = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(p.accent || "") ? p.accent : "#F2C94C";
    const INK = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(p.ink || "") ? p.ink : "#1C1915";
    const PAPER = "#F7F3EA";

    root.style.background = "#1A1815";

    // 背景暖炭纸桌面与极细装饰线条（静态绘制）
    const bgCtx = D.canvas(root, w, h);
    bgCtx.fillStyle = "#1E1C18";
    bgCtx.fillRect(0, 0, w, h);
    bgCtx.strokeStyle = "rgba(247,243,234,0.05)";
    bgCtx.lineWidth = Math.max(1, 1.2 * u);
    const gStep = Math.round(72 * u);
    for (let x = gStep; x < w; x += gStep) {
      bgCtx.beginPath(); bgCtx.moveTo(x, 0); bgCtx.lineTo(x, h); bgCtx.stroke();
    }
    for (let y = gStep; y < h; y += gStep) {
      bgCtx.beginPath(); bgCtx.moveTo(0, y); bgCtx.lineTo(w, y); bgCtx.stroke();
    }

    // 布局参数（横版左页右卡，竖版上页下卡，彻底独立重排）
    const padX = Math.round((wide ? 86 : 60) * u);
    const padY = Math.round((wide ? 78 : 76) * u);
    const docBox = wide
      ? { x: padX, y: padY, w: Math.round(w * 0.45), h: h - padY * 2 }
      : { x: padX, y: padY, w: w - padX * 2, h: Math.round((h - padY * 2) * 0.54) };

    const cardBox = wide
      ? { x: docBox.x + docBox.w + Math.round(128 * u), y: Math.round(h * 0.25), w: w - padX - (docBox.x + docBox.w + Math.round(128 * u)), h: Math.round(h * 0.50) }
      : { x: padX, y: docBox.y + docBox.h + Math.round(92 * u), w: w - padX * 2, h: h - padY - (docBox.y + docBox.h + Math.round(92 * u)) };

    // 静态 SVG 层用于绘制确定性荧光笔与虚线牵引连线
    const fxCtx = D.canvas(root, w, h);

    // ---- 真实报告纸页（常量固定阴影，绝不动态插值 boxShadow） ----
    const docEl = el(root, {
      position: "absolute", left: docBox.x, top: docBox.y, width: docBox.w, height: docBox.h,
      background: PAPER, borderRadius: Math.round(10 * u),
      boxShadow: `0 ${Math.round(18 * u)}px ${Math.round(44 * u)}px rgba(0,0,0,0.42)`,
      padding: `${Math.round((wide ? 54 : 42) * u)}px ${Math.round((wide ? 56 : 44) * u)}px`,
      display: "flex", flexDirection: "column", justifyContent: "space-between",
      color: INK, zIndex: 2, overflow: "hidden",
    });

    const docTop = el(docEl, { display: "flex", flexDirection: "column", gap: Math.round((wide ? 20 : 14) * u) });
    const docHead = el(docTop, {
      display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: Math.round(16 * u),
      borderBottom: `${Math.max(1.5, 2 * u).toFixed(1)}px solid rgba(28,25,21,0.16)`,
      paddingBottom: Math.round(14 * u),
    });
    const dTitle = el(docHead, { fontWeight: 900, lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden" }, p.docTitle || "年度数据合规与交付协议");
    const dMeta = el(docHead, { fontSize: Math.round((wide ? 18 : 20) * u), color: "#6D6458", whiteSpace: "nowrap", flexShrink: 0 }, p.docMeta || "第 4 章 · 第 12 条");
    const innerW = docBox.w - Math.round((wide ? 112 : 88) * u);
    fit(dTitle, innerW * 0.66, Math.round(36 * u), Math.round((wide ? 28 : 28) * u), Math.round(16 * u));

    const bodyStyle = { fontSize: Math.round((wide ? 22 : 23) * u), lineHeight: 1.72, color: "rgba(28,25,21,0.72)", fontWeight: 400 };
    el(docTop, bodyStyle, "第十一条 双方确认所有阶段性稿件与演示版本均应在约定时限内完成核对，未经书面同意不得擅自更改核心结构与数据口径。");

    // 核心原句容器（真实测量位置，作为荧光笔与牵引线精确起点！）
    const quotePara = el(docTop, {
      ...bodyStyle, position: "relative", color: INK, padding: `${Math.round(8 * u)}px 0`,
    });
    el(quotePara, { fontWeight: 900, marginRight: Math.round(6 * u), display: "inline" }, "第十二条 ");
    const quoteSpan = el(quotePara, {
      position: "relative", display: "inline", fontWeight: 400, zIndex: 2,
      padding: `0 ${Math.round(2 * u)}px`,
    }, p.quote || "交付物须在验收通过后七个工作日内移交完整源文件与校验记录。", "span");
    el(quotePara, { display: "inline", color: "rgba(28,25,21,0.68)" }, " 逾期未提交完整清单的，验收周期顺延。", "span");

    // 底部辅助正文段落（增强真实合同/报告可读氛围）
    el(docTop, bodyStyle, "第十三条 校验记录应包含版本日期、哈希摘要与目视核验说明，确保任意复核人员均能按同一流程独立复现结果。");

    const docFoot = el(docEl, {
      display: "flex", justifyContent: "space-between", alignItems: "center",
      borderTop: `${Math.max(1, 1.2 * u).toFixed(1)}px solid rgba(28,25,21,0.12)`,
      paddingTop: Math.round(12 * u),
      fontSize: Math.round(17 * u), color: "#7D7264", letterSpacing: "0.06em",
    });
    el(docFoot, {}, "原始归档文本 · 保留上下文");
    el(docFoot, { fontWeight: 900 }, "PAGE 08 / 24");

    // ---- 放大引文卡（右侧/下方独立层，固定阴影） ----
    const cardEl = el(root, {
      position: "absolute", left: cardBox.x, top: cardBox.y, width: cardBox.w, height: cardBox.h,
      background: "#FFFDF9", borderRadius: Math.round(12 * u),
      border: `${Math.max(1.5, 2 * u).toFixed(1)}px solid ${ACC}`,
      boxShadow: `0 ${Math.round(20 * u)}px ${Math.round(48 * u)}px rgba(0,0,0,0.44)`,
      padding: `${Math.round((wide ? 46 : 36) * u)}px ${Math.round((wide ? 48 : 40) * u)}px`,
      display: "flex", flexDirection: "column", justifyContent: "space-between",
      color: INK, zIndex: 5, opacity: 0, overflow: "hidden",
    });

    const cardTag = el(cardEl, {
      display: "flex", alignItems: "center", justifyContent: "space-between", gap: Math.round(12 * u),
      fontSize: Math.round((wide ? 20 : 22) * u), letterSpacing: "0.1em", color: "#6F6456", fontWeight: 900,
    });
    const tagL = el(cardTag, { display: "flex", alignItems: "center", gap: Math.round(10 * u) });
    el(tagL, { width: Math.round(12 * u), height: Math.round(12 * u), borderRadius: "50%", background: ACC, flexShrink: 0 });
    el(tagL, {}, "逐字引用放大");
    el(cardTag, { color: "#8C7D6B", fontWeight: 400, whiteSpace: "nowrap" }, p.docMeta || "第 12 条");

    const cardQuote = el(cardEl, {
      fontWeight: 900, lineHeight: 1.48, color: INK,
      borderLeft: `${Math.round(6 * u)}px solid ${ACC}`,
      paddingLeft: Math.round(24 * u),
      wordBreak: "break-word",
    }, p.quote || "交付物须在验收通过后七个工作日内移交完整源文件与校验记录。");
    const cInnerW = cardBox.w - Math.round((wide ? 96 : 80) * u) - Math.round(30 * u);
    const cMaxH = cardBox.h - Math.round((wide ? 220 : 196) * u);
    // 自适应缩字号保证最长 42 字也完整放入引文卡
    let qSize = Math.round((wide ? 40 : 42) * u);
    cardQuote.style.fontSize = qSize + "px";
    while (qSize > Math.round(20 * u) && cardQuote.scrollHeight > cMaxH) {
      qSize = Math.max(Math.round(20 * u), Math.floor(qSize * 0.93));
      cardQuote.style.fontSize = qSize + "px";
    }

    const cardFoot = el(cardEl, {
      fontSize: Math.round((wide ? 20 : 21) * u), lineHeight: 1.4, color: "#6A5F52",
      borderTop: `${Math.max(1, 1.2 * u).toFixed(1)}px solid rgba(28,25,21,0.12)`,
      paddingTop: Math.round(14 * u),
    }, p.note || "逐字摘自左页高亮原句，未作删改或转述。");

    // 用归一化坐标测量 quoteSpan 每一行的真实位置（兼容 预览.py 的 zoom 与任意 transform 缩放！）
    const measureQuote = () => {
      const sRect = root.getBoundingClientRect();
      const dRect = docEl.getBoundingClientRect();
      const sx = sRect.width ? (w / sRect.width) : 1;
      const sy = sRect.height ? (h / sRect.height) : 1;
      const rects = [...quoteSpan.getClientRects()].map((r) => ({
        x: (r.left - sRect.left) * sx,
        y: (r.top - sRect.top) * sy,
        w: r.width * sx,
        h: r.height * sy,
        lx: (r.left - dRect.left) * (dRect.width ? (docBox.w / dRect.width) : sx),
        ly: (r.top - dRect.top) * (dRect.height ? (docBox.h / dRect.height) : sy),
      })).filter((r) => r.w > 2 && r.h > 2);
      const bounds = rects.length ? {
        x: Math.min(...rects.map(r => r.x)),
        y: Math.min(...rects.map(r => r.y)),
        r: Math.max(...rects.map(r => r.x + r.w)),
        b: Math.max(...rects.map(r => r.y + r.h)),
        lx: Math.min(...rects.map(r => r.lx)),
        ly: Math.min(...rects.map(r => r.ly)),
        lr: Math.max(...rects.map(r => r.lx + r.w)),
        lb: Math.max(...rects.map(r => r.ly + r.h)),
      } : {
        x: docBox.x + 60 * u, y: docBox.y + 240 * u, r: docBox.x + docBox.w - 60 * u, b: docBox.y + 320 * u,
        lx: 60 * u, ly: 240 * u, lr: docBox.w - 60 * u, lb: 320 * u,
      };
      const total = rects.reduce((s, r) => s + r.w, 0) || 1;
      return { rects, bounds, total };
    };
    const { rects: rawRects, bounds: qBounds, total: totalLen } = measureQuote();

    // 牵出副本飞行徽标（轻量清晰，从原句中心滑入引文卡中心）
    const flyEl = el(root, {
      position: "absolute", left: 0, top: 0,
      background: ACC, color: INK, fontWeight: 900,
      fontSize: Math.round(20 * u), padding: `${Math.round(8 * u)}px ${Math.round(16 * u)}px`,
      borderRadius: Math.round(6 * u), zIndex: 8, opacity: 0, whiteSpace: "nowrap",
      boxShadow: `0 ${Math.round(10 * u)}px ${Math.round(22 * u)}px rgba(0,0,0,0.28)`,
      pointerEvents: "none",
    }, "逐字副本 →");

    // 绘制在文档层之上的荧光笔高亮与虚线框画布
    const hiCanvas = el(docEl, { position: "absolute", inset: 0, zIndex: 1, pointerEvents: "none" }, null, "canvas");
    hiCanvas.width = docBox.w; hiCanvas.height = docBox.h;
    const hctx = hiCanvas.getContext("2d");

    // 抬高正文文本层级盖在荧光笔之上
    docTop.style.position = "relative";
    docTop.style.zIndex = "2";
    docFoot.style.position = "relative";
    docFoot.style.zIndex = "2";

    // 顶栏状态提示（极其克制）
    const capEl = el(root, {
      position: "absolute", left: padX, top: Math.round(26 * u),
      fontSize: Math.round((wide ? 21 : 22) * u), letterSpacing: "0.1em", color: "rgba(247,243,234,0.68)",
      fontWeight: 400, zIndex: 6,
    }, "原文核查 · 荧光笔牵出引用");

    return {
      facts: () => ({ lines: rawRects.length, wide, duration: 7.5 }),
      seek(t) {
        const docIn = seg(t, 0.0, 0.55, ease.out);
        const hiP = seg(t, 0.85, 2.05, ease.io);       // 荧光笔逐行扫过
        const boxP = seg(t, 2.05, 2.55, ease.out);     // 虚框锁定
        const pullP = seg(t, 2.55, 3.85, ease.io);     // 连线伸出与引文卡牵出
        const cardIn = seg(t, 3.15, 4.10, ease.out5);  // 引文卡落位显现
        const noteIn = seg(t, 4.15, 4.75, ease.out);   // 核查短注显现

        set(docEl, {
          opacity: docIn.toFixed(3),
          transform: `translateY(${lerp(18 * u, 0, docIn).toFixed(1)}px)`,
        });
        set(capEl, { opacity: docIn.toFixed(3) });

        // 1. 文档内逐行荧光笔与虚线原框
        hctx.clearRect(0, 0, docBox.w, docBox.h);
        if (hiP > 0.001) {
          let remain = totalLen * hiP;
          hctx.fillStyle = D.rgba(ACC, 0.62);
          for (const r of rawRects) {
            if (remain <= 0) break;
            const drawW = Math.min(r.w, remain);
            hctx.beginPath();
            hctx.roundRect(r.lx - 3 * u, r.ly + 2 * u, drawW + 6 * u, r.h - 4 * u, 4 * u);
            hctx.fill();
            remain -= r.w;
          }
        }
        if (boxP > 0.001) {
          const pad = 7 * u;
          hctx.save();
          hctx.globalAlpha = boxP;
          hctx.strokeStyle = INK;
          hctx.lineWidth = Math.max(1.5, 2.2 * u);
          hctx.setLineDash([8 * u, 6 * u]);
          hctx.beginPath();
          hctx.roundRect(
            qBounds.lx - pad,
            qBounds.ly - pad,
            qBounds.lr - qBounds.lx + pad * 2,
            qBounds.lb - qBounds.ly + pad * 2,
            6 * u
          );
          hctx.stroke();
          hctx.restore();
        }

        // 2. 跨栏/跨层贝塞尔定位连线（连接原句虚框与引文卡）
        fxCtx.clearRect(0, 0, w, h);
        const startX = wide ? qBounds.r + 7 * u : (qBounds.x + qBounds.r) / 2;
        const startY = wide ? (qBounds.y + qBounds.b) / 2 : qBounds.b + 7 * u;
        const endX = wide ? cardBox.x : cardBox.x + cardBox.w / 2;
        const endY = wide ? cardBox.y + cardBox.h * 0.48 : cardBox.y;
        const c1x = wide ? lerp(startX, endX, 0.48) : startX;
        const c1y = wide ? startY : lerp(startY, endY, 0.5);
        const c2x = wide ? lerp(startX, endX, 0.52) : endX;
        const c2y = wide ? endY : lerp(startY, endY, 0.5);

        if (pullP > 0.001) {
          fxCtx.save();
          // 起点锚点圆
          fxCtx.fillStyle = ACC;
          fxCtx.beginPath(); fxCtx.arc(startX, startY, 7 * u, 0, Math.PI * 2); fxCtx.fill();
          fxCtx.strokeStyle = INK; fxCtx.lineWidth = 2 * u; fxCtx.stroke();

          // 逐段绘制贝塞尔曲线（确定性 48 采样）
          fxCtx.strokeStyle = ACC;
          fxCtx.lineWidth = Math.max(2.5, 3.5 * u);
          fxCtx.setLineDash([10 * u, 7 * u]);
          fxCtx.beginPath();
          const steps = 48;
          const limit = Math.max(1, Math.round(steps * pullP));
          for (let i = 0; i <= limit; i++) {
            const s = i / steps;
            const mt = 1 - s;
            const px = mt * mt * mt * startX + 3 * mt * mt * s * c1x + 3 * mt * s * s * c2x + s * s * s * endX;
            const py = mt * mt * mt * startY + 3 * mt * mt * s * c1y + 3 * mt * s * s * c2y + s * s * s * endY;
            if (i === 0) fxCtx.moveTo(px, py);
            else fxCtx.lineTo(px, py);
          }
          fxCtx.stroke();
          fxCtx.setLineDash([]);

          // 终点锚点
          if (pullP > 0.92) {
            fxCtx.fillStyle = ACC;
            fxCtx.beginPath(); fxCtx.arc(endX, endY, 7.5 * u, 0, Math.PI * 2); fxCtx.fill();
          }
          fxCtx.restore();
        }

        // 飞行副本标签（牵出途中可见，引文卡接住后隐退）
        if (pullP > 0.05 && pullP < 0.94) {
          const mt = 1 - pullP;
          const fx = mt * mt * mt * startX + 3 * mt * mt * pullP * c1x + 3 * mt * pullP * pullP * c2x + pullP * pullP * pullP * endX;
          const fy = mt * mt * mt * startY + 3 * mt * mt * pullP * c1y + 3 * mt * pullP * pullP * c2y + pullP * pullP * pullP * endY;
          set(flyEl, {
            opacity: (clamp(pullP * 4) * clamp((0.94 - pullP) * 5)).toFixed(3),
            transform: `translate(${(fx - 54 * u).toFixed(1)}px, ${(fy - 18 * u).toFixed(1)}px)`,
          });
        } else {
          set(flyEl, { opacity: "0" });
        }

        // 3. 放大引文卡进场停稳（原页与虚框保持 100% 可见！）
        set(cardEl, {
          opacity: cardIn.toFixed(3),
          transform: wide
            ? `translateX(${lerp(-28 * u, 0, cardIn).toFixed(1)}px) scale(${lerp(0.95, 1.0, cardIn).toFixed(3)})`
            : `translateY(${lerp(-24 * u, 0, cardIn).toFixed(1)}px) scale(${lerp(0.95, 1.0, cardIn).toFixed(3)})`,
        });
        set(cardFoot, {
          opacity: noteIn.toFixed(3),
          transform: `translateY(${lerp(10 * u, 0, noteIn).toFixed(1)}px)`,
        });
      },
    };
  },
});
