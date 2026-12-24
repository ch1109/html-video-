/** 示意与样片逐条真实加载：整段每隔 1/97 秒走一遍有没有报错，有没有空白，跳回同一时刻是否相同，和原视频差多少。
 * 用法：node tests/look_sketch_load.mjs --base=http://127.0.0.1:4199 [--shard=1/2] */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "../tools/export_html_video.mjs";

const arg = (k, d) => (process.argv.find((x) => x.startsWith(`--${k}=`)) || `--${k}=${d}`).split("=")[1];
const base = arg("base", "http://127.0.0.1:4199"), [part, of] = arg("shard", "1/1").split("/").map(Number);
const all = JSON.parse(readFileSync("library/facts.json", "utf8")), facts = all.items || all;
const ids = Object.keys(facts).filter((k) => ["sketch", "sample"].includes(facts[k].kind)).filter((_, i) => i % of === part - 1);
const AT = 2, W = 96, H = 54;
const gray = (input, args) => execFileSync("ffmpeg", ["-v", "error", ...args, "-i", input, "-frames:v", "1", "-vf", `scale=${W}:${H}:flags=area,format=gray`, "-f", "rawvideo", "-"], { maxBuffer: 1e7 });
const shotGray = (buf) => execFileSync("ffmpeg", ["-v", "error", "-i", "-", "-frames:v", "1", "-vf", `scale=${W}:${H}:flags=area,format=gray`, "-f", "rawvideo", "-"], { input: buf, maxBuffer: 1e7 });
const diff = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
const browser = await puppeteer.launch({ executablePath: findChromeExecutable(), headless: true, args: ["--use-angle=metal", "--enable-gpu"] });
const bad = [], far = [];
let i = 0;
async function worker() {
  const page = await browser.newPage(); let errors = [];
  page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 0.5 });
  const shot = async (t) => { await page.evaluate((x) => new Promise((r) => { window.seekTo(x); requestAnimationFrame(() => requestAnimationFrame(r)); }), t); return shotGray(await page.screenshot({ type: "jpeg", quality: 90 })); };
  while (i < ids.length) {
    const id = ids[i++]; errors = [];
    try {
      await page.goto(`${base}/looks/stage/${id}.html`); await page.waitForFunction("window.__ready", { timeout: 15000 });
      const crash = await page.evaluate((n) => { for (let k = 0; k <= n; k++) try { window.seekTo(k / 97); } catch (e) { return `${(k / 97).toFixed(2)} 秒 ${e.message}`; } return ""; }, Math.round(facts[id].seconds * 97));
      if (crash) bad.push(`${id} 播放中报错 ${crash.slice(0, 140)}`);
      const a = await shot(AT), end = await shot(3.6), b = await shot(AT);
      const flat = (x) => Math.max(...x) - Math.min(...x) < 6;
      if (flat(a) && flat(end)) bad.push(`${id} 空白`);
      if (diff(a, b) > 1) bad.push(`${id} 跳回后画面不同 ${diff(a, b).toFixed(1)}`);
      const film = `library/sketches/media/${id}.webm`;
      if (facts[id].kind === "sketch" && existsSync(film)) { const d = diff(a, gray(film, ["-ss", String(AT)])); if (d > 6) far.push(`${id} ${d.toFixed(1)}`); }
    } catch (e) { bad.push(`${id} ${String(e.message).slice(0, 120)}`); }
    if (errors.length) bad.push(`${id} 报错 ${errors[0].slice(0, 160)}`);
  }
  await page.close();
}
await Promise.all([worker(), worker(), worker()]);
await browser.close();
console.log(JSON.stringify({ 检查: ids.length, 问题: bad, 与原视频差异偏大: far }, null, 1));
process.exit(bad.length ? 1 : 0);
