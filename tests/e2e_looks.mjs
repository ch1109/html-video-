/** 风格库详情页真实点击检查。
 * 用法：node tests/e2e_looks.mjs --base=http://127.0.0.1:4199 [--only=detail,params,prompt,use,kinds,craft,layout,memory,browse,catalog,touch,find]
 * 只在隔离工作区跑：会保存变体、改提示词、建任务单、导出一段视频。 */
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "../tools/export_html_video.mjs";

const arg = (k, d = "") => (process.argv.find((x) => x.startsWith(`--${k}=`)) || "").slice(k.length + 3) || d;
const base = arg("base", "http://127.0.0.1:4199"), only = arg("only").split(",").filter(Boolean);
if (/:4173/.test(base)) throw new Error("4173 是正在使用的工作台，请在隔离工作区跑");
const browser = await puppeteer.launch({ executablePath: findChromeExecutable(), headless: true, args: ["--use-angle=metal", "--enable-gpu"] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
let count = 0;
const ok = (name, pass, more = "") => { count++; if (!pass) fails.push(`${name} ${more}`); console.log(`${pass ? "通过" : "失败"}  ${name}${pass ? "" : `  ${more}`}`); };

async function open(hash, w = 1440, h = 900) {
  const page = await browser.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", async (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()} ${(await r.text().catch(() => "")).slice(0, 200)}`); });
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.setViewport({ width: w, height: h });
  await page.evaluateOnNewDocument(() => { window.__copied = []; Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.__copied.push(t); } } }); });
  await page.goto(`${base}/${hash}`);
  await page.waitForSelector(hash.includes("id=") ? ".lk-page h1" : ".lk h1, .lk h2", { timeout: 15000 });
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
  async memory() {
    const p = await open("#looks?id=S207"), cdp = await p.createCDPSession(), list = ["S201", "S010", "E001", "S213", "T025", "S207"];
    const heap = async () => { await cdp.send("HeapProfiler.collectGarbage"); return (await p.metrics()).JSHeapUsedSize / 1048576; };
    const go = async (id) => { await p.evaluate((x) => { location.hash = `#looks?id=${x}`; }, id); await wait(700); };
    for (const id of list) await go(id);
    const a = await heap(); for (let i = 0; i < 3; i++) for (const id of list) await go(id); const b = await heap();
    ok("反复进出内存不持续增长", b - a < 8, `${a.toFixed(1)} → ${b.toFixed(1)} MB`);
    ok("离开后不留多余画面", (await p.$$eval("iframe", (n) => n.length)) <= 1);
    await p.close();
  },
  async browse() {
    const p = await open("#looks"); await p.until(() => document.querySelectorAll(".lk-card").length > 200);
    ok("五个去向", (await p.$$(".lk-domains button")).length === 5);
    for (const d of ["style", "craft", "front"]) { await p.tap(`.lk-domains [data-d="${d}"]`); ok(`${d} 有内容或有说明`, await p.evaluate(() => document.querySelector(".lk-results").textContent.trim().length > 5)); }
    await p.tap('.lk-domains [data-d="style"]'); await p.tap('[data-l="V02"]'); await p.tap(".lk-subs button");
    ok("条件写进网址", /d=style&l=V02&s=/.test(await p.evaluate(() => location.hash)), await p.evaluate(() => location.hash));
    const n = await p.$$eval(".lk-card", (x) => x.length), last = await p.$eval(".lk-card:last-child [data-open]", (x) => { x.scrollIntoView(); return x.dataset.open; });
    await p.tap(".lk-card:last-child [data-open]"); await p.waitForSelector(".lk-page h1"); await p.tap("[data-a=back]"); await p.waitForSelector(".lk-domains");
    ok("返回后条件和焦点还在", await p.until((a, b) => document.querySelectorAll(".lk-card").length === a && document.activeElement.dataset.open === b, 5000, n, last));
    await p.tap('.lk-domains [data-d="discover"]'); await p.tap("[data-a=more]"); await p.tap('[data-on="ready:previewable"]'); await p.tap('[data-on="kind:style"]');
    ok("多选条件叠加", await p.until(() => document.querySelectorAll(".lk-results .lk-card").length === 15)); await p.tap('[data-off="kind:style"]');
    const films = await p.evaluate(async () => Object.keys((await (await fetch("/api/looks")).json()).samples).length); ok("逐项撤销", await p.until((x) => document.querySelectorAll(".lk-results .lk-card").length === x, 8000, films)); await p.tap('[data-off="ready:previewable"]');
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
    for (const [h, want] of [["#looks?d=visual", '[data-g="visual"][aria-pressed="true"]'], ["#looks?d=sound&l=A01", '[data-l="A01"][aria-pressed="true"]'], ["#looks?d=case", '.lk-domains [data-d="front"][aria-current]'], ["#looks?d=mine&l=recent", '[data-l="recent"][aria-pressed="true"]'], ["#looks?d=style&l=X01", '[data-l="X01"][aria-pressed="true"]']]) {
      const q = await open(h);
      ok(`旧链接 ${h}`, await q.until((x) => document.querySelector(x) && document.querySelector(".lk-results").textContent.trim(), 6000, want) && !q.errors.length, q.errors.join("|"));
      await q.close();
    }
    const p = await open("#looks"); await p.until(() => document.querySelector("[data-task]"));
    await p.tap('[data-a="tasks"]'); ok("12 个任务都能展开", await p.until(() => document.querySelectorAll(".lk-taskbar [data-task]").length === 12));
    await p.tap('[data-task="K01"]'); await p.until(() => document.querySelector(".lk-task"));
    ok("任务里没有默认勾选，三种画法只能选一种", await p.evaluate(() => !document.querySelector(".lk-task input:checked") && document.querySelectorAll(".lk-task input[type=radio]").length === 3));
    await p.tap(".lk-task .btn-primary"); ok("没选就提示", await p.until(() => document.querySelector(".lk-task .lk-msg").textContent));
    await p.tap('.lk-task input[value="V01-02"]'); await p.tap('.lk-task input[value="V03-03"]'); await p.tap(".lk-task .btn-primary");
    ok("只有选中的进组合", await p.until(() => { const t = document.querySelector(".lk-tray"); return !t.hidden && t.textContent.includes("钢笔淡彩") && t.textContent.includes("负空间") && !t.textContent.includes("哑光水粉"); }));
    await p.tap('.lk-domains [data-d="craft"]'); ok("技法页列出 26 个库", (await p.$$(".lk-dir button")).length === 26);
    await p.tap('.lk-dir [data-l="C02"]'); await p.tap('[data-v="ways"]'); await p.until(() => document.querySelectorAll(".lk-results .lk-way").length === 14);
    await p.select('[data-facet="0"]', "固定"); await p.until(() => document.querySelectorAll(".lk-results .lk-way").length < 14); await p.select('[data-facet="1"]', "焦点");
    ok("固定机位加焦点只剩移焦", await p.until(() => { const r = [...document.querySelectorAll(".lk-results .lk-way b")]; return r.length === 1 && r[0].textContent === "移焦"; }));
    await p.tap(".lk-results [data-entry]"); await p.waitForSelector(".lk-entry h1"); await p.fill('.lk-entry [name="task"]', "山顶车站"); await p.tap(".lk-entry .btn-primary");
    ok("复制做法说明带上我的内容", await p.until(() => /【要做的】山顶车站/.test(window.__copied.at(-1) || "")));
    await p.tap("[data-a=back]"); ok("返回后条件还在", await p.until(() => document.querySelector('[data-facet="1"]')?.value === "焦点" && document.querySelectorAll(".lk-results .lk-way").length === 1));
    await p.tap('[data-l="C03"]'); ok("换库清掉旧条件", await p.until(() => /l=C03/.test(location.hash) && !/f=/.test(location.hash)));
    await p.fill("#lk-q", "银尖细描"); ok("旧插画名说明只留检索", await p.until(() => document.querySelector(".lk-hits").textContent.includes("只保留检索")));
    await p.fill("#lk-q", ""); await p.tap('.lk-domains [data-d="discover"]'); await p.tap('[data-a="more"]'); await p.until(() => document.querySelector('[data-mark="license:commercial"]')); await p.tap('[data-mark="license:commercial"]');
    ok("可商用筛选说明有多少条没标注", await p.until(() => /条没有标注/.test(document.querySelector(".lk-count").textContent)));
    ok("没有报错", !p.errors.length, p.errors.join(" | ")); await p.close();
    for (const [w, h] of [[1024, 768], [390, 844]]) for (const x of ["#looks?k=K02", "#looks?d=craft", "#looks?l=C06&v=ways", "#looks?entry=D01-01"]) {
      const q = await open(x, w, h); await wait(500);
      ok(`${x} ${w} 宽不溢出`, await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await q.close();
    }
  },
  async touch() {
    const q = await open("#looks?d=style&l=V02&ready=previewable", 390, 844);
    await q.emulate({ viewport: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, userAgent: await browser.userAgent() }); await q.reload(); await q.waitForSelector(".lk-card");
    const sees = await q.$eval(".lk-card .lk-card-acts", (n) => { const r = n.getBoundingClientRect(), c = getComputedStyle(n); return c.visibility !== "hidden" && Number(c.opacity) > 0.9 && [...n.children].every((b) => b.getBoundingClientRect().height >= 30) && r.width > 0; });
    ok("触屏上不用悬停就看得到操作", sees);
    const id = await q.$eval(".lk-card [data-copy]", (n) => n.dataset.copy);
    await (await q.$(".lk-card [data-copy]")).tap(); ok("触屏能复制", await q.until(() => window.__copied.length === 1));
    await (await q.$(".lk-card [data-fav]")).tap(); ok("触屏能收藏", await q.until(() => document.querySelector(".lk-card [data-fav]").getAttribute("aria-pressed") === "true")); await (await q.$(".lk-card [data-fav]")).tap(); await wait(200);
    await (await q.$(".lk-card [data-peek]")).tap(); ok("触屏能播放预览", await q.until(() => document.querySelector(".lk-pic video")));
    await (await q.$(".lk-card-main")).tap(); await q.waitForSelector(".lk-page h1"); await q.goBack(); await q.waitForSelector(".lk-card");
    ok("触屏返回后条件和位置还在", await q.until((x) => /l=V02/.test(location.hash) && /ready=previewable/.test(location.hash) && document.activeElement?.dataset.open === x, 5000, id));
    await q.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error("不许")); }); await (await q.$(".lk-card [data-copy]")).tap();
    ok("复制失败时给出选中的文字", await q.until(() => { const t = document.querySelector(".lk-copy"); return t && t.value.length > 50 && t.selectionEnd === t.value.length; }));
    ok("没有报错", !q.errors.length, q.errors.join("|")); await q.close();
    const p = await open("#looks"); await p.fill(".lk-ask input", "杂志感政策动画，不翻页，要有薄荷味"); await p.tap(".lk-ask .btn-primary");
    ok("没听懂的话照原样显示", await p.until(() => /没把握听懂.*要有薄荷味/.test(document.querySelector(".lk-heard")?.textContent || "")), await p.evaluate(() => document.querySelector(".lk-heard")?.textContent)); await p.close();
  },
  async find() {
    for (const [say, hit] of [["我想找一个镜头不断向前穿越的效果", "S207"], ["我需要适合产品功能介绍的高级转场", ""], ["我想让数据像比赛一样动态变化", "S201"], ["我只想借鉴某种镜头推进方式", ""]]) {
      const p = await open("#looks"); await p.fill(".lk-ask textarea, .lk-ask input", say); await p.tap(".lk-ask .btn-primary, .lk-ask button");
      const got = await p.until(() => document.querySelectorAll(".lk-three [data-open]").length > 0); await wait(600);
      const ids = await p.$$eval(".lk-three [data-open], .lk-also [data-open]", (n) => [...new Set(n.map((x) => x.dataset.open))]);
      ok(`“${say}”有结果`, got && (!hit || ids.slice(0, 6).includes(hit)), ids.slice(0, 6).join(" "));
      await p.close();
    }
  },
};
await Promise.all(Object.entries(suites).filter(([k]) => !only.length || only.includes(k)).map(async ([k, fn]) => { try { await fn(); } catch (e) { count++; fails.push(`${k}: ${e.message}`); console.log(`失败  ${k}: ${e.message}`); } }));
await browser.close();
console.log(`\n${count - fails.length}/${count} 通过`);
process.exit(fails.length ? 1 : 0);
