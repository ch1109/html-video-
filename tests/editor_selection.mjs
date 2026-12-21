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
  console.log('Shift toggle, box, +15 frames, clip/track locks, single undo ok');
}
