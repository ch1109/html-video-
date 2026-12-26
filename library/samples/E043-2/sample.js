/* E043-2 声学工坊新品活字刚体落字海报：刚体落字实际应用样片（确定性物理帧表预演）
 * 严格遵循铁律：
 *   1. 初始化用固定种子 AVSLook.rng(4302) 与固定步长 dt = 1/120 预演完整轨迹并缓存 frames 数组；
 *   2. seek(t) 仅做帧表线性插值读取 (x, y, rot)，绝无状态累积；
 *   3. 零动态 filter: blur、零动态插值 boxShadow，全部坐标/字号 .toFixed(1)。 */
AVSLook.sample("E043-2", {
  duration: 7.5,
  create({ root, w, h, params: p, wide }) {
    const { el, set, seg, ease, lerp, clamp, rng, glyphs, fit } = AVSLook;
    const D = AVSDraw;
    const u = Math.min(w, h) / 1080;
    const ACC = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(p.accent || "") ? p.accent : "#D9623B";
    const BG = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(p.bg || "") ? p.bg : "#141311";
    const DUR = 7.5;
    const DT = 1 / 120;
    const STEPS = Math.ceil(DUR / DT) + 1;

    root.style.background = BG;
    const ctx = D.canvas(root, w, h);

    // 字符拆分（过滤空串并设安全上限）
    const g1 = glyphs(String(p.line1 || "静默发声").trim()).slice(0, 6);
    const g2 = glyphs(String(p.line2 || "重塑听感边界").trim()).slice(0, 8);
    const allChars = g1.length ? g1 : ["静", "默", "发", "声"];
    const subChars = g2.length ? g2 : ["重", "塑", "听", "感", "边", "界"];

    // 横竖版独立字模尺寸与底线布局
    const padX = Math.round((wide ? 110 : 72) * u);
    const usableW = w - padX * 2;
    const tileGap = Math.round((wide ? 26 : 18) * u);
    const tileSize1 = Math.min(
      Math.round((wide ? 228 : 196) * u),
      Math.floor((usableW - tileGap * Math.max(0, allChars.length - 1)) / allChars.length)
    );
    const tileGap2 = Math.round((wide ? 16 : 14) * u);
    const tileSize2 = Math.min(
      Math.round((wide ? 114 : 112) * u),
      Math.floor((usableW - tileGap2 * Math.max(0, subChars.length - 1)) / subChars.length)
    );

    const floorY1 = Math.round(h * (wide ? 0.56 : 0.45));
    const floorY2 = Math.round(floorY1 + tileSize2 + (wide ? 48 : 44) * u);

    const row1W = allChars.length * tileSize1 + (allChars.length - 1) * tileGap;
    const row1StartX = (w - row1W) / 2 + tileSize1 / 2;
    const row2W = subChars.length * tileSize2 + (subChars.length - 1) * tileGap2;
    const row2StartX = (w - row2W) / 2 + tileSize2 / 2;

    // ---- 固定种子 + dt=1/120 物理预演生成确定性帧表 ----
    const rand = rng(4302);
    const bodies = [];
    const pushBody = (ch, tx, ty, size, dropAt, isAccent, batchIdx) => {
      bodies.push({
        ch,
        size,
        isAccent,
        batchIdx,
        tx,
        ty,                     // 落定中心 y
        floorY: ty + size / 2,  // 底线 y
        dropAt,
        // 初始位置（高空微偏 + 初倾角）
        x: tx + (rand() - 0.5) * 46 * u,
        y: -size * 0.9 - rand() * 140 * u,
        vx: (rand() - 0.5) * 85 * u,
        vy: 0,
        rot: (rand() - 0.5) * 0.55,
        vrot: (rand() - 0.5) * 2.6,
        restitution: 0.36 + rand() * 0.14,
        gravity: (2850 + rand() * 240) * u,
        bounces: 0,
        impactTimes: [],
        frames: new Float32Array(STEPS * 3), // [x, y, rot] * STEPS
      });
    };

    allChars.forEach((ch, i) => {
      pushBody(ch, row1StartX + i * (tileSize1 + tileGap), floorY1 - tileSize1 / 2, tileSize1, 0.25 + i * 0.14, i === allChars.length - 1, 0);
    });
    subChars.forEach((ch, i) => {
      pushBody(ch, row2StartX + i * (tileSize2 + tileGap2), floorY2 - tileSize2 / 2, tileSize2, 1.85 + i * 0.08, false, 1);
    });

    // 执行确定性刚体碰撞积分（只运行一次！）
    const dustEvents = [];
    for (let s = 0; s < STEPS; s++) {
      const t = s * DT;
      for (const b of bodies) {
        if (t < b.dropAt) {
          b.frames[s * 3] = b.x;
          b.frames[s * 3 + 1] = b.y;
          b.frames[s * 3 + 2] = b.rot;
          continue;
        }
        // 重力下落与底线刚体碰撞
        b.vy += b.gravity * DT;
        b.x += b.vx * DT;
        b.y += b.vy * DT;
        b.rot += b.vrot * DT;

        const maxY = b.floorY - b.size / 2;
        if (b.y >= maxY) {
          b.y = maxY;
          if (b.vy > 180 * u) {
            if (b.bounces < 3) {
              dustEvents.push({ t, x: b.x, y: b.floorY, power: clamp(b.vy / (1500 * u), 0.25, 1.0), seed: Math.round(b.tx + b.bounces * 97) });
            }
            b.vy = -b.vy * b.restitution;
            b.vx *= 0.62;
            // 落地冲击偏转角速度，展现刚体歪斜弹跳质感
            const tiltSign = b.rot >= 0 ? -1 : 1;
            b.vrot = b.vrot * 0.48 + tiltSign * clamp(Math.abs(b.vy) / (900 * u), 0.2, 1.1) * 1.4;
            b.bounces += 1;
          } else {
            b.vy = 0;
            b.vx *= 0.85;
            b.vrot *= 0.82;
          }
        }
        // 空气阻尼
        b.vx *= 0.996;
        b.vrot *= 0.992;

        // 停稳后磁吸扶正（第一批 3.65–4.25s，第二批 4.10–4.65s）
        const snapA = b.batchIdx === 0 ? 3.55 : 4.05;
        const snapB = snapA + 0.58;
        const snapK = seg(t, snapA, snapB, ease.out5);
        const fx = lerp(b.x, b.tx, snapK);
        const fy = lerp(b.y, b.ty, snapK);
        const fr = lerp(b.rot, 0, snapK);

        b.frames[s * 3] = fx;
        b.frames[s * 3 + 1] = fy;
        b.frames[s * 3 + 2] = fr;
      }
    }

    // 预生成静景细颗粒底纹
    const bgTex = D.paint(w, h, (c, bw, bh) => {
      const r = rng(2043);
      const grad = c.createRadialGradient(bw * 0.5, bh * 0.35, 30 * u, bw * 0.5, bh * 0.5, Math.max(bw, bh) * 0.8);
      grad.addColorStop(0, "#24211D");
      grad.addColorStop(0.6, BG);
      grad.addColorStop(1, "#0B0A09");
      c.fillStyle = grad;
      c.fillRect(0, 0, bw, bh);
      // 极克制建筑声学吸音细竖纹
      c.fillStyle = "rgba(244,239,230,0.025)";
      const step = Math.round(28 * u);
      for (let x = 0; x < bw; x += step) c.fillRect(x, 0, 1.2 * u, bh);
      // 少量固定颗粒
      for (let i = 0; i < 2400; i++) {
        c.fillStyle = `rgba(255,248,236,${(r() * 0.024).toFixed(3)})`;
        c.fillRect(r() * bw, r() * bh, 1.5 * u, 1.5 * u);
      }
    });

    // DOM 顶部小标签与底部说明（均用 fit 防溢出）
    const eyebrowEl = el(root, {
      position: "absolute", left: padX, right: padX, top: Math.round((wide ? 66 : 96) * u),
      textAlign: "center", fontSize: Math.round((wide ? 26 : 28) * u), letterSpacing: "0.22em",
      color: "rgba(242,236,225,0.78)", fontWeight: 400, zIndex: 5, whiteSpace: "nowrap", overflow: "hidden",
    }, p.eyebrow || "声学工坊 · 2027 新品发布");
    fit(eyebrowEl, usableW, Math.round(44 * u), Math.round((wide ? 26 : 28) * u), Math.round(16 * u));

    const subEl = el(root, {
      position: "absolute", left: padX, right: padX, top: Math.round(floorY2 + (wide ? 64 : 84) * u),
      textAlign: "center", fontSize: Math.round((wide ? 28 : 30) * u), lineHeight: 1.5,
      color: "rgba(242,236,225,0.78)", fontWeight: 400, zIndex: 5,
    }, p.sub || "实心铝腔体与双分频单元，落字成章，精准定音。");
    const maxSubH = h - (floorY2 + Math.round((wide ? 110 : 140) * u));
    let subSz = Math.round((wide ? 28 : 30) * u);
    while (subSz > Math.round(18 * u) && subEl.scrollHeight > maxSubH) {
      subSz = Math.max(Math.round(18 * u), Math.floor(subSz * 0.92));
      subEl.style.fontSize = subSz + "px";
    }

    // 读取帧表插值工具
    const readFrame = (b, t) => {
      const f = clamp(t / DT, 0, STEPS - 1);
      const i0 = Math.floor(f);
      const i1 = Math.min(STEPS - 1, i0 + 1);
      const k = f - i0;
      return {
        x: lerp(b.frames[i0 * 3], b.frames[i1 * 3], k),
        y: lerp(b.frames[i0 * 3 + 1], b.frames[i1 * 3 + 1], k),
        rot: lerp(b.frames[i0 * 3 + 2], b.frames[i1 * 3 + 2], k),
      };
    };

    const drawTile = (b, pos) => {
      const sz = b.size;
      const r = Math.round(sz * 0.08);
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(pos.rot);

      // 固定常量偏移落影（不做动态模糊插值）
      ctx.fillStyle = "rgba(0,0,0,0.34)";
      ctx.beginPath();
      ctx.roundRect(-sz / 2 + 6 * u, -sz / 2 + 10 * u, sz, sz, r);
      ctx.fill();

      // 活字铜/纸块主体与厚边倒角
      ctx.fillStyle = b.isAccent ? ACC : "#F2ECE1";
      ctx.beginPath();
      ctx.roundRect(-sz / 2, -sz / 2, sz, sz, r);
      ctx.fill();
      ctx.strokeStyle = b.isAccent ? "rgba(255,255,255,0.28)" : "rgba(28,25,21,0.18)";
      ctx.lineWidth = Math.max(1.5, 2 * u);
      ctx.stroke();

      // 底部厚边（铸铁字模重量感）
      ctx.fillStyle = b.isAccent ? "rgba(60,18,8,0.28)" : "rgba(60,52,44,0.16)";
      ctx.beginPath();
      ctx.roundRect(-sz / 2 + 1, sz / 2 - Math.max(6, 10 * u), sz - 2, Math.max(6, 10 * u), r);
      ctx.fill();

      // 汉字主体
      ctx.fillStyle = b.isAccent ? "#FFF9F2" : "#1B1815";
      ctx.font = `900 ${Math.round(sz * 0.62)}px "Noto Sans SC"`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(b.ch, 0, -sz * 0.02);
      ctx.restore();
    };

    return {
      facts: () => ({ bodies: bodies.length, dt: DT, wide, duration: DUR }),
      seek(t) {
        ctx.drawImage(bgTex, 0, 0);

        // 基准导轨与底线刻度（磁吸前后均清晰可见）
        const lineIn = seg(t, 0.0, 0.45, ease.out);
        const rule1W = row1W + 64 * u;
        const rule2W = row2W + 56 * u;
        ctx.save();
        ctx.strokeStyle = "rgba(242,236,225,0.28)";
        ctx.lineWidth = Math.max(1.5, 2 * u);
        ctx.beginPath();
        ctx.moveTo(w / 2 - (rule1W / 2) * lineIn, floorY1);
        ctx.lineTo(w / 2 + (rule1W / 2) * lineIn, floorY1);
        ctx.stroke();

        const line2In = seg(t, 1.55, 1.95, ease.out);
        if (line2In > 0.01) {
          ctx.strokeStyle = "rgba(242,236,225,0.2)";
          ctx.beginPath();
          ctx.moveTo(w / 2 - (rule2W / 2) * line2In, floorY2);
          ctx.lineTo(w / 2 + (rule2W / 2) * line2In, floorY2);
          ctx.stroke();
        }
        ctx.restore();

        // 碰撞激起的确定性微尘粒子（只取决于 t 与事件表）
        for (const ev of dustEvents) {
          const age = t - ev.t;
          if (age < 0 || age > 0.48) continue;
          const p = age / 0.48;
          const dr = rng(ev.seed);
          for (let i = 0; i < 6; i++) {
            const ang = (dr() * 0.8 + 0.1) * Math.PI * (dr() > 0.5 ? 1 : -1);
            const dist = (18 + dr() * 72) * u * ev.power * ease.out(p);
            const px = ev.x + Math.sin(ang) * dist;
            const py = ev.y - Math.abs(Math.cos(ang)) * dist * 0.38;
            ctx.fillStyle = D.rgba("#F2ECE1", (1 - p) * 0.42 * ev.power);
            ctx.beginPath();
            ctx.arc(px, py, (2.2 + dr() * 2.5) * u * (1 - p * 0.5), 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 从确定性帧表插值绘制全部活字刚体
        for (const b of bodies) {
          if (t < b.dropAt) continue;
          drawTile(b, readFrame(b, t));
        }

        // 磁吸对齐时刻轻闪细红基准线标
        const aligned = seg(t, 4.1, 4.65, ease.out);
        if (aligned > 0.01) {
          ctx.fillStyle = ACC;
          ctx.fillRect(w / 2 - 48 * u * aligned, floorY2 + 24 * u, 96 * u * aligned, Math.max(2, 3 * u));
        }

        // 顶部小标与底部说明
        set(eyebrowEl, { opacity: seg(t, 0.05, 0.45, ease.out).toFixed(3) });
        const subIn = seg(t, 4.65, 5.25, ease.out5);
        set(subEl, {
          opacity: subIn.toFixed(3),
          transform: `translateY(${lerp(16 * u, 0, subIn).toFixed(1)}px)`,
        });
      },
    };
  },
});
