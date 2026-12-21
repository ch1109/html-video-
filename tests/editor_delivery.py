"""Render isolated copies of the three local editor fixtures. Run from repository root."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tools import deliver, edit, edit_render, export_manifest, project_state
from tools._fingerprint import file_sha256


def tree(root):
    return {str(f.relative_to(root)): file_sha256(f) for f in root.rglob('*') if f.is_file()}


def preview(p, revision, start):
    edit_render.run(p, 'preview', revision, start, start + 12, use_cache=False)
    path = max((p / 'previews').glob('edit-*.mp4'), key=lambda f: f.stat().st_mtime_ns)
    lines = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(path), '-map', '0:v',
                                     '-f', 'framemd5', '-']).splitlines()
    frames = [line for line in lines if not line.startswith(b'#')]
    assert len(frames) == 12
    # Compare decoded samples rather than encoded packets or MP4 metadata.
    pcm = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(path), '-map', '0:a:0',
                                   '-ac', '2', '-ar', '48000', '-f', 's16le', '-'])
    assert pcm and len(pcm) % 4 == 0
    return frames, pcm


def check_draft(p, revision):
    edit_render.run(p, 'render', revision, 0, 150)
    cfg = edit.read(p / 'project.json')
    record = cfg['exports'][-1]
    assert cfg['status'] == 'awaiting_review' and not project_state.stale_checks(p, cfg)
    data = export_manifest.load(p, record)
    result = deliver.build_delivery_bundle(p, root=p.parent.parent, allow_draft=True, full_backup=True)
    assert result.final_status() not in ('fail', 'blocked'), result.issues
    bundle = p / 'deliverables' / record['version']
    timing = edit.read(bundle / '03-storyboard-assets/timing.json')
    board = edit.read(bundle / '03-storyboard-assets/storyboard.json')
    assert [s['shots'][0]['shotId'] for s in board['scenes']] == ['desk', 'second']
    assert timing['totalFrames'] == 150 and timing['sentences'][0]['text'] == '测试新版字幕'
    srt = (bundle / f"01-video/{record['version']}.srt").read_text()
    assert '测试新版字幕' in srt
    assert srt.startswith('1\n00:00:00,100 --> 00:00:01,100\n测试新版字幕\n\n2\n00:00:01,100 --> 00:00:02,500\n补充\n')
    assert [(s['startFrame'],s['endFrameExclusive']) for s in timing['sentences'][:2]] == [(3,33),(33,75)]
    print('caption delivery SRT matched [3,33) [33,75) after split and batch move')
    assert file_sha256(bundle / '01-video' / Path(record['path']).name) == record['sha256']
    assert edit.read(bundle / '04-quality-reports/edit-check.json') == data['editCheck']
    info = result.metrics['backup']
    restored = export_manifest.restore_backup(p.parent.parent / info['path'], p.parent.parent / 'restored',
                                               info['manifestSha256'])
    assert edit_render.fingerprint(restored, edit.get(restored)) == record['contentFingerprint']
    assert any(c.get('fontSrc') for c in edit.get(restored)['clips'])
    edit_render.run(restored, 'render', revision, 0, 150)
    new = edit.read(restored / 'project.json')['exports'][-1]
    old_file, new_file = p / record['path'], restored / new['path']
    for stream, args in [('video', ['-map', '0:v', '-f', 'framemd5']),
                         ('audio', ['-map', '0:a:0', '-ar', '48000', '-ac', '2', '-f', 's16le'])]:
        before, after = [subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(f), *args, '-'])
                         for f in (old_file, new_file)]
        assert before and before == after, stream
        if stream == 'video':
            assert len([line for line in after.splitlines() if not line.startswith(b'#')]) == 150
        else:
            assert any(after)
    print('backup render matched', 150, 'frames, stereo samples', len(after) // 4,
          'assets', info['assets'], 'same MP4 digest', new['sha256'] == record['sha256'])
    return record['version']


def main():
    source = Path(os.getenv('AVS_EDITOR_FIXTURES', '../剪辑台验证')).resolve()
    cases = edit.read(Path('tests/fixtures/editor/cases.json'))
    original = tree(source)
    proof = {}
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp).resolve()
        shutil.copytree(source / 'media', root / 'media')
        for kind, start in [('portrait', 361), ('template', 114), ('landscape', 58)]:
            p = root / 'projects' / cases[kind]
            shutil.copytree(source / 'projects' / p.name, p)
            cfg = edit.read(p / 'project.json')
            t = edit.get(p)
            record = cfg['exports'][-1]
            assert file_sha256(p / record['path']) == record['sha256']
            assert any('旧版未保存独立环境记录' in s for s in project_state.stale_checks(p, cfg))
            if kind == 'landscape':
                font = next(Path('node_modules/hyperframes').rglob('Inter-400.woff2'))
                imported = edit.upload(root, p.name, font.name, font.read_bytes())
                t = edit.dispatch(root, p.name, 'apply', dict(revision=t['revision'], operations=[
                    dict(op='split', id='desk', frame=60, newId='second'),
                    dict(op='update', id='caption', patch={'text': '测试新版字幕补充', 'fontSrc': imported['src'], 'duration':72}),
                    dict(op='splitCaption',id='caption',frame=30,index=6,newId='sub2'),
                    dict(op='captions',ids=['caption','sub2'],delta=3,style={'fontSize':34})]))['timeline']
            reduced = preview(p, t['revision'], start)
            with patch.object(edit_render, 'preview_window', lambda timeline, *_: timeline):
                full = preview(p, t['revision'], start)
            assert full[0] == reduced[0], f'{kind}: preview video differs'
            assert full[1] == reduced[1], f'{kind}: preview audio differs'
            proof[kind] = dict(matched=len(reduced[0]), start=start,
                               stereoSamples=len(reduced[1]) // 4, nonSilent=any(reduced[1]))
            if kind == 'landscape':
                proof[kind]['draft'] = check_draft(p, t['revision'])
    assert tree(source) == original
    print(json.dumps(proof, ensure_ascii=False))


if __name__ == '__main__':
    main()
