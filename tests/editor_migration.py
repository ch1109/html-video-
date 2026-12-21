"""Re-export legacy timelines without editing the fixtures or certifying old exports."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

from tests.editor_delivery import tree
from tools import deliver, edit, edit_render, export_manifest, project_state
from tools._fingerprint import file_sha256


def decoded(path, duration):
    def stream(*args):
        return subprocess.check_output(['ffmpeg', '-v', 'error', '-xerror', '-i', str(path), *args, '-'])

    frames = stream('-map', '0:v:0', '-f', 'framemd5').splitlines()
    frames = [line for line in frames if not line.startswith(b'#')]
    assert len(frames) == duration, (path, len(frames), duration)
    pcm = stream('-map', '0:a:0', '-ac', '2', '-ar', '48000', '-f', 's16le')
    assert pcm and len(pcm) % 4 == 0
    return dict(video=hashlib.sha256(b'\n'.join(frames)).hexdigest(),
                audio=hashlib.sha256(pcm).hexdigest(), samples=len(pcm) // 4)


def migrate(root, kind, p):
    cfg = edit.read(p / 'project.json')
    old = cfg['exports'][-1]
    t = edit.get(p)
    assert t['revision'] == old['render']['editRevision'] and not edit.missing(p, t)
    assert file_sha256(p / old['path']) == old['sha256']
    assert any('旧版未保存独立环境记录' in s for s in project_state.stale_checks(p, cfg))
    assert not (p / 'exports' / f"{old['version']}.manifest.json").exists()
    prior = tree(p / 'exports')
    fingerprint = edit_render.fingerprint(p, t)
    version = export_manifest.available_version(p, cfg['exports'])
    print(kind, old['version'], '->', version, t['duration'], flush=True)
    edit_render.run(p, 'render', t['revision'], 0, t['duration'])
    current = edit.read(p / 'project.json')
    record = current['exports'][-1]
    # Registration supersedes prior pending candidates in the copy.
    for entry in cfg['exports']:
        if entry.get('reviewStatus') == 'candidate-unreviewed':
            entry['reviewStatus'] = 'superseded'
            entry.setdefault('supersededReason', f'被 {version} 取代')
    assert record['reviewStatus'] == 'candidate-unreviewed'
    assert current['exports'][:-1] == cfg['exports'] and record['version'] == version
    assert current['status'] == 'awaiting_review' and not project_state.stale_checks(p, current)
    assert record['contentFingerprint'] == fingerprint and edit.get(p) == t
    export_manifest.load(p, record)
    metrics = edit.read(p / 'checks/output.json')['metrics']
    assert metrics['exportVersion'] == version and metrics['frames'] == t['duration']
    assert metrics['sha256'] == record['sha256'] == file_sha256(p / record['path'])
    before, after = [decoded(p / r['path'], t['duration']) for r in (old, record)]
    print(json.dumps(dict(case=kind, before=before, after=after)), flush=True)
    assert before == after, kind
    result = deliver.build_delivery_bundle(p, root=root, allow_draft=True, full_backup=True)
    assert result.final_status() not in ('fail', 'blocked'), result.issues
    info = result.metrics['backup']
    restored = export_manifest.restore_backup(root / info['path'], root / ('restored-' + kind),
                                               info['manifestSha256'])
    assert edit_render.fingerprint(restored, edit.get(restored)) == fingerprint
    assert prior.items() <= tree(p / 'exports').items()
    print(json.dumps(dict(case=kind, revision=t['revision'], frames=t['duration'],
                          preserved=len(prior), restored=info['assets'],
                          sameMP4=record['sha256'] == old['sha256'])), flush=True)


def main():
    source = Path(os.getenv('AVS_EDITOR_FIXTURES', '../剪辑台验证')).resolve()
    cases = edit.read(Path('tests/fixtures/editor/cases.json'))
    original = tree(source)
    try:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            shutil.copytree(source / 'media', root / 'media')
            for kind in ('landscape', 'template', 'portrait'):
                p = root / 'projects' / cases[kind]
                shutil.copytree(source / 'projects' / p.name, p)
                migrate(root, kind, p)
    finally:
        assert tree(source) == original, '验证源目录发生变化'
        digest = hashlib.sha256(json.dumps(original, sort_keys=True).encode()).hexdigest()
        print('source unchanged', len(original), digest, flush=True)


if __name__ == '__main__':
    main()
