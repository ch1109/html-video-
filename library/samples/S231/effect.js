/* S231 章节门户：圆点原地呼吸 → 加速扩张盖满全屏色面门户 → 圆面退为边框揭示后场。 */
AVSLook.effect("S231", {
  duration: 4.0,
  create({ seconds = 0.95 } = {}) {
    const { clamp, ease, seg } = AVSLook;
    const expandStart = 0.95;
    const expandEnd = expandStart + clamp(seconds, 0.45, 2.0);
    const openStart = expandEnd + 0.52;
    const openEnd = Math.min(3.7, openStart + 0.75);
    function sample(t) {
      const tt = clamp(t, 0, 4.0);
      const cardIn = seg(tt, 0.12, 0.45, ease.out);
      const breath = 1 + 0.12 * Math.sin(tt * 5.6) * (1 - seg(tt, expandStart, expandStart + 0.2, ease.out));
      const expand = seg(tt, expandStart, expandEnd, ease.in);
      const titleIn = seg(tt, expandEnd - 0.12, expandEnd + 0.28, ease.out);
      const revealTo = seg(tt, openStart, openEnd, ease.io);
      return { cardIn, breath, expand, titleIn, revealTo, progress: clamp(tt / 4.0) };
    }
    return { sample, duration: 4.0 };
  },
});
