/** 风格库详情页真实点击检查。
 * 用法：node tests/e2e_looks.mjs --base=http://127.0.0.1:4301 [--pid=PROJECT-E2E-xxx] [--allow-real-project] [--only=detail,params,prompt,use,kinds,craft,layout,memory,browse,catalog,atlas,see,compare,cuts,taste,touch,find,room,views,like] [--shots=目录]
 * 只在隔离工作区跑：会保存变体、改提示词、建任务单、导出一段视频。 */
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "../tools/export_html_video.mjs";

const arg = (k, d = "") => (process.argv.find((x) => x.startsWith(`--${k}=`)) || "").slice(k.length + 3) || d;
const base = arg("base", "http://127.0.0.1:4301"), only = arg("only").split(",").filter(Boolean);
const targetPid = arg("pid"), allowRealProject = process.argv.includes("--allow-real-project");
if (/:4173/.test(base)) throw new Error("4173 是正在使用的工作台，请在隔离工作区跑");
const browser = await puppeteer.launch({ executablePath: findChromeExecutable(), headless: true, args: ["--use-angle=metal", "--enable-gpu"] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
let fresh = null; // 新旧两版详情各用一份浏览器存储，同时跑也不互相改开关
let count = 0;
const ok = (name, pass, more = "") => { count++; if (!pass) fails.push(`${name} ${more}`); console.log(`${pass ? "通过" : "失败"}  ${name}${pass ? "" : `  ${more}`}`); };

/** 详情页有新旧两版。旧版还留着给用户切回，前面几组照旧检查它；room、views 和 like 检查新版。 */
async function open(hash, w = 1440, h = 900, mode = "legacy") {
  const page = await (mode === "legacy" ? browser : await (fresh ||= browser.createBrowserContext())).newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", async (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()} ${(await r.text().catch(() => "")).slice(0, 200)}`); });
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.setViewport({ width: w, height: h });
  await page.evaluateOnNewDocument(() => { window.__copied = []; Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.__copied.push(t); } } }); });
  await page.evaluateOnNewDocument((m) => { try { localStorage.setItem("avs.look.detail.mode", m); } catch { /* 沙箱页没有存储 */ } }, mode);
  await page.goto(`${base}/${hash}`);
  const head = await page.waitForSelector(/[?&]id=/.test(hash) ? (mode === "legacy" ? ".lk-page h1" : ".lk2-page h1") : ".lk h1, .lk h2", { timeout: 15000 });
  await head.dispose(); // 句柄会把整页留在内存里
  /** 效果墙是往下看才接着放的，要数全部时先放完。 */
  page.all = async () => { for (let i = 0; i < 40; i++) { const more = await page.evaluate(() => { const b = [...document.querySelectorAll(".lk-more-wall")].find((x) => !x.hidden); b?.firstChild.click(); return Boolean(b); }); if (!more) return; await wait(60); } };
  page.errors = errors;
  page.tap = (s) => page.evaluate((q) => { const b = document.querySelector(q); if (!b) throw new Error("找不到 " + q); if (b.disabled) throw new Error("不可点 " + q); b.click(); }, s);
  page.val = (s) => page.$eval(s, (n) => n.value ?? n.textContent);
  page.fill = (s, v) => page.$eval(s, (n, x) => { n.value = x; n.dispatchEvent(new Event("input", { bubbles: true })); n.dispatchEvent(new Event("change", { bubbles: true })); }, v);
  page.until = (fn, ms = 8000, ...a) => page.waitForFunction(fn, { timeout: ms }, ...a).then(() => true, () => false);
  return page;
}
const now = (p) => p.$eval(".lk-bar output", (n) => parseFloat(n.textContent));
const stage = (p) => p.frames().find((f) => /looks\/stage/.test(f.url()));

const suites = {
  async detail() {
    const p = await open("#looks?id=S207");
    await wait(2500);
    ok("预览自动播放", (await now(p)) > 0);
    await p.tap("[data-a=play]"); const a = await now(p); await wait(400);
    ok("暂停后时间不动", (await now(p)) === a);
    await p.tap(".lk-bar [data-a=next]"); ok("前进一帧", Math.abs((await now(p)) - a - 1 / 30) < 0.03, `${a} → ${await now(p)}`);
    await p.tap(".lk-bar [data-a=prev]"); ok("后退一帧", Math.abs((await now(p)) - a) < 0.03);
    await p.tap(".lk-bar [data-a=mark]"); ok("跳到关键帧", (await now(p)) !== a);
    await p.fill(".lk-bar input", "4"); ok("拖动进度", (await now(p)) === 4);
    await p.tap('.lk-track [data-ph="2"]'); ok("点阶段跳转", Math.abs((await now(p)) - 2.5) < 0.02);
    ok("当前阶段在预览下标出", await p.$eval('.lk-track [data-ph="2"]', (n) => n.hasAttribute("data-on")));
    await p.tap("#lk-read .lk-t"); ok("正文里的时间可跳转", Math.abs((await now(p)) - 1.25) < 0.02);
    await p.select("[data-rate]", "0.25"); await p.tap(".lk-bar [data-a=again]"); await wait(1200);
    const slow = await now(p); ok("0.25 倍速", slow > 0.1 && slow < 0.6, String(slow));
    await p.tap(".lk-bar [data-a=loop]"); ok("循环开关", (await p.$eval(".lk-bar [data-a=loop]", (n) => n.getAttribute("aria-pressed"))) === "false");
    await p.tap('[data-aspect="9:16"]'); ok("切竖屏后重新排版", await p.until(() => { const f = document.querySelector(".lk-stage iframe"); return f && /9(:|%3A)16/.test(f.src); }));
    ok("没有报错", !p.errors.length, p.errors.join(" | "));
    await p.close();
  },
  async params() {
    const p = await open("#looks?id=S207"); await wait(1500);
    await p.tap("[data-a=tune]");
    await p.fill('.lk-tune [name="t1"]', "工作室十年"); await wait(1500);
    ok("提示词跟着文字变", await p.until(() => document.querySelector("#lk-ptext").value.includes("工作室十年")));
    ok("页面正文没有残留占位", !(await p.$eval(".lk-page", (n) => /\{[tcxp]:/.test(n.innerText))));
    ok("预览收到新文字", stage(p).url().includes(encodeURIComponent("工作室十年")));
    await p.fill('.lk-tune [name="_duration"]', "15");
    ok("改时长后阶段时间等比变化", await p.until(() => document.querySelector('.lk-track [data-ph="1"]').textContent.startsWith("1.88")));
    const file = await p.$('.lk-tune input[type=file]'); await file.uploadFile(fileURLToPath(new URL("../library/samples/S211/poster.jpg", import.meta.url)));
    ok("换图后预览以画面外方式接收", await p.until(() => document.querySelector(".lk-stage iframe").src.includes("images=1")));
    await wait(1500);
    await p.tap("[data-a=orig]"); await wait(1500);
    ok("与原版并排", (await p.$$eval(".lk-stagebox iframe", (n) => n.length)) === 2);
    await p.tap("[data-a=orig]");
    await p.tap("[data-a=keep]"); await p.waitForSelector("#lk-keepv"); await p.fill("#lk-keepv [name=name]", "自动检查用"); await p.tap("#lk-keepv .btn-primary");
    ok("保存我的版本", await p.until(() => document.querySelector(".lk-mine-list").textContent.includes("自动检查用")));
    await p.tap("[data-a=reset]"); await wait(900);
    ok("恢复默认", (await p.val('.lk-tune [name="t1"]')) === "起源" && await p.until(() => !document.querySelector("#lk-ptext").value.includes("工作室十年")));
    await p.tap("[data-mine]"); await wait(600);
    ok("重新打开我的版本", (await p.val('.lk-tune [name="t1"]')) === "工作室十年");
    await p.tap("[data-drop]"); await p.waitForSelector("[data-yes]"); await p.tap("[data-yes]");
    ok("删除我的版本", await p.until(() => !document.querySelector("[data-mine]")));
    ok("没有报错", !p.errors.length, p.errors.join(" | "));
    await p.close();
  },
  async prompt() {
    const p = await open("#looks?id=S207"); await p.until(() => document.querySelector("#lk-ptext").value.length > 500);
    await p.tap(".lk-acts [data-a=copy]"); await p.until(() => window.__copied.length);
    const main = (await p.evaluate(() => window.__copied.at(-1))) || "";
    ok("一次点击复制通用提示词", main.length > 300 && !main.includes("起源"), main.slice(0, 200));
    await p.tap("[data-a=copyrep]"); ok("复刻提示词也能一键复制", await p.until(() => window.__copied.at(-1).includes("## 时间轴") && window.__copied.at(-1).length > 1500));
    const seen = new Set();
    for (const k of await p.$$eval("[data-pk]", (n) => n.map((x) => x.dataset.pk))) {
      const old = await p.val("#lk-ptext"); if (k !== "general") { await p.tap(`[data-pk="${k}"]`); await p.until((o) => document.querySelector("#lk-ptext").value !== o, 5000, old); }
      seen.add(await p.val("#lk-ptext"));
    }
    ok("八种提示词各不相同", seen.size === 8, String(seen.size));
    await p.tap('[data-dim="camera"]'); ok("只借一项加入组合", (await p.$eval('[data-dim="camera"]', (n) => n.textContent)) === "已加入组合");
    await p.tap('.lk-acts2 [data-a="borrow"]'); await wait(800);
    const only = await p.val("#lk-ptext");
    ok("只借镜头不带颜色与素材", only.includes("镜头") && !/#[0-9a-f]{6}|起源|展墙|米色/.test(only), only.slice(0, 200));
    await p.tap('[data-lang="en"]'); await wait(700); ok("切换英文", /[a-z]{4}/.test(await p.val("#lk-ptext")) && !/[\u4e00-\u9fff]{6}/.test(await p.val("#lk-ptext")));
    await p.tap('[data-lang="zh"]'); await p.tap('[data-pk="quick"]'); await wait(700);
    await p.fill("#lk-ptext", "我自己改过的一句话"); await p.tap('[data-p="save"]');
    ok("保存人工修改", await p.until(() => document.querySelector(".lk-desk-note").textContent.includes("改过的版本")));
    await p.tap('[data-p="reset"]'); ok("恢复默认提示词", await p.until(() => document.querySelector("#lk-ptext").value.startsWith("做一段")));
    ok("没有报错", !p.errors.length, p.errors.join(" | "));
    await p.close();
  },
  async use() {
    const p = await open("#looks?id=S201"); await wait(1500);
    await p.tap(".lk-more:has(#lk-suit) summary"); await p.fill("#lk-suit", "用数据说明五个城市的销量排名变化，前十年上海领先，后来被杭州反超"); await p.tap(".lk-suit .btn");
    ok("主题适配给出判断", await p.until(() => document.querySelector(".lk-verdict")));
    await p.tap("[data-a=ask]"); ok("可复制问题给 Agent", await p.until(() => window.__copied.length));
    await p.tap("[data-a=clone]"); ok("下载原始模板", await p.until(() => document.querySelector(".lk-out").textContent.includes("已下载"), 30000), await p.$eval(".lk-out", (n) => n.textContent));
    await p.tap("[data-a=task]"); ok("建任务单", await p.until(() => /任务单 \S+/.test(document.querySelector(".lk-out").textContent), 10000), await p.$eval(".lk-out", (n) => n.textContent));
    await p.tap("[data-a=export]"); ok("导出视频", await p.until(() => document.querySelector(".lk-out").textContent.includes("导出完成"), 150000), await p.$eval(".lk-out", (n) => n.textContent));
    await p.tap(".lk-acts2 [data-a=fav]"); ok("收藏", await p.until(() => document.querySelector(".lk-acts2 [data-a=fav]").textContent === "已收藏")); await p.tap(".lk-acts2 [data-a=fav]");
    await p.tap(".lk-acts2 [data-a=mix]"); await p.tap(".lk-acts [data-a=use]"); ok("应用到作品打开确认", await p.until(() => /应用|作品/.test(document.querySelector("#modal-backdrop:not([hidden])")?.textContent || "")));
    ok("没有报错", !p.errors.length, p.errors.join(" | "));
    await p.close();
  },
  async kinds() {
    for (const id of ["S010", "E001", "E030", "T025", "T030"]) {
      const p = await open(`#looks?id=${id}`); await wait(1800);
      ok(`${id} 不再出现已去掉的部分`, await p.evaluate(() => !document.querySelector("#lk-phase,#lk-build,#lk-rel,#lk-vars,.lk-origin") && Boolean(document.querySelector("#lk-scene"))));
      ok(`${id} 能打开且没有报错`, !p.errors.length, p.errors.join(" | "));
      if (id[0] === "T") { await p.tap('[data-demo]:not([aria-pressed="true"])'); await p.tap("[data-code]"); ok(`${id} 示例可换、源码可看`, await p.until(() => document.querySelector(".lk-demo-code pre")?.textContent.length > 100)); }
      else ok(`${id} 画面实时运行`, (await p.$$eval(".lk-stage iframe", (n) => n.length)) > 0 && (await now(p)) > 0);
      await p.close();
    }
  },
  async craft() {
    const p = await open("#looks?id=N002"); await wait(1200);
    ok("案例视频能放", await p.until(() => document.querySelector(".lk-media video")?.readyState >= 2));
    await p.tap('#lk-parts ~ * [data-seg="17.07"], [data-seg="17.07"]'); ok("点分段跳到那一秒", await p.until(() => Math.abs(document.querySelector(".lk-media video").currentTime - 17.07) < 1.5));
    await p.tap('.lk-parts [data-open="S233"]'); await p.waitForSelector("#lk-cited, [data-at]"); ok("技法页能回到案例", Boolean(await p.$('[data-open="N002"][data-at]')));
    await p.tap('[data-open="N002"][data-at]'); ok("回到案例时停在对应位置", await p.until(() => document.querySelector(".lk-media video")?.currentTime > 16.5));
    await p.tap(".lk-acts [data-a=copy]"); ok("手法能复制通用提示词", await p.until(() => /【总数】/.test(window.__copied.at(-1) || "")));
    ok("没有报错", !p.errors.length, p.errors.join(" | ")); await p.close();
  },
  async layout() {
    for (const [w, h] of [[1440, 900], [1024, 768], [768, 1024], [390, 844]]) for (const id of ["S207", "E001", "T025", "N002"]) {
      const p = await open(`#looks?id=${id}`, w, h); await wait(900);
      const wide = await p.evaluate(() => { const lim = document.documentElement.clientWidth; return [...document.querySelectorAll(".lk-page *")].filter((n) => { const r = n.getBoundingClientRect(); return r.width && r.right > lim + 2 && !n.closest(".lk-nav,.lk-scroll,.lk-kinds,.lk-stage"); }).slice(0, 3).map((n) => n.className || n.tagName); });
      ok(`${id} ${w} 宽不溢出`, !wide.length, wide.join("、"));
      await p.close();
    }
    const p = await open("#looks?id=S207"); await wait(1500);
    const src = await p.$eval(".lk-stage iframe", (n) => { window.__f = n.contentWindow; return n.src; });
    await p.tap('[data-go="dims"]'); await wait(1200);
    ok("滚下去后预览缩成小窗，且没有重新加载", await p.evaluate((s) => document.querySelector(".lk-stagewrap").classList.contains("mini") && document.querySelector(".lk-stage iframe").contentWindow === window.__f && document.querySelector(".lk-stage iframe").src === s, src));
    ok("导航标出当前章节", (await p.$eval(".lk-nav [aria-current]", (n) => n.textContent)) === "视觉与运动");
    await p.close();
    const q = await browser.newPage(); await q.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]); await q.goto(`${base}/#looks?id=S207`); await q.waitForSelector(".lk-bar"); await wait(1200);
    ok("减少动态时不自动播放", (await now(q)) === 0); await q.close();
  },
  /** 直接数内存里还留着几份条目清单：正常只有当前页这一份。看 MB 数不准，浏览器什么时候回收说不定。 */
  async memory() {
    const p = await open("#looks?id=S207"), cdp = await p.createCDPSession(), list = ["S201", "S010", "E001", "S213", "T025", "S207"]; let parts = [];
    cdp.on("HeapProfiler.addHeapSnapshotChunk", (e) => parts.push(e.chunk)); await cdp.send("HeapProfiler.enable");
    const copies = async () => {
      await wait(1500); parts = []; await cdp.send("HeapProfiler.takeHeapSnapshot", { reportProgress: false });
      const { snapshot: { meta }, nodes, edges, strings } = JSON.parse(parts.join("")), N = meta.node_fields.length, E = meta.edge_fields.length, at = meta.node_fields.indexOf("edge_count"), prop = meta.edge_types[0].indexOf("property"), keys = ["taxonomy", "bindings", "samples"].map((x) => strings.indexOf(x)); let n = 0;
      for (let i = 0, e = 0; i < nodes.length; i += N) { const own = new Set(); for (let k = nodes[i + at]; k--; e += E) if (edges[e] === prop) own.add(edges[e + 1]); n += keys.every((x) => own.has(x)); }
      return n;
    };
    const go = async (id, ms) => { await p.evaluate((x) => { location.hash = `#looks?id=${x}`; }, id); await wait(ms); };
    /** 只让条目清单晚到，别的请求照常。 */
    const slow = (ms) => p.evaluate((t) => { window.__f ||= window.fetch; window.fetch = async (...x) => { if (/api\/looks\?/.test(String(x[0]))) await new Promise((r) => setTimeout(r, t)); return window.__f(...x); }; }, ms);
    for (let i = 0; i < 3; i++) for (const id of list) await go(id, 700);
    ok("离开后不留多余画面", (await p.$$eval("iframe", (n) => n.length)) <= 1);
    const a = await copies(); ok("反复进出，只留当前这一份数据", a === 1, `${a} 份`);
    await p.evaluate(async () => { window.__keep = await (await fetch("/api/looks?")).json(); }); const kept = await copies(); ok("故意留住一份时，这个办法数得出来", kept === 2, `${kept} 份`); await p.evaluate(() => { delete window.__keep; });
    await slow(2500); await go("S201", 900); await slow(0); await go("S010", 3500); const shown = await p.$eval(".lk-page .lk-id .mono", (n) => n.textContent); ok("先点的晚到，也不会盖住后点的", shown === "S010", shown);
    await slow(500); for (let i = 0; i < 18; i++) await go(list[i % 6], 350); await go("S010", 1500); const b = await copies(); ok("没加载完就连着切走，也只留一份", b === 1, `${b} 份`);
    await p.close();
  },
  async browse() {
    const p = await open("#looks"); await p.until(() => document.querySelectorAll(".lk-card").length >= 36);
    ok("四个去向", (await p.$$(".lk-domains button")).length === 4);
    for (const d of ["craft", "front", "lab"]) { await p.tap(`.lk-domains [data-d="${d}"]`); ok(`${d} 有内容或有说明`, await p.until(() => { const t = (document.querySelector(".lk-dir")?.textContent || "") + document.querySelector(".lk-results").textContent.trim(); return t.length > 5 && !t.startsWith("正在打开"); })); }
    await p.evaluate(() => { const f = window.fetch; window.__fetch = f; window.fetch = async (...a) => { const r = await f(...a); if (!/\/api\/looks(\?|$)/.test(String(a[0]?.url || a[0]))) await new Promise((x) => setTimeout(x, 600)); return r; }; });
    for (const [d, l] of [["front"], ["lab"], ["mine", "taste"]]) {
      await p.evaluate((x) => document.querySelector(`[data-d="${x}"]`).click(), d); if (l) await p.evaluate((x) => document.querySelector(`[data-l="${x}"]`).click(), l);
      await p.evaluate(() => { document.querySelector('.lk-domains [data-d="craft"]').click(); document.querySelector('.lk-dir [data-l="M03"]').click(); }); const had = (await p.$$(".lk-results .lk-card")).length; await wait(1300);
      ok(`网慢时从${{ front: "前沿", lab: "研究室", mine: "我的审美" }[d]}切走，晚到的内容不盖住新页面`, had > 20 && (await p.$$(".lk-results .lk-card")).length === had, String(had));
    }
    await p.evaluate(() => { window.fetch = window.__fetch; });
    await p.tap('.lk-domains [data-d="craft"]'); await p.tap('.lk-dir [data-l="V02"]'); await p.tap(".lk-subs button");
    ok("条件写进网址", /d=craft&g=02&l=V02&s=/.test(await p.evaluate(() => location.hash)), await p.evaluate(() => location.hash));
    const n = await p.$$eval(".lk-card", (x) => x.length), last = await p.$eval(".lk-card:last-child [data-open]", (x) => { x.scrollIntoView(); return x.dataset.open; });
    await p.tap(".lk-card:last-child [data-open]"); await p.waitForSelector(".lk-page h1"); await p.tap("[data-a=back]"); await p.waitForSelector(".lk-domains");
    ok("返回后条件和焦点还在", await p.until((a, b) => document.querySelectorAll(".lk-card").length === a && document.activeElement.dataset.open === b, 5000, n, last));
    await p.tap('.lk-domains [data-d="discover"]'); await p.tap("[data-a=more]"); await p.tap('[data-on="ready:previewable"]'); await p.tap('[data-on="kind:style"]');
    const both = await p.evaluate(async () => (await (await fetch("/api/looks")).json()).items.filter((i) => i.kind === "style" && i.states.previewable).length); ok("多选条件叠加", await p.until((x) => document.querySelectorAll(".lk-results .lk-card").length === x, 8000, both)); await p.tap('[data-off="kind:style"]'); await wait(300); await p.all();
    const films = await p.evaluate(async () => Object.keys((await (await fetch("/api/looks")).json()).samples).length); ok("逐项撤销", await p.until((x) => document.querySelectorAll(".lk-results .lk-card").length === x, 8000, films)); await p.tap('[data-off="ready:previewable"]');
    await p.mouse.move(5, 5); await p.tap("[data-a=still]"); await wait(300); ok("停住以后都不播", (await p.$$(".lk-pic video")).length === 0);
    await p.hover('.lk-card [data-open="S056"]'); await wait(120); const early = (await p.$$(".lk-pic video")).length; await wait(600);
    ok("停一下才播，且只播一个", early === 0 && (await p.$$(".lk-pic video")).length === 1); await p.hover('.lk-card [data-open="S180"]'); await wait(700);
    ok("换一张时前一张停下", (await p.$$(".lk-pic video")).length === 1);
    await p.tap('.lk-card [data-copy="S056"]'); ok("卡片直接复制", await p.until(() => window.__copied.length === 1));
    await p.tap('.lk-card [data-fav="S056"]'); await wait(400); await p.tap('.lk-top-acts [data-d="mine"]'); ok("收藏能在我的资产里找到", await p.until(() => document.querySelector('.lk-results [data-open="S056"]'))); await p.tap('.lk-card [data-fav="S056"]');
    await p.tap('[data-l="seen"]'); ok("看过单独记", await p.until(() => document.querySelectorAll(".lk-results .lk-card").length > 0));
    for (const [q, id] of [["S002", "S002"], ["J Cut", "E010"], ["关门接开门", "E008"], ["声音先入", "E010"]]) { await p.fill("#lk-q", q); await wait(700); ok(`搜“${q}”`, (await p.$$eval(".lk-results [data-open]", (x) => x.map((y) => y.dataset.open))).includes(id)); }
    await p.fill("#lk-q", "qzxvqzxv"); ok("搜不到时给出路", await p.until(() => document.querySelector('[data-a="noq"]')));
    ok("没有报错", !p.errors.length, p.errors.join(" | ")); await p.close();
    const old = await open("#looks?plates=1"); ok("旧集锦入口仍可用", await old.until(() => document.querySelectorAll(".plate-gallery [id^=style-card]").length === 30, 15000)); await old.close();
    for (const [w, h] of [[1024, 768], [390, 844]]) { const q = await open("#looks?d=visual&l=V02", w, h); await wait(600); ok(`发现页 ${w} 宽不溢出`, await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector(".lk").scrollWidth <= document.querySelector(".lk").clientWidth + 1)); await q.close(); }
  },
  async catalog() {
    // 旧网址：原来九个去向的链接都要落到对应内容
    for (const [h, want] of [["#looks?d=visual", '[data-l="V02"]'], ["#looks?l=V01&v=ways", '[data-v="ways"][aria-pressed="true"]'], ["#looks?d=style", '.lk-dir [data-g="01"]'], ["#looks?d=sound&l=A01", '[data-l="A01"][aria-pressed="true"]'], ["#looks?d=case", '.lk-domains [data-d="front"][aria-current]'], ["#looks?d=mine&l=recent", '[data-l="recent"][aria-pressed="true"]'], ["#looks?d=style&l=X01", '.lk-libhead [data-v="works"][aria-pressed="true"]']]) {
      const q = await open(h);
      ok(`旧链接 ${h}`, await q.until((x) => document.querySelector(x) && (document.querySelector(".lk-dir") || document.querySelector(".lk-results").textContent.trim()), 6000, want) && !q.errors.length, q.errors.join("|"));
      await q.close();
    }
    const p = await open("#looks?d=craft&v=want"); await p.until(() => document.querySelector("[data-task]"));
    await p.tap('[data-a="tasks"]'); ok("12 个任务都能展开", await p.until(() => document.querySelectorAll(".lk-taskbar [data-task]").length === 12));
    await p.tap('[data-task="K01"]'); await p.until(() => document.querySelector(".lk-task"));
    ok("任务里没有默认勾选，三种画法只能选一种", await p.evaluate(() => !document.querySelector(".lk-task input:checked") && document.querySelectorAll(".lk-task input[type=radio]").length === 3));
    await p.tap(".lk-task .btn-primary"); ok("没选就提示", await p.until(() => document.querySelector(".lk-task .lk-msg").textContent));
    await p.tap('.lk-task input[value="V01-02"]'); await p.tap('.lk-task input[value="V03-03"]'); await p.tap(".lk-task .btn-primary");
    ok("只有选中的进组合", await p.until(() => { const t = document.querySelector(".lk-tray"); return !t.hidden && t.textContent.includes("钢笔淡彩") && t.textContent.includes("负空间") && !t.textContent.includes("哑光水粉"); }));
    await p.tap('.lk-domains [data-d="craft"]'); await p.tap('[data-door="pro"]'); ok("目录是 18 个领域，外加一个辅助入口", (await p.$$(".lk-dir h2")).length === 19);
    await p.tap('.lk-dir [data-l="C02"]'); await p.tap('[data-v="ways"]'); await p.until(() => document.querySelectorAll(".lk-results .lk-way").length === 14);
    await p.select('[data-facet="0"]', "固定"); await p.until(() => document.querySelectorAll(".lk-results .lk-way").length < 14); await p.select('[data-facet="1"]', "焦点");
    ok("固定机位加焦点只剩移焦", await p.until(() => { const r = [...document.querySelectorAll(".lk-results .lk-way b")]; return r.length === 1 && r[0].textContent === "移焦"; }));
    await p.tap(".lk-results [data-entry]"); await p.waitForSelector(".lk-entry h1"); await p.fill('.lk-entry [name="task"]', "山顶车站"); await p.tap(".lk-entry .btn-primary");
    ok("复制做法说明带上我的内容", await p.until(() => /【要做的】山顶车站/.test(window.__copied.at(-1) || "")));
    await p.tap("[data-a=back]"); ok("返回后条件还在", await p.until(() => document.querySelector('[data-facet="1"]')?.value === "焦点" && document.querySelectorAll(".lk-results .lk-way").length === 1));
    await p.tap('[data-l="C01"]'); ok("换库清掉旧条件", await p.until(() => /l=C01/.test(location.hash) && !/f=/.test(location.hash)));
    await p.fill("#lk-q", "银尖细描"); ok("旧插画名说明只留检索", await p.until(() => document.querySelector(".lk-hits").textContent.includes("只保留检索")));
    await p.fill("#lk-q", ""); await p.tap('.lk-domains [data-d="discover"]'); await p.tap('[data-a="more"]'); await p.until(() => document.querySelector('[data-mark="license:commercial"]')); await p.tap('[data-mark="license:commercial"]');
    ok("可商用筛选说明有多少条没标注", await p.until(() => /条没有标注/.test(document.querySelector(".lk-count").textContent)));
    ok("没有报错", !p.errors.length, p.errors.join(" | ")); await p.close();
    for (const [w, h] of [[1024, 768], [390, 844]]) for (const x of ["#looks?k=K02", "#looks?d=craft", "#looks?l=C06&v=ways", "#looks?entry=D01-01"]) {
      const q = await open(x, w, h); await wait(500);
      ok(`${x} ${w} 宽不溢出`, await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await q.close();
    }
  },
  // S36 + 新版扁平画廊：F01 九维交叉筛选、12/41 分类、领域 09/18、词条与组合应用
  async atlas() {
    const p = await open("#looks?field=01", 1440, 900, "v2"), shown = (s) => p.$$eval(s, (n) => n.length);
    const call = (u, b) => p.evaluate(async (x, y) => { const r = await fetch(x, y ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(y) } : {}); return r.json(); }, u, b);
    const all = await call("/api/looks/atlas", {}), id = (n) => all.terms.find((t) => t.name === n).id;
    // 1. F01 九大独立维度按钮与交叉筛选（同维 OR / 跨维 AND）
    await p.waitForSelector('.lk-filter-bar [data-pop="dim:school"]');
    ok("F01 九大独立维度按钮全部就绪", (await shown('.lk-filter-bar [data-pop^="dim:"]')) === 9);
    await p.tap('[data-pop="dim:school"]');
    await p.waitForSelector('[data-pop-portal] .lk-pop-opt');
    const cInit = await p.$eval(".lk-card", () => document.querySelectorAll(".lk-card").length || 0);
    const firstSchoolVal = await p.$eval("[data-pop-portal] .lk-pop-opt", (b) => b.dataset.dimval);
    await p.tap(`[data-pop-portal] [data-dimval="${firstSchoolVal.replace(/"/g, '\\"')}"]`);
    await p.until(() => /dims=/.test(location.hash) && !document.querySelector(".lk-active-bar").hidden, 5000);
    const cOne = await shown(".lk-card");
    ok("F01 单维选中写入网址并出现已选条件条", cOne > 0 && /dims=/.test(await p.evaluate(() => location.hash)), `init=${cInit} one=${cOne}`);
    const hasSecondSchool = await p.$$eval("[data-pop-portal] .lk-pop-opt", (els) => els.length > 1 ? els[1].dataset.dimval : "");
    if (hasSecondSchool) {
      await p.tap(`[data-pop-portal] [data-dimval="${hasSecondSchool.replace(/"/g, '\\"')}"]`);
      await wait(150);
      const cOr = await shown(".lk-card");
      ok("F01 同维多选 OR 数量不减", cOr >= cOne, `one=${cOne} or=${cOr}`);
    }
    await p.tap(".lk-active-bar [data-a=clear]");
    await p.until(() => document.querySelector(".lk-active-bar").hidden, 5000);
    // 2. F01 12 大类 / 41 小类分类面板
    await p.tap('[data-pop="cat"]');
    await p.waitForSelector("[data-pop-portal] .lk-pop-cathead");
    ok("F01 分类面板含 12 大类 41 小类", (await shown("[data-pop-portal] .lk-pop-cathead")) === 12 && (await shown("[data-pop-portal] .lk-pop-catsub")) === 41);
    await p.tap('[data-pop="cat"]');
    // 3. F01 词条视图：验证 408 条活词条全部可达及词条页详情
    await p.tap('[data-fview="terms"]');
    await p.until(() => document.querySelectorAll("[data-term]").length >= 36, 6000);
    await p.all();
    ok("F01 词条视图正常渲染全部活词条", (await shown("[data-term]")) >= 400, String(await shown("[data-term]")));
    await p.tap('[data-pop="cat"]');
    await p.waitForSelector('[data-pop-portal] [data-picksub="D02"]');
    await p.tap('[data-pop-portal] [data-picksub="D02"]');
    await p.until(() => /sub=D02/.test(location.hash) && document.querySelectorAll("[data-term]").length > 0, 5000);
    await p.tap(`[data-term="${id("清线风格")}"]`);
    await p.waitForSelector(".at-signs");
    ok("词条页有特征、易混和来源", await p.evaluate(() => document.querySelectorAll(".at-signs li").length >= 3 && /黑色漫画/.test(document.querySelector(".lk-facts").textContent) && document.querySelectorAll(".at-src a").length >= 2));
    await p.tap("[data-a=back]");
    ok("返回后仍在 F01 词条视图且保留小类", await p.until(() => /field=01/.test(location.hash) && /sub=D02/.test(location.hash), 6000));
    await p.goto(`${base}/#looks?term=${id("航拍摄影")}`);
    ok("移走的词说明去了哪，不给应用", await p.until(() => /摄影与镜头语言/.test(document.querySelector(".at-page")?.textContent || "") && !document.querySelector("[data-a=use]")));
    await p.goto(`${base}/#looks`); await p.waitForSelector("#lk-q");
    // 从带筛选子页跳回裸 #looks 时先切回「全部」清空领域/小类筛选，确保命中全局别名搜索
    await p.tap('.lk-field-tab[data-field=""]'); await wait(150);
    await p.fill("#lk-q", "clear line");
    ok("别名搜得到", await p.until((x) => document.querySelector(`.lk-hits [data-term="${x}"]`), 6000, id("清线风格")));
    // 组合：换一项、去一项、应用到作品，再撤销
    const pid = (await call("/api/projects")).projects.find((x) => !x.archived).projectId, state = () => call(`/api/projects/${pid}/look/state`, {}), before = JSON.stringify((await state()).selection);
    await p.goto(`${base}/#looks?combo=CB01`); await p.waitForSelector(".at-parts select"); const parts = await shown(".at-parts li");
    const at = await p.$$eval(".at-parts label > span", (n) => n.findIndex((x) => /媒介/.test(x.textContent)));
    // 动态选取「媒介」下拉中不同于当前值的首个有效词，避免词条考据调整维度导致夹具失效
    const swap = await p.$eval(`.at-parts [data-n="${at}"]`, (sel) => {
      const opt = [...sel.options].find((o) => o.value && o.value !== sel.value);
      return opt ? { id: opt.value, name: opt.textContent.trim() } : null;
    });
    await p.select(`.at-parts [data-n="${at}"]`, swap.id); ok("换掉一项后说明画面已经不同", await p.until(() => /不一样了/.test(document.querySelector(".at-note").textContent)));
    await p.tap(".at-parts [data-cut]"); ok("能去掉一项，焦点还在列表里", (await shown(".at-parts li")) === parts - 1 && await p.evaluate(() => Boolean(document.activeElement.closest(".at-parts"))));
    await p.tap(".at-page [data-a=use]"); await p.waitForSelector("#lk-pid"); await p.select("#lk-pid", pid);
    ok("Agent 收到换过的那一项，没有冲突", await p.until((nm) => document.querySelector("#lk-raw pre").textContent.includes(nm) && !document.querySelector('.lk-apply [data-a="go"]').disabled, 6000, swap.name));
    await p.tap('.lk-apply [data-a="go"]'); await wait(1500);
    const now2 = await state(); ok("真的写进作品", JSON.stringify(now2.selection).includes(swap.id), JSON.stringify(now2).slice(0, 200));
    await call(`/api/projects/${pid}/look/undo`, { baseRevision: now2.revision });
    ok("能撤销回原样", JSON.stringify((await state()).selection) === before);
    // M2 多领域：转场（09）与选题脚本叙事（18）
    await p.goto(`${base}/#looks?field=09`);
    await p.waitForSelector('.lk-filter-bar [data-pop="cat"]');
    await p.tap('[data-pop="cat"]');
    await p.waitForSelector("[data-pop-portal] .lk-pop-cathead");
    ok("领域 09 转场 6 大类 16 小类", (await shown("[data-pop-portal] .lk-pop-cathead")) === 6 && (await shown("[data-pop-portal] .lk-pop-catsub")) === 16);
    await p.tap('[data-pop="cat"]');
    await p.tap('[data-fview="terms"]');
    await p.until(() => document.querySelectorAll("[data-term]").length >= 16, 6000);
    await p.all();
    const total09 = await shown("[data-term]");
    await p.tap('.lk-filter-bar [data-pop^="dim:"]');
    await p.waitForSelector("[data-pop-portal] .lk-pop-opt");
    const dim09 = await p.$eval("[data-pop-portal] .lk-pop-opt", (n) => n.dataset.dimval);
    await p.tap(`[data-pop-portal] [data-dimval="${dim09.replace(/"/g, '\\"')}"]`);
    ok("领域 09 按维度筛有效", await p.until((tot) => { const n = document.querySelectorAll("[data-term]").length; return n > 0 && n < tot; }, 8000, total09));
    await p.tap(".lk-active-bar [data-a=clear]");
    await p.until(() => document.querySelector(".lk-active-bar").hidden, 5000);
    await p.all();
    ok("领域 09 清空维度恢复全部", (await shown("[data-term]")) === total09, `${await shown("[data-term]")} vs ${total09}`);
    const t09 = await p.$eval("[data-term]", (n) => n.dataset.term);
    await p.tap(`[data-term="${t09}"]`); await p.waitForSelector(".at-signs");
    ok("领域 09 锚点词页展示特征与维度提示词", await p.evaluate(() => document.querySelectorAll(".at-signs li").length >= 3 && document.querySelectorAll(".at-dims li").length >= 1 && Boolean(document.querySelector(".at-prompt"))));
    await p.tap("[data-a=back]"); ok("从领域 09 词条页返回仍在领域 09", await p.until(() => /field=09/.test(location.hash), 8000));
    await p.goto(`${base}/#looks?field=18`);
    await p.waitForSelector('.lk-filter-bar [data-pop="cat"]');
    await p.tap('[data-pop="cat"]');
    await p.waitForSelector("[data-pop-portal] .lk-pop-cathead");
    ok("领域 18 叙事 6 大类 14 小类", (await shown("[data-pop-portal] .lk-pop-cathead")) === 6 && (await shown("[data-pop-portal] .lk-pop-catsub")) === 14);
    await p.tap('[data-pop-portal] [data-picksub="A01"]');
    await p.tap('[data-fview="terms"]');
    await p.until(() => document.querySelectorAll("[data-term]").length > 0, 6000);
    const t18 = await p.$eval("[data-term]", (n) => n.dataset.term);
    await p.tap(`[data-term="${t18}"]`); await p.waitForSelector(".at-signs");
    ok("领域 18 锚点词页正常渲染", await p.evaluate(() => document.querySelectorAll(".at-signs li").length >= 3 && document.querySelectorAll(".at-dims li").length >= 1));
    ok("没有报错", !p.errors.length, p.errors.join(" | ")); await p.close();
    for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) for (const x of ["", "field=01", "field=01&fview=terms", "field=09", "field=18", `term=${id("清线风格")}`, "combo=CB01"]) {
      const q = await open(x ? `#looks?${x}` : "#looks", w, h, "v2"); await wait(500);
      ok(`${x || "home"} ${w} 宽不溢出`, await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector(".lk").scrollWidth <= document.querySelector(".lk").clientWidth + 1)); await q.close();
    }
  },
  // 说不清喜欢什么：一直都不对、换一组、撤回，最后只选留白
  async see() {
    const p = await open("#looks?d=craft&v=want"), out = arg("shots");
    const shot = async (n) => { if (out) await p.screenshot({ path: `${out}/${n}.png`, fullPage: true }); };
    const ids = () => p.$$eval(".lk-see-row [data-id]", (n) => n.map((x) => x.dataset.id));
    const picked = () => p.$$eval('.lk-want [data-drop^="pick"]', (n) => n.map((x) => x.dataset.drop).join());
    const says = () => p.$$eval(".lk-see-text p", (n) => n.map((x) => x.textContent));
    const wrote = []; p.on("request", (r) => { if (r.method() !== "POST" || /"do":"(rank|page)"/.test(r.postData() || "")) return; const a = r.url().split("/").pop(); if (!["see", "preview", "alike", "same", "suit", "entries", "entry", "prompt", "recommend"].includes(a)) wrote.push(`${a} ${(r.postData() || "").slice(0, 60)}`); });
    await p.until(() => document.querySelector("[data-a=see]")); await p.tap("[data-a=see]"); await p.waitForSelector(".lk-see-row section");
    const first = await ids();
    ok("首轮三张，同一题目", first.length === 3 && /同一个「小车站」/.test(await p.val(".lk-see-why"))); await wait(500); await shot("30-看图选择");
    const all = [...first];
    for (let n = 0; n < 3; n++) { await p.tap('[data-a="none"]'); all.push(...await ids()); }
    ok("连点都不对，每次都换新的", new Set(all).size === 12, all.join());
    ok("都不对不会替我选颜色或别的", (await picked()) === "");
    await p.tap('[data-a="more"]'); const four = await ids(); await p.tap('[data-a="undo"]'); const now = await ids();
    ok("撤回后回到上一组", now.join() === all.slice(-3).join() && four.join() !== now.join());
    await p.tap('[data-only="space"]'); await wait(300);
    ok("只比留白：三张各是一种留白", (await p.$$eval(".lk-see-text b", (n) => n.map((x) => x.textContent))).sort().join() === ["大片留白", "留一点空", "画面排满"].sort().join()); await shot("31-只比留白");
    await p.tap('.lk-see-text [data-want="space:open"]'); ok("只有留白被选上", (await picked()) === "pick:space:open");
    await p.tap('[data-a="done"]'); await p.tap(".lk-see-row [data-like]"); await wait(200);
    ok("说更像这个，只给建议，不自动选上", (await p.$$(".lk-hint")).length >= 3 && (await picked()) === "pick:space:open");
    ok("每张都写明变了哪一处", (await says()).every((t) => /变了/.test(t)), (await says()).join("|")); await shot("32-更像这个");
    await p.reload(); await p.waitForSelector(".lk-want"); ok("刷新后已选还在", (await picked()) === "pick:space:open");
    await p.tap("[data-part]"); await p.tap(".lk-parts [data-ban]"); ok("能只标一处不要", (await p.$$('.lk-want [data-drop^="ban"]')).length === 1); await p.tap('.lk-want [data-drop^="ban"]');
    await p.tap('.lk-want [data-a="copy"]'); const text = await p.evaluate(() => window.__copied.at(-1));
    ok("复制的只有留白，没有颜色", /留出大片空白/.test(text) && !/颜色|冷色|暖色|线条/.test(text), text);
    await p.tap('.lk-want [data-a="use"]'); await p.until(() => /留白：大片留白/.test(document.querySelector("#lk-diff")?.textContent || ""));
    const raw = await p.val("#lk-raw pre"); ok("带到作品里的也只有留白", raw.match(/SEE-/g)?.length === 1, raw.slice(0, 200)); await p.keyboard.press("Escape");
    ok("没有写进长期记录", !wrote.length, wrote.join(" | "));
    const f = await p.$('[name="photo"]'); await f.uploadFile(fileURLToPath(new URL("../library/samples/S002/poster.jpg", import.meta.url)));
    ok("放参考图时说明不能以图搜图", await p.until(() => /不能以图搜图/.test(document.querySelector(".lk-photo").textContent) && document.querySelector(".lk-photo img")));
    ok("没有自动入库，也没有假的相似推荐", !wrote.length && !(await p.evaluate(() => /相似|像这张/.test(document.querySelector(".lk-photo").parentElement.textContent.replace(/不能以图搜图/g, "")))));
    await p.goto(`${base}/#looks`); await p.waitForSelector(".lk-domains"); await p.goto(`${base}/#looks?see=1`); await p.waitForSelector(".lk-photo"); ok("离开再回来，参考图没有留下", !(await p.$(".lk-photo img")));
    await p.tap('[data-medium="motion"]');
    ok("动态也能选，三支一起放", await p.until(() => document.querySelectorAll(".lk-stage iframe").length === 3 && [...document.querySelectorAll(".lk-frame-note")].every((n) => n.hidden), 15000)); await wait(800); await shot("33-动态");
    ok("没有报错", !p.errors.length, p.errors.join("|")); await p.close();
    for (const w of [1024, 390]) {
      const q = await open("#looks?see=1", w, 844); await wait(500);
      ok(`看图选择 ${w} 宽不溢出`, await q.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
      if (out) await q.screenshot({ path: `${out}/34-看图选择-${w}.png`, fullPage: true });
      await q.close();
    }
  },
  // 同一句话换三种风格：切竖屏、取消、再来一次，迟到的旧画面不能盖住新的
  async compare() {
    const p = await open("#looks?compare=S002,S222,S180"), out = arg("shots"), url = () => p.$$eval(".lk-stage iframe:last-of-type", (n) => n.map((x) => decodeURIComponent(x.src))), count = () => p.$$eval(".lk-stage iframe", (n) => n.length);
    const done = () => p.until(() => document.querySelectorAll(".lk-stage iframe").length === 3 && [...document.querySelectorAll(".lk-frame-note")].every((n) => n.hidden) && document.querySelector("[data-a=cancel]").hidden, 15000);
    const slow = { on: false, held: [] };
    await p.waitForSelector(".lk-locks"); ok("三支都载入", await done());
    ok("列出哪里一样、哪里不一样", await p.until(() => document.querySelectorAll(".lk-alike tbody tr").length >= 4 && /AI 看图标注/.test(document.querySelector(".lk-alikebox").textContent)), await p.val(".lk-alikebox"));
    await p.click(".lk-alike [data-want]"); ok("可以只要其中一处", await p.until(() => /借用/.test(document.querySelector(".lk-tray").textContent)));
    await p.select('[data-c="test"]', "own"); await p.type('[name="own"]', "雨停之前，先别急着走");
    ok("写了还没换，说明下面是上一版", /还没换上/.test(await p.val(".lk-now")));
    await p.tap(".lk-own .btn"); ok("换上自己的话", await done() && (await url()).every((u) => /雨停之前/.test(u)), (await url()).join("\n"));
    ok("画幅、时长、文案三支一致", new Set((await url()).map((u) => { const q = new URL(u).searchParams; return [q.get("aspect"), q.get("duration"), q.get("test")].join(); })).size === 1);
    ok("填不了的字照实说", await p.$$eval("[data-fit]", (n) => n.every((x) => !/undefined/.test(x.textContent))));
    await p.tap('.lk-transport [data-a="play"]').catch(() => {}); await p.evaluate(() => { const r = document.querySelector(".lk-transport input"); r.value = 5; r.dispatchEvent(new Event("input", { bubbles: true })); }); await wait(500);
    const looks = []; for (const n of [0, 1, 2]) looks.push(await (await p.$(`.lk-stage[data-s="${n}"]`)).screenshot({ encoding: "base64" }));
    const gap = await p.evaluate(async (list) => { const px = await Promise.all(list.map((b) => new Promise((r) => { const i = new Image(); i.onload = () => { const c = Object.assign(document.createElement("canvas"), { width: 64, height: 36 }), g = c.getContext("2d"); g.drawImage(i, 0, 0, 64, 36); r(g.getImageData(0, 0, 64, 36).data); }; i.src = `data:image/png;base64,${b}`; }))); const d = (a, b) => a.reduce((n, x, i) => n + Math.abs(x - b[i]), 0) / a.length; return [d(px[0], px[1]), d(px[1], px[2]), d(px[0], px[2])]; }, looks);
    ok("三种风格画面确实不同", gap.every((x) => x > 8), gap.map((x) => x.toFixed(1)).join()); if (out) await p.screenshot({ path: `${out}/35-同一句话.png`, fullPage: true });
    // 让画面来得慢，趁没装好取消
    await p.setRequestInterception(true);
    p.on("request", (r) => { if (slow.on && r.url().includes("/looks/stage/")) slow.held.push(r); else r.continue().catch(() => {}); });
    slow.on = true; const before = await url();
    await p.select('[data-c="aspect"]', "9:16"); await wait(300); ok("换的时候旧画面还在", (await count()) === 6 && /还是上一版/.test(await p.val(".lk-now")));
    await p.tap('[data-a="cancel"]'); const late = slow.held.splice(0); ok("取消后留着横屏，选项也退回", (await count()) === 3 && (await url()).join() === before.join() && (await p.$eval('[data-c="aspect"]', (n) => n.value)) === "16:9");
    // 旧请求还没回来就再试一次，新的先到，旧的后到
    slow.on = false; await p.select('[data-c="aspect"]', "9:16"); ok("再来一次，换成竖屏", await done() && (await url()).every((u) => /aspect=9:16/.test(u)));
    const good = await url(); await Promise.all(late.map((r) => r.continue().catch(() => {}))); await wait(700);
    ok("迟到的旧画面没有盖住新的", (await url()).join() === good.join() && (await count()) === 3); ok("竖屏还是自己的话", good.every((u) => /雨停之前/.test(u))); if (out) await p.screenshot({ path: `${out}/36-竖屏.png`, fullPage: true });
    // 有一支没装成：留着上一版，并说明现在不能直接比
    slow.on = true; await p.select('[data-c="duration"]', "6"); await wait(200); const [bad, ...rest] = slow.held.splice(0); slow.on = false;
    await Promise.all(rest.map((r) => r.continue())); await bad.respond({ status: 200, contentType: "text/html", body: '<script>parent.postMessage({avs:"error",message:"测试用的失败"},"*")</script>' });
    ok("有一支没换成会说明，不当成同一段内容", await p.until(() => /有一支没换成/.test(document.querySelector(".lk-now").textContent)) && /还是上一版/.test(await p.$$eval(".lk-frame-note", (n) => n.map((x) => x.textContent).join())));
    ok("没有报错", !p.errors.length, p.errors.join("|")); await p.close();
  },
  // 剪点与声音桥：看得见切点和音轨先后，任何时候只有一路声音
  async cuts() {
    const p = await open("#looks?id=N283"), out = arg("shots"), loud = () => p.$$eval("video,audio", (n) => n.filter((x) => !x.muted && !x.paused).length);
    await p.waitForSelector(".lk-cuts"); await p.until(() => [...document.querySelectorAll(".lk-cuts video")].every((v) => v.readyState >= 3));
    ok("两种剪法并排，默认没有声音", (await p.$$(".lk-cuts-films figure:not([hidden])")).length === 2 && (await loud()) === 0);
    const line = await p.$$eval(".lk-lines b", (n) => n.map((x) => parseFloat(x.style.left).toFixed(1)).join()); ok("两条切线在各自的切点", line === [160 / 4.5, 225 / 4.5].map((x) => x.toFixed(1)).join(), line);
    await p.tap('[data-hear="0"]'); await wait(400); const one = await loud(); await p.tap('[data-hear="1"]'); await wait(400);
    ok("换着听，始终只有一路", one === 1 && (await loud()) === 1 && (await p.$$eval('[data-hear][aria-pressed="true"]', (n) => n.length)) === 1);
    const gap = await p.$$eval(".lk-cuts video", (n) => Math.abs(n[0].currentTime - n[1].currentTime)); ok("两段走在一起", gap < 0.09, String(gap));
    await p.tap('[data-hear="1"]'); ok("再点一下就静音", (await loud()) === 0);
    await p.tap('[data-c="slow"]'); await wait(900);
    const slow = await p.$$eval(".lk-cuts video", (n) => n.map((v) => [v.playbackRate, v.currentTime])); ok("慢放时两段各自对准切点", slow.every(([r]) => r === 0.25) && Math.abs((slow[0][1] - 1.6) - (slow[1][1] - 2.25)) < 0.09, JSON.stringify(slow));
    ok("慢放完停在各自切的那一帧", await p.until(() => { const v = [...document.querySelectorAll(".lk-cuts video")]; return v.every((x) => x.paused && !x.seeking) && Math.abs(v[0].currentTime - 1.6) < 0.05 && Math.abs(v[1].currentTime - 2.25) < 0.05; }, 9000)); await wait(200);
    if (out) await (await p.$(".lk-media")).screenshot({ path: `${out}/37-剪点.png` });
    await p.goto(`${base}/#looks?id=N284`); await p.until(() => document.querySelectorAll(".lk-cuts-rows li").length === 3);
    ok("画面一样就只放一个画面", (await p.$$(".lk-cuts-films figure:not([hidden])")).length === 1);
    const lanes = await p.$$eval(".lk-lanes", (n) => n.map((x) => x.getAttribute("aria-label"))); ok("音轨写明声音比画面早或晚", /鸟叫从 1.7/.test(lanes[1]) && /炉火从 0 到 4.6/.test(lanes[2]), lanes.join("|"));
    for (const n of [0, 1, 2]) { await p.tap(`[data-hear="${n}"]`); await wait(300); ok(`听第 ${n + 1} 种，只有一路声音`, (await loud()) === 1); }
    if (out) await (await p.$(".lk-media")).screenshot({ path: `${out}/38-声音桥.png` });
    await p.goto(`${base}/#looks`); await wait(300); await p.until(() => !document.querySelector(".lk-page")); ok("离开就停", (await loud()) === 0, String(await loud())); ok("没有报错", !p.errors.length, p.errors.join("|")); await p.close();
    const q = await open("#looks?id=N283", 390, 844); await q.waitForSelector(".lk-cuts"); await wait(500);
    ok("窄屏不溢出", await q.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)); if (out) await q.screenshot({ path: `${out}/39-剪点-390.png`, fullPage: true }); await q.close();
  },
  async touch() {
    const q = await open("#looks?l=V02&ready=previewable", 390, 844);
    await q.emulate({ viewport: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, userAgent: await browser.userAgent() }); await q.reload(); await q.waitForSelector(".lk-card");
    const sees = await q.$eval(".lk-card .lk-card-acts", (n) => { const r = n.getBoundingClientRect(), c = getComputedStyle(n); return c.visibility !== "hidden" && Number(c.opacity) > 0.9 && [...n.children].every((b) => b.getBoundingClientRect().height >= 30) && r.width > 0; });
    ok("触屏上不用悬停就看得到操作", sees);
    const id = await q.$eval(".lk-card [data-copy]", (n) => n.dataset.copy);
    await (await q.$(".lk-card [data-copy]")).tap(); ok("触屏能复制", await q.until(() => window.__copied.length === 1));
    await (await q.$(".lk-card [data-fav]")).tap(); ok("触屏能收藏", await q.until(() => document.querySelector(".lk-card [data-fav]").getAttribute("aria-pressed") === "true")); await (await q.$(".lk-card [data-fav]")).tap(); await wait(200);
    ok("触屏上画面自己会动", await q.until(() => document.querySelector(".lk-pic video"))); await q.evaluate(() => document.querySelector("[data-a=still]").click()); await q.until(() => document.querySelector(".lk-card [data-peek]")); await (await q.$(".lk-card [data-peek]")).tap(); ok("停住以后，触屏能单独播一个", await q.until(() => document.querySelector(".lk-pic video")));
    await (await q.$(".lk-card-main")).tap(); await q.waitForSelector(".lk-page h1"); await q.goBack(); await q.waitForSelector(".lk-card");
    ok("触屏返回后条件和位置还在", await q.until((x) => /l=V02/.test(location.hash) && /ready=previewable/.test(location.hash) && document.activeElement?.dataset.open === x, 5000, id));
    await q.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error("不许")); }); await (await q.$(".lk-card [data-copy]")).tap();
    ok("复制失败时给出选中的文字", await q.until(() => { const t = document.querySelector(".lk-copy"); return t && t.value.length > 50 && t.selectionEnd === t.value.length; }));
    ok("没有报错", !q.errors.length, q.errors.join("|")); await q.close();
    const p = await open("#looks"); await p.fill(".lk-ask input", "杂志感政策动画，不翻页，要有薄荷味"); await p.tap(".lk-ask button");
    ok("没听懂的话照原样显示", await p.until(() => /没把握听懂.*要有薄荷味/.test(document.querySelector(".lk-heard")?.textContent || "")), await p.evaluate(() => document.querySelector(".lk-heard")?.textContent)); await p.close();
  },
  async taste() {
    const shots = arg("shots"), post = (b) => fetch(`${base}/api/looks/taste`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());
    const first = (p, n = 30) => p.$$eval(".lk-card [data-open]", (x, m) => x.slice(0, m).map((y) => y.dataset.open), n);
    await post({ do: "clear", confirm: true }); await post({ do: "switch", on: true });
    const p = await open("#looks"); await p.until(() => document.querySelectorAll(".lk-card").length >= 36); await p.all(); const basic = await first(p, 600); ok("没记喜好时是基础排序", !(await p.$(".lk-lean")));
    const fav = basic[7]; await p.tap(`[data-fav="${fav}"]`); await p.until(async (x) => (await (await fetch("/api/looks")).json()).user.favorites.includes(x), 8000, fav); const saved = await p.evaluate(async () => (await (await fetch("/api/looks")).json()).user.favorites.join());
    await p.goto(`${base}/#looks?see=1`); await p.waitForSelector("[data-part]"); await p.tap("[data-part]"); await p.tap(".lk-parts [data-want]"); await p.tap('[data-a="always"]');
    ok("看图选的，要点了才会记", await p.until(() => document.querySelector("#ta-keep [name=row]:checked")) && (await post({ do: "page" })).items.length === 0); await p.tap("#ta-keep .btn-primary"); await p.until(() => !document.querySelector("#ta-keep"));
    await p.goto(`${base}/#looks?d=mine&l=taste`); ok("我的审美里看得到为什么有这条", await p.until(() => /看图选择时记的/.test(document.querySelector(".ta-list")?.textContent || "")));
    await p.tap(".ta-list [data-drop]"); ok("能单独去掉一条", await p.until(() => !document.querySelector(".ta-list")));
    await p.select('.ta-add [name="what"]', "image-hue:warm"); await p.tap(".ta-add .btn"); ok("自己写一条：喜欢偏暖", await p.until(() => /喜欢.*偏暖/.test(document.querySelector(".ta-list")?.textContent || "")));
    const pid = (await post({ do: "page" })).projects[0]; await p.select('.ta-add [name="what"]', "image-hue:cool"); await p.select('.ta-add [name="where"]', `project:${pid.id}`); await p.tap(".ta-add .btn");
    ok("和作品里的相反时，写明先按哪条", await p.until((t) => document.querySelectorAll(".ta-list li").length === 2 && document.querySelector(".ta-list").textContent.includes(`「${t}」里不按这条，那里记的是色调：偏冷`), 8000, pid.title)); if (shots) await p.screenshot({ path: `${shots}/40-我的审美.png` });
    const score = (b) => post({ do: "rank", ...b }).then((r) => r.scores), hues = await score({}), cold = await score({ projectId: pid.id });
    await p.tap('[data-d="discover"]'); await p.until(() => document.querySelector(".lk-lean")); const liked = await first(p, 20); ok("逛的时候，偏暖的排在前面，并写明原因", liked.every((i) => hues[i] === 1) && /按你的喜好排：色调：偏暖/.test(await p.val(".lk-lean")), liked.join()); if (shots) await p.screenshot({ path: `${shots}/41-按喜好排.png` });
    const q = await open(`#looks?pick=1&pid=${pid.id}`); await q.until(() => document.querySelector(".lk-lean")); await q.all(); const here = await first(q, 600), n = here.filter((i) => cold[i] === 1).length; ok("在这部作品里，偏冷的一个不漏排在最前", n > 0 && n < here.length && here.slice(0, n).every((i) => cold[i] === 1) && /偏冷/.test(await q.val(".lk-lean")), `${n} 个偏冷：${here.slice(0, n + 4).join()}`); await q.close();
    await p.fill("#lk-q", "水墨"); await p.until(() => /q=/.test(location.hash) && !document.querySelector(".lk-lean")); ok("搜索听搜索的，不按喜好重排", !(await p.$(".lk-lean"))); await p.fill("#lk-q", ""); await p.until(() => document.querySelector(".lk-lean"));
    await p.tap('.lk-lean [data-a="taste"]'); await p.until(() => document.querySelector("[name=on]")); await p.tap("[name=on]"); await p.until(() => /现在是基础排序/.test(document.querySelector(".ta").textContent)); await p.tap('[data-d="discover"]'); await p.until(() => document.querySelectorAll(".lk-card").length >= 36); await p.all();
    ok("关掉以后，顺序和一开始完全一样", (await first(p, 600)).join() === basic.join() && !(await p.$(".lk-lean")));
    ok("收藏还在", (await p.evaluate(async () => (await (await fetch("/api/looks")).json()).user.favorites.join())) === saved);
    await p.goto(`${base}/#looks?d=mine&l=taste`); await p.until(() => document.querySelector('[data-a="clear"]')); await p.tap('[data-a="clear"]'); await p.until(() => document.querySelector("#modal-backdrop [data-yes]")); await p.tap("#modal-backdrop [data-yes]");
    ok("能清空全部，收藏不动", await p.until(() => !document.querySelector(".ta-list")) && (await p.evaluate(async () => (await (await fetch("/api/looks")).json()).user.favorites.join())) === saved); await post({ do: "switch", on: true }); await p.tap('[data-d="mine"]'); await p.evaluate((i) => fetch("/api/looks/favorite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: i, on: false }) }), fav);
    ok("没有报错", !p.errors.length, p.errors.join("|")); await p.close();
    const m = await open("#looks?d=mine&l=taste", 390, 844); await m.until(() => document.querySelector(".ta")); ok("390 宽不溢出", await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await m.close();
  },
  /** S35 放映室 + 新版纯白画廊核心交互：并发播放、返回定位、更多菜单、密度切换、D 键暗房、快速预览、saveFilter/dropFilter。 */
  async room() {
    const p = await open("#looks?d=craft&v=see", 1440, 900, "v2"), playing = () => p.$$eval("video", (r) => r.filter((x) => !x.paused).length), top = () => p.evaluate(() => Math.round(Math.max(0, ...[...document.querySelectorAll("*")].map((x) => x.scrollTop))));
    await p.until(() => document.querySelectorAll(".lk-card").length >= 27); let max = 0; await p.mouse.move(800, 500);
    for (let i = 0; i < 8; i++) { await p.mouse.wheel({ deltaY: 700 }); await wait(350); max = Math.max(max, await playing()); }
    ok("画面自己动起来，同时不超过 6 个", max > 0 && max <= 6, String(max)); ok("往下看会接着放", (await p.$$(".lk-card")).length > 27);
    const y = await top(), id = await p.evaluate(() => { const c = [...document.querySelectorAll("[data-open]")].find((x) => { const r = x.getBoundingClientRect(); return r.top > 100 && r.bottom < 850; }); c.click(); return c.dataset.open; });
    await p.waitForSelector(".lk2-page h1"); await p.goBack(); await p.until(() => document.querySelectorAll(".lk-card").length >= 27); await wait(500); ok("从详情返回，停在原来的位置", Math.abs((await top()) - y) < 150, `${id} ${y} → ${await top()}`);
    await p.mouse.move(5, 5); await p.tap("[data-a=still]"); await wait(400); ok("能全部停住", (await playing()) === 0); await p.tap("[data-a=still]");
    await p.tap("[data-feel]"); ok("按看到的样子筛", await p.until(() => /f=/.test(location.hash) && document.querySelector('.lk-feel [aria-pressed="true"]')), await p.evaluate(() => location.hash));
    // 新版 IA：通过「更多▾」菜单进入「我想要的效果」
    await p.tap('[data-pop="more-nav"]');
    await p.waitForSelector('[data-pop-portal] [data-a="want"]');
    await p.tap('[data-pop-portal] [data-a="want"]');
    await p.until(() => document.querySelector("[data-w]"));
    await p.tap('[data-w="join"]');
    ok("按想要的效果找，先看画面再看做法", await p.until(() => document.querySelectorAll(".lk-want-wall .lk-card").length > 3 && document.querySelectorAll(".lk-ways .lk-way").length > 1));
    // 新开独立页面验证主画廊：避免继承上一页 want=join 内存状态
    const g = await open("#looks", 1440, 900, "v2");
    await g.until(() => document.querySelectorAll(".lk-card").length >= 36);
    const initCols = await g.$eval(".lk-masonry", (el) => Number(el.dataset.cols));
    const initLbl = await g.$eval(".lk-dens-val", (el) => el.textContent.trim());
    ok("顶栏密度读数与实际列数一致", initLbl === `${initCols} 列`, `${initLbl} vs ${initCols}`);
    await g.tap('[data-dens="1"]'); await wait(200);
    const nextCols = await g.$eval(".lk-masonry", (el) => Number(el.dataset.cols));
    const nextCount = await g.$$eval(".lk-card", (els) => els.length);
    ok("切换密度后列数递增且补齐整数倍", nextCols === initCols + 1 && nextCount % nextCols === 0, `cols=${nextCols} count=${nextCount}`);
    await g.evaluate(() => localStorage.removeItem("avs.looks.cols"));
    // D 键暗房左右同步（等待 260ms 过渡完成）
    await g.keyboard.press("d");
    const darkOk = await g.until(() => document.documentElement.dataset.studioMode === "darkroom" && getComputedStyle(document.querySelector(".sidebar")).backgroundColor === "rgb(23, 23, 25)" && getComputedStyle(document.body).backgroundColor === "rgb(17, 17, 19)", 2000);
    const darkInfo = await g.evaluate(() => ({ mode: document.documentElement.dataset.studioMode, sidebar: getComputedStyle(document.querySelector(".sidebar")).backgroundColor, body: getComputedStyle(document.body).backgroundColor }));
    ok("D 键暗房左右同步暗化", darkOk, JSON.stringify(darkInfo));
    await g.keyboard.press("d");
    const lightOk = await g.until(() => document.documentElement.dataset.studioMode !== "darkroom" && getComputedStyle(document.body).backgroundColor === "rgb(255, 255, 255)", 2000);
    ok("再按 D 切回纯白画廊", lightOk);
    // 快速预览 Esc / ← / →
    await g.tap(".lk-card [data-preview]");
    await g.waitForSelector(".lk-qp .lk-qp-hint");
    const h1 = await g.$eval(".lk-qp-hint", (el) => el.textContent);
    await g.keyboard.press("ArrowRight"); await wait(200);
    const h2 = await g.$eval(".lk-qp-hint", (el) => el.textContent);
    await g.keyboard.press("ArrowLeft"); await wait(200);
    const h3 = await g.$eval(".lk-qp-hint", (el) => el.textContent);
    await g.keyboard.press("Escape"); await wait(200);
    ok("快速预览支持 →/← 切换与 Esc 关闭", h1.includes("1 /") && h2.includes("2 /") && h3.includes("1 /") && !(await g.$(".lk-qp")), `${h1} -> ${h2} -> ${h3}`);
    // saveFilter / dropFilter HTTP 200 持久化与清理（无 keep-alive 400）
    const sfRes = await g.evaluate(async () => {
      const r1 = await fetch("/api/looks/saveFilter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "E2E验证筛选", field: "01", dims: {}, q: "", media: "image" }) });
      const u1 = await r1.json();
      const created = (u1.savedFilters || []).find((x) => x.name === "E2E验证筛选");
      const r2 = await fetch("/api/looks");
      const r3 = created ? await fetch("/api/looks/dropFilter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: created.id }) }) : { status: 0 };
      return { s1: r1.status, has: Boolean(created), s2: r2.status, s3: r3.status };
    });
    ok("saveFilter/dropFilter 持久化且无 keep-alive 400", sfRes.s1 === 200 && sfRes.has && sfRes.s2 === 200 && sfRes.s3 === 200, JSON.stringify(sfRes));
    ok("主画廊没有报错", !g.errors.length, g.errors.join(" | ")); await g.close();
    ok("没有报错", !p.errors.length, p.errors.join(" | ")); await p.close();
    for (const [w, h] of [[1024, 768], [390, 844]]) for (const x of ["#looks", "#looks?d=craft&v=see", "#looks?d=front", "#looks?d=front&l=works", "#looks?id=S056"]) { const n = await open(x, w, h, "v2"); await wait(700); ok(`${x} ${w} 宽不溢出`, await n.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await n.close(); }
    // 移动端 390×844 下滑折叠顶栏
    const mob = await open("#looks", 390, 844, "v2");
    await mob.until(() => document.querySelectorAll(".lk-card").length >= 24);
    const hStatic = await mob.$eval(".lk-chrome", (el) => Math.round(el.getBoundingClientRect().height));
    await mob.evaluate(() => { const s = document.querySelector(".main-canvas"); if (s) { s.scrollTop = 300; s.dispatchEvent(new Event("scroll")); } });
    await wait(350);
    const compactOn = await mob.$eval(".lk-chrome", (el) => el.classList.contains("is-compact"));
    ok("移动端静态顶栏 <= 165px 且下滑自动折叠", hStatic <= 165 && compactOn, `h=${hStatic} compact=${compactOn}`);
    await mob.close();
  },
  /** S37 不同内容先给不同的证据：12 种看法、只看不算选、听声音和看切点、手机宽度。 */
  async views() {
    const v2 = async (h, w = 1440, t = 900) => { const p = await open(h, w, t, "v2"); await p.until(() => document.querySelector("#lk2-primary-stage")?.childElementCount); await wait(500); return p; };
    const type = (p) => p.$eval(".lk2-page", (n) => n.dataset.view), done = async (p, name) => { ok(`${name}没有报错`, !p.errors.length, p.errors.join(" | ")); await p.close(); };
    const sel = (p) => p.$eval("[data-testid=lk2-selection]", (n) => n.textContent.replace(/\s+/g, " ").trim());
    const checks = [
      async () => {
        const p = await v2("#looks?id=S056"), was = await sel(p); ok("风格先看画面", (await type(p)) === "T01");
        for (const k of ["T03", "T06", "T10", "T12"]) { await p.focus(`[data-view=${k}]`); await p.keyboard.press("Enter"); await wait(300); ok(`键盘切到 ${k}，焦点不丢`, (await type(p)) === k && await p.evaluate((x) => document.activeElement.dataset.view === x, k)); }
        ok("网址跟着换", /view=T12/.test(await p.evaluate(() => location.hash))); ok("换角度看不改选择", (await sel(p)) === was, await sel(p));
        await p.tap("[data-view=T01]"); await wait(300); const ids = await p.$$eval("[data-thumb]", (n) => n.map((x) => x.dataset.thumb));
        for (const i of ids.slice(1, 4)) { await p.tap(`[data-thumb="${i}"]`); await wait(200); }
        ok("连着换画面看，也不改选择", (await sel(p)) === was, await sel(p)); await done(p, "等距微缩");
      },
      async () => { const p = await v2("#looks?id=S056&view=T06"); ok("网址能直达一种看法", (await type(p)) === "T06" && Boolean(await p.$(".lk2-cam svg"))); await done(p, "直达"); },
      async () => {
        const p = await v2("#looks?id=E124"), src = () => p.$eval("#lk2-primary-stage iframe", (n) => n.src), amount = () => p.val(".lk-params [name=amount]"); ok("动效先看动作", (await type(p)) === "T03");
        await p.tap("[data-act=try]"); await p.waitForSelector(".lk-params [name=amount]"); await wait(500); const old = await src();
        await p.fill(".lk-params [name=amount]", "0.9"); ok("改动作幅度会重算", await p.until((x) => document.querySelector("#lk2-primary-stage iframe").src !== x, 8000, old)); await wait(500);
        const mine = await src(); await p.select("#lk2-primary-stage [data-rate]", "0.5"); await wait(400);
        ok("改观看速度不动参数", (await amount()) === "0.9" && (await src()) === mine); await done(p, "文字弹性入场");
      },
      async () => {
        const p = await v2("#looks?id=E068"); ok("转场先看衔接", (await type(p)) === "T04"); const stop = async (k) => { await p.tap(`[data-node=${k}]`); await wait(200); return now(p); }, cut = () => p.$eval(".lk2-hardcut", (n) => n.classList.contains("is-after"));
        const [a, b, c] = [await stop("before"), await stop("mid"), await stop("after")]; ok("能停在切之前、正中、切之后", a < b && b < c, `${a} ${b} ${c}`);
        await p.tap("[data-k=cut]"); await stop("before"); const x = await cut(); await stop("after"); ok("和直接切并排，切点一样", !x && await cut());
        await p.select(".lk2-suit [name=a]", "向左"); await p.select(".lk2-suit [name=b]", "向右"); ok("方向相反会提醒", await p.$eval(".lk2-suit output", (n) => n.dataset.bad === "true")); await done(p, "立柱遮挡");
      },
      ...["N029", "N030"].map((id) => async () => {
        const p = await v2(`#looks?id=${id}&view=T04`);
        ok(`${id} 先看衔接`, (await type(p)) === "T04" && Boolean(await p.$(".lk2-join")));
        await p.tap("[data-k=cut]");
        ok(`${id} 可切换和直接切比`, await p.until(() => !document.querySelector("[data-cutpic]").hidden && document.querySelector(".lk2-join-pics").classList.contains("is-two")));
        await p.tap("[data-act=try]");
        ok(`${id} 可打开换成我的两段面板`, await p.until(() => Boolean(document.querySelector(".lk2-join.is-open [data-params]"))));
        await done(p, id);
      }),
      async () => {
        const p = await v2("#looks?id=N235&view=T11");
        ok("N235 挂载卡片展开沙盒", (await type(p)) === "T11" && await p.$eval("[data-sb-arena]", (n) => n.dataset.sbKind === "card-expand"));
        await p.tap('[data-ecard-btn="snow"]');
        ok("N235 点击未锁定卡可展开", await p.until(() => document.querySelector('[data-ecard="snow"]')?.classList.contains("is-expanded") && document.querySelector("[data-sb-badge]")?.dataset.state === "dropped"));
        await p.keyboard.press("Escape");
        ok("N235 按 Esc 可收起", await p.until(() => !document.querySelector('[data-ecard="snow"]')?.classList.contains("is-expanded") && document.querySelector("[data-sb-badge]")?.dataset.state === "cancelled"));
        await p.tap('[data-ecard-btn="desert"]');
        ok("N235 点击锁定卡报错", await p.until(() => document.querySelector('[data-ecard="desert"]')?.classList.contains("is-error") && document.querySelector("[data-sb-badge]")?.dataset.state === "error"));
        await done(p, "N235");
      },
      async () => {
        const p = await v2("#looks?id=N237&view=T11");
        ok("N237 挂载就地校验沙盒", (await type(p)) === "T11" && await p.$eval("[data-sb-arena]", (n) => n.dataset.sbKind === "inline-validate"));
        await p.fill('[data-iv-input="phone"]', "12345");
        await p.tap('[data-iv-form] button[type="submit"]');
        ok("N237 错号就地红框报错", await p.until(() => document.querySelector('[data-iv-field="phone"]')?.classList.contains("is-error") && !document.querySelector('[data-iv-err="phone"]')?.hidden));
        await p.fill('[data-iv-input="name"]', "林青");
        await p.fill('[data-iv-input="phone"]', "13800138000");
        await p.fill('[data-iv-input="addr"]', "松柏路 18 号");
        await p.tap('[data-iv-form] button[type="submit"]');
        ok("N237 改对后全字段绿态通过", await p.until(() => [...document.querySelectorAll("[data-iv-field]")].every((n) => n.classList.contains("is-valid")) && document.querySelector("[data-sb-badge]")?.dataset.state === "dropped"));
        await done(p, "N237");
      },
      async () => {
        const p = await v2("#looks?id=N238&view=T11");
        ok("N238 挂载昼夜切换沙盒", (await type(p)) === "T11" && await p.$eval(".lk2-sb-toggle-stage", (n) => n.dataset.theme === "light"));
        await p.tap("[data-ts-btn]");
        ok("N238 拨动开关切夜间", await p.until(() => document.querySelector(".lk2-sb-toggle-stage")?.dataset.theme === "dark" && document.querySelector("[data-sb-badge]")?.dataset.state === "dropped"));
        await p.tap("[data-ts-locked]");
        ok("N238 点禁用项提示错误", await p.until(() => document.querySelector("[data-sb-badge]")?.dataset.state === "error" && /锁定/.test(document.querySelector("[data-sb-msg]")?.textContent || "")));
        await done(p, "N238");
      },
      ...["N003", "S009"].map((id) => async () => {
        for (const [w, h] of [[1440, 900], [390, 844]]) {
          const p = await v2(`#looks?id=${id}&view=T02`, w, h);
          const modes = await p.$$eval("[data-ly-mode]", (ns) => ns.map((n) => n.dataset.lyMode));
          let noOver = true;
          for (const m of modes) {
            await p.tap(`[data-ly-mode="${m}"]`);
            await wait(120);
            noOver &&= await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2);
          }
          if (await p.$('[data-ly-opt="long"]')) {
            await p.tap('[data-ly-opt="long"]');
            await wait(120);
            noOver &&= await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2);
          }
          ok(`${id} T02 ${w}px 切模式与长中文不溢出`, modes.length >= 2 && noOver);
          await done(p, `${id}-${w}`);
        }
      }),
      // Wave 2A：自包含验证 4 种新 T11 交互原语六态交互 + 5 套新 T02 版式预设在 1280×800 / 390×844 零溢出（不依赖未合入的 library/pages）
      async () => {
        for (const [w, h] of [[1280, 800], [390, 844]]) {
          const p = await v2("#looks?id=N235&view=T11", w, h);
          const r = await p.evaluate(async () => {
            const { mount } = await import("/assets/js/look-views/interact.js");
            const { mount: mountLayout } = await import("/assets/js/look-views/layout.js");
            const box = document.createElement("div");
            box.className = "lk2-page";
            document.body.prepend(box);
            const live = { interactive: true };

            // 1) scroll-drive: drag -> dropped -> locked error -> Esc cancelled
            const sdStates = new Set();
            const unSd = mount(box, {
              live, item: { id: "DEMO", title: "sd" },
              profile: { interactive: { kind: "scroll-drive", title: "滚动测试", guide: "g", axis: "depth", subject: "主体", stops: [
                { id: "s1", label: "起点", at: 0, detail: "d1" },
                { id: "s2", label: "中段", at: 50, detail: "d2" },
                { id: "s3", label: "锁点", at: 100, detail: "d3", locked: true },
              ] } },
            });
            sdStates.add(box.querySelector("[data-sb-badge]")?.dataset.state);
            const rng = box.querySelector("[data-sd-range]");
            rng.dispatchEvent(new PointerEvent("pointerenter"));
            sdStates.add(box.querySelector("[data-sb-badge]")?.dataset.state);
            rng.value = "40"; rng.dispatchEvent(new Event("input"));
            sdStates.add(box.querySelector("[data-sb-badge]")?.dataset.state);
            box.querySelector('[data-sd-stop="s2"]').click();
            sdStates.add(box.querySelector("[data-sb-badge]")?.dataset.state);
            box.querySelector('[data-sd-stop="s3"]').click();
            sdStates.add(box.querySelector("[data-sb-badge]")?.dataset.state);
            rng.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
            sdStates.add(box.querySelector("[data-sb-badge]")?.dataset.state);
            const sdOver = document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2;
            unSd();

            // 2) hover-focus (dock): hover -> hold -> select -> disabled error -> Esc cancelled
            const hfStates = new Set();
            const unHf = mount(box, {
              live, item: { id: "DEMO", title: "hf" },
              profile: { interactive: { kind: "hover-focus", title: "聚焦测试", guide: "g", variant: "dock", items: [
                { id: "a", label: "甲", tag: "热", detail: "da" },
                { id: "b", label: "乙", detail: "db" },
                { id: "c", label: "丙禁用", detail: "dc", disabled: true },
              ] } },
            });
            hfStates.add(box.querySelector("[data-sb-badge]")?.dataset.state);
            const bA = box.querySelector('[data-hf-item="a"]');
            bA.dispatchEvent(new PointerEvent("pointerenter"));
            hfStates.add(box.querySelector("[data-sb-badge]")?.dataset.state);
            bA.dispatchEvent(new PointerEvent("pointerdown"));
            hfStates.add(box.querySelector("[data-sb-badge]")?.dataset.state);
            bA.click();
            hfStates.add(box.querySelector("[data-sb-badge]")?.dataset.state);
            box.querySelector('[data-hf-item="c"]').click();
            hfStates.add(box.querySelector("[data-sb-badge]")?.dataset.state);
            bA.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
            hfStates.add(box.querySelector("[data-sb-badge]")?.dataset.state);
            const hfOver = document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2;
            unHf();

            // 3) compare-wipe + 4) skeleton-load 溢出检查
            const unCw = mount(box, {
              live, item: { id: "DEMO", title: "cw" },
              profile: { interactive: { kind: "compare-wipe", title: "擦除测试", guide: "g", beforeLabel: "旧版", afterLabel: "新版", stops: [
                { id: "c1", label: "要点一", at: 25, before: "旧文案说明", after: "新文案说明" },
                { id: "c2", label: "锁定点", at: 80, before: "旧", after: "新", locked: true },
              ] } },
            });
            const cwOver = document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2;
            unCw();

            const unSk = mount(box, {
              live, item: { id: "DEMO", title: "sk" },
              profile: { interactive: { kind: "skeleton-load", title: "骨架测试", guide: "g", blocks: [
                { id: "h", kind: "hero", title: "头图区", meta: "优先渲染" },
                { id: "c1", kind: "card", title: "卡片一", meta: "说明" },
                { id: "c2", kind: "stat", title: "失败块", meta: "测试", fail: true },
              ], modes: [{ id: "normal", label: "正常加载" }, { id: "error", label: "模拟失败重试" }] } },
            });
            const skOver = document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2;
            unSk();

            // 5) 5 套新 T02 版式预设长中文标题零溢出
            let lyOver = true;
            for (const pid of ["zen-margin", "bauhaus-geo", "editorial-spread", "four-panel-comic", "infographic-flow"]) {
              mountLayout(box, {
                profile: { layoutCompare: {
                  content: { eyebrow: "对照", title: "短标题", longTitle: "这是一段超过二十四个字的长中文标题用于检测新版式预设在桌面与手机视口是否溢出", lead: "说明文本验证换行和边界。", stat: "42%", statLabel: "首落", imageNote: "占位图", items: [{ label: "字级", value: "主副两倍" }, { label: "留白", value: "四成" }] },
                  modes: [{ id: pid, name: pid, hint: "h", order: [{ step: 1, label: "一", x: 20, y: 30 }] }, { id: "dense-stack", name: "紧凑", hint: "h", order: [] }],
                } },
              });
              box.querySelector('[data-ly-opt="long"]')?.click();
              lyOver &&= document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2;
            }
            box.remove();
            return { sd: [...sdStates], hf: [...hfStates], noOver: sdOver && hfOver && cwOver && skOver && lyOver };
          });
          const all6 = ["idle", "hover", "dragging", "dropped", "error", "cancelled"];
          ok(`Wave2A ${w}px scroll-drive 全6态`, all6.every((s) => r.sd.includes(s)), r.sd.join(","));
          ok(`Wave2A ${w}px hover-focus 全6态`, all6.every((s) => r.hf.includes(s)), r.hf.join(","));
          ok(`Wave2A ${w}px 4新原语+5新T02预设零溢出`, r.noOver);
          await p.close();
        }
      },
      async () => { const p = await v2("#looks?id=N283"); ok("剪辑先看切点", (await type(p)) === "T07"); await p.tap("[data-c=near]"); await wait(1800); const t = await p.$eval("#lk2-primary-stage video", (n) => n.currentTime); ok("只循环切点前后", t > 0.4 && t < 3.4, String(t)); await done(p, "动作接剪"); },
      async () => {
        const p = await v2("#looks?id=N163"); ok("声音先听", (await type(p)) === "T09"); ok("不会自己出声", await p.$eval("[data-snd=toggle]", (n) => n.textContent.trim() === "试听")); ok("写明动作落在哪一秒", /0\.65/.test(await p.val("[data-snd=hit]")));
        const ids = await p.$$eval("[data-snd-track]", (n) => n.map((x) => x.dataset.sndTrack)); for (const i of ids) { await p.tap(`[data-snd-track="${i}"]`); await wait(120); }
        ok("连着换声音，只有最后一个选中", (await p.$$eval('[data-snd-track][aria-pressed="true"]', (n) => n.map((x) => x.dataset.sndTrack))).join() === ids.at(-1)); await p.tap("[data-mode=only]"); ok("能只听声音", await p.$eval("[data-pic]", (n) => n.hidden)); await done(p, "重点落下");
      },
      async () => { const p = await v2("#looks?id=N005"); ok("叙事先看讲法", (await type(p)) === "T10"); await p.tap("[data-fact]:not(:disabled)"); ok("同一件事在两种讲法里一起标出", (await p.$$('[data-fact][aria-pressed="true"]')).length >= 2); await done(p, "叙事"); },
      async () => {
        for (const [w, h] of [[1440, 900], [390, 844]]) {
          const p = await v2("#looks?id=N466", w, h);
          const r = await p.evaluate(async () => {
            const rp = document.querySelector(".lk2-rp");
            const imgs = [...(rp?.querySelectorAll("img") || [])];
            await Promise.all(imgs.map((img) => img.complete ? Promise.resolve() : new Promise((res) => { img.onload = img.onerror = res; })));
            const loaded = imgs.length >= 3 && imgs.every((img) => img.complete && img.naturalWidth > 0);
            const noFake = (rp?.querySelectorAll('input[type="range"]').length || 0) === 0
              && ![...(rp?.querySelectorAll("button") || [])].some((b) => /立即生成|一键生成|开始生成/.test(b.textContent || ""));
            const noOver = document.documentElement.scrollWidth <= innerWidth + 1;
            return { hasRp: Boolean(rp), loaded, imgs: imgs.length, noFake, noOver };
          });
          ok(`N466 X04 ${w}px recipeProof 渲染+图片加载+零溢出+零假控件`, r.hasRp && r.loaded && r.noFake && r.noOver, JSON.stringify(r));
          await done(p, `N466-${w}`);
        }
      },
      async () => {
        const p = await v2("#looks?id=N370", 1440, 900);
        const ready = await p.until(() => {
          const st = document.querySelector("[data-runner-status]");
          const sel = document.querySelector("[data-runner-project]");
          return st?.dataset.runnerStatus === "online" && (sel?.options.length || 0) >= 2;
        }, 10000);
        ok("N370 T12 运行器在线且列出真实项目", ready);
        const targetPid = await p.$eval("[data-runner-project]", (s) => s.options[1]?.value || "");
        await p.select("[data-runner-project]", targetPid);
        await p.fill("[data-runner-note]", "E2E断线保留测试备注");
        const paramSel = ".lk2-panel input[type=text], .lk2-tpl input[type=text], .lk2-params input[type=text]";
        const hasParamInput = await p.$(paramSel);
        if (hasParamInput) await p.fill(paramSel, "断线测试新标题");
        const doneBefore = await p.$$eval(".lk2-runner-badge.is-done", (n) => n.length);
        await p.evaluate(() => {
          window.__origFetch = window.fetch;
          window.fetch = async (url, init) => {
            const u = String(url?.url || url);
            if (/\/api\/(looks\/run|projects\/[^/]+\/looks?\/trial)(\?|$)/.test(u)) {
              return new Response(JSON.stringify({ ok: false, error: { code: "RUNNER_OFFLINE", message: "运行器已断开，任务未执行" } }), { status: 503, headers: { "Content-Type": "application/json" } });
            }
            if (/\/api\/looks\/runs(\?|$)/.test(u)) {
              return new Response(JSON.stringify({ items: [], runner: { online: false, engine: "local-chromium", reason: "运行器已断开" } }), { status: 200, headers: { "Content-Type": "application/json" } });
            }
            return window.__origFetch(url, init);
          };
        });
        await p.tap("[data-runner-go]");
        const errShown = await p.until(() => Boolean(document.querySelector("[data-runner-error]")) && document.querySelector("[data-runner-status]")?.dataset.runnerStatus === "offline", 6000);
        const kept = await p.evaluate(({ pid, pSel, hasP }) => ({
          pidOk: document.querySelector("[data-runner-project]")?.value === pid,
          noteOk: document.querySelector("[data-runner-note]")?.value === "E2E断线保留测试备注",
          paramOk: !hasP || document.querySelector(pSel)?.value === "断线测试新标题",
          doneAfter: document.querySelectorAll(".lk2-runner-badge.is-done").length,
          noOver1440: document.documentElement.scrollWidth <= innerWidth + 1,
        }), { pid: targetPid, pSel: paramSel, hasP: Boolean(hasParamInput) });
        ok("N370 运行器503离线红框报错+保留全部输入+绝不假成功+1440零溢出", errShown && kept.pidOk && kept.noteOk && kept.paramOk && kept.doneAfter === doneBefore && kept.noOver1440, JSON.stringify({ errShown, ...kept, doneBefore }));
        await p.evaluate(() => { if (window.__origFetch) window.fetch = window.__origFetch; });
        await done(p, "N370-runner-1440");
        const pm = await v2("#looks?id=N370", 390, 844);
        await pm.until(() => Boolean(document.querySelector(".lk2-runner")), 8000);
        ok("N370 手机390px运行器零溢出", await pm.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        await done(pm, "N370-runner-390");
      },
      ...["S056", "E124", "E068", "N024", "N283", "N163", "N005", "N001"].map((id) => async () => {
        const p = await v2(`#looks?id=${id}`, 390, 844); ok(`${id} 手机宽不溢出`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        const bare = await p.$$eval(".lk2-page button, .lk2-page select, .lk2-page input", (n) => n.filter((x) => !(x.textContent.trim() || x.ariaLabel || x.title || x.labels?.length)).map((x) => x.outerHTML.slice(0, 120))); ok(`${id} 控件都有名字`, !bare.length, bare.join(" | ")); await p.close();
      }),
    ];
    for (let i = 0; i < checks.length; i += 5) await Promise.all(checks.slice(i, i + 5).map((f) => f()));
  },
  /** 从喜欢到用上：最多 4 步，能撤销；做不出来的记成缺口。 */
  async like() {
    const p = await open("#looks?id=E061", 1440, 900, "v2"), outside = []; p.on("request", (r) => /^https?:/.test(r.url()) && !r.url().startsWith(base) && outside.push(r.url()));
    await p.until(() => document.querySelector("[data-act=like]")); await wait(800); await p.focus("[data-act=like]"); await p.keyboard.press("Enter"); await p.waitForSelector(".lk-like-ask");
    let kept = true; for (let i = 0; i < 16; i++) { await p.keyboard.press("Tab"); kept &&= await p.evaluate(() => Boolean(document.activeElement.closest(".modal-dialog"))); } ok("键盘不会跑出弹层", kept);
    await p.tap(".lk-like-ask .btn-primary"); ok("什么都没选就提示", await p.until(() => document.querySelector(".lk-like .lk-msg").textContent));
    await p.tap('.lk-like-parts input[value="transition"]'); await p.tap(".lk-like-ask .btn-primary"); ok("列出能做出来的样片，自己排第一", await p.until(() => document.querySelectorAll(".lk-like-side li").length > 1 && document.querySelector(".lk-like-side input:checked").value === "E061"));
    await p.fill(".lk-like [name=own]", "雨停之前，先别急着走"); await p.tap(".lk-like-side form .btn"); await p.tap(".lk-like [data-k=use]"); await p.waitForSelector("#lk-pid");
    const opts = await p.$$eval("#lk-pid option", (n) => n.map((x) => x.value).filter(Boolean));
    const pid = targetPid ? opts.find((v) => v === targetPid) : opts.find((v) => /^(PROJECT-E2E-|ZZ-PYTEST-)/.test(v)) || opts[0];
    if (!pid) throw new Error(targetPid ? `找不到指定项目 ${targetPid}` : "没有可用于测试的项目，请先用 --pid=PROJECT-E2E-xxx 指定隔离测试项目");
    if (!allowRealProject && !/^(PROJECT-E2E-|ZZ-PYTEST-|TEST-)/.test(pid)) {
      throw new Error(`拒绝向真实生产项目 ${pid} 写入 E2E 脏数据；请使用隔离工作区、传入 --pid=PROJECT-E2E-xxx，或显式确认 --allow-real-project`);
    }
    await p.select("#lk-pid", pid); ok("写入前先看会改什么", await p.until(() => document.querySelector(".lk-apply [data-a=go]")?.textContent === "应用" && !document.querySelector(".lk-apply [data-a=go]").disabled && document.querySelector("#lk-diff")?.textContent.includes("甩镜横扫")));
    await p.tap(".lk-apply [data-a=go]"); ok("加进作品", await p.until(() => document.querySelector(".lk-state")?.textContent.includes("甩镜横扫"))); await p.tap(".lk-state [data-a=undo]"); ok("能撤销", await p.until(() => !document.querySelector(".lk-state")?.textContent.includes("甩镜横扫")));
    ok("全程没有连外站", !outside.length, outside[0]); ok("没有报错", !p.errors.length, p.errors.join(" | ")); await p.close();
    const q = await open("#looks?id=N008", 1440, 900, "v2"); await q.until(() => document.querySelector("[data-act=like]")); await q.tap("[data-act=like]"); await q.waitForSelector(".lk-like-ask"); await q.tap('.lk-like-parts input[value="sound"]'); await q.tap(".lk-like-ask .btn-primary");
    ok("做不出来就照实说，并记下来", await q.until(() => /现在还做不出这个/.test(document.querySelector(".lk-like")?.textContent || ""))); await q.tap("[data-k=unwant]"); ok("可以不记", await q.until(() => !document.querySelector(".lk-like"))); await q.close();
  },
  async find() {
    for (const [say, hit] of [["我想找一个镜头不断向前穿越的效果", "S207"], ["我需要适合产品功能介绍的高级转场", ""], ["我想让数据像比赛一样动态变化", "S201"], ["我只想借鉴某种镜头推进方式", ""]]) {
      const p = await open("#looks"); await p.fill(".lk-ask textarea, .lk-ask input", say); await p.tap(".lk-ask button");
      const got = await p.until(() => document.querySelectorAll(".lk-three [data-open]").length > 0); await wait(600);
      const ids = await p.$$eval(".lk-three [data-open], .lk-also [data-open]", (n) => [...new Set(n.map((x) => x.dataset.open))]);
      ok(`“${say}”有结果`, got && (!hit || ids.slice(0, 6).includes(hit)), ids.slice(0, 6).join(" "));
      await p.close();
    }
  },
};
// 写状态用例（改动项目选择、收藏、偏好、任务单、变体或提示词）串行执行，避免与 .workbench/ 或项目目录竞争导致抖动；只读用例保留并发
const WRITE_SUITES = new Set(["params", "prompt", "use", "browse", "atlas", "taste", "like"]);
const selected = Object.entries(suites).filter(([k]) => !only.length || only.includes(k));
const runOne = async ([k, fn]) => {
  try { await fn(); } catch (e) { count++; fails.push(`${k}: ${e.message}`); console.log(`失败  ${k}: ${e.message}`); }
};
const readOnlySuites = selected.filter(([k]) => !WRITE_SUITES.has(k));
const writeSuites = selected.filter(([k]) => WRITE_SUITES.has(k));
await Promise.all(readOnlySuites.map(runOne));
for (const entry of writeSuites) await runOne(entry);
await browser.close();
console.log(`\n${count - fails.length}/${count} 通过`);
process.exit(fails.length ? 1 : 0);
