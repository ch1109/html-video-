#!/usr/bin/env node
/**
 * 技术示例渲染器：把 library/techdemos/src/T###.js(x) 打包后逐帧截图。每条示例用全新页面，断网运行。
 *   node tools/look_tech_render.mjs --ids T017-1,T017-2 --out <目录>              # 每条产出 .webm 与 .jpg
 *   node tools/look_tech_render.mjs --ids T017-1 --out <目录> --times 0.7,2,3.5    # 只截指定时刻
 *   node tools/look_tech_render.mjs --ids T017-1 --out <目录> --hash               # 只写逐帧像素摘要，供两次渲染比对
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import puppeteer from "puppeteer-core";
import sharp from "sharp";
import { findChromeExecutable } from "./export_html_video.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIB = path.join(ROOT, "library/techdemos"), W = 640, H = 360, FPS = 24, SEC = 5;
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i < 0 ? d : (process.argv[i + 1] ?? "").startsWith("--") || process.argv[i + 1] === undefined ? true : process.argv[i + 1]; };
const ids = String(arg("ids", "")).split(",").filter(Boolean), out = path.resolve(String(arg("out", "")));
const times = arg("times") ? String(arg("times")).split(",").map(Number) : null, hashOnly = Boolean(arg("hash"));
if (!ids.length || !arg("out")) { console.error("需要 --ids 与 --out"); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

/** 页面里只读这几处；大型库的静态资源原样提供 */
const MOUNT = { "/fonts/": path.join(ROOT, "media/fonts"), "/cesium/": path.join(LIB, "node_modules/cesium/Build/Cesium"), "/assets/": path.join(LIB, "assets"), "/npm/": path.join(LIB, "node_modules") };
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".otf": "font/otf", ".xml": "text/xml", ".webm": "video/webm", ".mp4": "video/mp4", ".wav": "audio/wav", ".woff2": "font/woff2" };

const built = new Map();
async function bundle(tech) {
  const file = ["js", "jsx"].map((x) => path.join(LIB, "src", `${tech}.${x}`)).find((f) => fs.existsSync(f));
  if (!file) throw new Error(`没有 ${tech} 的源码`);
  const r = await esbuild.build({ entryPoints: [file], bundle: true, external: ["fs", "path"], write: false, outdir: out, entryNames: "app", format: "iife", globalName: "DEMO", jsx: "automatic", target: "chrome130", define: { "process.env.NODE_ENV": '"production"' }, loader: { ".glsl": "text" }, alias: Object.fromEntries(["three", "react", "react-dom", "@react-three/fiber"].map((k) => [k, path.join(ROOT, "node_modules", k)]).concat([["three/addons", path.join(ROOT, "node_modules/three/examples/jsm")]])), // 只用根目录这一份，避免两套 Three 或 React
    logLevel: "error",
    nodePaths: [path.join(LIB, "node_modules"), path.join(ROOT, "node_modules")] });
  built.set(tech, { js: r.outputFiles.find((f) => f.path.endsWith(".js")).text, css: r.outputFiles.find((f) => f.path.endsWith(".css"))?.text ?? "" });
}

/** 只等真正的 Promise：GSAP、Anime 的时间线自带 then，直接 await 会一直等到播完 */
const clock = fs.readFileSync(path.join(LIB, "src/_clock.js"), "utf8");
const pageHtml = (tech, n) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
@font-face{font-family:"Noto Sans SC";src:url(/fonts/NotoSansSC-Regular.otf);font-weight:400}@font-face{font-family:"Noto Sans SC";src:url(/fonts/NotoSansSC-Black.otf);font-weight:900}
html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:#fff}*{box-sizing:border-box}#root{position:relative;width:${W}px;height:${H}px;overflow:hidden;font-family:"Noto Sans SC",sans-serif}canvas{display:block}</style>
<link rel="stylesheet" href="/app/${tech}.css"><script>${clock}</script></head><body><div id="root"></div><script src="/app/${tech}.js"></script><script>
(async()=>{try{await Promise.all([400,900].map(w=>document.fonts.load(w+' 40px "Noto Sans SC"','字Aa1')));
const fn=DEMO["d${n}"];if(!fn)throw new Error("没有导出 d${n}");const step=await fn(document.getElementById("root"),window.__clock.real);window.__clock.arm();
window.__go=async(t)=>{window.__clock.to(t*1000);const r=step?.(t);if(r instanceof Promise)await r;await new Promise(r=>window.__clock.real.raf(()=>window.__clock.real.raf(r)));};window.__poster=DEMO.posters?.[${n}]??3;window.__ready=true;}catch(e){window.__fail=String(e?.stack||e);}})();</script></body></html>`;

/** T006 用到 SharedArrayBuffer，要求跨源隔离，只给它的页面与资源加这两个响应头 */
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]), send = (type, body) => { res.writeHead(200, { "Content-Type": type, ...(/T006/.test(req.url + (req.headers.referer ?? "")) && { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" }) }); res.end(body); };
  let m;
  if ((m = url.match(/^\/demo\/(T\d+)-(\d+)/))) return send(MIME[".html"], pageHtml(m[1], m[2]));
  if ((m = url.match(/^\/app\/(T\d+)\.(js|css)$/))) return send(MIME["." + m[2]], built.get(m[1])[m[2]]);
  for (const [k, dir] of Object.entries(MOUNT)) if (url.startsWith(k)) {
    const f = path.resolve(dir, url.slice(k.length));
    if (f.startsWith(dir + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile()) return send(MIME[path.extname(f).toLowerCase()] || "application/octet-stream", fs.readFileSync(f));
  }
  res.writeHead(404); res.end();
});

function encoder(file) {
  const p = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "png", "-i", "-", "-an", "-vf", "format=yuv420p", "-c:v", "libvpx-vp9", "-crf", "34", "-b:v", "520k", "-row-mt", "1", "-cpu-used", "2", file], { stdio: ["pipe", "ignore", "pipe"] });
  let err = ""; p.stderr.on("data", (d) => { err += d; });
  const done = new Promise((ok, no) => p.on("close", (c) => (c ? no(new Error(err.slice(-600))) : ok())));
  return { write: (b) => new Promise((r) => (p.stdin.write(b) ? r() : p.stdin.once("drain", r))), end: () => { p.stdin.end(); return done; } };
}

async function render(browser, port, id) {
  const page = await browser.newPage(), problems = [], began = Date.now();
  try {
    await page.setViewport({ width: W, height: H });
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("requestfailed", (r) => { if (!r.url().startsWith("blob:")) problems.push("请求失败 " + r.url().slice(0, 120)); });
    page.on("console", (m) => { if (m.type() === "error" && !/404|favicon/.test(m.text())) problems.push(m.text().slice(0, 300)); });
    await page.goto(`http://127.0.0.1:${port}/demo/${id}`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__ready || window.__fail, { timeout: 24000, polling: 100 });
    const fail = await page.evaluate(() => window.__fail);
    if (fail) throw new Error(fail);
    const shot = () => page.screenshot({ type: "png", optimizeForSpeed: true }), total = FPS * SEC;
    const posterAt = Math.round((await page.evaluate(() => window.__poster)) * FPS), want = times?.map((x) => Math.min(total - 1, Math.round(x * FPS)));
    const enc = want || hashOnly ? null : encoder(path.join(out, `${id}.webm`)), sums = [];
    for (let i = 0; i < total; i++) {
      await page.evaluate((t) => window.__go(t), i / FPS);
      if (want) { const k = want.indexOf(i); if (k >= 0) fs.writeFileSync(path.join(out, `${id}@${k}.png`), await shot()); if (i >= Math.max(...want)) break; continue; }
      const png = Buffer.from(await shot());
      if (hashOnly) { sums.push(crypto.createHash("sha256").update(await sharp(png).raw().toBuffer()).digest("hex").slice(0, 16)); continue; }
      await enc.write(png);
      if (i === posterAt) await sharp(png).resize(480).jpeg({ quality: 82 }).toFile(path.join(out, `${id}.jpg`));
    }
    await enc?.end();
    if (hashOnly) fs.writeFileSync(path.join(out, `${id}.json`), JSON.stringify(sums));
    if (problems.length) throw new Error([...new Set(problems)].slice(0, 4).join(" | "));
    return { id, ok: true, ms: Date.now() - began };
  } catch (e) { return { id, ok: false, error: String(e.message || e).slice(0, 900), problems: [...new Set(problems)].slice(0, 4) }; } finally { await within(page.close()); }
}

/** 有的页面会让关闭操作一直等下去，最多等 4 秒 */
const within = (job) => Promise.race([job.catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
const rows = [], techs = [...new Set(ids.map((i) => i.split("-")[0]))], broken = new Map();
await Promise.all(techs.map((x) => bundle(x).catch((e) => broken.set(x, String(e.message).slice(0, 900)))));
const queue = ids.filter((i) => { const b = broken.get(i.split("-")[0]); if (b) rows.push({ id: i, ok: false, error: b }); return !b; });
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const system = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"; // 完整 Chrome 才有显卡加速、视频编解码与页面过渡
const executablePath = process.env.CHROME_PATH || (fs.existsSync(system) ? system : findChromeExecutable());
await Promise.all(Array.from({ length: Math.min(Number(arg("workers", 5)), queue.length) }, async () => {
  const browser = await puppeteer.launch({ executablePath, headless: true, protocolTimeout: 25000, args: ["--no-first-run", "--mute-audio", "--disable-background-networking", "--disable-sync", "--disable-component-update", "--ignore-gpu-blocklist", "--force-color-profile=srgb", "--autoplay-policy=no-user-gesture-required", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"] });
  try { while (queue.length) rows.push(await render(browser, server.address().port, queue.shift())); } finally { await within(browser.close()); browser.process()?.kill("SIGKILL"); }
}));
server.close(); server.closeAllConnections();
console.log(JSON.stringify({ browser: path.basename(executablePath), rows: rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)) }));
process.exitCode = rows.every((r) => r.ok) ? 0 : 1;
process.exit();
