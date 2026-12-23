/* 中性底版：只看「原句牵出」这一个动作。 */
AVSLook.sample("E024", {
  duration: 5,
  create({ root, w, h, params, wide }) {
    const { el, spans } = AVSLook;
    root.style.background = "#F3F3F1";
    const m = Math.round(Math.min(w, h) * 0.09);
    const left = el(root, { position: "absolute", left: m, top: wide ? h * 0.34 : h * 0.13, width: wide ? w * 0.4 : w - 2 * m, fontSize: wide ? 44 : 44, lineHeight: 1.9, color: "#1b1b1b", wordBreak: "break-all" });
    const src = spans(left, params.quote);
    const right = el(root, { position: "absolute", left: wide ? w * 0.56 : m, top: wide ? h * 0.34 : h * 0.5, width: wide ? w * 0.36 : w - 2 * m, height: wide ? h * 0.5 : h * 0.36, color: "#111" });
    const fx = AVSLook.effects.E024.create({ stage: root, source: src, target: right, mark: "#FFC93C", maxSize: 88 });
    return { seek: (t) => fx.seek(t - 0.5), facts: () => ({ quoteExact: fx.copied() === params.quote }) };
  },
});
