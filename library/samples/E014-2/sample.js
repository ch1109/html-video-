/* E014-2 馆藏器物展签从缩略卡展开为档案页：共享边界变形实际应用样片
 * 节奏严格分批：0.0–1.45s 展厅卡片停留 → 1.45–2.20s 旧摘要先完全退场 →
 * 2.10–3.95s 同一暖棉纸外壳连续改变位置、宽高与圆角（绝不跳变），标题真实重算字号并随框移动 →
 * 3.95–5.20s 新档案页说明与工艺参数错落落位（新旧两页绝不同时可读）→ 5.20–8.00s 稳定停留海报帧。 */
AVSLook.sample("E014-2", {
  duration: 8,
  async create({ root, w, h, params, wide }) {
    const { clamp, lerp, rng, el, set, seg, ease, fit } = AVSLook;
    const D = AVSDraw;
    const u = Math.min(w, h) / 1080;

    // 预加载三张真实暗房静物摄影
    const [imgMain, imgBook, imgLamp] = await Promise.all([
      D.load(params.photo),
      D.load(params.sideA),
      D.load(params.sideB),
    ]);

    // 确定性纸张纤维肌理与暗房颗粒
    const paperTex = D.paint(256, 256, (c, pw, ph) => {
      const r = rng(1402);
      c.fillStyle = "#F4EFE6";
      c.fillRect(0, 0, pw, ph);
      for (let i = 0; i < 1600; i++) {
        const x = r() * pw, y = r() * ph;
        c.fillStyle = r() > 0.5 ? `rgba(120,104,84,${0.015 + r() * 0.025})` : `rgba(255,252,246,${0.04 + r() * 0.05})`;
        c.fillRect(x, y, 1 + r() * 2.5, 1);
      }
    }).toDataURL("image/png");

    // 暗房展厅背景（微暖炭黑 + 极克制展厅顶部洗墙光晕 + 确定性暗角颗粒）
    root.style.background = "#12110F";
    const bgCanvas = D.canvas(root, w, h);
    const bctx = bgCanvas;
    const bgGrad = bctx.createRadialGradient(w * 0.5, h * 0.14, 20 * u, w * 0.5, h * 0.42, Math.max(w, h) * 0.85);
    bgGrad.addColorStop(0, "#29231C");
    bgGrad.addColorStop(0.55, "#161411");
    bgGrad.addColorStop(1, "#0B0A09");
    bctx.fillStyle = bgGrad;
    bctx.fillRect(0, 0, w, h);
    // 确定性微粒
    const gr = rng(2014);
    for (let i = 0; i < 3600; i++) {
      const v = Math.floor(200 + gr() * 55);
      bctx.fillStyle = `rgba(${v},${v - 8},${v - 18},${gr() * 0.026})`;
      bctx.fillRect(gr() * w, gr() * h, 1.4 * u, 1.4 * u);
    }

    // 展厅顶部栏目头（非变形背景层）
    const padX = Math.round((wide ? 96 : 64) * u);
    const header = el(root, {
      position: "absolute", left: padX, top: (wide ? 54 : 84) * u, right: padX,
      display: "flex", alignItems: "center", justifyContent: "space-between",
      color: "rgba(244,239,230,0.82)", borderBottom: "1px solid rgba(244,239,230,0.12)",
      paddingBottom: 18 * u, zIndex: 1,
    });
    const galName = el(header, { fontSize: 28 * u, fontWeight: 400, letterSpacing: "0.14em", whiteSpace: "nowrap" }, params.gallery);
    const galCount = el(header, { fontSize: 24 * u, fontWeight: 400, letterSpacing: "0.1em", opacity: 0.62, whiteSpace: "nowrap" }, "常设展 · 3 件");
    fit(galName, wide ? w * 0.58 : w * 0.56, 42 * u, 28 * u, 18 * u);

    // ---- 精确规划卡片态（small）与档案页态（large）几何坐标 ----
    const cardSmall = wide
      ? { x: padX, y: 214 * u, w: 540 * u, h: 640 * u, r: 24 * u }
      : { x: padX, y: 224 * u, w: w - padX * 2, h: 720 * u, r: 26 * u };

    const cardLarge = wide
      ? { x: 112 * u, y: 146 * u, w: w - 224 * u, h: h - 292 * u, r: 10 * u }
      : { x: 56 * u, y: 178 * u, w: w - 112 * u, h: h - 350 * u, r: 12 * u };

    // 主图框在卡片态与展开态的精确位置（独立构图：横版左图右文，竖版上图下文）
    // 上下留足呼吸间距，确保卡片底部的“展开档案 ↗”绝不被裁切
    const imgSmall = wide
      ? { x: 0, y: 0, w: cardSmall.w, h: 326 * u }
      : { x: 0, y: 0, w: cardSmall.w, h: 376 * u };

    const imgLarge = wide
      ? { x: 0, y: 0, w: Math.round(cardLarge.w * 0.52), h: cardLarge.h }
      : { x: 0, y: 0, w: cardLarge.w, h: Math.round(cardLarge.h * 0.44) };

    // 共享主标题在卡片态与展开态的坐标与字号（真实重算字号，绝不使用暴力 scale）
    const titleSmall = wide
      ? { x: 40 * u, y: 404 * u, w: cardSmall.w - 80 * u, h: 66 * u, size: 42 * u }
      : { x: 48 * u, y: 462 * u, w: cardSmall.w - 96 * u, h: 78 * u, size: 52 * u };

    const titleLarge = wide
      ? { x: imgLarge.w + 76 * u, y: 158 * u, w: cardLarge.w - imgLarge.w - 152 * u, h: 128 * u, size: 68 * u }
      : { x: 56 * u, y: imgLarge.h + 122 * u, w: cardLarge.w - 112 * u, h: 112 * u, size: 64 * u };

    // 馆藏号（随标题一起平滑跟随的共享标签）
    const codeSmall = wide
      ? { x: 40 * u, y: 360 * u }
      : { x: 48 * u, y: 414 * u };
    const codeLarge = wide
      ? { x: imgLarge.w + 76 * u, y: 100 * u }
      : { x: 56 * u, y: imgLarge.h + 68 * u };

    // 提前测量标题在展开态与卡片态下能放下的真实安全字号，保障最长文案也不溢出
    const probeTitle = el(root, {
      position: "absolute", left: -9999, top: -9999, fontWeight: 900, lineHeight: 1.15,
      whiteSpace: "nowrap", letterSpacing: "-0.02em",
    }, params.title);
    const safeTitleSmallSize = fit(probeTitle, titleSmall.w, titleSmall.h, titleSmall.size, 22 * u);
    const safeTitleLargeSize = fit(probeTitle, titleLarge.w, titleLarge.h, titleLarge.size, 26 * u);
    probeTitle.remove();

    // ---- 同展厅两件真实配角器物卡片（衬托“展厅列表 → 单件展开”的真实上下文） ----
    const sideCards = [];
    const buildSide = (rect, img, code, title, meta) => {
      const box = el(root, {
        position: "absolute", left: rect.x, top: rect.y, width: rect.w, height: rect.h,
        borderRadius: 24 * u, overflow: "hidden",
        background: `rgba(244,239,230,0.92)`,
        boxShadow: `0 ${20 * u}px ${54 * u}px rgba(0,0,0,0.45)`,
        transformOrigin: "center center", zIndex: 2,
      });
      const pic = el(box, {
        width: "100%", height: wide ? 326 * u : 240 * u, overflow: "hidden", background: "#141210",
      });
      const im = el(pic, { width: "100%", height: "100%", objectFit: "cover", display: "block" }, null, "img");
      im.src = img.src;
      const body = el(box, { padding: `${30 * u}px ${40 * u}px`, color: "#1F1A15" });
      el(body, { fontSize: 22 * u, letterSpacing: "0.14em", color: "#7B6D5D", marginBottom: 14 * u }, code);
      const t = el(body, { fontSize: (wide ? 38 : 34) * u, fontWeight: 900, lineHeight: 1.15, whiteSpace: "nowrap", overflow: "hidden" }, title);
      fit(t, rect.w - 80 * u, 54 * u, (wide ? 38 : 34) * u, 20 * u);
      el(body, { marginTop: 18 * u, fontSize: 24 * u, color: "#5E5246", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, meta);
      sideCards.push(box);
    };

    if (wide) {
      const gap = 54 * u;
      buildSide({ x: cardSmall.x + cardSmall.w + gap, y: 214 * u, w: 540 * u, h: 640 * u }, imgBook, "NO. 015", "植鞣皮手工手账", "墨绿丝带书签 · 棉浆内页");
      buildSide({ x: cardSmall.x + (cardSmall.w + gap) * 2, y: 214 * u, w: 540 * u, h: 640 * u }, imgLamp, "NO. 016", "细篾竹编圆灯", "温光格栅投影 · 手工编织");
    } else {
      const halfW = (w - padX * 2 - 36 * u) / 2;
      buildSide({ x: padX, y: 984 * u, w: halfW, h: 480 * u }, imgBook, "NO. 015", "植鞣皮手账", "墨绿丝带 · 棉浆纸");
      buildSide({ x: padX + halfW + 36 * u, y: 984 * u, w: halfW, h: 480 * u }, imgLamp, "NO. 016", "细篾竹编灯", "温光投影 · 手工篾");
    }

    // ---- 主变形外壳：从头到尾只有一个 DOM 容器，绝不消失重造！ ----
    const shell = el(root, {
      position: "absolute", left: cardSmall.x, top: cardSmall.y, width: cardSmall.w, height: cardSmall.h,
      borderRadius: cardSmall.r, overflow: "hidden",
      backgroundColor: "#F4EFE6",
      backgroundImage: `url(${paperTex})`,
      backgroundSize: "256px 256px",
      boxShadow: `0 ${26 * u}px ${70 * u}px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.72)`,
      zIndex: 10,
    });

    // 共享摄影主图容器（连续变更宽高比例，无拉伸 cover）
    const photoWrap = el(shell, {
      position: "absolute", left: 0, top: 0, width: imgSmall.w, height: imgSmall.h,
      overflow: "hidden", background: "#141210",
    });
    const photoImg = el(photoWrap, {
      width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 48%", display: "block",
    }, null, "img");
    photoImg.src = imgMain.src;
    // 主图右/下极轻暗房边缘收束
    const photoVignette = el(photoWrap, {
      position: "absolute", inset: 0,
      background: "radial-gradient(circle at 50% 45%, rgba(0,0,0,0) 48%, rgba(0,0,0,0.28) 100%)",
      pointerEvents: "none",
    });

    // 共享元素 1：馆藏号
    const codeEl = el(shell, {
      position: "absolute", left: codeSmall.x, top: codeSmall.y,
      fontSize: 23 * u, fontWeight: 400, letterSpacing: "0.18em", color: "#8B7456",
      whiteSpace: "nowrap",
    }, params.code);

    // 共享元素 2：主标题（唯一从头到尾留在画面中并平滑移动、重算字号的对象）
    const titleEl = el(shell, {
      position: "absolute", left: titleSmall.x, top: titleSmall.y,
      fontSize: safeTitleSmallSize, fontWeight: 900, lineHeight: 1.12,
      letterSpacing: "-0.02em", color: "#1C1814", whiteSpace: "nowrap",
    }, params.title);

    // ---- 旧内容（只在卡片态可见，外框生长前完全淡出消失！） ----
    const oldBox = el(shell, {
      position: "absolute",
      left: titleSmall.x, top: titleSmall.y + (wide ? 72 : 82) * u,
      width: titleSmall.w, color: "#584E43",
    });
    const oldPreview = el(oldBox, {
      fontSize: (wide ? 26 : 30) * u, lineHeight: 1.4, fontWeight: 400,
    }, params.preview);
    // 限高防最长文案溢出小卡
    if (oldPreview.scrollHeight > (wide ? 54 : 62) * u) {
      let s = (wide ? 26 : 30) * u;
      while (s > 18 * u && oldPreview.scrollHeight > (wide ? 54 : 62) * u) {
        s = Math.max(18 * u, Math.floor(s * 0.94));
        oldPreview.style.fontSize = s + "px";
      }
    }
    const oldAction = el(oldBox, {
      marginTop: (wide ? 26 : 30) * u,
      paddingTop: (wide ? 16 : 20) * u,
      borderTop: "1px solid rgba(31,26,21,0.12)",
      display: "flex", justifyContent: "space-between", alignItems: "center",
      fontSize: 22 * u, fontWeight: 400, letterSpacing: "0.08em", color: "#8B7456",
    });
    el(oldAction, {}, "展开档案");
    el(oldAction, { fontSize: 26 * u }, "↗");

    // ---- 新内容（严格在外框长成大页后才依次浮现！） ----
    const newLeft = wide ? imgLarge.w + 76 * u : 56 * u;
    const newW = wide ? cardLarge.w - imgLarge.w - 152 * u : cardLarge.w - 112 * u;
    const newTop = wide ? 266 * u : imgLarge.h + 236 * u;

    const closeBtn = el(shell, {
      position: "absolute", right: (wide ? 56 : 44) * u, top: (wide ? 50 : 40) * u,
      fontSize: 24 * u, fontWeight: 400, letterSpacing: "0.1em", color: wide ? "#6E6152" : "#F4EFE6",
      textShadow: wide ? "none" : "0 2px 10px rgba(0,0,0,0.6)",
      whiteSpace: "nowrap",
    }, "× 返回图录");

    const divider = el(shell, {
      position: "absolute", left: newLeft, top: newTop, width: newW, height: 1.5 * u,
      background: "#1C1814", opacity: 0.16, transformOrigin: "0 50%",
    });

    const bodyEl = el(shell, {
      position: "absolute", left: newLeft, top: newTop + (wide ? 42 : 40) * u,
      width: newW, fontSize: (wide ? 30 : 32) * u, fontWeight: 400, lineHeight: 1.72,
      color: "#362F28",
    }, params.body);
    // 极限长文案自适应缩字号，保障绝不压到下方规格表
    const maxBodyH = wide ? 236 * u : 240 * u;
    let bodySize = (wide ? 30 : 32) * u;
    while (bodySize > 20 * u && bodyEl.scrollHeight > maxBodyH) {
      bodySize = Math.max(20 * u, Math.floor(bodySize * 0.94));
      bodyEl.style.fontSize = bodySize + "px";
      bodyEl.style.lineHeight = "1.52";
    }

    const specTop = wide ? cardLarge.h - 216 * u : cardLarge.h - 336 * u;
    const specWrap = el(shell, {
      position: "absolute", left: newLeft, top: specTop, width: newW,
      display: "grid",
      gridTemplateColumns: wide ? "1fr 1fr 1fr" : "1fr",
      gap: (wide ? 28 : 22) * u,
      borderTop: "1px solid rgba(28,24,20,0.14)",
      paddingTop: (wide ? 30 : 28) * u,
    });
    const makeSpec = (label, value) => {
      const col = el(specWrap, { minWidth: 0, display: wide ? "block" : "flex", justifyContent: "space-between", alignItems: "baseline", gap: 18 * u });
      el(col, { fontSize: 21 * u, letterSpacing: "0.14em", color: "#8B7456", marginBottom: wide ? 10 * u : 0, flexShrink: 0 }, label);
      const valEl = el(col, { fontSize: (wide ? 25 : 27) * u, fontWeight: 900, lineHeight: 1.28, color: "#1C1814", wordBreak: "break-word" }, value);
      fit(valEl, wide ? (newW - 56 * u) / 3 : newW * 0.68, 76 * u, (wide ? 25 : 27) * u, 16 * u);
      return col;
    };
    const specNodes = [
      makeSpec("材质工艺", params.spec1),
      makeSpec("器物尺寸", params.spec2),
      makeSpec("常设位置", params.spec3),
    ];

    // ---- 底部极克制四阶段指示尺（辅助理解分批换内容，不抢海报风头） ----
    const barW = wide ? 920 * u : w - padX * 2;
    const bar = el(root, {
      position: "absolute", left: wide ? (w - barW) / 2 : padX, bottom: (wide ? 46 : 74) * u, width: barW,
      display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 22 * u,
      zIndex: 20, color: "#F4EFE6",
    });
    const phases = [
      { label: "01 卡片浏览", a: 0.0, b: 1.45 },
      { label: "02 旧文先退", a: 1.45, b: 2.20 },
      { label: "03 外框生长", a: 2.15, b: 3.95 },
      { label: "04 详情落位", a: 3.95, b: 8.0 },
    ].map((ph) => {
      const item = el(bar, {});
      const line = el(item, { width: "100%", height: 2.5 * u, background: "rgba(244,239,230,0.18)", marginBottom: 10 * u, overflow: "hidden" });
      const fill = el(line, { width: "100%", height: "100%", background: "#D7B47A", transformOrigin: "0 50%", transform: "scaleX(0)" });
      const txt = el(item, { fontSize: 20 * u, letterSpacing: "0.08em", opacity: 0.45, whiteSpace: "nowrap" }, ph.label);
      return { ...ph, fill, txt };
    });

    return {
      facts: () => ({ oldGoneAt: 2.2, morphSpan: [2.1, 3.95], newStartAt: 3.95, wide }),
      seek(t) {
        // 1. 严格分批时序
        const cardIn = seg(t, 0.0, 0.55, ease.out);
        const oldOut = seg(t, 1.45, 2.18, ease.io);       // 2.18s 时旧文完全透明
        const morph = seg(t, 2.10, 3.95, ease.io);        // 外壳连续变形（无跳变）
        const newIn = seg(t, 3.95, 4.65, ease.out5);      // 新内容必须在 oldOut === 1 之后才出现！
        const lineIn = seg(t, 3.90, 4.45, ease.out);
        const bodyIn = seg(t, 4.10, 4.72, ease.out5);
        const closeIn = seg(t, 4.25, 4.75, ease.out);

        // 2. 配角卡轻退（保留透明度和缩放位移，去掉动态 blur 确保无头导出逐帧像素完全一致）
        const sideOut = seg(t, 1.95, 3.10, ease.io);
        sideCards.forEach((sc, idx) => {
          set(sc, {
            opacity: lerp(1, 0, sideOut) * cardIn,
            transform: `translateY(${(lerp(24 * u, 0, cardIn) + sideOut * (18 + idx * 8) * u).toFixed(1)}px) scale(${lerp(1, 0.94, sideOut).toFixed(4)})`,
          });
        });

        set(header, { opacity: lerp(0.95, 0.34, morph) });

        // 3. 同一暖棉纸外壳连续改变位置、宽高、圆角（固定柔和阴影避免 GPU 模糊半径插值抖动）
        const px = (v) => v.toFixed(1) + "px";
        const cx = lerp(cardSmall.x, cardLarge.x, morph);
        const cy = lerp(cardSmall.y, cardLarge.y, morph) + lerp(22 * u, 0, cardIn);
        const cw = lerp(cardSmall.w, cardLarge.w, morph);
        const ch = lerp(cardSmall.h, cardLarge.h, morph);
        const cr = lerp(cardSmall.r, cardLarge.r, morph);
        set(shell, {
          left: px(cx),
          top: px(cy),
          width: px(cw),
          height: px(ch),
          borderRadius: px(cr),
          opacity: cardIn,
          boxShadow: `0 ${Math.round(36 * u)}px ${Math.round(96 * u)}px rgba(0,0,0,0.62), inset 0 1px 0 rgba(255,255,255,0.75)`,
        });

        // 4. 共享主图平滑扩张（横版先把外壳右扩、待右侧空间充裕后再同步撑高主图，确保标题任意一帧都完整落在暖棉纸白底上）
        const morphShell = wide ? seg(t, 2.10, 3.65, ease.io) : morph;
        const morphImgH = wide ? seg(t, 3.15, 4.05, ease.io) : morph;
        const curShellW = lerp(cardSmall.w, cardLarge.w, morphShell);
        const curImgW = lerp(imgSmall.w, imgLarge.w, morph);
        const curImgH = lerp(imgSmall.h, imgLarge.h, morphImgH);
        set(shell, {
          width: px(curShellW),
        });
        set(photoWrap, {
          left: px(lerp(imgSmall.x, imgLarge.x, morph)),
          top: px(lerp(imgSmall.y, imgLarge.y, morph)),
          width: px(curImgW),
          height: px(curImgH),
        });
        set(photoImg, {
          transform: `scale(${(lerp(1.0, 1.05, morph) + 0.02 * seg(t, 4.0, 8.0, ease.sine)).toFixed(4)})`,
        });
        set(photoVignette, { opacity: lerp(0.75, 1.0, morph) });

        // 5. 共享馆藏号 & 共享主标题实时重算字号并随框平移（横版先在主图下方白纸内稳步右移，越过图片右缘后再顺势升入右栏，任意一帧绝不擦碰黑图）
        const textShiftX = wide ? seg(t, 2.55, 3.70, ease.io) : morph;
        const textShiftY = wide ? seg(t, 3.10, 4.00, ease.io) : morph;
        const curCodeX = lerp(codeSmall.x, codeLarge.x, textShiftX);
        const curTitleX = lerp(titleSmall.x, titleLarge.x, textShiftX);
        const curTitleRightClamp = wide ? Math.min(curTitleX, curShellW - titleSmall.w - 40 * u) : curTitleX;
        const safeRightClamp = wide ? Math.max(titleSmall.x, curTitleRightClamp) : curTitleX;
        const curCodeXSafe = wide ? Math.min(curCodeX, safeRightClamp) : curCodeX;
        const rawCodeY = lerp(codeSmall.y, codeLarge.y, textShiftY);
        const rawTitleY = lerp(titleSmall.y, titleLarge.y, textShiftY);
        const safeCodeY = wide && curCodeXSafe < curImgW + 24 * u ? Math.max(rawCodeY, curImgH + 34 * u) : rawCodeY;
        const safeTitleY = wide && safeRightClamp < curImgW + 24 * u ? Math.max(rawTitleY, curImgH + 78 * u) : rawTitleY;
        set(codeEl, {
          left: px(curCodeXSafe),
          top: px(safeCodeY),
          fontSize: px(lerp(23 * u, 25 * u, morph)),
        });
        set(titleEl, {
          left: px(safeRightClamp),
          top: px(safeTitleY),
          fontSize: px(lerp(safeTitleSmallSize, safeTitleLargeSize, morph)),
        });

        // 6. 旧内容先退（2.18s 完全归零）
        set(oldBox, {
          opacity: clamp(1 - oldOut),
          transform: `translateY(${lerp(0, 14 * u, oldOut)}px)`,
        });

        // 7. 新内容后进（严格隔离，绝不与旧内容同时可读）
        set(divider, {
          opacity: newIn > 0 ? 0.18 : 0,
          transform: `scaleX(${lineIn})`,
        });
        set(bodyEl, {
          opacity: bodyIn,
          transform: `translateY(${lerp(18 * u, 0, bodyIn)}px)`,
        });
        set(closeBtn, {
          opacity: closeIn,
          transform: `translateY(${lerp(-10 * u, 0, closeIn)}px)`,
        });
        specNodes.forEach((sn, idx) => {
          const sp = seg(t, 4.30 + idx * 0.13, 4.92 + idx * 0.13, ease.out5);
          set(sn, {
            opacity: sp,
            transform: `translateY(${lerp(16 * u, 0, sp)}px)`,
          });
        });

        // 8. 底部极细四阶段进度条
        phases.forEach((ph) => {
          const p = clamp((t - ph.a) / (ph.b - ph.a));
          const active = t >= ph.a && (t < ph.b || ph.b === 8.0);
          set(ph.fill, { transform: `scaleX(${p})` });
          set(ph.txt, { opacity: active ? 1 : p >= 1 ? 0.72 : 0.34, color: active ? "#EBD09B" : "#F4EFE6" });
        });
      },
    };
  },
});
