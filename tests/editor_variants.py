"""无字幕版、无配音版真实渲染核对。用独立副本，不改验证源目录。"""
import array
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from tests.editor_migration import decoded
from tools import deliver, edit, edit_render, edit_variant, project_state


def pcm(path):
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(path), '-map', '0:a:0', '-ac', '1', '-ar', '48000', '-f', 's16le', '-'])
    return array.array('h', raw)


def rms(samples, start, end, fps=30):
    part = samples[round(start / fps * 48000):round(end / fps * 48000)]
    return (sum(x * x for x in part) / len(part)) ** .5


def refused(p, version, kind, text):
    try:
        edit_variant.plan(p, version, kind)
    except edit.Error as exc:
        assert text in exc.message, exc.message
    else:
        raise AssertionError(kind)


def main():
    source = Path(os.getenv('AVS_EDITOR_FIXTURES', '../剪辑台验证')).resolve()
    cases = edit.read(Path('tests/fixtures/editor/cases.json'))
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp).resolve()
        shutil.copytree(source / 'media', root / 'media')
        p = root / 'projects' / cases['landscape']
        shutil.copytree(source / 'projects' / p.name, p)
        subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'sine=700:r=48000:d=2', str(p / 'assets/voice.wav')], check=True)
        t = edit.dispatch(root, p.name, 'apply', dict(revision=edit.get(p)['revision'], operations=[
            dict(op='add', clip=dict(id='vo', kind='audio', track='voice', start=60, duration=60, volume=1,
                                     src=f'projects/{p.name}/assets/voice.wav', name='配音'))]))['timeline']
        edit_render.run(p, 'render', t['revision'], 0, t['duration'])
        main_record = edit.read(p / 'project.json')['exports'][-1]
        version = main_record['version']
        for kind in edit_variant.LABELS:
            edit_variant.run(p, version, kind)
        cfg = edit.read(p / 'project.json')
        record = cfg['exports'][-1]
        assert record['version'] == version and {k: v for k, v in record.items() if k != 'variants'} == main_record
        assert not project_state.stale_checks(p, cfg)
        files = {v['kind']: p / v['path'] for v in record['variants']}
        n = t['duration']
        base, plain, quiet = (decoded(f, n) for f in (p / record['path'], files['no-subtitle'], files['no-voice']))
        assert base['samples'] == plain['samples'] == quiet['samples']
        assert plain['audio'] == base['audio'] and plain['video'] != base['video']
        assert quiet['video'] == base['video'] and quiet['audio'] != base['audio']
        before, after = pcm(p / record['path']), pcm(files['no-voice'])
        gone = [a - b for a, b in zip(before, after)]
        # 差值只剩配音：配音区间明显有声，配音之前接近静音，音乐和音效保留。
        assert rms(gone, 65, 115) > 1000 and rms(gone, 5, 50) < 50, (rms(gone, 65, 115), rms(gone, 5, 50))
        assert rms(after, 10, 50) > 1000
        result = deliver.build_delivery_bundle(p, root=root, allow_draft=True)
        assert result.final_status() not in ('fail', 'blocked'), result.issues
        for f in files.values():
            assert (p / 'deliverables' / version / '01-video' / f.name).is_file()

        # 不能干净去除时拒绝，不产出文件。
        rev = edit.get(p)['revision']
        mix = p / 'assets/mix.wav'
        shutil.copyfile(p / 'assets/voice.wav', mix)
        edit.dispatch(root, p.name, 'apply', dict(revision=rev, operations=[
            dict(op='update', id='vo', patch=dict(src=f'projects/{p.name}/assets/mix.wav'))]))
        edit_render.run(p, 'render', rev + 1, 0, n)
        refused(p, edit.read(p / 'project.json')['exports'][-1]['version'], 'no-voice', '分不开')
        q = root / 'projects' / cases['portrait']
        shutil.copytree(source / 'projects' / q.name, q)
        fake = dict(timeline=edit.snapshot(edit.get(q)), environment=edit_render.export_manifest.environment())
        old, edit_variant.export_manifest.load = edit_variant.export_manifest.load, lambda *a: fake
        try:
            cfg = edit.read(q / 'project.json')
            cfg['exports'][-1]['contentFingerprint'] = edit_render.fingerprint(q, edit.get(q))
            edit.write(q / 'project.json', cfg)
            refused(q, cfg['exports'][-1]['version'], 'no-subtitle', '画在动画里')
        finally:
            edit_variant.export_manifest.load = old
        refused(p, 'v001', 'no-subtitle', '剪辑台导出')
        print('variants ok', n, 'frames', base['samples'], 'samples')


if __name__ == '__main__':
    main()
