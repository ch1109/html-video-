"""Project-owned storyboard artwork. Read only finished image files from dedicated folders."""
from pathlib import Path
import re
from urllib.parse import quote

_EXT = {'.jpg', '.jpeg', '.png', '.webp'}
_FOLDERS = ('previews/storyboard', 'plan/storyboard', 'plan/frames', 'previews/frames', 'storyboard', 'assets/storyboard', 'previews')


def _key(name):
    return [int(p) if p.isdigit() else p for p in re.split(r'(\d+)', name.casefold())]


def collect(root: Path, project: Path) -> list[dict]:
    """Prefer individual frames. Retain existing contact sheets as a labelled fallback."""
    frames, sheets = [], []
    # 与工作台取脚本的顺序一致；画面比脚本旧，就是按旧脚本画的
    script = next((f for f in (project / 'inputs' / 'script.txt', project / 'script.txt') if f.is_file()), None)
    drawn_for = script.stat().st_mtime_ns if script else 0
    base = (root / 'projects').resolve()
    if project.is_symlink() or project.resolve().parent != base:
        return []
    for rel in _FOLDERS:
        folder = project / rel
        try:
            if not folder.is_dir() or folder.resolve() != project.resolve() / rel:
                continue
            for image in folder.iterdir():
                name = image.name
                if name.startswith(('.', '~')) or image.suffix.lower() not in _EXT:
                    continue
                sheet = image.stem.lower().startswith(('contact-sheet', 'contact_sheet', 'storyboard-sheet', 'storyboard-overview', '分镜总览')) or image.stem.lower() == 'storyboard'
                if rel == 'previews' and not sheet and not re.match(r'^(?:draft[-_]sc|shot|storyboard|分镜|s)[-_ ]?\d', name, re.I):
                    continue
                try:
                    if image.is_symlink() or not image.is_file():
                        continue
                    stat = image.stat()
                    if not stat.st_size:
                        continue
                    path = image.relative_to(root).as_posix()
                    row = {'name': image.stem, 'sheet': sheet,
                           'url': '/files/' + quote(path) + '?rev=' + str(stat.st_mtime_ns) + '-' + str(stat.st_size),
                           **({'stale': True} if stat.st_mtime_ns < drawn_for else {})}
                    (sheets if sheet else frames).append(row)
                except (OSError, ValueError):
                    continue
        except OSError:
            continue
    return sorted(frames, key=lambda item: _key(item['name'])) + sorted(sheets, key=lambda item: _key(item['name']))
