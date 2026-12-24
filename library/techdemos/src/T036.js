/* Matter.js：位置、角度全部取自引擎，画布只负责把刚体画出来。 */
import Matter from "matter-js";
import { W, H, FONT, TAU, canvas, stepper, seg, rng, lerp, clamp, ease } from "./_kit.js";

const { Engine, Bodies, Body, Composite, Composites, Constraint } = Matter;
const world = (o = {}) => { const e = Engine.create({ positionIterations: 10, velocityIterations: 8, constraintIterations: 4 }); Object.assign(e.gravity, o); return e; };
const fixed = (x, y, w, h, o) => Bodies.rectangle(x, y, w, h, { isStatic: true, friction: 0.8, ...o });
const walls = () => [fixed(-30, 0, 60, 2000), fixed(W + 30, 0, 60, 2000)];
const shape = (c, b, f, s, lw = 2) => { c.beginPath(); b.vertices.forEach((v, i) => (i ? c.lineTo(v.x, v.y) : c.moveTo(v.x, v.y))); c.closePath(); if (f) { c.fillStyle = f; c.fill(); } if (s) { c.strokeStyle = s; c.lineWidth = lw; c.stroke(); } };
const text = (c, s, x, y, size, col, al = "center") => { c.font = `900 ${size}px ${FONT}`; c.textAlign = al; c.textBaseline = "middle"; c.fillStyle = col; c.fillText(s, x, y); };
const run = (e, before) => stepper((t, dt) => { before?.(t); Engine.update(e, dt * 1000); });
export const posters = { 1: 3.4, 2: 0.9, 3: 2, 4: 3.2, 5: 1.2 };

/** 把一个字的笔画像素并成横条，再拼成复合刚体，碰撞外形就是字形本身 */
function glyph(ch, size, x, y) {
  const n = Math.ceil(size * 1.2), cv = Object.assign(document.createElement("canvas"), { width: n, height: n }), g = cv.getContext("2d", { willReadFrequently: true }), q = 5, parts = [];
  text(g, ch, n / 2, n / 2, size, "#000"); const px = g.getImageData(0, 0, n, n).data, on = (i, j) => px[(Math.min(n - 1, j * q + 2) * n + Math.min(n - 1, i * q + 2)) * 4 + 3] > 110, m = Math.floor(n / q), done = new Set();
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { if (done.has(j * m + i) || !on(i, j)) continue; let w = 1, h = 1; while (i + w < m && on(i + w, j) && !done.has(j * m + i + w)) w++; grow: for (; j + h < m; h++) for (let a = 0; a < w; a++) if (!on(i + a, j + h) || done.has((j + h) * m + i + a)) break grow; for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) done.add((j + b) * m + i + a); parts.push(Bodies.rectangle((i + w / 2) * q, (j + h / 2) * q, w * q, h * q)); }
  const b = Body.create({ parts, friction: 0.5, restitution: 0.18 }); b.plugin.off = { x: n / 2 - b.position.x, y: n / 2 - b.position.y }; Body.setPosition(b, { x, y }); return b;
}

// 标题掉落堆叠
export function d1(root) {
  const c = canvas(root).getContext("2d"), e = world(), cols = ["#ff5a36", "#ffc531", "#f7f1e3", "#58c4b0", "#ff8fa8", "#7fb2ff"], chars = [..."一切都会落下"];
  const items = chars.map((s, i) => ({ s, col: cols[i], at: 0.05 + i * 0.32, b: glyph(s, 122, [120, 330, 520, 220, 430, 300][i], -90) })); items.forEach((o, i) => Body.setAngle(o.b, (i % 2 ? 1 : -1) * 0.35));
  Composite.add(e.world, [fixed(W / 2, H + 14, W * 2, 60), ...walls()]); const go = run(e, (t) => items.forEach((o) => { if (!o.on && t >= o.at) { o.on = 1; Composite.add(e.world, o.b); } }));
  return (t) => { go(t); c.fillStyle = "#17233c"; c.fillRect(0, 0, W, H); c.fillStyle = "#0f1829"; c.fillRect(0, H - 16, W, 16); items.forEach((o) => { if (!o.on) return; c.save(); c.translate(o.b.position.x, o.b.position.y); c.rotate(o.b.angle); text(c, o.s, o.b.plugin.off.x, o.b.plugin.off.y, 122, o.col); c.restore(); }); };
}

// 牛顿摆
export function d2(root) {
  const c = canvas(root).getContext("2d"), e = world(), r = 27, L = 190, cx = (i) => W / 2 + (i - 2) * r * 2, top = 62;
  const balls = [0, 1, 2, 3, 4].map((i) => Bodies.circle(cx(i), top + L, r, { inertia: Infinity, restitution: 1, friction: 0, frictionAir: 0, slop: 0.5 })), rods = balls.map((b, i) => Constraint.create({ pointA: { x: cx(i), y: top }, bodyB: b, length: L, stiffness: 1 }));
  Composite.add(e.world, [...balls, ...rods]); Body.setPosition(balls[0], { x: cx(0) - Math.sin(0.95) * L, y: top + Math.cos(0.95) * L }); const go = run(e);
  return (t) => { go(t); const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#efe9df"); g.addColorStop(1, "#d3c8b7"); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = "#b3a68f"; c.fillRect(120, 316, 400, 14); c.fillStyle = "#2a2723"; c.fillRect(150, top - 10, 340, 12); c.fillRect(150, top - 10, 9, 266); c.fillRect(481, top - 10, 9, 266);
    balls.forEach((b, i) => { c.strokeStyle = "#5d564b"; c.lineWidth = 1.6; c.beginPath(); c.moveTo(cx(i), top); c.lineTo(b.position.x, b.position.y); c.stroke(); });
    balls.forEach((b) => { const { x, y } = b.position, q = c.createRadialGradient(x - 9, y - 11, 2, x, y, r); q.addColorStop(0, "#ffffff"); q.addColorStop(0.35, "#b9c0c9"); q.addColorStop(1, "#3d444e"); c.fillStyle = q; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.fillStyle = "rgba(40,30,15,.16)"; c.beginPath(); c.ellipse(x, 316, r * 0.9, 4, 0, 0, TAU); c.fill(); }); };
}

// 弹弓打塔
export function d3(root) {
  const c = canvas(root).getContext("2d"), e = world(), post = { x: 112, y: 216 }, rock = Bodies.circle(post.x, post.y, 17, { density: 0.012, friction: 0.6, restitution: 0.2 }); Body.setStatic(rock, true);
  const cols = ["#f2b134", "#e2563c", "#2f8f9d", "#f7e3b0"], tower = Composite.create(); for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) Composite.add(tower, Bodies.rectangle(420 + i * 34.4, 283 - j * 34, 34, 34, { friction: 0.6, density: 0.0011 }));
  Composite.add(e.world, [fixed(W / 2, 330, W * 3, 60), rock, tower]); let free = false;
  const pull = (t) => { const k = seg(t, 0.15, 1, ease.io); return { x: lerp(post.x, 38, k), y: lerp(post.y, 262, k) }; };
  const go = run(e, (t) => { if (t < 1.15) Body.setPosition(rock, pull(t)); else if (!free) { free = true; Body.setStatic(rock, false); Body.setMass(rock, 5); Body.setVelocity(rock, { x: 24, y: -4.4 }); } });
  return (t) => { go(t); const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#fde3c8"); g.addColorStop(1, "#f6b58f"); c.fillStyle = g; c.fillRect(0, 0, W, H); c.fillStyle = "#fff3dc"; c.beginPath(); c.arc(330, 96, 46, 0, TAU); c.fill(); c.fillStyle = "#6a8f5b"; c.fillRect(0, 300, W, 60);
    const p = rock.position, hold = t < 1.22 ? p : { x: post.x, y: post.y + 6 }; c.lineCap = "round"; c.strokeStyle = "#4a2415"; c.lineWidth = 5; c.beginPath(); c.moveTo(post.x + 16, post.y - 6); c.lineTo(hold.x, hold.y); c.stroke();
    c.lineWidth = 13; c.strokeStyle = "#7d4527"; c.beginPath(); c.moveTo(post.x, 300); c.lineTo(post.x, 244); c.lineTo(post.x - 18, post.y - 10); c.moveTo(post.x, 244); c.lineTo(post.x + 18, post.y - 10); c.stroke();
    tower.bodies.forEach((b, i) => shape(c, b, cols[(i + Math.floor(i / 4)) % 4], "#4a2415", 2)); c.strokeStyle = "#4a2415"; c.lineWidth = 5; c.beginPath(); c.moveTo(post.x - 16, post.y - 6); c.lineTo(hold.x, hold.y); c.stroke();
    c.fillStyle = "#3a2b2b"; c.beginPath(); c.arc(p.x, p.y, 17, 0, TAU); c.fill(); c.fillStyle = "rgba(255,255,255,.35)"; c.beginPath(); c.arc(p.x - 5, p.y - 6, 4, 0, TAU); c.fill(); };
}

// 重力换向
export function d4(root) {
  const c = canvas(root).getContext("2d"), e = world(), R = rng(4), S = 300, x0 = 60, y0 = 30, cols = ["#ff6b57", "#ffd152", "#4cc9b0", "#5b8def", "#f29ac0"];
  const balls = Array.from({ length: 85 }, (_, i) => Bodies.circle(x0 + 30 + R() * (S - 60), y0 + 20 + R() * (S - 60), 8 + R() * 9, { restitution: 0.35, friction: 0.02, frictionAir: 0.004 }));
  Composite.add(e.world, [fixed(x0 + S / 2, y0 - 30, S + 200, 60), fixed(x0 + S / 2, y0 + S + 30, S + 200, 60), fixed(x0 - 30, y0 + S / 2, 60, S + 200), fixed(x0 + S + 30, y0 + S / 2, 60, S + 200), ...balls]);
  const dir = (t) => (t < 1.5 ? [0, 1, "向下"] : t < 3.1 ? [1, 0, "向右"] : [0, -1, "向上"]), go = run(e, (t) => { const [x, y] = dir(t); e.gravity.x = x * 1.3; e.gravity.y = y * 1.3; });
  return (t) => { go(t); c.fillStyle = "#f3efe6"; c.fillRect(0, 0, W, H); c.fillStyle = "#1d2b3a"; c.beginPath(); c.roundRect(x0 - 8, y0 - 8, S + 16, S + 16, 12); c.fill(); balls.forEach((b, i) => { c.fillStyle = cols[i % 5]; c.beginPath(); c.arc(b.position.x, b.position.y, b.circleRadius, 0, TAU); c.fill(); });
    const [gx, gy, s] = dir(t), a = seg(t, 1.5, 1.8) * -Math.PI / 2 + seg(t, 3.1, 3.4) * -Math.PI / 2; text(c, "重力", 500, 82, 30, "#1d2b3a"); text(c, s, 500, 292, 38, "#e2452f"); c.save(); c.translate(500, 188); c.rotate(a); c.fillStyle = "#e2452f"; c.fillRect(-9, -52, 18, 62); c.beginPath(); c.moveTo(-32, 6); c.lineTo(32, 6); c.lineTo(0, 52); c.fill(); c.restore(); };
}

// 软体果冻
export function d5(root) {
  const c = canvas(root).getContext("2d"), e = world(), n = 6, gap = 25;
  const soft = (x, y) => { const s = Composites.stack(x, y, n, n, gap - 18, gap - 18, (a, b) => Bodies.circle(a, b, 9, { friction: 0.25, density: 0.001, restitution: 0.05 })); Composites.mesh(s, n, n, true, { stiffness: 0.075, damping: 0.02 }); return s; };
  const a = soft(120, -170), b = soft(300, -420), d = soft(250, -190), step1 = fixed(150, 290, 330, 60), step2 = fixed(480, 350, 420, 60); Composite.add(e.world, [step1, step2, ...walls(), a, b]);
  Composite.allBodies(a).forEach((q) => Body.setVelocity(q, { x: 2.2, y: 0 })); Composite.allBodies(b).forEach((q) => Body.setVelocity(q, { x: 1.4, y: 0 })); let late = false; const go = run(e, (t) => { if (t > 2.1 && !late) { late = true; Composite.add(e.world, d); Composite.allBodies(d).forEach((q) => Body.setVelocity(q, { x: 2.6, y: 0 })); } });
  const jelly = (s, col, eye) => { const B = s.bodies, at = (i, j) => B[j * n + i].position, rim = []; for (let i = 0; i < n; i++) rim.push(at(i, 0)); for (let j = 1; j < n; j++) rim.push(at(n - 1, j)); for (let i = n - 2; i >= 0; i--) rim.push(at(i, n - 1)); for (let j = n - 2; j > 0; j--) rim.push(at(0, j));
    c.beginPath(); rim.forEach((p, i) => { const q = rim[(i + 1) % rim.length], m = [(p.x + q.x) / 2, (p.y + q.y) / 2]; i ? c.quadraticCurveTo(p.x, p.y, ...m) : c.moveTo(...m); }); const p = rim[0], q = rim[1]; c.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2); c.closePath(); c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 18; c.lineJoin = "round"; c.stroke(); c.fill();
    c.strokeStyle = "rgba(255,255,255,.5)"; c.lineWidth = 6; c.lineCap = "round"; c.beginPath(); c.moveTo(at(1, 0).x, at(1, 0).y + 8); c.quadraticCurveTo(at(0, 0).x + 8, at(0, 0).y + 8, at(0, 1).x + 8, at(0, 1).y); c.stroke(); [at(1, 2), at(4, 2)].forEach((v) => { c.fillStyle = eye; c.beginPath(); c.arc(v.x, v.y, 6, 0, TAU); c.fill(); }); c.strokeStyle = eye; c.lineWidth = 4; const l = at(2, 3), m = at(3, 3); c.beginPath(); c.moveTo(l.x, l.y); c.quadraticCurveTo((l.x + m.x) / 2, (l.y + m.y) / 2 + 9, m.x, m.y); c.stroke(); };
  return (t) => { go(t); c.fillStyle = "#fff1dd"; c.fillRect(0, 0, W, H); [step1, step2].forEach((s, i) => shape(c, s, i ? "#e8b98a" : "#dca474")); jelly(a, "#f0476b", "#5e1024"); jelly(b, "#3fb68b", "#0d3d2c"); if (late) jelly(d, "#ffb52e", "#5c3300"); };
}
