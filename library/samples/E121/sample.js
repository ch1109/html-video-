/* 一块货运站的翻牌屏：先翻出第一批状态，过一会儿整块更新。 */
AVSLook.sample("E121", { duration: 7, create({ root, w, h, params: P, tall }) {
  const { el, seg, ease, lerp } = AVSLook, u = Math.min(w, h) / 1080, pages = [P.page1, P.page2].map((s) => s.split("\n").slice(0, 5)), pad = tall ? 64 * u : 130 * u;
  root.style.background = "#0b0d0e";
  const cam = el(root, { position: "absolute", inset: 0, transformOrigin: "50% 46%" });
  el(cam, { position: "absolute", inset: "-4%", background: `radial-gradient(90% 70% at 50% 30%, ${P.wall} 0%, #101415 62%, #0a0c0d 100%)` });
  const head = tall ? h * .27 : h * .19, top = tall ? h * .33 : h * .27, bh = tall ? h * .44 : h * .6;
  const frame = el(cam, { position: "absolute", borderRadius: 30 * u, background: "linear-gradient(180deg,#22292a,#131718)", boxShadow: `0 ${40 * u}px ${90 * u}px rgba(0,0,0,.6), inset 0 ${2 * u}px 0 rgba(255,255,255,.09), inset 0 0 0 1px rgba(255,255,255,.05)` });
  const title = el(cam, { position: "absolute", left: pad, top: head, transform: "translateY(-100%)", fontSize: (tall ? 112 : 84) * u, fontWeight: 900, color: P.ink, letterSpacing: ".04em", whiteSpace: "nowrap" }, P.title);
  const note = el(cam, { position: "absolute", right: pad, top: head, transform: "translateY(-120%)", fontSize: (tall ? 40 : 32) * u, color: P.ink, opacity: .62, whiteSpace: "nowrap" }, P.note);
  if (tall) Object.assign(note.style, { right: "auto", left: pad + "px", transform: `translateY(${18 * u}px)` });
  const board = AVSLook.effects.E121.create({ root: cam, x: pad, y: top, w: w - pad * 2, h: bh, pages, at: [.35, 3.7], tallness: tall ? 1.75 : 1.24, flap: P.flap, hot: P.hot.split(/[、,，]/).filter(Boolean), colors: { cell: P.cell, ink: P.ink, hot: P.hotColor } });
  const { W, H } = board.cells, m = (tall ? 34 : 44) * u, fx = (w - W) / 2 - m; AVSLook.set(frame, { left: fx + "px", top: top + (bh - H) / 2 - m + "px", width: W + m * 2 + "px", height: H + m * 2 + "px" }); // 面板贴着字牌走，不留空板
  title.style.left = fx + "px"; note.style[tall ? "left" : "right"] = fx + "px";
  const glow = el(cam, { position: "absolute", inset: 0, background: `radial-gradient(60% 90% at 50% 0%, rgba(255,240,214,.16), transparent 70%)`, mixBlendMode: "screen", pointerEvents: "none" });
  return { facts: () => ({ settled: board.done.map((x) => +x.toFixed(2)) }), seek(t) { board.seek(t); const k = seg(t, 0, 7, ease.lin); cam.style.transform = `scale(${lerp(1, 1.035, k).toFixed(4)})`; title.style.opacity = seg(t, 0, .4, ease.out).toFixed(3); glow.style.transform = `translateX(${lerp(-18, 18, k).toFixed(2)}%)`; } };
} });
