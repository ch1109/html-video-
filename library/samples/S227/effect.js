/* S227 会呼吸的图标：确定性六态状态机 effect。 */
AVSLook.effect("S227", {
  duration: 5.0,
  create() {
    const { clamp, ease, seg } = AVSLook;
    function sample(t) {
      let ok = 0, retry = 0, shake = 0, state = "idle", badge = "全部等待呼吸";
      if (t >= 0.4 && t < 1.15) {
        state = "hover"; badge = "圆环呼吸同步中";
      } else if (t >= 1.15 && t < 1.75) {
        ok = seg(t, 1.15, 1.75, ease.out);
        retry = seg(t, 1.25, 1.75, ease.out);
        state = "dragging"; badge = "状态切换过渡中";
      } else if (t >= 1.75 && t < 2.8) {
        ok = 1; retry = 1;
        state = "dropped"; badge = "三态并列对比";
      } else if (t >= 2.8 && t < 3.65) {
        ok = 1; retry = 1;
        shake = seg(t, 2.8, 2.98, ease.out) * (1 - seg(t, 3.4, 3.65, ease.io));
        state = "error"; badge = "右侧重试抖动提示";
      } else if (t >= 3.65 && t < 4.55) {
        ok = 1 - seg(t, 3.65, 4.35, ease.io);
        retry = 1 - seg(t, 3.65, 4.25, ease.io);
        state = "cancelled"; badge = "点击重试复位";
      }
      return { ok: clamp(ok), retry: clamp(retry), shake: clamp(shake), state, badge };
    }
    return { sample, duration: 5.0 };
  },
});
