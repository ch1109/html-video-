"""Exercise the same registration through assembly, readiness, editing and delivery."""
import json

import pytest

from tests.test_deliver import _seed_project, _set_scene_params, _write_project_assets
from tools import assemble, deliver, edit_render, project_state


def setup_asset(tmp_path, case, status='approved'):
    root, p = _seed_project(tmp_path, status=status)
    cfg = json.loads((p / 'project.json').read_text())
    cfg['purpose'] = 'demo'
    permit = dict(approvedBy='owner', projectId=p.name, purpose='demo')
    if case == 'wrong-purpose':
        permit['purpose'] = 'other'
    if case == 'wrong-project':
        permit['projectId'] = 'other'
    if case == 'blank':
        permit['approvedBy'] = '  '
    if case == 'missing-id':
        del cfg['projectId'], permit['projectId']
    if case == 'blank-purpose':
        cfg['purpose'] = permit['purpose'] = ' '
    (p / 'project.json').write_text(json.dumps(cfg))
    row = dict(id='X', path='assets/x.png', license='restricted', commercialApproval=permit)
    if case in ('commercial-ok', 'unknown', 'forbidden', 'reference-only', 'unverified'):
        row = dict(id='X', path=row['path'], license=case)
    if case == 'conflict':
        (root / 'media/catalog.json').write_text(json.dumps({'assets': [dict(id='X', license='forbidden')]}))
    _write_project_assets(p, [row])
    (p / row['path']).write_bytes(b'fixture')
    _set_scene_params(p, dict(mediaSrc=row['path']))
    return root, p, cfg, row['path']


@pytest.mark.parametrize('case', ['commercial-ok', 'matched', 'wrong-purpose', 'wrong-project', 'blank',
                                  'missing-id', 'blank-purpose', 'unknown', 'conflict', 'forbidden',
                                  'reference-only', 'unverified'])
def test_commercial_decisions(tmp_path, case):
    root, p, cfg, path = setup_asset(tmp_path, case)
    ok = case in ('commercial-ok', 'matched')
    board = {'scenes': [{'sourceMapping': [{'assetId': 'X'}]}]}
    assert (not assemble.validate_source_mappings(p, board)) == ok
    assert (not project_state._gate(p, 'assets_ready', cfg)) == ok
    result = deliver.build_delivery_bundle(p, root=root)
    assert result.final_status() == ('pass' if ok else 'blocked')
    assert (p / 'deliverables').exists() == ok
    inventory, violations = edit_render.check_assets(p, cfg, [path])
    assert inventory[0]['commercialEligible'] == ok
    assert bool(violations) == (case in ('conflict', 'forbidden', 'reference-only', 'unverified'))


def test_draft_records_pending_license(tmp_path):
    root, p, _, path = setup_asset(tmp_path, 'wrong-purpose', 'awaiting_review')
    result = deliver.build_delivery_bundle(p, root=root, allow_draft=True)
    assert result.final_status() == 'needs-review'
    manifest = json.loads((p / 'deliverables/v001/delivery-manifest.json').read_text())
    assert manifest['licenseCheck']['passed'] is False
    assert manifest['licenseCheck']['pending'] == [path]


def test_conflict_propagates_across_aliases(tmp_path):
    root, p, cfg, path = setup_asset(tmp_path, 'commercial-ok')
    record = dict(id='X', license='forbidden', previewKeyframe='media/thumb.jpg')
    (root / 'media/catalog.json').write_text(json.dumps({'assets': [record]}))
    refs = ['X', path, str(p / path), f'projects/{p.name}/{path}', 'media/thumb.jpg']
    inventory, violations = edit_render.check_assets(p, cfg, refs)
    assert len(violations) == len(refs)
    assert all(item['notes'] == '授权登记冲突' for item in inventory)


def test_explicit_noncommercial_keeps_restricted_assembly(tmp_path):
    root, p, cfg, path = setup_asset(tmp_path, 'wrong-purpose')
    cfg['commercial'] = False
    (p / 'project.json').write_text(json.dumps(cfg))
    board = {'scenes': [{'sourceMapping': [{'assetId': 'X'}]}]}
    assert not assemble.validate_source_mappings(p, board, commercial=False)
    assert not project_state._gate(p, 'assets_ready', cfg)
    result = deliver.build_delivery_bundle(p, root=root)
    assert result.final_status() != 'blocked'
    inventory, _ = edit_render.check_assets(p, cfg, [path])
    assert not inventory[0]['commercialEligible']
