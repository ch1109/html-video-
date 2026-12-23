/* E001 字义挤压：两侧字向中心压住关键词，关键词变窄，再一起松开回到标准字宽。
 * create({left: [节点], key: 节点, right: [节点], travel, min}) → {seek(t), width(t)}
 * 三组节点须已经按标准字宽排好在同一行；这里只加位移和横向缩放，停下时全部归零。字宽下限 0.75，不可调低。 */
AVSLook.effect("E001", {
  duration: 1.8,
  create({ left, key, right, travel = 400, min = 0.75 }) {
    const { seg, ease, lerp, set } = AVSLook;
    min = Math.max(0.75, min);
    const kw = key.getBoundingClientRect().width;
    // 0–0.42 冲入；0.42–0.62 压到最窄；0.62–0.92 顶住；0.92–1.35 松开并轻微回摆
    const width = (t) => {
      if (t < 0.42) return 1;
      if (t < 0.92) return lerp(1, min, seg(t, 0.42, 0.62, ease.out));
      return lerp(min, 1, seg(t, 0.92, 1.35, ease.back));
    };
    key.style.transformOrigin = "50% 60%";
    return {
      width,
      seek(t) {
        const s = Math.min(1.04, width(t)), gap = (kw * (1 - s)) / 2;
        const come = (1 - seg(t, 0, 0.42, ease.in)) * travel;
        set(key, { transform: `scaleX(${s})` });
        const shear = seg(t, 0.1, 0.42) * (1 - seg(t, 0.42, 0.7, ease.out)) * 7;
        left.forEach((n) => set(n, { transform: `translateX(${gap - come}px) skewX(${-shear}deg)` }));
        right.forEach((n) => set(n, { transform: `translateX(${come - gap}px) skewX(${shear}deg)` }));
      },
    };
  },
});
