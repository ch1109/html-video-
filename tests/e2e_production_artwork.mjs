import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const run=promisify(execFile);
const root=await fs.mkdtemp(path.join(os.tmpdir(),'avs-produced-'));
const project=path.join(root,'projects','DEMO'),folder=path.join(project,'previews','storyboard');
let proc, browser;
try {
  await fs.mkdir(folder,{recursive:true});
  await fs.writeFile(path.join(project,'project.json'),JSON.stringify({projectId:'DEMO',title:'制作分镜同步测试',status:'created',delivery:{width:1080,height:1920,fps:30}}));
  await fs.cp('workbench',path.join(root,'workbench'),{recursive:true});
  proc=spawn('.venv/bin/python',['-u','tools/workbench.py','--root',root,'--port','0']);
  proc.stderr.on('data',buf=>{if(buf.toString().includes('Traceback'))console.error(buf.toString())});
  const url=await new Promise((ok,no)=>{
    const timer=setTimeout(()=>no(Error('fixture startup')),5500);
    proc.stdout.on('data',buf=>{const m=buf.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);ok(m[0]);}});
    proc.on('exit',()=>{clearTimeout(timer);no(Error('fixture server exited'))});
  });
  browser=await puppeteer.launch({channel:'chrome',headless:true});const page=await browser.newPage();page.setDefaultTimeout(13000);const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url+'/#storyboard/DEMO');await page.waitForSelector('.board-host',{timeout:13000});
  const render=async(name,width,color)=>{
    const png=await page.evaluate(({width,color})=>{const c=document.createElement('canvas');c.width=width;c.height=140;const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,width,140);return c.toDataURL().split(',')[1];},{width,color});
    await fs.writeFile(path.join(folder,name),Buffer.from(png,'base64'));
  };
  await render('S10.png',230,'#009944');await render('S2.png',210,'#ff4488');
  await page.waitForFunction(()=>document.querySelector('.made-row img')?.naturalWidth===210);
  assert.deepEqual(await page.$$eval('.made-row img',imgs=>imgs.map(i=>i.alt)),['S2','S10']);
  await page.click('.made-row button');await page.waitForFunction(()=>document.querySelector('.made-view img')?.naturalWidth===210);
  await render('S2.png',320,'#334499');await page.waitForFunction(()=>document.querySelector('.made-view img')?.naturalWidth===320);
  await page.click('#made-next');await page.waitForFunction(()=>document.querySelector('.made-view img')?.naturalWidth===230);
  assert.deepEqual(errors,[]);console.log('PASS: new artwork, natural order, open preview replacement, next frame without reloading');
} finally {await browser?.close();proc?.kill('SIGTERM');await fs.rm(root,{recursive:true,force:true});}
