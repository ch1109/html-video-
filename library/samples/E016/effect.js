/* E016 窗口归栈：前窗缩回自身标签与后窗从自身标签升起重叠 1/3，中心文件胶囊稳停最上层。 */
AVSLook.effect("E016", {
  duration: 4.0,
  create() {
    const { clamp, ease, seg } = AVSLook;
    function sample(t) {
      const tt = clamp(t, 0, 4.0);
      // 0~0.42s 全屏前场平稳收束进桌面主窗口
      const deskIn = seg(tt, 0.1, 0.55, ease.out);
      // 0.85~1.75s 橙窗缩回底边标签
      const shrinkFrom = seg(tt, 0.85, 1.75, ease.io);
      // 1.35~2.35s 蓝标签升成中央大窗（与退场重叠约 1/3）
      const growTo = seg(tt, 1.35, 2.35, ease.out5);
      // 2.95~3.65s 后场窗口平顺铺满全屏收尾
      const deskOut = seg(tt, 2.95, 3.65, ease.io);
      return { deskIn, shrinkFrom, growTo, deskOut, progress: clamp(tt / 4.0) };
    }
    return { sample, duration: 4.0 };
  },
});
