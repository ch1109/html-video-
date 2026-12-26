#!/usr/bin/env node
/**
 * 断网试跑外部交来的样片。全新的浏览器资料，除样片自己的字体和图片以外的请求全部拦掉。
 *   node tools/look_sample_try.mjs <jobs.json>
 * jobs.json：{fonts, assets, jobs: [{name, page, w, h, seconds, out}]}，页面和输出都在 jobs.json 旁边。
 * 每个任务出一张 8 格联系表，并检查：能启动、不联网、放得下、同一秒画两次一样、画面会动。结果以一行 JSON 写到标准输出。
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "./export_html_video.mjs";

const file = path.resolve(process.argv[2]), dir = path.dirname(file), { fonts, assets, jobs } = JSON.parse(fs.readFileSync(file, "utf8"));
const problems = [], shots = [], COUNT = 8;
const CSP = "sandbox allow-scripts allow-same-origin; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; media-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; worker-src 'none'";
const TYPE = { ".otf": "font/otf", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png" };
const server = http.createServer((q, r) => {
  const name = decodeURIComponent(new URL(q.url, "http://x").pathname), base = path.basename(name);
  const at = name === `/${base}` && jobs.some((j) => j.page === base) ? path.join(dir, base) : name === `/fonts/${base}` ? path.join(fonts, base) : name === `/assets/${base}` ? path.join(assets, base) : "";
  if (!at || !fs.existsSync(at) || !fs.lstatSync(at).isFile()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, at.endsWith(".html") ? { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": CSP } : { "Content-Type": TYPE[path.extname(at)] ?? "application/octet-stream" });
  r.end(fs.readFileSync(at));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const home = `http://127.0.0.1:${server.address().port}/`, profile = fs.mkdtempSync(path.join(os.tmpdir(), "look-try-"));
const browser = await puppeteer.launch({ executablePath: findChromeExecutable(), headless: true, userDataDir: profile, args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "--disable-background-networking", "--disable-sync", "--no-first-run", "--mute-audio", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--font-render-hinting=none"] });
const limit = (p, ms, why) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(why)), ms))]);
const mark = (b) => crypto.createHash("sha256").update(b).digest("hex");
for (const j of jobs) {
  const say = (x) => { const s = `${j.name}：${String(x).slice(0, 160)}`; if (problems.length < 12 && !problems.includes(s)) problems.push(s); };
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: j.w, height: j.h, deviceScaleFactor: 0.5 });
    await page.setRequestInterception(true);
    page.on("request", (r) => { if (r.url().startsWith(home) || /^(data|blob):/.test(r.url())) r.continue(); else { say(`想访问外部地址 ${r.url().slice(0, 80)}`); r.abort(); } });
    page.on("pageerror", (e) => say(`脚本出错 ${e.message}`));
    page.on("dialog", (d) => d.dismiss());
    page.on("popup", (p) => p?.close());
    await limit(page.goto(home + j.page, { waitUntil: "load" }), 15000, "页面打不开");
    await limit(page.waitForFunction("window.__ready === true"), 15000, "15 秒还没准备好");
    const at = async (t) => {
      await limit(page.evaluate((x) => new Promise((done) => { window.seekTo(x); requestAnimationFrame(() => requestAnimationFrame(done)); }), t), 8000, `第 ${t.toFixed(1)} 秒卡住`);
      return page.screenshot({ type: "png" });
    };
    const mid = mark(await at(j.seconds * 0.4)), seen = new Set(), stem = path.join(dir, `.${j.page}-`);
    for (let k = 0; k < COUNT; k++) { const b = await at((j.seconds * (k + 0.5)) / COUNT); seen.add(mark(b)); fs.writeFileSync(`${stem}${k}.png`, b); }
    if (seen.size < 3) say("画面几乎不动");
    if (mark(await at(j.seconds * 0.4)) !== mid) say("同一秒画两次不一样，画面不是只由 seek(t) 决定");
    const { over } = await page.evaluate(() => ({ over: window.__facts().overflow || [] }));
    if (over.length) say(`文字放不下：${[...new Set(over)].slice(0, 3).join("、")}`);
    const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", `${stem}%d.png`, "-vf", `scale=${j.w > j.h ? 480 : 270}:-2,tile=${j.w > j.h ? 4 : 8}x${j.w > j.h ? 2 : 1}:padding=6:color=white`, "-frames:v", "1", "-q:v", "4", path.join(dir, j.out)]);
    if (r.status === 0) shots.push({ name: j.name, out: j.out });
  } catch (e) { say(e.message); }
  for (let k = 0; k < COUNT; k++) fs.rmSync(path.join(dir, `.${j.page}-${k}.png`), { force: true });
  await page.close().catch(() => {});
}
await browser.close().catch(() => {});
server.close();
fs.rmSync(profile, { recursive: true, force: true });
console.log(JSON.stringify({ ok: !problems.length, problems, shots }));
