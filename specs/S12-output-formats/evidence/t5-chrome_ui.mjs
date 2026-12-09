// S12-T5 Chrome 交互实测（Claude 执行）：有界面窗口尺寸、真实点击/按键/拖动，检查音频时钟与截图
import puppeteer from "../../../node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
import { findChromeExecutable } from "../../../tools/export_html_video.mjs";
// 用法：node t5-chrome_ui.mjs <作品包绝对路径> <标签> <截图输出目录>
const [file, tag, outDir] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: findChromeExecutable(), headless: true,
  args: ["--autoplay-policy=no-user-gesture-required"], defaultViewport: { width: 1280, height: 800 } });
const page = await b.newPage();
const ext = [];
page.on("request", (r) => { const u = r.url(); if (!/^(data|blob|about):/.test(u) && !u.startsWith("file://" + file)) ext.push(u); });
const errs = []; page.on("pageerror", (e) => errs.push(String(e)));
await page.goto("file://" + file);
await page.waitForFunction(() => window.__avsPlayer && window.__avsPlayer.ready, { timeout: 30000 });
const out = { tag };
await page.screenshot({ path: outDir + "/" + tag + "-1-open.png" });
await page.click(".avs-big");
await new Promise((r) => setTimeout(r, 1500));
out.afterPlay = await page.evaluate(() => { const a = document.getElementById("avs-audio");
  return { t: window.__avsPlayer.currentTime(), audio: a ? { paused: a.paused, t: a.currentTime, hasSrc: !!a.currentSrc } : null }; });
await page.mouse.move(640, 700);
await page.screenshot({ path: outDir + "/" + tag + "-2-playing.png" });
await page.keyboard.press("Space");
const tPause = await page.evaluate(() => window.__avsPlayer.currentTime());
await page.keyboard.press("ArrowRight");
out.arrowRight = +(await page.evaluate(() => window.__avsPlayer.currentTime()) - tPause).toFixed(3);
const box = await (await page.$(".avs-seek")).boundingBox();
await page.mouse.move(box.x + 2, box.y + box.height / 2); await page.mouse.down();
await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2, { steps: 8 }); await page.mouse.up();
out.dragTo = await page.evaluate(() => ({ t: window.__avsPlayer.currentTime(), dur: window.__avsPlayer.meta.duration,
  audioT: (document.getElementById("avs-audio") || {}).currentTime }));
await page.mouse.move(640, 700);
await page.screenshot({ path: outDir + "/" + tag + "-3-dragged.png" });
out.external = ext; out.errors = errs;
console.log(JSON.stringify(out));
await b.close();
