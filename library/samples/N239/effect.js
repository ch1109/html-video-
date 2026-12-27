/* N239 拉一下看从前和现在：确定性六态状态机 effect。 */
AVSLook.effect("N239", {
  duration: 5.6,
  create() {
    const { clamp, ease, lerp, seg } = AVSLook;
    function sample(t) {
      let line = 0.5, err = 0, state = "idle", badge = "停在正中对比";
      if (t >= 0.45 && t < 1.0) {
        line = 0.5; state = "hover"; badge = "光标握住滑块";
      } else if (t >= 1.0 && t < 2.2) {
        line = lerp(0.5, 0.22, seg(t, 1.0, 2.2, ease.io));
        state = "dragging"; badge = "向左露出新绿林";
      } else if (t >= 2.2 && t < 3.6) {
        line = lerp(0.22, 0.78, seg(t, 2.2, 3.6, ease.io));
        state = "dropped"; badge = "向右重现旧烟囱";
      } else if (t >= 3.6 && t < 4.35) {
        line = 0.80;
        err = seg(t, 3.6, 3.76, ease.out) * (1 - seg(t, 4.18, 4.35, ease.io));
        state = "error"; badge = "已达右边界回弹";
      } else if (t >= 4.35) {
        line = lerp(0.80, 0.5, seg(t, 4.35, 5.15, ease.out5));
        state = Math.abs(line - 0.5) > 0.01 ? "cancelled" : "idle";
        badge = Math.abs(line - 0.5) > 0.01 ? "拉回正中收尾" : "停在正中对比";
      }
      return { line: clamp(line, 0.14, 0.86), err: clamp(err), state, badge };
    }
    return { sample, duration: 5.6 };
  },
});
