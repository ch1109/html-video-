/* 中性底版：两根摆臂，看清接点前后方向和速度是否连续。 */
AVSLook.sample("E008", {
  duration: 4,
  create({ root, w, h }) {
    const { el, set } = AVSLook, L = Math.min(w, h) * 0.6;
    root.style.background = "#F3F3F1";
    const arm = (bg, fg, pivot) => {
      const p = el(root, { position: "absolute", inset: 0, background: bg });
      const n = el(p, { position: "absolute", left: pivot, top: h * 0.82 - L, width: L * 0.09, height: L, background: fg, transformOrigin: "50% 100%" });
      el(n, { position: "absolute", left: -L * 0.045, top: -L * 0.09, width: L * 0.18, height: L * 0.18, borderRadius: "50%", background: "#E2371C" });
      return { p, n };
    };
    const A = arm("#F3F3F1", "#222", w * 0.5), B = arm("#222", "#F3F3F1", w * 0.5);
    const N = 73, clip = (n, f) => ({ frames: N, draw: (i) => set(n, { transform: `rotate(${f(i / (N - 1))}deg)` }) });
    const fx = AVSLook.effects.E008.create({ a: clip(A.n, (k) => 55 - 55 * k ** 2.6), b: clip(B.n, (k) => -55 * (1 - (1 - k) ** 2.6)), cut: 1.9 });
    return { seek(t) { const on = fx.seek(t); B.p.style.visibility = on === "b" ? "visible" : "hidden"; } };
  },
});
