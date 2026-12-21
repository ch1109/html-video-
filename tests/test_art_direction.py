"""美术选稿、离线试稿、成片画面复核。"""
import json
from pathlib import Path

import pytest

from tests.test_creator import export
from tests.test_direction import proj
from tools import animatic, brief, ops_registry as ops, workbench_api as api


def test_choice_controls_preview_only_and_expires(tmp_path, proj):
    (tmp_path / "system").symlink_to(Path(__file__).resolve().parents[1] / "system")
    ctx = ops.Ctx(root=tmp_path)
    before = (proj / "project.json").read_bytes()
    board = proj / "plan/storyboard.json"
    board.write_text(json.dumps({"memoryDevice": "线索", "scenes": [
        {"title":"核对 · 合同", "shots":[{"startFrame":0,"endFrameExclusive":18,"cues":[{"frame":4}]}]},
        {"title":"时光 · 远方", "shots":[{"startFrame":18,"endFrameExclusive":36}]}]}))
    origin = animatic.plan(proj)
    assert [c["suggestion"] for c in origin["art"]["cards"]] == ["optics","ridge"]
    assert origin["shots"][0]["direction"]["landing"] == 4
    assert not (proj / "review").exists()
    with pytest.raises(ops.OpError, match="用户"):
        ops.call("project.choose_art", {}, ctx)
    body = {"route":"fold","note":"留住折线","revision":origin["revision"],
            "overrides":{"0":{"focus":"两种结果","landing":12}}}
    changed = api.choose_art_api(tmp_path, proj.name, body)
    assert changed["shots"][0]["direction"]["focus"] == "两种结果"
    assert changed["shots"][1]["direction"]["route"] == "fold"
    assert "留住折线" in brief.build(tmp_path,project_id=proj.name)["text"]
    with pytest.raises(api.WorkbenchError, match="已变化"):
        api.choose_art_api(tmp_path,proj.name,body)
    with pytest.raises(api.WorkbenchError, match="落点"):
        api.choose_art_api(tmp_path,proj.name,{**body,"revision":changed["revision"],"overrides":{"0":{"landing":18}}})
    result = animatic.export_board(proj,revision=changed["revision"])
    assert result["frames"] == 36
    fresh = api.choose_art_api(tmp_path,proj.name,{**body,"revision":changed["revision"],"overrides":{}})
    assert animatic.export_board(proj,revision=fresh["revision"])["reused"] == 1
    (proj / "inputs/script.txt").write_text("新内容。")
    stale = animatic.plan(proj)
    assert stale["art"]["stale"] and stale["art"]["route"] == "board"
    assert "留住折线" not in brief.build(tmp_path,project_id=proj.name)["text"]
    assert (proj / "project.json").read_bytes() == before


def test_ai_proof_does_not_select(tmp_path, proj):
    ctx = ops.Ctx(root=tmp_path)
    data = animatic.plan(proj)
    payload = {"projectId":proj.name,"revision":data["revision"],"frame":15,"focus":"光影","landing":12}
    out = ops.call("project.art_frames",payload,ctx)["result"]
    assert out["order"] == ["optics","ridge","fold"]
    assert (proj / out["path"]).read_bytes().startswith(b"\x89PNG")
    assert animatic.plan(proj) == data
    for invalid in ({"frame":-1},{"landing":999},{"revision":"old"}):
        with pytest.raises(ops.OpError):
            ops.call("project.art_frames",{**payload,**invalid},ctx)


def test_visual_review_uses_trusted_record_only(tmp_path, proj):
    export(proj, "v001", duration=3, text="这句话短时间读不完")
    ctx = ops.Ctx(root=tmp_path)
    report = ops.call("project.visual_review",{"projectId":proj.name,"version":"v001"},ctx)["result"]
    assert len(report["points"]) == 6 and report["hasTimeline"]
    assert {i["code"] for i in report["flags"]} >= {"speech","flat","hold"}
    (proj / "exports/v001.review.json").write_text("{}")
    retry = api.visual_review_api(tmp_path,proj.name,"v001")
    assert not retry["hasTimeline"] and all(f["code"]!="speech" for f in retry["flags"])
    (proj / "exports/v001.mp4").write_bytes(b"changed")
    with pytest.raises(api.WorkbenchError,match="不符"):
        api.visual_review_api(tmp_path,proj.name,"v001")


def test_plate_sources_require_matching_snapshot(tmp_path):
    from tools import compile_tokens
    root = Path(__file__).resolve().parents[1]
    folder = root / "styles/STYLE-101/candidates/0.1.0"
    original = json.loads((folder / "tokens.evidence.json").read_text())
    plate = json.loads((folder / "plate.json").read_text())
    label = f'GEN-PLATE-01 · {plate["source"]} {plate["start"]}–{plate["end"]} 秒，参考原片主视觉与时序'
    original["/canvas"] = label
    evidence = tmp_path / "evidence.json"
    evidence.write_text(json.dumps(original))
    assert not compile_tokens.check_evidence(folder/"tokens.json",evidence,root).issues
    original["/canvas"] = label.replace("01 ·", "02 ·")
    evidence.write_text(json.dumps(original))
    bad = compile_tokens.check_evidence(folder/"tokens.json",evidence,root)
    assert [issue["code"] for issue in bad.issues] == ["EVIDENCE_FORMAT"]


def test_shot_actions_are_editable_and_stay_inside_current_project(tmp_path, proj):
    (proj/"inputs/script.txt").write_text("材料对不上。两种结果。证据链。")
    data = animatic.plan(proj)
    assert [s["direction"]["blocking"] for s in data["shots"]] == ["split","pair","join"]
    body = {"route":"optics","revision":data["revision"],"overrides":{"1":{"blocking":"solo"}}}
    new = api.choose_art_api(tmp_path, proj.name, body)
    assert [s["direction"]["blocking"] for s in new["shots"]] == ["split","solo","join"]
    assert "pair" == new["shots"][1]["direction"]["defaults"]["blocking"]
    with pytest.raises(api.WorkbenchError,match="镜头动作"):
        api.choose_art_api(tmp_path,proj.name,{**body,"revision":new["revision"],"overrides":{"1":{"blocking":"other"}}})


def test_composition_structure_motion_and_density(tmp_path, proj):
    import subprocess
    from tools import edit_render, export_manifest, project_timeline
    from tools._fingerprint import file_sha256
    video = proj/'exports/v001.mp4'
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=black:s=320x180:r=30:d=3',
                    '-vf',"drawbox=x=10:y=12:w=90:h=110:c=white:t=fill:enable='not(between(n,30,59))',"
                          "drawbox=x=200:y=12:w=90:h=110:c=white:t=fill:enable='between(n,30,59)'",
                    '-c:v','libx264',str(video)],check=True)
    clips = [dict(id=f'v{i}',track='video',kind='video',start=i*30,duration=30,enter='zoom',enterFrames=6)
             for i in range(3)]
    clips.extend([dict(id='sub',track='caption',kind='text',text='这句话的字数明显太多了',start=30,duration=12),
                  dict(id='title',track='title',kind='text',text='标题',start=20,duration=30),
                  dict(id='tag',track='motion',kind='shape',graphic='callout',data='标签',start=34,duration=20),
                  dict(id='secret',track='hidden',kind='text',text='不可见',start=0,duration=90),
                  dict(id='next',track='caption',kind='text',text='好',start=42,duration=30)])
    t = dict(width=320,height=180,duration=90,fps=30,clips=clips,
             tracks=[dict(id=k,hidden=k=='hidden') for k in ['video','title','motion','caption','hidden']])
    board, content = edit_render.review(t)
    rec = dict(version='v001',path='exports/v001.mp4',sha256=file_sha256(video),
               contentFingerprint='test',compositionFingerprint='test')
    project_timeline.save_snapshot(proj,rec,content)
    export_manifest.save(proj,rec,t,board,{}, {})
    meta = proj/'project.json'
    meta.write_text(json.dumps(dict(json.loads(meta.read_text()),exports=[rec])))
    def inspect():
        return api.visual_review_api(tmp_path,proj.name,'v001')
    report = inspect()
    flags = report['flags']
    assert [(f['frame'],f['referenceFrame']) for f in flags if f['code']=='composition-repeat']==[(60,0)]
    assert [f['frame'] for f in flags if f['code']=='structure-repeat']==[30,60]
    assert [f['frame'] for f in flags if f['code']=='motion-repeat']==[30,60]
    assert [f['frame'] for f in flags if f['code']=='caption-dense']==[30]
    assert [f['frame'] for f in flags if f['code']=='short-hold']==[30]
    assert [(f['frame'],f['endFrameExclusive']) for f in flags if f['code']=='text-stack']==[(34,42),(42,50)]
    assert all('secret' not in f.get('ids',[]) for f in flags)
    (proj/'exports/v001.manifest.json').write_text('{}')
    fallback = inspect()
    assert not fallback['coverage']['layers'] and not any(f['code']=='text-stack' for f in fallback['flags'])
    (proj/'exports/v001.review.json').write_text('{}')
    assert not inspect()['shots']


def test_pattern_thresholds_and_unavailable_input():
    from tools import visual_patterns as patterns
    assert patterns.signature(bytes([90]*64),8,8) is None
    issues = []
    def flag(code,start,end,*args,**kwargs):
        issues.append((code,start,end))
    timeline = dict(totalFrames=120, sentenceSource='audio-timestamps', sentences=[
        dict(startSec=0,endSec=.1,text='只有口播没有字幕')])
    patterns.reading(timeline,None,30,flag)
    assert issues==[]
    clips = [dict(id='a',kind='text',track='caption',text='一二三四，五六七八！',start=0,duration=30),
             dict(id='b',kind='text',track='title',text='字',start=30,duration=17),
             dict(id='c',kind='text',track='title',text='字',start=47,duration=16)]
    patterns.reading(timeline,clips,30,flag)
    assert issues==[('short-hold',47,63)]
    timeline.update(shots=[dict(shotId=str(i),startFrame=i,endFrameExclusive=i+10,
                                cues=[dict(name='进入',frame=i+2)]) for i in (0,10)])
    rows = patterns.compare(timeline,None,{},30,flag)
    assert all(s['sampleFrame'] is None for s in rows)
    assert ('motion-repeat',12,20) in issues
    assert not any(code=='composition-repeat' for code,_,_ in issues)
