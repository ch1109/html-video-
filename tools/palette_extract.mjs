// S8-E4 参考帧色板提取：colorthief 每帧取主色 → 按 OKLab 色差聚类计数 → 排名色板（附 OKLCH），可选与目标色板逐色比对。
// 只读本地图片、只写 stdout，由 tools/palette.py 在断网沙箱内调用；依赖版本锁在仓库 package.json。
// 用法：node tools/palette_extract.mjs [--colors 6] [--merge 0.04] [--top 12] [--hit 0.05] [--target palette.json] 图片...
import { readFileSync } from "node:fs";
import { getPalette } from "colorthief";
import { converter, differenceEuclidean, formatHex } from "culori";

const opt = { colors: 6, merge: 0.04, top: 12, hit: 0.05, target: null };
const files = [];
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith("--")) {
    const k = a.slice(2);
    if (!(k in opt)) throw new Error(`未知参数 ${a}`);
    opt[k] = k === "target" ? argv[++i] : Number(argv[++i]);
  } else files.push(a);
}
if (!files.length) throw new Error("没有输入图片");
files.sort(); // 聚类代表色取首次出现者，固定顺序保证结果确定

const dE = differenceEuclidean("oklab");
const toOklch = converter("oklch");
const r3 = (x) => Math.round(x * 1000) / 1000;
const clusters = []; // [{hex, frames}]，hex 为首个成员（代表色）
for (const f of files) {
  const pal = (await getPalette(f, { colorCount: opt.colors })) || [];
  const seen = new Set(); // 同一帧内多个颜色落入同一簇只计一次
  for (const c of pal) {
    const hex = formatHex(c.hex());
    let k = clusters.findIndex((cl) => dE(cl.hex, hex) < opt.merge);
    if (k < 0) k = clusters.push({ hex, frames: 0 }) - 1;
    if (!seen.has(k)) { seen.add(k); clusters[k].frames += 1; }
  }
}
const ranked = clusters.map((c, i) => ({ ...c, i })).sort((a, b) => b.frames - a.frames || a.i - b.i);
const colors = ranked.slice(0, opt.top).map(({ hex, frames }) => {
  const o = toOklch(hex);
  return { hex, frames, share: r3(frames / files.length), oklch: [r3(o.l), r3(o.c || 0), Math.round(o.h || 0)] };
});
const out = { frames: files.length, colorsPerFrame: opt.colors, mergeDE: opt.merge, clusters: clusters.length, colors };
if (opt.target) {
  const target = JSON.parse(readFileSync(opt.target, "utf8"));
  out.match = Object.fromEntries(Object.entries(target).map(([name, want]) => {
    const [best, d] = colors.map((c) => [c.hex, dE(c.hex, want)]).sort((a, b) => a[1] - b[1])[0];
    return [name, { target: want, best, dE: r3(d), hit: d < opt.hit }];
  }));
  out.matched = Object.values(out.match).filter((m) => m.hit).length;
  out.total = Object.keys(target).length;
  out.hitDE = opt.hit;
}
process.stdout.write(JSON.stringify(out) + "\n");
