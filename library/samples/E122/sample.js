/* 六年里谁跑到了第一：名次在变，年份在走。 */
AVSLook.sample("E122", { duration: 9, async create({ root, w, h, params: P, asset, tall }) {
  const { el, seg, ease, lerp } = AVSLook, u = Math.min(w, h) / 1080, periods = P.periods.split(/[、,，\s]+/).filter(Boolean), icons = { 奶茶: "tea", 咖啡: "coffee", 炸鸡: "chicken", 汉堡: "burger", 披萨: "pizza", 面馆: "noodle", 蛋糕: "cake", 沙拉: "salad" };
  const series = P.series.split("\n").map((l) => l.split(/[:：]/)).filter((x) => x.length > 1).map(([name, v]) => { const nums = v.split(/[、,，\s]+/).filter(Boolean).map(Number); while (nums.length < periods.length) nums.push(nums.at(-1) ?? 0); return { name: name.trim(), values: nums.slice(0, periods.length), icon: P.icons === "要" && icons[name.trim()] ? new URL(asset(icons[name.trim()] + ".webp"), location.href).href : "" }; });
  await Promise.all(series.filter((s) => s.icon).map((s) => { const i = new Image(); i.src = s.icon; return i.decode().catch(() => { s.icon = ""; }); }));
  root.style.background = P.paper; root.style.color = P.ink;
  const pad = (tall ? 70 : 120) * u, cam = el(root, { position: "absolute", inset: 0 });
  el(cam, { position: "absolute", left: pad, top: (tall ? 150 : 84) * u, width: 74 * u, height: 12 * u, background: P.hot });
  const title = el(cam, { position: "absolute", left: pad, top: (tall ? 182 : 112) * u, width: w - pad * 2, fontWeight: 900, lineHeight: 1.18, textWrap: "balance" }, P.title); AVSLook.fit(title, w - pad * 2, (tall ? 200 : 88) * u, (tall ? 82 : 68) * u, 30 * u);
  const sub = el(cam, { position: "absolute", left: pad, top: title.offsetTop + title.offsetHeight + 12 * u, fontSize: (tall ? 34 : 28) * u, opacity: .62 }, P.note), top = sub.offsetTop + sub.offsetHeight + (tall ? 130 : 78) * u;
  const year = el(cam, { position: "absolute", right: pad, bottom: (tall ? 190 : 40) * u, fontSize: (tall ? 260 : 250) * u, fontWeight: 900, lineHeight: 1, color: P.ink, opacity: .1, fontVariantNumeric: "tabular-nums", letterSpacing: "-.03em" }, "");
  const sec = 6.6 / Math.max(1, periods.length - 1), race = AVSLook.effects.E122.create({ root: cam, x: pad, y: top, w: w - pad * 2, h: h - top - (tall ? 420 : 70) * u, periods, series, show: P.show, start: 1, sec, unit: P.unit, size: (tall ? 42 : 40) * u, colors: { ink: P.ink, bar: P.bar, hot: P.hot } });
  return { facts: () => ({ leaders: periods.map((_, i) => series[race.leaderAt(1 + i * sec)]?.name) }), seek(t) { race.seek(t); year.textContent = periods[race.periodAt(t)]; const a = seg(t, 0, .5, ease.out); title.style.transform = `translateY(${lerp(24 * u, 0, a)}px)`; title.style.opacity = a; sub.style.opacity = .62 * seg(t, .15, .6, ease.out); } };
} });
