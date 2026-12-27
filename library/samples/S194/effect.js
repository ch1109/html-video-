/* S194 弹性工具坞：确定性六态状态机 effect。 */
AVSLook.effect("S194", {
  duration: 5.4,
  create() {
    const { clamp, ease, lerp, seg } = AVSLook;
    function sample(t) {
      let focus = -1, err = 0, state = "idle", badge = "工具待选";
      if (t >= 0.35 && t < 1.0) {
        focus = lerp(-0.5, 0.2, seg(t, 0.35, 1.0, ease.out));
        state = "hover"; badge = "移入弧线感应";
      } else if (t >= 1.0 && t < 2.55) {
        focus = lerp(0.2, 5.0, seg(t, 1.0, 2.55, ease.io));
        state = "dragging"; badge = "联动放大换色";
      } else if (t >= 2.55 && t < 3.15) {
        focus = 5.0;
        state = "dropped"; badge = "停靠「导出」";
      } else if (t >= 3.15 && t < 4.0) {
        focus = lerp(5.0, 6.0, seg(t, 3.15, 3.45, ease.out));
        err = seg(t, 3.4, 3.55, ease.out) * (1 - seg(t, 3.85, 4.0, ease.io));
        state = "error"; badge = "插件只读锁定";
      } else if (t >= 4.0 && t < 5.0) {
        focus = lerp(6.0, 1.0, seg(t, 4.0, 4.95, ease.out5));
        state = "cancelled"; badge = "回滑复位";
      } else if (t >= 5.0) {
        focus = 1.0;
        state = "idle"; badge = "工具待选";
      }
      const activeIdx = focus < 0 ? 0 : clamp(Math.round(focus), 0, 6);
      return { focus, activeIdx, err: clamp(err), state, badge };
    }
    return { sample, duration: 5.4 };
  },
});
