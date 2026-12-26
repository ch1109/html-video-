/** 灵感库性能实测（T19）：1,000 条记录、30 次筛选、进出详情 20 次、全程键盘。只报实测值，不估算。
 * 用法：node tests/perf_looks.mjs --base=http://127.0.0.1:4198 --out=结果.json
 * 只在一次性副本上跑：会补测试条目凑满 1,000 条。 */
import { writeFileSync } from "node:fs";
import { cpus, release, totalmem } from "node:os";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "../tools/export_html_video.mjs";

const arg = (k, d = "") => (process.argv.find((x) => x.startsWith(`--${k}=`)) || "").slice(k.length + 3) || d;
const base = arg("base", "http://127.0.0.1:4198"), out = arg("out"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
if (/:4173/.test(base)) throw new Error("4173 是正在使用的工作台，请在一次性副本上跑");
const post = (a, b) => fetch(`${base}/api/looks/${a}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());
const list = async (q = "") => (await fetch(`${base}/api/looks${q}`)).json();

// 凑满 1,000 条：文字长短、类别和用词都拉开，避免全是同一种
const have = (await list()).items.length, pick = (a, n) => a[n % a.length];
if (have < 1000) {
  const what = ["雨夜窗景", "集市早晨", "地铁末班", "旧信封", "山谷晨雾", "玻璃花房", "修表铺", "海边灯塔", "菜市场", "天台晾衣"], how = ["颗粒厚重的胶片色", "只用两种颜色的版画", "纸片一层层叠起来", "镜头贴着地面往前", "字慢慢从雾里显出来", "Handwritten notes over photographs", "上下两半同时推进"], mood = ["安静克制", "热闹活泼", "温暖怀旧", "冷静理性"];
  await post("bulk", { rows: Array.from({ length: 1000 - have }, (_, n) => ({ kind: pick(["style", "effect", "craft"], n), name: `压测 ${have + n + 1} ${pick(what, n)}`, [pick(["visual", "action", "summary"], n)]: `${pick(what, n * 3)}，${pick(how, n)}，${pick(mood, n)}。第 ${n + 1} 条测试记录`, prompt: `${pick(how, n)}，${pick(mood, n)}` })) });
}
const total = (await list()).items.length;

const browser = await puppeteer.launch({ executablePath: findChromeExecutable(), headless: true, args: ["--use-angle=metal"] });
const page = await browser.newPage(), errors = [];
// 等元素时不留句柄：拿着旧页面的元素不放，会把整页都留在内存里，量出来的就是测试自己
const see = (sel, ms = 10000) => page.waitForFunction((q) => Boolean(document.querySelector(q)), { timeout: ms }, sel).then((h) => h.dispose());
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewport({ width: 1440, height: 900 });
await page.evaluateOnNewDocument(() => {
  // 记住这一页造过的每个播放器和声音环境，离开页面节点后也查得到
  window.__media = new Set(); window.__audio = []; window.__copied = [];
  const make = Document.prototype.createElement, note = (n) => { if (n instanceof HTMLMediaElement) window.__media.add(new WeakRef(n)); };
  Document.prototype.createElement = function (...a) { const n = make.apply(this, a); note(n); return n; };
  const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function (...a) { if (![...window.__media].some((r) => r.deref() === this)) note(this); return play.apply(this, a); };
  for (const k of ["AudioContext", "webkitAudioContext"]) if (window[k]) { const C = window[k]; window[k] = class extends C { constructor(...a) { super(...a); window.__audio.push(this); } }; }
  Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.__copied.push(t); } } });
});
await page.goto(`${base}/#looks`); await see(".lk-card");

// ---------- 30 次筛选：从提交到新结果画出来
const p95 = (a) => [...a].sort((x, y) => x - y)[Math.ceil(a.length * 0.95) - 1], round = (n) => Math.round(n * 10) / 10;
const timed = (kind, value) => page.evaluate(async (k, x) => {
  const box = document.querySelector(".lk-results"), painted = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))), count = document.querySelector(".lk-count");
  const done = new Promise((r) => { const o = new MutationObserver(() => { o.disconnect(); r(); }); o.observe(box, { childList: true, subtree: true }); setTimeout(() => { o.disconnect(); r("超时"); }, 5000); });
  const t0 = performance.now();
  if (k === "搜索") { const i = document.querySelector("#lk-q"); i.value = x; i.dispatchEvent(new Event("input", { bubbles: true })); } else { const b = document.querySelector(x); if (!b) return { ms: 0, late: `找不到 ${x}` }; b.click(); }
  const late = await done; await painted();
  return { ms: performance.now() - t0, late, n: count.textContent };
}, kind, value);
const words = ["水墨", "瑞士", "镜头往前穿越", "政策 权威", "像素", "不要翻页的产品介绍", "S203", "留白", "定格", "雨夜"];
const chips = ['[data-on="mood:克制"]', '[data-off="mood:克制"]', '[data-on="mood:温暖"]', '[data-off="mood:温暖"]', '[data-on="content:政策"]', '[data-off="content:政策"]', '[data-on="kind:effect"]', '[data-off="kind:effect"]', '[data-on="ready:previewable"]', '[data-off="ready:previewable"]'];
const libs = ['[data-d="craft"]', '[data-g="02"]', '[data-l="V02"]', '[data-d="craft"]', '[data-g="07"]', '[data-l="M01"]', '[data-d="craft"]', '[data-l="M03"]', '[data-d="craft"]', '[data-l="C01"]', '[data-d="discover"]'];
const rows = [];
await page.click('[data-a="more"]');
for (const x of chips) { rows.push({ kind: "条件", what: x, ...(await timed("条件", x)) }); await wait(60); }
for (const x of libs) { if (!(await page.evaluate((q) => Boolean(document.querySelector(q)), x))) { rows.push({ kind: "换库", what: x, ms: 0, late: "没有这个按钮" }); continue; } rows.push({ kind: "换库", what: x, ...(await timed("换库", x)) }); await wait(60); }
for (const x of words) { rows.push({ kind: "搜索", what: x, ...(await timed("搜索", x)) }); await wait(250); }
const groups = Object.fromEntries(["条件", "换库", "搜索"].map((k) => { const a = rows.filter((r) => r.kind === k && !r.late).map((r) => r.ms); return [k, { 次数: a.length, 中位数: round(p95(a.slice().sort((x, y) => x - y).slice(0, Math.ceil(a.length / 2)))), P95: round(p95(a)), 最慢: round(Math.max(...a)) }]; }));
const all = rows.filter((r) => !r.late).map((r) => r.ms);
await page.$eval("#lk-q", (n) => { n.value = ""; n.dispatchEvent(new Event("input", { bubbles: true })); }); await wait(500);

// ---------- 进出详情 20 次
const cdp = await page.createCDPSession(), ids = ["S207", "S010", "E001", "S203", "N001", "S213", "E043", "S005", "T025", "S222"];
const alive = async () => {
  await cdp.send("HeapProfiler.collectGarbage"); await wait(80); await cdp.send("HeapProfiler.collectGarbage");
  const m = await page.metrics(), x = await page.evaluate(() => { const a = [...window.__media].map((r) => r.deref()).filter(Boolean); return { 播放中: a.filter((n) => !n.paused && !n.ended).length, 有声播放中: a.filter((n) => !n.paused && !n.muted && n.volume > 0).length, 页面外还占着文件: a.filter((n) => !n.isConnected && n.getAttribute("src")).length, 声音环境: window.__audio.filter((c) => c.state === "running").length, 内嵌画面: document.querySelectorAll("iframe").length }; });
  return { ...x, 帧: page.frames().length, 内存MB: round(m.JSHeapUsedSize / 1048576), 节点: m.Nodes, 监听: m.JSEventListeners };
};
const trips = [];
for (let n = 0; n < 20; n++) {
  const id = ids[n % ids.length];
  await page.evaluate((x) => { location.hash = `#looks?id=${x}`; }, id); await see(".lk-page h1", 10000); await wait(350);
  await page.evaluate(() => { const v = document.querySelector(".lk-page video"); if (v) { v.muted = false; v.play().catch(() => {}); } const b = document.querySelector(".lk-bar button"); b?.click(); }); await wait(250);
  await page.evaluate(() => { location.hash = "#looks"; }); await see(".lk-card", 10000); await wait(200);
  trips.push({ 次: n + 1, 进的: id, ...(await alive()) });
}

// ---------- 全程键盘：搜索 → 查看 → 复制 → 退出
await page.goto("about:blank"); await page.goto(`${base}/#looks`); await see(".lk-card"); await wait(300);
const steps = [], focus = () => page.evaluate(() => { const n = document.activeElement, s = getComputedStyle(n), t = n.getAttribute("aria-label") || (n.id && document.querySelector(`label[for="${n.id}"]`)?.textContent) || n.textContent.trim().replace(/\s+/g, " "); return { 是: `${n.tagName.toLowerCase()}：${t.slice(0, 26)}`, 看得见: n.matches(":focus-visible") && (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0 || s.boxShadow !== "none" || s.borderBottomColor !== "rgba(0, 0, 0, 0)") }; });
const tabTo = async (sel, most = 60) => { let n = 0; while (n < most) { await page.keyboard.press("Tab"); n++; if (await page.evaluate((q) => document.activeElement.matches(q), sel)) break; } const f = await focus(); steps.push({ 动作: `Tab ${n} 次`, 到: f.是, 焦点看得见: f.看得见 }); return page.evaluate((q) => document.activeElement.matches(q), sel); };
const keys = {};
keys.搜索 = await tabTo("#lk-q"); await page.keyboard.type("瑞士"); await page.waitForFunction(() => document.querySelector(".lk-card [data-open=S002]"), { timeout: 8000 }); await wait(300);
steps.push({ 动作: "输入“瑞士”", 到: await page.$eval(".lk-count", (n) => n.textContent) });
keys.结果 = await tabTo('.lk-card-main[data-open="S002"]', 90); await page.keyboard.press("Enter"); keys.查看 = await see(".lk-page h1", 8000).then(() => true, () => false); steps.push({ 动作: "回车", 到: await page.$eval(".lk-page h1", (n) => n.textContent) }); await wait(400);
keys.找到复制 = await tabTo('[data-a="copy"]', 60); await page.keyboard.press("Enter"); keys.复制 = await page.waitForFunction(() => window.__copied.length > 0, { timeout: 6000 }).then(() => true, () => false); steps.push({ 动作: "回车", 到: `已复制 ${await page.evaluate(() => window.__copied.at(-1)?.length || 0)} 字` });
keys.找到返回 = await page.evaluate(() => { document.querySelector(".lk-back")?.scrollIntoView(); return true; });
let back = 0; while (back < 60 && !(await page.evaluate(() => document.activeElement.matches('[data-a="back"]')))) { await page.keyboard.down("Shift"); await page.keyboard.press("Tab"); await page.keyboard.up("Shift"); back++; }
const bf = await focus(); steps.push({ 动作: `Shift+Tab ${back} 次`, 到: bf.是, 焦点看得见: bf.看得见 }); await page.keyboard.press("Enter");
keys.退出 = await page.waitForFunction(() => document.activeElement?.dataset.open === "S002" && document.querySelector("#lk-q")?.value === "瑞士", { timeout: 8000 }).then(() => true, () => false); const last = await focus(); steps.push({ 动作: "回车", 到: `回到列表，焦点在 ${last.是}`, 焦点看得见: last.看得见 });
const end = await alive();

const quiet = trips.every((t) => !t.播放中 && !t.有声播放中 && !t.声音环境 && !t.页面外还占着文件), growth = { 内存MB: round(trips[19].内存MB - trips[9].内存MB), 节点: trips[19].节点 - trips[9].节点, 监听: trips[19].监听 - trips[9].监听, 帧: trips[19].帧 - trips[9].帧 };
const ok = { "30 次都量到了": all.length === 30, "P95 不超过 300 毫秒": p95(all) <= 300, "离开后没有在播的": quiet, "后 10 次没有持续增加": growth.内存MB < 6 && growth.帧 <= 0 && growth.节点 < 3000, "键盘能走完": Object.values(keys).every(Boolean), "焦点一直看得见": steps.every((s) => s.焦点看得见 !== false), "没有报错": !errors.length };
const report = { 环境: { 日期: new Date().toISOString().slice(0, 10), 机器: `${cpus()[0].model}，${Math.round(totalmem() / 2 ** 30)} GB`, 系统: `Darwin ${release()}`, 浏览器: await browser.version(), 窗口: "1440×900，无界面模式", 记录数: total, 说明: "本地索引，不含远端模型；搜索包含输入后 180 毫秒的等待" }, 结论: ok, 筛选: { 全部: { 次数: all.length, P95: round(p95(all)), 最慢: round(Math.max(...all)) }, ...groups, 明细: rows.map((r) => ({ ...r, ms: round(r.ms) })) }, 进出详情: { "第 10 到 20 次的变化": growth, 明细: trips }, 键盘: { 每步: keys, 路径: steps, 结束时: end }, 报错: errors };
if (out) writeFileSync(out, JSON.stringify(report, null, 1) + "\n");
console.log(JSON.stringify({ ...report, 筛选: { ...report.筛选, 明细: rows.filter((r) => r.late || r.ms > 250) }, 进出详情: { ...report.进出详情, 明细: [trips[0], trips[9], trips[19]] } }, null, 1));
await browser.close();
process.exit(Object.values(ok).every(Boolean) ? 0 : 1);
