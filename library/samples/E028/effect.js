/* E028 门框接景：直线推轨进入居中门洞，门框四边同步擦出屏幕完成硬朗空间交接。 */
AVSLook.effect("E028", {
  duration: 3.8,
  create({ seconds = 1.45 } = {}) {
    const { clamp, ease, seg, lerp } = AVSLook;
    const goStart = 0.95;
    const goEnd = goStart + clamp(seconds, 0.7, 2.5);
    function sample(t) {
      const tt = clamp(t, 0, 3.8);
      const doorIn = seg(tt, 0.08, 0.45, ease.out);
      const pushK = seg(tt, goStart, goEnd, ease.io);
      // 门洞从画宽 24% 平滑推进至 125%（擦过全部四边）
      const doorFracW = lerp(0.24, 1.24, pushK * pushK * 0.55 + pushK * 0.45);
      const doorFracH = lerp(0.62, 1.32, pushK * pushK * 0.55 + pushK * 0.45);
      // 尾段彻底去掉门框层，零残留
      const wallAlpha = doorIn * (1 - seg(tt, goEnd - 0.14, goEnd + 0.02, ease.out));
      return { wallAlpha: clamp(wallAlpha), doorFracW, doorFracH, pushK, progress: clamp(tt / 3.8) };
    }
    return { sample, duration: 3.8 };
  },
});
