"""Synthetic fixtures exercise the read-only checker, never the human acceptance criterion."""
import json
import pytest
from tests.edited_talk import inspect, mapping_issues
from tests.media import make_video
from tools._fingerprint import file_sha256


@pytest.fixture
def sample():
    modes = ['talk', 'talk-text', 'talk-media', 'broll', 'evidence', 'motion']
    shots = [dict(shotId=str(i), displayMode=mode, overlayBox=[0.7, 0.1, 0.2, 0.1],
                  startFrame=i * 10, endFrameExclusive=(i + 1) * 10) for i, mode in enumerate(modes)]
    mapping = [dict(assetId='A', sourceStartFrame=i, sourceEndFrameExclusive=i+30,
                    startFrame=i, endFrameExclusive=i+30, sourceFps=30) for i in (0, 30)]
    return dict(scenes=[dict(shots=shots, sourceMapping=mapping)]), dict(
        id='A', license='commercial-ok', safeZones=dict(subject=[0, 0, 0.5, 0.5]))


def test_mapping_and_overlay(sample):
    board, asset = sample
    assert not mapping_issues(board, asset, 60, 30)
    scene = board['scenes'][0]
    scene['shots'][1]['overlayBox'] = [0, 0, 0.2, 0.2]
    scene['sourceMapping'][1]['sourceStartFrame'] = 31
    assert len(mapping_issues(board, asset, 60, 30)) == 2


def test_synthetic_media_checks_only(tmp_path, sample):
    board, asset = sample
    file = make_video(tmp_path / 'fixture.mp4')
    asset.update(path=file.name, sha256=file_sha256(file))
    cfg = dict(inputMode='tts-preview', delivery=dict(width=270, height=480, fps=30),
               exports=[dict(version='v001', path=file.name, sha256=asset['sha256'])])
    def write(name, value):
        p = tmp_path / name
        p.parent.mkdir(exist_ok=True)
        p.write_text(json.dumps(value))
    write('project.json', cfg)
    with pytest.raises(ValueError, match='edited-talk'):
        inspect(tmp_path, 'A')
    cfg['inputMode'] = 'edited-talk'
    write('project.json', cfg)
    write('plan/storyboard.json', board)
    write('assets/assets.json', dict(assets=[asset]))
    result = inspect(tmp_path, 'A')
    assert not result['issues'] and result['humanReview'].startswith('待')
    assert any(c['name'] == 'audio-present' and c['state'] == 'pass' for c in result['output']['checks'])
