"""Read-only AT-19 evidence for a single continuous, same-rate edited talk master."""
import argparse
import json
from pathlib import Path

from tools import assemble, check_output, _media
from tools._fingerprint import file_sha256


def mapping_issues(board, asset, frames, fps):
    issues = []
    shots = [shot for scene in board['scenes'] for shot in scene['shots']]
    modes = {shot.get('displayMode') for shot in shots}
    if not {'broll', 'talk-text'} <= modes or not modes.intersection({'evidence', 'motion'}):
        issues.append('样片需包含 B-roll、花字及证据或动态图形')
    subject = (asset.get('safeZones') or {}).get('subject')
    if not (isinstance(subject, list) and len(subject) == 4 and min(subject) >= 0
            and min(subject[2:]) > 0 and subject[0] + subject[2] <= 1 and subject[1] + subject[3] <= 1):
        issues.append('缺少有效的归一化主体保护区')
    else:
        for shot in shots:
            if shot.get('displayMode') not in ('talk', 'talk-text', 'talk-media'):
                continue
            box = shot.get('overlayBox')
            if not box and shot.get('displayMode') == 'talk':
                continue
            if not isinstance(box, list) or len(box) != 4 or assemble._rects_overlap(box, subject):
                issues.append(f"{shot['shotId']} 叠加区域缺失或遮挡主体")
    mappings = [m for sc in board['scenes'] for m in sc.get('sourceMapping', [])
                if m.get('assetId') == asset['id']]
    cursor = 0
    for m in sorted(mappings, key=lambda x: x['startFrame']):
        end = m['endFrameExclusive']
        if (m['startFrame'] != cursor or m['sourceStartFrame'] != cursor or end <= cursor
                or m['sourceEndFrameExclusive'] != end or m['sourceFps'] != fps):
            issues.append(f'第 {cursor} 帧起源片与成片映射不连续或不同速')
        cursor = end
    if cursor != frames:
        issues.append('源片映射未完整覆盖成片')
    return issues


def inspect(project, source_id):
    def read(name):
        return json.loads((project / name).read_text(encoding='utf-8'))

    cfg = read('project.json')
    if cfg.get('inputMode') != 'edited-talk':
        raise ValueError('仅核验 edited-talk 项目，不能用合成音样片替代')
    board = read('plan/storyboard.json')
    assets = {a['id']: a for a in read('assets/assets.json')['assets']}
    asset = assets[source_id]
    record = cfg['exports'][-1]
    source = project / asset['path']
    output = project / record['path']
    if file_sha256(source) != asset['sha256'] or file_sha256(output) != record['sha256']:
        raise ValueError('源片或成片摘要与登记不符')
    expect = check_output.expect_from_project(project)
    expect['audio'] = 'required'
    issues = mapping_issues(board, asset, expect['frames'], expect['fps'])
    issues.extend(assemble.validate_source_mappings(project, board, commercial=cfg.get('commercial', True)))
    info = _media.probe(source)
    if (not _media.audio_stream(info) or not _media.video_stream(info)
            or abs(_media.fps_of(_media.video_stream(info)) - expect['fps']) > 0.001
            or _media.frame_count(info) != expect['frames']):
        issues.append('请核对底片音视频流、帧率与总帧数。本检查仅覆盖同帧率整条底片')
    report = check_output.inspect(output, expect).to_dict()
    return dict(version=record['version'], videoSha256=record['sha256'], sourceSha256=asset['sha256'],
                issues=issues, output=report, humanReview='待核对真人来源、逐段口型、主音连续性与实际遮挡')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('project', type=Path)
    parser.add_argument('source_id')
    args = parser.parse_args()
    try:
        result = inspect(args.project, args.source_id)
    except (OSError, ValueError, TypeError, KeyError, IndexError, RuntimeError) as exc:
        parser.error(str(exc))
    print(json.dumps(result, ensure_ascii=False, indent=2))
    raise SystemExit(int(bool(result['issues']) or result['output']['status'] != 'pass'))
