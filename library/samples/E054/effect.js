/* E054 刻度下潜：读数固定在画面中央，深度刻度反向上滑；到关键层减速，过层后再加速。
 * create({levels: [各层深度], from, slow: 每层停读秒数, travel: 每段行进秒数}) → {seek(t) → {depth, level, near}, duration, at: [各层到达秒数]}
 * depth 与 levels 同单位；停读时仍以极慢速度下沉，画面不会突然冻住。刻度不是真实深度时，画面上要写明“示意”。 */
AVSLook.effect("E054", {
  duration: 6,
  create({ levels, from = 0, slow = 1.2, travel = 0.9, creep = 0.04 }) {
    const { ease, clamp, lerp } = AVSLook, dwell = levels.map((_, i) => (Array.isArray(slow) ? slow[i] : slow));
    const stops = []; let t0 = 0, prev = from;
    levels.forEach((d, i) => { const drift = (d - prev) * creep; stops.push({ t0, t1: t0 + travel, t2: t0 + travel + dwell[i], a: prev, b: d - drift, c: d + drift }); prev = d + drift; t0 += travel + dwell[i]; });
    return {
      duration: t0, at: stops.map((s) => s.t1),
      seek(t) {
        const i = Math.max(0, stops.findIndex((s) => t < s.t2)), s = t >= t0 ? stops[stops.length - 1] : stops[i];
        const depth = t < s.t1 ? lerp(s.a, s.b, ease.io(clamp((t - s.t0) / travel))) : lerp(s.b, s.c, clamp((t - s.t1) / (s.t2 - s.t1)));
        const n = t >= t0 ? stops.length - 1 : i;
        return { depth, level: t >= s.t1 - 0.15 ? n : n - 1, near: clamp((t - s.t1 + 0.25) / 0.4) };
      },
    };
  },
});
