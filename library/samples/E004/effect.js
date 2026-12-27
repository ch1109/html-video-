/* E004 字腔穿越：先停读字腔，再以空腔中心为原点指数加速放大穿透，后层维持原速不受放大影响。 */
AVSLook.effect("E004", {
  duration: 4.0,
  create({ seconds = 1.5 } = {}) {
    const { clamp, ease, seg, lerp } = AVSLook;
    const startZoom = 1.05;
    const endZoom = startZoom + clamp(seconds, 0.7, 2.5);
    function sample(t) {
      const tt = clamp(t, 0, 4.0);
      const maskIn = seg(tt, 0.08, 0.42, ease.out);
      const zoomK = seg(tt, startZoom, endZoom, ease.in);
      // 指数型冲刺感：从 1.0 撑开到 18 倍直至内壁彻底越出画框
      const holeScale = lerp(1.0, 18.0, zoomK * zoomK * 0.65 + zoomK * 0.35);
      const overlayAlpha = maskIn * (1 - seg(tt, endZoom - 0.16, endZoom + 0.04, ease.out));
      return { overlayAlpha: clamp(overlayAlpha), holeScale, zoomK, progress: clamp(tt / 4.0) };
    }
    return { sample, duration: 4.0 };
  },
});
