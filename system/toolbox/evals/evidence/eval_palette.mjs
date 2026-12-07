// 用法：node eval_palette.mjs <keyframes_dir> <palette_json>：每帧取 6 色，聚合去重后与目标色板按 OKLab 色差匹配
import { readdirSync, readFileSync } from "node:fs";
import { getPalette } from "colorthief";
import { differenceEuclidean, formatHex, converter } from "culori";
const [dir, palPath] = process.argv.slice(2);
const target = JSON.parse(readFileSync(palPath, "utf8"));
const dE = differenceEuclidean("oklab");
const t0 = performance.now();
const counts = new Map();
const files = readdirSync(dir).filter((f) => f.endsWith(".jpg"));
for (const f of files) {
  const pal = await getPalette(`${dir}/${f}`, { colorCount: 6 });
  for (const c of pal || []) {
    const hex = formatHex(c.hex ? c.hex() : `rgb(${c.rgb().r},${c.rgb().g},${c.rgb().b})`);
    const hit = [...counts.keys()].find((k) => dE(k, hex) < 0.04);
    counts.set(hit || hex, (counts.get(hit || hex) || 0) + 1);
  }
}
const ms = performance.now() - t0;
const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
const top = ranked.slice(0, 12).map(([h]) => h);
const oklch = converter("oklch");
const match = Object.fromEntries(Object.entries(target).map(([k, v]) => {
  const best = top.map((h) => [h, dE(h, v)]).sort((a, b) => a[1] - b[1])[0];
  return [k, { target: v, best: best[0], dE: +best[1].toFixed(3) }];
}));
console.log(JSON.stringify({ frames: files.length, ms: Math.round(ms), top12: ranked.slice(0, 12),
  match, matched: Object.values(match).filter((m) => m.dE < 0.05).length, total: Object.keys(target).length,
  oklchSample: top.slice(0, 3).map((h) => { const o = oklch(h); return [h, +o.l.toFixed(3), +o.c.toFixed(3), Math.round(o.h || 0)]; }) }, null, 1));
