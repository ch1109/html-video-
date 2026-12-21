"""Clean only generated shots belonging to the original V3 evaluation films."""
from session import Q, load, save, Path
from tools import render_cache, shot_cache
from tools._fingerprint import file_sha256


def records(p):
    return {str(f.relative_to(p)): file_sha256(f) for f in p.rglob('*')
            if f.is_file() and '.render-cache' not in f.parts}


def run():
    rows = []
    films = load(Q / 'films.json')
    assert {f['project'] for f in films} == {f'P-TASK-20261216-0{i}' for i in range(1, 7)}
    assert not (Q / 'retention.json').exists()
    for film in films:
        p = Path('projects') / film['project']
        old = records(p)
        cfg = load(p / 'project.json')
        for ex in cfg['exports']:
            assert old[ex['path']] == ex['sha256']
        active = bool(shot_cache.plan(p, cfg))
        print(p, 'independent', active, render_cache.manage(p)['beforeBytes'], flush=True)
        if film['key'] != 'tide':
            assert active, film['key']
        preview = render_cache.manage(p, keep_bytes=0)
        assert not preview['skipped'] and preview['plannedBytes'] == preview['beforeBytes']
        result = render_cache.manage(p, keep_bytes=0, apply=True)
        assert result['removedBytes'] == preview['plannedBytes'] and not result['afterBytes']
        assert old == records(p)
        result.update(independent=active, preserved=len(old), versions=len(cfg['exports']))
        rows.append(result)
        save(Q / 'retention-progress.json', rows)
    (Q / 'retention-progress.json').replace(Q / 'retention.json')
    print('reclaimed', sum(r['removedBytes'] for r in rows))


if __name__ == '__main__':
    run()
