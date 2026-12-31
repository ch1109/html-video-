import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "../../../tools/export_html_video.mjs";

const base = process.argv.find((x) => x.startsWith("--base="))?.slice(7) || "http://127.0.0.1:4301";
const outDir = path.resolve("docs/taxonomy-loop/evidence/baseline");
fs.mkdirSync(outDir, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: findChromeExecutable(),
  headless: true,
  args: ["--use-angle=metal", "--enable-gpu"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));

const shots = [
  ["01-overview-1440.png", "#looks"],
  ["02-f01-1440.png", "#looks?field=01"],
  ["03-f02-initial-works-1440.png", "#looks?field=02"],
  ["04-f02-initial-terms-1440.png", "#looks?field=02&fview=terms"],
];
for (const [file, hash] of shots) {
  await page.goto(`${base}/${hash}`, { waitUntil: "networkidle2" });
  await page.waitForSelector(".lk-field-nav", { timeout: 15000 });
  await new Promise((r) => setTimeout(r, 900));
  await page.screenshot({ path: path.join(outDir, file) });
  console.log(`captured ${file}`);
}
await browser.close();
if (errors.length) {
  console.error("ERRORS:", errors);
  process.exitCode = 1;
}
