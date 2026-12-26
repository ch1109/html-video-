/** 正在搭配的组合：主风格、借用的维度、动效、单独借用的规则、不要什么、锁定。只在本机暂存，应用或存成配方后才写入。 */

const KEY = "avs.look.mix.v1";
const blank = () => ({ style: "", borrow: {}, effect: "", locks: [], params: {}, note: "", rules: [], exclude: [], pins: {}, said: {} });
let mix = blank();
try { mix = { ...blank(), ...JSON.parse(sessionStorage.getItem(KEY)) }; } catch { /* 私密浏览时只留在内存 */ }
const watchers = new Set();

function changed() {
  try { sessionStorage.setItem(KEY, JSON.stringify(mix)); } catch { /* 同上 */ }
  watchers.forEach((f) => f(mix));
}
export const getMix = () => mix;
export const isEmpty = () => !mix.style && !mix.effect && !Object.keys(mix.borrow).length && !mix.rules.length;
export function patchMix(p) {
  mix = { ...mix, ...p };
  // 主风格自己的维度本来就会用到，不用再“借”一遍；从某个案例里点选了具体一项的除外
  mix.borrow = Object.fromEntries(Object.entries(mix.borrow).filter(([d, id]) => id !== mix.style || mix.said[d]));
  mix.said = Object.fromEntries(Object.entries(mix.said).filter(([d]) => mix.borrow[d]));
  changed();
}
export function clearMix() { mix = blank(); changed(); }
export function onMix(f) { watchers.add(f); return () => watchers.delete(f); }
export function toggleBorrow(dim, id) {
  const borrow = { ...mix.borrow };
  if (borrow[dim] === id) delete borrow[dim]; else borrow[dim] = id;
  const said = { ...mix.said };
  delete said[dim];
  patchMix({ borrow, said });
}
export function toggleLock(dim) {
  patchMix({ locks: mix.locks.includes(dim) ? mix.locks.filter((d) => d !== dim) : [...mix.locks, dim] });
}

/** 单独借用的规则：目录条目，或研究室里确认过的某几条。name 只用来显示。 */
const bare = (r) => String(r).split("@")[0];
export const hasRule = (ref) => mix.rules.some((r) => bare(r.ref) === bare(ref));
export const addRules = (rows) => patchMix({ rules: [...mix.rules.filter((r) => !rows.some((x) => bare(x.ref) === bare(r.ref))), ...rows], exclude: [...new Set([...mix.exclude, ...rows.flatMap((r) => r.exclude || [])])] });
export const dropRule = (ref) => patchMix({ rules: mix.rules.filter((r) => r.ref !== ref) });

/** 组合 → 一条选择。scope 省略时作用于整部作品。配方里存的版本照旧用，不悄悄换成新版。 */
export function mixEntry(scope) {
  const by = {}, at = (id) => mix.pins[id] || id;
  for (const [d, id] of Object.entries(mix.borrow)) (by[id] ||= []).push(d);
  const borrow = Object.entries(by).map(([asset, dims]) => { const notes = Object.fromEntries(dims.filter((d) => mix.said[d]).map((d) => [d, mix.said[d]])); return { asset: at(asset), dims, ...(Object.keys(notes).length ? { notes } : {}) }; });
  return { ...(scope ? { scope } : {}), ...(mix.style ? { style: at(mix.style) } : {}), ...(borrow.length ? { borrow } : {}),
    ...(mix.effect ? { effect: at(mix.effect) } : {}), ...(Object.keys(mix.params).length ? { params: mix.params } : {}),
    ...(mix.rules.length ? { rules: mix.rules.map(({ ref, rules }) => ({ ref, ...(rules?.length ? { rules } : {}) })) } : {}) };
}
const same = (a, b) => a.level === b.level && a.sceneId === b.sceneId && a.shotId === b.shotId && (a.level !== "range" || (a.start === b.start && a.end === b.end));
/** 只借了局部、没有选主风格时，这一段原来的选择保留，只补上新借的。 */
function onto(old, now) {
  if (!old || now.style) return now;
  const taken = new Set((now.borrow || []).flatMap((b) => b.dims)), left = (old.borrow || []).map((b) => ({ ...b, dims: b.dims.filter((d) => !taken.has(d)), ...(b.notes ? { notes: Object.fromEntries(Object.entries(b.notes).filter(([d]) => !taken.has(d))) } : {}) })).filter((b) => b.dims.length);
  const borrow = [...left, ...(now.borrow || [])], rules = [...(old.rules || []).filter((r) => !(now.rules || []).some((x) => bare(x.ref) === bare(r.ref))), ...(now.rules || [])];
  return { ...old, ...now, ...(borrow.length ? { borrow } : {}), ...(rules.length ? { rules } : {}) };
}
/** 并入作品已有的选择：同一范围选了新的主风格就整条替换，只借局部就在原来的基础上加；其他范围原样保留。 */
export function mergeSelection(current, scope) {
  const keep = (current?.entries || []).filter((e) => !same(e.scope, scope)), old = (current?.entries || []).find((e) => same(e.scope, scope));
  const locks = [...(current?.locks || []).filter((k) => k.asset || k.note), ...mix.locks.map((dim) => ({ dim }))];
  return { entries: [...keep, onto(old, mixEntry(scope))], exclude: [...new Set([...(current?.exclude || []), ...mix.exclude])], locks: locks.filter((k, i) => locks.findIndex((x) => x.dim === k.dim) === i), note: mix.note || current?.note || "" };
}
export function loadSelection(sel) {
  const e = sel?.entries?.[0] || {}, id = (r) => String(r || "").split("@")[0], refs = [e.style, e.effect, ...(e.borrow || []).map((b) => b.asset)].filter((r) => r?.includes("@"));
  mix = { ...blank(), style: id(e.style), effect: id(e.effect), params: e.params || {}, locks: (sel?.locks || []).map((k) => k.dim), note: sel?.note || "", exclude: sel?.exclude || [], pins: Object.fromEntries(refs.map((r) => [id(r), r])),
    rules: (e.rules || []).map((r) => ({ ref: r.ref, rules: r.rules, name: r.name })),
    borrow: Object.fromEntries((e.borrow || []).flatMap((b) => b.dims.map((d) => [d, id(b.asset)]))), said: Object.assign({}, ...(e.borrow || []).map((b) => b.notes || {})) };
  changed();
}
/** 把选择里的某些来源换成新版。 */
export const swapRefs = (sel, to) => ({ ...sel, entries: sel.entries.map((e) => { const f = (r) => to[r] || r; return { ...e, ...(e.style ? { style: f(e.style) } : {}), ...(e.effect ? { effect: f(e.effect) } : {}),
  ...(e.borrow ? { borrow: e.borrow.map((b) => ({ ...b, asset: f(b.asset) })) } : {}), ...(e.rules ? { rules: e.rules.map((r) => ({ ref: f(r.ref), ...(r.rules && !to[r.ref] ? { rules: r.rules } : {}) })) } : {}) }; }) });
