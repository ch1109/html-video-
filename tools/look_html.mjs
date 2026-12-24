#!/usr/bin/env node
/**
 * 把外部交来的单文件 HTML 效果录成视频。外来代码只在这里跑：全新的浏览器资料、断网、除页面本身以外的请求全部拦掉。
 *   node tools/look_html.mjs <效果.html> <输出.mp4>
 * 约定：页面 1920×1080，提供 window.DURATION（秒）和 window.render(t)。结果以一行 JSON 写到标准输出。
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "./export_html_video.mjs";

const [src, out] = process.argv.slice(2), FPS = 30, problems = [];
const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; worker-src 'none'";
const server = http.createServer((q, r) => (q.url === "/" ? (r.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": CSP }), r.end(fs.readFileSync(src))) : (r.writeHead(404), r.end())));
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const home = `http://127.0.0.1:${server.address().port}/`, profile = fs.mkdtempSync(path.join(os.tmpdir(), "look-html-"));
const browser = await puppeteer.launch({ executablePath: await findChromeExecutable(), headless: true, userDataDir: profile, args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "--disable-background-networking", "--mute-audio", "--no-first-run"] });
const say = (x) => { if (problems.length < 8) problems.push(String(x).slice(0, 200)); };
const limit = (p, ms, why) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(why)), ms))]);
let seconds = 0, ok = false;
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 2 / 3 });
  await page.setRequestInterception(true);
  page.on("request", (r) => { if (r.url() === home || /^(data|blob):/.test(r.url())) r.continue(); else { if (!r.url().endsWith("/favicon.ico")) say(`想访问外部地址：${r.url().slice(0, 100)}`); r.abort(); } });
  page.on("pageerror", (e) => say(`脚本出错：${e.message}`));
  page.on("console", (m) => { if (/Content Security Policy/i.test(m.text())) say(`想访问外部地址，已拦下：${m.text().match(/'([^']+)'/)?.[1] ?? ""}`); });
  page.on("dialog", (d) => d.dismiss());
  page.on("popup", (p) => p?.close());
  await limit(page.goto(home, { waitUntil: "load" }), 15000, "页面打不开");
  seconds = await limit(page.evaluate(() => (typeof window.render === "function" ? Number(window.DURATION) : NaN)), 5000, "页面没有反应");
  if (!(seconds >= 2 && seconds <= 20)) throw new Error("没有 window.render(t)，或 window.DURATION 不在 2 到 20 秒之间");
  await page.evaluate(() => { window.__still = true; });
  const at = async (t) => { await limit(page.evaluate((x) => new Promise((done) => { window.render(x); requestAnimationFrame(() => requestAnimationFrame(done)); }), t), 8000, `第 ${t.toFixed(1)} 秒卡住`); return page.screenshot({ type: "png", optimizeForSpeed: true }); };
  const mark = (b) => crypto.createHash("sha256").update(b).digest("hex");
  const mid = mark(await at(seconds * 0.4)), seen = new Set([mid]);
  // 标题类效果大半时间是静止的，抽得太少会误判
  for (let k = 0; k < 20; k++) seen.add(mark(await at((seconds * k) / 20)));
  if (seen.size < 3) say("画面几乎不动");
  if (mark(await at(seconds * 0.4)) !== mid) say("同一时刻两次画面不一样：render(t) 里用了随机数、系统时间或累加状态");
  const spill = await page.evaluate(() => document.documentElement.scrollWidth > 1921 || document.documentElement.scrollHeight > 1081);
  if (spill) say("内容超出 1920×1080，出现滚动");
  if (problems.length) throw new Error("有问题，没有录制");
  const enc = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "png", "-i", "-", "-an", "-vf", "scale=1280:720,format=yuv420p", "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-movflags", "+faststart", out], { stdio: ["pipe", "ignore", "inherit"] });
  const closed = new Promise((r) => enc.on("close", r));
  for (let n = 0; n < Math.round(seconds * FPS); n++) if (!enc.stdin.write(await at(n / FPS))) await new Promise((r) => enc.stdin.once("drain", r));
  enc.stdin.end();
  ok = (await closed) === 0;
} catch (e) { say(e.message); }
await browser.close().catch(() => {});
server.close();
fs.rmSync(profile, { recursive: true, force: true });
console.log(JSON.stringify({ ok, seconds, problems }));
process.exit(0);
