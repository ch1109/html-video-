/* 中性底版：只看「字义挤压」。 */
AVSLook.sample("E001", {
  duration: 3,
  create({ root, w, h, params }) {
    const { el, fit } = AVSLook;
    root.style.background = "#F3F3F1";
    const line = el(root, { position: "absolute", left: 0, top: 0, whiteSpace: "nowrap", fontWeight: 900, lineHeight: 1.2, color: "#111" });
    const [a, k, b] = [params.left, params.key, params.right].map((x) => el(line, { display: "inline-block" }, x, "span"));
    fit(line, w * 0.86, h, w * 0.16, 40);
    line.style.left = (w - line.offsetWidth) / 2 + "px";
    line.style.top = (h - line.offsetHeight) / 2 + "px";
    const fx = AVSLook.effects.E001.create({ left: [a], key: k, right: [b], travel: w * 0.6 });
    return { seek: (t) => fx.seek(t - 0.3), facts: () => ({ minWidth: 0.75 }) };
  },
});
