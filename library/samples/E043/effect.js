/* E043 刚体落字：字块分批落下、碰撞、减速，最后吸附到可读的格子里。
 * create({blocks: [{node, x, y, w, h, batch}], floor, width, seed, settle}) → {seek(t), overlaps(), end}
 * x、y 为最终格子的中心。物理用固定步长一次算完并存成轨迹，之后按时间读取，所以拖动、倒放和导出都一样。需要 Matter.js。 */
AVSLook.effect("E043", {
  duration: 4,
  create({ blocks, floor, width, seed = 7, gap = 0.55, settle = 0.7, hold = 0.35 }) {
    const { Engine, Bodies, Body, Composite } = Matter, { rng, lerp, ease, seg, set } = AVSLook;
    const r = rng(seed), HZ = 120, REC = 60, engine = Engine.create({ positionIterations: 10, velocityIterations: 8 });
    engine.gravity.y = 1.9;
    const wall = { isStatic: true, friction: 0.9 };
    Composite.add(engine.world, [Bodies.rectangle(width / 2, floor + 200, width * 3, 400, wall), Bodies.rectangle(-100, floor - 2000, 200, 6000, wall), Bodies.rectangle(width + 100, floor - 2000, 200, 6000, wall)]);
    const order = {};
    const items = blocks.map((b) => {
      const n = (order[b.batch] = (order[b.batch] ?? -1) + 1);
      const body = Bodies.rectangle(b.x + (r() - 0.5) * b.w * 0.2, -b.h * (0.8 + r() * 0.5), b.w, b.h, { restitution: 0.24, friction: 0.75, frictionStatic: 1.2, density: 0.002, chamfer: { radius: 3 } });
      Body.setAngle(body, (r() - 0.5) * 0.7);
      return { b, body, at: b.batch * gap + n * 0.07 + r() * 0.04, track: [] };
    });
    // 最后一块放下后再给 1.5 秒自然停稳
    const simEnd = Math.max(...items.map((i) => i.at)) + 1.5, steps = Math.ceil(simEnd * HZ);
    const hits = [];
    Matter.Events.on(engine, "collisionStart", (e) => { for (const p of e.pairs) { const v = Math.hypot(p.bodyA.velocity.x - p.bodyB.velocity.x, p.bodyA.velocity.y - p.bodyB.velocity.y); if (v > 6) hits.push({ t: engine.timing.timestamp / 1000, v }); } });
    for (let s = 0; s <= steps; s++) {
      for (const i of items) {
        if (!i.in && s / HZ >= i.at) { i.in = true; Body.setVelocity(i.body, { x: 0, y: 9 }); Body.setAngularVelocity(i.body, (r() - 0.5) * 0.05); Composite.add(engine.world, i.body); }
        if (s % (HZ / REC) === 0) i.track.push(i.in ? [i.body.position.x, i.body.position.y, i.body.angle] : null);
      }
      Engine.update(engine, 1000 / HZ);
    }
    Engine.clear(engine);
    const snap = simEnd + hold * 0, end = snap + settle;
    const pose = (i, t) => {
      const f = Math.min(i.track.length - 1, Math.max(0, t * REC)), a = i.track[Math.floor(f)], b = i.track[Math.min(i.track.length - 1, Math.floor(f) + 1)];
      if (!a) return null;
      const k = f % 1, p = b ? a.map((v, n) => lerp(v, b[n], k)) : a;
      const s = seg(t, snap, end, ease.io), flat = Math.round(p[2] / (Math.PI * 2)) * Math.PI * 2;
      return [lerp(p[0], i.b.x, s), lerp(p[1], i.b.y, s), lerp(p[2], flat, s)];
    };
    return {
      end, snap, hits,
      seek(t) {
        for (const i of items) {
          const p = t < 0 ? null : pose(i, t);
          set(i.b.node, { visibility: p ? "visible" : "hidden", ...(p ? { transform: `translate(${p[0] - i.b.w / 2}px,${p[1] - i.b.h / 2}px) rotate(${p[2]}rad)` } : {}) });
        }
      },
      /** 停稳后任意两块是否重叠 */
      overlaps() {
        let n = 0;
        items.forEach((a, x) => items.slice(x + 1).forEach((c) => { if (Math.abs(a.b.x - c.b.x) < (a.b.w + c.b.w) / 2 - 1 && Math.abs(a.b.y - c.b.y) < (a.b.h + c.b.h) / 2 - 1) n++; }));
        return n;
      },
    };
  },
});
