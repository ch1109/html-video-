import { checkPair } from "./editor_pair.mjs";
import { checkVisual } from "./editor_visual.mjs";
import { checkCompare } from "./editor_compare.mjs";
import { checkShortcuts } from "./editor_shortcuts.mjs";
import { checkMarkers } from "./editor_markers.mjs";
import { checkClipboard } from "./editor_clipboard.mjs";
import { checkIssues } from "./editor_issues.mjs";
import { checkHandoff } from "./editor_handoff.mjs";
import { checkCanvas } from "./editor_canvas.mjs";
import { checkRipple } from "./editor_ripple.mjs";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { checkSnap } from "./editor_snap.mjs";
import { selection } from "./editor_selection.mjs";
import { concurrentEditors } from "./editor_concurrency.mjs";
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "../tools/export_html_video.mjs";
const root = await fs.mkdtemp(path.join(os.tmpdir(), "avs-edit-"));
const source = process.env.AVS_EDITOR_FIXTURES || "../剪辑台验证";
const cases = JSON.parse(await fs.readFile("tests/fixtures/editor/cases.json"));
const py = ".venv/bin/python";
let server,
  browser,
  page,
  errors = [],
  log = "";
const read = async (f) => JSON.parse(await fs.readFile(path.join(root, f)));
const button = async (text) => {
  const b = await page.waitForFunction(
    (s) =>
      Array.from(document.querySelectorAll("button")).find(
        (x) => x.innerText.trim() === s,
      ),
    {},
    text,
  );
  await b.click();
};
const input = ".inspector .field textarea";
const fill = async (text) => {
  await page.waitForSelector(input);
  await page.$eval(input, (x) => x.select());
  await page.keyboard.type(text);
};
const open = async (id) => {
  console.log("open", id);
  await page.goto(`${url}/assets/editor/index.html?project=${id}`, {
    waitUntil: "domcontentloaded",
  });
  await page.waitForSelector(".clip");
};
let url;
try {
  for (const dir of ["media", "projects"])
    await fs.cp(path.join(source, dir), path.join(root, dir), {
      recursive: true,
    });
  server = spawn(py, [
    "-u",
    "tools/workbench.py",
    "--port",
    "0",
    "--root",
    root,
  ]);
  server.stderr.on("data", (b) => (log = (log + b).slice(-1600)));
  url = await new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(Error("server timeout")), 10000);
    server.stdout.on("data", (b) => {
      const m = b.toString().match(/http:\/\/127\.0\.0\.1:\d+/);
      if (m) {
        clearTimeout(timer);
        ok(m[0]);
      }
    });
  });
  console.log("launch", url);
  browser = await puppeteer.launch({
    executablePath: findChromeExecutable(),
    headless: true,
    args: ["--mute-audio", "--disable-background-networking"],
  });

  page = await browser.newPage();
  await page.evaluateOnNewDocument(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          if (window.denyCopy)
            throw new DOMException("denied", "NotAllowedError");
          window.copied = text;
        },
      },
    }),
  );
  page.setDefaultTimeout(7000);
  let fallback = "";
  page.on("dialog", async (d) => {
    if (d.type() === "prompt") fallback = d.defaultValue();
    console.log(d.message());
    await d.dismiss();
  });
  page.on("pageerror", (e) => {
    console.error("Editor page error", page.url(), e.stack || e.message);
    errors.push(e.message);
  });
  const api = (pid, action, body) =>
    JSON.parse(
      execFileSync(
        py,
        [
          "-c",
          `from tools import edit
from pathlib import Path
import sys,json
try: print(json.dumps(edit.dispatch(Path(sys.argv[1]),sys.argv[2],sys.argv[3],json.loads(sys.argv[4]))))
except edit.Error as e:print(json.dumps({'code':e.code}))`,
          root,
          pid,
          action,
          JSON.stringify(body),
        ],
        { encoding: "utf8" },
      ),
    );
  const onlySelection = process.argv.includes("--selection-only");
  const onlyIssues = process.argv.includes("--issues-only");
  const onlyHandoff = process.argv.includes("--handoff-only");
  const onlyCanvas = process.argv.includes("--canvas-only");
  const onlySnap = process.argv.includes("--snap-only");
  const onlyRipple = process.argv.includes("--ripple-only");
  const onlyClipboard = process.argv.includes("--clipboard-only");
  const onlyMarkers = process.argv.includes("--markers-only");
  const onlyShortcuts = process.argv.includes("--shortcuts-only");
  const onlyCompare = process.argv.includes("--compare-only");
  const onlyVisual = process.argv.includes("--visual-only");
  const onlyPair = process.argv.includes("--pair-only");
  const onlyRecovery = process.argv.includes("--recovery-only");
  const onlyScale = process.argv.includes("--scale-only");
  const onlyCancel = process.argv.includes("--cancel-only");
  const focused = onlyHandoff || onlyIssues || onlyCanvas || onlyCancel || onlyScale || onlyRecovery || onlyPair || onlyVisual || onlyCompare || onlyShortcuts || onlyMarkers || onlyClipboard || onlyRipple || onlySnap || onlySelection;
  const sizes = focused || process.argv.includes("--concurrency-only") ? [] : [
    [1280, 720],
    [1440, 900],
  ];
  if (onlyCancel || sizes.length) {
    await page.setViewport({width:1440,height:900});
    const pid="EDIT-CANCEL";
    assert.equal(api(cases.landscape,"clone",{newProjectId:pid,title:"取消验证"}).projectId,pid);
    const config = ()=>read(`projects/${pid}/project.json`);
    const before = await config();
    await open(pid);
    const started = page.waitForResponse(r=>r.url().endsWith('/edit/render'));
    await button("导出");
    const job = await (await started).json();
    const status = async ()=>(await (await fetch(`${url}/api/jobs/${job.id}`)).json()).job;
    const deadline=Date.now()+60000;
    let running=await status();
    while (running.status==='running' && !/Rendered [1-9]/.test(running.logs) && Date.now()<deadline) {
      await new Promise(resolve=>setTimeout(resolve,50));
      running=await status();
    }
    assert.equal(running.status,'running');
    assert.match(running.logs,/Rendered [1-9]/);
    await button("取消导出");
    await page.waitForFunction(()=>document.body.innerText.includes("已取消导出"),{timeout:15000});
    assert.equal((await status()).status,'cancelled');
    assert.deepEqual(await config(),before);
    assert.deepEqual(await fs.readdir(path.join(root,'projects',pid,'exports')),[]);
    await button("导出");
    await page.waitForFunction(()=>document.body.innerText.includes("进入审片"),{timeout:110000});
    const after=await config();
    assert.deepEqual(after.exports.map(x=>x.version),['v001']);
    assert.equal(after.status,'awaiting_review');
    console.log('render cancelled before publication, retry v001 passed');
  }
  if (onlyScale || sizes.length) await (await import("./editor_scale.mjs")).scaleCheck(page, root, py, open);
  if (onlyRecovery || sizes.length) {
    await page.setViewport({width:1280,height:720});
    const id = "EDIT-RECOVERY";
    assert.equal(api(cases.landscape,"clone",{newProjectId:id,title:"找回原件"}).projectId,id);
    const folder = path.join(root,"projects",id);
    const ref = execFileSync(py,["-c",`from tools import edit
from pathlib import Path
import sys
print(edit.upload(Path(sys.argv[1]),sys.argv[2],"recover.mp4",Path(sys.argv[3]).read_bytes())["src"])`,
      root,id,path.join(root,"projects",cases.landscape,"exports/v003.mp4")],{encoding:"utf8"}).trim();
    assert.equal(api(id,"apply",{revision:0,operations:[{op:"update",id:"desk",patch:{src:ref}}]}).timeline.revision,1);
    await fs.mkdir(path.join(folder,"inputs"),{recursive:true});
    await fs.rename(path.join(root,ref),path.join(folder,"inputs","moved.mp4"));
    await open(id);
    await button("素材管理");
    await page.waitForFunction(()=>document.querySelector("dialog[open]")?.innerText.includes("代理"));
    await button("查找缺失原件");
    await button("确认批量恢复");
    await page.waitForSelector('dialog[aria-label="素材管理"]',{hidden:true});
    assert.deepEqual(api(id,"get",{}).missing,[]);
    const picker = await page.waitForSelector('.library input[type="file"]');
    const mp4 = path.join(folder,"inputs","moved.mp4");
    const image = path.join(root,"still.png");
    execFileSync("ffmpeg",["-v","error","-i",mp4,"-frames:v","1",image]);
    await picker.uploadFile(mp4,image);
    await page.waitForSelector('.importDialog[open] [name=tags]');
    await page.type('.importDialog[open] [name=tags]',"demo,cut,demo");
    await button("确认导入");
    await page.waitForSelector('.importDialog[open]',{hidden:true});
    await page.type('.library .search input:not([type=file])',"demo");
    await page.waitForFunction(()=>document.querySelectorAll('.asset .thumb img[src*="edit/cache"]').length===2);
    const rows = (await read(`projects/${id}/assets/assets.json`)).assets.filter(x=>x.tags?.includes('demo'));
    assert.equal(rows.length,2);
    const video = rows.find(x=>x.type==='video');
    assert.deepEqual(video.tags,['demo','cut']);
    assert.ok(video.seconds>0);
    await button("素材管理");
    await page.type('dialog[open] input[aria-label="素材 ID"]',video.id);
    await button("查引用");
    await page.waitForFunction(()=>document.querySelector('dialog[open] [data-usage]')?.innerText.includes('desk'));
    await page.keyboard.press("Escape");
    await page.waitForSelector('dialog[aria-label="素材管理"]',{hidden:true});
    console.log("batch tags, thumbnails, duration, dedup and usage passed");
    console.log("storage and verified import recovery ok");
  }
  if (onlyPair || sizes.length) {
    await page.setViewport({width:1440,height:900});
    await checkPair(page, api, cases.landscape, open, root);
  }
  if (onlyVisual || sizes.length) {
    await page.setViewport({width:1440,height:900});
    await checkVisual(page, api, cases.landscape, open);
  }
  if (onlyCompare || sizes.length) {
    await page.setViewport({width: 1280, height: 720});
    await checkCompare(page, api, cases.landscape, open, button);
  }
  for (const [width, height] of sizes) {
    await page.setViewport({ width, height });
    await open(cases.template);
    const filename = `登记-${width}.svg`;
    const assetFile = path.join(root, filename);
    await fs.writeFile(assetFile, `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="24"/>`);
    const picker = await page.waitForSelector('.library input[type="file"]', { visible: false });
    await picker.uploadFile(assetFile);
    await page.waitForSelector('.importDialog[open]');
    assert.equal(await page.$eval('.importDialog select', (el) => el.value), 'unknown');
    await page.click('.importDialog button[type="button"]');
    await page.waitForSelector('.importDialog', { hidden: true });
    await picker.uploadFile(assetFile);
    await button('确认导入');
    await page.waitForFunction((f) => Array.from(document.querySelectorAll('.asset')).some(
      (el) => el.title.endsWith(f) && el.innerText.includes('核对来源')), {}, filename);
    await picker.uploadFile(assetFile);
    await page.type('.importDialog [name=source]', 'fixture');
    await page.type('.importDialog [name=purpose]', 'demo');
    await page.select('.importDialog select', 'commercial-ok');
    await page.click('.importDialog [name=supplement]');
    await button('确认导入');
    await page.waitForFunction((f) => Array.from(document.querySelectorAll('.asset')).some(
      (el) => el.title.endsWith(f) && el.innerText.includes('已确认可商用')), {}, filename);
    const registry = await read(`projects/${cases.template}/assets/assets.json`);
    const entries = registry.assets.filter((a) => a.originalName === filename);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].source, 'fixture');
    assert.equal(entries[0].purpose, 'demo');
    assert.match(entries[0].sha256, /^[a-f0-9]{64}$/);
    console.log('upload', width, 'ok');
    const p = cases.portrait;
    await page.evaluate(
      (id) =>
        localStorage.setItem(
          `avs:${id}:workspace`,
          JSON.stringify({ frame: 361 }),
        ),
      p,
    );
    await open(p);
    const t = api(p, "get", {}).timeline,
      locked = t.clips.find((c) => c.locked);
    assert.equal(
      api(p, "apply", {
        revision: t.revision,
        operations: [{ op: "delete", id: locked.id }],
      }).code,
      "EDIT_LOCKED",
    );
    console.log("range");
    await page.keyboard.press("i");
    for (let n = 0; n < 56; n++) await page.keyboard.press("ArrowRight");
    await page.keyboard.press("o");
    await button("AI 编辑");
    await page.waitForSelector(".interval");
    assert.match(
      await page.$eval(".interval", (x) => x.innerText),
      /361.*417.*57/,
    );
    await page.type("textarea[placeholder*=区间]", "调整");
    await button("复制修改指令");
    console.log("copy");
    await page.waitForFunction(() => window.copied?.includes("[361, 418)"));
    const query = { projectId: p, revision: t.revision, start: 361, end: 418 };
    const copied = await page.evaluate(() => window.copied);
    assert.ok(copied.includes(`edit.selection ${JSON.stringify(query)}`));
    const response = await fetch(`${url}/api/projects/${p}/edit/selection`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(query),
    });
    assert.equal(response.status, 200);
    const context = await response.json();
    assert.equal(context.revision, t.revision);
    assert.deepEqual(context.aiScope.scope, { start: 361, end: 418 });
    assert.deepEqual(api(p, "get", {}).aiScope.scope, { start: 361, end: 418 });
    await page.waitForSelector('.handoff[data-state="active"]');
    await button("当前帧");
    assert.match(await page.$eval(".interval", (x) => x.innerText), /共 1 帧/);
    assert.match(await page.$eval(".handoff", (x) => x.innerText), /361.*417/);
    await page.waitForSelector(".crossing");
    // Simulate a second window changing the binding without advancing the revision.
    const expectedScope = api(p, "get", {}).aiScope;
    const res = await fetch(`${url}/api/projects/${p}/edit/scope`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        revision: t.revision,
        expectedScope,
        start: 366,
        end: 380,
      }),
    });
    assert.equal(res.status, 200);
    await page.waitForFunction(() =>
      document.querySelector(".handoff")?.innerText.includes("366 – 379"),
    );
    await button("循环区间");
    fallback = "";
    await page.evaluate(() => {
      window.denyCopy = true;
    });
    const dialog = new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(Error("未显示手动复制弹窗")),
        7000,
      );
      page.once("dialog", () => {
        clearTimeout(timeout);
        resolve();
      });
    });
    await button("复制修改指令");
    await dialog;
    assert.match(fallback, /\[361, 418\)/);
    const applied = api(p, "apply", {
      revision: t.revision,
      scope: { start: 361, end: 418 },
      operations: [
        {
          op: "add",
          clip: {
            kind: "text",
            text: "标记",
            track: "caption",
            start: 362,
            duration: 5,
          },
        },
      ],
    });
    assert.equal(
      applied.timeline?.revision,
      t.revision + 1,
      JSON.stringify(applied),
    );
    await page.waitForSelector('.handoff[data-state="stale"]');
    await button("解除 AI 范围限制");
    await page.waitForSelector('.handoff[data-state="free"]');
    assert.equal(api(p, "get", {}).aiScope, null);
    await page.waitForFunction(() =>
      document.body.innerText.includes("已解除"),
    );
    const id = cases.landscape;
    await page.evaluate(
      (pid) =>
        localStorage.setItem(
          `avs:${pid}:workspace`,
          JSON.stringify({ frame: 60, loop: [60, 90] }),
        ),
      id,
    );
    await open(id);
    await page.click('[data-id="music"]');
    await page.waitForSelector(".range-gain[open]");
    await page.click('.range-gain [title="保留原音量的 50%"]');
    await page.waitForFunction(() =>
      document.querySelector(".range-gain")?.innerText.includes("恢复此段"),
    );
    const music = () =>
      api(id, "get", {}).timeline.clips.find((c) => c.id === "music");
    assert.deepEqual(music().gainRanges, [{ start: 60, end: 90, gain: 0.5 }]);
    const toggle = '.range-gain input[type="checkbox"]';
    assert.equal(await page.$eval(toggle, e => e.checked), false);
    for (const enabled of [true, false]) {
      await page.click(toggle);
      const [response] = await Promise.all([
        page.waitForResponse(r => r.url().endsWith('/edit/apply')),
        page.click('.range-gain [title="保留原音量的 50%"]'),
      ]);
      assert.equal(response.status(), 200);
      const span = {start:60, end:90, gain:0.5};
      if (enabled) span.ramp = {start:60, end:90, frames:3, left:1, right:1};
      assert.deepEqual(music().gainRanges, [span]);
      await page.waitForFunction(on => document.querySelector('.range-gain button:not([title])')?.innerText.includes('渐变') === on, {}, enabled);
    }
    console.log('gain ramp on/off', width, 'ok');
    await button("恢复此段");
    await page.waitForFunction(
      () =>
        !document.querySelector(".range-gain")?.innerText.includes("恢复此段"),
    );
    assert.equal(music().gainRanges, undefined);
    await page.keyboard.press("Escape");
    await page.click('[data-id="caption"]');
    await fill(`save${width}`);
    await new Promise((r) => setTimeout(r, 1000));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(input);
    assert.equal(await page.$eval(input, (x) => x.value), `save${width}`);
    const before = api(id, "get", {}).timeline;
    const src = path.join(root, before.clips.find((c) => c.id === "desk").src);
    await fs.rename(src, src + ".hold");
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForFunction(
      () =>
        document.body.innerText.includes("素材丢失") ||
        document.body.innerText.includes("缺少素材"),
    );
    await button("导出");
    await page.waitForFunction(() =>
      document.body.innerText.includes("桌面日光」缺少素材"),
    );
    await fs.rename(src + ".hold", src);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-id="caption"]');
    await page.click('[data-id="caption"]');
    await fill("manual");
    assert.ok(
      api(id, "apply", {
        revision: before.revision,
        operations: [{ op: "update", id: "caption", patch: { text: "other" } }],
      }).timeline,
    );
    await page.waitForSelector(".recover");
    assert.match(await page.$eval(".recover", (x) => x.innerText), /other/);
    assert.equal(
      await page.$eval(".recover textarea", (x) => x.value),
      "manual",
    );
    await button("采用工程内容");
    let requests = [];
    const capture = (r) => {
      if (r.url().endsWith("/edit/render"))
        requests.push(JSON.parse(r.postData()));
    };
    page.on("request", capture);
    await fill(`export${width}`);
    await button("导出");
    await page.waitForFunction(
      () => document.body.innerText.includes("进入审片"),
      { timeout: 110000 },
    );
    page.off("request", capture);
    const cfg = await read(`projects/${id}/project.json`),
      exp = cfg.exports.at(-1);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].revision, before.revision + 2);
    assert.equal(exp.render.editRevision, requests[0].revision);
    assert.ok(exp.manifestSha256);
    assert.equal(cfg.status, "awaiting_review");
    console.log(width, exp.version, "ok");
  }
  if (onlySelection || sizes.length) {
    await page.setViewport({ width: 1440, height: 1000 });
    await open(cases.landscape);
    await selection(page, () => api(cases.landscape, "get", {}).timeline);
  }
  if (onlySnap || sizes.length) {
    await page.setViewport({ width: 1440, height: 1000 });
    await open(cases.landscape);
    await checkSnap(page, () => api(cases.landscape, "get", {}).timeline);
  }
  if (onlyRipple || sizes.length) {
    await page.setViewport({ width: 1440, height: 1000 });
    await checkRipple(page, api, cases.landscape, open);
  }
  if (onlyCanvas || sizes.length) {
    await page.setViewport({ width: 1280, height: 720 });
    await checkCanvas(page, api, cases.portrait, open, root);
  }
  if (onlyHandoff || sizes.length) {
    await page.setViewport({ width: 1280, height: 720 });
    await checkHandoff(page, api, root, url, py);
  }
  if (onlyIssues || sizes.length) {
    await page.setViewport({ width: 1280, height: 720 });
    await checkIssues(page, api, root, url, py);
  }
  if (onlyClipboard || sizes.length) {
    await page.setViewport({ width: 1440, height: 1000 });
    await checkClipboard(page, api, cases.landscape, open);
  }
  if (onlyMarkers || sizes.length) {
    await page.setViewport({ width: 1280, height: 720 });
    await checkMarkers(page, api, cases, open);
  }
  if (onlyShortcuts || sizes.length) {
    await page.setViewport({ width: 1280, height: 720 });
    await checkShortcuts(page, api, cases.landscape, open);
  }
  if (!focused) await concurrentEditors({browser, root, url, py, pid:cases.landscape, api});
  assert.deepEqual(errors, []);
} catch (e) {
  console.error(
    errors,
    log,
    await page?.evaluate(() => document.body.innerText.slice(-650)),
  );
  throw e;
} finally {
  await browser?.close();
  server?.kill();
  await fs.rm(root, { recursive: true, force: true });
}
