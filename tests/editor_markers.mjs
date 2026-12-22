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
  await page.waitForSelector('.markers [aria-label="删除 节拍点"]', {hidden: true});
  await page.click('.markers [aria-label="跳转 结尾"]');
  await page.waitForFunction(() => document.querySelector('.ruler .tracklabel').textContent === '00:03:00');
  await open(cases.template);
  assert.equal(await page.$(pin), null);
  await open(cases.landscape);
  assert.deepEqual(await page.$$eval(pin, els => els.map(e => e.title)), ['00:03:00 结尾']);
  // 换一个没有任何本地数据的浏览器仍可见；对方新增的标记自动出现。
  const context = await page.browser().createBrowserContext();
  const other = await context.newPage();
  await other.goto(page.url());
  await other.waitForSelector(pin);
  assert.deepEqual(await other.$$eval(pin, els => els.map(e => e.title)), ['00:03:00 结尾']);
  api(cases.landscape, 'markers', {set: [{frame: 30, name: '对方添加'}]});
  await other.waitForFunction(s => document.querySelectorAll(s).length === 2, {}, pin);
  await context.close();
  // 以前只存在浏览器里的标记首次打开时搬进工程，工程里已有的名称优先。
  await page.evaluate(id => {
    localStorage.setItem(`avs:${id}:marker:60`, '旧标记');
    localStorage.setItem(`avs:${id}:marker:90`, '旧名称');
  }, cases.landscape);
  await open(cases.landscape);
  await page.waitForFunction(() => !Object.keys(localStorage).some(k => k.includes(':marker:')));
  const all = ['00:01:00 对方添加', '00:02:00 旧标记', '00:03:00 结尾'];
  await page.waitForFunction(s => document.querySelectorAll(s).length === 3, {}, pin);
  assert.deepEqual(await page.$$eval(pin, els => els.map(e => e.title)), all);
  await page.evaluate(() => {
    const send = window.fetch;
    window.fetch = (url, ...rest) => String(url).endsWith('/edit/markers')
      ? Promise.reject(new TypeError('offline')) : send(url, ...rest);
  });
  await page.click(button);
  await page.$eval(input, e => e.select());
  await page.keyboard.sendCharacter('未保存');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.markers[open] [role="alert"]');
  await open(cases.landscape);
  assert.deepEqual(await page.$$eval(pin, els => els.map(e => e.title)), all);
  assert.deepEqual(read(), before);
  console.log('markers rename, blank, reload, seek, deletion, second browser, local import, failed save, unchanged timeline ok');
}
