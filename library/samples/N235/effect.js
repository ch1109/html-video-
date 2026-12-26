/* N235 一张卡片长成整页：确定性状态机 effect。
 * 状态枚举：idle / hover / dragging / dropped / cancelled / error
 */
AVSLook.effect("N235", {
  duration: 5.0,
  create() {
    const { clamp, ease, seg } = AVSLook;
    function sample(t) {
      let hover = 0, expand = 0, detail = 0, err = 0, state = "idle", badge = "待选择卡片";
      if (t >= 0.4 && t < 1.0) {
        hover = seg(t, 0.4, 0.85, ease.out);
        state = "hover"; badge = "悬停预告";
      } else if (t >= 1.0 && t < 1.85) {
        hover = 1;
        expand = seg(t, 1.0, 1.85, ease.io);
        detail = clamp((expand - 0.55) / 0.45);
        state = "dragging"; badge = "外框展开中";
      } else if (t >= 1.85 && t < 2.95) {
        expand = 1;
        detail = seg(t, 1.85, 2.35, ease.out);
        state = "dropped"; badge = "已展开整页";
      } else if (t >= 2.95 && t < 3.8) {
        expand = 1 - seg(t, 2.95, 3.8, ease.out5);
        detail = Math.max(0, 1 - seg(t, 2.95, 3.2, ease.out));
        state = "cancelled"; badge = "缩回原位";
      } else if (t >= 3.8 && t < 4.65) {
        err = seg(t, 3.8, 3.95, ease.out) * (1 - seg(t, 4.45, 4.65, ease.io));
        state = "error"; badge = "维护中未开放";
      }
      return { hover, expand, detail, err, state, badge };
    }
    return { sample, duration: 5.0 };
  },
});
