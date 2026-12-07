/*
 * AI Video Studio 确定性运行时（S8-J3）：固定种子伪随机，替代 Math.random。
 * 同一种子 → 同一序列，保证逐帧渲染两次结果一致。ES module 与经典 <script> 均可用（后者挂到 window.AVS_SEEDED）。
 * 用法：import { mulberry32, rngAt } from "seeded";  const r = mulberry32(42); r() // [0,1)
 *       rngAt(seed, i) 取第 i 个确定值（与调用顺序无关，适合「第 i 个粒子」）。
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngAt(seed, i) {
  return mulberry32((seed >>> 0) ^ Math.imul((i + 1) >>> 0, 0x9e3779b1))();
}

/* 把 three.quarks 等库内部的 Math.random 临时替换为种子随机（只在构建粒子系统时调用，构建完恢复）。 */
export function withSeededMath(seed, fn) {
  const orig = Math.random;
  Math.random = mulberry32(seed);
  try { return fn(); } finally { Math.random = orig; }
}

if (typeof window !== "undefined") window.AVS_SEEDED = { mulberry32, rngAt, withSeededMath };
