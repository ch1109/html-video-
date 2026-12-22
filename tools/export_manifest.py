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


def _backup_file(root, rel):
    path = root / rel
    if (Path(rel).is_absolute() or '..' in Path(rel).parts or path.resolve() != path
            or not path.is_relative_to(root) or not path.is_file()):
        raise ValueError(f'无法打包或恢复文件：{rel}')
    return path


def create_backup(project, cfg, evidence, index, version):
    """Stage only the selected edit's inputs. Never put raw sources in the delivery ZIP."""
    import shutil
    import tempfile
    from tools import edit, edit_render
    from tools import edit_media as media
    root = project.parent.parent
    if project.parent.name != 'projects' or not evidence:
        raise ValueError('完整备份需要 projects 下带版本清单的剪辑台导出，请在副本重新导出')
    if evidence['environment'] != environment():
        raise ValueError('当前渲染环境与所选版本不同，请先恢复对应代码与依赖锁')
    pid = edit.api.validate_ident(project.name)
    parent = root / '.workbench/backups' / pid
    dest = parent / edit.api.validate_ident(version)
    if parent.resolve() != parent or dest.exists() or dest.is_symlink():
        raise ValueError(f'备份目录无效或已存在，请更换交付版本：{version}')
    timeline = evidence['timeline']
    refs = sorted(edit.refs(timeline))
    if refs != evidence['assets']:
        raise ValueError('版本素材清单不一致')
    parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=parent) as temp:
        stage = Path(temp) / 'workspace'
        p = stage / 'projects' / pid
        rows, shared = [], []
        for ref in refs:
            source = _backup_file(root, ref)
            if media.source(project, ref) != source:
                raise ValueError(f'素材引用不一致：{ref}')
            out = stage / ref
            out.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, out)
            meta = index.get(ref)
            if meta:
                row = {k: meta[k] for k in ('id', 'assetId', 'source', 'provider', 'license', 'purpose',
                       'commercialApproval', 'sha256', 'originalName', 'type') if k in meta}
                if ref.startswith('media/'):
                    shared.append(dict(row, path=ref))
                else:
                    row.setdefault('id', row.get('assetId') or 'AST-' + file_sha256(out)[:20])
                    rows.append(dict(row, path=out.relative_to(p).as_posix()))
        external = sorted({c.get('font') or 'PingFang SC, sans-serif' for c in timeline['clips']
                           if c['kind'] == 'text' and not c.get('fontSrc')})
        if any(c['kind'] == 'canvas' for c in timeline['clips']):
            p.mkdir(parents=True, exist_ok=True)
            pages = media.canvas_ids(timeline)
            if pages & {None, media.live_canvas(project)}:
                shutil.copyfile(_backup_file(project, 'output_video.html'), p / 'output_video.html')
            media.save_canvas(p, timeline, source=project)
            external.append('画布 HTML 内部引用需人工核对')
        base = {k: cfg[k] for k in ('title', 'engine', 'delivery', 'timingDriver', 'purpose', 'commercial',
                                    'commercialBlocked', 'license', 'editPolicy') if k in cfg}
        edit.write(p / 'project.json', dict(base, projectId=pid, status='created', exports=[]))
        edit.write(p / 'edit/timeline.json', dict(timeline, history=[], undo=[], redo=[]))
        edit.write(p / 'plan/storyboard.json', evidence['storyboard'])
        edit.write(p / 'assets/assets.json', {'assets': rows})
        edit.write(stage / 'media/catalog.json', {'assets': shared})
        if edit_render.fingerprint(p, edit.get(p)) != evidence['content']:
            raise ValueError('备份期间素材发生变化，请重新核对')
        hashes = {f.relative_to(stage).as_posix(): file_sha256(f) for f in stage.rglob('*') if f.is_file()}
        info = dict(projectId=pid, version=evidence['version'], content=evidence['content'],
                    environment=evidence['environment'], external=external, files=hashes)
        edit.write(stage / 'backup.json', info)
        stage.rename(dest)
    return dict(path=dest.relative_to(root).as_posix(), external=external, assets=len(refs),
                manifestSha256=file_sha256(dest / 'backup.json'))


def restore_backup(backup, target, expected_sha256=None):
    """Restore into a new workspace without merging files or inheriting approval."""
    import shutil
    import tempfile
    from tools import edit, edit_render
    backup, target = Path(backup).resolve(), Path(target).absolute()
    if target.exists() or target.is_symlink():
        raise FileExistsError(target)
    manifest = _backup_file(backup, 'backup.json')
    if expected_sha256 and file_sha256(manifest) != expected_sha256:
        raise ValueError('备份清单摘要不匹配')
    info = edit.read(manifest)
    pid = edit.api.validate_ident(info['projectId'])
    if info['environment'] != environment():
        raise ValueError('渲染源文件或依赖锁版本与导出时不同，请先恢复对应版本')
    with tempfile.TemporaryDirectory(dir=target.parent) as temp:
        stage = Path(temp) / 'workspace'
        for rel, digest in info['files'].items():
            src = _backup_file(backup, rel)
            dst = stage / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, dst)
            if file_sha256(dst) != digest:
                raise ValueError(f'备份文件摘要不匹配：{rel}')
        p = stage / 'projects' / pid
        cfg = edit.read(p / 'project.json')
        if cfg.get('status') != 'created' or cfg.get('approval') or cfg.get('exports'):
            raise ValueError('恢复工程必须为未审批的新副本')
        if edit_render.fingerprint(p, edit.read(p / 'edit/timeline.json')) != info['content']:
            raise ValueError('恢复后的剪辑内容不匹配')
        stage.rename(target)
    return target / 'projects' / pid


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description='从本地剪辑备份恢复至不存在的新工作区')
    parser.add_argument('--restore', required=True, type=Path)
    parser.add_argument('--target', required=True, type=Path)
    parser.add_argument('--sha256', required=True, help='交付清单 localBackup.manifestSha256')
    args = parser.parse_args()
    try:
        print(restore_backup(args.restore, args.target, args.sha256))
    except (OSError, ValueError, KeyError, TypeError) as exc:
        parser.error(str(exc))
