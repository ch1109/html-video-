/* S192 焦点工作台：确定性六态状态机 effect。
 * 状态枚举：idle / hover / dragging / dropped / cancelled / error
 */
AVSLook.effect("S192", {
  duration: 5.2,
  create() {
    const { clamp, ease, seg } = AVSLook;
    function sample(t) {
      let cur = 0, hover = 0, pop = 0, err = 0, state = "idle", badge = "全灰待命";
      if (t >= 0.35 && t < 1.05) {
        cur = seg(t, 0.35, 0.95, ease.io);
        hover = seg(t, 0.72, 1.05, ease.out);
        state = "hover"; badge = "光标悬停唤醒";
      } else if (t >= 1.05 && t < 1.75) {
        cur = 1; hover = 1;
        pop = seg(t, 1.05, 1.7, ease.back);
        state = "dragging"; badge = "放大卡片弹出";
      } else if (t >= 1.75 && t < 2.95) {
        cur = 1; hover = 1; pop = 1;
        state = "dropped"; badge = "焦点讲解中";
      } else if (t >= 2.95 && t < 3.65) {
        cur = 1;
        pop = 1 - seg(t, 2.95, 3.45, ease.out5);
        hover = 1 - seg(t, 3.2, 3.65, ease.io);
        state = "cancelled"; badge = "大卡收回原位";
      } else if (t >= 3.65 && t < 4.55) {
        err = seg(t, 3.65, 3.82, ease.out) * (1 - seg(t, 4.32, 4.55, ease.io));
        state = "error"; badge = "云同步未登录";
      } else if (t >= 4.55) {
        state = "idle"; badge = "全灰待命";
      }
      return { cur: clamp(cur), hover: clamp(hover), pop: clamp(pop, 0, 1.08), err: clamp(err), state, badge };
    }
    return { sample, duration: 5.2 };
  },
});
