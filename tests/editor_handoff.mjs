import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

// 人工改标题 → Agent 缩短首镜 → 保存其他片段 → 逐镜更新 → 剪辑台导出保留人工标题 → 引擎再出一版并标明不含剪辑。
const SETUP = `import sys
from pathlib import Path
from tests.test_edit_canvas import make
make(Path(sys.argv[1]).resolve(), pinned=True)`;
const SHORTEN = `import sys
from pathlib import Path
from tests.test_edit_canvas import shorten
shorten(Path(sys.argv[1]))`;
const EXPORT = `import sys
from pathlib import Path
from tools import edit, edit_render
p = Path(sys.argv[1]); t = edit.get(p)
edit_render.run(p, 'render', t['revision'], 0, t['duration'])`;
const ENGINE = `import sys
from pathlib import Path
from tools import edit, studio
p = Path(sys.argv[1]); cfg = edit.read(p / 'project.json'); cfg['engine'] = 'html-director'; edit.write(p / 'project.json', cfg)
r = studio.rebuild_project(p)
assert r.status not in ('blocked', 'fail'), r.issues`;

export async function checkHandoff(page, api, root, url, py) {
  const box = path.join(root, 'handoff-src'), pid = 'P', dir = path.join(root, 'projects', pid);
  await fs.mkdir(box);
  execFileSync(py, ['-c', SETUP, box]);
  await fs.rename(path.join(box, 'projects', pid), dir);
  const run = code => execFileSync(py, ['-c', code, dir], {encoding: 'utf8'});
  const read = () => api(pid, 'get', {}).timeline;
  const apply = (...operations) => {
    const r = api(pid, 'apply', {revision: read().revision, operations});
    assert.ok(r.timeline, JSON.stringify(r));
    return r.timeline;
  };
  const clip = (t, id) => t.clips.find(c => c.id === id);
  apply({op: 'update', id: 'B', patch: {params: {title: '人工标题'}}});
  run(SHORTEN);
  apply({op: 'update', id: 'C', patch: {x: 2}});
  const {canvasChange} = api(pid, 'get', {});
  const t = apply({op: 'upgradeCanvas', id: 'B', src: canvasChange.src});
  assert.equal(clip(t, 'B').params.title, '人工标题');
  assert.equal(clip(t, 'B').params.sub, '新字幕1');
  assert.notEqual(clip(t, 'B').canvasSrc, clip(t, 'A').canvasSrc);
  run(EXPORT);
  run(ENGINE);
  const versions = JSON.parse(await fs.readFile(path.join(dir, 'project.json'))).exports;
  assert.deepEqual(versions.map(e => e.omitsEdit?.revision ?? null), [null, t.revision]);
  assert.equal(clip(read(), 'B').params.title, '人工标题');
  await page.goto('about:blank');
  await page.goto(`${url}/#watch/${pid}`);
  await page.waitForFunction(() => document.body.innerText.includes('这一版不含人工剪辑'));
  // S29-AC2.5：没确认“不含人工剪辑”时不能验收，剪辑草稿也还在
  const refused = await page.evaluate(async (id, version) => {
    const r = await fetch(`/api/projects/${id}/approve`, {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({version, humanReview: true, acknowledged: []})});
    return {status: r.status, text: await r.text()};
  }, pid, versions.at(-1).version);
  assert.equal(refused.status, 409, refused.text);
  assert.match(refused.text, /APPROVE_(NOT_ACKNOWLEDGED|BLOCKED|STALE_CHECK)/);
  assert.equal(read().revision, t.revision);
  if (process.env.AVS_SHOT) await page.screenshot({path: process.env.AVS_SHOT});
  console.log('handoff title kept through upgrade and export, engine version marked');
}
