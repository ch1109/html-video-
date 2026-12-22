import assert from 'node:assert/strict';

// Use the 150-frame fixture at a scale where one frame is inside the snap radius.
export async function checkSnap(page, read) {
  const rect = selector => page.$eval(selector, el => el.getBoundingClientRect().toJSON());
  const clip = '.lane .clip[data-id="caption"]';
  const clock = () => page.$eval('.ruler .tracklabel', el => el.textContent);
  const snap = await page.waitForFunction(() => Array.from(document.querySelectorAll('.toolbar button'))
    .find(el => el.textContent.trim() === '吸附'));
  const act = async (name, gesture) => {
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith(`/edit/${name}`)), gesture(),
    ]);
    assert.equal(response.status(), 200);
    await page.waitForSelector('button[title="撤销"]:enabled');
  };
  await page.click('.toolbar [title="适应窗口"]');
  for (let i = 0; i < 2; i++) await page.click('.toolbar [title="缩小"]');
  const k = ((await rect(clip)).width + 1) / 75;
  assert.ok(k > 3 && k < 6, `scale ${k}`);
  const bar = await rect('.ruler .bar');
  await page.mouse.click(bar.x + 100 * k, bar.y + 5);
  assert.equal(await clock(), '00:03:10');
  // A step may show one event loop later, but must settle on the exact frame.
  const settle = text => page.waitForFunction(
    s => document.querySelector('.ruler .tracklabel').textContent === s, {}, text);
  await page.keyboard.press('ArrowRight');
  await settle('00:03:11');
  await page.keyboard.press('ArrowLeft');
  await settle('00:03:10');
  const original = read();
  const check = async (edge, delta, start, end) => {
    const r = await rect(edge ? `${clip} .edge.${edge}` : clip);
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    await act('apply', async () => {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + k * delta, y, {steps: 5});
      await page.mouse.up();
    });
    const c = read().clips.find(c => c.id === 'caption');
    assert.deepEqual([c.start, c.start + c.duration], [start, end], `${edge || 'move'} ${delta}`);
    assert.equal(await clock(), '00:03:10', 'drag changed the playhead');
    await act('undo', () => page.click('button[title="撤销"]'));
    assert.deepEqual(read().clips, original.clips);
    console.log('snap check', edge || 'move', delta, '=>', start, end);
  };
  const pressed = () => snap.evaluate(el => el.getAttribute('aria-pressed'));
  assert.equal(await pressed(), 'true');
  await check('', 99, 100, 175);
  await check('', 24, 25, 100);
  await check('', 74, 75, 150);
  await check('left', 11, 12, 75);
  await check('right', -54, 0, 20);
  await check('', 98, 98, 173);
  await snap.click();
  assert.equal(await pressed(), 'false');
  await check('', 99, 99, 174);
  await check('', 74, 74, 149);
  await check('left', 11, 11, 75);
  await check('right', -54, 0, 21);
  await check('', 1, 1, 76);
  await snap.click();
  assert.equal(await pressed(), 'true');
  await check('', 99, 100, 175);
  await page.click('.toolbar [title="适应窗口"]');
  await page.click(clip);
  assert.equal(await clock(), '00:00:00', 'plain click still seeks');
}
