"""Read-only review annotations against the cut they were drawn on, under project_lock."""
import math
from decimal import Decimal, ROUND_CEILING

from tools import edit, project_meta


_INVALID = (OSError, ValueError, TypeError, KeyError, AttributeError, ArithmeticError, edit.Error)


def _interval(card, timeline):
    fps, duration = timeline['fps'], timeline['duration']
    if card.get('range') == 'all':
        return 0, duration
    if card.get('range') == 'range':
        start, end = (Decimal(str(card[k])) * fps for k in ('timeSec', 'endSec'))
        if not 0 <= start < end:
            raise ValueError('无效区间')
        lo, hi = int(start), int(end.to_integral_value(rounding=ROUND_CEILING))
    else:
        lo = card['frame'] if 'frame' in card else round(float(card['timeSec']) * fps)
        hi = lo + 1
    return edit.integer(lo, 0, duration - 1), edit.integer(hi, lo + 1, duration)


def _bounds(point):
    if 'box' in point:
        box = point['box']
        x, y, w, h = (float(box[k]) for k in ('left', 'top', 'width', 'height'))
        if not (0 <= x < x+w <= 1.000001 and 0 <= y < y+h <= 1.000001):
            raise ValueError('无效框选')
        return x, y, x+w, y+h
    x, y = float(point['x']), float(point['y'])
    if not (0 <= x <= 1 and 0 <= y <= 1):
        raise ValueError('无效位置')
    return x, y, x, y


def _hit(c, t, box):
    # Match Layer's layout in composition.tsx. Dynamic geometry needs the player.
    if any(k in c.get('visualRanges', {}) for k in ('x','y','scale')):
        return None
    if any(c.get(k, 'none') not in (None, 'none', '') for k in
           ('animation', 'enter', 'exit', 'loopMotion', 'transition', 'fx')) or any(
            k in c.get('keyframes', {}) for k in ('width','height','fontSize','scale','x','y','rotation')):
        return None
    width, height = t['width'], t['height']
    w, h = width, height
    if c['kind'] == 'shape':
        w = h = width * 0.23
    elif c['kind'] == 'text':
        w, h = width * 0.9, c.get('fontSize', 64) * 1.6
    scale = c.get('scale', 1)
    hw, hh = c.get('width', w)*scale/2, c.get('height', h)*scale/2
    x, y, right, bottom = box
    dx = (x+right-1)*width/2 - c.get('x', 0)
    dy = (y+bottom-1)*height/2 - c.get('y', 0)
    bw, bh = (right-x)*width/2, (bottom-y)*height/2
    angle = math.radians(c.get('rotation', 0))
    a, b = math.cos(angle), math.sin(angle)
    # Check both rectangles' axes, including vertical and rotated layers.
    return (abs(dx) <= bw + hw*abs(a) + hh*abs(b) and abs(dy) <= bh + hw*abs(b) + hh*abs(a)
            and abs(dx*a + dy*b) <= hw + bw*abs(a) + bh*abs(b)
            and abs(dy*a - dx*b) <= hh + bw*abs(b) + bh*abs(a))


def _map(card, t, context, current):
    lo, hi = _interval(card, t)
    box = _bounds(card['point']) if card.get('point') else None
    tracks = edit.index(t['tracks'])
    result = dict(state='current' if current else 'historical', revision=t['revision'],
                  interval=dict(start=lo, end=hi), scopeOverlap=None, clipIds=[], uncertainIds=[], lockedIds=[])
    if current and context['scopeState'] == 'active' and not context['readonly']:
        scope = context['aiScope']['scope']
        start, end = max(lo, scope['start']), min(hi, scope['end'])
        if start < end:
            result['scopeOverlap'] = dict(start=start, end=end)
    outgoing = {c.get('previous') for c in t['clips'] if c.get('transitionFrames')
                and c['start'] < hi and c['start'] + c['transitionFrames'] > lo}
    for c in t['clips']:
        track = tracks[c['track']]
        if track.get('hidden'):
            continue
        if c['start'] >= hi or c['start'] + c['duration'] <= lo:
            if c['id'] not in outgoing:
                continue
        if box and c['kind'] == 'audio':
            continue
        hit = None if c['id'] in outgoing else (_hit(c, t, box) if box else True)
        if hit is False:
            continue
        result['uncertainIds' if hit is None else 'clipIds'].append(c['id'])
        if c.get('locked') or track.get('locked'):
            result['lockedIds'].append(c['id'])
    return result


def attach(project, result, cards):
    """Never turn a review range into an edit grant, even after resuming an existing claim."""
    cards = [*cards, *result['preserve']]
    result['editing'] = None
    for card in cards:
        card['editing'] = dict(state='unmapped', scopeOverlap=None)
    try:
        if not edit.api.safe_resolve(project, 'edit/timeline.json').is_file():
            return
        live = edit.get(project)
        rev = edit.integer(live['revision'])
        cfg = project_meta.load_cfg(project)
        exports = {e['version']: e for e in cfg.get('exports', [])}
        bound = edit.active_scope(project)
        state = 'unbound'
        if bound is not None:
            state = 'stale'
            if edit.integer(bound['revision']) == rev:
                start = edit.integer(bound['scope']['start'], 0, live['duration'] - 1)
                edit.integer(bound['scope']['end'], start + 1, live['duration'])
                state = 'active'
        context = dict(revision=rev, fps=live['fps'], duration=live['duration'], aiScope=bound,
                       scopeState=state, readonly=bool(project_meta.readonly_reason(project) or cfg.get('status') == 'approved'))
    except _INVALID:
        result['editing'] = dict(scopeState='invalid', readonly=True)
        return
    result['editing'] = context
    snapshots = {rev: live}
    for card in cards:
        try:
            # A reopened note can refer to a newer cut, but the box was drawn on exportVersion.
            version = card['exportVersion']
            target = edit.integer(exports[version]['render']['editRevision'], 0, rev)
            if target not in snapshots:
                snapshots[target] = edit.historical(project, live, target)
            t = snapshots[target]
            if t['revision'] != target:
                continue
            current = target == rev and version == result['version'] == card['baseVersion']
            card['editing'] = _map(card, t, context, current)
        except _INVALID:
            continue
