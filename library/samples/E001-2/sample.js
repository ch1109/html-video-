/* E001-2 利润被夹击与弹性回弹：字义挤压实际应用样片（确定性 Canvas 2D + 杂志级编辑排版）
 * 核心节奏：0.00–0.55s 标准字宽立景 → 0.55–1.18s 两侧业务压力词块加速夹击（未接触不变形） →
 * 1.18–1.85s 接触瞬间触发弹性压窄（scaleX 压至 0.58，scaleY 微拉高至 1.14 守恒面积感），两侧紧贴边缘 →
 * 1.85–3.85s 停顿读清（poster=3.10s 高张力帧） → 3.85–4.75s 压力松开、大字阻尼回弹至标准字宽 100% →
 * 4.75–7.00s 揭示底线结论并稳停。横竖版独立精密排版，严禁裁切与溢出。 */
AVSLook.sample("E001-2", {
  duration: 7.0,
  create({ root, w, h, params, wide }) {
    const { clamp, lerp, rng, el, set, seg, ease, fit } = AVSLook;
    const D = AVSDraw;

    const DUR = 7.0;
    const isHex = (v) => /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v || "");
    const ACC = isHex(params.accent) ? params.accent : "#C93B2B";
    const PAPER = isHex(params.paper) ? params.paper : "#F2ECE1";
    const INK = D.luma(PAPER) > 0.35 ? "#161412" : "#F5F0E6";
    const MUTED = D.mix(INK, PAPER, 0.54);
    const RULE = D.rgba(INK, 0.14);
    const u = Math.min(w, h) / 1080;

    // 拆分压力词：优先按常见分隔符切分；无分隔符且过长（如 --long 测试）自动按均等字符切片
    const parseWords = (raw, fallback) => {
      const s = String(raw || fallback).trim() || fallback;
      let parts = s.split(/[\/／|,，、;\s]+/).map((x) => x.trim()).filter(Boolean);
      if (parts.length === 1 && parts[0].length > 8) {
        const str = parts[0];
        const count = Math.min(4, Math.ceil(str.length / 8));
        const step = Math.ceil(str.length / count);
        parts = [];
        for (let i = 0; i < str.length; i += step) parts.push(str.slice(i, i + step));
      }
      if (parts.length > 4) parts = parts.slice(0, 4);
      return parts;
    };

    const leftList = parseWords(params.leftWords, "原料涨价/获客飙升/渠道抽佣/履约成本");
    const rightList = parseWords(params.rightWords, "同行内卷/补贴消耗/退款上升/账期拉长");
    const centerText = String(params.centerWord || "利润").trim() || "利润";
    const eyebrowText = String(params.eyebrow || "2026 Q3 · 行业盈利洞察").trim() || "行业盈利洞察";
    const conclusionText = String(params.conclusion || "把效率与复购做深，重新撑开空间。").trim();

    // 预生成确定性温润棉纸纤维纹理（仅创建一次，零每帧重绘开销）
    const paperTex = D.paint(320, 320, (c, pw, ph) => {
      const r = rng(10012);
      c.fillStyle = PAPER;
      c.fillRect(0, 0, pw, ph);
      for (let i = 0; i < 650; i++) {
        const x = r() * pw;
        const y = r() * ph;
        const len = 3 + r() * 14;
        const ang = r() * Math.PI;
        c.strokeStyle = r() > 0.45 ? D.rgba(INK, 0.016 + r() * 0.02) : "rgba(255,252,246,0.09)";
        c.lineWidth = 0.6 + r() * 0.8;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        c.stroke();
      }
      // 细腻纸面点状肌理
      for (let i = 0; i < 900; i++) {
        c.fillStyle = D.rgba(INK, 0.012 + r() * 0.02);
        c.fillRect(r() * pw, r() * ph, 1.2, 1.2);
      }
    });

    root.style.background = PAPER;
    const ctx = D.canvas(root, w, h);
    const paperPattern = ctx.createPattern(paperTex, "repeat");

    // 舞台关键几何参数（横竖版独立规划）
    const padX = Math.round((wide ? 92 : 60) * u);
    const centerX = w / 2;
    const centerY = wide ? h * 0.455 : h * 0.43;

    // 测量中央大字未压扁时的真实基准尺寸
    const charLen = Math.max(1, [...centerText].length);
    const maxCenterW = wide
      ? (charLen <= 2 ? w * 0.34 : w * 0.40)
      : (charLen <= 2 ? w * 0.44 : w * 0.48);
    const maxCenterSize = wide
      ? (charLen === 1 ? 330 : charLen === 2 ? 290 : 210) * u
      : (charLen === 1 ? 260 : charLen === 2 ? 215 : 160) * u;
    const centerFontSize = D.fit(ctx, centerText, maxCenterW, maxCenterSize, 64 * u, 900);
    ctx.font = D.font(centerFontSize, 900);
    const mCenter = ctx.measureText(centerText);
    const baseWordW = mCenter.width;
    const baseWordH = centerFontSize * 0.90;

    // 竖版底部结论与卡尺留出更优雅的呼吸感，避免文字挤压
    const blockGap = (wide ? 20 : 18) * u;
    const blockW = wide
      ? Math.min(440 * u, Math.max(260 * u, (centerX - padX - baseWordW * 0.29 - 34 * u) * 0.88))
      : Math.min(266 * u, Math.max(196 * u, (w - padX * 2 - baseWordW * 0.58) / 2 - 22 * u));
    const blockCount = Math.max(leftList.length, rightList.length, 1);
    const stackH = wide ? Math.min(430 * u, baseWordH * 1.48) : Math.min(540 * u, Math.max(360 * u, baseWordH * 2.15));
    const blockH = Math.min((wide ? 92 : 104) * u, (stackH - blockGap * (blockCount - 1)) / blockCount);
    const stackTop = centerY - ((blockH * blockCount + blockGap * (blockCount - 1)) / 2);

    // 关键时间节点
    const T_HOLD_IN = 0.55;      // 0.00–0.55 立景
    const T_CONTACT = 1.18;      // 两侧加速冲入并在 1.18s 接触大字边缘
    const T_PEAK = 1.62;         // 接触后 0.44s 压至最窄（中间含极小阻尼过冲）
    const T_RELEASE = 3.85;      // 停顿读清 2.23s（poster 3.10s 正处最紧致张力）
    const T_SETTLE = 4.78;       // 弹性回弹至标准字宽 100%

    // 弹性压窄核心曲线（仅由 t 决定）
    const computePhysics = (t) => {
      let approach = 0; // 0: 远端待命; 1: 已接触核心大字边缘
      let sx = 1.0;
      let sy = 1.0;
      let stress = 0;   // 0: 常态; 1: 最大受力（色彩/标尺/阴影强度驱动）
      let tilt = 0;     // 冲入时微微倾斜，撞击锁紧时归零
      let blockFade = 1.0;
      let retract = 0;

      if (t < T_HOLD_IN) {
        approach = 0;
        tilt = 0;
      } else if (t < T_CONTACT) {
        const k = clamp((t - T_HOLD_IN) / (T_CONTACT - T_HOLD_IN));
        approach = k * k * 0.96 + 0.04 * k; // 加速逼近
        tilt = Math.sin(k * Math.PI) * (wide ? 2.4 : 1.8);
      } else if (t < T_PEAK) {
        approach = 1;
        const k = clamp((t - T_CONTACT) / (T_PEAK - T_CONTACT));
        const e = 1 - Math.pow(1 - k, 3.2);
        // 压至 0.58（落在 0.56–0.62 区间），面积感微拉高至 1.14，带极轻弹性过冲
        const overshoot = Math.sin(k * Math.PI) * -0.018 * k;
        sx = lerp(1.0, 0.58, e) + overshoot;
        sy = lerp(1.0, 1.14, e) - overshoot * 0.45;
        stress = e;
        tilt = 0;
      } else if (t < T_RELEASE) {
        approach = 1;
        // 稳稳顶住，极细微应力张力（0.58±0.004）避免完全死帧但读字极稳
        const holdK = (t - T_PEAK) / (T_RELEASE - T_PEAK);
        const micro = Math.sin(holdK * Math.PI * 2) * 0.005 * (1 - holdK * 0.5);
        sx = 0.58 + micro;
        sy = 1.14 - micro * 0.35;
        stress = 1.0;
      } else if (t < T_SETTLE) {
        approach = 1;
        const k = clamp((t - T_RELEASE) / (T_SETTLE - T_RELEASE));
        // 阻尼弹簧舒展回弹：0.58 -> 1.045 -> 0.992 -> 1.00
        const decay = Math.exp(-5.2 * k);
        const wave = Math.cos(k * Math.PI * 2.55);
        sx = 1.0 - 0.42 * decay * wave;
        sy = 1.0 + 0.14 * decay * wave;
        stress = Math.max(0, 1 - k * 1.45);
        retract = Math.pow(k, 1.6);
        blockFade = clamp(1 - (k - 0.18) / 0.65);
      } else {
        approach = 1;
        sx = 1.0;
        sy = 1.0;
        stress = 0;
        retract = 1;
        blockFade = 0;
      }

      // 两侧压力词块距离大字真实边缘的间距
      const restDist = wide ? 170 * u : 108 * u;
      const farRetract = wide ? 220 * u : 150 * u;
      const gap = t < T_CONTACT
        ? lerp(restDist, 0, approach)
        : t < T_RELEASE
          ? (wide ? 12 * u : 8 * u) // 顶住紧贴边缘，保留极细印刷呼吸缝
          : lerp(wide ? 12 * u : 8 * u, farRetract, retract);

      return { sx, sy, stress, tilt, gap, blockFade, approach };
    };

    // ---- 构建顶部/底部无框编辑级 DOM 排版层（全部通过 AVSLook.fit 严防溢出） ----
    const uiLayer = el(root, { position: "absolute", inset: 0, pointerEvents: "none" });

    // 顶部眉题与出版编号
    const headTop = (wide ? 54 : 74) * u;
    const header = el(uiLayer, {
      position: "absolute", left: padX, top: headTop, right: padX,
      display: "flex", alignItems: "center", justifyContent: "space-between",
      color: INK, borderBottom: `${Math.max(1, 1.5 * u).toFixed(1)}px solid ${RULE}`,
      paddingBottom: (wide ? 18 : 22) * u,
    });
    const eyebrowWrap = el(header, { display: "flex", alignItems: "center", gap: 12 * u, minWidth: 0, flex: 1 });
    el(eyebrowWrap, { width: 12 * u, height: 12 * u, background: ACC, flexShrink: 0 });
    const eyebrowEl = el(eyebrowWrap, {
      display: "inline-block", fontWeight: 900, letterSpacing: "0.08em", whiteSpace: "nowrap", color: INK,
    }, eyebrowText);
    const issueTag = el(header, {
      display: "inline-block", fontWeight: 400, letterSpacing: "0.14em", whiteSpace: "nowrap",
      color: MUTED, marginLeft: 24 * u, flexShrink: 0,
    }, "E001 · 字义挤压");
    fit(eyebrowEl, w - padX * 2 - 260 * u, 42 * u, (wide ? 28 : 30) * u, 16 * u);
    fit(issueTag, 240 * u, 36 * u, (wide ? 22 : 24) * u, 15 * u);

    // 底部结论与签章区
    const footerBottom = (wide ? 56 : 86) * u;
    const footerH = (wide ? 176 : 260) * u;
    const footerTop = h - footerBottom - footerH;
    const footer = el(uiLayer, {
      position: "absolute", left: padX, top: footerTop, width: w - padX * 2, height: footerH,
      display: "flex", flexDirection: "column", justifyContent: "flex-end",
    });

    const ruleBar = el(footer, {
      width: "100%", height: Math.max(2, 3 * u), background: INK,
      transformOrigin: "left center", marginBottom: (wide ? 24 : 28) * u,
    });

    const conclRow = el(footer, {
      display: "flex",
      flexDirection: wide ? "row" : "column",
      alignItems: wide ? "flex-end" : "flex-start",
      justifyContent: "space-between",
      gap: (wide ? 48 : 22) * u,
    });

    const conclMaxW = wide ? (w - padX * 2) * 0.74 : (w - padX * 2);
    const conclEl = el(conclRow, {
      width: conclMaxW,
      fontWeight: 900, lineHeight: 1.36, letterSpacing: "-0.01em",
      color: INK,
    }, conclusionText);
    const conclMaxH = wide ? 116 * u : 168 * u;
    // 多行自适应字号确保长短文案均完美落位、绝不孤字掉行或溢出
    let cSize = (wide ? 40 : 37) * u;
    conclEl.style.fontSize = cSize.toFixed(1) + "px";
    while (cSize > 18 * u && (conclEl.scrollHeight > conclMaxH + 1 || conclEl.scrollWidth > conclMaxW + 1)) {
      cSize = Math.max(18 * u, Math.floor(cSize * 0.94));
      conclEl.style.fontSize = cSize.toFixed(1) + "px";
    }
    if (conclEl.scrollHeight > conclMaxH + 1) AVSLook.overflow.push(conclusionText.slice(0, 20));

    // 右侧状态签章（印刷级实色小标，绝无渐变塑料感）
    const statusStamp = el(conclRow, {
      display: "flex", flexDirection: "column", alignItems: wide ? "flex-end" : "flex-start",
      flexShrink: 0, gap: 6 * u,
    });
    const statusCode = el(statusStamp, {
      fontSize: (wide ? 28 : 30) * u, fontWeight: 900, letterSpacing: "0.06em",
      fontVariantNumeric: "tabular-nums", color: ACC, whiteSpace: "nowrap",
    }, "100%");
    const statusLabel = el(statusStamp, {
      fontSize: (wide ? 20 : 22) * u, fontWeight: 400, letterSpacing: "0.08em",
      color: MUTED, whiteSpace: "nowrap",
    }, "标准字宽基准");

    // 预构建压力词块 DOM 节点（零动态 boxShadow，采用固定硬印刷偏移或零阴影）
    const makeBlock = (text, index, side) => {
      const box = el(uiLayer, {
        position: "absolute", left: 0, top: 0,
        width: blockW, height: blockH,
        display: "flex", alignItems: "center",
        paddingLeft: (side === "L" ? 18 : 22) * u,
        paddingRight: (side === "L" ? 22 : 18) * u,
        background: INK,
        color: PAPER,
        borderLeft: side === "R" ? `${(6 * u).toFixed(1)}px solid ${ACC}` : "none",
        borderRight: side === "L" ? `${(6 * u).toFixed(1)}px solid ${ACC}` : "none",
        boxShadow: `${(wide ? 5 : 4) * u}px ${(wide ? 6 : 5) * u}px 0px ${D.rgba(INK, 0.14)}`,
        justifyContent: side === "L" ? "space-between" : "flex-start",
        gap: (wide ? 14 : 10) * u,
        overflow: "hidden",
      });
      const numEl = el(box, {
        fontSize: (wide ? 20 : 18) * u,
        fontWeight: 400,
        letterSpacing: "0.06em",
        color: D.rgba(PAPER, 0.54),
        fontVariantNumeric: "tabular-nums",
        flexShrink: 0,
        order: side === "L" ? 2 : 0,
      }, String(index + 1).padStart(2, "0"));
      // 隐藏超长竖版序号避免挤压主文字
      const showNum = wide || text.length < 6;
      if (!showNum) numEl.style.display = "none";
      const textEl = el(box, {
        display: "inline-block",
        fontWeight: 900,
        letterSpacing: "0.02em",
        whiteSpace: "nowrap",
        color: PAPER,
        order: 1,
      }, text);
      // 精确扣除 padding、强调边条、序号与 gap 后的真实可用宽（移除 flex:1 避免 scrollWidth 虚撑误报）
      const padTotal = (18 + 22 + 6) * u;
      const numRoom = showNum ? (wide ? 48 : 40) * u : 0;
      const innerMaxW = Math.max(80 * u, blockW - padTotal - numRoom);
      fit(textEl, innerMaxW, blockH * 0.72, (wide ? 32 : 26) * u, 14 * u);
      if (side === "L") {
        box.style.justifyContent = "flex-end";
      } else {
        box.style.justifyContent = "flex-start";
      }
      return box;
    };

    const leftBlocks = leftList.map((txt, i) => makeBlock(txt, i, "L"));
    const rightBlocks = rightList.map((txt, i) => makeBlock(txt, i, "R"));

    // 印刷角标套准线绘制
    const drawRegistrationMarks = () => {
      const mLen = 18 * u;
      const mOff = (wide ? 36 : 30) * u;
      ctx.strokeStyle = D.rgba(INK, 0.22);
      ctx.lineWidth = Math.max(1, 1.3 * u);
      const corners = [
        [mOff, mOff, 1, 1],
        [w - mOff, mOff, -1, 1],
        [mOff, h - mOff, 1, -1],
        [w - mOff, h - mOff, -1, -1],
      ];
      for (const [cx, cy, dx, dy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx, cy + dy * mLen);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + dx * mLen, cy);
        ctx.stroke();
      }
    };

    // 绘制中央基准线、压力刻度尺与面积守恒指示框
    const drawMeasureGrid = (sx, sy, stress, t) => {
      const halfOrig = baseWordW / 2;
      const halfCurr = (baseWordW * sx) / 2;
      const topY = centerY - (baseWordH * sy) / 2;
      const botY = centerY + (baseWordH * sy) / 2;

      // 细中轴虚线
      ctx.save();
      ctx.strokeStyle = D.rgba(INK, 0.12);
      ctx.lineWidth = Math.max(1, 1.2 * u);
      ctx.setLineDash([6 * u, 6 * u]);
      ctx.beginPath();
      ctx.moveTo(centerX, stackTop - 68 * u);
      ctx.lineTo(centerX, stackTop + stackH + 64 * u);
      ctx.stroke();

      // 原始标准宽度参考框（让观者一眼看懂压窄前后的巨大形变对比）
      ctx.strokeStyle = D.rgba(INK, lerp(0.22, 0.34, stress));
      ctx.setLineDash([5 * u, 5 * u]);
      ctx.strokeRect(
        (centerX - halfOrig).toFixed(1),
        (centerY - baseWordH / 2 - 12 * u).toFixed(1),
        baseWordW.toFixed(1),
        (baseWordH + 24 * u).toFixed(1)
      );
      ctx.restore();

      // 顶部动态游标卡尺：实时跟随当前字宽变化（竖版多上抬 18*u 避免贴近压力块顶边）
      const caliperY = Math.min(
        centerY - Math.max(baseWordH * sy, baseWordH) / 2 - (wide ? 54 : 74) * u,
        stackTop - (wide ? 42 : 48) * u
      );
      ctx.strokeStyle = stress > 0.12 ? D.mix(INK, ACC, stress) : INK;
      ctx.lineWidth = Math.max(1.5, 2.2 * u);
      ctx.beginPath();
      // 主横尺
      ctx.moveTo((centerX - halfCurr).toFixed(1), caliperY.toFixed(1));
      ctx.lineTo((centerX + halfCurr).toFixed(1), caliperY.toFixed(1));
      // 左右卡爪
      ctx.moveTo((centerX - halfCurr).toFixed(1), (caliperY - 12 * u).toFixed(1));
      ctx.lineTo((centerX - halfCurr).toFixed(1), (caliperY + 14 * u).toFixed(1));
      ctx.moveTo((centerX + halfCurr).toFixed(1), (caliperY - 12 * u).toFixed(1));
      ctx.lineTo((centerX + halfCurr).toFixed(1), (caliperY + 14 * u).toFixed(1));
      ctx.stroke();

      // 卡尺读数文字
      const pctX = Math.round(sx * 100);
      const pctY = Math.round(sy * 100);
      const readStr = stress > 0.08 ? `宽 ${pctX}%  ·  高 ${pctY}%` : `标准字宽 ${pctX}%`;
      const readColor = stress > 0.12 ? D.mix(INK, ACC, stress) : MUTED;
      D.text(ctx, readStr, centerX, caliperY - 16 * u, (wide ? 21 : 22) * u, readColor, {
        align: "center", base: "alphabetic", weight: 900, space: 1.5 * u,
      });

      // 受压时的实心向内三角压标（置于卡尺两侧与受力底色带，零遮挡）
      if (stress > 0.05) {
        ctx.save();
        ctx.globalAlpha = stress * 0.92;
        ctx.fillStyle = ACC;
        const triS = (wide ? 9 : 8) * u;
        // 左侧向内实心三角
        ctx.beginPath();
        ctx.moveTo((centerX - halfCurr - 4 * u).toFixed(1), caliperY.toFixed(1));
        ctx.lineTo((centerX - halfCurr - 4 * u - triS * 1.4).toFixed(1), (caliperY - triS * 0.78).toFixed(1));
        ctx.lineTo((centerX - halfCurr - 4 * u - triS * 1.4).toFixed(1), (caliperY + triS * 0.78).toFixed(1));
        ctx.closePath();
        ctx.fill();
        // 右侧向内实心三角
        ctx.beginPath();
        ctx.moveTo((centerX + halfCurr + 4 * u).toFixed(1), caliperY.toFixed(1));
        ctx.lineTo((centerX + halfCurr + 4 * u + triS * 1.4).toFixed(1), (caliperY - triS * 0.78).toFixed(1));
        ctx.lineTo((centerX + halfCurr + 4 * u + triS * 1.4).toFixed(1), (caliperY + triS * 0.78).toFixed(1));
        ctx.closePath();
        ctx.fill();

        // 受力底色竖带
        ctx.fillStyle = D.rgba(ACC, 0.08 * stress);
        ctx.fillRect(
          (centerX - halfCurr).toFixed(1),
          (topY - 8 * u).toFixed(1),
          (halfCurr * 2).toFixed(1),
          (botY - topY + 16 * u).toFixed(1)
        );
        ctx.restore();
      } else if (t >= T_SETTLE - 0.1) {
        // 恢复完毕时的舒展标记
        const restoreK = seg(t, T_SETTLE - 0.1, T_SETTLE + 0.35, ease.out);
        ctx.save();
        ctx.globalAlpha = restoreK * 0.72;
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(1.2, 1.6 * u);
        const ry = botY + (wide ? 36 : 38) * u;
        ctx.beginPath();
        ctx.moveTo((centerX - halfOrig).toFixed(1), ry.toFixed(1));
        ctx.lineTo((centerX + halfOrig).toFixed(1), ry.toFixed(1));
        ctx.stroke();
        ctx.restore();
      }
    };

    // 底部极细时间轴进度条（印刷页脚刻线）
    const drawTimelineTick = (t) => {
      const y = h - (wide ? 28 : 42) * u;
      const x0 = padX;
      const x1 = w - padX;
      ctx.fillStyle = D.rgba(INK, 0.1);
      ctx.fillRect(x0, y, x1 - x0, Math.max(1.5, 2 * u));
      ctx.fillStyle = ACC;
      ctx.fillRect(x0, y, (x1 - x0) * clamp(t / DUR), Math.max(1.5, 2 * u));
    };

    return {
      facts: () => ({ duration: DUR, poster: 3.1, minScaleX: 0.58, wide }),
      seek(t) {
        const p = computePhysics(t);
        const currHalfW = (baseWordW * p.sx) / 2;
        const wordColor = D.mix(INK, ACC, clamp(p.stress * 1.15));

        // 1. 铺满确定性温润棉纸底纹
        ctx.fillStyle = PAPER;
        ctx.fillRect(0, 0, w, h);
        if (paperPattern) {
          ctx.fillStyle = paperPattern;
          ctx.fillRect(0, 0, w, h);
        }

        // 极克制的印刷角标
        drawRegistrationMarks();

        // 2. 绘制参考虚线框、卡尺与面积守恒提示
        drawMeasureGrid(p.sx, p.sy, p.stress, t);

        // 3. 绘制核心大字（精准绕中心执行 scaleX/scaleY 非均匀弹性变形）
        const entryK = seg(t, 0.0, 0.42, ease.out);
        ctx.save();
        ctx.globalAlpha = lerp(0.85, 1.0, entryK);
        ctx.translate(centerX, centerY + lerp(16 * u, 0, entryK));
        ctx.scale(p.sx, p.sy);
        ctx.font = D.font(centerFontSize, 900);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        // 固定方向铅字压痕微阴影（不随时间做模糊插值）
        ctx.fillStyle = D.rgba(INK, 0.09);
        ctx.fillText(centerText, 3.5 * u, 5 * u);
        ctx.fillStyle = wordColor;
        ctx.fillText(centerText, 0, 0);
        ctx.restore();

        // 4. 两侧压力词块：严格锚定核心大字变形后的真实左右边缘，零脱节零穿插
        const leftEdgeX = centerX - currHalfW - p.gap - blockW;
        const rightEdgeX = centerX + currHalfW + p.gap;

        for (let i = 0; i < leftBlocks.length; i++) {
          const stagger = (i - (leftBlocks.length - 1) / 2) * (t < T_CONTACT ? 10 * u * (1 - p.approach) : 0);
          const lx = leftEdgeX - Math.abs(stagger) * 0.6;
          const ly = stackTop + i * (blockH + blockGap);
          const enterA = seg(t, 0.06 + i * 0.03, 0.34 + i * 0.03, ease.out);
          set(leftBlocks[i], {
            opacity: (enterA * p.blockFade).toFixed(3),
            transform: `translate(${lx.toFixed(1)}px, ${ly.toFixed(1)}px) skewX(${(-p.tilt).toFixed(2)}deg)`,
          });
        }
        for (let i = 0; i < rightBlocks.length; i++) {
          const stagger = (i - (rightBlocks.length - 1) / 2) * (t < T_CONTACT ? 10 * u * (1 - p.approach) : 0);
          const rx = rightEdgeX + Math.abs(stagger) * 0.6;
          const ry = stackTop + i * (blockH + blockGap);
          const enterA = seg(t, 0.06 + i * 0.03, 0.34 + i * 0.03, ease.out);
          set(rightBlocks[i], {
            opacity: (enterA * p.blockFade).toFixed(3),
            transform: `translate(${rx.toFixed(1)}px, ${ry.toFixed(1)}px) skewX(${p.tilt.toFixed(2)}deg)`,
          });
        }

        // 5. 顶栏与底栏结论揭示（受压停顿期间隐藏结论留足悬念，回弹舒展后再 crisp 揭示）
        const headIn = seg(t, 0.0, 0.38, ease.out);
        set(header, { opacity: headIn.toFixed(3) });

        const ruleIn = seg(t, T_RELEASE + 0.05, T_RELEASE + 0.55, ease.out5);
        set(ruleBar, { transform: `scaleX(${lerp(0.18, 1.0, ruleIn).toFixed(3)})` });

        const conclIn = seg(t, T_RELEASE + 0.18, T_RELEASE + 0.68, ease.out);
        set(conclEl, {
          opacity: conclIn.toFixed(3),
          transform: `translateY(${lerp(22 * u, 0, conclIn).toFixed(1)}px)`,
        });

        const pctNow = Math.round(p.sx * 100);
        statusCode.textContent = `${pctNow}%`;
        if (p.stress > 0.18) {
          statusCode.style.color = ACC;
          statusLabel.textContent = "压力挤压中";
        } else if (t >= T_SETTLE - 0.1) {
          statusCode.style.color = INK;
          statusLabel.textContent = "空间已撑开 · 复原";
        } else {
          statusCode.style.color = INK;
          statusLabel.textContent = "标准字宽基准";
        }

        drawTimelineTick(t);
      },
    };
  },
});
