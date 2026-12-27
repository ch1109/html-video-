/* N232 往下滚就潜到海底：确定性六态状态机 effect。 */
AVSLook.effect("N232", {
  duration: 6.0,
  create() {
    const { clamp, ease, seg } = AVSLook;
    function sample(t) {
      let depth = 0, err = 0, state = "idle", badge = "停在海面 0m";
      if (t >= 0.5 && t < 1.1) {
        depth = 0.04 * seg(t, 0.5, 1.1, ease.out);
        state = "hover"; badge = "开始下潜";
      } else if (t >= 1.1 && t < 3.65) {
        depth = 0.04 + 0.96 * seg(t, 1.1, 3.65, ease.io);
        state = "dragging"; badge = "同步下潜中";
      } else if (t >= 3.65 && t < 4.55) {
        depth = 1.0;
        state = "dropped"; badge = "到达海底微光";
      } else if (t >= 4.55 && t < 5.15) {
        depth = 1.0;
        err = seg(t, 4.55, 4.7, ease.out) * (1 - seg(t, 5.0, 5.15, ease.io));
        state = "error"; badge = "已达海床极限";
      } else if (t >= 5.15) {
        depth = 1 - seg(t, 5.15, 5.88, ease.out5);
        state = depth > 0.03 ? "cancelled" : "idle";
        badge = depth > 0.03 ? "回升返回海面" : "停在海面 0m";
      }
      return { depth: clamp(depth), err: clamp(err), state, badge };
    }
    return { sample, duration: 6.0 };
  },
});
