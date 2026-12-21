import assert from 'node:assert/strict';

export async function checkRipple(page, api, pid, open) {
  const read = () => api(pid, 'get', {}).timeline;
  const original = read();
  // Put the sound effect after the first caption, leaving a 25-frame gap.
  const prepared = api(pid, 'apply', {revision: original.revision,
    operations: [{op: 'move', id: 'fx', start: 100}]}).timeline;
  assert.ok(prepared);
  await open(pid);
  const click = async (action, selector) => {
    const [reply] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith('/edit/' + action)), page.click(selector),
    ]);
    assert.equal(reply.status(), 200);
    await page.waitForSelector('button[title="撤销"]:enabled');
  };
  const lock = '[data-track="sfx"] [title="锁定轨道"]';
  const caption = '.lane [data-id="caption"]';
  const choose = async () => {
    await page.click(caption);
    await page.click('.toolbar [title="波纹删除"]');
    await page.waitForSelector('dialog.ripple[open]');
  };
  const box = track => `dialog.ripple input[value="${track}"]`;
  await click('apply', lock);
  await choose();
  assert.ok(await page.$eval(box('sfx'), e => e.disabled && !e.checked));
  assert.ok(await page.$eval(box('video'), e => e.disabled && !e.checked));
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog.ripple[open]', {hidden: true});
  assert.equal(read().revision, prepared.revision + 1);
  await click('apply', lock);
  const before = read();
  await choose();
  assert.ok(await page.$eval(box('caption'), e => e.disabled && e.checked));
  assert.ok(await page.$eval(box('sfx'), e => !e.disabled && !e.checked));
  await page.click(box('sfx'));
  assert.match(await page.$eval('dialog.ripple', e => e.innerText), /前移 2 个片段/);
  await click('apply', 'dialog.ripple .primary');
  const after = read();
  assert.equal(after.revision, before.revision + 1);
  assert.deepEqual(after.clips, before.clips.filter(c => c.id !== 'caption').map(c =>
    ['caption','sfx'].includes(c.track) ? {...c, start: c.start - 75} : c));
  await click('undo', 'button[title="撤销"]');
  assert.deepEqual(read().clips, before.clips);
  console.log('ripple 75 frames, caption 75->0, fx 100->25, locks, overlap, cancel and undo ok');
}
