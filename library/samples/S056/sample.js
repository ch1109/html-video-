/* S056 等距微缩：四个站点一块块搭起来，同一件包裹沿传送带走完全程。
 * 全部是矢量面：每个方块三个可见面各一档明度，按从后往前的顺序画，任何时刻可直接跳到。 */
AVSLook.sample("S056", {
  duration: 11,
  create({ root, w, h, params: p, wide }) {
    const { el, set, seg, ease, lerp, fit, clamp } = AVSLook;
    const C = { sky: "#E8E2D3", slab: "#F7F1E3", lane: "#C9BFA8", teal: "#1F6F6B", deep: "#173F4A", coral: "#E2623B", sun: "#F0B429", cream: "#FFFAEE", ink: "#1D2B2F" };
    root.style.background = C.sky;
    const dpr = 1, cv = el(root, { position: "absolute", left: 0, top: 0, width: w, height: h }, null, "canvas");
    cv.width = w * dpr; cv.height = h * dpr;
    const g = cv.getContext("2d"), CX = Math.cos(Math.PI / 6), P = 6.4, LANE = 4.7, STEP = 9.2;
    const at = wide ? [[0, 0], [STEP, 0], [2 * STEP, 0], [3 * STEP, 0]] : [[0, 0], [STEP, 0], [STEP, STEP], [2 * STEP, STEP]];
    const names = [p.s1, p.s2, p.s3, p.s4];
    const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); return `rgb(${[16, 8, 0].map((s) => Math.round(clamp(((n >> s) & 255) * k, 0, 255))).join(",")})`; };
    // 每站的积木：[x, y, z, 宽, 深, 高, 颜色]，按先后搭起；同时也是从后往前的画法顺序
    const sets = [
      [[0.6, 0.6, 0, 3, 2.6, 0.5, C.deep], [0.8, 0.8, 0.5, 2.6, 2.2, 0.28, C.cream], [0.95, 0.9, 0.78, 2.6, 2.2, 0.28, C.cream], [0.8, 0.8, 1.06, 2.6, 2.2, 0.28, C.sun], [1.0, 0.85, 1.34, 2.4, 2.1, 0.28, C.cream], [2.6, 2.0, 1.62, 0.4, 0.4, 1.5, C.coral]],
      [[0.6, 0.6, 0, 3.2, 1.0, 2.6, C.teal], [0.6, 1.7, 0, 1.0, 1.7, 1.2, C.deep], [2.2, 1.9, 0, 1.4, 1.2, 0.7, C.sun], [0.9, 0.7, 2.6, 0.8, 0.8, 0.9, C.cream], [2.3, 0.7, 2.6, 1.1, 0.8, 0.45, C.coral]],
      [[0.5, 0.5, 0, 1.5, 3.2, 1.2, C.coral], [0.5, 0.5, 1.25, 1.5, 3.2, 1.2, C.coral], [0.5, 0.5, 2.5, 1.5, 3.2, 1.2, C.coral], [2.3, 0.6, 0, 1.4, 1.4, 1.1, C.cream], [2.3, 0.6, 1.1, 1.4, 1.4, 1.1, C.sun], [2.3, 2.4, 0, 1.4, 1.2, 0.8, C.deep]],
      [[0.4, 0.4, 0, 3.6, 3.4, 0.5, C.cream], [0.8, 0.7, 0.5, 2.8, 2.2, 2.3, C.teal], [0.8, 3.0, 0.5, 0.45, 0.45, 2.3, C.cream], [1.95, 3.0, 0.5, 0.45, 0.45, 2.3, C.cream], [3.1, 3.0, 0.5, 0.45, 0.45, 2.3, C.cream], [0.5, 0.5, 2.8, 3.4, 3.2, 0.5, C.sun], [1.1, 1.1, 3.3, 2.2, 2.0, 0.6, C.coral]],
    ];
    let cam = { x: 0, y: 0, z: 60 };
    const pr = (x, y, z) => [w / 2 + ((x - y) * CX - cam.x) * cam.z, h / 2 + ((x + y) * 0.5 - z - cam.y) * cam.z];
    const face = (pts, fill) => { g.beginPath(); pts.forEach((q, i) => { const [a, b] = pr(...q); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = fill; g.lineWidth = 0.8; g.stroke(); };
    function box(x, y, z, a, b, c, color, alpha = 1) {
      g.globalAlpha = alpha;
      face([[x, y + b, z], [x + a, y + b, z], [x + a, y + b, z + c], [x, y + b, z + c]], shade(color, 0.82));
      face([[x + a, y, z], [x + a, y + b, z], [x + a, y + b, z + c], [x + a, y, z + c]], shade(color, 0.62));
      face([[x, y, z + c], [x + a, y, z + c], [x + a, y + b, z + c], [x, y + b, z + c]], color);
      g.globalAlpha = 1;
    }
    const shadow = (x, y, a, b, c, k) => { g.globalAlpha = 0.16 * k; const s = c * 0.42; face([[x + a, y, 0], [x + a + s, y - s * 0.2, 0], [x + a + s, y + b - s * 0.2, 0], [x + a, y + b, 0]], C.ink); g.globalAlpha = 1; };
    /** 把字印在站台朝左前的侧面上：沿 x 轴走，跟着透视倾斜。 */
    function label(text, X, Y, k) {
      const [ox, oy] = pr(X + 0.35, Y + P, -1.16), s = cam.z / 100, lim = (P - 0.7) * 100;
      g.save(); g.setTransform(CX * s, 0.5 * s, 0, s, ox, oy);
      let f = 92; g.font = `900 ${f}px "Noto Sans SC"`; g.fillStyle = C.ink; g.globalAlpha = k;
      const tw = g.measureText(text).width; if (tw > lim) { f = Math.floor(f * lim / tw); g.font = `900 ${f}px "Noto Sans SC"`; }
      g.fillText(text, 0, 14); g.restore();
    }
    // 传送带：从第一站穿到最后一站，竖屏时在站点里转弯
    const path = at.map(([x, y]) => [x + LANE, y + LANE]);
    path.unshift([at[0][0] + 0.6, at[0][1] + LANE]);
    const arrive = [0.9, 3.0, 5.1, 7.2], leave = arrive.map((a) => a + 1.35);
    const start = (i) => (i ? leave[i - 1] : 0.2);
    function parcel(t) {
      let i = 0; arrive.forEach((a, n) => { if (t >= start(n)) i = n; });
      const k = seg(t, start(i), arrive[i], ease.io), A = path[i], B = path[i + 1];
      return { x: lerp(A[0], B[0], k), y: lerp(A[1], B[1], k), i, k };
    }
    const mid = ([x, y]) => [(x - y) * CX, (x + y + P) * 0.5 - 0.6];
    const near = Math.min(w, h) / (wide ? 12.5 : 12), pts = at.map(mid), xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    const far = wide ? Math.min(w / (Math.max(...xs) - Math.min(...xs) + 13.5), h / (Math.max(...ys) - Math.min(...ys) + 9.6)) : Math.min(w / (Math.max(...xs) - Math.min(...xs) + 12.5), h * 0.7 / (Math.max(...ys) - Math.min(...ys) + 10));
    const all = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2 + (wide ? 0 : h * 0.09 / far)];
    const m = 72 * Math.min(w, h) / 1080, end = el(root, { position: "absolute", left: m, bottom: m, width: wide ? w * 0.42 : w - 2 * m, color: C.ink });
    const title = el(end, { fontWeight: 900, lineHeight: 1.2 }, p.title), sub = el(end, { fontSize: m * 0.46, lineHeight: 1.5, marginTop: m * 0.2, textWrap: "balance" }, p.sub);
    fit(title, wide ? w * 0.42 : w - 2 * m, m * 3, m * 1.35, m * 0.7);
    return {
      facts: () => ({ stations: 4 }),
      seek(t) {
        const q = parcel(t), wideK = seg(t, 8.5, 9.6, ease.io);
        const a = pts[Math.max(0, q.i - 1)], b = pts[q.i], cx = lerp(a[0], b[0], q.i ? q.k : 1), cy = lerp(a[1], b[1], q.i ? q.k : 1);
        cam = { x: lerp(cx, all[0], wideK), y: lerp(cy, all[1], wideK), z: lerp(near, far, wideK) };
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
        // 传送带在最底层
        for (let i = 0; i < 4; i++) {
          const on = i ? seg(t, leave[i - 1] - 0.45, leave[i - 1] + 0.1, ease.out) : 1, A = path[i], B = path[i + 1];
          if (on > 0 && i) { const X = lerp(A[0], B[0], on), Y = lerp(A[1], B[1], on); box(Math.min(A[0], X) - 0.62, Math.min(A[1], Y) - 0.62, -0.5, Math.abs(X - A[0]) + 1.24, Math.abs(Y - A[1]) + 1.24, 0.42, C.lane); }
        }
        at.forEach(([X, Y], n) => {
          const born = seg(t, n ? leave[n - 1] - 0.35 : -0.6, n ? leave[n - 1] + 0.35 : 0.1, ease.out5);
          if (born <= 0) return;
          const lift = -(1 - born) * 5;
          box(X, Y, -1.3 + lift, P, P, 1.3, C.slab, born);
          if (born < 1) return;
          label(names[n], X, Y, 1);
          face([[X, Y + LANE - 0.62, 0], [X + (wide || n !== 1 ? P : LANE + 0.62), Y + LANE - 0.62, 0], [X + (wide || n !== 1 ? P : LANE + 0.62), Y + LANE + 0.62, 0], [X, Y + LANE + 0.62, 0]], C.lane);
          if (!wide && n === 1) face([[X + LANE - 0.62, Y + LANE, 0], [X + LANE + 0.62, Y + LANE, 0], [X + LANE + 0.62, Y + P, 0], [X + LANE - 0.62, Y + P, 0]], C.lane);
          if (!wide && n === 2) face([[X + LANE - 0.62, Y, 0], [X + LANE + 0.62, Y, 0], [X + LANE + 0.62, Y + LANE, 0], [X + LANE - 0.62, Y + LANE, 0]], C.lane);
          const t0 = (n ? leave[n - 1] + 0.3 : 0.1);
          sets[n].forEach(([x, y, z, a, b, c, color], i) => {
            const k = seg(t, t0 + i * 0.13, t0 + i * 0.13 + 0.42, ease.out);
            if (k <= 0) return;
            if (!z) shadow(X + x, Y + y, a, b, c, k);
            box(X + x, Y + y, z + (1 - k) * 4.2, a, b, c, color, Math.min(1, k * 2.4));
          });
          // 包裹所在的站画完就画包裹，后面的站会自然挡在前面
          if (q.i === n || (q.i === n + 1 && q.k < 0.999)) {
            const hop = arrive.reduce((s, v, i) => s + (i < 4 && t > v && t < v + 0.5 ? Math.sin(Math.PI * (t - v) / 0.5) * 0.7 : 0), 0);
            if (q.i === n || q.k < 0.5 || n === q.i - 1) { box(q.x - 0.5, q.y - 0.5, 0.02 + hop, 1, 1, 0.8, C.coral); box(q.x - 0.12, q.y - 0.5, 0.82 + hop, 0.24, 1, 0.03, C.cream); arrive.forEach((v, i) => { if (t > v + 0.45) box(q.x - 0.42 + (i % 2) * 0.55, q.y - 0.4 + (i > 1 ? 0.45 : 0), 0.85 + hop, 0.28, 0.28, 0.05, C.sun); }); }
          }
        });
        const e = seg(t, 9.3, 9.9, ease.out5);
        set(end, { transform: `translateY(${(1 - e) * 50}px)`, clipPath: `inset(0 0 ${100 * (1 - e)}% 0)` });
      },
    };
  },
});
