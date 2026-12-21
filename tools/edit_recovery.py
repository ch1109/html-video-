"""Restore missing imports at their registered paths, retaining license provenance."""
import os
import re
import shutil
import tempfile
from pathlib import Path

from tools import edit_media as media, workbench_api as api
from tools._fingerprint import file_sha256


def storage(p, refs):
    counts = {key: dict(files=0, bytes=0) for key in ('originals', 'proxies', 'cache')}
    def count(group, path):
        counts[group]['bytes'] += path.stat().st_size
        counts[group]['files'] += 1

    originals = {media.source(p, ref) for ref in refs}
    originals.update(media.source(p, item['src']) for item in media.catalog(p)
                     if item['src'].startswith(f'projects/{p.name}/') and '/exports/' not in item['src'])
    for path in originals:
        if path.is_file():
            count('originals', path)
    for folder in (api.safe_resolve(p, 'edit/cache'),
                   api.safe_resolve(p.parent.parent, 'previews/edit-cache/'+p.name)):
        for file in folder.glob('*'):
            if (file not in originals and not file.is_symlink() and file.is_file()
                    and re.fullmatch(r'[0-9a-f]{24}\.(mp4|json|jpg)', file.name)):
                count('proxies' if file.suffix == '.mp4' else 'cache', file)
    return counts


def plan(p, missing):
    registry = api.safe_resolve(p, 'assets/assets.json')
    rows = (api._read_json_safe(registry) or {}).get('assets', [])
    inputs = api.safe_resolve(p, 'inputs')
    if inputs != p / "inputs":
        raise api.WorkbenchError("EDIT_MEDIA", "请使用项目实际的 inputs 目录")
    candidates = {}
    names = set()
    for path in sorted(inputs.rglob('*')) if missing else ():
        if (media.kind(path) and path.is_file() and path.resolve() == path
                and not any(s.startswith('.') for s in path.relative_to(inputs).parts)):
            names.add(path.name)
            candidates.setdefault((media.kind(path), file_sha256(path)), media.reference(p, path))
    items = []
    for ref in missing:
        row, *duplicates = [r for r in rows if f"projects/{p.name}/{r.get('path')}" == ref] or [{}]
        item = dict(src=ref, status='缺少唯一可信的导入登记，请手动核对')
        items.append(item)
        digest = row.get('sha256')
        if (duplicates or row.get('provider') != 'edit-upload' or not digest
                or not re.fullmatch(r'edit/imports/[^/]+', row.get('path', ''))
                or media.source(p, ref) != p / row['path']):
            continue
        item['sha256'] = digest
        candidate = candidates.get((media.kind(ref), digest))
        if candidate:
            item.update(candidate=candidate, status='摘要一致')
        elif row.get('originalName') in names or Path(ref).name in names:
            item.update(status='同名文件摘要不符')
        else:
            item.update(status='inputs 中没有摘要一致的文件')
    return dict(items=items, ready=bool(items) and all('candidate' in i for i in items))


def restore(p, items):
    folder = api.safe_resolve(p, 'edit/imports')
    folder.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        staged = []
        for i, item in enumerate(items):
            copy = Path(tmp) / str(i)
            shutil.copyfile(media.source(p, item['candidate']), copy)
            if file_sha256(copy) != item['sha256']:
                raise api.WorkbenchError('EDIT_MEDIA', '复制期间素材摘要发生变化')
            dest = media.source(p, item['src'])
            if dest != p.parent.parent / item['src']:
                raise api.WorkbenchError('EDIT_MEDIA', '原件路径发生变化')
            staged.append((copy, dest))
        created = []
        try:
            for copy, dest in staged:
                os.link(copy, dest)  # exclusive publication, never overwrite a concurrent restore
                created.append((copy, dest))
        except OSError:
            for copy, dest in created:
                if dest.exists() and dest.samefile(copy):
                    dest.unlink()
            raise
