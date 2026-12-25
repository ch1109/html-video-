// 在本机看外部仓库的网页效果（S35）：只能读仓库自己的文件，任何外部请求一律拦下并记录。
// node tools/open_view.mjs <仓库目录> <页面[?参数]> <输出.jpg> [--times 1,2,3] [--size 1920x1080] [--cols 4] [--act 脚本.mjs] [--dir 截图目录] [--libs 放着 node_modules 的隔离目录]
// 时间控制依次尝试 renderAt(t)、seekTo(t)、__timelines；都没有就按真实时间等。--act 导出 default(page, i, t)，用来点击、拖动。
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import http from "node:http"; import { spawnSync } from "node:child_process"; import { fileURLToPath, pathToFileURL } from "node:url";
import puppeteer from "puppeteer-core"; import * as esbuild from "esbuild"; import { findChromeExecutable } from "./export_html_video.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), argv = process.argv.slice(2), opt = {};
for (let i = argv.length - 1; i >= 0; i--) if (argv[i].startsWith("--")) { opt[argv[i].slice(2)] = argv[i + 1]; argv.splice(i, 2); }
const repo = fs.realpathSync(argv[0]), page = argv[1], out = path.resolve(argv[2]), times = (opt.times || "0.5,1.5,3,5").split(",").map(Number), [w, h] = (opt.size || "1920x1080").split("x").map(Number);
const inside = (f) => { try { const r = fs.realpathSync(f); return (r === repo || r.startsWith(repo + path.sep)) && fs.statSync(r).isFile() ? r : null; } catch { return null; } };
const TYPE = { ".html": "text/html;charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".mp4": "video/mp4", ".webm": "video/webm", ".glb": "model/gltf-binary", ".hdr": "application/octet-stream", ".woff2": "font/woff2", ".ttf": "font/ttf", ".wasm": "application/wasm" };
// 常见公共库用本机已装的那份顶上，不去网上取
const local = (u) => { const m = /(gsap)(?:@[\d.]+)?\/(?:dist\/|[\d.]+\/)?([\w.]+\.js)/.exec(u) || /(three)@[\d.]+\/((?:build|examples)\/[\w./-]+)/.exec(u); const f = m && path.join(ROOT, "node_modules", m[1], m[1] === "gsap" ? "dist" : "", m[2]); return f && fs.existsSync(f) ? f : null; };
const bundle = async (f) => (await esbuild.build({ entryPoints: [f], bundle: true, write: false, format: "esm", target: "es2022", nodePaths: [path.join(ROOT, "node_modules")], loader: { ".svg": "text", ".png": "dataurl", ".jpg": "dataurl", ".woff2": "dataurl" }, logLevel: "silent" })).outputFiles[0].text;
const server = http.createServer(async (q, r) => {
  const url = decodeURIComponent(q.url.split("?")[0]), own = /^\/node_modules\/([\w@./-]+)$/.exec(url), libs = own && !own[1].includes("..") ? [/^(three|gsap)\//.test(own[1]) && ROOT, opt.libs].filter(Boolean).map((d) => path.join(path.resolve(d), "node_modules", own[1])) : [], mine = libs.find((x) => fs.existsSync(x));
  const f = inside(path.join(repo, url)) || mine || null;
  if (!f) { if (!/favicon/.test(url)) rec.missing.push(url); r.writeHead(404); return r.end(); }
  try { const body = /\.tsx?$/.test(f) ? await bundle(f) : fs.readFileSync(f); r.setHeader("content-type", /\.tsx?$/.test(f) ? "text/javascript" : TYPE[path.extname(f)] || "application/octet-stream"); r.end(body); } catch (e) { rec.errors.push(`${url}：${String(e.message).slice(0, 180)}`); r.writeHead(500); r.end(); }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const home = `http://127.0.0.1:${server.address().port}/`, rec = { page, size: `${w}x${h}`, seek: "", blocked: [], missing: [], errors: [] }, dir = opt.dir ? path.resolve(opt.dir) : fs.mkdtempSync(path.join(os.tmpdir(), "open-view-"));
fs.mkdirSync(dir, { recursive: true });
const b = await puppeteer.launch({ executablePath: findChromeExecutable(), headless: true, args: ["--use-angle=metal", "--ignore-gpu-blocklist", "--mute-audio", "--hide-scrollbars"] });
try {
  const p = await b.newPage(); await p.setViewport({ width: w, height: h }); await p.setRequestInterception(true);
  p.on("request", (q) => { const u = q.url(), f = local(u); if (u.startsWith(home) || /^(data|blob):/.test(u)) q.continue(); else if (f) q.respond({ status: 200, contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: fs.readFileSync(f) }); else { rec.blocked.push(u.slice(0, 160)); q.abort(); } });
  p.on("pageerror", (e) => rec.errors.push(String(e.message).slice(0, 200)));
  await p.goto(home + page, { waitUntil: "load", timeout: 30000 });
  // 页面源码里写了就绪标记，就一直等到它变真；字体和贴图可能要好几秒
  if (/__ready/.test(fs.readFileSync(inside(path.join(repo, page.split("?")[0])), "utf8"))) await p.waitForFunction("!!window.__ready", { timeout: 60000 }).catch(() => rec.errors.push("等不到就绪标记"));
  // 模块脚本要等一会儿才挂上时间控制；等不到才按真实时间看
  if (/<script/.test(await p.content())) await p.waitForFunction(() => typeof window.renderAt === "function" || typeof window.seekTo === "function" || Object.keys(window.__timelines || {}).length, { timeout: +(opt.wait || 6) * 1000 }).catch(() => {});
  rec.seek = await p.evaluate(() => ["renderAt", "seekTo"].find((k) => typeof window[k] === "function") || (Object.keys(window.__timelines || {}).length ? "__timelines" : "真实时间"));
  const act = opt.act ? (await import(pathToFileURL(path.resolve(opt.act)).href)).default : null, t0 = Date.now(), files = [];
  for (const [i, t] of times.entries()) {
    if (act) await act(p, i, t);
    if (rec.seek === "真实时间") await new Promise((ok) => setTimeout(ok, Math.max(0, t * 1000 - (Date.now() - t0))));
    else await p.evaluate(async (k, x) => { if (k === "__timelines") for (const q of Object.values(window.__timelines)) { q.pause?.(); (q.seek || q.time).call(q, x); } else await window[k](x); await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); }, rec.seek, t);
    const f = path.join(dir, `${String(i).padStart(2, "0")}.jpg`); await p.screenshot({ path: f, type: "jpeg", quality: 88 }); files.push(f);
  }
  const cols = Math.min(+(opt.cols || 4), files.length), scale = Math.round(1920 / cols / 2) * 2;
  const made = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", path.join(dir, "%02d.jpg"), "-vf", `scale=${scale}:-2,tile=${cols}x${Math.ceil(files.length / cols)}:padding=4`, "-frames:v", "1", "-q:v", "4", out], { encoding: "utf8" });
  if (made.status) rec.errors.push(made.stderr.trim());
} finally { await b.close(); server.close(); }
rec.blocked = [...new Set(rec.blocked)]; rec.missing = [...new Set(rec.missing)].slice(0, 8); rec.errors = [...new Set(rec.errors)].slice(0, 8); rec.out = out; console.log(JSON.stringify(rec, null, 1));
