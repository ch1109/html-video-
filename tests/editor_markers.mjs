import assert from 'node:assert/strict';

export async function checkMarkers(page, api, cases, open) {
  const read = () => api(cases.landscape, 'get', {}).timeline;
  const before = read();
  await open(cases.landscape);
  const button = '[title="时间线标记"]';
  const input = '.markers input';
  const pin = '.bar .markerPin';
  await page.waitForSelector(button, {timeout: 1500});
  await page.click('.toolbar [title="适应窗口"]');
  const bar = await page.$eval('.ruler .bar', e => e.getBoundingClientRect().toJSON());
  const seek = frame => page.mouse.click(bar.x + (bar.width - 24) * frame / before.duration, bar.y + 5);
  const save = async name => {
    await page.click(button);
    await page.$eval(input, e => e.select());
    await page.keyboard.sendCharacter(name);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.markers[open]', {hidden:true});
  };
  await seek(45);
  await page.click(button);
  await page.keyboard.type('   ');
  assert.ok(await page.$eval('.markers .primary', e => e.disabled));
  await page.keyboard.press('Escape');
  await save('第一次');
  await save('节拍点');
  await seek(90);
  await save('结尾');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForSelector(pin);
  assert.deepEqual(await page.$$eval(pin, els => els.map(e => e.title)), ['00:01:15 节拍点','00:03:00 结尾']);
  await page.click(pin);
  await page.waitForFunction(() => document.querySelector('.ruler .tracklabel').textContent === '00:01:15');
  await page.click(button);
  await page.click('.markers [aria-label="删除 节拍点"]');
  await page.click('.markers [aria-label="跳转 结尾"]');
  await page.waitForFunction(() => document.querySelector('.ruler .tracklabel').textContent === '00:03:00');
  await open(cases.template);
  assert.equal(await page.$(pin), null);
  await open(cases.landscape);
  assert.deepEqual(await page.$$eval(pin, els => els.map(e => e.title)), ['00:03:00 结尾']);
  // The isolated browser discards this injected storage failure on navigation.
  await page.evaluate(() => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key.includes(':marker:')) throw new DOMException('full', 'QuotaExceededError');
      return save.call(this, key, value);
    };
  });
  await page.click(button);
  await page.$eval(input, e => e.select());
  await page.keyboard.sendCharacter('未保存');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.markers[open] [role="alert"]');
  await open(cases.landscape);
  assert.deepEqual(await page.$$eval(pin, els => els.map(e => e.title)), ['00:03:00 结尾']);
  assert.deepEqual(read(), before);
  console.log('markers 45/90, rename, blank, reload, pin/list seek, deletion, project isolation, quota failure, unchanged timeline ok');
}
