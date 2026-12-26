/* E124 文字弹性入场：整句一起落下，砸到底边那一刻压扁，从中间往两边一个字一个字弹回去，弹两下停稳。
 * create({count, away?, height, amount, seconds, gap, order, chars?}) → {pose(i, t), line(t), seek(t), hit, end}
 * pose 给出第 i 个字这一刻的 {y, sx, sy, alpha}，以字的底边为基准缩放；line 是地面线往下沉多少。
 * 给了 chars（一组元素）时 seek 直接摆好它们；画在画布上就用 pose 自己画。
 * amount 弹多高（0 不弹，1 很弹）；seconds 从落地到停稳；gap 相邻两个字差几秒；order "整句" 或 "逐字"。
 * away 是每个字离中间隔几个字，多行时按各自那一行算；不给就按一行算。hit 是第一次砸到底边的秒数，配声音时对准它。 */
AVSLook.effect("E124", {
  duration: 2,
  create({ chars = null, count = chars?.length || 0, away = null, height, amount = 0.55, seconds = 1.1, gap = 0.04, order = "整句", start = 0.35, fall = 0.3 }) {
    const { clamp, set } = AVSLook, far = away || Array.from({ length: count }, (_, i) => Math.abs(i - (count - 1) / 2)), hit = start + fall, each = order === "逐字";
    const pose = (i, t) => {
      const wait = each ? i * gap : 0, down = clamp((t - start - wait) / fall), u = clamp((t - hit - wait - (each ? 0 : far[i] * gap)) / seconds), left = (1 - u) ** 2, landed = t >= hit + wait;
      const up = landed ? Math.abs(Math.sin(Math.PI * 2 * u)) * left * 0.62 * amount : (1 - down ** 2) * 2.4;
      const flat = landed ? Math.cos(Math.PI * 4 * u) * left * 0.42 * amount : -0.1 * amount * down;
      return { y: -up * height, sx: 1 + flat * 0.55, sy: 1 - flat, alpha: clamp(down * (each ? 1.6 : 8)) };
    };
    chars?.forEach((c) => set(c, { display: "inline-block", transformOrigin: "50% 86%" }));
    return {
      hit, end: hit + seconds + (each ? count - 1 : Math.max(0, ...far)) * gap, pose,
      line: (t) => { const u = clamp((t - hit) / seconds); return t < hit ? 0 : Math.sin(Math.PI * 4 * u) * (1 - u) ** 2 * height * 0.16 * amount; },
      seek(t) { chars?.forEach((c, i) => { const p = pose(i, t); set(c, { transform: `translateY(${p.y}px) scale(${p.sx}, ${p.sy})`, opacity: p.alpha }); }); },
    };
  },
});
