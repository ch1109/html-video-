/* E008 动作接剪：两段素材在各自动作最快的一帧相接，前一段的手往哪边走，后一段就从同一方向接着走。
 * create({a: {frames, draw(i)}, b: {frames, draw(i)}, cut, lead, tail}) → {seek(t) → "a" | "b"}
 * a 的最后一帧、b 的第一帧须为各自的动作峰值；lead / tail 为两段动作的秒数。cut 之外保持首帧或末帧。 */
AVSLook.effect("E008", {
  duration: 3,
  create({ a, b, cut = 1.4, lead = 1.2, tail = 1.2 }) {
    const { clamp } = AVSLook;
    let last = [-1, -1];
    return {
      cut,
      seek(t) {
        const i = Math.round(clamp((t - (cut - lead)) / lead) * (a.frames - 1)), j = Math.round(clamp((t - cut) / tail) * (b.frames - 1));
        if (i !== last[0]) a.draw(i);
        if (j !== last[1]) b.draw(j);
        last = [i, j];
        return t < cut ? "a" : "b";
      },
    };
  },
});
