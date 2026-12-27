/* N234 鼠标走到哪亮到哪：确定性六态状态机 effect。 */
AVSLook.effect("N234", {
  duration: 5.6,
  create() {
    const { clamp, ease, lerp, seg } = AVSLook;
    function sample(t) {
      // 归一化坐标 [0,1]；依次经过左上 -> 旧椅子 -> 立式钢琴 -> 空白墙面提示 -> 睡猫 -> 扩满全屏
      let px = 0.16, py = 0.28, r = 0.0, reveal = 0, err = 0, state = "idle", badge = "全黑悬念开场";
      if (t >= 0.45 && t < 1.25) {
        const k = seg(t, 0.45, 1.2, ease.io);
        px = lerp(0.16, 0.22, k); py = lerp(0.28, 0.64, k);
        r = seg(t, 0.45, 0.8, ease.out);
        state = "hover"; badge = "发现 · 旧椅子";
      } else if (t >= 1.25 && t < 2.25) {
        const k = seg(t, 1.25, 1.85, ease.io);
        px = lerp(0.22, 0.51, k); py = lerp(0.64, 0.56, k) - Math.sin(k * Math.PI) * 0.08;
        r = 1;
        state = "dragging"; badge = "发现 · 立式钢琴";
      } else if (t >= 2.25 && t < 2.9) {
        px = lerp(0.51, 0.68, seg(t, 2.25, 2.55, ease.io));
        py = 0.42; r = 1;
        err = seg(t, 2.45, 2.6, ease.out) * (1 - seg(t, 2.75, 2.9, ease.io));
        state = "error"; badge = "此处空墙 · 往右下";
      } else if (t >= 2.9 && t < 3.85) {
        const k = seg(t, 2.9, 3.35, ease.io);
        px = lerp(0.68, 0.78, k); py = lerp(0.42, 0.70, k);
        r = 1;
        state = "dropped"; badge = "发现 · 睡猫";
      } else if (t >= 3.85 && t < 4.95) {
        px = 0.78; py = 0.70; r = 1;
        reveal = seg(t, 3.85, 4.65, ease.in);
        state = "dropped"; badge = "全景揭晓";
      } else if (t >= 4.95) {
        px = 0.78; py = 0.70; r = 1;
        reveal = 1 - seg(t, 4.95, 5.45, ease.io);
        state = reveal > 0.05 ? "cancelled" : "idle";
        badge = reveal > 0.05 ? "重新熄灯" : "全黑悬念开场";
      }
      return { px, py, r: clamp(r), reveal: clamp(reveal), err: clamp(err), state, badge };
    }
    return { sample, duration: 5.6 };
  },
});
