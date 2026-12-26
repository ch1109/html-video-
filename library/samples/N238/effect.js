/* N238 拨一下就到晚上：确定性状态机 effect。 */
AVSLook.effect("N238", {
  duration: 5.0,
  create() {
    const { seg, ease } = AVSLook;
    function sample(t) {
      let prog = 0, hover = 0, err = 0, state = "idle", badge = "白天";
      if (t >= 0.4 && t < 1.0) { hover = seg(t, 0.4, 0.85, ease.out); state = "hover"; badge = "开关预告"; }
      else if (t >= 1.0 && t < 1.8) { prog = seg(t, 1.0, 1.8, ease.io); state = "dragging"; badge = "圆形扩散中"; }
      else if (t >= 1.8 && t < 2.9) { prog = 1; state = "dropped"; badge = "已切到夜间"; }
      else if (t >= 2.9 && t < 3.8) { prog = 1; err = seg(t, 2.9, 3.1, ease.out) * (1 - seg(t, 3.6, 3.8, ease.io)); state = "error"; badge = "极夜档未开放"; }
      else if (t >= 3.8) { prog = 1 - seg(t, 3.8, 4.6, ease.io); state = prog > 0.05 ? "cancelled" : "idle"; badge = prog > 0.05 ? "拨回白天" : "白天"; }
      return { prog, hover, err, state, badge };
    }
    return { sample, duration: 5.0 };
  },
});
