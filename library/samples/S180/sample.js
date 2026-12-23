/* S180 动词剧场：每句话里的动词决定这一镜怎么动。推就真的推走，拆就真的拆开。 */
AVSLook.sample("S180", {
  duration: 10,
  create({ root, w, h, params, wide }) {
    const { el, set, seg, ease, lerp, clamp, fit, rect } = AVSLook;
    const C = { paper: "#F4EFE4", ink: "#14120F", red: "#E2371C" };
    root.style.background = C.paper;
    const KIND = [["split", "拆分裂切断破"], ["pull", "拉引抓近聚"], ["push", "推送赶顶甩"], ["join", "合并联连接"], ["squeeze", "挤压夹缩扛"]];
    const m = Math.min(w, h) * 0.07, B = 1.9;
    const parse = (s) => {
      for (let i = 0; i < s.length; i++) for (const [k, set_] of KIND) if (set_.includes(s[i])) return { kind: k, pre: s.slice(0, i), verb: s[i], post: s.slice(i + 1), full: s };
      const a = Math.floor(s.length / 3), b = Math.max(a + 1, Math.ceil((s.length * 2) / 3));
      return { kind: "squeeze", pre: s.slice(0, a), verb: s.slice(a, b), post: s.slice(b), full: s };
    };
    const huge = (p, text, size, css = {}) => el(p, { position: "absolute", fontWeight: 900, lineHeight: 1, fontSize: size, whiteSpace: "nowrap", color: C.ink, ...css }, text);
    const scene = (dark) => el(root, { position: "absolute", inset: 0, background: dark || C.paper, overflow: "hidden", visibility: "hidden" });

    const make = {
      // 横向切开，上下两半分离，完整句子从切口里露出来
      split(b, join) {
        const s = scene(C.red), size = Math.min(w * 0.98, h * 0.98), x = (w - size) / 2, y = (h - size) / 2 - size * 0.03;
        const band = Math.min(h * 0.3, w * 0.34);
        const slot = el(s, { position: "absolute", left: 0, top: (h - band) / 2, width: w, height: band, background: C.paper });
        const line = huge(slot, b.full, 10, { color: C.ink, left: 0 });
        fit(line, w * 0.88, band * 0.72, band * 0.66, 40);
        line.style.left = (w - line.offsetWidth) / 2 + "px";
        line.style.top = (band - line.offsetHeight) / 2 + "px";
        const top = huge(s, b.verb, size, { left: x, top: y, color: C.paper }), bot = huge(s, b.verb, size, { left: x, top: y, color: C.paper });
        const cut = h / 2 - y;
        return { s, seek(t) {
          const k = join ? 1 - seg(t, 0.95, 1.4, ease.io) : seg(t, 0.38, 0.78, ease.out5), g = (k * band) / 2;
          const hit = join ? 0 : seg(t, 0.3, 0.36) * (1 - seg(t, 0.36, 0.5)) * 10;
          set(top, { clipPath: `inset(-20% -20% ${size - cut}px -20%)`, transform: `translate(${-hit}px,${-g}px)` });
          set(bot, { clipPath: `inset(${cut}px -20% -20% -20%)`, transform: `translate(${hit}px,${g}px)` });
          set(slot, { clipPath: `inset(${50 - 50 * k}% 0)` });
        } };
      },
      // 远处的词被一根绷紧的线拽到面前
      pull(b) {
        const s = scene(), vs = wide ? h * 0.74 : w * 0.72;
        const v = huge(s, b.verb, vs, { left: m * 0.6, top: wide ? (h - vs) / 2 : h * 0.12 });
        const word = huge(s, b.pre + b.post, 10, { color: C.red });
        const room = wide ? w - vs - m * 2.4 : w - 2 * m;
        fit(word, room, h * 0.4, wide ? h * 0.3 : w * 0.26, 40);
        // 不拆开原句的顺序：前缀小字放在动词上方，后半句是被拉来的部分
        word.textContent = b.post || b.full;
        fit(word, room, h * 0.4, wide ? h * 0.34 : w * 0.28, 40);
        const pre = huge(s, b.pre, vs * 0.13, { left: m, top: wide ? m : h * 0.07 });
        const tx = wide ? w - m - word.offsetWidth : w - m - word.offsetWidth, ty = wide ? (h - word.offsetHeight) / 2 : h * 0.62;
        set(word, { left: tx + "px", top: ty + "px", transformOrigin: "100% 50%" });
        const vr = rect(v), ax = wide ? vr.x + vr.w * 0.94 : vr.x + vr.w * 0.5, ay = wide ? h / 2 : vr.y + vr.h * 0.96;
        const rope = el(s, { position: "absolute", left: ax, top: ay - 4, height: 8, background: C.ink, transformOrigin: "0 50%" });
        return { s, seek(t) {
          const k = seg(t, 0.35, 0.95, ease.in), over = seg(t, 0.95, 1.12, ease.out) * (1 - seg(t, 1.12, 1.4, ease.io));
          const z = lerp(0.12, 1, k), jerk = seg(t, 0.2, 0.35) * (1 - k) * -14 - over * 18;
          set(v, { transform: `translateX(${jerk}px)` });
          set(word, { transform: `translateX(${-over * 26}px) scale(${z})` });
          // 线的终点始终系在词的左缘（竖屏为上缘）
          const ex = wide ? tx + word.offsetWidth * (1 - z) - over * 26 : tx + word.offsetWidth * (1 - z / 2), ey = wide ? h / 2 : ty + (word.offsetHeight * (1 - z)) / 2;
          const dx = ex - ax - jerk, dy = ey - ay, L = Math.hypot(dx, dy);
          set(rope, { width: Math.max(0, L - 8) + "px", transform: `translateX(${jerk}px) rotate(${Math.atan2(dy, dx)}rad)`, opacity: L > 30 ? 1 : 0 });
          pre.style.opacity = 1;
        } };
      },
      // 动词从左侧撞上去，把后半句顶到右边
      push(b) {
        const s = scene(C.ink), vs = wide ? h * 0.78 : w * 0.7;
        const v = huge(s, b.verb, vs, { left: m * 0.5, top: wide ? (h - vs) / 2 : h * 0.14, color: C.paper });
        const word = huge(s, b.post || b.full, 10, { color: C.red, transformOrigin: "0 50%" });
        const room = wide ? w - vs - m * 2 : w - 2 * m;
        fit(word, room, h * 0.4, wide ? h * 0.32 : w * 0.26, 40);
        const pre = huge(s, b.pre, vs * 0.13, { left: m, top: wide ? m : h * 0.07, color: C.paper });
        const end = wide ? m * 0.5 + vs + m * 0.5 : m, y = wide ? (h - word.offsetHeight) / 2 : h * 0.62;
        set(word, { left: end + "px", top: y + "px" });
        const back = wide ? end - w * 0.16 : 0, contact = 0.5;
        return { s, seek(t) {
          if (wide) {
            const a = seg(t, 0.1, contact, ease.in), p = seg(t, contact, 1.05, ease.out);
            const start = -vs - m, touch = back - (m * 0.5 + vs + m * 0.5);
            set(v, { transform: `translateX(${t < contact ? lerp(start, touch, a) : lerp(touch, 0, p)}px)` });
            const sq = seg(t, contact, contact + 0.08, ease.out) * (1 - seg(t, contact + 0.08, contact + 0.4, ease.out));
            set(word, { transform: `translateX(${lerp(back - end, 0, p)}px) scaleX(${1 - 0.2 * sq})` });
          } else {
            const a = seg(t, 0.1, contact, ease.in), p = seg(t, contact, 1.05, ease.out), touch = -h * 0.1;
            set(v, { transform: `translateY(${t < contact ? lerp(-h * 0.7, touch, a) : lerp(touch, 0, p)}px)` });
            const sq = seg(t, contact, contact + 0.08, ease.out) * (1 - seg(t, contact + 0.08, contact + 0.4, ease.out));
            set(word, { transform: `translateY(${lerp(touch, 0, p)}px) scaleX(${1 - 0.1 * sq})` });
          }
          pre.style.opacity = t > 0.1 ? 1 : 0;
        } };
      },
      squeeze(b) {
        const s = scene(), line = huge(s, null, 10, { left: 0 });
        const [a, k, c] = [b.pre, b.verb, b.post].map((x, i) => el(line, { display: "inline-block", color: i === 1 ? C.red : C.ink }, x, "span"));
        fit(line, w * 0.88, h, wide ? h * 0.5 : w * 0.3, 40);
        line.style.left = (w - line.offsetWidth) / 2 + "px";
        line.style.top = (h - line.offsetHeight) / 2 + "px";
        const wall = [0, 1].map((i) => el(s, { position: "absolute", top: 0, height: h, width: w * 0.5, [i ? "right" : "left"]: 0, background: C.ink, zIndex: -1 }));
        const fx = AVSLook.effects.E001.create({ left: [a], key: k, right: [c], travel: w * 0.62 });
        return { s, seek(t) {
          fx.seek(t - 0.08);
          const open = seg(t, 1.0, 1.42, ease.out), shut = seg(t, 0, 0.5, ease.in);
          wall.forEach((n, i) => set(n, { transform: `translateX(${(i ? 1 : -1) * w * lerp(0.5, 0.455, shut * (1 - open)) }px)` }));
        } };
      },
    };
    make.join = (b) => make.split(b, true);
    const beats = [params.beat1, params.beat2, params.beat3, params.beat4].filter(Boolean).map((x) => { const b = parse(x); return { b, ...make[b.kind](b) }; });
    // 收束：四句按正常字宽排在一起，动词标红，结论落在最后
    const end = scene(), size = wide ? h * 0.098 : w * 0.105, rows = el(end, { position: "absolute", left: m, top: wide ? m * 1.1 : h * 0.1 });
    const list = beats.map(({ b }) => {
      const r = el(rows, { fontWeight: 900, fontSize: size, lineHeight: 1.36, whiteSpace: "nowrap", color: C.ink });
      el(r, {}, b.pre, "span"); el(r, { color: C.red }, b.verb, "span"); el(r, {}, b.post, "span");
      return r;
    });
    const close = huge(end, params.close, 10, { left: m, letterSpacing: "-.02em" });
    fit(close, w - 2 * m, h * 0.36, wide ? h * 0.27 : w * 0.24, 44);
    close.style.top = h - m * 1.1 - close.offsetHeight + "px";
    const T = beats.length * B;
    return {
      duration: T + 2.4,
      seek(t) {
        beats.forEach((x, i) => { const on = t >= i * B && t < (i + 1) * B; x.s.style.visibility = on ? "visible" : "hidden"; if (on) x.seek(t - i * B); });
        end.style.visibility = t >= T ? "visible" : "hidden";
        const u = t - T;
        list.forEach((r, i) => set(r, { clipPath: `inset(0 ${100 - 100 * seg(u, 0.05 + i * 0.09, 0.4 + i * 0.09, ease.out5)}% 0 0)` }));
        set(close, { transform: `translateY(${lerp(h * 0.5, 0, seg(u, 0.5, 0.85, ease.out5))}px)` });
      },
      facts: () => ({ verbs: beats.map((x) => x.b.verb + ":" + x.b.kind), minWidth: 0.75 }),
    };
  },
});
