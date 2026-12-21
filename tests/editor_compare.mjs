import assert from 'node:assert/strict';

export async function checkCompare(page, api, id, open, button) {
  const pid = 'EDIT-AB-CHECK';
  assert.equal(api(id, 'clone', {newProjectId: pid, title: '对比测试'}).projectId, pid);
  const get = () => api(pid, 'get', {}).timeline;
  const before = get();
  const music = before.clips.find(c => c.id === 'music');
  const batch = api(pid, 'apply', {revision: 0, operations: [
    {op: 'update', id: 'caption', patch: {text: '对比新字幕', x: 37, duration: 70}},
    {op: 'update', id: 'music', patch: {volume: 0.23, keyframes: {}, muted: false}},
  ]}).timeline;
  assert.equal(batch.revision, 1);
  await open(pid);
  await button('历史版本');
  await page.click('article details summary');
  await page.waitForSelector('.fieldDiff');
  const text = await page.$eval('article details', el => el.innerText);
  for (const word of ['横向位置', '37', '文字', '对比新字幕', '时长', '70', '音量', '0.23']) assert.ok(text.includes(word), text);
  await page.evaluate(() => document.activeElement.blur());
  for (let n = 0; n < 24; n++) await page.keyboard.press("ArrowRight");
  await button('修改前');
  await page.waitForSelector('.compare');
  const frame = () => page.$eval('.transport strong', el => el.textContent);
  assert.equal(await frame(), '00:00:24');
  const picture = async after => page.waitForFunction(flag => document.querySelector('.viewer').innerText.includes('对比新字幕') === flag, {}, after);
  const sound = async volume => page.waitForFunction(v => [...document.querySelectorAll('audio')].some(a => a.src.includes('monitor.wav') && !a.muted && Math.abs(a.volume-v)<0.001), {}, volume);
  await picture(false);
  await sound(music.volume ?? 1);
  await page.click('[data-picture="after"]');
  await picture(true);
  await sound(music.volume ?? 1);
  assert.equal(await frame(), '00:00:24');
  await page.click('[data-audio="after"]');
  await sound(0.23);
  await page.click('[data-picture="before"]');
  await picture(false);
  await sound(0.23);
  assert.equal(await frame(), '00:00:24');
  await page.click('[title="返回当前版本"]');
  await page.waitForSelector('.compare', {hidden:true});
  assert.deepEqual(get(), batch);
  await button('回退此批');
  await page.waitForSelector('[data-revert-confirm]');
  assert.deepEqual(get(), batch);
  await page.click('.revertPrompt button:last-child');
  assert.deepEqual(get(), batch);
  await button('回退此批');
  await page.click('[data-revert-confirm]');
  await page.waitForFunction(() => document.body.innerText.includes('回退 AI 第 1 次修订'));
  assert.deepEqual(get().clips, before.clips);
  await button('回退此批');
  await page.click('[data-revert-confirm]');
  await page.waitForFunction(() => document.body.innerText.includes('后续修改与该批次冲突'));
  assert.equal(get().revision, 2);
  const long = api(pid, 'apply', {revision: 2, operations: [
    {op:'add',clip:{id:'tail',kind:'text',track:'title',text:'片尾',start:150,duration:20}},
  ]}).timeline;
  await open(id);
  await page.evaluate(id => localStorage.setItem(`avs:${id}:workspace`, JSON.stringify({frame:160})), pid);
  await open(pid);
  assert.equal(await frame(), '00:05:10');
  await button('历史版本');
  await button('修改前');
  await page.waitForSelector('.compare');
  assert.equal(await frame(), '00:04:29');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.compare', {hidden:true});
  assert.deepEqual(get(), long);
  console.log('cancel, conflict, shorter version clamp, Escape ok');
  console.log('field diff, fixed frame picture/audio A/B, confirmed AI rollback ok');
}
