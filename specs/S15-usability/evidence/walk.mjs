// S15-T7.3 模拟走查（由 Claude 执行，非用户本人）：不开高级功能，走完整条链路并截图。
// 用法：node walk.mjs <repoRoot> <sandboxRoot> <url> <outDir>
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const [repo, sb, url, out] = process.argv.slice(2);
const require = createRequire(path.join(repo, "package.json"));
const puppeteer = require("puppeteer-core");
const { findChromeExecutable } = await import(path.join(repo, "tools/export_html_video.mjs"));
fs.mkdirSync(out, { recursive: true });
const log = [];
const step = (s) => { log.push(s); console.log(s); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: findChromeExecutable(), headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
const shot = async (name) => page.screenshot({ path: path.join(out, `${name}.png`) });
const clicks = { n: 0 };
const click = async (sel) => { clicks.n += 1; await page.click(sel); };

try {
  await page.goto(url, { waitUntil: "networkidle0" });
  await page.evaluate(() => localStorage.removeItem("avs.advanced"));
  await page.reload({ waitUntil: "networkidle0" });
  await page.waitForSelector(".todo-card");
  await shot("01-待我处理");
  step(`1 首页：${await page.$eval(".page-h", (e) => e.textContent)}；第一件事：${await page.$eval(".todo-card .state-chip", (e) => e.textContent)}`);

  await click('.nav-item[data-route="tasks"]');
  await page.waitForSelector(".task-card");
  await wait(600);
  await shot("02-任务进度");
  step(`2 任务进度：${await page.$eval(".task-card .state-chip", (e) => e.textContent)}；进展 ${await page.$$eval(".task-card .tl li", (e) => e.length)} 条`);

  await click(".task-card [data-watch]");
  await page.waitForSelector("#wz-decide");
  await wait(1200);
  await shot("03-看片");
  const btns = await page.$$eval("#main-canvas button", (els) => els.filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.height && !b.closest("details:not([open])"); }).length);
  step(`3 看片：决定按钮「${await page.$eval("#wz-decide .btn", (e) => e.textContent.trim())}」；可见按钮 ${btns} 个`);

  await page.evaluate(() => { const v = document.getElementById("wz-video"); v.currentTime = 9; });
  await wait(800);
  const layer = await page.$("#wz-layer");
  const box = await layer.boundingBox();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.42); clicks.n += 1;
  await page.waitForSelector("#wz-compose:not([hidden])");
  await page.type("#wz-text", "（走查用）这里的金额数字再大一点，手机上看不清");
  await shot("04-记意见");
  await click('#wz-compose button[type="submit"]');
  await page.waitForSelector("#wz-send");
  step(`4 记意见：状态「${await page.$eval(".wz-fb .state-chip", (e) => e.textContent)}」，决定按钮变为「${await page.$eval("#wz-send", (e) => e.textContent.trim())}」`);

  await click("#wz-send");
  await page.waitForSelector("#say-text");
  await shot("05-交给Agent");
  step(`5 交给 Agent：要复制的话「${await page.$eval("#say-text", (e) => e.textContent)}」`);
  await click("#say-ok");

  // 模拟 Agent 按意见改完一轮（与 e2e 同一个模拟脚本，走真实操作接口）
  execFileSync(path.join(repo, ".venv/bin/python"), [path.join(repo, "tests/fixtures/fake_external_agent.py"),
    "--root", sb, "--project", "P-TASK-20261208-01", "--ids", "FB-001"]);
  step("  （模拟 Agent 改完一轮：导出第 3 版，意见标为改好了）");

  await click('.nav-item[data-route="inbox"]');
  await page.waitForSelector('[data-mode="confirm"]', { timeout: 15000 });
  await shot("06-待我处理-看改动");
  step(`6 首页：${await page.$eval(".todo-card .state-chip", (e) => e.textContent)}`);

  await click('[data-mode="confirm"]');
  await page.waitForSelector("#cf-ok");
  await page.waitForFunction(() => [...document.querySelectorAll(".cmp2 video")].every((v) => v.readyState >= 1), { timeout: 20000 });
  await wait(800);
  await shot("07-确认修改");
  step("7 确认修改：改之前 / 改之后并排");
  await click("#cf-ok");
  await page.waitForSelector("#wz-accept");
  await wait(800);
  await shot("08-可以验收");
  step(`8 回到看片：决定按钮「${await page.$eval("#wz-accept", (e) => e.textContent.trim())}」`);

  await click("#wz-accept");
  await page.waitForSelector("#ac-form");
  await shot("09-验收弹窗");
  await click("#ac-ok");
  await click("#ac-submit");
  await page.waitForFunction(() => (document.querySelector(".modal-dialog")?.innerText || "").includes("下载文件"));
  await wait(500);
  await shot("10-下载");
  step(`9 验收后下载面板：${(await page.$eval(".dl-list", (e) => e.innerText)).replace(/\s+/g, " ")}`);
  await click("#dl-done");

  await click('.nav-item[data-route="videos"]');
  await page.waitForSelector(".vid-grid");
  await wait(800);
  await shot("11-全部视频");
  step(`10 全部视频：${await page.$eval(".filter-row", (e) => e.innerText.replace(/\s+/g, " "))}`);

  const adv = await page.$eval("#nav-adv", (e) => e.hidden);
  step(`全程高级功能保持关闭：${adv}；点击 ${clicks.n} 次；页面错误 ${errs.length} 个${errs.length ? `：${errs.join("；")}` : ""}`);
} finally {
  fs.writeFileSync(path.join(out, "walk-log.txt"), log.join("\n") + "\n");
  await browser.close();
}
