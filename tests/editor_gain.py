"""Compare picture and decoded audio across an isolated rangeGain edit."""
from array import array
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

from tools import edit, edit_render


def sample(p, revision):
    edit_render.run(p, 'preview', revision, 30, 120)
    video, = (p / 'previews').glob(f'edit-{revision}-30-120-*.mp4')
    cmd = ['ffmpeg', '-v', 'error', '-i', str(video)]
    frames = subprocess.check_output([*cmd, '-map', '0:v', '-f', 'framemd5', '-'])
    pcm = array('h', subprocess.check_output([*cmd, '-map', '0:a', '-ac', '1', '-ar', '48000', '-f', 's16le', '-']))
    assert len(pcm) >= 90 * 1600
    return frames, pcm


def rms(samples, start, end):
    segment = samples[(start-30)*1600:(end-30)*1600]
    return math.sqrt(sum(n*n for n in segment) / len(segment))


def main():
    source = Path(os.getenv('AVS_EDITOR_FIXTURES', '../剪辑台验证')).resolve()
    pid = edit.read(Path('tests/fixtures/editor/cases.json'))['landscape']
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp).resolve()
        p = root / 'projects' / pid
        shutil.copytree(source / 'projects' / pid, p)
        shutil.copytree(source / 'media', root / 'media')
        def dispatch(action, **args):
            return edit.dispatch(root, pid, action, {'revision': edit.get(p)['revision'], **args}, human=action=='scope')
        # Exercise both a non-zero source offset and a non-zero timeline start.
        t = dispatch('apply', operations=[dict(op='trim', id='music', start=21)])['timeline']
        picture, before = sample(p, t['revision'])
        scope = dict(start=60, end=90)
        dispatch('scope', **scope)
        after = dispatch('apply', scope=scope, operations=[dict(op='rangeGain', id='music', gain=0.5, **scope)])
        adjusted, audio = sample(p, after['timeline']['revision'])
        assert adjusted == picture and len(before) == len(audio)
        # Stay clear of AAC boundary windows. Exact frame boundaries are tested in JS.
        ratios = [rms(audio, a, b)/rms(before, a, b) for a, b in [(36, 54), (66, 84), (96, 114)]]
        print(json.dumps(dict(ratios=ratios)))
        assert all(abs(actual-expected) < 0.03 for actual, expected in zip(ratios, [1, 0.5, 1]))


if __name__ == '__main__':
    main()
