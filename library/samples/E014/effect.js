/* E014 共享边界变形：同一个外壳在几个界面之间改变位置、宽高和圆角；壳里的文字各自排版，绝不跟着压扁。
 * create({shell: 外壳节点, states: [{x,y,w,h,r,shadow,bg}], pages: [各状态的内容节点], titles: [{node,x,y,size}], times: [[起,止],…]})
 * 内容节点按各自状态的最终尺寸排好；标题只做等比缩放。 */
AVSLook.effect("E014", {
  duration: 0.9,
  create({ shell, states, pages, title, titles, times }) {
    const { seg, ease, lerp, set } = AVSLook;
    const base = titles[0].size;
    set(title, { transformOrigin: "0 0", left: "0px", top: "0px", fontSize: base + "px" });
    return {
      seek(t) {
        let i = 0, k = 0;
        times.forEach(([a, b], n) => { if (t >= a) { i = n; k = seg(t, a, b, ease.io); } });
        const A = states[i], B = states[i + 1] || A, m = (p) => lerp(A[p], B[p], k);
        set(shell, { left: m("x") + "px", top: m("y") + "px", width: m("w") + "px", height: m("h") + "px", borderRadius: m("r") + "px",
          boxShadow: `0 ${m("shadow") * 0.5}px ${m("shadow")}px rgba(20,34,30,${0.05 + m("shadow") / 500})` });
        // 旧内容先退，新内容后进，中间留一段只有外壳和标题，避免两套排版叠在一起
        pages.forEach((p, n) => {
          const o = n === i ? 1 - seg(k, 0, 0.34, ease.lin) : n === i + 1 ? seg(k, 0.62, 1, ease.lin) : 0;
          set(p, { opacity: o, visibility: o > 0 ? "visible" : "hidden" });
        });
        const a = titles[i], b = titles[i + 1] || a, s = lerp(a.size, b.size, k) / base;
        set(title, { transform: `translate(${lerp(a.x, b.x, k)}px,${lerp(a.y, b.y, k)}px) scale(${s})` });
      },
    };
  },
});
