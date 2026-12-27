/* S195 桌面编舞：确定性六态状态机 effect。 */
AVSLook.effect("S195", {
  duration: 5.4,
  create() {
    const { clamp, ease, seg } = AVSLook;
    function sample(t) {
      // w0/w1/w2 表示每个窗口从底部标签(0)到中央前台(1)的权重
      let w0 = 1, w1 = 0, w2 = 0, err = 0, state = "idle", badge = "审阅窗口前台";
      if (t >= 0.45 && t < 1.15) {
        const k = seg(t, 0.45, 1.15, ease.io);
        w0 = 1 - k; w1 = k;
        state = "hover"; badge = "交接至「批注」";
      } else if (t >= 1.15 && t < 2.0) {
        w0 = 0; w1 = 1;
        state = "dropped"; badge = "批注窗口前台";
      } else if (t >= 2.0 && t < 2.7) {
        const k = seg(t, 2.0, 2.7, ease.io);
        w1 = 1 - k; w2 = k;
        state = "dragging"; badge = "交接至「交付」";
      } else if (t >= 2.7 && t < 3.55) {
        w1 = 0; w2 = 1;
        state = "dropped"; badge = "交付窗口前台";
      } else if (t >= 3.55 && t < 4.35) {
        w2 = 1;
        err = seg(t, 3.55, 3.72, ease.out) * (1 - seg(t, 4.15, 4.35, ease.io));
        state = "error"; badge = "字体缺失暂缓";
      } else if (t >= 4.35 && t < 5.05) {
        const k = seg(t, 4.35, 5.05, ease.out5);
        w2 = 1 - k; w0 = k;
        state = "cancelled"; badge = "回退「审阅」";
      }
      return { w: [clamp(w0), clamp(w1), clamp(w2)], err: clamp(err), state, badge };
    }
    return { sample, duration: 5.4 };
  },
});
