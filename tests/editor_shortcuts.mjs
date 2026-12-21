import assert from 'node:assert/strict';

export async function checkShortcuts(page, api, pid, open) {
  await open(pid);
  const read = () => api(pid, 'get', {}).timeline;
  const initial = read();
  const time = () => page.$eval('.ruler .tracklabel', e => e.textContent);
  const caption = '.lane [data-id="caption"]';
  await page.click(caption);
  const before = await time();
  // Probe browser events without changing the user's system clipboard.
  const intercepted = await page.evaluate(() => {
    const result = [];
    const host = document.createElement('div');
    host.contentEditable = 'true';
    host.innerHTML = '<span>正在输入</span>';
    document.body.append(host);
    for (const target of [host.firstChild, document.querySelector('.inspector textarea'),
      document.querySelector('.toolbar input'), document.querySelector('.inspector select') || document.createElement('select')]) {
      if (!target.isConnected) document.body.append(target);
      for (const key of ['ArrowRight','ArrowLeft',' ','c','v','z']) {
        const e = new KeyboardEvent('keydown', {key, code:key === ' ' ? 'Space' : '',
          ctrlKey:['c','v','z'].includes(key), bubbles:true, cancelable:true});
        if (!target.dispatchEvent(e)) result.push([target.tagName,key]);
      }
    }
    host.remove();
    return result;
  });
  assert.deepEqual(intercepted, []);
  await page.focus('.inspector textarea');
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  assert.equal(await time(), before);
  assert.ok(await page.$(`${caption}.selected`));
  await page.click('[title="快捷键"]');
  const help = 'dialog[aria-label="快捷键"][open]';
  const text = await page.$eval(help, e => e.innerText);
  for (const label of ['播放','逐帧','起点','终点','分割','删除','复制','粘贴','撤销','重做','Esc','Shift'])
    assert.ok(text.includes(label), label);
  for (const key of ['Delete','s','ArrowRight','i','o']) await page.keyboard.press(key);
  await page.keyboard.press('Escape');
  await page.waitForSelector(help, {hidden:true});
  await page.evaluate(() => {
    document.activeElement.blur();
    for (const opts of [{isComposing:true},{altKey:true},{ctrlKey:true},{repeat:true}]) {
      document.body.dispatchEvent(new KeyboardEvent('keydown', {key:'Delete', bubbles:true, cancelable:true, ...opts}));
    }
  });
  assert.equal(await time(), before);
  assert.deepEqual(read(), initial);
  await page.click(caption);
  const action = async (name, key, modifiers = []) => {
    const next = read().revision + 1;
    for (const mod of modifiers) await page.keyboard.down(mod);
    const [reply] = await Promise.all([page.waitForResponse(r => r.url().endsWith('/edit/' + name)),page.keyboard.press(key)]);
    for (const mod of modifiers.reverse()) await page.keyboard.up(mod);
    assert.equal(reply.status(),200);
    await page.waitForFunction(rev => document.querySelector('header')?.innerText.includes(`R${rev}`)
      && document.querySelector('button[title="撤销"]:enabled'), {}, next);
  };
  await action('apply','Delete');
  assert.ok(!read().clips.some(c => c.id === 'caption'));
  await action('undo','z',['Control']);
  await action('redo','z',['Meta','Shift']);
  assert.ok(!read().clips.some(c => c.id === 'caption'));
  await action('undo','z',['Meta']);
  assert.deepEqual(read().clips, initial.clips);
  await page.click(caption);
  const bar = await page.$eval('.ruler .bar', e => e.getBoundingClientRect().toJSON());
  await page.mouse.click(bar.x + (bar.width - 24) * 15 / initial.duration, bar.y + 5);
  await action('apply', 's');
  assert.equal(read().clips.find(c => c.id === 'caption').duration, 15);
  await action('undo', 'z', ['Control']);
  assert.deepEqual(read().clips, initial.clips);
  await page.keyboard.press('Space');
  await page.waitForSelector('[title="暂停"]');
  await page.keyboard.press('Space');
  await page.waitForSelector('[title="播放"]');
  console.log('shortcut help, editable fields, composition, dialog, modifiers, delete/undo/redo ok');
}
