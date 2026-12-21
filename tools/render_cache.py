"""Inspect or trim verified, regenerable FFV1 shot pairs in one project."""
from __future__ import annotations

import argparse
from contextlib import contextmanager
import fcntl
import json
import os
from pathlib import Path
import re
import sys

if __package__ in ('', None):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from tools._fingerprint import file_sha256


@contextmanager
def locked_store(project, *, create=False, blocking=True):
    """Serialize writers with cleanup. Lock the directory so an inventory creates no files."""
    project = Path(project).resolve(strict=True)
    store = project / '.render-cache' / 'shots-v1'
    if store.resolve() != store:
        raise ValueError('缓存路径不能包含符号链接')
    if create:
        store.mkdir(parents=True, exist_ok=True)
    if not store.exists():
        yield None
        return
    fd = os.open(store, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
    try:
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | (0 if blocking else fcntl.LOCK_NB))
        except BlockingIOError as exc:
            raise RuntimeError('镜头正在生成或整理，请稍后重试') from exc
        yield store
    finally:
        os.close(fd)


def pair_info(path, *, verify=False):
    """Only recognize a regular pair emitted by shot_cache.encode."""
    key = path.stem
    if not re.fullmatch('[a-f0-9]{64}', key) or path.suffix != '.mkv':
        return None
    side = path.with_suffix('.json')
    try:
        if any(f.is_symlink() or not f.is_file() or f.stat().st_nlink != 1 for f in (path, side)):
            return None
        if side.stat().st_size > 4096:
            return None
        meta = json.loads(side.read_text(encoding='utf-8'))
        if (not isinstance(meta, dict) or meta.get('key') != key
                or not re.fullmatch('[a-f0-9]{64}', str(meta.get('sha', '')))):
            return None
        if verify and file_sha256(path) != meta['sha']:
            return None
        return path.stat().st_mtime_ns, path.stat().st_size + side.stat().st_size
    except (ValueError, OSError):
        return None


def manage(project, *, keep_bytes=None, apply=False):
    project = Path(project).resolve(strict=True)
    if not (project / 'project.json').is_file():
        raise ValueError('请选择含 project.json 的项目')
    if keep_bytes is not None and (type(keep_bytes) is not int or keep_bytes < 0):
        raise ValueError('保留容量必须是非负整数')
    if apply and keep_bytes is None:
        raise ValueError('清理时必须明确指定 --keep-mib')
    report = dict(project=project.name, apply=apply, budgetBytes=keep_bytes, count=0, beforeBytes=0,
                  afterBytes=0, plannedBytes=0, removedBytes=0, skipped=[], selected=[])
    with locked_store(project, blocking=False) as store:
        if store is None:
            return report
        entries = []
        for path in store.glob('*.mkv'):
            info = pair_info(path)
            if info is None:
                report['skipped'].append(path.name)
                continue
            entries.append((*info, path))
        report['count'] = len(entries)
        report['beforeBytes'] = sum(size for _, size, _ in entries)
        if keep_bytes is not None:
            for stamp, size, path in sorted(entries, key=lambda e: (e[0], e[2].name)):
                if report['beforeBytes'] - report['plannedBytes'] <= keep_bytes:
                    break
                if pair_info(path, verify=True) != (stamp, size):
                    report['skipped'].append(path.name)
                    continue
                report['selected'].append(path.name)
                report['plannedBytes'] += size
                if apply:
                    path.unlink()
                    path.with_suffix('.json').unlink()
                    report['removedBytes'] += size
        report['afterBytes'] = report['beforeBytes'] - report['removedBytes']
    return report


def main():
    parser = argparse.ArgumentParser(description='清点项目镜头缓存，默认仅预览，按生成时间先清理旧片段')
    parser.add_argument('--project', type=Path, required=True)
    parser.add_argument('--keep-mib', type=int, help='目标保留容量，0 表示不保留可验证的缓存')
    parser.add_argument('--apply', action='store_true', help='执行清理，需要 --keep-mib')
    args = parser.parse_args()
    limit = None if args.keep_mib is None else args.keep_mib * 1024**2
    try:
        print(json.dumps(manage(args.project, keep_bytes=limit, apply=args.apply), ensure_ascii=False, indent=2))
    except (RuntimeError, OSError, ValueError) as exc:
        parser.error(str(exc))


if __name__ == '__main__':
    main()
