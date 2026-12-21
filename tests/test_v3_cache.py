"""A cached shot is disposable only if its identity and content still match."""
import hashlib
import json
import os

import pytest
from tools import render_cache, shot_cache


@pytest.fixture
def project(tmp_path):
    p = tmp_path / 'film'
    p.mkdir()
    (p / 'project.json').write_text('{}')
    return p


def make_pair(store, num):
    key = f'{num:064x}'
    video = store / (key + '.mkv')
    video.write_bytes(b'video')
    os.utime(video, (num, num))
    meta = video.with_suffix('.json')
    meta.write_text(json.dumps(dict(key=key, sha=hashlib.sha256(b'video').hexdigest())))
    return video


def test_retention_preview_and_active_render(project):
    assert render_cache.manage(project)['count'] == 0
    assert not (project / '.render-cache').exists()
    with render_cache.locked_store(project, create=True) as store:
        first, second = (make_pair(store, i) for i in (1, 2))
        with pytest.raises(RuntimeError):
            render_cache.manage(project, keep_bytes=0, apply=True)
        assert first.exists() and second.exists()
    size = render_cache.manage(project)['beforeBytes'] // 2
    preview = render_cache.manage(project, keep_bytes=size)
    assert preview['plannedBytes'] == size and preview['removedBytes'] == 0 and first.exists()
    result = render_cache.manage(project, keep_bytes=size, apply=True)
    assert result['removedBytes'] == size and second.exists() and not first.exists()
    assert not first.with_suffix('.json').exists()
    assert render_cache.manage(project, keep_bytes=size, apply=True)['removedBytes'] == 0


def test_unknown_corrupt_or_linked_media_survive(project):
    source = project / 'original.mov'
    source.write_bytes(b'video')
    with render_cache.locked_store(project, create=True) as store:
        linked, corrupt, orphan, valid, hard = (make_pair(store, n) for n in range(1, 6))
        linked.unlink()
        linked.symlink_to(source)
        corrupt.write_bytes(b'other')
        orphan.with_suffix('.json').unlink()
        hard.unlink()
        os.link(source, hard)
        mixed = store / 'work.mkv'
        mixed.write_bytes(b'keep')
        scratch = store / 'tmp'
        scratch.mkdir()
        part = make_pair(scratch, 6)
    with pytest.raises(ValueError):
        render_cache.manage(project, apply=True)
    with pytest.raises(ValueError):
        render_cache.manage(project, keep_bytes=-1, apply=True)
    report = render_cache.manage(project, keep_bytes=0, apply=True)
    assert report['selected'] == [valid.name]
    assert all(f.exists() for f in (linked, corrupt, orphan, hard, mixed, source, part))
    assert source.read_bytes() == b'video'


def test_linked_cache_directory_rejected(project, tmp_path):
    (project / '.render-cache').symlink_to(tmp_path)
    with pytest.raises(ValueError):
        render_cache.manage(project, keep_bytes=0, apply=True)


def test_unsupported_scripts_do_not_opt_in(project):
    (project / 'plan').mkdir()
    (project / 'plan/storyboard.json').write_text(json.dumps(dict(fps=30, scenes=[dict(shots=[dict(startFrame=0, endFrameExclusive=1)])])))
    cfg = dict(delivery=dict(fps=30))
    page = project / 'output_video.html'
    payload = shot_cache.timeline([dict(frames=1)])
    for source in ('Math.random ()', 'new Date()', 'new THREE.Clock()', '<script SRC = "a.js">',
                   'performance . now()', 'fetch (url)', 'import("./a.js")', 'requestAnimationFrame(cb)',
                   'document.fonts.add(new FontFace("X", data))', 'p {background:URL (a.jpg)}'):
        page.write_text(payload + source)
        assert shot_cache.plan(project, cfg) is None, source
    page.write_text(shot_cache.END + shot_cache.MARKER)
    assert shot_cache.plan(project, cfg) is None
    page.write_text(payload)
    assert shot_cache.plan(project, cfg)
    assert shot_cache.encode(project, cfg, project / 'export.mov', None) is None
    assert not (project / '.render-cache').exists()
