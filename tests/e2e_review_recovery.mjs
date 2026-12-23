import {execFileSync,spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {findChromeExecutable} from '../tools/export_html_video.mjs';

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'avs-recover-'));
const proofs = process.env.AVS_SCREEN_PROOF;
const py = '.venv/bin/python';
const source = 'projects/P-TASK-20261216-01';
const pid = 'BAY-STUDY';
const project = path.join(root, 'projects', pid);
let server, browser;
try {
  await fs.mkdir(path.join(project,'exports'), {recursive:true});
  const config = JSON.parse(await fs.readFile(path.join(source,'project.json'),'utf8'));
  const exports = config.exports.slice(0,2);
  config.projectId = pid;
  config.title = '潮汐来信';
  config.tags = [];
  config.exports = [];
  async function expose(index) {
    const entry = exports[index];
    await fs.copyFile(path.join(source,entry.path),path.join(project,entry.path));
    config.exports.push(entry);
    if (index===1) {
      await fs.cp(path.join(source,'checks'),path.join(project,'checks'),{recursive:true});
      await fs.cp(path.join(source,'plan'),path.join(project,'plan'),{recursive:true});
      await fs.copyFile(path.join(source,'output_video.html'),path.join(project,'output_video.html'));
    }
    await fs.writeFile(path.join(project,'project.json'),JSON.stringify(config));
  }
  await expose(0);
  await fs.cp('workbench',path.join(root,'workbench'),{recursive:true});
  await fs.mkdir(path.join(root,'system/registry'),{recursive:true});
  await fs.writeFile(path.join(root,'system/registry/index.json'),'{"styles":[]}');
  const op = (name,args={}) => JSON.parse(execFileSync(py,['-c',[
    'import json, sys', 'from pathlib import Path', 'from tools import ops_registry as o',
    'print(json.dumps(o.call(sys.argv[1],json.loads(sys.argv[2]),o.Ctx(caller="test",root=Path(sys.argv[3])))["result"]))'
  ].join('\n'), 'feedback.'+name, JSON.stringify({projectId:pid, ...args}),root],{encoding:'utf8'}));
  server = spawn(py,['-u','tools/workbench.py','--port','0','--root',root]);
  let stderr='';
  server.stderr.on('data', data => {stderr=(stderr+data).slice(-3200);});
  const url = await new Promise((resolve,reject) => {
    const timer = setTimeout(()=>reject(new Error('workbench setup timeout')),10000);
    server.stdout.on('data', b=>{const m = b.toString().match(/http:\/\/127\.0\.0\.1:\d+/); if(m){ clearTimeout(timer);resolve(m[0]); }});
    server.on('exit',()=>{clearTimeout(timer);reject(new Error('workbench exited'))});
  });
  browser = await puppeteer.launch({executablePath:findChromeExecutable(),headless:true,args:['--mute-audio','--disable-background-networking']});
  const page = await browser.newPage();
  page.setDefaultTimeout(13500);
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  const snapshot = async name => {
    if(proofs) await page.screenshot({path:path.join(proofs,name+'.png')});
  };
  await page.setViewport({width:1440,height:930});
  await page.goto(url+'/#watch/'+pid);
  await page.waitForSelector('#wz-video');
  await page.$eval('#wz-video',v=>{v.pause();v.currentTime=6.25;});
  await page.waitForFunction(()=>!document.querySelector('#wz-video').seeking);
  await page.keyboard.press('m');
  await page.type('#wz-text','把开头的碎光再减一点。');
  await page.click('#wz-compose button[type=submit]');
  await page.waitForSelector('#wz-send');
  assert.equal(op('resume').ready.length,0);
  await page.goto(url+'/#inbox');
  await page.waitForSelector('[data-todo] [data-work]');
  await page.click('#home-review');
  await page.waitForFunction(()=>document.querySelector('.todo-thumb video')?.readyState>=2 || !!document.querySelector('.todo-thumb img'));
  await snapshot('home-draft');
  await page.click('#home-films');
  await page.waitForSelector('[data-filter=draft]');
  await page.click('[data-filter=draft]');
  assert.equal(await page.$$eval('.vid-grid .vid-tile',nodes=>nodes.length),1);
  await page.click('[data-open]');
  await page.waitForSelector('#wz-send');
  await page.click('#wz-send');
  await page.waitForSelector('#wz-pending');
  const batch = op('claim',op('resume').claimArgs);
  assert.equal(batch.claimed.length,1);
  await page.click('#wz-pending');
  await page.waitForSelector('[data-take-back]');
  await page.$eval('#wz-video',v=>{v.pause();v.currentTime=8.5;window.originalPlayer=v;});
  await page.waitForFunction(()=>!document.querySelector('#wz-video').seeking);
  await expose(1);
  op('complete',{claimId:batch.claimId, version:'v002',fixes:[{feedbackId:batch.claimed[0].id,note:'开场减少碎光，船的运动保持不变。'}]});
  await page.click('#wz-pending');
  await page.waitForSelector('#wz-to-confirm');
  assert.ok(await page.evaluate(()=>document.querySelector('#wz-video')===window.originalPlayer && Math.abs(window.originalPlayer.currentTime-8.5)<.03));
  assert.equal(await page.$eval('#wz-ver', s=>s.value), 'v001');
  assert.ok(await page.$eval('#wz-ver option[value="v002"]', o=>o.textContent.includes('最新')));
  await page.waitForFunction(() => !document.querySelector('#toast-stack')?.innerText.trim());
  assert.ok(await page.$eval('#wz-cut-summary', n => n.innerText.includes('旧版本') && !n.innerText.includes('终检报告')));
  await snapshot('new-cut');
  await page.click('#wz-jump-latest');
  await page.waitForFunction(()=>document.querySelector('#wz-ver').value==='v002');
  await page.waitForFunction(()=>{const v=document.querySelector('#wz-video');return v.readyState>=2 && !v.seeking && Math.abs(v.currentTime-8.5)<.04});
  assert.ok(await page.$eval('#wz-resume',b=>b.hidden));
  for(const width of [390, 768, 1440]) {
    await page.setViewport({width,height:width===390?844:930});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1), 'overflow at '+width);
    await snapshot('review-'+width);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS home draft, filtered library, hidden draft, resume, handoff, verified cut, paused player preserved, version jump, 390/768/1440');
} catch(e) {
  if(browser){const all=await browser.pages();const p=all.at(-1);console.error(p.url(),(await p.evaluate(()=>document.body.innerText)).slice(-450));}
  throw e;
} finally {
  if(browser)await browser.close();
  if(server)server.kill('SIGTERM');
  await fs.rm(root,{recursive:true,force:true});
}
