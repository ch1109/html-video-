/* N237 填错了当场告诉你：确定性状态机 effect。 */
AVSLook.effect("N237", {
  duration: 5.0,
  create() {
    const { seg, ease } = AVSLook;
    function sample(t) {
      let state = "idle", badge = "待填写", phone = "", err = 0, ok = 0, cleared = 0;
      if (t >= 0.4 && t < 1.0) { state = "hover"; badge = "聚焦输入框"; }
      else if (t >= 1.0 && t < 1.9) { state = "dragging"; badge = "正在输入"; phone = "1380013800".slice(0, Math.floor(seg(t, 1.0, 1.85, ease.lin) * 10)); }
      else if (t >= 1.9 && t < 3.0) { state = "error"; badge = "当场报错：还差 1 位"; phone = "1380013800"; err = 1; }
      else if (t >= 3.0 && t < 4.1) { state = "dropped"; badge = "已修正并寄出"; phone = "13800138000"; ok = 1; }
      else if (t >= 4.1) { state = "cancelled"; badge = "Esc 清空取消"; cleared = 1; }
      return { state, badge, phone, err, ok, cleared };
    }
    return { sample, duration: 5.0 };
  },
});
