// Three independent editor windows, one real AI writer in another process.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';

export async function concurrentEditors({ browser, root, url, py, pid, api }) {
  const home = `${url}/assets/editor/index.html?project=${pid}`;
  const before = api(pid, 'get', {}).timeline;
  const revision = before.revision;
  const patch = (text) => ({op:'update', id:'caption', patch:{text}});
  const pages = [], held = [], errors = [];
  const windows = new Set();
  const control = await browser.target().createCDPSession();
  const ai = spawn(py, ['-u', '-c', `from tools import edit
from pathlib import Path
import sys,json
root,pid = Path(sys.argv[1]),sys.argv[2]
doc=edit.dispatch(root,pid,'get',{})
assert not doc['aiScope']
print(doc['timeline']['revision'])
try: print(json.dumps(edit.dispatch(root,pid,'apply',json.loads(input()))))
except edit.Error as e: print(json.dumps({'code':e.code}))`,root,pid], {stdio:['pipe','pipe','inherit']});
  const lines = createInterface({input:ai.stdout})[Symbol.asyncIterator]();
  const done = once(ai, 'exit');
  const input = '.inspector .field textarea';
  const draft = async (p) => p.$eval('.recover textarea', el => el.value);
  try {
    assert.equal(Number((await lines.next()).value), revision);
    for (let i=0; i<3; i++) {
      const blank = `about:blank#editor-${i}`;
      const {targetId} = await control.send('Target.createTarget', {url:blank,newWindow:true});
      windows.add((await control.send('Browser.getWindowForTarget', {targetId})).windowId);
      const target = await browser.waitForTarget(t => t.type()==='page' && t.url()===blank,{timeout:8000});
      const p = await target.page();
      pages.push(p);
      p.setDefaultTimeout(10000);
      p.on('pageerror', e=>errors.push(e.message));
      await p.setViewport({width:1280,height:800});
      await p.goto(home,{waitUntil:'domcontentloaded'});
      await p.waitForSelector('[data-id="caption"]');
      await p.click('[data-id="caption"]');
      await p.waitForSelector(input);
      await p.setRequestInterception(true);
      const first = p.waitForRequest(r=>r.url().endsWith('/edit/apply'));
      p.on('request', r => {
        if (!held[i] && r.url().endsWith('/edit/apply')) held[i]=r;
        else void r.continue();
      });
      await p.$eval(input,el=>el.select());
      await p.keyboard.type(`manual-${i}`);
      await p.$eval(input,el=>el.blur());
      const req = await first;
      assert.equal(JSON.parse(req.postData()).revision,revision);
    }
    const responses = pages.map(p=>p.waitForResponse(r=>r.url().endsWith('/edit/apply')));
    assert.equal(windows.size, 3);
    ai.stdin.end(JSON.stringify({revision,operations:[patch('ai')]})+'\n');
    await Promise.all(held.map(r=>r.continue()));
    const robot = JSON.parse((await lines.next()).value);
    assert.equal((await done)[0],0);
    const results = await Promise.all(responses);
    const codes = results.map(r=>r.status());
    for (const r of results) if (r.status()===409) assert.equal((await r.json()).code,'EDIT_CONFLICT');
    if (!robot.timeline) assert.equal(robot.code,'EDIT_CONFLICT');
    assert.deepEqual([...codes,robot.timeline?200:409].sort(),[200,409,409,409]);
    const live = api(pid,'get',{}).timeline;
    assert.equal(live.revision,revision+1);
    assert.equal(live.history.length,before.history.length+1);
    const winner = robot.timeline?'ai':`manual-${codes.indexOf(200)}`;
    assert.equal(live.clips.find(c=>c.id==='caption').text,winner);
    const losers = pages.filter((p,i)=>codes[i]===409);
    for (const p of losers) {
      await p.bringToFront();
      await p.waitForSelector('.recover');
      assert.equal(await draft(p),`manual-${pages.indexOf(p)}`);
      assert.ok((await p.$eval('.recover',el=>el.innerText)).includes(winner));
    }
    const keep = losers[0];
    await keep.bringToFront();
    await keep.reload({waitUntil:'domcontentloaded'});
    await keep.waitForSelector('.recover');
    const raw = `manual-${pages.indexOf(keep)}`;
    assert.equal(await draft(keep),raw);
    console.log('four writers',winner,'revision',live.revision,'drafts',losers.length,'reload ok');
    await keep.$eval('.recover textarea', el=>el.select());
    await keep.keyboard.type('revised-draft');
    const owner = losers[1];
    await owner.bringToFront();
    await owner.$eval('.recover .line',el=>Array.from(el.querySelectorAll('button')).find(b=>b.innerText==='采用工程内容').click());
    await owner.waitForSelector('.recover',{hidden:true});
    const lock = owner.waitForResponse(r=>r.url().endsWith('/edit/apply'));
    await owner.click('[title="锁定片段"]');
    assert.equal((await lock).status(),200);
    await keep.bringToFront();
    await keep.waitForFunction(()=>document.querySelector('.recover .primary')?.disabled, {timeout:6000});
    assert.equal(await draft(keep),'revised-draft');
    assert.match(await keep.$eval('.recover', el=>el.innerText), new RegExp(`工程当前内容 · R${revision+2}`));
    await keep.reload({waitUntil:'domcontentloaded'});
    await keep.waitForSelector('.recover .primary:disabled');
    assert.equal(await draft(keep),'revised-draft');
    const locked = api(pid,'get',{}).timeline;
    assert.equal(locked.revision,revision+2);
    assert.equal(api(pid,'apply',{revision:locked.revision,operations:[patch('blocked')]}).code,'EDIT_LOCKED');
    assert.deepEqual(api(pid,'get',{}).timeline,locked);
    assert.deepEqual(errors,[]);
    console.log('live lock, preserved draft and AI rejection ok');
  } finally {
    if (ai.exitCode===null) ai.kill();
    await Promise.all(pages.map(p=>p.close()));
    await control.detach();
  }
}
