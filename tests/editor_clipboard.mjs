import assert from 'node:assert/strict';

export async function checkClipboard(page, api, pid, open) {
  const read = () => api(pid, 'get', {}).timeline;
  const before = read();
  const other = before.clips.find(c => c.track === 'caption' && c.start === 75);
  const initial = api(pid, 'apply', {revision: before.revision, operations: [
    {op:'update', id:'circle', patch:{fx:'glow', group:'pair'}},
    {op:'update', id:'music', patch:{group:'pair'}},
    {op:'rangeGain', id:'music', start:30, end:60, gain:0.5},
    {op:'update', id:other.id, patch:{previous:'caption', transition:'left', transitionMode:'motion', transitionFrames:6}},
  ]}).timeline;
  assert.ok(initial);
  await open(pid);
  const clip = id => `.lane .clip[data-id="${id}"]`;
  const action = async (name, gesture) => {
    const [reply] = await Promise.all([page.waitForResponse(r => r.url().endsWith('/edit/' + name)), gesture()]);
    assert.equal(reply.status(), 200);
    await page.waitForSelector('button[title="撤销"]:enabled');
  };
  const undo = () => action('undo', () => page.click('button[title="撤销"]'));
  const key = async (mod, letter) => {
    await page.keyboard.down(mod);
    await page.keyboard.press(letter);
    await page.keyboard.up(mod);
  };
  const ids = ['circle', 'music', 'caption', other.id];
  await page.click(clip(ids[0]));
  await page.keyboard.down('Shift');
  for (const id of ids.slice(1)) await page.click(clip(id));
  await page.keyboard.up('Shift');
  await page.click('.toolbar [title="复制"]');
  await page.waitForSelector('.toolbar [title="粘贴"]:enabled', {timeout:1500});
  assert.deepEqual(read(), initial);
  const {x,y,width} = await page.$eval('.ruler .bar', e => e.getBoundingClientRect().toJSON());
  await page.mouse.click(x + (width - 24) / 5, y + 5);
  await page.keyboard.press('Escape');
  const seen = new Set(initial.clips.map(c => c.id));
  const groups = new Set(['pair']);
  for (const gesture of [() => page.click('.toolbar [title="粘贴"]'), () => key('Control','v')]) {
    await action('apply', gesture);
    const after = read();
    assert.deepEqual(after.clips.slice(0,initial.clips.length), initial.clips);
    const copies = after.clips.slice(initial.clips.length);
    assert.equal(copies.length, ids.length);
    const source = initial.clips.filter(c => ids.includes(c.id));
    const group = copies[0].group;
    assert.ok(group && !groups.has(group));
    groups.add(group);
    copies.forEach((c,i) => {
      assert.ok(c.id && !seen.has(c.id));
      seen.add(c.id);
      const old = source[i];
      const expected = {...old, id:c.id, start:old.start + 30, name:(old.name || '片段') + ' 副本', locked:false};
      if (old.group) expected.group = group;
      if (old.previous) expected.previous = copies[source.findIndex(item => item.id === old.previous)].id;
      assert.deepEqual(c, expected);
    });
    await undo();
    assert.deepEqual(read().clips, initial.clips);
  }
  const lock = '[data-track="motion"] [title="锁定轨道"]';
  await action('apply', () => page.click(lock));
  const locked = read();
  await page.click('.toolbar [title="粘贴"]');
  await page.waitForFunction(() => document.querySelector('.toast')?.innerText.includes('未粘贴任何片段'));
  assert.deepEqual(read(), locked);
  await action('apply', () => page.click(lock));
  await page.click(clip(other.id));
  const input = '.inspector .field textarea';
  await page.waitForSelector(input);
  assert.ok(await page.$eval(input, el => ['c', 'v'].every(key =>
    el.dispatchEvent(new KeyboardEvent('keydown', {key, ctrlKey:true, bubbles:true, cancelable:true})))));

  await key('Meta','c');
  await action('apply', () => key('Meta','v'));
  const single = read().clips.at(-1);
  assert.equal(single.text, other.text);
  for (const k of ['previous','transition','transitionMode','transitionFrames']) assert.ok(!(k in single));
  await undo();
  await page.click(clip('circle'));
  await action('apply', () => page.click('.toolbar [title="紧接复制"]'));
  assert.equal(read().clips.at(-1).start, 150);
  await undo();
  console.log('clipboard 4 clips x2, +30 frames, fresh IDs/groups, effects, curves, gain, transition, undo, lock, input and duplicate ok');
}
