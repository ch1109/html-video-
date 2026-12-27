/* S183 负形字窗：确定性时间轴 effect。前段静读字窗，中段加速放大冲出画幅，后段完整停留新场景。 */
AVSLook.effect("S183", {
  duration: 4.2,
  create({ seconds = 1.65 } = {}) {
    const { clamp, ease, seg, lerp } = AVSLook;
    const hold = 1.1;
    const zoomEnd = hold + clamp(seconds, 0.8, 2.8);
    function sample(t) {
      const tt = clamp(t, 0, 4.2);
      // 0~0.35s 从前场平稳叠出纸面字窗（确保首帧是干净前场）
      const matteIn = seg(tt, 0.08, 0.42, ease.out);
      const zoomK = seg(tt, hold, zoomEnd, ease.in);
      const scale = lerp(1.0, 11.5, zoomK);
      // 冲出画幅末尾把底板彻底退净，保证尾帧 100% 是无残留后场
      const matteAlpha = matteIn * (1 - seg(tt, zoomEnd - 0.18, zoomEnd + 0.05, ease.out));
      return { matteAlpha: clamp(matteAlpha), scale, zoomK, progress: clamp(tt / 4.2) };
    }
    return { sample, duration: 4.2 };
  },
});
