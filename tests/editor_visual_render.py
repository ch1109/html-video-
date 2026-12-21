"""Render lossless frames and measure the marker against the editor's live evaluator."""
import json
from pathlib import Path
import subprocess
import tempfile

from tools import edit, edit_render, _remotion


def frames(tmp, timeline, name):
    out = tmp / name
    edit.write(tmp / 'props.json', dict(timeline=timeline, files={}))
    r = _remotion.run(['render', str(edit_render.ENTRY), 'Edit', str(out), '--sequence',
                       '--image-format=png', '--concurrency=3', f'--props={tmp}/props.json',
                       f'--public-dir={tmp}/public'], cwd=edit_render.ROOT)
    assert r.returncode == 0, (r.stdout[-500:], r.stderr[-500:])
    files = sorted(out.glob('*.png'), key=lambda p: int(p.stem.split('-')[-1]))
    assert len(files) == timeline['duration'], files
    raw = subprocess.check_output(['ffmpeg','-v','error','-f','image2pipe','-i','-','-pix_fmt','rgb24','-f','rawvideo','-'],
                                  input=b''.join(p.read_bytes() for p in files))
    frame_size = timeline['width'] * timeline['height'] * 3
    assert len(raw) == len(files)*frame_size
    return [raw[i:i+frame_size] for i in range(0,len(raw),frame_size)]


def main():
    c = dict(id='marker', kind='shape', track='overlay', shape='rect', width=16, height=16, color='#ffffff',
             start=0, duration=31, offset=0, ease='bezier', curve=[0.5,0.8,0.25,1],
             keyframes={'x':[dict(frame=0,value=-48),dict(frame=30,value=48)]})
    t = dict(width=160,height=96,fps=30,duration=31,background='#000000',tracks=[dict(id='overlay')],clips=[c])
    with tempfile.TemporaryDirectory() as folder:
        tmp = Path(folder)
        (tmp/'public').mkdir()
        original = frames(tmp,t,'original')
        preview = json.loads(subprocess.check_output(['node','tests/editor_keyframes.mjs','--sample',json.dumps(c)]))
        edit.operation(t,dict(op='rangeVisual',id='marker',start=10,end=20,
                              values=dict(x=-12,y=8,scale=1.5,opacity=0.5)),False)
        changed = frames(tmp,t,'changed')
        for i,(before,after) in enumerate(zip(original,changed)):
            lit = [j%160 for j,n in enumerate(before[::3]) if n>127]
            center = (min(lit)+max(lit)+1)/2
            assert abs(center-80-preview[i]) <= 0.51, (i,center,preview[i])
            if 10 <= i < 20:
                assert before != after and abs(max(after)-128)<=1
                region = [j for j,n in enumerate(after[::3]) if n>64]
                assert len(region)==24*24 and min(region)==44*160+56 and max(region)==67*160+79
            else:
                assert before == after, i
        print('31 Bezier frames matched player within 0.51 px, 21 outside frames identical, 10 range frames verified')


if __name__ == '__main__':
    main()
