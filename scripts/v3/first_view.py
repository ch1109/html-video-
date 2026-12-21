"""Compare time to inspect the same 120-frame window from a ready director page."""
from session import ROOT, Q, load, save, Path
import json
import shutil
import statistics
import subprocess
import sys
import tempfile
import time
from tools._privacy import privacy_env


def run():
    src = ROOT / 'projects' / load(Q / 'films.json')[0]['project']
    cfg = load(src / 'project.json')
    d = cfg['delivery']
    assert d['fps'] == 30 and d['width'] == 1920
    rows = []
    with tempfile.TemporaryDirectory(dir=Q) as folder:
        p = Path(folder).resolve()
        for name in ['plan/storyboard.json', 'project.json', 'output_video.html']:
            (p / name).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src / name, p / name)
        full = ['node', 'tools/export_html_video.mjs', '--html', p / 'output_video.html', '--duration', '18', '--fps', '30', '--width', '1920', '--height', '1080', '--out', p / 'full.mp4']
        take = [sys.executable, 'tools/quick_take.py', '--project', p, '--start', '294', '--frames', '120']
        with (Q / 'first-view.log').open('w') as log:
            for round_id, order in enumerate([['full', 'take'], ['take', 'full'], ['full', 'take']], 1):
                row = {'round': round_id, 'order': order}
                for name in order:
                    (p / 'full.mp4').unlink(missing_ok=True) if name == 'full' else None
                    start = time.perf_counter()
                    cp = subprocess.run(full if name == 'full' else take, check=True, env=privacy_env(), stdout=subprocess.PIPE, stderr=log, timeout=300, text=True)
                    row[name] = round(time.perf_counter() - start, 3)
                    print(name, row[name], flush=True)
                    if name == 'take':
                        preview = Path(cp.stdout.strip().splitlines()[-1])
                frames = []
                for video, start in [(p / 'full.mp4', 294), (preview, 0)]:
                    vf = f'trim=start_frame={start}:end_frame={start + 120},scale=192:108,format=gray'
                    data = subprocess.check_output(['ffmpeg', '-nostdin', '-v', 'error', '-i', video, '-vf', vf, '-f', 'rawvideo', '-'])
                    assert len(data) == 192 * 108 * 120
                    frames.append(data)
                row['meanLumaError'] = round(sum(abs(a-b) for a, b in zip(*frames)) / len(frames[0]), 4)
                assert row['meanLumaError'] < 1, row
                rows.append(row)
        medians = {k:statistics.median(row[k] for row in rows) for k in ['full','take']}
        save(Q / 'first-view.json', dict(project=src.name, input='same ready HTML, no production checks', range=[294,414], trials=rows, medianSec=medians))
        print(medians)


if __name__ == '__main__':
    run()
