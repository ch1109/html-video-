"""Run local technical acceptance on an isolated macOS copy. Never approve works."""
import argparse
from datetime import datetime
import fcntl
import hashlib
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import tempfile
import time
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[2]
REPORTS = ROOT / '.workbench' / 'acceptance'
PYTHON = '.venv/bin/python'


def signature():
    def git(*args):
        return subprocess.check_output(['git', *args], cwd=ROOT).decode().strip()
    # Include actual bytes. A file may change twice while still showing 'M' in Git.
    digest = hashlib.sha256(subprocess.check_output(
        ['git', 'diff', '--no-ext-diff', '--binary', 'HEAD', '--'], cwd=ROOT))
    paths = subprocess.check_output(['git', 'ls-files', '-zo', '--exclude-standard', '--',
                                     'tools', 'tests', 'scripts', 'workbench', 'system'], cwd=ROOT)
    for name in paths.split(b'\0'):
        if name:
            path = ROOT / os.fsdecode(name)
            digest.update(name + b'\0')
            digest.update(hashlib.sha256(path.read_bytes()).digest())
    return {'head': git('rev-parse', 'HEAD'), 'changes': git('status', '--short', '-uno'),
            'diffSha256': digest.hexdigest()}


def status():
    latest = REPORTS / 'latest.json'
    info = json.loads(latest.read_text()) if latest.exists() else {'status': 'idle'}
    active = False
    if (REPORTS / 'run.lock').exists():
        with (REPORTS / 'run.lock').open('r') as lock:
            try:
                fcntl.flock(lock, fcntl.LOCK_SH | fcntl.LOCK_NB)
            except BlockingIOError:
                active = True
    if not active and info['status'] == 'running':
        info['status'] = 'interrupted'
    return dict(info, active=active, paused=(REPORTS / 'PAUSE').exists())


def run_step(cmd, cwd, log, env, timeout=1800):
    with log.open('w') as out:
        proc = subprocess.Popen(cmd, cwd=cwd, stdout=out, stderr=subprocess.STDOUT,
                                env=env, start_new_session=True)
        try:
            return proc.wait(timeout=timeout)
        except BaseException as exc:
            try:
                os.killpg(proc.pid, signal.SIGTERM)
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                os.killpg(proc.pid, signal.SIGKILL)
                proc.wait()
            except ProcessLookupError:
                pass
            if isinstance(exc, subprocess.TimeoutExpired):
                return 124
            raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--full', action='store_true', help='Run all Python tests and browser/media checks')
    parser.add_argument('--status', action='store_true', help='Read the last report and live lock')
    parser.add_argument('--task', help='Backlog ID for the report')
    args = parser.parse_args()
    if args.status:
        print(json.dumps(status(), ensure_ascii=False, indent=2))
        return 0
    if not args.task:
        parser.error('请用 --task 指定任务编号')
    if (REPORTS / 'PAUSE').exists():
        print('验收循环已暂停。')
        return 75
    REPORTS.mkdir(exist_ok=True, parents=True)
    lock = (REPORTS / 'run.lock').open('a')
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print('已有验收正在运行，跳过重复请求。')
        return 75
    stamp = datetime.now().astimezone().strftime('%Y%m%d-%H%M%S-%f')
    out = REPORTS / stamp
    out.mkdir()
    info = dict(task=args.task, full=args.full, source=signature(), steps=[], status='running')
    print(out, flush=True)

    def save():
        info['updated'] = datetime.now().astimezone().isoformat(timespec='seconds')
        for path in (out / 'result.json', REPORTS / 'latest.json'):
            tmp = path.with_suffix('.tmp')
            tmp.write_text(json.dumps(dict(info, run=stamp), ensure_ascii=False, indent=2) + '\n')
            tmp.replace(path)

    env = dict(os.environ, HYPERFRAMES_NO_TELEMETRY='1', HF_HUB_OFFLINE='1', TRANSFORMERS_OFFLINE='1',
               AVS_EDITOR_FIXTURES=str(Path(os.getenv('AVS_EDITOR_FIXTURES', ROOT.parent / '剪辑台验证')).resolve()))
    xml = out / 'pytest.xml'
    suite = [PYTHON, '-m', 'pytest', '-q', '-o', 'addopts=', '--tb=short', '--junitxml', str(xml)]
    if not args.full:
        suite.extend('tests/test_accept_loop.py tests/test_asset_licenses.py tests/test_edit.py tests/test_edit_export_recovery.py tests/test_deliver.py tests/test_workbench.py tests/test_edited_talk.py tests/test_ops_parity.py'.split())
    checks = [('pytest', suite), ('types', ['node_modules/.bin/tsc', '-p', 'workbench/editor', '--noEmit']),
              ('registry', [PYTHON, 'tools/ops.py', 'export', '--check']),
              ('curves', ['node', 'tests/editor_keyframes.mjs'])]
    if args.full:
        checks.extend([('editor', ['node', 'tests/e2e_editor.mjs']),
                       ('seek', ['node', 'tests/editor_seek_stress.mjs']),
                       ('workbench', ['node', 'tests/e2e_workbench.mjs']),
                       ('workstate', ['node', 'tests/e2e_work_state.mjs']),
                       ('pair', [PYTHON, '-m', 'tests.editor_pair_render']),
                       ('visual', [PYTHON, '-m', 'tests.editor_visual_render']),
                       ('gain', [PYTHON, '-m', 'tests.editor_gain']),
                       ('variants', [PYTHON, '-m', 'tests.editor_variants']),
                       ('canvas', [PYTHON, '-m', 'tests.test_edit_canvas']),
                       ('delivery', [PYTHON, 'tests/editor_delivery.py']),
                       ('interrupt', [PYTHON, '-m', 'tests.editor_interrupt']),
                       ('migration', [PYTHON, '-m', 'tests.editor_migration'])])
    save()
    try:
        with tempfile.TemporaryDirectory(prefix='avs-accept-') as temp:
            clone = Path(temp) / 'studio'
            if Path(temp).resolve().is_relative_to(ROOT):
                raise RuntimeError('临时目录必须在仓库外')
            for name, command in [('copy', ['cp', '-cR', str(ROOT), str(clone)]), *checks]:
                if (REPORTS / 'PAUSE').exists():
                    info['status'] = 'paused'
                    return 75
                step = dict(name=name, status='running')
                info['steps'].append(step)
                save()
                start = time.monotonic()
                code = run_step(command, ROOT if name == 'copy' else clone, out / (name + '.log'), env)
                step.update(seconds=round(time.monotonic() - start, 2), code=code,
                            status='pass' if code == 0 else 'fail')
                if name == 'pytest':
                    cases = ElementTree.parse(xml).findall('.//testcase') if xml.exists() else []
                    step.update(collected=len(cases), skipped=sum(c.find('skipped') is not None for c in cases))
                    if not code and (not cases or step['skipped']):
                        step['status'] = 'review'
                print(step, flush=True)
                save()
                if name == 'copy' and code:
                    break
        info['status'] = 'pass' if all(s['status'] == 'pass' for s in info['steps']) else 'fail'
        if signature() != info['source']:
            info['sourceChanged'] = True
            if info['status'] == 'pass':
                info['status'] = 'source-changed'
    except BaseException as exc:
        info.update(status='interrupted', error=str(exc))
        raise
    finally:
        save()
        lock.close()
    return 0 if info['status'] == 'pass' else 1


if __name__ == '__main__':
    sys.exit(main())
