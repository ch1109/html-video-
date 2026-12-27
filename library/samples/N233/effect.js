/* N233 产品不动，说明往上走：确定性六态状态机 effect。 */
AVSLook.effect("N233", {
  duration: 5.6,
  create() {
    const { clamp, ease, lerp, seg } = AVSLook;
    function sample(t) {
      let step = 0, knobRot = 0, showAll = 0, err = 0, state = "idle", badge = "第1段 · 外壳";
      if (t >= 0.35 && t < 1.05) {
        step = 0; state = "hover"; badge = "聚焦「外壳」";
      } else if (t >= 1.05 && t < 2.2) {
        step = lerp(0, 1, seg(t, 1.05, 1.6, ease.io));
        state = "dragging"; badge = "第2段 · 缓冲层";
      } else if (t >= 2.2 && t < 3.6) {
        step = lerp(1, 2, seg(t, 2.2, 2.75, ease.io));
        knobRot = seg(t, 2.75, 3.55, ease.io) * Math.PI * 2;
        state = "dropped"; badge = "第3段 · 调节旋钮";
      } else if (t >= 3.6 && t < 4.35) {
        step = 2; knobRot = Math.PI * 2;
        err = seg(t, 3.6, 3.78, ease.out) * (1 - seg(t, 4.18, 4.35, ease.io));
        state = "error"; badge = "未标注内衬锁定";
      } else if (t >= 4.35) {
        step = 2; knobRot = Math.PI * 2;
        showAll = seg(t, 4.35, 4.95, ease.out);
        state = showAll < 0.9 ? "cancelled" : "idle";
        badge = showAll < 0.9 ? "恢复完整结构" : "三层完整呈现";
      }
      return { step, active: clamp(Math.round(step), 0, 2), knobRot, showAll: clamp(showAll), err: clamp(err), state, badge };
    }
    return { sample, duration: 5.6 };
  },
});
