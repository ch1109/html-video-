"""Control-flow tests use fake child jobs. Real media acceptance runs separately."""
import fcntl
import json
from pathlib import Path
import sys

import pytest

from scripts.v3 import accept_loop as loop


@pytest.fixture
def reports(tmp_path, monkeypatch):
    monkeypatch.setattr(loop, 'REPORTS', tmp_path)
    monkeypatch.setattr(sys, 'argv', ['accept_loop.py', '--task', 'sample'])
    monkeypatch.setattr(loop, 'signature', lambda: {'head': 'test'})
    return tmp_path


def test_pause_and_duplicate_do_not_start_jobs(reports, monkeypatch):
    monkeypatch.setattr(loop, 'run_step', lambda *args: pytest.fail('unexpected job'))
    assert loop.status()['status'] == 'idle'
    with (reports / 'run.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        assert loop.status()['active']
        assert loop.main() == 75
    (reports / 'PAUSE').touch()
    assert loop.main() == 75 and loop.status()['paused']
    assert not (reports / 'latest.json').exists()


def test_stale_report_is_not_a_live_run(reports):
    (reports / 'latest.json').write_text(json.dumps({'status': 'running'}))
    assert loop.status()['status'] == 'interrupted'


@pytest.mark.parametrize('mode,expected', [('missing','fail'), ('clean','pass'), ('failed','fail'), ('skipped','fail'),
                                         ('changed','source-changed'), ('pause','paused'), ('copy','fail')])
def test_reports(reports, monkeypatch, mode, expected):
    def job(cmd, cwd, log, env):
        if log.stem == 'copy':
            if mode == 'pause':
                (reports / 'PAUSE').touch()
            return int(mode == 'copy')
        assert cwd != loop.ROOT
        if log.stem == 'pytest' and mode != 'missing':
            skip = '<skipped/>' if mode == 'skipped' else ''
            Path(cmd[cmd.index('--junitxml') + 1]).write_text(f'<testsuite><testcase>{skip}</testcase></testsuite>')
        if mode == 'changed':
            monkeypatch.setattr(loop, 'signature', lambda: {'head': 'new'})
        return int(mode == 'failed' and log.stem == 'types')
    monkeypatch.setattr(loop, 'run_step', job)
    assert (loop.main() == 0) == (expected == 'pass')
    info = loop.status()
    assert info['status'] == expected and not info['active']
    assert (reports / info['run'] / 'result.json').read_bytes() == (reports / 'latest.json').read_bytes()
    if mode in ('pause', 'copy'):
        assert len(info['steps']) == 1


def test_timeout_stops_child(reports):
    assert loop.run_step([sys.executable, '-c', 'import time; time.sleep(60)'],
                         reports, reports / 'timeout.log', {}, timeout=0.1) == 124


def test_status_does_not_create_files(reports, monkeypatch, capsys):
    monkeypatch.setattr(sys, 'argv', ['accept_loop.py', '--status'])
    assert loop.main() == 0
    assert json.loads(capsys.readouterr().out)['status'] == 'idle'
    assert not list(reports.iterdir())
