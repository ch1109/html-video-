#!/usr/bin/env node
/** 把 SVG 图形做成贴纸：等宽白边、透明底、WebP。白边写死在图里，动画时不用再逐帧算描边。
 *  用法：node tools/sticker_bake.mjs <输出目录> [--edge 26] [--size 560] 名字=文件.svg …
 *  只读本机文件，页面不联网。 */
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const puppeteer = createRequire(import.meta.url)("puppeteer-core");

const args = process.argv.slice(2), opt = { edge: 26, size: 560 }, jobs = [];
const out = args.shift();
while (args.length) {
  const a = args.shift();
  if (a.startsWith("--")) opt[a.slice(2)] = Number(args.shift());
  else jobs.push([a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)]);
}
if (!out || !jobs.length || jobs.some(([n]) => !/^[a-z0-9-]+$/.test(n))) { console.error("用法：sticker_bake.mjs <输出目录> 名字=文件.svg …"); process.exit(2); }
mkdirSync(out, { recursive: true });

const browser = await puppeteer.launch({ headless: "new", executablePath: process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
try {
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on("request", (r) => (/^(data|blob|about):/.test(r.url()) ? r.continue() : r.abort()));
  for (const [name, file] of jobs) {
    const src = `data:image/svg+xml;base64,${readFileSync(file).toString("base64")}`;
    const url = await page.evaluate(async (src, edge, size) => {
      const img = new Image(); img.src = src; await img.decode();
      const c = Object.assign(document.createElement("canvas"), { width: size, height: size }), g = c.getContext("2d");
      const k = (size - edge * 2) / Math.max(img.width, img.height), w = img.width * k, h = img.height * k, x = (size - w) / 2, y = (size - h) / 2;
      // 白边：沿圆周平移再染白，外沿是圆角，和真实模切贴纸一致
      for (let i = 0; i < 72; i++) g.drawImage(img, x + Math.cos(i * Math.PI / 36) * edge, y + Math.sin(i * Math.PI / 36) * edge, w, h);
      g.globalCompositeOperation = "source-in"; g.fillStyle = "#fffdf8"; g.fillRect(0, 0, size, size);
      g.globalCompositeOperation = "source-over"; g.drawImage(img, x, y, w, h);
      return c.toDataURL("image/webp", 0.92);
    }, src, opt.edge, opt.size);
    const to = join(out, `${name}.webp`);
    writeFileSync(to + ".tmp", Buffer.from(url.split(",")[1], "base64")); renameSync(to + ".tmp", to);
    console.log(to);
  }
} finally { await browser.close(); }
