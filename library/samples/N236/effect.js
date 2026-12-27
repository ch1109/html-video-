/* N236 先给轮廓再给内容：确定性六态状态机 effect。 */
AVSLook.effect("N236", {
  duration: 5.6,
  create() {
    const { clamp, ease, seg } = AVSLook;
    function sample(t) {
      const aTitle = seg(t, 0.75, 1.05, ease.out);
      const aImg = seg(t, 1.75, 2.05, ease.out);
      const aStep12 = seg(t, 2.65, 2.95, ease.out);
      const aStep3 = seg(t, 3.65, 3.95, ease.out);
      const leftReady = seg(t, 3.7, 4.05, ease.out);
      let err = 0, state = "idle", badge = "骨架轮廓已就位";
      if (t >= 0.4 && t < 1.2) {
        state = "hover"; badge = "标题率先填入";
      } else if (t >= 1.2 && t < 2.2) {
        state = "dragging"; badge = "主图同位显现";
      } else if (t >= 2.2 && t < 2.75) {
        err = seg(t, 2.2, 2.35, ease.out) * (1 - seg(t, 2.6, 2.75, ease.io));
        state = "error"; badge = "弱网重试第 3 步";
      } else if (t >= 2.75 && t < 4.8) {
        state = "dropped"; badge = "零位移全部就绪";
      } else if (t >= 4.8) {
        state = "cancelled"; badge = "重播加载对比";
      }
      const shimmer = (t % 1.6) / 1.6;
      return { aTitle, aImg, aStep12, aStep3, leftReady, shimmer, err: clamp(err), state, badge };
    }
    return { sample, duration: 5.6 };
  },
});
