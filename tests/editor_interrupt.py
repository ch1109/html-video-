"""Kill only our isolated test worker at three real edit-export boundaries."""
import json
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import sys
import tempfile

from tools import edit, edit_render, export_manifest, project_state, studio, workbench_api
from tools._fingerprint import file_sha256
from tests.editor_delivery import tree


def worker(p, stage):
    def stop_after(module, name):
        original = getattr(module, name)

        def interrupted(*args, **kwargs):
            original(*args, **kwargs)
            print('INTERRUPT', stage, flush=True)
            signal.pause()

        setattr(module, name, interrupted)

    if stage == 'register':
        stop_after(export_manifest, 'save')
    if stage == 'inspect':
        stop_after(studio.check_output, 'decode_errors')
    t = edit.get(p)
    edit_render.run(p, 'render', t['revision'], 0, t['duration'])


def interrupt(p, stage):
    cmd = [sys.executable, '-u', '-m', 'tests.editor_interrupt', str(p), stage]
    with subprocess.Popen(cmd, stdout=subprocess.PIPE, text=True, start_new_session=True) as proc:
        try:
            def timeout(*_):
                raise TimeoutError(stage)
            signal.signal(signal.SIGALRM, timeout)
            signal.alarm(120)
            for line in proc.stdout:
                progress = re.search(r'Encoded (\d+)/(\d+)', line)
                if stage == 'encode' and progress and 0 < int(progress[1]) < int(progress[2]):
                    break
                if line.strip() == f'INTERRUPT {stage}':
                    break
            else:
                raise AssertionError(f'{stage}: missing interrupt point')
        finally:
            signal.alarm(0)
            if proc.poll() is None:
                os.killpg(proc.pid, signal.SIGKILL)
        assert proc.wait(timeout=15) == -signal.SIGKILL
    return line.strip()


def main():
    source = Path(os.getenv('AVS_EDITOR_FIXTURES', '../剪辑台验证')).resolve()
    pid = edit.read(Path('tests/fixtures/editor/cases.json'))['landscape']
    before = tree(source)
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp).resolve()
        p = root / 'projects' / pid
        shutil.copytree(source / 'media', root / 'media')
        shutil.copytree(source / 'projects' / pid, p)
        for stage in ('encode', 'register', 'inspect'):
            old = tree(p / 'exports')
            cfg = edit.read(p / 'project.json')
            prior = cfg['exports']
            next_ver = export_manifest.available_version(p, prior)
            boundary = interrupt(p, stage)
            stopped = edit.read(p / 'project.json')
            if stage == 'inspect':
                assert stopped['status'] == 'rendered' and stopped['exports'][-1]['version'] == next_ver
                assert project_state.advance(p, 'awaiting_review').final_status() == 'fail'
            else:
                assert cfg == stopped
            try:
                workbench_api.approve_project(root, pid, version=next_ver)
            except workbench_api.WorkbenchError as exc:
                rejection = exc.code
                assert rejection == ('APPROVE_INVALID_STATUS' if stage == 'inspect' else 'APPROVE_NOT_LATEST')
            else:
                raise AssertionError('interrupted export was reviewable')
            assert edit.read(p / 'project.json') == stopped
            partial = tree(p / 'exports')
            assert all(partial.get(k) == v for k, v in old.items())
            assert (f'{next_ver}.mp4' in partial) == (stage != 'encode')
            retry = export_manifest.available_version(p, stopped['exports'])
            assert (retry == next_ver) == (stage == 'encode')
            subprocess.run([sys.executable, '-m', 'tests.editor_interrupt', str(p), 'retry'],
                           check=True, timeout=180, stdout=subprocess.DEVNULL)
            after = tree(p / 'exports')
            assert all(after.get(k) == v for k, v in partial.items())
            current = edit.read(p / 'project.json')
            latest = current['exports'][-1]
            assert current['status'] == 'awaiting_review' and latest['version'] == retry
            assert len({r['version'] for r in current['exports']}) == len(current['exports'])
            assert latest['sha256'] == file_sha256(p / latest['path'])
            assert not project_state.stale_checks(p, current)
            report = edit.read(p / 'checks/output.json')
            assert report['metrics']['exportVersion'] == retry and report['metrics']['frames'] == 150
            assert not current.get('approval')
            print(json.dumps(dict(stage=stage, boundary=boundary, interrupted=next_ver, rejection=rejection,
                                  retry=retry, frames=150, preserved=len(partial))), flush=True)
    assert tree(source) == before


if __name__ == '__main__':
    if len(sys.argv) == 3:
        worker(Path(sys.argv[1]), sys.argv[2])
    else:
        main()
