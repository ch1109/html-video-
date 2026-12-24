/* 效果示意的共用工具箱。每条示意 4 秒、640×360、循环；画面只由 t 决定，随机只用 R(i, k)。
 * 平面：S(编号, (t) => 绘制)。三维：S3(编号, (s) => 搭好场景并返回 (t) => 更新)。
 * 坐标一律按 640×360 写。KX 是清晰度倍率：成片视频用 1，页面实时运行用 3，离屏图层和三维画布随之放大。 */
const { clamp, lerp, ease, seg } = AVSLook, W = 640, H = 360, D = 4, KX = window.AVS_K || 1, TAU = Math.PI * 2, SK = {}, { sin, cos, PI, floor, abs, max, min, round, hypot } = Math;
const S = (id, fn) => { SK[id] = fn; };
let c = null; // 当前画布上下文
/** 固定的伪随机：同样的 i、k 永远得到同一个 0–1 的数。 */
const R = (i, k = 0) => { let x = Math.imul((i + 1) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(k + 7, 0xc2b2ae35); x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d); x = Math.imul(x ^ (x >>> 12), 0x297a2d39); return ((x ^ (x >>> 15)) >>> 0) / 4294967296; };
const N = (n, fn) => { for (let i = 0; i < n; i++) fn(i, n); };
/** 入场再离场，首尾都是 0，便于循环。 */
const io = (t, a, b, x = 3.6, y = 3.95, fn = ease.io) => seg(t, a, b, fn) * (1 - seg(t, x, y));
const wave = (t, n = 1, ph = 0) => sin((t / D) * TAU * n + ph); // n 为整数时无缝循环
const loop = (t, n = 1, ph = 0) => ((((t / D) * n + ph) % 1) + 1) % 1;
const rgb = (h) => (h.length === 4 ? [1, 2, 3].map((i) => parseInt(h[i] + h[i], 16)) : [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return "#" + x.map((v, i) => round(lerp(v, y[i], clamp(k))).toString(16).padStart(2, "0")).join(""); };
const shade = (h, k) => (k < 0 ? mix(h, "#000000", -k) : mix(h, "#ffffff", k));
const rgba = (h, a) => `rgba(${rgb(h).join(",")},${a})`;
const lin = (x0, y0, x1, y1, ...cs) => { const g = c.createLinearGradient(x0, y0, x1, y1); cs.forEach((x, i) => g.addColorStop(i / (cs.length - 1), x)); return g; };
const rad = (x, y, r, ...cs) => { const g = c.createRadialGradient(x, y, 0, x, y, r); cs.forEach((q, i) => g.addColorStop(i / (cs.length - 1), q)); return g; };
const box = (x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
const bg = (...cs) => box(0, 0, W, H, cs.length > 1 ? lin(0, 0, 0, H, ...cs) : cs[0]);
const pen = (f, s, lw) => { if (f) { c.fillStyle = f; c.fill(); } if (s) { c.strokeStyle = s; c.lineWidth = lw || 2; c.stroke(); } };
const rr = (x, y, w, h, r, f, s, lw) => { c.beginPath(); c.roundRect(x, y, max(0, w), max(0, h), r); pen(f, s, lw); };
const circ = (x, y, r, f, s, lw) => { c.beginPath(); c.arc(x, y, max(0, r), 0, TAU); pen(f, s, lw); };
const oval = (x, y, a, b, f, s, lw, rot = 0) => { c.beginPath(); c.ellipse(x, y, max(0, a), max(0, b), rot, 0, TAU); pen(f, s, lw); };
const arc = (x, y, r, a, b, s, lw = 2) => { c.beginPath(); c.arc(x, y, max(0, r), a, b); pen(null, s, lw); };
const path = (p, close) => { c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); if (close) c.closePath(); };
const poly = (p, f, s, lw) => { path(p, true); pen(f, s, lw); };
const line = (p, s, lw = 2, k = 1) => { // k<1 时只画前一段，用来做“描线生长”
  if (k <= 0) return; c.lineCap = c.lineJoin = "round"; if (k >= 1) { path(p); return pen(null, s, lw); }
  let all = 0; const d = p.slice(1).map((q, i) => { const x = hypot(q[0] - p[i][0], q[1] - p[i][1]); all += x; return x; }); let left = all * k; const o = [p[0]];
  for (let i = 0; i < d.length && left > 0; i++) { const u = min(1, left / (d[i] || 1)); o.push([lerp(p[i][0], p[i + 1][0], u), lerp(p[i][1], p[i + 1][1], u)]); left -= d[i]; } path(o); pen(null, s, lw);
};
const pts = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));
const at = (x, y, fn, rot = 0, sx = 1, sy = sx) => { c.save(); c.translate(x, y); c.rotate(rot); c.scale(sx || 1e-4, sy || 1e-4); fn(); c.restore(); };
const al = (a, fn) => { if (a <= 0.003) return; c.save(); c.globalAlpha *= clamp(a); fn(); c.restore(); };
const clip = (shape, fn) => { c.save(); shape(); c.clip(); fn(); c.restore(); };
const crect = (x, y, w, h, fn) => clip(() => { c.beginPath(); c.rect(x, y, w, h); }, fn);
const comp = (m, fn) => { c.save(); c.globalCompositeOperation = m; fn(); c.restore(); };
const blur = (n, fn) => { c.save(); c.filter = `blur(${n}px)`; fn(); c.restore(); };
const glow = (col, n, fn) => { c.save(); c.shadowColor = col; c.shadowBlur = n; fn(); c.restore(); };
const shadow = (col, n, dx, dy, fn) => { c.save(); c.shadowColor = col; c.shadowBlur = n; c.shadowOffsetX = dx; c.shadowOffsetY = dy; fn(); c.restore(); };
/** 文字。o：a 对齐 l/c/r，w 字重，f 字体，s 描边色，lw 描边宽，sp 字距 */
const FONT = { sans: '"Noto Sans SC"', serif: '"Songti SC","STSong","Noto Serif SC",serif', kai: '"Kaiti SC","STKaiti",serif', mono: 'Menlo,"Noto Sans SC",monospace', en: '"Helvetica Neue",Arial,"Noto Sans SC"', didot: 'Didot,"Songti SC",serif', hand: '"Hannotate SC","HanziPen SC","Kaiti SC",cursive' };
const txt = (s, x, y, size, f, o = {}) => {
  c.font = `${o.w || 900} ${size}px ${FONT[o.f || "sans"]}`; c.textAlign = { l: "left", c: "center", r: "right" }[o.a || "c"]; c.textBaseline = "middle"; c.letterSpacing = (o.sp || 0) + "px";
  if (o.s) { c.strokeStyle = o.s; c.lineWidth = o.lw || 4; c.lineJoin = "round"; c.strokeText(s, x, y); } if (f) { c.fillStyle = f; c.fillText(s, x, y); } const w = c.measureText(s).width; c.letterSpacing = "0px"; return w;
};
const vtxt = (s, x, y, size, f, o = {}) => [...s].forEach((q, i) => txt(q, x, y + i * size * (o.lh || 1.15), size, f, o));
/** 平滑噪声与叠加噪声，约在 0–1 */
const noise = (x, y = 0, k = 0) => { const i = floor(x), j = floor(y), u = ease.sine(x - i), v = ease.sine(y - j), h = (a, b) => R(a * 57 + b * 131, k); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v); };
const fbm = (x, y, k = 0) => noise(x, y, k) * 0.55 + noise(x * 2.1, y * 2.1, k + 1) * 0.3 + noise(x * 4.3, y * 4.3, k + 2) * 0.15;
/** 会流动又能首尾相接的云雾，约在 0–1 */
const mist = (x, y, t, dx = 1, k = 0) => { const u = loop(t); return lerp(fbm(x + dx * u, y, k), fbm(x + dx * (u - 1), y, k), u); };
let _grain = null;
const grain = (a = 0.1, t = 0) => { if (!_grain) { _grain = document.createElement("canvas"); _grain.width = _grain.height = 256; const g = _grain.getContext("2d"), d = g.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = R(i) * 255; d.data.set([v, v, v, 255], i); } g.putImageData(d, 0, 0); }
  c.save(); c.globalAlpha = a; c.globalCompositeOperation = "overlay"; const s = floor(t * 8); c.translate(-R(s, 3) * 200, -R(s, 4) * 200); c.fillStyle = c.createPattern(_grain, "repeat"); c.fillRect(0, 0, W + 256, H + 256); c.restore(); };
const vig = (a = 0.5, col = "#000000") => box(0, 0, W, H, (() => { const g = c.createRadialGradient(320, 180, 130, 320, 180, 380); g.addColorStop(0, rgba(col, 0)); g.addColorStop(1, rgba(col, a)); return g; })());
const scan = (a = 0.18, n = 3) => { for (let y = 0; y < H; y += n) box(0, y, W, 1, `rgba(0,0,0,${a})`); };
/** 一层山或草坡；drift 为整周期横移量 */
const hill = (y, amp, freq, k, col, off = 0) => { c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 8) c.lineTo(x, y - amp * (fbm((x + off) * freq, 3, k) * 2 - 1)); c.lineTo(W, H); pen(col); };
/** 逐格放大的低分辨率画：fn 内照常画，n 为像素边长 */
const _low = {}; const pixel = (n, fn, smooth = false) => { const cv = _low[n] || (_low[n] = Object.assign(document.createElement("canvas"), { width: floor(W / n), height: floor(H / n) })), keep = c; c = cv.getContext("2d"); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.scale(1 / n, 1 / n); fn(); c = keep; c.save(); c.imageSmoothingEnabled = smooth; c.drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, W, H); c.restore(); return cv; };
/** 离屏图层，返回画布，供遮罩、折射、错位使用 */
const _lay = {}; const layer = (name, fn) => { const cv = _lay[name] || (_lay[name] = Object.assign(document.createElement("canvas"), { width: W * KX, height: H * KX, __k: KX })), keep = c; c = cv.getContext("2d"); c.setTransform(KX, 0, 0, KX, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, W, H); fn(); c = keep; return cv; };
const put = (cv, x = 0, y = 0, w = W, h = H) => c.drawImage(cv, x, y, w, h);
/** 点阵小图：rows 为字符串，pal 把字符映射到颜色 */
const bits = (rows, x, y, s, pal, flip) => rows.forEach((r, j) => [...r].forEach((q, i) => { const f = pal[q]; if (f) box(round(x + (flip ? r.length - 1 - i : i) * s), round(y + j * s), s, s, f); }));
/** 等距坐标与方块；x 向右下，y 向左下，z 向上 */
let _iso = [320, 180, 20]; const iso = (x, y, z = 0) => [_iso[0] + (x - y) * _iso[2] * 0.866, _iso[1] + (x + y) * _iso[2] * 0.5 - z * _iso[2]];
const cube = (x, y, z, w, d, h, col, e) => { const p = (a, b, q) => iso(x + a, y + b, z + q); poly([p(0, d, 0), p(w, d, 0), p(w, d, h), p(0, d, h)], shade(col, -0.18), e, 1); poly([p(w, 0, 0), p(w, d, 0), p(w, d, h), p(w, 0, h)], shade(col, -0.38), e, 1); poly([p(0, 0, h), p(w, 0, h), p(w, d, h), p(0, d, h)], shade(col, 0.12), e, 1); };
/** 常用小物件 */
const man = (x, y, s, col, ph = 0, skin = col) => at(x, y, () => { const a = sin(ph) * 0.5; c.lineCap = "round"; [[a, 1], [-a, 1]].forEach(([q]) => line([[0, -26], [sin(q) * 24, -26 + cos(q) * 25]], col, 7)); [a, -a].forEach((q) => line([[0, -50], [sin(q) * 20, -50 + cos(q) * 21]], col, 5)); rr(-8, -56, 16, 34, 7, col); circ(0, -66, 9, skin); }, 0, s);
const tree = (x, y, s, leaf, trunk = "#6b4630", sway = 0) => at(x, y, () => { rr(-4, -34, 8, 34, 2, trunk); at(0, -34, () => { circ(-15, -12, 19, shade(leaf, -0.14)); circ(15, -12, 18, shade(leaf, -0.06)); circ(0, -30, 23, leaf); }, sway); }, 0, s);
const house = (x, y, s, wall, roof, win = "#ffe08a") => at(x, y, () => { box(-26, -38, 52, 38, wall); poly([[-34, -38], [0, -66], [34, -38]], roof); box(-17, -28, 13, 13, win); box(5, -24, 13, 24, shade(roof, -0.3)); }, 0, s);
const petal = (x, y, s, col, rot) => at(x, y, () => { c.beginPath(); c.moveTo(0, -6); c.bezierCurveTo(6, -4, 5, 5, 0, 6); c.bezierCurveTo(-5, 5, -6, -4, 0, -6); pen(col); }, rot, s);
const star = (x, y, r, col, n = 5, q = 0.45, rot = -PI / 2) => poly(pts(n * 2 - 1, (_, i) => { const a = rot + (i * PI) / n, d = i % 2 ? r * q : r; return [x + cos(a) * d, y + sin(a) * d]; }), col);
const cloud = (x, y, s, col) => at(x, y, () => { [[-26, 0, 16], [-8, -10, 21], [15, -6, 18], [32, 2, 13]].forEach((q) => circ(...q, col)); rr(-42, 0, 87, 15, 8, col); }, 0, s);
/** 按字逐个出现 */
const typed = (s, k) => [...s].slice(0, round([...s].length * clamp(k))).join("");
/** 横跨全程的落物：雪、花瓣、雨。fn(x, y, i, u) */
const fall = (n, t, fn, o = {}) => N(n, (i) => { const u = loop(t, o.n || 1, R(i, 1)), x = (((R(i, 2) * (W + 80) + (o.wind || 0) * u + sin(u * TAU * 2 + i) * (o.sway || 0)) % (W + 80)) + W + 80) % (W + 80) - 40; fn(x, -30 + u * (H + 60), i, u); });

/** 透视网格地面，向观众推进 */
const neonGrid = (t, y0, col, n = 1) => { for (let i = -14; i <= 14; i++) line([[320 + i * 14, y0], [320 + i * 120, H]], col, 1.4); N(12, (i) => { const u = (i + loop(t, 4)) / 12, y = y0 + (H - y0) * u ** 2.6; line([[0, y], [W, y]], col, 0.6 + u * 1.6); }); };

/** 三维：共用一个 WebGL 画布。s 提供 add、球盒柱等捷径与默认灯光。 */
let _gl = null, _now = null;
const S3 = (id, build) => S(id, (t) => {
  const T = window.THREE; if (!_gl) { _gl = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); _gl.setSize(W * KX, H * KX, false); _gl.domElement.__k = KX; _gl.shadowMap.enabled = true; _gl.shadowMap.type = T.PCFShadowMap; }
  if (_now?.id !== id) {
    if (_now) _now.scene.traverse((o) => { o.geometry?.dispose(); [].concat(o.material || []).forEach((m) => m.dispose()); });
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(35, W / H, 0.1, 200); cam.position.set(0, 3, 10);
    const s = { T, scene, cam, bg: ["#dfe6ee"], tone: 1,
      mat: (color, o = {}) => (o.basic ? new T.MeshBasicMaterial({ color, transparent: o.opacity < 1, opacity: o.opacity ?? 1, side: o.side ?? 0, wireframe: !!o.wire, depthWrite: !(o.opacity < 1) }) : o.toon ? new T.MeshToonMaterial({ color }) : o.phys ? new T.MeshPhysicalMaterial({ color, roughness: 0.2, ...o.phys }) : new T.MeshStandardMaterial({ color, roughness: o.rough ?? 0.75, metalness: o.metal ?? 0, flatShading: !!o.flat, emissive: o.emit || "#000000", emissiveIntensity: o.power ?? 1, transparent: o.opacity < 1, opacity: o.opacity ?? 1, side: o.side ?? 0 })),
      add(geo, m, x = 0, y = 0, z = 0, parent = scene) { const k = new T.Mesh(geo, typeof m === "string" ? s.mat(m) : m); k.position.set(x, y, z); k.castShadow = k.receiveShadow = true; parent.add(k); return k; },
      group(x = 0, y = 0, z = 0, parent = scene) { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; },
      ball: (r, d = 32) => new T.SphereGeometry(r, d, d >> 1), cube: (x, y = x, z = x) => new T.BoxGeometry(x, y, z), cyl: (a, b, h, n = 32) => new T.CylinderGeometry(a, b, h, n), cone: (r, h, n = 32) => new T.ConeGeometry(r, h, n), torus: (r, q, n = 48) => new T.TorusGeometry(r, q, 20, n), rock: (r, d = 0) => new T.IcosahedronGeometry(r, d), plane: (x, y = x, n = 1) => new T.PlaneGeometry(x, y, n, n),
      /** 圆角盒 */ soft(x, y, z, r = 0.15) { const q = new T.Shape(), a = x / 2 - r, b = y / 2 - r; q.absarc(a, b, r, 0, PI / 2); q.absarc(-a, b, r, PI / 2, PI); q.absarc(-a, -b, r, PI, PI * 1.5); q.absarc(a, -b, r, PI * 1.5, TAU); const g = new T.ExtrudeGeometry(q, { depth: z - r * 2, bevelSize: r * 0.99, bevelThickness: r, bevelSegments: 5, curveSegments: 8 }); g.translate(0, 0, r - z / 2); return g; },
      /** 给物体加卡通描边 */ ink(m, k = 1.05, col = "#1a1420") { const o = new T.Mesh(m.geometry, new T.MeshBasicMaterial({ color: col, side: 1 })); o.scale.setScalar(k); m.add(o); return m; },
      floor(m, y = 0, size = 60) { const f = s.add(s.plane(size), m, 0, y, 0); f.rotation.x = -PI / 2; f.castShadow = false; return f; },
      look(x, y, z, a = 0, b = 0, d = 0) { cam.position.set(x, y, z); cam.lookAt(a, b, d); },
      light(sky = "#ffffff", ground = "#8890a0", power = 1.4, sun = "#fff2dc", sp = 2.6, pos = [4, 8, 5]) { scene.add(new T.HemisphereLight(sky, ground, power)); const l = new T.DirectionalLight(sun, sp); l.position.set(...pos); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); Object.assign(l.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 }); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.03; scene.add(l); return l; },
      point(col, power, x, y, z, dist = 0) { const l = new T.PointLight(col, power, dist); l.position.set(x, y, z); scene.add(l); return l; },
      /** 用渐变做一张环境图，金属和玻璃才有东西可反射 */ env(...cs) { const cv = document.createElement("canvas"); cv.width = 256; cv.height = 128; const g = cv.getContext("2d"), q = g.createLinearGradient(0, 0, 0, 128); cs.forEach((x, i) => q.addColorStop(i / (cs.length - 1), x)); g.fillStyle = q; g.fillRect(0, 0, 256, 128); g.fillStyle = "#ffffff"; g.fillRect(30, 18, 46, 30); g.fillRect(160, 10, 22, 60); const x = new T.CanvasTexture(cv); x.mapping = T.EquirectangularReflectionMapping; x.colorSpace = T.SRGBColorSpace; scene.environment = x; },
      line(p, col, o = 1) { const l = new T.Line(new T.BufferGeometry().setFromPoints(p.map((q) => new T.Vector3(...q))), new T.LineBasicMaterial({ color: col, transparent: o < 1, opacity: o })); scene.add(l); return l; }, fog(col, a, b) { scene.fog = new T.Fog(col, a, b); } };
    const step = build(s); _now = { id, scene, cam, s, step };
  }
  const { scene, cam, s, step } = _now; bg(...s.bg); s.back?.(t); const over = step(t); _gl.toneMapping = s.tone ? T.ACESFilmicToneMapping : 0; _gl.toneMappingExposure = s.tone || 1; _gl.render(scene, cam); put(_gl.domElement); over?.();
});
