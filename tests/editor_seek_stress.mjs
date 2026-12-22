// 区间连续右移压力核对。未压缩开发构建，便于拿到 React 原始报错与组件栈。
// 用法：node tests/editor_seek_stress.mjs [轮数] [每轮次数] [并行页数]
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {build} from 'esbuild';
import puppeteer from 'puppeteer-core';
import {findChromeExecutable} from '../tools/export_html_video.mjs';

const [rounds = 20, presses = 100, lanes = 4] = process.argv.slice(2).map(Number);
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'avs-seek-'));
const source = process.env.AVS_EDITOR_FIXTURES || '../剪辑台验证';
const {portrait: pid} = JSON.parse(await fs.readFile('tests/fixtures/editor/cases.json'));
const failures = [];
let server, browser;
try {
  await fs.cp(path.join(source, 'media'), path.join(root, 'media'), {recursive: true});
  await fs.cp(path.join(source, 'projects', pid), path.join(root, 'projects', pid), {recursive: true});
  const js = (await build({entryPoints: ['workbench/editor/app.tsx'], bundle: true, write: false, format: 'esm',
    jsx: 'automatic', jsxDev: true, define: {'process.env.NODE_ENV': '"development"'}, loader: {'.woff2': 'dataurl'},
    outdir: path.join(root, 'build')})).outputFiles.find(f => f.path.endsWith('.js')).text;
  server = spawn('.venv/bin/python', ['-u', 'tools/workbench.py', '--port', '0', '--root', root]);
  const url = await new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(Error('server timeout')), 10000);
    server.stdout.on('data', b => {
      const m = b.toString().match(/http:\/\/127\.0\.0\.1:\d+/);
      if (m) { clearTimeout(timer); ok(m[0]); }
    });
  });
  browser = await puppeteer.launch({executablePath: findChromeExecutable(), headless: true,
    args: ['--mute-audio', '--disable-background-networking']});
  let next = 0;
  await Promise.all(Array.from({length: lanes}, async () => {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    page.on('pageerror', e => failures.push(e.stack || e.message));
    page.on('console', m => {
      if (m.type() === 'error' && /Maximum update|React|component/.test(m.text())) failures.push(m.text());
    });
    await page.setRequestInterception(true);
    page.on('request', r => /editor\/build\/app\.js/.test(r.url())
      ? r.respond({contentType: 'text/javascript', body: js}) : r.continue());
    while (next < rounds) {
      const round = next++;
      await page.goto('about:blank');
      await page.goto(`${url}/assets/editor/index.html?project=${pid}`);
      const start = 300;
      await page.evaluate((id, frame) => localStorage.setItem(`avs:${id}:workspace`, JSON.stringify({frame})), pid, start);
      await page.reload();
      await page.waitForSelector('.clip');
      await page.keyboard.press('i');
      // 奇数轮在页面内连发，偶数轮走真实键盘通道。
      if (round % 2) await page.evaluate(n => {
        for (let i = 0; i < n; i++) window.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true}));
      }, presses);
      else await Promise.all(Array.from({length: presses}, () => page.keyboard.press('ArrowRight')));
      await page.keyboard.press('o');
      await new Promise(done => setTimeout(done, 300));
      const saved = await page.evaluate(id => JSON.parse(localStorage.getItem(`avs:${id}:workspace`)), pid);
      if (saved.frame !== start + presses || saved.loop?.[1] !== start + presses + 1)
        failures.push(`round ${round}: expected ${start + presses}, got frame ${saved.frame}, loop ${saved.loop}`);
    }
  }));
  console.log(`${rounds} rounds x ${presses}, failures ${failures.length}`);
  assert.deepEqual([...new Set(failures)].slice(0, 6), []);
} finally {
  await browser?.close();
  server?.kill();
  await fs.rm(root, {recursive: true, force: true});
}
