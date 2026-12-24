/* S207 纵深展廊：一条直廊被展墙隔开，每面墙中间有门洞，一侧挂展品，一侧写章节。
 * 所有墙都正对相机，按 缩放 = 焦距 / 距离 画出，就是准确的一点透视。首尾相接。 */
AVSLook.sample("S207", {
  duration: 10,
  async create({ root, w, h, params: p, wide, tall }) {
    const { seg, ease, clamp, lerp } = AVSLook, X = AVSDraw, c = X.canvas(root, w, h), n = p.count, u = Math.min(w, h) / 1080;
    const DUR = 10, STEP = 2.3; // 一间的深度，以停机距离为 1
    const TONE = ["#c9d6df", "#ecd0c1", "#cfdcc8", "#d9cfe2", "#ecdfb9"], DEEP = ["#24506f", "#9c3b28", "#35624a", "#5b4078", "#8a6412"], WOOD = "#a9825c", FRAME = "#3a2c22";
    // 展墙的尺寸与排版：横屏左右分置，竖屏上下分置，方形介于两者之间
    const wall = wide ? { w: w * 0.9, h: h * 0.88 } : tall ? { w: w * 0.92, h: h * 0.9 } : { w: w * 0.92, h: h * 0.9 };
    const door = wide ? { x: 0, w: w * 0.235, top: -h * 0.235 } : tall ? { x: 0, w: w * 0.38, top: h * 0.105 } : { x: w * 0.0, w: w * 0.28, top: h * 0.03 };
    const floor = wall.h / 2;
    const art = wide ? { x: -w * 0.288, y: -h * 0.045, w: w * 0.24, h: h * 0.47 } : tall ? { x: 0, y: -h * 0.245, w: w * 0.62, h: h * 0.3 } : { x: -w * 0.215, y: -h * 0.24, w: w * 0.38, h: h * 0.34 };
    const label = wide ? { x: w * 0.165, y: -h * 0.02, w: w * 0.25 } : tall ? { x: -w * 0.41, y: -h * 0.035, w: w * 0.8 } : { x: w * 0.05, y: -h * 0.2, w: w * 0.37 };
    const draw = [
      (g, W, H) => { const s = g.createLinearGradient(0, 0, 0, H); s.addColorStop(0, "#3d6f95"); s.addColorStop(1, "#a9cbd6"); g.fillStyle = s; g.fillRect(0, 0, W, H); g.fillStyle = "#f4c869"; g.beginPath(); g.arc(W * 0.67, H * 0.3, H * 0.09, 0, 7); g.fill();
        [["#5d8ba3", 0.5, 0.16, 1.1], ["#3a677f", 0.64, 0.13, 2.4], ["#1f4256", 0.8, 0.09, 4.2]].forEach(([k, y, a, f], j) => { g.fillStyle = k; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 4) g.lineTo(x, H * (y - a * Math.abs(Math.sin((x / W) * f * 2 + j * 1.7)) - 0.02 * Math.sin((x / W) * 17 + j))); g.lineTo(W, H); g.fill(); }); },
      (g, W, H) => { g.fillStyle = "#b9492f"; g.fillRect(0, 0, W, H); for (let i = 0; i < 9; i++) { g.strokeStyle = i % 3 === 1 ? "#f6dcbc" : i % 3 ? "#8b2f1d" : "#e2805a"; g.lineWidth = H * 0.026; g.beginPath(); g.ellipse(W / 2, H * 0.52, H * (0.05 + i * 0.045), H * (0.05 + i * 0.045) * 0.94, i * 0.2, 0, 7); g.stroke(); } },
      (g, W, H) => { g.fillStyle = "#3f7257"; g.fillRect(0, 0, W, H); const v = [0.22, 0.3, 0.27, 0.42, 0.5, 0.47, 0.66]; v.forEach((q, i) => { const x = W * (0.12 + i * 0.11); g.fillStyle = i === 6 ? "#f4c869" : "#dfe9cf"; g.fillRect(x, H * (0.86 - q), W * 0.075, H * q); }); g.fillStyle = "#234838"; g.fillRect(W * 0.08, H * 0.86, W * 0.84, H * 0.012); },
      (g, W, H) => { const s = g.createLinearGradient(0, 0, W, H); s.addColorStop(0, "#4a3368"); s.addColorStop(1, "#a75f86"); g.fillStyle = s; g.fillRect(0, 0, W, H); for (let i = 7; i > 0; i--) { const k = i / 7; g.fillStyle = X.mix("#f8d9b0", "#5f3f78", k); g.beginPath(); const a = W * 0.36 * k, b = H * 0.62 * k; g.moveTo(W / 2 - a, H * 0.9); g.lineTo(W / 2 - a, H * 0.9 - b + a); g.arc(W / 2, H * 0.9 - b + a, a, Math.PI, 0); g.lineTo(W / 2 + a, H * 0.9); g.fill(); } },
      (g, W, H) => { g.fillStyle = "#e0b64a"; g.fillRect(0, 0, W, H); for (let i = 0; i < 11; i++) { g.strokeStyle = i % 2 ? "#7a5510" : "#fbf0cf"; g.lineWidth = H * 0.016; g.beginPath(); for (let x = 0; x <= W; x += 5) { const q = x / W; g.lineTo(x, H * (0.14 + i * 0.072) + Math.sin(q * 9 + i * 0.5) * H * 0.05 * Math.exp(-((q - 0.5) ** 2) * 9)); } g.stroke(); } },
    ];
    const pics = await Promise.all(Array.from({ length: n }, (_, i) => (p["img" + (i + 1)] ? X.load(p["img" + (i + 1)]) : X.paint(Math.round(art.w * 2), Math.round(art.h * 2), draw[i]))));
    // 每面墙先画成一张图，运动时只缩放，字和画不会逐帧抖动
    const K = 2.4;
    const walls = pics.map((pic, i) => X.paint(Math.ceil(wall.w * K), Math.ceil(wall.h * K), (g) => {
      g.scale(K, K); g.translate(wall.w / 2, wall.h / 2);
      g.beginPath(); g.rect(-wall.w / 2, -wall.h / 2, wall.w, wall.h); g.rect(door.x - door.w / 2, door.top, door.w, floor - door.top); g.clip("evenodd");
      g.fillStyle = TONE[i]; g.fillRect(-wall.w / 2, -wall.h / 2, wall.w, wall.h);
      const lamp = g.createRadialGradient(art.x, art.y - art.h * 0.45, 0, art.x, art.y, Math.max(art.w, art.h) * 1.25);
      lamp.addColorStop(0, "rgba(255,250,235,.85)"); lamp.addColorStop(1, "rgba(255,250,235,0)"); g.fillStyle = lamp; g.fillRect(-wall.w / 2, -wall.h / 2, wall.w, wall.h);
      const low = g.createLinearGradient(0, 0, 0, floor); low.addColorStop(0, "rgba(40,28,20,0)"); low.addColorStop(1, "rgba(40,28,20,.16)"); g.fillStyle = low; g.fillRect(-wall.w / 2, 0, wall.w, floor);
      const m = 11 * u, mat = 26 * u;
      g.save(); g.shadowColor = "rgba(40,28,20,.42)"; g.shadowBlur = 34 * u * K; g.shadowOffsetY = 18 * u * K; g.fillStyle = FRAME; g.fillRect(art.x - art.w / 2 - mat - m, art.y - art.h / 2 - mat - m, art.w + 2 * (mat + m), art.h + 2 * (mat + m)); g.restore();
      g.fillStyle = "#fbf8f0"; g.fillRect(art.x - art.w / 2 - mat, art.y - art.h / 2 - mat, art.w + 2 * mat, art.h + 2 * mat);
      X.cover(g, pic, art.x - art.w / 2, art.y - art.h / 2, art.w, art.h);
      const title = p["t" + (i + 1)], sub = p["s" + (i + 1)], ink = X.mix(DEEP[i], "#000000", 0.12), big = X.fit(g, title, label.w, (wide ? 168 : tall ? 170 : 150) * u, 40 * u), small = X.fit(g, sub, tall ? label.w - big * 2.3 : label.w, 33 * u, 20 * u, 400);
      if (tall) { // 竖屏标题与说明同一行，下面就是门洞
        const tw = X.text(g, title, label.x, label.y + big * 0.86 + 34 * u, big, ink); X.text(g, sub, label.x + tw + 34 * u, label.y + big * 0.86 + 34 * u, small, ink, { weight: 400 });
      } else { X.text(g, title, label.x - big * 0.06, label.y, big, ink); g.fillStyle = ink; g.fillRect(label.x, label.y + 34 * u, 56 * u, 5 * u); X.text(g, sub, label.x, label.y + 34 * u + 62 * u, small, ink, { weight: 400 }); }
      // 门套
      g.strokeStyle = FRAME; g.lineWidth = 26 * u; g.beginPath(); g.moveTo(door.x - door.w / 2, floor); g.lineTo(door.x - door.w / 2, door.top); g.lineTo(door.x + door.w / 2, door.top); g.lineTo(door.x + door.w / 2, floor); g.stroke();
    }));
    const quad = (a, b, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(a[2], a[3]); c.lineTo(b[2], b[3]); c.lineTo(b[0], b[1]); c.fill(); };
    return {
      facts: () => ({ walls: n, holdSec: +(DUR / n * p.hold).toFixed(2) }),
      seek(t) {
        const one = DUR / n, at = (t / one) % n, i0 = Math.floor(at), f = at - i0, go = clamp((f - p.hold) / (1 - p.hold));
        // 停留时仍以极慢速度靠近，穿门时先快后慢落到下一面墙前
        const creep = 0.07, cam = STEP * i0 + lerp(creep * ease.sine(clamp(f / p.hold)), STEP, ease.io(go)) * 1, read = seg(f, 0, p.hold * 0.5, ease.sine) * (1 - seg(f, p.hold * 0.9, p.hold + (1 - p.hold) * 0.42, ease.sine));
        const side = wide ? -1 : tall ? 0 : -0.7, camX = p.path === "sway" ? side * read * w * 0.022 : 0, camY = p.path === "rise" ? lerp(h * 0.045, 0, ease.sine(clamp(f / p.hold))) * (1 - 0) * (go > 0 ? 0 : 1) + h * 0.045 * ease.io(go) : p.path === "sway" && tall ? -read * h * 0.014 : 0;
        const doorY = (door.top + floor) / 2, dive = Math.sin(Math.PI * clamp(go * 1.15)) ** 2 * (go < 0.87 ? 1 : 0), eye = lerp(0, doorY * 0.62, dive); // 穿门时视线落到门洞中央，不撞门楣
        const px = (x, s) => w / 2 + (x - camX) * s, py = (y, s) => h / 2 + (y - camY - eye) * s;
        const fog = (col, d) => X.mix(col, "#f3e9da", clamp((d - 1) / 11) * 0.8);
        c.fillStyle = "#f3e9da"; c.fillRect(0, 0, w, h);
        const first = Math.floor(cam / STEP - 1), H2 = wall.h / 2, W2 = wall.w / 2;
        for (let j = first + 5; j >= first; j--) {
          const far = STEP * j + 1 - cam; // 第 j 面墙的距离
          const near = Math.max(0.06, far - STEP);
          if (far <= 0.06) continue;
          const i = ((j % n) + n) % n, a = 1 / far, b = 1 / near, tone = TONE[i];
          const A = [px(-W2, a), py(-H2, a), px(W2, a), py(H2, a)], B = [px(-W2, b), py(-H2, b), px(W2, b), py(H2, b)];
          // 这一间的地面、顶、两侧
          const plane = (x1, y1, x2, y2, X1, Y1, X2, Y2, col, dark) => { const g = c.createLinearGradient((x1 + x2) / 2, (y1 + y2) / 2, (X1 + X2) / 2, (Y1 + Y2) / 2); g.addColorStop(0, fog(col, far)); g.addColorStop(1, X.mix(fog(col, near), "#2a1d14", dark)); quad([x1, y1, x2, y2], [X1, Y1, X2, Y2], g); };
          plane(A[0], A[3], A[2], A[3], B[0], B[3], B[2], B[3], WOOD, 0.12);
          plane(A[0], A[1], A[2], A[1], B[0], B[1], B[2], B[1], "#fbf6ea", 0.05);
          plane(A[0], A[1], A[0], A[3], B[0], B[1], B[0], B[3], X.mix(tone, "#5a4a3e", 0.16), 0.1);
          plane(A[2], A[1], A[2], A[3], B[2], B[1], B[2], B[3], X.mix(tone, "#5a4a3e", 0.1), 0.1);
          // 地板接缝和顶灯带给出前进的速度感
          c.save(); c.beginPath(); c.moveTo(A[0], A[3]); c.lineTo(A[2], A[3]); c.lineTo(B[2], B[3]); c.lineTo(B[0], B[3]); c.clip();
          c.strokeStyle = "rgba(70,44,24,.28)";
          for (let k = 1; k < 10; k++) { const x = lerp(-W2, W2, k / 10); c.lineWidth = 1.6 * u; c.beginPath(); c.moveTo(px(x, a), A[3]); c.lineTo(px(x, b), B[3]); c.stroke(); }
          for (let k = 0; k < 6; k++) { const d = far - (STEP * k) / 6; if (d < 0.08) break; const s = 1 / d; c.lineWidth = Math.min(5, 1.5 * s) * u; c.beginPath(); c.moveTo(px(-W2, s), py(H2, s)); c.lineTo(px(W2, s), py(H2, s)); c.stroke(); }
          c.restore();
          { const d1 = far - 0.35, d2 = Math.max(0.08, far - 1.5); if (d1 > 0.1) quad([px(-W2 * 0.3, 1 / d1), py(-H2, 1 / d1), px(W2 * 0.3, 1 / d1), py(-H2, 1 / d1)], [px(-W2 * 0.3, 1 / d2), py(-H2, 1 / d2), px(W2 * 0.3, 1 / d2), py(-H2, 1 / d2)], "#ffffff"); }
          // 门洞的厚度：外沿比墙面更远一点
          const e = 1 / (far + 0.12), dx1 = door.x - door.w / 2, dx2 = door.x + door.w / 2, jamb = fog("#5b4636", far);
          quad([px(dx1, a), py(door.top, a), px(dx1, a), py(floor, a)], [px(dx1, e), py(door.top, e), px(dx1, e), py(floor, e)], jamb);
          quad([px(dx2, a), py(door.top, a), px(dx2, a), py(floor, a)], [px(dx2, e), py(door.top, e), px(dx2, e), py(floor, e)], jamb);
          quad([px(dx1, a), py(door.top, a), px(dx2, a), py(door.top, a)], [px(dx1, e), py(door.top, e), px(dx2, e), py(door.top, e)], fog("#7a614c", far));
          c.save(); c.imageSmoothingQuality = "high"; c.drawImage(walls[i], A[0], A[1], wall.w * a, wall.h * a);
          const haze = clamp((far - 1.05) / 11) * 0.8; if (haze > 0.01) { c.beginPath(); c.rect(A[0], A[1], wall.w * a, wall.h * a); c.rect(px(dx1, a), py(door.top, a), door.w * a, (floor - door.top) * a); c.clip("evenodd"); c.fillStyle = X.rgba("#f3e9da", haze); c.fillRect(A[0], A[1], wall.w * a, wall.h * a); }
          c.restore();
        }
      },
    };
  },
});
