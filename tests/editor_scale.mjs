import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';

export async function scaleCheck(page, root, py, open) {
  await page.setViewport({width:1440,height:960});
  for (const count of [100,500,1000]) {
    const pid=`SCALE-${count}`;
    execFileSync(py,['-c',`from tools import workbench_api, edit
from pathlib import Path
import sys
root,pid,n=Path(sys.argv[1]),sys.argv[2],int(sys.argv[3])
workbench_api.create_project(root,dict(projectId=pid,title=pid,width=640,height=360,fps=30,timingDriver='silent',createStarterStoryboard=False))
ops=[dict(op='add',clip=dict(id=f'c{i}',track='title',kind='text',text=str(i),start=i*90,duration=60)) for i in range(n)]
edit.dispatch(root,pid,'apply',dict(revision=0,operations=ops))`,root,pid,String(count)]);
    await open(pid);
    const rect = selector=>page.$eval(selector,el=>el.getBoundingClientRect().toJSON());
    const paint = ()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const clip = '.lane [data-id="c0"]';
    const stats = {count};
    await paint();
    assert.equal(await page.$$eval('.lane .clip',els=>els.length),count);
    const bar = await rect('.ruler .bar');
    let start=performance.now();
    await page.mouse.click(bar.x+110,bar.y+7);
    await paint();
    stats.seekMs=Math.round(performance.now()-start);
    assert.notEqual(await page.$eval('.ruler .tracklabel',e=>e.textContent),'00:00:00');
    await page.click('.toolbar [title="适应窗口"]');
    const zoom = '[aria-label="时间线缩放"]';
    const setZoom = value=>page.$eval(zoom,(el,n)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,n);el.dispatchEvent(new Event('input',{bubbles:true}));},value);
    await setZoom('6');
    await paint();
    const before=(await rect('.ruler .bar')).width;
    start=performance.now();
    await page.click('.toolbar [title="放大"]');
    await paint();
    stats.zoomMs=Math.round(performance.now()-start);
    assert.ok((await rect('.ruler .bar')).width>before);
    await setZoom('12');
    await page.$eval('.scroll',el=>el.scrollLeft=0);
    await paint();
    const pos=await rect(clip);
    const x=pos.x+pos.width/2,y=pos.y+pos.height/2;
    await page.mouse.move(x,y);
    const response=page.waitForResponse(r=>r.url().endsWith('/edit/apply'));
    start=performance.now();
    await page.mouse.down();
    await page.mouse.move(x+60,y,{steps:5});
    await page.mouse.up();
    const result=await (await response).json();
    await paint();
    stats.dragSaveMs=Math.round(performance.now()-start);
    const c=result.timeline.clips.find(c=>c.id==='c0');
    assert.ok(c.start>0 && c.duration===60);
    console.log('timeline scale', JSON.stringify(stats));
  }
}
