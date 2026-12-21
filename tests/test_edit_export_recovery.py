"""Interrupt the real publication code at four boundaries, with a fake encoder."""
import json
from pathlib import Path
import pytest
from tools import edit, edit_render, export_manifest, project_state, deliver, studio, render, workbench_api
from tools._contract import Result
from tools._fingerprint import file_sha256


@pytest.fixture
def project(tmp_path, monkeypatch):
    root = tmp_path.resolve()
    workbench_api.create_project(root,dict(projectId='P',title='test',width=1280,height=720,fps=30,timingDriver='silent',createStarterStoryboard=False))
    p=root/'projects/P'
    edit.dispatch(root,'P','apply',dict(revision=0,operations=[
        dict(op='add',clip=dict(id='one',kind='shape',track='video',start=0,duration=150)),
        dict(op='split',id='one',newId='two',frame=60),
        dict(op='add',clip=dict(id='sub',kind='text',track='caption',start=60,duration=90,text='new'))]))
    class Encoder:
        stdout=[]
        def __init__(self,argv,**kwargs):
            Path(next(x for x in argv if str(x).endswith('/output.mp4'))).write_bytes(b'test')
        def __enter__(self): return self
        def __exit__(self,*args): pass
        def wait(self): return 0
    monkeypatch.setattr(edit_render._remotion,'build_cmd',lambda a:a)
    monkeypatch.setattr(edit_render,'text_layout',lambda *a:dict(samples=[],failures=[]))
    monkeypatch.setattr(edit_render.subprocess,'Popen',Encoder)
    monkeypatch.setattr(edit_render._media,'probe',lambda p:{})
    monkeypatch.setattr(edit_render._media,'frame_count',lambda p:150)
    def inspect(video,expect):
        return Result(tool='check_output',status='pass',metrics=dict(sha256=file_sha256(video),frames=150))
    def sheet(video,board,out):
        out.parent.mkdir(exist_ok=True);out.write_bytes(b'sheet')
        return Result(tool='sheet')
    monkeypatch.setattr(studio.check_output,'inspect',inspect)
    monkeypatch.setattr(studio.make_contact_sheet,'make',sheet)
    return p


@pytest.mark.parametrize('module,method',[(render,'register_export'),(export_manifest,'save'),(project_state,'advance'),(studio,'finish_render')])
def test_interrupt_then_retry(project,monkeypatch,module,method):
    p=project
    def interrupt(*args,**kwargs):raise InterruptedError('fixture')
    with monkeypatch.context() as ctx:
        ctx.setattr(module,method,interrupt)
        with pytest.raises(InterruptedError):edit_render.run(p,'render',1,0,150)
    previous=p/'exports/v001.mp4'
    old=previous.stat().st_mtime_ns
    edit_render.run(p,'render',1,0,150)
    cfg=edit.read(p/'project.json')
    assert previous.stat().st_mtime_ns==old and cfg['status']=='awaiting_review'
    assert cfg['exports'][-1]['version']=='v002'
    assert len({e['version'] for e in cfg['exports']})==len(cfg['exports'])


def test_failed_check_not_reviewable(project,monkeypatch):
    monkeypatch.setattr(studio.check_output,'inspect',lambda *a:Result(tool='check_output',status='fail'))
    with pytest.raises(edit.Error):edit_render.run(project,'render',1,0,150)
    assert edit.read(project/'project.json')['status']!='awaiting_review'


def test_edit_delivery_uses_immutable_version(project,monkeypatch):
    p=project
    edit_render.run(p,'render',1,0,150)
    cfg=edit.read(p/'project.json');rec=cfg['exports'][-1]
    assert export_manifest.load(p,rec)['timeline']['revision']==1
    monkeypatch.setattr(export_manifest,'environment',lambda:{'motion.json':'updated'})
    assert not project_state.stale_checks(p,cfg)
    cfg.update(status='approved',approval=dict(approvedBy='fixture',version='v001',sha256=rec['sha256'],
        reviewEvidence=export_manifest.review_evidence(p,rec,True)))
    edit.write(p/'project.json',cfg)
    (p/'plan/storyboard.json').unlink(missing_ok=True)
    edit.write(p/'edit/checks/1.json', {'status':'overwritten'})
    res=deliver.build_delivery_bundle(p,root=p.parent.parent)
    assert res.final_status() not in ('blocked','fail'),res.issues
    out=p/'deliverables/v001'
    assert edit.read(out/'04-quality-reports/edit-check.json')['status']=='pass'
    assert file_sha256(out/'01-video/v001.mp4')==rec['sha256']
    assert '00:00:02,000 --> 00:00:05,000' in (out/'01-video/v001.srt').read_text()
    board=edit.read(out/'03-storyboard-assets/storyboard.json')
    assert [s['shots'][0]['shotId'] for s in board['scenes']]==['one','two']
    assert edit.read(out/'03-storyboard-assets/timing.json')['totalFrames']==150
    (p/'exports/v001.manifest.json').write_text('{}')
    assert project_state.stale_checks(p,cfg)
    assert deliver.build_delivery_bundle(p,version='retry').final_status()=='blocked'


def test_optional_backup_roundtrip(project, tmp_path):
    p = project
    font = edit.upload(p.parent.parent, p.name, 'demo.ttf', b'fixture-font')
    edit.dispatch(p.parent.parent, p.name, 'apply', dict(revision=1, operations=[
        dict(op='update', id='sub', patch={'fontSrc': font['src']})]))
    edit_render.run(p, 'render', 2, 0, 150)
    root = p.parent.parent
    result = deliver.build_delivery_bundle(p, root=root, allow_draft=True)
    assert 'backup' not in result.metrics and not (root / '.workbench/backups').exists()
    result = deliver.build_delivery_bundle(p, root=root, allow_draft=True, version='archive', full_backup=True)
    assert result.final_status() == 'needs-review', result.issues
    backup = root / result.metrics['backup']['path']
    import zipfile
    with zipfile.ZipFile(root / result.metrics['zipPath']) as z:
        assert not any(name.endswith('.ttf') for name in z.namelist())
    target = tmp_path / 'restored'
    restored = export_manifest.restore_backup(backup, target)
    assert edit.get(restored)['revision'] == 2
    assert (target / font['src']).read_bytes() == b'fixture-font'
    assert edit.read(restored / 'project.json')['status'] == 'created'
    assert 'approval' not in edit.read(restored / 'project.json')
    with pytest.raises(FileExistsError):
        export_manifest.restore_backup(backup, target)
    (backup / font['src']).write_bytes(b'changed')
    with pytest.raises(ValueError, match='demo.ttf'):
        export_manifest.restore_backup(backup, tmp_path / 'bad')
    assert not (tmp_path / 'bad').exists()


def test_backup_failure_does_not_publish_partial_tree(project, monkeypatch):
    import shutil
    p = project
    font = edit.upload(p.parent.parent, p.name, 'demo.ttf', b'fixture-font')
    edit.dispatch(p.parent.parent, p.name, 'apply', dict(revision=1, operations=[
        dict(op='update', id='sub', patch={'fontSrc': font['src']})]))
    edit_render.run(p, 'render', 2, 0, 150)
    root = p.parent.parent
    def interrupt(*args):
        raise OSError('copy interrupted')
    with monkeypatch.context() as ctx:
        ctx.setattr(shutil, 'copyfile', interrupt)
        result = deliver.build_delivery_bundle(p, root=root, allow_draft=True, full_backup=True)
    assert result.final_status() == 'blocked' and result.issues[0]['code'] == 'BACKUP_FAILED'
    assert not (p / 'deliverables/v001').exists()
    assert not list((root / '.workbench/backups/P').iterdir())
    assert (root / font['src']).read_bytes() == b'fixture-font'


def test_backup_requires_matching_environment_and_manifest(project, tmp_path, monkeypatch):
    p = project
    edit_render.run(p, 'render', 1, 0, 150)
    result = deliver.build_delivery_bundle(p, root=p.parent.parent, allow_draft=True, full_backup=True)
    details = result.metrics['backup']
    assert 'PingFang SC, sans-serif' in details['external']
    backup = p.parent.parent / details['path']
    target = tmp_path / 'restored'
    with pytest.raises(ValueError, match='清单摘要'):
        export_manifest.restore_backup(backup, target, 'incorrect')
    monkeypatch.setattr(export_manifest, 'environment', lambda: {})
    with pytest.raises(ValueError, match='依赖锁'):
        export_manifest.restore_backup(backup, target, details['manifestSha256'])
    assert not target.exists()


def test_interrupted_repeat_cannot_reuse_identical_previous_check(project, monkeypatch):
    p = project
    edit_render.run(p, 'render', 1, 0, 150)
    old = (p / 'checks/output.json').read_bytes()
    def interrupt(*args, **kwargs):
        raise InterruptedError('inspect')
    monkeypatch.setattr(studio.check_output, 'inspect', interrupt)
    with pytest.raises(InterruptedError):
        edit_render.run(p, 'render', 1, 0, 150)
    cfg = edit.read(p / 'project.json')
    assert cfg['exports'][0]['sha256'] == cfg['exports'][1]['sha256']
    assert (p / 'checks/output.json').read_bytes() == old
    assert project_state.advance(p, 'awaiting_review').final_status() == 'fail'
    assert project_state.advance(p, 'approved').issues[0]['code'] == 'STALE_OUTPUT_CHECK'
    assert edit.read(p / 'project.json')['status'] == 'rendered'


def test_versioned_output_recheck_and_failed_sheet(project, monkeypatch):
    p = project
    edit_render.run(p, 'render', 1, 0, 150)
    args = ['--project', str(p), '--video', str(p / 'exports/v001.mp4')]
    assert studio.check_output.main(args) == 0
    report = p / 'checks/output.json'
    assert edit.read(report)['metrics']['exportVersion'] == 'v001'
    def failed_sheet(*args):
        result = Result(tool='sheet')
        result.add_issue('CONTACT_PLAN_EMPTY', 'no samples')
        return result
    monkeypatch.setattr(studio.make_contact_sheet, 'make', failed_sheet)
    with pytest.raises(edit.Error):
        edit_render.run(p, 'render', 1, 0, 150)
    assert edit.read(p / 'project.json')['status'] == 'rendered'
    before = report.read_bytes()
    assert studio.check_output.main(args[:-1] + [str(p / 'exports/v002.mp4')]) != 0
    assert report.read_bytes() == before
    assert project_state.advance(p, 'awaiting_review').final_status() == 'fail'
