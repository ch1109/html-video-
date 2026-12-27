/* E015 邻项让位：确定性六态状态机 effect。 */
AVSLook.effect("E015", {
  duration: 5.0,
  create() {
    const { clamp, ease, lerp, seg } = AVSLook;
    function sample(t) {
      let focus = -1, err = 0, state = "idle", badge = "光标离开原位";
      if (t >= 0.35 && t < 0.95) {
        focus = lerp(0.4, 2.0, seg(t, 0.35, 0.95, ease.out));
        state = "hover"; badge = "邻项按距让位";
      } else if (t >= 0.95 && t < 2.35) {
        focus = lerp(2.0, 4.0, seg(t, 0.95, 2.35, ease.io));
        state = "dragging"; badge = "焦点滑移同步";
      } else if (t >= 2.35 && t < 3.05) {
        focus = 4.0;
        state = "dropped"; badge = "停靠「声音」";
      } else if (t >= 3.05 && t < 3.85) {
        focus = 5.45;
        err = seg(t, 3.1, 3.25, ease.out) * (1 - seg(t, 3.65, 3.85, ease.io));
        state = "error"; badge = "越界轻抖回弹";
      } else if (t >= 3.85 && t < 4.6) {
        focus = lerp(5.0, 1.0, seg(t, 3.85, 4.55, ease.out5));
        state = "cancelled"; badge = "水波复位";
      }
      const idx = focus < 0 ? 1 : clamp(Math.round(focus), 0, 5);
      return { focus, idx, err: clamp(err), state, badge };
    }
    return { sample, duration: 5.0 };
  },
});
