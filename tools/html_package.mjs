#!/usr/bin/env node
/**
 * S12 HTML 作品包的 Node 辅助（由 tools/html_package.py 调用）。
 *
 *   node tools/html_package.mjs hf-bundle --dir <composition 目录> --out <html>
 *       调用 HyperFrames 0.10.15 自带的 bundleToSingleHtml（运行时与子合成内联；>2 MB 的资源保留相对路径，由 Python 再内联）。
 *   node tools/html_package.mjs verify --file <作品包.html> --times 0.5,3.2 --out-dir <dir> --width W --height H
 *       断网打开 file://，拦截一切非 file:/data:/blob:/about: 请求；等播放器就绪后按时刻定位截图（隐藏控件）。
 *
 * 坑（S12-T0）：bundleToSingleHtml 在 dist/compiler-<构建哈希>.js 里导出，不是公开 API；按导出名查找，
 * 找不到即报 HF_BUNDLER_MISSING（HyperFrames 升级后须重跑 tests/test_html_package.py）。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "./export_html_video.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (!k.startsWith("--")) { out._.push(k); continue; }
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[k.slice(2)] = true;
    else { out[k.slice(2)] = next; i++; }
  }
  return out;
}

async function findBundler() {
  const dist = path.join(REPO, "node_modules", "hyperframes", "dist");
  for (const name of fs.readdirSync(dist).filter((n) => /^compiler-[A-Z0-9]+\.js$/.test(n)).sort()) {
    const mod = await import(pathToFileURL(path.join(dist, name)).href);
    if (typeof mod.bundleToSingleHtml === "function") return mod.bundleToSingleHtml;
  }
  const err = new Error("HF_BUNDLER_MISSING: node_modules/hyperframes/dist 里找不到 bundleToSingleHtml（HyperFrames 版本变了？）");
  err.code = "HF_BUNDLER_MISSING";
  throw err;
}

async function hfBundle(args) {
  process.env.HYPERFRAMES_NO_TELEMETRY = "1";
  const bundle = await findBundler();
  const html = await bundle(path.resolve(args.dir), { runtime: "inline" });
  fs.writeFileSync(path.resolve(args.out), html);
  console.log(JSON.stringify({ mode: "hf-bundle", bytes: Buffer.byteLength(html) }));
}

async function verify(args) {
  const file = path.resolve(args.file);
  const outDir = path.resolve(args["out-dir"]);
  fs.mkdirSync(outDir, { recursive: true });
  const width = Number(args.width), height = Number(args.height);
  const times = String(args.times || "0").split(",").map(Number).filter((n) => !Number.isNaN(n));
  const pkgUrl = pathToFileURL(file).href;
  const browser = await puppeteer.launch({
    executablePath: findChromeExecutable(),
    headless: true,
    args: ["--disable-background-networking", "--disable-sync", "--no-first-run", "--mute-audio",
      "--font-render-hinting=none", "--autoplay-policy=no-user-gesture-required"],
  });
  const external = [], errors = [], shots = [];
  try {
    const page = await browser.newPage();
    await page.setViewport({ width, height, deviceScaleFactor: 1 });
    await page.setRequestInterception(true);
    page.on("request", (req) => {
      const u = req.url();
      const okScheme = /^(data|blob|about):/.test(u);
      const self = u.split("#")[0] === pkgUrl;
      if (okScheme || self) return req.continue();
      external.push(u.slice(0, 200));
      return req.abort();
    });
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`.slice(0, 300)));
    page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()}`.slice(0, 300)); });
    await page.goto(pkgUrl, { waitUntil: "load", timeout: 60000 });
    await page.waitForFunction(() => window.__avsPlayer && window.__avsPlayer.ready === true, { timeout: 60000 });
    await page.evaluate(() => window.__avsPlayer.setUiHidden(true));
    const meta = await page.evaluate(() => window.__avsPlayer.meta);
    for (let i = 0; i < times.length; i++) {
      await page.evaluate(async (t) => { await window.__avsPlayer.seekForTest(t); }, times[i]);
      const out = path.join(outDir, `pkg-${String(i).padStart(2, "0")}.png`);
      await page.screenshot({ path: out, type: "png" });
      shots.push({ time: times[i], file: out });
    }
    // 播放器能真正走时（不依赖音频）：开始播放 0.6 s 后时间前进
    const advanced = await page.evaluate(async () => {
      const p = window.__avsPlayer;
      p.seekForTest(0);
      const t0 = p.currentTime();
      await p.play();
      await new Promise((r) => setTimeout(r, 600));
      const t1 = p.currentTime();
      p.pause();
      return t1 - t0;
    });
    console.log(JSON.stringify({ mode: "verify", meta, shots, external, errors, playAdvancedSec: advanced }));
  } finally {
    await browser.close();
  }
}

const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];
const run = cmd === "hf-bundle" ? hfBundle : cmd === "verify" ? verify : null;
if (!run) {
  console.error("用法：html_package.mjs hf-bundle|verify …");
  process.exit(2);
}
run(args).catch((e) => {
  console.error(e && e.stack ? e.stack : String(e));
  process.exit(1);
});
