/* E125 拖放吸附：按确定性时间轴给出卡片位置、抬升比例、阴影强度、槽位高亮与状态标签。
 * create({start, okZone, badZone, snapRadius}) -> {sample(t)}
 * 状态枚举：idle / dragging / hover / dropped / cancelled / error
 */
AVSLook.effect("E125", {
  duration: 4.8,
  create({ start, okZone, badZone, snapRadius = 55 }) {
    const { clamp, lerp, ease, seg } = AVSLook;
    function sample(t) {
      let x = start.x, y = start.y, lift = 0, rot = 0;
      let okHot = 0, badHot = 0, okDone = 0, state = "idle", badge = "待抓取";
      if (t >= 0.45 && t < 1.85) {
        const k = seg(t, 0.45, 1.85, ease.io);
        x = lerp(start.x, okZone.x, k);
        y = lerp(start.y, okZone.y, k) - Math.sin(k * Math.PI) * 28;
        lift = Math.min(1, seg(t, 0.45, 0.7, ease.out));
        rot = Math.sin(k * Math.PI) * -2.2;
        const dist = Math.hypot(x - okZone.x, y - okZone.y);
        if (dist <= snapRadius * 1.9) {
          okHot = clamp(1 - dist / (snapRadius * 1.9));
          state = "hover";
          badge = "吸附预告";
        } else {
          state = "dragging";
          badge = "拖动中";
        }
      } else if (t >= 1.85 && t < 2.95) {
        const settle = seg(t, 1.85, 2.2, ease.back);
        x = okZone.x;
        y = okZone.y;
        lift = Math.max(0, 1 - seg(t, 1.85, 2.15, ease.out));
        okHot = Math.max(0, 1 - seg(t, 1.85, 2.35, ease.out));
        okDone = clamp(settle);
        state = "dropped";
        badge = "已吸附落位";
      } else if (t >= 2.95 && t < 4.1) {
        const go = seg(t, 2.95, 3.55, ease.io);
        x = lerp(okZone.x, badZone.x, go);
        y = lerp(okZone.y, badZone.y, go) + Math.sin(go * Math.PI) * 20;
        lift = go < 1 ? 0.9 : 0.4;
        if (t >= 3.55 && t < 3.98) {
          const s = (t - 3.55) / 0.43;
          x += Math.sin(s * Math.PI * 6) * 14 * (1 - s);
          badHot = 1;
          state = "error";
          badge = "类型不匹配";
        } else {
          badHot = seg(t, 3.25, 3.55, ease.out);
          state = "dragging";
          badge = "移向错区";
        }
      } else if (t >= 4.1) {
        const back = seg(t, 4.1, 4.55, ease.out5);
        x = lerp(badZone.x, start.x, back);
        y = lerp(badZone.y, start.y, back);
        lift = (1 - back) * 0.5;
        state = back < 0.95 ? "cancelled" : "idle";
        badge = back < 0.95 ? "回弹原位" : "待抓取";
      }
      return { x, y, lift, rot, okHot, badHot, okDone, state, badge };
    }
    return { sample, duration: 4.8 };
  },
});
