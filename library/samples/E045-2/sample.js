/* E045-2 智能工单分拣与机械导流：分岔导流实际应用样片（确定性 Canvas 2D + 精密工业看板排版）
 * 核心物理逻辑：每件工单驶过光电识别门时触发对应通道信号，机械导流挡板在工单到达分岔枢轴前 0.17–0.19s 先行旋转锁定，
 * 且在前一件完全离开挡板后才起旋（零穿模、零抢跑），随后工单沿平滑三次贝塞尔轨道分流并使通道计数实时 +1。
 * 横版：从左向右三分岔；竖版：独立重排为从上向下三分岔。 */
AVSLook.sample("E045-2", {
  duration: 8.0,
  create({ root, w, h, params, wide }) {
    const { clamp, lerp, rng, el, set, seg, ease, fit } = AVSLook;
    const D = AVSDraw;

    const DUR = 8.0;
    const isHex = (v) => /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v || "");
    const BG = isHex(params.bg) ? params.bg : "#111519";
    const C0 = isHex(params.colorA) ? params.colorA : "#E85D3F";
    const C1 = isHex(params.colorB) ? params.colorB : "#2DA6C8";
    const C2 = isHex(params.colorC) ? params.colorC : "#D2A34C";
    const INK = D.luma(BG) < 0.35 ? "#F2EFE8" : "#15181C";
    const MUTED = D.mix(INK, BG, 0.45);
    const RAIL_DARK = D.mix(BG, "#000000", 0.34);
    const RAIL_METAL = D.mix(BG, "#9FB0C2", 0.24);
    const u = Math.min(w, h) / 1080;

    const titleText = String(params.title || "智能物流分拣台").trim();
    const subText = String(params.subtitle || "光电先导识别，挡板提前锁定角度，工单按规平滑分流。").trim();
    const laneNames = [
      String(params.laneA || "加急件").trim() || "加急件",
      String(params.laneB || "冷链仓").trim() || "冷链仓",
      String(params.laneC || "普通件").trim() || "普通件",
    ];
    const laneColors = [C0, C1, C2];

    // 7 件真实业务工单时序表（严格保证：挡板先于到达锁定到位，且前一件通过枢轴后才起旋）
    const JOBS = [
      { id: "A-104", lane: 0, tStart: 0.25, tSense: 1.15, swStart: 1.05, swEnd: 1.38, tFork: 1.55, tDone: 2.35 },
      { id: "C-208", lane: 1, tStart: 1.10, tSense: 2.00, swStart: 1.92, swEnd: 2.22, tFork: 2.40, tDone: 3.20 },
      { id: "N-315", lane: 2, tStart: 1.95, tSense: 2.85, swStart: 2.76, swEnd: 3.08, tFork: 3.25, tDone: 4.05 },
      { id: "A-109", lane: 0, tStart: 2.80, tSense: 3.70, swStart: 3.60, swEnd: 3.92, tFork: 4.10, tDone: 4.90 },
      { id: "C-211", lane: 1, tStart: 3.55, tSense: 4.45, swStart: 4.36, swEnd: 4.66, tFork: 4.85, tDone: 5.65 },
      { id: "N-320", lane: 2, tStart: 4.45, tSense: 5.35, swStart: 5.26, swEnd: 5.58, tFork: 5.75, tDone: 6.55 },
      { id: "A-112", lane: 0, tStart: 5.35, tSense: 6.25, swStart: 6.16, swEnd: 6.46, tFork: 6.65, tDone: 7.45 },
    ];

    // 预生成确定性拉丝板岩微颗粒纹理
    const grainTex = D.paint(256, 256, (c, gw, gh) => {
      const r = rng(45002);
      const id = c.createImageData(gw, gh);
      for (let i = 0; i < id.data.length; i += 4) {
        const v = Math.floor(120 + (r() - 0.5) * 70);
        id.data[i] = v;
        id.data[i + 1] = v + 2;
        id.data[i + 2] = v + 5;
        id.data[i + 3] = Math.floor(r() * 14);
      }
      c.putImageData(id, 0, 0);
    });

    root.style.background = BG;
    const ctx = D.canvas(root, w, h);
    const grainPattern = ctx.createPattern(grainTex, "repeat");

    // 三次贝塞尔采样与切线角
    const bezier = (p0, p1, p2, p3, k) => {
      const inv = 1 - k;
      const x = inv * inv * inv * p0.x + 3 * inv * inv * k * p1.x + 3 * inv * k * k * p2.x + k * k * k * p3.x;
      const y = inv * inv * inv * p0.y + 3 * inv * inv * k * p1.y + 3 * inv * k * k * p2.y + k * k * k * p3.y;
      const dx = 3 * inv * inv * (p1.x - p0.x) + 6 * inv * k * (p2.x - p1.x) + 3 * k * k * (p3.x - p2.x);
      const dy = 3 * inv * inv * (p1.y - p0.y) + 6 * inv * k * (p2.y - p1.y) + 3 * k * k * (p3.y - p2.y);
      return { x, y, ang: Math.atan2(dy, dx) };
    };

    // ---- 横竖版完全独立的几何拓扑（导流挡板与分岔切线严丝合缝共线对齐） ----
    const padX = Math.round((wide ? 84 : 58) * u);
    const railW = Math.round((wide ? 78 : 112) * u);

    const geom = wide
      ? (() => {
        const entryStart = { x: 64 * u, y: 580 * u };
        const sensorPt = { x: 510 * u, y: 580 * u };
        const pivot = { x: 706 * u, y: 580 * u };
        const laneYs = [328 * u, 580 * u, 832 * u];
        const laneEndX = 1458 * u;
        const angles = [-0.42, 0.0, 0.42]; // 挡板精准沿各支路起始切线指向
        const branches = laneYs.map((ly, idx) => {
          const a = angles[idx];
          return {
            p0: pivot,
            p1: { x: pivot.x + Math.cos(a) * 240 * u, y: pivot.y + Math.sin(a) * 240 * u },
            p2: { x: laneEndX - 240 * u, y: ly },
            p3: { x: laneEndX, y: ly },
          };
        });
        return { entryStart, sensorPt, pivot, branches, angles, laneEndX, laneYs, baseAng: 0, bladeLen: 158 * u };
      })()
      : (() => {
        const cx = w / 2;
        const entryStart = { x: cx, y: 266 * u };
        const sensorPt = { x: cx, y: 552 * u };
        const pivot = { x: cx, y: 742 * u };
        const laneXs = [212 * u, cx, 868 * u];
        const laneEndY = 1488 * u;
        const angles = [Math.PI / 2 + 0.42, Math.PI / 2, Math.PI / 2 - 0.42];
        const branches = laneXs.map((lx, idx) => {
          const a = angles[idx];
          return {
            p0: pivot,
            p1: { x: pivot.x + Math.cos(a) * 240 * u, y: pivot.y + Math.sin(a) * 240 * u },
            p2: { x: lx, y: laneEndY - 230 * u },
            p3: { x: lx, y: laneEndY },
          };
        });
        return { entryStart, sensorPt, pivot, branches, angles, laneEndY, laneXs, baseAng: Math.PI / 2, bladeLen: 162 * u };
      })();

    // 计算某时刻 t 的导流挡板目标角、当前角与传感器触发信息
    const getSwitchState = (t) => {
      let curAng = geom.angles[1]; // 默认归中
      let activeLane = 1;
      let switching = false;
      let prevAng = geom.angles[1];
      let sensorFlash = 0;
      let sensorLane = -1;

      for (const job of JOBS) {
        if (Math.abs(t - job.tSense) < 0.28) {
          const f = 1 - Math.abs(t - job.tSense) / 0.28;
          if (f > sensorFlash) {
            sensorFlash = f;
            sensorLane = job.lane;
          }
        }
        const targetAng = geom.angles[job.lane];
        if (t >= job.swEnd) {
          curAng = targetAng;
          prevAng = targetAng;
          activeLane = job.lane;
          switching = false;
        } else if (t >= job.swStart) {
          const k = clamp((t - job.swStart) / (job.swEnd - job.swStart));
          // 轻微机械阻尼过冲锁定（真实电机舵机质感）
          const e = ease.back(k);
          curAng = lerp(prevAng, targetAng, e);
          activeLane = job.lane;
          switching = true;
          break;
        } else {
          break;
        }
      }
      return { curAng, activeLane, switching, sensorFlash, sensorLane };
    };

    // 计算单个工单在 t 秒的位置与姿态
    const getJobPose = (job, t) => {
      if (t < job.tStart) return { visible: false, state: "wait" };
      if (t <= job.tFork) {
        const k = clamp((t - job.tStart) / (job.tFork - job.tStart));
        const x = lerp(geom.entryStart.x, geom.pivot.x, k);
        const y = lerp(geom.entryStart.y, geom.pivot.y, k);
        return { visible: true, state: "main", x, y, ang: geom.baseAng, k };
      }
      if (t <= job.tDone) {
        const k = clamp((t - job.tFork) / (job.tDone - job.tFork));
        const b = geom.branches[job.lane];
        const pt = bezier(b.p0, b.p1, b.p2, b.p3, k);
        // 驶入末端闸口时轻微减速并淡入接收槽
        const fadeOut = k > 0.88 ? 1 - (k - 0.88) / 0.12 : 1;
        return { visible: true, state: "branch", x: pt.x, y: pt.y, ang: pt.ang, k, alpha: fadeOut };
      }
      return { visible: false, state: "done" };
    };

    // ---- 构建顶部标题与三通道实时计数 DOM（无塑料框，克制工业仪表丝印） ----
    const uiLayer = el(root, { position: "absolute", inset: 0, pointerEvents: "none" });

    // 顶部标题区
    const headTop = (wide ? 46 : 64) * u;
    const header = el(uiLayer, {
      position: "absolute", left: padX, top: headTop, right: padX,
      display: "flex", alignItems: "flex-start", justifyContent: "space-between",
      borderBottom: `${Math.max(1, 1.5 * u).toFixed(1)}px solid ${D.rgba(INK, 0.14)}`,
      paddingBottom: (wide ? 20 : 24) * u,
    });
    const titleCol = el(header, { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8 * u, minWidth: 0, flex: 1 });
    const titleEl = el(titleCol, {
      display: "inline-block", fontWeight: 900, lineHeight: 1.08, letterSpacing: "-0.015em",
      color: INK, whiteSpace: "nowrap",
    }, titleText);
    const subEl = el(titleCol, {
      display: "inline-block", fontWeight: 400, lineHeight: 1.35, color: MUTED, whiteSpace: "nowrap",
    }, subText);

    const maxTitleW = wide ? w * 0.62 : w - padX * 2 - 220 * u;
    fit(titleEl, maxTitleW, 68 * u, (wide ? 54 : 52) * u, 20 * u);
    fit(subEl, maxTitleW, 40 * u, (wide ? 24 : 23) * u, 14 * u);

    // 右上角总分拣读数
    const totalBox = el(header, {
      display: "flex", flexDirection: "column", alignItems: "flex-end",
      flexShrink: 0, marginLeft: 24 * u, gap: 4 * u,
    });
    const totalLabel = el(totalBox, {
      fontSize: (wide ? 19 : 20) * u, fontWeight: 400, letterSpacing: "0.14em",
      color: MUTED, whiteSpace: "nowrap",
    }, "已分流 / 总量");
    const totalVal = el(totalBox, {
      fontSize: (wide ? 46 : 44) * u, fontWeight: 900, lineHeight: 1,
      fontVariantNumeric: "tabular-nums", color: INK, whiteSpace: "nowrap",
    }, "0 / 7");

    // 三条通道的接收端计数器（横版排在右侧，竖版并列排在底部）
    const laneUIs = laneNames.map((name, idx) => {
      const col = laneColors[idx];
      const box = el(uiLayer, {
        position: "absolute",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        color: INK,
        borderLeft: wide ? `${(5 * u).toFixed(1)}px solid ${col}` : "none",
        borderTop: wide ? "none" : `${(5 * u).toFixed(1)}px solid ${col}`,
        background: D.rgba(D.mix(BG, "#FFFFFF", 0.05), 0.72),
      });

      if (wide) {
        const bw = 376 * u;
        const bh = 164 * u;
        set(box, {
          left: (1458 * u).toFixed(1) + "px",
          top: (geom.laneYs[idx] - bh / 2).toFixed(1) + "px",
          width: bw.toFixed(1) + "px",
          height: bh.toFixed(1) + "px",
          padding: `${(18 * u).toFixed(1)}px ${(24 * u).toFixed(1)}px`,
        });
      } else {
        const bw = 304 * u;
        const bh = 248 * u;
        set(box, {
          left: (geom.laneXs[idx] - bw / 2).toFixed(1) + "px",
          top: (1488 * u).toFixed(1) + "px",
          width: bw.toFixed(1) + "px",
          height: bh.toFixed(1) + "px",
          padding: `${(20 * u).toFixed(1)}px ${(20 * u).toFixed(1)}px`,
        });
      }

      const topRow = el(box, {
        display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 * u,
      });
      const nameEl = el(topRow, {
        fontWeight: 900, letterSpacing: "0.02em", color: INK, whiteSpace: "nowrap",
      }, name);
      const codeEl = el(topRow, {
        fontSize: (wide ? 19 : 18) * u, fontWeight: 400, letterSpacing: "0.10em",
        color: col, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", flexShrink: 0,
      }, `CH-0${idx + 1}`);
      fit(nameEl, wide ? 210 * u : 168 * u, 42 * u, (wide ? 32 : 28) * u, 16 * u);

      const midRow = el(box, {
        display: "flex", alignItems: "baseline", justifyContent: "space-between",
      });
      const countEl = el(midRow, {
        fontSize: (wide ? 64 : 68) * u, fontWeight: 900, lineHeight: 1,
        fontVariantNumeric: "tabular-nums", color: INK,
      }, "0");
      const plusEl = el(midRow, {
        fontSize: (wide ? 28 : 26) * u, fontWeight: 900, color: col,
        opacity: 0, fontVariantNumeric: "tabular-nums",
      }, "+1");

      // 底部已归档工单小格指示条
      const slotRow = el(box, {
        display: "flex", alignItems: "center", gap: 8 * u, height: 14 * u,
      });
      const slots = [0, 1, 2].map(() => el(slotRow, {
        flex: 1, height: Math.max(6, 10 * u), background: D.rgba(INK, 0.11),
      }));

      const pctEl = el(box, {
        fontSize: (wide ? 17 : 18) * u, fontWeight: 400, letterSpacing: "0.06em",
        color: MUTED, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap",
      }, "占比 0%");

      return { box, countEl, plusEl, slots, pctEl, col };
    });

    // 底部状态刻线文字
    const footerEl = el(uiLayer, {
      position: "absolute", left: padX, right: padX,
      bottom: (wide ? 34 : 64) * u,
      display: "flex", alignItems: "center", justifyContent: "space-between",
      color: MUTED, fontSize: (wide ? 20 : 21) * u, letterSpacing: "0.08em",
      borderTop: `${Math.max(1, 1.2 * u).toFixed(1)}px solid ${D.rgba(INK, 0.1)}`,
      paddingTop: (wide ? 12 : 18) * u,
    });
    const statusText = el(footerEl, { fontWeight: 400, whiteSpace: "nowrap" }, "待机监测");
    const angleText = el(footerEl, { fontWeight: 900, color: INK, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }, "挡板 0.0°");

    // ---- 绘制精密工程网格背景 ----
    const drawBackground = () => {
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, w, h);
      if (grainPattern) {
        ctx.fillStyle = grainPattern;
        ctx.fillRect(0, 0, w, h);
      }
      // 细腻暗房坐标网格
      const step = (wide ? 72 : 68) * u;
      ctx.strokeStyle = D.rgba(INK, 0.036);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = step; x < w; x += step) {
        ctx.moveTo(x.toFixed(1), 0);
        ctx.lineTo(x.toFixed(1), h);
      }
      for (let y = step; y < h; y += step) {
        ctx.moveTo(0, y.toFixed(1));
        ctx.lineTo(w, y.toFixed(1));
      }
      ctx.stroke();

      // 机械分岔区轻柔环境聚光（固定常量径向渐变）
      const glow = ctx.createRadialGradient(
        geom.pivot.x, geom.pivot.y, 40 * u,
        geom.pivot.x, geom.pivot.y, (wide ? 540 : 480) * u
      );
      glow.addColorStop(0, D.rgba("#FFFFFF", 0.055));
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    };

    // 绘制实体金属输送导轨（外缘护栏 + 暗槽底 + 中心导引线）
    const strokePath = (branch) => {
      ctx.beginPath();
      ctx.moveTo(branch.p0.x, branch.p0.y);
      ctx.bezierCurveTo(branch.p1.x, branch.p1.y, branch.p2.x, branch.p2.y, branch.p3.x, branch.p3.y);
    };

    const drawTracks = (sw, t, arriveFlash) => {
      // 主轨道
      ctx.save();
      ctx.lineCap = "butt";
      ctx.lineJoin = "round";
      // 外金属边框
      ctx.strokeStyle = RAIL_METAL;
      ctx.lineWidth = railW + 14 * u;
      ctx.beginPath();
      ctx.moveTo(geom.entryStart.x, geom.entryStart.y);
      ctx.lineTo(geom.pivot.x, geom.pivot.y);
      ctx.stroke();
      // 内凹轨道暗槽
      ctx.strokeStyle = RAIL_DARK;
      ctx.lineWidth = railW;
      ctx.beginPath();
      ctx.moveTo(geom.entryStart.x, geom.entryStart.y);
      ctx.lineTo(geom.pivot.x, geom.pivot.y);
      ctx.stroke();
      // 入料口端帽
      ctx.fillStyle = RAIL_METAL;
      if (wide) {
        ctx.fillRect(geom.entryStart.x - 4 * u, geom.entryStart.y - (railW + 14 * u) / 2, 6 * u, railW + 14 * u);
      } else {
        ctx.fillRect(geom.entryStart.x - (railW + 14 * u) / 2, geom.entryStart.y - 4 * u, railW + 14 * u, 6 * u);
      }
      // 传送带纹理短刻痕（随时间均匀前进，呈现工业传送动感）
      ctx.strokeStyle = D.rgba(INK, 0.14);
      ctx.lineWidth = Math.max(1.5, 2.2 * u);
      const beltStep = 34 * u;
      const offset = ((t * 210 * u) % beltStep);
      const totalLen = wide
        ? geom.pivot.x - geom.entryStart.x
        : geom.pivot.y - geom.entryStart.y;
      for (let d = offset; d < totalLen; d += beltStep) {
        if (wide) {
          const x = geom.entryStart.x + d;
          ctx.beginPath();
          ctx.moveTo(x.toFixed(1), (geom.pivot.y - railW * 0.34).toFixed(1));
          ctx.lineTo(x.toFixed(1), (geom.pivot.y + railW * 0.34).toFixed(1));
          ctx.stroke();
        } else {
          const y = geom.entryStart.y + d;
          ctx.beginPath();
          ctx.moveTo((geom.pivot.x - railW * 0.34).toFixed(1), y.toFixed(1));
          ctx.lineTo((geom.pivot.x + railW * 0.34).toFixed(1), y.toFixed(1));
          ctx.stroke();
        }
      }

      // 三条分支轨道：先画非活动轨道，最后画当前活动轨道，保证活动通道边线完整连续
      const order = [0, 1, 2].sort((a, b) => (a === sw.activeLane ? 1 : b === sw.activeLane ? -1 : a - b));
      for (const i of order) {
        const b = geom.branches[i];
        const isTarget = i === sw.activeLane;
        const col = laneColors[i];

        ctx.strokeStyle = isTarget ? D.mix(RAIL_METAL, col, 0.62) : RAIL_METAL;
        ctx.lineWidth = railW + 12 * u;
        strokePath(b);
        ctx.stroke();

        ctx.strokeStyle = RAIL_DARK;
        ctx.lineWidth = railW;
        strokePath(b);
        ctx.stroke();

        // 导引灯带中心线
        ctx.save();
        ctx.strokeStyle = isTarget ? col : D.rgba(col, 0.24);
        ctx.lineWidth = isTarget ? 4.5 * u : 2.5 * u;
        ctx.setLineDash([16 * u, 14 * u]);
        ctx.lineDashOffset = -(t * 140 * u);
        strokePath(b);
        ctx.stroke();
        ctx.restore();

        // 通道终点发光闸口（齐平嵌入接收卡片内侧）
        const ex = b.p3.x;
        const ey = b.p3.y;
        const fl = arriveFlash[i] || 0;
        ctx.fillStyle = fl > 0.05 ? D.mix(col, "#FFFFFF", fl * 0.55) : (isTarget ? col : D.rgba(col, 0.5));
        if (wide) {
          ctx.fillRect((ex - 6 * u).toFixed(1), (ey - railW * 0.5).toFixed(1), (8 * u).toFixed(1), railW.toFixed(1));
        } else {
          ctx.fillRect((ex - railW * 0.5).toFixed(1), (ey - 6 * u).toFixed(1), railW.toFixed(1), (8 * u).toFixed(1));
        }
      }
      ctx.restore();
    };

    // 绘制光电识别传感器闸门（明确传达“先识别、再转向”）
    const drawSensorGate = (sw) => {
      const sx = geom.sensorPt.x;
      const sy = geom.sensorPt.y;
      const activeCol = sw.sensorLane >= 0 ? laneColors[sw.sensorLane] : D.rgba(INK, 0.32);

      // 细激光识别扫描线
      ctx.save();
      ctx.strokeStyle = sw.sensorFlash > 0.05 ? activeCol : D.rgba(INK, 0.26);
      ctx.lineWidth = (sw.sensorFlash > 0.05 ? 4 : 2) * u;
      ctx.beginPath();
      if (wide) {
        ctx.moveTo(sx, sy - railW * 0.72);
        ctx.lineTo(sx, sy + railW * 0.72);
      } else {
        ctx.moveTo(sx - railW * 0.72, sy);
        ctx.lineTo(sx + railW * 0.72, sy);
      }
      ctx.stroke();

      // 两侧传感器金属模块
      ctx.fillStyle = "#2A333D";
      ctx.strokeStyle = activeCol;
      ctx.lineWidth = 2 * u;
      if (wide) {
        ctx.fillRect(sx - 12 * u, sy - railW * 0.92, 24 * u, 24 * u);
        ctx.strokeRect(sx - 12 * u, sy - railW * 0.92, 24 * u, 24 * u);
        ctx.fillRect(sx - 12 * u, sy + railW * 0.92 - 24 * u, 24 * u, 24 * u);
        ctx.strokeRect(sx - 12 * u, sy + railW * 0.92 - 24 * u, 24 * u, 24 * u);
        D.text(ctx, "光电识别门", sx, sy - railW * 1.12, 18 * u, sw.sensorFlash > 0.08 ? activeCol : MUTED, {
          align: "center", base: "alphabetic", weight: 900, space: 1.2 * u,
        });
      } else {
        ctx.fillRect(sx - railW * 0.92, sy - 12 * u, 24 * u, 24 * u);
        ctx.strokeRect(sx - railW * 0.92, sy - 12 * u, 24 * u, 24 * u);
        ctx.fillRect(sx + railW * 0.92 - 24 * u, sy - 12 * u, 24 * u, 24 * u);
        ctx.strokeRect(sx + railW * 0.92 - 24 * u, sy - 12 * u, 24 * u, 24 * u);
        D.text(ctx, "光电识别门", sx + railW * 1.14, sy + 6 * u, 19 * u, sw.sensorFlash > 0.08 ? activeCol : MUTED, {
          align: "left", base: "alphabetic", weight: 900, space: 1 * u,
        });
      }
      ctx.restore();
    };

    // 拆分为底盘（工单下）与双片导臂（工单两侧上方，夹持感更强）
    const drawDiverterBase = (sw) => {
      const px = geom.pivot.x;
      const py = geom.pivot.y;
      const hubR = (wide ? 66 : 74) * u;

      ctx.save();
      ctx.fillStyle = D.mix(BG, "#1F262E", 0.92);
      ctx.beginPath();
      ctx.arc(px, py, hubR + 24 * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = D.rgba(INK, 0.22);
      ctx.lineWidth = 2 * u;
      ctx.stroke();

      // 三个目标角度定位刻度钉
      for (let i = 0; i < 3; i++) {
        const a = geom.angles[i];
        const tx = px + Math.cos(a) * (hubR + 12 * u);
        const ty = py + Math.sin(a) * (hubR + 12 * u);
        ctx.fillStyle = i === sw.activeLane ? laneColors[i] : D.rgba(INK, 0.22);
        ctx.beginPath();
        ctx.arc(tx, ty, (i === sw.activeLane ? 6.5 : 4) * u, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawDiverterArms = (sw) => {
      const px = geom.pivot.x;
      const py = geom.pivot.y;
      const col = laneColors[sw.activeLane];

      ctx.save();
      // 旋转导流挡板（双片机械护臂，宽于工单两侧形成精准夹引通道）
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(sw.curAng);
      const bl = geom.bladeLen;
      const halfGate = railW * 0.48;
      // 固定投影偏移
      ctx.fillStyle = "rgba(0,0,0,0.42)";
      ctx.fillRect(10 * u, -halfGate - 11 * u + 5 * u, bl - 10 * u, 11 * u);
      ctx.fillRect(10 * u, halfGate + 5 * u, bl - 10 * u, 11 * u);
      // 上下金属导臂
      const armGrad = ctx.createLinearGradient(0, -halfGate - 12 * u, 0, halfGate + 12 * u);
      armGrad.addColorStop(0, "#6E7F91");
      armGrad.addColorStop(0.5, "#C7D2DC");
      armGrad.addColorStop(1, "#5A6978");
      ctx.fillStyle = armGrad;
      ctx.fillRect(10 * u, -halfGate - 12 * u, bl - 10 * u, 12 * u);
      ctx.fillRect(10 * u, halfGate, bl - 10 * u, 12 * u);
      // 导向色标嵌条
      ctx.fillStyle = col;
      ctx.fillRect(28 * u, -halfGate - 8 * u, bl - 44 * u, 4 * u);
      ctx.fillRect(28 * u, halfGate + 4 * u, bl - 44 * u, 4 * u);
      // 末端导向三角尖
      ctx.beginPath();
      ctx.moveTo(bl, -halfGate - 14 * u);
      ctx.lineTo(bl + 16 * u, -halfGate - 6 * u);
      ctx.lineTo(bl, -halfGate + 2 * u);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(bl, halfGate - 2 * u);
      ctx.lineTo(bl + 16 * u, halfGate + 6 * u);
      ctx.lineTo(bl, halfGate + 14 * u);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 枢轴侧边状态指示灯（偏置在轨道外侧避免遮住经过枢轴的工单文字）
      const ledX = wide ? px - 46 * u : px + 58 * u;
      const ledY = wide ? py - 56 * u : py - 46 * u;
      ctx.fillStyle = "#1D242C";
      ctx.beginPath();
      ctx.arc(ledX, ledY, 13 * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.8 * u;
      ctx.stroke();
      ctx.fillStyle = sw.switching ? "#FFFFFF" : col;
      ctx.beginPath();
      ctx.arc(ledX, ledY, 4.5 * u, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    // 绘制带真实类别标签与编号的数据工单块（横竖版独立排版，绝不挤边或冲出）
    const drawJobTicket = (job, pose) => {
      if (!pose.visible) return;
      const col = laneColors[job.lane];
      const lbl = laneNames[job.lane];

      ctx.save();
      ctx.globalAlpha = pose.alpha !== undefined ? pose.alpha : 1;
      ctx.translate(pose.x, pose.y);

      if (wide) {
        ctx.rotate(pose.ang);
        const tw = 148 * u;
        const th = 58 * u;
        ctx.fillStyle = "rgba(0,0,0,0.44)";
        ctx.fillRect(-tw / 2 + 4 * u, -th / 2 + 5 * u, tw, th);
        ctx.fillStyle = "#F4F1EA";
        ctx.fillRect(-tw / 2, -th / 2, tw, th);
        ctx.fillStyle = col;
        ctx.fillRect(-tw / 2, -th / 2, 11 * u, th);
        ctx.strokeStyle = D.rgba("#111519", 0.22);
        ctx.lineWidth = 1.5 * u;
        ctx.strokeRect(-tw / 2, -th / 2, tw, th);

        const fLbl = D.fit(ctx, lbl, tw - 30 * u, 21 * u, 11 * u, 900);
        D.text(ctx, lbl, -tw / 2 + 20 * u, -8 * u, fLbl, "#14181D", { align: "left", base: "middle", weight: 900 });
        D.text(ctx, job.id, -tw / 2 + 20 * u, 14 * u, 14 * u, D.mix("#14181D", "#F4F1EA", 0.46), { align: "left", base: "middle", weight: 400 });
      } else {
        // 竖版：卡片宽于文字横向正放，微随弯道偏转但绝不竖倒难读
        const lean = clamp((pose.ang - Math.PI / 2) * 0.45, -0.22, 0.22);
        ctx.rotate(lean);
        const tw = 104 * u;
        const th = 68 * u;
        ctx.fillStyle = "rgba(0,0,0,0.44)";
        ctx.fillRect(-tw / 2 + 4 * u, -th / 2 + 5 * u, tw, th);
        ctx.fillStyle = "#F4F1EA";
        ctx.fillRect(-tw / 2, -th / 2, tw, th);
        ctx.fillStyle = col;
        ctx.fillRect(-tw / 2, -th / 2, tw, 9 * u);
        ctx.strokeStyle = D.rgba("#111519", 0.22);
        ctx.lineWidth = 1.5 * u;
        ctx.strokeRect(-tw / 2, -th / 2, tw, th);

        const fLbl = D.fit(ctx, lbl, tw - 16 * u, 21 * u, 10 * u, 900);
        D.text(ctx, lbl, 0, -2 * u, fLbl, "#14181D", { align: "center", base: "middle", weight: 900 });
        D.text(ctx, job.id, 0, 19 * u, 14 * u, D.mix("#14181D", "#F4F1EA", 0.46), { align: "center", base: "middle", weight: 400 });
      }
      ctx.restore();
    };

    // 底部细时间轴进度条
    const drawProgress = (t) => {
      const y = h - (wide ? 16 : 36) * u;
      const x0 = padX;
      const x1 = w - padX;
      ctx.fillStyle = D.rgba(INK, 0.08);
      ctx.fillRect(x0, y, x1 - x0, Math.max(2, 2.5 * u));
      ctx.fillStyle = laneColors[0];
      ctx.fillRect(x0, y, (x1 - x0) * clamp(t / DUR), Math.max(2, 2.5 * u));
    };

    return {
      facts: () => ({ duration: DUR, poster: 4.8, jobs: JOBS.length, wide }),
      seek(t) {
        const sw = getSwitchState(t);

        // 先统计各通道实时完成数与最新 "+1" 脉冲动画
        const counts = [0, 0, 0];
        const pulses = [0, 0, 0];
        let totalDone = 0;

        for (const job of JOBS) {
          if (t >= job.tDone) {
            counts[job.lane] += 1;
            totalDone += 1;
            const dt = t - job.tDone;
            if (dt < 0.72) pulses[job.lane] = Math.max(pulses[job.lane], 1 - dt / 0.72);
          }
        }

        drawBackground();
        drawTracks(sw, t, pulses);
        drawDiverterBase(sw);
        drawSensorGate(sw);

        for (const job of JOBS) {
          const pose = getJobPose(job, t);
          drawJobTicket(job, pose);
        }

        drawDiverterArms(sw);

        // 顶部总数与状态文字
        totalVal.textContent = `${totalDone} / ${JOBS.length}`;
        const deg = (((sw.curAng - geom.baseAng) * 180) / Math.PI).toFixed(1);
        angleText.textContent = `挡板 ${deg}° · 锁定 ${laneNames[sw.activeLane]}`;
        if (totalDone >= JOBS.length) {
          statusText.textContent = "本批 7 件工单分拣完毕 · 准确率 100%";
        } else if (sw.switching) {
          statusText.textContent = `光电预检命中 → 导流挡板正在转向「${laneNames[sw.activeLane]}」`;
        } else {
          statusText.textContent = `导流已锁定 → 通道「${laneNames[sw.activeLane]}」接收中`;
        }

        // 更新右侧/底部通道计数与归档色格
        for (let i = 0; i < 3; i++) {
          const ui = laneUIs[i];
          const isTarget = i === sw.activeLane;
          const pct = totalDone > 0 ? Math.round((counts[i] / totalDone) * 100) : 0;
          ui.countEl.textContent = String(counts[i]);
          ui.pctEl.textContent = `占比 ${pct}%`;
          ui.plusEl.style.opacity = pulses[i].toFixed(3);
          ui.plusEl.style.transform = `translateY(${lerp(0, -14 * u, 1 - pulses[i]).toFixed(1)}px)`;
          ui.box.style.background = isTarget
            ? D.rgba(D.mix(BG, ui.col, 0.14), 0.86)
            : D.rgba(D.mix(BG, "#FFFFFF", 0.045), 0.70);
          for (let s = 0; s < ui.slots.length; s++) {
            ui.slots[s].style.background = s < counts[i] ? ui.col : D.rgba(INK, 0.11);
          }
        }

        drawProgress(t);
      },
    };
  },
});
