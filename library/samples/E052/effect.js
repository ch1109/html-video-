/* E052 图标扩幕：图标轻呼吸 → 小幅移向中心 → 加速盖满四角 → 揭晓新画面。 */
AVSLook.effect("E052", {
  duration: 3.8,
  create({ seconds = 0.72 } = {}) {
    const { clamp, ease, seg } = AVSLook;
    const moveStart = 0.78;
    const expandStart = 1.05;
    const expandEnd = expandStart + clamp(seconds, 0.45, 1.8);
    const revealStart = expandEnd + 0.16;
    const revealEnd = Math.min(3.55, revealStart + 0.72);
    function sample(t) {
      const tt = clamp(t, 0, 3.8);
      const intro = seg(tt, 0.08, 0.4, ease.out);
      const breath = 1 + 0.10 * Math.sin(tt * 6.0) * (1 - seg(tt, moveStart, moveStart + 0.15, ease.out));
      const drift = seg(tt, moveStart, expandEnd * 0.75, ease.io);
      const expand = seg(tt, expandStart, expandEnd, ease.in);
      const reveal = seg(tt, revealStart, revealEnd, ease.out5);
      return { intro, breath, drift, expand, reveal, progress: clamp(tt / 3.8) };
    }
    return { sample, duration: 3.8 };
  },
});
