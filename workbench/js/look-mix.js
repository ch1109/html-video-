/** 正在搭配的组合：主风格、借用的维度、动效、锁定。只在本机暂存，应用或存成配方后才写入。 */

const KEY = "avs.look.mix.v1";
const blank = () => ({ style: "", borrow: {}, effect: "", locks: [], params: {}, note: "" });
let mix = blank();
try { mix = { ...blank(), ...JSON.parse(sessionStorage.getItem(KEY)) }; } catch { /* 私密浏览时只留在内存 */ }
const watchers = new Set();

function changed() {
  try { sessionStorage.setItem(KEY, JSON.stringify(mix)); } catch { /* 同上 */ }
  watchers.forEach((f) => f(mix));
}
export const getMix = () => mix;
export const isEmpty = () => !mix.style && !mix.effect && !Object.keys(mix.borrow).length;
export function patchMix(p) {
  mix = { ...mix, ...p };
  // 主风格自己的维度本来就会用到，不用再“借”一遍
  mix.borrow = Object.fromEntries(Object.entries(mix.borrow).filter(([, id]) => id !== mix.style));
  changed();
}
export function clearMix() { mix = blank(); changed(); }
export function onMix(f) { watchers.add(f); return () => watchers.delete(f); }
export function toggleBorrow(dim, id) {
  const borrow = { ...mix.borrow };
  if (borrow[dim] === id) delete borrow[dim]; else borrow[dim] = id;
  patchMix({ borrow });
}
export function toggleLock(dim) {
  patchMix({ locks: mix.locks.includes(dim) ? mix.locks.filter((d) => d !== dim) : [...mix.locks, dim] });
}

/** 组合 → 一条选择。scope 省略时作用于整部作品。 */
export function mixEntry(scope) {
  const by = {};
  for (const [d, id] of Object.entries(mix.borrow)) (by[id] ||= []).push(d);
  const borrow = Object.entries(by).map(([asset, dims]) => ({ asset, dims }));
  return { ...(scope ? { scope } : {}), ...(mix.style ? { style: mix.style } : {}), ...(borrow.length ? { borrow } : {}),
    ...(mix.effect ? { effect: mix.effect } : {}), ...(Object.keys(mix.params).length ? { params: mix.params } : {}) };
}
const same = (a, b) => a.level === b.level && a.sceneId === b.sceneId && a.shotId === b.shotId && (a.level !== "range" || (a.start === b.start && a.end === b.end));
/** 并入作品已有的选择：同一范围替换，其他范围原样保留。 */
export function mergeSelection(current, scope) {
  const keep = (current?.entries || []).filter((e) => !same(e.scope, scope));
  const locks = [...(current?.locks || []).filter((k) => k.asset || k.note), ...mix.locks.map((dim) => ({ dim }))];
  return { entries: [...keep, mixEntry(scope)], locks: locks.filter((k, i) => locks.findIndex((x) => x.dim === k.dim) === i), note: mix.note || current?.note || "" };
}
export function loadSelection(sel) {
  const e = sel?.entries?.[0] || {}, id = (r) => String(r || "").split("@")[0];
  mix = { ...blank(), style: id(e.style), effect: id(e.effect), params: e.params || {}, locks: (sel?.locks || []).map((k) => k.dim), note: sel?.note || "",
    borrow: Object.fromEntries((e.borrow || []).flatMap((b) => b.dims.map((d) => [d, id(b.asset)]))) };
  changed();
}
