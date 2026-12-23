#!/usr/bin/env node
/**
 * S29 界面基线采集（只读：只切页面和窗口，不点任何会提交的按钮）。
 * 用法：node specs/S29-work-centric/evidence/capture.mjs <输出目录> [作品编号] [工作台地址]
 */
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "../../../tools/export_html_video.mjs";

const [out, pid = "P-TASK-20261216-04", base = "http://127.0.0.1:4173"] = process.argv.slice(2);
if (!out) throw new Error("请给出输出目录");
fs.mkdirSync(out, { recursive: true });
const pages = { home: "#inbox", tasks: "#tasks", videos: "#videos", watch: `#watch/${pid}`,
  storyboard: `#storyboard/${pid}`, review: `#review/${pid}` };
const sizes = [[1440, 900], [1100, 800], [700, 900]];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: findChromeExecutable(), headless: true });
const metrics = { base, project: pid, pages: {}, api: {}, audioEvents: {}, errors: [] };
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => metrics.errors.push(e.message));
  for (const [w, h] of sizes) {
    await page.setViewport({ width: w, height: h });
    for (const [name, hash] of Object.entries(pages)) {
      await page.goto("about:blank");
      await page.goto(`${base}/${hash}`, { waitUntil: "load" });
      await wait(2500);
      await page.screenshot({ path: path.join(out, `${name}-${w}.jpg`), type: "jpeg", quality: 70 });
      metrics.pages[`${name}-${w}`] = await page.evaluate(() => {
        const root = document.querySelector("#main-canvas");
        const shown = [...root.querySelectorAll("button,a[href],input,select,textarea,summary")].filter((e) =>
          e.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true }));
        return {
          firstScreenControls: shown.filter((e) => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }).length,
          stageWidth: Math.round(root.querySelector(".wz-stage")?.getBoundingClientRect().width || 0) || null,
          stageStrips: root.querySelectorAll(".stage-strip").length,
          overflowX: document.documentElement.scrollWidth > innerWidth,
        };
      });
    }
  }
  for (const url of ["/api/projects", "/api/tasks"]) {
    const ms = [];
    for (let i = 0; i < 5; i += 1) { const t = performance.now(); await (await fetch(base + url)).text(); ms.push(performance.now() - t); }
    metrics.api[url] = Math.round(ms.sort((a, b) => a - b)[2]);
  }
  const { tasks } = await (await fetch(`${base}/api/tasks`)).json();
  for (const t of tasks) {
    if (!t.projectId) continue;
    const d = await (await fetch(`${base}/api/projects/${t.projectId}`)).json();
    const item = d.qc?.items?.find((i) => i.name === "audio-events");
    metrics.audioEvents[t.projectId] = Array.isArray(item?.raw) ? item.raw.length : null;
  }
  metrics.taskStatus = tasks.reduce((n, t) => ({ ...n, [t.status]: (n[t.status] || 0) + 1 }), {});
} finally {
  await browser.close();
}
fs.writeFileSync(path.join(out, "metrics.json"), `${JSON.stringify(metrics, null, 2)}\n`);
console.log(JSON.stringify(metrics));
