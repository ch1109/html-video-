/* 自编 Lottie JSON 的小生成器：只拼数据，不画画面。颜色写 #rrggbb；会动的属性写 kf([[帧, 值], …])。画布 640×360，24 帧。 */
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255), E = { i: { x: [0.35], y: [1] }, o: { x: [0.65], y: [0] } }, L = { i: { x: [1], y: [1] }, o: { x: [0], y: [0] } };
export const kf = (k, lin) => ({ kf: k, lin });
const P = (v, sid) => { const w = (x) => (typeof x === "string" ? hex(x) : x), o = v?.kf ? { a: 1, k: v.kf.map(([t, s, t2], i) => ({ t, s: [].concat(w(s)), ...(i < v.kf.length - 1 && (v.lin ? L : E)), ...(t2 && { to: t2, ti: t2.map((n) => -n) }) })) } : { a: 0, k: w(v) }; return sid ? { ...o, sid } : o; };
export const el = (w, h = w, x = 0, y = 0) => ({ ty: "el", d: 1, s: P([w, h]), p: P([x, y]) });
export const rc = (w, h, r = 0, x = 0, y = 0) => ({ ty: "rc", d: 1, s: w?.kf ? P(w) : P([w, h]), p: P([x, y]), r: P(r) });
/** 折线或闭合面，点写 [x, y]；第三、四项是相对的入、出控制柄 */
export const pa = (pts, c = true) => ({ ty: "sh", d: 1, ks: { a: 0, k: { c, v: pts.map((p) => [p[0], p[1]]), i: pts.map((p) => p[2] || [0, 0]), o: pts.map((p) => p[3] || [0, 0]) } } });
export const sr = (n, r1, r2) => ({ ty: "sr", sy: 1, d: 1, pt: P(n), p: P([0, 0]), r: P(0), ir: P(r2), is: P(0), or: P(r1), os: P(0) });
export const fl = (c, sid) => ({ ty: "fl", c: P(c, sid), o: P(100), r: 1 });
export const st = (c, w = 8, sid) => ({ ty: "st", c: P(c, sid), o: P(100), w: P(w), lc: 2, lj: 2 });
export const tm = (e, s = 0, o = 0) => ({ ty: "tm", s: P(s), e: P(e), o: P(o), m: 1 });
const TR = (o = {}) => ({ p: P(o.p ?? [0, 0]), a: P(o.a ?? [0, 0]), s: P(o.s ?? [100, 100]), r: P(o.r ?? 0), o: P(o.o ?? 100) });
export const gr = (it, o) => ({ ty: "gr", it: [...it, { ty: "tr", ...TR(o), sk: P(0), sa: P(0) }] });
/** 图层：shapes 里的每一项应是 gr()。先写的在最上面 */
export const la = (shapes, o = {}) => ({ ty: 4, nm: o.nm || "l", sr: 1, ks: TR(o), ao: 0, shapes, ip: o.ip ?? 0, op: o.op ?? 9999, st: 0, bm: 0, ...(o.id && { ind: o.id }), ...(o.parent && { parent: o.parent }) });
export const doc = (layers, op = 120, o = {}) => ({ v: "5.9.0", fr: 24, ip: 0, op, w: 640, h: 360, nm: "demo", ddd: 0, assets: [], layers: layers.map((l, i) => ({ ...l, ind: l.ind ?? 100 + i, op: Math.min(l.op, op) })), ...o });
