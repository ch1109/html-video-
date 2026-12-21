"""Find submitted notes and atomically claim work on a project's current cut."""
from pathlib import Path
import re
import time
import uuid

from tools import workbench_feedback as fb
from tools import workbench_api as api


def _submitted(item):
    return str(item.get('updatedAt') or item.get('submittedAt') or item.get('createdAt') or '')


def _reference(item):
    if item['status'] == 'open' and item.get('releasedFromVersion'):
        return item['releasedFromVersion']
    if item['status'] == 'reopened':
        return next((h['version'] for h in reversed(item.get('history') or [])
                     if h.get('to') == 'fixed' and h.get('version')), item.get('fixedIn') or item.get('exportVersion'))
    return item.get('exportVersion')


def _pending(items, selected=None):
    return [it for it in items if not it.get('draft') and it['status'] in fb.PENDING
            and it.get('author') != 'agent' and (selected is None or it['id'] in selected)]


def _valid_id(name):
    return bool(re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]{0,127}', name))


def _wait(stop):
    remaining = stop - time.monotonic()
    if remaining <= 0:
        return False
    time.sleep(min(remaining, 0.5))
    return True


def read(root, project_id=None, wait_sec=0):
    if project_id is not None and not _valid_id(project_id):
        raise ValueError('项目编号无效')
    deadline = time.monotonic() + min(30, max(0, wait_sec))
    base = Path(root).resolve() / 'projects'
    while True:
        groups = []
        files = [base / project_id / 'review/feedback.json'] if project_id else base.glob('*/review/feedback.json')
        for path in files:
            proj = path.parent.parent
            if not _valid_id(proj.name) or path.resolve() != path.absolute() or not path.is_file():
                continue
            items = _pending(fb.load(proj))
            if not items:
                continue
            versions = api.export_versions(proj)
            latest = versions[-1] if versions else None
            groups.append({'projectId': proj.name, 'version': latest, 'since': min(map(_submitted, items)),
                           'items': items, 'checkVersion': [it['id'] for it in items if not latest or _reference(it) != latest],
                           'handoff': {'projectId': proj.name, 'ids': ','.join(it['id'] for it in items)}})
        if groups or not _wait(deadline):
            return {'projects': sorted(groups, key=lambda g: (g['since'], g['projectId']))}


def claim(root, project_id, wait_sec=0, *, ids=None):
    """Only wait for selected notes. Stale cuts cannot starve a subsequent submission."""
    if not _valid_id(project_id):
        raise ValueError('项目编号无效')
    proj = Path(root).resolve() / 'projects' / project_id
    path = proj / 'review/feedback.json'
    stop = time.monotonic() + max(0, min(wait_sec, 30))
    selected = None if ids is None else set(ids)
    while True:
        result = {'projectId': project_id, 'claimed': [], 'review': []}
        if path.resolve() == path.absolute() and path.is_file():
            with fb.project_lock(proj):
                versions = api.export_versions(proj)
                current = versions[-1] if versions else None
                result['version'] = current
                items = fb.load(proj)
                claim_id = uuid.uuid4().hex
                for item in _pending(items, selected):
                    if not current or _reference(item) != current:
                        result['review'].append(item)
                        continue
                    fb.transition(item, 'in_progress', by='agent', note='已接手这条修改意见。',
                                  revision_id=claim_id, version=current)
                    result['claimed'].append(item)
                if result['claimed']:
                    result['claimId'] = claim_id
                    result['references'] = [_card(item) for item in result['claimed']]
                    _editing(proj, result, result['references'], items)
                    fb.save(proj, items)
                    return result
        if not _wait(stop):
            return result


def _base(item):
    """Use the actual cut the producer started from, even after another export."""
    if item.get('status') == 'in_progress':
        event = next((h for h in reversed(item.get('history') or []) if h.get('to') == 'in_progress'), {})
        if event.get('version'):
            return event['version']
        if event.get('from') == 'reopened' and item.get('fixedIn'):
            return item['fixedIn']
    return _reference(item)


def _card(item):
    keys = ('id', 'comment', 'timeSec', 'endSec', 'range', 'preserve', 'point', 'frame', 'line',
            'sceneId', 'shotId', 'severity', 'attribution', 'exportVersion', 'fixedIn')
    row = {key: item[key] for key in keys if item.get(key) is not None}
    row['baseVersion'] = _base(item)
    if item.get('status') == 'in_progress' and item.get('revisionId'):
        row['claimId'] = item['revisionId']
    history = item.get('history') or []
    for status, name in [('reopened', 'returnNote'), ('fixed', 'lastChange')]:
        note = next((h['note'] for h in reversed(history) if h.get('to') == status and h.get('note')), None)
        if note:
            row[name] = note
    return row


def _editing(project, result, cards, items):
    from tools import revision_selection
    result['preserve'] = [_card(it) for it in items if it.get('preserve') and not it.get('draft')
                          and it.get('author') != 'agent' and it['status'] != 'ignored']
    revision_selection.attach(project, result, cards)


def resume(project):
    """One read to recover where a production session stopped, without claiming again."""
    with fb.project_lock(project):
        versions = api.export_versions(project)
        current = versions[-1] if versions else None
        result = dict(projectId=project.name, version=current, ready=[], review=[], working=[], waitingForUser=[])
        items = fb.load(project)
        for item in items:
            if item.get('draft') or item.get('author') == 'agent':
                continue
            if item['status'] in fb.PENDING:
                key = 'ready' if current and _reference(item) == current else 'review'
            elif item['status'] == 'in_progress':
                key = 'working'
            elif item['status'] == 'fixed':
                key = 'waitingForUser'
            else:
                continue
            result[key].append(_card(item))
        cards = [row for key in ('ready', 'review', 'working', 'waitingForUser') for row in result[key]]
        _editing(project, result, cards, items)
        if result['ready']:
            result['claimArgs'] = dict(projectId=project.name, ids=[r['id'] for r in result['ready']])
        return result
