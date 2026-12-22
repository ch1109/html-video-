import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

const CREATE = `from tools import workbench_api as w
from pathlib import Path
import sys
w.create_project(Path(sys.argv[1]),dict(projectId=sys.argv[2],title='问题定位',width=640,height=360,fps=30,timingDriver='visual',audioPolicy='required',createStarterStoryboard=False))`;

// 真实素材注入黑场和削波，真实导出后从看片页跳进剪辑台；字幕越界在导出前拦下并可点击定位。
export async function checkIssues(page, api, root, url, py) {
  const pid = 'EDIT-ISSUES', dir = path.join(root, 'projects', pid);
  execFileSync(py, ['-c', CREATE, root, pid]);
  await fs.mkdir(path.join(dir, 'assets'), {recursive: true});
  const make = (source, args, name) =>
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', source, ...args, path.join(dir, 'assets', name)]);
  make('testsrc2=s=640x360:r=30:d=2', ['-pix_fmt', 'yuv420p'], 'live.mp4');
  make('color=black:s=640x360:r=30:d=1', ['-pix_fmt', 'yuv420p'], 'dark.mp4');
  make('sine=440:r=48000:d=3', ['-af', 'volume=-20dB'], 'tone.wav');
  make('aevalsrc=1.41*sin(2*PI*12000*t+PI/4):s=48000:d=0.5', [], 'loud.wav');
  const at = f => `projects/${pid}/assets/${f}`;
  const add = clip => ({op: 'add', clip});
  assert.ok(api(pid, 'apply', {revision: 0, operations: [
    add({id: 'a', kind: 'video', track: 'video', start: 0, duration: 40, src: at('live.mp4'), name: '开头'}),
    add({id: 'dark', kind: 'video', track: 'video', start: 40, duration: 20, src: at('dark.mp4'), name: '黑场'}),
    add({id: 'b', kind: 'video', track: 'video', start: 60, duration: 30, src: at('live.mp4'), name: '结尾', muted: true}),
    add({id: 'tone', kind: 'audio', track: 'voice', start: 0, duration: 60, src: at('tone.wav'), name: '底音'}),
    add({id: 'loud', kind: 'audio', track: 'sfx', start: 66, duration: 15, src: at('loud.wav'), name: '爆音'}),
    add({id: 'cap', kind: 'text', track: 'caption', start: 12, duration: 20, text: '越界字幕', x: 330}),
  ]}).timeline);
  const key = `avs:${pid}:workspace`;
  const head = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  const settled = (frame, selected) => page.waitForFunction((k, f, s) => {
    const w = JSON.parse(localStorage.getItem(k) || '{}');
    return w.frame === f && w.selected === s;
  }, {}, key, frame, selected);
  const toast = text => page.waitForFunction(s => document.querySelector('.toast')?.innerText.includes(s), {}, text);
  const exportNow = async () => {
    for (const b of await page.$$('button'))
      if ((await b.evaluate(e => e.innerText.trim())) === '导出') return b.click();
  };
  await page.goto(`${url}/assets/editor/index.html?project=${pid}`);
  await page.waitForSelector('.clip');
  await exportNow();
  await page.waitForSelector('.issues', {timeout: 60000});
  assert.match(await page.$eval('.issues li', e => e.innerText), /越界字幕[\s\S]*文字超出画布 · 第 12 至 31 帧/);
  await page.click('.issues li button');
  await settled(12, 'cap');
  if (process.env.AVS_SHOT) await page.screenshot({path: process.env.AVS_SHOT});
  assert.ok(api(pid, 'apply', {revision: 1, operations: [{op: 'delete', id: 'cap'}]}).timeline);
  await page.waitForFunction(() => !document.querySelector('.lane [data-id="cap"]'));
  await page.click('.issues li button');
  await toast('已被删除');
  await exportNow();
  await page.waitForFunction(() => /进入审片|未完成/.test(document.body.innerText), {timeout: 90000});

  const checks = JSON.parse(await fs.readFile(path.join(dir, 'checks/output.json'))).checks;
  assert.ok(checks.find(x => x.name === 'clipping').value >= 0, JSON.stringify(checks));
  const open = async kind => {
    await page.goto('about:blank');
    await page.goto(`${url}/#watch/${pid}`);
    const link = `a[href*="editor/index.html"][href*="kind=${kind}"]`;
    await page.waitForSelector(link);
    const href = await page.$eval(link, a => a.href);
    await page.evaluate(s => document.querySelector(s).click(), link);
    await page.waitForSelector('.clip');
    return Number(new URL(href).searchParams.get('frame'));
  };
  assert.equal(await open('black'), 40);
  await settled(40, 'dark');
  assert.ok(!page.url().includes('kind='));
  const loud = await open('peak');
  assert.ok(loud >= 63 && loud <= 69, `peak ${loud}`);
  await settled(loud, 'loud');

  await checkVariants(page, url, pid, dir);

  // 之后移动和删除片段，旧版本的问题仍要说清楚。
  const revision = api(pid, 'get', {}).timeline.revision;
  assert.ok(api(pid, 'apply', {revision, operations: [{op: 'trim', id: 'dark', start: 45}]}).timeline);
  await open('black');
  await toast('已被剪掉');
  await settled(45, 'dark');
  assert.ok(api(pid, 'apply', {revision: revision + 1, operations: [{op: 'delete', id: 'dark'}]}).timeline);
  await open('black');
  await toast('已被删除');
  assert.equal((await head()).selected, '');
  console.log('layout, black and peak findings open the right clip', loud);
}

// 从看片页的下载窗口另存：没有字幕时说明原因，无配音版生成后可下载，主版本不变。
async function checkVariants(page, url, pid, dir) {
  const record = async () => JSON.parse(await fs.readFile(path.join(dir, 'project.json'))).exports.at(-1);
  // 下载窗口在验收后才出现。这里只改临时项目的状态，结束后还原。
  const file = path.join(dir, 'project.json');
  const status = async (value, approval) => {
    const cfg = JSON.parse(await fs.readFile(file));
    const old = [cfg.status, cfg.approval];
    Object.assign(cfg, {status: value, approval});
    await fs.writeFile(file, JSON.stringify(cfg));
    return old;
  };
  const before = await record();
  const old = await status('approved', {version: before.version, sha256: before.sha256});
  const dialog = async () => {
    await page.goto('about:blank');
    await page.goto(`${url}/#watch/${pid}`);
    await page.waitForSelector('#wz-dl');
    await page.evaluate(() => document.querySelector('#wz-dl').click());
    await page.waitForSelector('.dl-more summary');
    await page.click('.dl-more summary');
  };
  await dialog();
  if (process.env.AVS_SHOT_DL) await page.screenshot({path: process.env.AVS_SHOT_DL});
  await page.click('[data-variant="no-subtitle"]');
  await page.waitForFunction(() => document.body.innerText.includes('没有独立字幕'));
  await page.click('[data-variant="no-voice"]');
  for (let i = 0; !(await record()).variants; i++) {
    assert.ok(i < 120, '无配音版未生成');
    await new Promise(done => setTimeout(done, 500));
  }
  const {variants, ...rest} = await record();
  assert.deepEqual(rest, before);
  assert.deepEqual(variants.map(v => v.kind), ['no-voice']);
  await dialog();
  const href = await page.$eval('.dl-more a[href*="no-voice"]', a => a.href);
  assert.equal(await page.evaluate(async u => (await fetch(u)).status, href), 200);
  await status(...old);
  console.log('no-voice file made and downloadable from the watch page');
}
