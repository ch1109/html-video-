// S29 阶段 3：① 上传中断后任务只有一条、文件不重不丢（AC-3.5）；② 四处显示同一个状态和主操作（AC-3.3）。
import {execFileSync, spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {findChromeExecutable} from '../tools/export_html_video.mjs';

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'avs-state-'));
const py = '.venv/bin/python', shots = process.env.AVS_SCREEN_PROOF;
let server, browser;
const start = port => new Promise((resolve, reject) => {
  server = spawn(py, ['-u', 'tools/workbench.py', '--port', String(port), '--root', root]);
  const timer = setTimeout(() => reject(new Error('工作台没有启动')), 15000);
  server.stdout.on('data', b => { const m = b.toString().match(/http:\/\/127\.0\.0\.1:(\d+)/); if (m) { clearTimeout(timer); resolve(Number(m[1])); } });
});
const stop = () => new Promise(done => { server.once('exit', done); server.kill(); });
const run = (code, ...args) => execFileSync(py, ['-c', `import json, sys
from pathlib import Path
from tools import ops_registry as o, workbench_api as api, workbench_feedback as fb, tasks
root = Path(sys.argv[1]); ctx = o.Ctx(caller="test", root=root)
call = lambda op, **a: o.call(op, a, ctx)["result"]
${code}`, root, ...args], {encoding: 'utf8'});

async function attachments(url, port) {
  const files = [];
  for (const name of ['a.txt', 'b.txt', 'c.txt']) {
    files.push(path.join(root, name));
    await fs.writeFile(files.at(-1), `素材 ${name}`);
  }
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  await page.setRequestInterception(true);
  let onPost = null; // (第几次 POST, 请求) → true 表示已处理
  page.on('request', async req => {
    if (req.method() !== 'POST' || !onPost || !(await onPost(req))) req.continue().catch(() => {});
  });
  // 服务端已经写完，但网页没收到回应
  const lose = async (req, file) => {
    // 浏览器不把上传的文件内容交给脚本，这里自己带上同一个文件
    const form = new FormData();
    if (file) form.append('file', new Blob([await fs.readFile(file)]), path.basename(file));
    const res = await fetch(req.url(), {method: 'POST', ...(file ? {body: form} : {headers: req.headers(), body: await req.fetchPostData()})});
    assert.ok(res.ok, await res.text());
    await req.abort('connectionreset');
    return true;
  };
  const open = async () => {
    await page.goto(`${url}/?r=${Math.random()}#inbox`);
    await page.waitForSelector('#idea');
  };
  const fill = async title => {
    await open();
    await page.evaluate(() => localStorage.clear());
    await open();
    await (await page.$('#attachments')).uploadFile(...files);
    await page.waitForFunction(() => document.querySelectorAll('[data-remove-file]').length === 3);
    await page.type('#idea', title);
    await page.click('#creation-form button[type=submit]');
    await page.waitForSelector('#confirm-idea');
  };
  const send = () => page.$eval('#confirm-idea', f => f.requestSubmit());
  const repick = async () => {
    await open();
    await (await page.$('#attachments')).uploadFile(...files);
    await page.waitForFunction(() => document.querySelectorAll('[data-remove-file]').length === 3);
  };
  const finish = async title => {
    await page.waitForSelector('#say-text');
    const tasks = (await (await fetch(`${url}/api/tasks`)).json()).tasks.filter(t => t.title === title);
    assert.equal(tasks.length, 1, `「${title}」应只有一条任务，实际 ${tasks.length}`);
    const names = (await fs.readdir(path.join(root, 'inbox', tasks[0].id))).sort();
    assert.deepEqual(names, ['a.txt', 'b.txt', 'c.txt'], `「${title}」素材应不重不丢：${names}`);
    onPost = null;
  };
  const cases = {
    async 重复点击() {
      await fill('重复点击');
      await page.evaluate(() => { const f = document.querySelector('#confirm-idea'); f.requestSubmit(); f.requestSubmit(); });
    },
    async 建单时断网() {
      await fill('建单时断网');
      onPost = req => { onPost = null; return lose(req); };
      await send();
      await page.waitForFunction(() => document.querySelector('#creation-form button[type=submit]') && !document.querySelector('#creation-form button[type=submit]').disabled);
      await page.click('#creation-form button[type=submit]');
      await page.waitForSelector('#confirm-idea');
      await send();
    },
    async 建单时刷新() {
      await fill('建单时刷新');
      let hit; const lost = new Promise(r => { hit = r; });
      onPost = async req => { onPost = null; await fetch(req.url(), {method: 'POST', headers: req.headers(), body: await req.fetchPostData()}); hit(); return true; };
      await send();
      await lost;
      await repick();
      await page.click('#creation-form button[type=submit]');
      await page.waitForSelector('#confirm-idea');
      await send();
    },
    async 上传时断网() {
      await fill('上传时断网');
      let n = 0;
      onPost = req => (++n === 3 ? lose(req, files[1]) : false);
      await send();
      await page.waitForSelector('#resume-upload:not([disabled])');
      await page.click('#resume-upload');
    },
    async 上传时刷新() {
      await fill('上传时刷新');
      let n = 0, hit; const held = new Promise(r => { hit = r; });
      onPost = req => { if (++n < 3) return false; hit(); return true; }; // 第二个文件一直没传完
      await send();
      await held;
      onPost = null;
      await repick();
      await page.click('#resume-upload');
    },
    async 上传时重启服务() {
      await fill('上传时重启服务');
      let n = 0;
      onPost = async req => { if (++n !== 3) return false; await stop(); await req.abort('connectionrefused'); return true; };
      await send();
      await page.waitForSelector('#resume-upload:not([disabled])');
      onPost = null;
      await start(port);
      await page.click('#resume-upload');
    },
  };
  const failed = [];
  for (const [title, go] of Object.entries(cases)) {
    try { await go(); await finish(title); console.log('ok', title); }
    catch (err) { onPost = null; failed.push(`${title}：${err.message.split('\n')[0]}`); console.log('失败', failed.at(-1)); }
  }
  await page.close();
  assert.deepEqual(failed, []);
}

// 一条已接手的任务和两版可播放的成片（成片登记先放在 rows.json）
const FILM = `import subprocess, hashlib
t = call("task.create", title="同一个状态", brief="四处一致", aspect="16:9", claim=True)
p = root / "projects" / t["projectId"]; (p / "exports").mkdir(exist_ok=True)
rows = []
for v in ("v001", "v002"):
    f = p / "exports" / f"{v}.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc=s=320x180:r=30:d=3", "-pix_fmt", "yuv420p", str(f)], check=True)
    rows.append(dict(version=v, path=f"exports/{v}.mp4", sha256=hashlib.sha256(f.read_bytes()).hexdigest(), renderedAt="2026-12-23T10:00:00"))
(root / "rows.json").write_text(json.dumps(rows))
print(t["projectId"])`;

async function sameEverywhere(url) {
  const pid = run(FILM).trim();
  const step = {
    制作中: ['', '制作中'],
    看片: [`c = json.loads((p / "project.json").read_text()); c.update(status="awaiting_review", exports=json.loads((root / "rows.json").read_text())[:1]); (p / "project.json").write_text(json.dumps(c))
(p / "checks").mkdir(exist_ok=True); (p / "checks" / "output.json").write_text(json.dumps(dict(status="pass", metrics=dict(sha256=c["exports"][-1]["sha256"]), checks=[dict(name=n, state="pass", value=None) for n in ("spec", "decode")])))
call("task.deliver", taskId=tid, version="v001", note="第一版")`, '做好了，等你看'],
    草稿: [`api.add_feedback(root, pid, dict(timeSec=1, fps=30, frame=30, exportVersion="v001", comment="标题大一点", draft=True))`, '还有 1 条意见没提交'],
    提交: [`api.submit_drafts(root, pid, dict(drafts=fb.load(p)))`, '已提交，等待接手'],
    接手: [`call("feedback.claim", projectId=pid)`, 'AI 修改中'],
    交回: [`c = json.loads((p / "project.json").read_text()); c.update(exports=json.loads((root / "rows.json").read_text())); (p / "project.json").write_text(json.dumps(c))
i = fb.load(p)[0]; call("feedback.complete", projectId=pid, claimId=i["revisionId"], version="v002", fixes=[dict(feedbackId=i["id"], note="标题放大", change=dict(startSec=0, endSec=2))])`, '改好了 1 处，等你确认'],
    退回: [`i = fb.load(p); fb.transition(i[0], "verified", by="user"); fb.save(p, i); tasks.transition(root, tid, "rejected", by="user", note="重做")`, '已退回，等待重做'],
    卡住: [`call("task.claim", taskId=tid, projectId=pid); c = json.loads((p / "project.json").read_text()); c.update(status="blocked"); (p / "project.json").write_text(json.dumps(c))`, '卡住了'],
  };
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  await page.setViewport({width: 1440, height: 900});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const at = async (hash, sel) => {
    await page.goto(`${url}/?r=${Math.random()}${hash}`);
    await page.waitForSelector(sel);
    return page.$eval(sel, el => ({label: (el.querySelector('.state-chip') || el.querySelector('.stage-state')).textContent, act: el.querySelector('[data-work]')?.textContent || null}));
  };
  for (const [name, [code, label]] of Object.entries(step)) {
    if (code) run(`pid = sys.argv[2]; p = root / "projects" / pid; tid = pid[2:]\n${code}`, pid);
    const ws = await (await fetch(`${url}/api/projects/${pid}/work-state`)).json();
    assert.equal(ws.label, label, name);
    const home = await at('#inbox', `[data-todo="${pid}"], [data-making="${pid}"]`);
    const film = await at('#videos', `.vid-tile[data-pid="${pid}"]`);
    const task = await at('#tasks', '.task-card');
    for (const seen of [home, film]) assert.deepEqual(seen, {label, act: ws.primary.label}, name);
    assert.equal(task.label, label);
    if (!ws.primary.href?.startsWith('#tasks')) assert.equal(task.act, ws.primary.label, name);
    if (ws.latest.version) {
      const watch = await at(`#watch/${pid}`, '.stage-strip');
      assert.ok(watch.label.endsWith(label), `${name} 看片页：${watch.label}`);
    }
    if (shots) for (const r of ['inbox', 'tasks', 'videos', ...(ws.latest.version ? [`watch/${pid}`] : [])]) {
      await page.goto(`${url}/?r=${Math.random()}#${r}`);
      await page.waitForSelector('.state-chip, .stage-strip');
      await page.screenshot({path: path.join(shots, `${name}-${r.split('/')[0]}.png`), fullPage: true});
    }
    console.log('ok', name, label, ws.primary.label);
  }
  assert.deepEqual(errors, []);
  // 看片页里新增意见后，阶段栏跟着变，不用刷新
  run(`pid = sys.argv[2]; p = root / "projects" / pid; c = json.loads((p / "project.json").read_text()); c.update(status="awaiting_review"); (p / "project.json").write_text(json.dumps(c)); call("task.deliver", taskId=pid[2:], version="v002", note="重做")`, pid);
  await at(`#watch/${pid}`, '.stage-strip');
  await page.waitForSelector('#wz-video');
  await page.keyboard.press('m');
  await page.type('#wz-text', '再亮一点');
  await page.click('#wz-compose button[type=submit]');
  await page.waitForFunction(() => document.querySelector('.stage-state').textContent.includes('还有 1 条意见没提交'));
}

// 作品外壳：换模式不丢版本和时间，旧地址都能打开，进剪辑台再回来停在同一刻。
async function shell(url) {
  const pid = run(FILM.replace('print(', `c = json.loads((p / "project.json").read_text()); c.update(status="awaiting_review", exports=rows); (p / "project.json").write_text(json.dumps(c))
(p / "checks").mkdir(exist_ok=True); (p / "checks" / "output.json").write_text(json.dumps(dict(status="pass", metrics=dict(sha256=rows[-1]["sha256"]), checks=[])))
print(`)).trim();
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  await page.setViewport({width: 1440, height: 900});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const at = async (v, t) => {
    await page.waitForFunction((v, t) => {
      const el = document.querySelector('#wz-video');
      return el?.readyState >= 1 && document.querySelector('#wz-ver')?.value === v && Math.abs(el.currentTime - t) <= 1 / 30 + 0.001;
    }, {}, v, t).catch(async () => assert.fail(`应停在 ${v} ${t}，实际 ${await page.evaluate(() => [location.href, document.querySelector('#wz-ver')?.value, document.querySelector('#wz-video')?.currentTime].join(' '))}`));
  };
  const step = name => page.click(`#work-shell [data-step="${name}"]`);
  await page.goto(`${url}/#watch/${pid}?v=v001&t=1.5`);
  await at('v001', 1.5);
  for (const [mode, sel] of [['brief', '.brief-page'], ['storyboard', '.sb-head'], ['delivery', '#dl-state']]) {
    await step(mode);
    await page.waitForSelector(sel);
    assert.equal(await page.$eval('#work-shell [aria-current]', a => a.dataset.step), mode);
    assert.equal((await page.$$('#main-canvas :is(#wz-back, #rv-proj-switch, #sb-proj-switch)')).length, 0, `${mode} 页内不应再有返回或换作品`);
    await step('watch');
    await at('v001', 1.5);
  }
  await page.click('#work-shell .more-menu summary');
  await step('pro');
  await page.waitForSelector('#rv-video-main');
  await page.waitForFunction(() => document.querySelector('#rv-video-main').readyState >= 1 && Math.abs(document.querySelector('#rv-video-main').currentTime - 1.5) < 0.04);
  assert.equal(await page.$eval('#wz-ver', s => s.value), 'v001');
  for (const [mode, sel] of [['compare', '#rv-video-b'], ['contacts', '#rv-mode-seg [data-mode=contacts].active'], ['single', '#rv-video-main']]) {
    await page.click(`#rv-mode-seg [data-mode="${mode}"]`);
    await page.waitForSelector(sel);
  }
  for (const [tab, sel] of [['feedback', '#fb-form'], ['checks', '#rv-rerun-check'], ['delivery', '#rv-deliver-draft'], ['info', '#rv-open-static']]) {
    await page.click(`#rv-side-tabs [data-tab="${tab}"]`);
    await page.waitForSelector(sel);
  }
  if (shots) await page.screenshot({path: path.join(shots, 'shell-pro.png')});
  await page.click('#rv-back');
  await at('v001', 1.5);
  console.log('ok 五个模式与专业工具');
  assert.match(await page.$eval('.stage-old', b => b.textContent), /回到最新/);
  await page.click('.stage-old');
  await at('v002', 1.5);
  for (const width of [1440, 1024, 768]) {
    await page.setViewport({width, height: 900});
    for (const r of [`watch/${pid}`, `brief/${pid}`, `storyboard/${pid}`, 'assets', 'toolbox']) {
      await page.evaluate(h => { location.hash = h; }, `#${r}`);
      await new Promise(ok => setTimeout(ok, 500));
      const m = await page.evaluate(() => ({over: document.documentElement.scrollWidth > innerWidth, shell: document.querySelector('#work-shell').offsetHeight, stage: document.querySelector('.wz-stage')?.offsetWidth}));
      assert.ok(!m.over, `${width} ${r} 横向溢出`);
      if (width === 1440) { assert.ok(m.shell <= 88, `顶栏高 ${m.shell}`); if (m.stage) assert.ok(m.stage >= 820, `画面区宽 ${m.stage}`); }
      if (shots) await page.screenshot({path: path.join(shots, `shell-${r.split('/')[0]}-${width}.png`)});
    }
  }
  await page.setViewport({width: 1440, height: 900});
  console.log('ok 宽度');
  for (const [hash, sel, nav] of [['#storyboard', '.vid-grid', 'videos'], ['#review', '.vid-grid', 'videos'], ['#shot', '.vid-grid', 'videos'], [`#storyboard/${pid}`, '.sb-head', 'videos'], [`#shot/${pid}`, '.sb-head', 'videos'], [`#review/${pid}`, '#rv-video-main', 'videos'],
    ['#assets', '#ast-subtabs', 'assets'], ['#library', '#ast-subtabs', 'assets'], ['#media', '#ast-subtabs', 'assets'], ['#media?tab=refs', '#ast-subtabs [data-tab=refs].active', 'assets'], ['#projects', '#proj-view-seg', 'toolbox'], ['#toolbox', '#topbar-tabs .active[data-tab=toolbox]', 'toolbox'], ['#system', '.sys-list', 'toolbox'], [`#watch/${pid}?from=tasks`, '#wz-video', 'tasks']]) {
    await page.goto('about:blank');
    await page.goto(`${url}/${hash}`);
    await page.waitForSelector(sel).catch(() => assert.fail(`${hash} 没打开`));
    assert.equal(await page.$eval('.nav-item.active', b => b.dataset.route), nav, hash);
    if (hash.startsWith('#review/')) assert.ok(page.url().includes('step=pro'), page.url());
  }
  console.log('ok 旧地址');
  const roundTrip = async t => {
    await page.goto('about:blank');
    await page.goto(`${url}/#watch/${pid}?v=v002&t=${t}`);
    await at('v002', t);
    await step('edit');
    await page.waitForSelector('.clip');
    await page.waitForFunction(() => location.search.includes('version=v002') && !location.search.includes('frame'));
    await new Promise(ok => setTimeout(ok, 600));
    await page.click('header a[title="回看片"]');
    await page.waitForSelector('#wz-video');
    await at('v002', t);
  };
  await roundTrip(2);
  run(`from tools import edit
pid = sys.argv[2]
t = edit.dispatch(root, pid, "get", {})["timeline"]
c = next(c for c in t["clips"] if c["track"] == "video")
print(edit.dispatch(root, pid, "apply", dict(revision=t["revision"], operations=[dict(op="move", id=c["id"], start=c["start"] + 15)]))["timeline"]["revision"])`, pid);
  await roundTrip(2);
  await roundTrip(0.1);
  await page.waitForSelector('#wz-cut-summary');
  assert.match(await page.$eval('#wz-cut-summary', x => x.innerText), /剪辑台有还没导出的改动/);
  await step('delivery');
  await page.waitForSelector('#dl-state');
  assert.match(await page.$eval('#dl-state', x => x.innerText), /最新版，还没验收[\s\S]*没导出的改动/);
  await page.select('#wz-ver', 'v001');
  await page.waitForFunction(() => document.querySelector('#dl-state').innerText.includes('这是旧版'));
  console.log('ok 剪辑往返与交付说明');
  assert.deepEqual(errors, []);
}

try {
  execFileSync(py, ['-c', 'from tools import edit; edit.build_ui()']);
  await fs.cp('workbench', path.join(root, 'workbench'), {recursive: true});
  await fs.mkdir(path.join(root, 'system/registry'), {recursive: true});
  await fs.writeFile(path.join(root, 'system/registry/index.json'), '{"styles":[]}');
  const port = await start(0), url = `http://127.0.0.1:${port}`;
  browser = await puppeteer.launch({executablePath: findChromeExecutable(), headless: true, args: ['--mute-audio', '--disable-background-networking']});
  const only = process.argv[2];
  if (!only || only === 'attach') await attachments(url, port);
  if (!only || only === 'state') await sameEverywhere(url);
  if (!only || only === 'shell') await shell(url);
  console.log('{"ok":true,"e2e":"work-state"}');
} finally {
  await browser?.close();
  server?.kill();
  await fs.rm(root, {recursive: true, force: true});
}
