"""Verify the handover evidence against the prior media evidence without rewriting V3 receipts."""
from pathlib import Path
import hashlib
import json
import re
import subprocess
import sys
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
Q = ROOT / 'quality' / 'comfort'
V3 = Q.parent / 'v3'


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def verify():
    if not __debug__:
        raise RuntimeError('请使用普通 Python 模式进行核验')
    tests = ET.parse(Q/'regression.xml').findall('.//testcase')
    assert len(tests) >= 703 and all(len(t.findall('error')+t.findall('failure')+t.findall('skipped')) == 0 for t in tests)
    assert f'{len(tests)} passed' in (Q/'suite.log').read_text()
    assert 'workbench-w4-full-passed' in (Q/'final-workbench.log').read_text()
    assert '390/768/1440' in (Q/'final-screen.log').read_text()
    assert 'PASS:' in (Q/'browser-artwork.log').read_text()
    handover = json.loads((Q/'handover.json').read_text())
    assert handover['submitted'] == handover['working'] == handover['awaitingUser'] == 2
    assert handover['repeatKeptHistory'] and len(handover['areas']['FB-002']['samples']) == 5
    for stage in range(1,8):
        for rel, expected in json.loads((V3/f'pass-{stage}.json').read_text())['files'].items():
            assert digest(V3/rel) == expected, rel
    cuts = json.loads((V3/'verified-cuts.json').read_text())
    for cut in cuts:
        video = ROOT/'projects'/cut['project']/'exports'/(cut['version']+'.mp4')
        assert digest(video) == cut['sha256'], video
    subprocess.run(['git','diff','--check'], cwd=ROOT,check=True)
    files = ['AGENTS.md','README.md','specs/V3/README.md','specs/V3/comfort.md','system/registry/ops.json',
             'tools/ops_registry.py','tools/revision_inbox.py','tools/workbench_api.py',
             'workbench/js/inbox.js','workbench/js/videos.js','workbench/js/watch.js','workbench/styles.css',
             'scripts/check_comfort.py','scripts/verify_comfort.py','tests/e2e_review_recovery.mjs',
             'tests/e2e_workbench.mjs','tests/test_revision_recovery.py']
    evidence = ['README.md','suite.log','regression.xml','final-workbench.log','final-screen.log','browser-artwork.log',
                'handover.json','new-cut.png','home-draft.png','recover-mobile.png','review-390.png',
                'review-768.png','review-1440.png']
    files.extend('quality/comfort/'+file for file in evidence)
    latest = {name:digest(ROOT/name) for name in files}
    data = dict(tests=len(tests),cuts=len(cuts),sha256=latest)
    if '--snapshot' in sys.argv:
        (Q/'checks.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
    else:
        previous = json.loads((Q/'checks.json').read_text())
        changes = [path for path in latest if latest[path] != previous['sha256'].get(path)]
        assert not changes, changes
    print('PASS', len(tests),'tests,', len(cuts), 'cuts,',len(latest), 'source and evidence hashes')


if __name__=='__main__':
    verify()
