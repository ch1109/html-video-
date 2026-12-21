"""Check local evidence and media without changing task, project or approval state."""
from pathlib import Path
import json
import sys
import zipfile
import hashlib
import datetime
from session import Q, ROOT, save, load
from tools._fingerprint import file_sha256


def receipts(count):
    result = []
    times = []
    for n in range(1, count + 1):
        r = load(Q / f'pass-{n}.json')
        assert r['stage'] == n and r['files']
        times.append(datetime.datetime.fromisoformat(r['checkedAt']))
        for rel, digest in r['files'].items():
            assert file_sha256(Q / rel) == digest, rel
        result.append(len(r['files']))
    assert times == sorted(times)
    return result


def inspect():
    films = load(Q / 'films.json')
    assert len(films) == len({row['project'] for row in films}) == 6
    rows = []
    for film in films:
        p = ROOT / 'projects' / film['project']
        current = load(p / 'project.json')
        task = load(ROOT / 'tasks' / (p.name[2:]+'.json'))
        assert current['status'] == 'awaiting_review' and task['status'] == 'delivered', p
        assert task['projectId'] == p.name and task['deliveredVersion'] == current['exports'][-1]['version']
        assert (Q / film['final']).resolve() == p / current['exports'][-1]['path']
        assert (Q / film['first']).resolve() == p / current['exports'][0]['path']
        assert (p / 'output_video.html').is_file() and (p / 'plan/storyboard.json').is_file()
        for e in current['exports']:
            path = p / e['path']
            name = film['key'] + '-' + e['version']
            proof = load(Q / (name + '-proof.json'))
            assert proof['hash'] == file_sha256(path) == e['sha256'], name
            assert proof['frames'] > 0 and proof['audio'] == film['audio']
            rows.append(dict(project=p.name, version=e['version'], frames=proof['frames'], sha256=e['sha256'],
                             verdict=proof['review'], latest=task['deliveredVersion']==e['version']))
    assert len(rows) == 14
    legacy = load(Q / 'legacy.json')
    assert all(x['opened'] and not x['issues'] and x['probe'] == x['exports'] for x in legacy)
    assert (len(legacy),sum(x['probe'] for x in legacy),sum(x['hashed'] for x in legacy)) == (32,113,108)
    pkg = load(Q / 'screening.json')
    assert file_sha256(Q / pkg['file']) == pkg['sha256']
    with zipfile.ZipFile(Q / pkg['file']) as archive:
        assert set(archive.namelist()) == set(pkg['entries']) | {'SHA256.txt'}
        assert len([name for name in archive.namelist() if name.endswith('.mp4')]) == 12
    return rows


def source_hashes():
    paths = ['README.md','AGENTS.md','CLAUDE.md','.gitignore','specs/V3/README.md',
             'system/registry/ops.json','system/standards/director-tools.md','system/standards/director-craft.md',
             'tests/test_review_map.py','tests/words_check.mjs','tests/test_task_progress.py','tests/e2e_workbench.mjs',
             'workbench/styles.css']
    paths.extend('workbench/js/' + f + '.js' for f in ['watch','words','inbox','tasks','direction'])
    paths.extend('tools/' + f + '.py' for f in ['_fingerprint','brief','prepare_local','protected_area','render_cache',
        'revision_inbox','shot_cache','quick_take','engines/html_director','workbench_api','workbench_feedback',
        'task_progress','tasks','ops_registry','media_ingest','taste'])
    paths.append('tools/export_html_video.mjs')
    paths.extend(str(p) for p in Path('tests').glob('test_v3*.py'))
    paths.extend(str(p) for p in Path('scripts/v3').iterdir() if p.is_file())
    return {str(p):file_sha256(p) for p in sorted(paths)}


if __name__ == '__main__':
    if not __debug__:
        raise SystemExit('请使用普通 Python 模式核对验收记录')
    check_only = '--snapshot' not in sys.argv
    counts = receipts(7 if check_only else 6)
    rows = inspect()
    if check_only:
        for path, digest in load(Q / 'source-hashes.json').items():
            assert file_sha256(path) == digest, path
        assert rows == load(Q / 'verified-cuts.json')
    else:
        save(Q / 'verified-cuts.json', rows)
        save(Q / 'source-hashes.json', source_hashes())
    print('stage proofs', counts, 'cuts', len(rows), 'frames', sum(x['frames'] for x in rows), 'latest', sum(x['latest'] for x in rows))
