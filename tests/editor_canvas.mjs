import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

// 人工改标题 → Agent 缩短首镜并改文案 → 其他片段仍可保存 → 逐镜更新 → 一次撤销。
export async function checkCanvas(page, api, pid, open, root) {
  const read = () => api(pid, 'get', {}).timeline;
  const shots = t => t.clips.filter(c => c.kind === 'canvas').sort((a, b) => a.start - b.start);
  await open(pid);
  const pinned = new Set(shots(read()).map(c => c.canvasSrc));
  assert.equal(pinned.size, 1);
  assert.ok([...pinned][0]);
  const [first, second, third] = shots(read());
  assert.ok(api(pid, 'apply', {revision: read().revision, operations: [
    {op: 'update', id: second.id, patch: {params: {title: '人工标题'}}}]}).timeline);
  const file = path.join(root, 'projects', pid, 'output_video.html');
  const html = await fs.readFile(file, 'utf8');
  await fs.writeFile(file, html.replace('"frames":140', '"frames":135')
    .replace('"title":"编辑"', '"title":"编辑新版"').replace('"title":"采访"', '"title":"采访新版"'));
  // 源文件已缩短，改别的片段不受影响。
  assert.ok(api(pid, 'apply', {revision: read().revision, operations: [
    {op: 'update', id: third.id, patch: {x: 2}}]}).timeline);
  await page.waitForSelector('.canvasNew:enabled');
  const picture = () => page.$$eval('iframe', els => els.map(e => e.srcdoc.includes('采访新版')));
  assert.ok(!(await picture()).includes(true));
  await page.click('.canvasNew');
  await page.waitForSelector('.canvasUpdate[open]');
  const rows = await page.$$eval('.canvasUpdate li', els => els.map(e => e.innerText));
  assert.equal(rows.length, shots(read()).length);
  assert.match(rows[0], /只有 135 帧/);
  if (process.env.AVS_SHOT) await page.screenshot({path: process.env.AVS_SHOT});
  assert.ok(await page.$eval('.canvasUpdate', d => d.contains(document.activeElement)));
  await page.keyboard.press('Escape');
  await page.waitForSelector('.canvasUpdate[open]', {hidden: true});
  await page.click('.canvasNew');
  const before = read();
  await Promise.all([page.waitForResponse(r => r.url().endsWith('/edit/apply')), page.click('.canvasUpdate .primary')]);
  await page.waitForFunction(() => document.querySelector('.canvasNew')?.innerText.includes('1 镜'));
  const after = read(), [a, b, c] = shots(after);
  assert.equal(after.revision, before.revision + 1);
  assert.ok(pinned.has(a.canvasSrc) && a.duration === first.duration);
  assert.equal(b.params.title, '人工标题');
  assert.equal(c.params.title, '采访新版');
  assert.equal(c.offset, third.offset - 5);
  await Promise.all([page.waitForResponse(r => r.url().endsWith('/edit/undo')), page.click('[title="撤销"]')]);
  assert.deepEqual(shots(read()), shots(before));
}
