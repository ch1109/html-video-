import puppeteer from 'puppeteer-core';
import {findChromeExecutable} from '../../tools/export_html_video.mjs';
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {pathToFileURL} from 'node:url';
const folder=path.resolve(process.argv[2] || 'quality/v3'),url=pathToFileURL(path.join(folder,'index.html')).href;
const browser=await puppeteer.launch({headless:true,executablePath:findChromeExecutable(),args:['--disable-background-networking','--no-first-run','--mute-audio']});
try {
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewport({width:1440,height:960});await page.goto(url);const total=await page.$$eval('aside button',a=>a.length);assert.equal(total,6);
 for(let i=0;i<total;i++){
  await page.click('aside button:nth-child('+(i+1)+')');await page.waitForFunction(()=>document.querySelector('#now').readyState>=1);
  await page.click('#jump');await page.waitForFunction(()=>[...document.querySelectorAll('video')].every(v=>!v.paused&&v.readyState>=2)&&Math.abs(document.querySelector('#now').currentTime-document.querySelector('#before').currentTime)<.19,{timeout:10000});
  await page.click('#play');assert.ok(await page.$eval('#now',e=>e.paused));if(i===1){await page.click('#switch');assert.deepEqual(await page.$$eval('video',v=>v.map(e=>e.muted)),[false,true]);await page.screenshot({path:path.join(folder,'compare.png')})}
  await page.click('#compare');assert.equal(await page.$eval('#before',e=>e.hidden),true)
 }
 await page.click('aside button:first-child');await page.waitForFunction(()=>document.querySelector('#now').readyState>=1);await page.screenshot({path:path.join(folder,'desktop.png')});await page.setViewport({width:390,height:844,isMobile:true});await page.reload();await page.waitForFunction(()=>document.querySelector('#now').readyState>=1);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(folder,'phone.png'),fullPage:true});assert.deepEqual(errors,[]);console.log('6 films, paired playback, version switching, sound switch, phone and desktop OK')
} finally {await browser.close()}
