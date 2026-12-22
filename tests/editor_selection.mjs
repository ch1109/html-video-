import assert from 'node:assert/strict';

export async function selection(page, read) {
  const clip = id => `.lane .clip[data-id="${id}"]`;
  const selected = () => page.$$eval('.lane .clip.selected', els => els.map(e => e.dataset.id));
  const rect = id => page.$eval(clip(id), e => e.getBoundingClientRect().toJSON());
  const action = async (name, act) => {
    const response = page.waitForResponse(r => r.url().endsWith('/edit/' + name));
    const [reply] = await Promise.all([response, act()]);
    assert.equal(reply.status(), 200);
    await page.waitForSelector('button[title="撤销"]:enabled');
  };
  const drag = async (x, y, endX, endY) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(endX, endY, {steps: 6});
    await page.mouse.up();
  };
  const shift = async id => {
    await page.keyboard.down('Shift');
    await page.click(clip(id));
    await page.keyboard.up('Shift');
  };
  await page.click(clip('name'));
  await shift('shade');
  assert.deepEqual(await selected(), ['name', 'shade']);
  await shift('shade');
  assert.deepEqual(await selected(), ['name']);
  await shift('shade');
  const checkMove = async (box = false) => {
    const before = read();
    const a = await rect('name');
    const x = a.x + 70, y = a.y + a.height / 2;
    await action('apply', () => drag(x, y, x + (a.width + 1) / 10, y));
    const after = read();
    assert.equal(after.revision, before.revision + 1);
    assert.deepEqual(after.clips, before.clips.map(c => ["name", "shade"].includes(c.id) || (box && c.track === "caption" && c.id !== "caption")
      ? {...c, start:c.start + 15} : c));
    await action('undo', () => page.click('button[title="撤销"]'));
    assert.deepEqual(read().clips, before.clips);
  };
  await checkMove();
  await page.click(clip('caption'));
  await action('apply', () => page.click('.toolbar [title="锁定"]'));
  const lock = '[data-track="motion"] [title="锁定轨道"]';
  await action('apply', () => page.click(lock));
  const a = await rect('name'), b = await rect('shade');
  await drag(a.right + 6, a.y + 8, a.x + 50, b.y + 8);
  assert.equal((await selected()).length, 5);
  await checkMove(true);
  await action('apply', () => page.click(lock));
  await page.click(clip('caption'));
  await action('apply', () => page.click('.toolbar [title="解锁"]'));
  await checkBatch(page, read, {clip, shift, action});
  console.log('Shift toggle, box, +15 frames, clip/track locks, single undo ok');
}

// 5 个片段里锁定 1 个：批量删除只删 4 个，批量音量只改音视频，每次一个修订、一次撤销还原。
async function checkBatch(page, read, {clip, shift, action}) {
  await page.click(clip('caption'));
  await action('apply', () => page.click('.toolbar [title="锁定"]'));
  const base = read();
  const others = ['name', 'shade', 'fx', base.clips.find(c => c.kind === 'video').id];
  await page.click(clip('name'));
  for (const id of ['caption', ...others.slice(1)]) await shift(id);
  assert.match(await page.$eval('.batch h3', e => e.innerText), /已选 5 个/);
  const undo = async () => {
    const before = read();
    await action('undo', () => page.click('button[title="撤销"]'));
    assert.deepEqual(read().clips, base.clips);
    assert.equal(before.revision, read().revision - 1);
  };
  const rev = read().revision;
  await action('apply', () => page.keyboard.press('Delete'));
  let now = read();
  assert.equal(now.revision, rev + 1);
  assert.deepEqual(now.clips, base.clips.filter(c => !others.includes(c.id)));
  await undo();
  await page.click(clip('name'));
  for (const id of ['caption', ...others.slice(1)]) await shift(id);
  await page.type('[aria-label="批量音量"]', '40');
  await page.type('[aria-label="批量不透明度"]', '50');
  if (process.env.AVS_SHOT) await page.screenshot({path: process.env.AVS_SHOT});
  const applied = read().revision;
  await action('apply', () => page.click('.batch .primary'));
  now = read();
  assert.equal(now.revision, applied + 1);
  for (const c of now.clips) {
    const old = base.clips.find(x => x.id === c.id), hit = others.includes(c.id);
    const sound = hit && ['audio', 'video'].includes(c.kind);
    const picture = hit && c.kind !== 'audio' && !old.keyframes?.opacity;
    assert.equal(c.volume, sound ? 0.4 : old.volume, c.id);
    assert.equal(c.opacity, picture ? 0.5 : old.opacity, c.id);
  }
  await undo();
  await page.click(clip('caption'));
  await action('apply', () => page.click('.toolbar [title="解锁"]'));
  console.log('batch delete keeps the locked clip, batch volume hits audio and video only');
}
