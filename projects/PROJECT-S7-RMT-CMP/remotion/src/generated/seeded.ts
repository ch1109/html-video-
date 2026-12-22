/* 自动生成：tools/engines/remotion.py（studio.py assemble）。禁止手改。 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 第 i 个确定值（与调用顺序无关，适合「第 i 个粒子」） */
export const rngAt = (seed: number, i: number): number => mulberry32((seed >>> 0) ^ Math.imul((i + 1) >>> 0, 0x9e3779b1))();
