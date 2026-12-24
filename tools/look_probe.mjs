#!/usr/bin/env node
/**
 * 在真实浏览器里试运行效果示意（S31）：高清与原清晰度是否一致、每个参数改了画面是否真的变。
 * 由 tools/look_facts.py 调用；页面只含本库源码，不联网。
 *   node tools/look_probe.mjs --jobs jobs.json --out result.json
 * jobs：[{id, three, code, params: [{key, type, raw}]}]；kit / runtime / live / three 为脚本路径。
 */
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "./export_html_video.mjs";

const arg = (n) => process.argv[process.argv.indexOf(`--${n}`) + 1];
const { scripts, fonts, jobs } = JSON.parse(fs.readFileSync(arg("jobs"), "utf8"));
const TIMES = [0.05, 0.45, 0.9, 1.35, 1.8, 2.25, 2.7, 3.15, 3.55, 3.85];

const page = (k) => `<!doctype html><meta charset=utf-8><style>@font-face{font-family:"Noto Sans SC";src:url("/f400");font-weight:400}@font-face{font-family:"Noto Sans SC";src:url("/f900");font-weight:900}</style><body>
<script src=/three></script><script src=/runtime></script><script>window.AVS_K=${k};window.AVS_ID="PROBE";window.AVS_CHANGED=[];</script><script src=/kit></script><script src=/live></script>
<script>
const TIMES = ${JSON.stringify(TIMES)};
const small = document.createElement("canvas"); small.width = 160; small.height = 90; const sg = small.getContext("2d", { willReadFrequently: true }); sg.imageSmoothingQuality = "high";
const mid = document.createElement("canvas"); mid.width = 640; mid.height = 360; const mg = mid.getContext("2d"); mg.imageSmoothingQuality = "high";
const box2 = document.createElement("div"); document.body.append(box2); const stage = AVSLook.samples.PROBE.create({ root: box2 });
/** 换上一段源码，取若干时刻的缩略像素 */
function shots(code) {
  (0, eval)(code.replace(/^S(3?)\\("S\\d+"/, 'S$1("PROBE"'));
  (0, eval)("_now = null"); if (_gl) _gl.setRenderTarget(null);
  return TIMES.map((t) => { stage.seek(t); mg.globalCompositeOperation = "copy"; mg.drawImage(box2.firstChild, 0, 0, 640, 360, 0, 0, 640, 360); sg.globalCompositeOperation = "copy"; CanvasRenderingContext2D.prototype.drawImage.call(sg, mid, 0, 0, 160, 90); return sg.getImageData(0, 0, 160, 90).data; });
}
const b64 = (a) => { let s = ""; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); };
window.runBase = (code) => shots(code).map(b64);
window.runParams = (code, params) => { const base = shots(code), again = shots(code); const diff = (a) => Math.max(...a.map((x, f) => { let n = 0; for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - base[f][i]) + Math.abs(x[i + 1] - base[f][i + 1]) + Math.abs(x[i + 2] - base[f][i + 2]) > 24) n++; return n; }));
  const noise = diff(again);
  return params.map((p) => { const to = p.type === "color" ? p.alt : p.alt; const next = code.replaceAll('"' + p.raw + '"', JSON.stringify(to)); try { return { key: p.key, changed: diff(shots(next)), noise }; } catch (e) { return { key: p.key, error: String(e.message).slice(0, 120) }; } }); };
document.fonts.load('400 40px "Noto Sans SC"', "字").then(() => document.fonts.load('900 40px "Noto Sans SC"', "字")).then(() => { window.up = true; });
</script>`;
const server = http.createServer((q, r) => {
  const u = new URL(q.url, "http://x"), file = { "/three": scripts.three, "/runtime": scripts.runtime, "/kit": scripts.kit, "/live": scripts.live, "/f400": fonts[0], "/f900": fonts[1] }[u.pathname];
  if (file) { r.writeHead(200, { "Content-Type": /f\d/.test(u.pathname) ? "font/otf" : "text/javascript; charset=utf-8" }); return fs.createReadStream(path.resolve(file)).pipe(r); }
  r.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); r.end(page(Number(u.searchParams.get("k") || 1)));
}).listen(0, "127.0.0.1");
await new Promise((ok) => server.once("listening", ok));
const browser = await puppeteer.launch({ executablePath: findChromeExecutable(), headless: true, args: ["--use-angle=metal", "--enable-gpu", "--no-first-run"] });
const open = async (k) => { const p = await browser.newPage(); await p.goto(`http://127.0.0.1:${server.address().port}/?k=${k}`); await p.waitForFunction("window.up"); return p; };
const out = {};
const lanes = 4, queue = [...jobs];
await Promise.all(Array.from({ length: lanes }, async () => {
  let one = await open(1), three = await open(3), n = 0;
  for (let j; (j = queue.shift());) {
    const row = {};
    try { const a = await one.evaluate((c) => window.runBase(c), j.code); const b = await three.evaluate((c) => window.runBase(c), j.code); row.base = a; row.sharp = b; } catch (e) { row.error = String(e.message).split("\n")[0].slice(0, 200); }
    if (!row.error && j.params.length) row.params = await one.evaluate((c, p) => window.runParams(c, p), j.code, j.params).catch((e) => [{ error: String(e.message).slice(0, 200) }]);
    out[j.id] = row;
    if (++n % 12 === 0) { await one.close(); await three.close(); one = await open(1); three = await open(3); console.error(`${Object.keys(out).length}/${jobs.length}`); }
  }
}));
await browser.close(); server.close();
fs.writeFileSync(arg("out"), JSON.stringify(out));
