"""试修只写副本，保存意向时保持版本检查。全程使用沙箱。"""
import json
from pathlib import Path

import pytest

from tests.test_creator import export
from tests.test_direction import proj
from tools import animatic, continuity, cut_trial, ops_registry as ops, workbench_api as api, _media
from tools._fingerprint import file_sha256


def board(proj):
    path = proj/"plan/storyboard.json"
    path.write_text(json.dumps({"fps":30,"scenes":[
        {"title":title,"shots":[{"startFrame":i*30,"endFrameExclusive":(i+1)*30}]}
        for i,title in enumerate(["材料对不上","第一步 · 看合同","证据链"])]}))


def test_neighbours_and_short_gaps(proj):
    board(proj)
    d = animatic.plan(proj)
    assert [j["frame"] for j in d["art"]["joins"]] == [30,60]
    assert [s["direction"]["motif"] for s in d["shots"]] == ["","paper","chain"]
    continuity.bind(d["shots"],30,{"30":"glide","60":"match"})
    a,b,c=d["shots"]
    assert a["exit"] == b["entry"] and c["entry"] == b["exit"]
    assert b["entry"]["half"]+b["exit"]["half"] < 30
    b["gap"]=True
    b.pop("direction")
    assert not continuity.bind(d["shots"],30,{}) and "exit" not in a and "entry" not in c
    with pytest.raises(ValueError):
        continuity.validate(d["art"],{"22":"glide"})
    with pytest.raises(ValueError):
        continuity.validate(d["art"],{"30":"junk"})


def test_link_save_and_local_cache(tmp_path, proj):
    board(proj)
    def save(plan,links):
        return api.choose_art_api(tmp_path,proj.name,{"revision":plan["revision"], "links":links, "route":"fold"})
    original = animatic.plan(proj)
    data = save(original,{})
    base = animatic.export_board(proj)
    selected = save(data,{"30":"match"})
    with pytest.raises(api.WorkbenchError,match="变化"):
        save(data,{"60":"match"})
    with pytest.raises(ValueError,match="变更"):
        animatic.export_board(proj,revision=data["revision"])
    result = animatic.export_board(proj)
    assert result["rendered"] == 2 and result["reused"] == 1 and result["sha256"] != base["sha256"]
    saved = api.choose_art_api(tmp_path,proj.name,{"revision":selected["revision"],"route":"ridge"})
    assert saved["art"]["links"] == {"30":"match"}
    (proj/"inputs/script.txt").write_text("新稿。")
    assert animatic.plan(proj)["art"]["links"] == {}


def test_auto_trial_never_approves(tmp_path, proj):
    (tmp_path/"tools").symlink_to(Path(__file__).resolve().parents[1]/"tools")
    board(proj)
    from tests.test_workbench import _make_wav_bytes
    (proj/"inputs/voice.wav").write_bytes(_make_wav_bytes(2.8))
    export(proj,"v001",duration=3)
    cfg = (proj/"project.json").read_bytes()
    src = file_sha256(proj/"exports/v001.mp4")
    data = animatic.plan(proj)
    ctx = ops.Ctx(root=tmp_path,scope_project=proj.name)
    payload = {"projectId":proj.name,"revision":data["revision"],"route":"optics"}
    job = ops.call("project.repair_preview",payload,ctx)["result"]
    done = ops.wait_job(ctx,job["id"],timeout=90)
    assert done["status"]=="done",done.get("failure")
    result=done["metrics"]
    assert result["frames"]==90 and result["changed"]>=1
    assert len(result["cuts"])==2 and result["beforeUrl"]!=result["url"]
    for c in result["cuts"]:
        assert (tmp_path/c["sheet"].removeprefix("/files/")).is_file()
        assert _media.audio_stream(_media.probe(tmp_path/c["compare"].removeprefix("/files/")))
        if c["mode"] != c["original"]:
            assert c["after"]["peak"]<c["before"]["peak"]
    assert (proj/"project.json").read_bytes()==cfg and file_sha256(proj/"exports/v001.mp4")==src
    assert not (proj/"review/art-direction.json").exists() and animatic.plan(proj)==data
    with pytest.raises(FileExistsError):
        cut_trial.run(proj,30,"old","optics")
    with pytest.raises(ValueError):
        cut_trial.run(proj,31,data["revision"],"ridge")
    with pytest.raises(ops.OpError) as err:
        ops.call("project.repair_preview",{**payload,"projectId":"OTHER"},ctx)
    assert err.value.code=="SCOPE_DENIED"


def test_peak_shift_does_not_get_suggested():
    lanes=[{"mode":"cut","peak":25,"atCut":25},{"mode":"match","peak":25,"atCut":1}]
    assert cut_trial.suggest(lanes) is None
    assert cut_trial.suggest(lanes+[{"mode":"glide","peak":12,"atCut":5}])=="glide"


def test_actual_video_audit_uses_version_snapshot(tmp_path,proj):
    from tools import project_timeline
    export(proj,"v001",duration=2)
    meta=proj/"project.json"
    cfg=json.loads(meta.read_text())
    rec=cfg["exports"][0]
    path=proj/"exports/v001.review.json"
    tl=json.loads(path.read_text())
    path.unlink()
    tl["shots"]=[{"title":"甲","startFrame":0,"endFrameExclusive":30},
                 {"title":"乙","startFrame":30,"endFrameExclusive":60}]
    project_timeline.save_snapshot(proj,rec,tl)
    meta.write_text(json.dumps(cfg))
    board(proj)
    result=api.visual_review_api(tmp_path,proj.name,"v001")
    assert len(result["cuts"])==1
    cut=result["cuts"][0]
    assert cut["following"]=="乙" and cut["frame"]==30 and not cut["abrupt"]
    path.write_text("{}")
    assert not api.visual_review_api(tmp_path,proj.name,"v001")["cuts"]


def test_beat_priority_and_no_forced_smoothing():
    lanes=[{"mode":"cut","frames":0,"peak":30,"atCut":30},
           {"mode":"match","frames":14,"peak":12,"atCut":8},
           {"mode":"glide","frames":28,"peak":6,"atCut":5}]
    shot={"direction":{"landing":12},"cues":[{"frame":39}]}
    cut_trial.protect_beats(lanes,[shot],30)
    assert cut_trial.suggest(lanes)=="match"
    shot["cues"]=[{"frame":31}]
    cut_trial.protect_beats(lanes,[shot],30)
    assert cut_trial.suggest(lanes) is None


def test_landscape_no_audio(tmp_path, proj):
    board(proj)
    cfg=json.loads((proj/"project.json").read_text())
    cfg["delivery"].update(width=1920,height=1080,audio="none")
    (proj/"project.json").write_text(json.dumps(cfg))
    data=animatic.plan(proj)
    r=cut_trial.run(proj,30,data["revision"],"ridge")
    assert not r["horizontal"] and not r["hasAudio"] and r["size"] == [768,1404]
    assert r["frames"] == 60 and r["sampleFrames"]==[25,30,35]
    assert r["sheet"].endswith(".jpg")


def test_recheck_rolls_back_only_regression(proj,monkeypatch):
    board(proj)
    d=animatic.plan(proj)
    renders=[]
    def export_mock(project,**kw):
        renders.append(kw["trial_links"].copy())
        return {"url":"/files/projects/DEMO/project.json","sha256":file_sha256(project/"project.json"),
                "size":[432,768],"frames":90}
    def recheck(*args):
        now=renders[-1]
        # 假设第二处在单独试渲染时改善，但全片复测时变化反而变大。
        return [{"atCut":3 if k in now else 20, "peak":(7 if k=="30" else 26) if k in now else 20}
                for k in ("30","60")]
    def trial_mock(*args):
        return {"suggestion":"match","url":"test","sheet":"test",
                "modes":[{"mode":"cut","peak":20,"overlap":[]},{"mode":"match","peak":7,"overlap":[]}]}
    monkeypatch.setattr(animatic,"export_board",export_mock)
    monkeypatch.setattr(continuity,"audit_video",recheck)
    monkeypatch.setattr(cut_trial,"run",trial_mock)
    result=cut_trial.repair(proj,d["revision"],"optics")
    assert renders==[{},{"30":"match","60":"match"},{"30":"match"}]
    assert result["changed"]==1 and result["cuts"][1]["rolledBack"]
    assert result["cuts"][1]["after"]["peak"]==20 and not (proj/"review/art-direction.json").exists()
