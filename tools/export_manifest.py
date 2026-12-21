"""Immutable edit export evidence. Do not infer past environment from today's code."""
import hashlib
import json
import re
from pathlib import Path

from tools._fingerprint import file_sha256

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ('workbench/editor/render.tsx', 'workbench/editor/composition.tsx',
           'workbench/editor/motion.tsx', 'workbench/editor/motion.json',
           'package.json', 'package-lock.json')


def environment():
    return {name: file_sha256(ROOT / name) for name in SOURCES}


def available_version(project, exports):
    from tools.render import next_version
    # A process may have stopped after publishing any one file but before
    # registering the record. Never delete or reuse these unclaimed versions.
    occupied = list(exports)
    for folder in ('exports', 'edit/exports'):
        for path in (project / folder).glob('v*.*'):
            occupied.append({'version': path.name.split('.')[0]})
    return next_version(occupied)


def save(project, record, timeline, board, environment_files, check):
    from tools import edit
    version = record['version']
    payload = dict(schema=1, version=version, videoSha256=record['sha256'],
                   content=record['contentFingerprint'], environment=environment_files,
                   timeline=edit.snapshot(timeline), storyboard=board, editCheck=check,
                   reviewSha256=record['reviewTimelineSha256'], assets=sorted(edit.refs(timeline)))
    raw = json.dumps(payload, ensure_ascii=False, allow_nan=False, indent=2).encode()
    path = project / 'exports' / f'{version}.manifest.json'
    with path.open('xb') as out:
        out.write(raw)
    record['manifestSha256'] = hashlib.sha256(raw).hexdigest()


def load(project, record):
    from tools import project_timeline
    version = record['version']
    if not re.fullmatch(r'v[0-9]{3,}', version):
        raise ValueError('版本编号无效')
    path = project / 'exports' / f'{version}.manifest.json'
    if path.is_symlink() or not path.resolve().is_relative_to(project.resolve()):
        raise ValueError('版本清单路径无效')
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != record['manifestSha256']:
        raise ValueError('版本清单已变化')
    data = json.loads(raw)
    if (data['version'] != version or data['videoSha256'] != record['sha256']
            or data['content'] != record['contentFingerprint'] or data['content'] != record['compositionFingerprint']
            or data['reviewSha256'] != record['reviewTimelineSha256']
            or not project_timeline.read_snapshot(project, record)):
        raise ValueError('版本清单、审片快照与成片不一致')
    return data


def verified_review(project, record, evidence):
    if not isinstance(evidence, dict) or not evidence:
        return False
    try:
        return evidence == review_evidence(project, record, evidence.get('kind') == 'human')
    except (KeyError, ValueError, TypeError):
        return False


def review_evidence(project, record, human=False):
    version, sha = record['version'], record['sha256']
    if not re.fullmatch(r'v[0-9]{3,}', version):
        raise ValueError('版本编号无效')
    if human is True:
        return dict(kind='human', version=version, videoSha256=sha)
    path = project / 'review' / f'{version}.independent.json'
    if path.is_file() and not path.is_symlink() and path.resolve().is_relative_to(project.resolve()):
        try:
            raw = path.read_bytes()
            data = json.loads(raw)
            if (isinstance(data, dict) and data.get('version') == version
                    and data.get('videoSha256') == sha and data.get('reviewer')
                    and data.get('conclusion') and data.get('status') == 'pass'):
                return dict(kind='independent', version=version, videoSha256=sha,
                            reportSha256=hashlib.sha256(raw).hexdigest())
        except (OSError, ValueError):
            pass
    return None
