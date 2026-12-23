/* E051 纵转横行：先沿纵向进入，到位后同一股运动转成横移，逐站停靠；每站停留按字数分配。
 * create({stations: [{x, chars}], enterY, enter, move, perChar, minStay}) → {seek(t) → {x, y, station, k}, duration, stops: [{in, out}]}
 * x、y 为镜头位置，由调用方换算成画面平移。转向处速度不断：纵向收尾与横向起步重叠四分之一。 */
AVSLook.effect("E051", {
  duration: 8,
  create({ stations, enterY = 1000, enter = 1.1, move = 0.8, perChar = 0.12, minStay = 0.7, maxStay = 2.4 }) {
    const { seg, ease, clamp, lerp } = AVSLook, stops = [], lead = enter * 0.25;
    let t = enter - lead;
    stations.forEach((s, i) => { const go = i ? move : move * 0.9, stay = clamp(s.chars * perChar, minStay, maxStay); stops.push({ from: t, in: t + go, out: t + go + stay }); t += go + stay; });
    const x0 = stations[0].x - (stations[1] ? (stations[1].x - stations[0].x) * 0.45 : 400);
    return {
      duration: t, stops,
      seek(t) {
        let i = 0; stops.forEach((s, n) => { if (t >= s.from) i = n; });
        const s = stops[i], k = seg(t, s.from, s.in, ease.io);
        return { x: lerp(i ? stations[i - 1].x : x0, stations[i].x, k), y: enterY * (1 - seg(t, 0, enter, ease.out)), station: k > 0.55 ? i : i - 1, k };
      },
    };
  },
});
