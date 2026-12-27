"""摄影棚的原文约束、试拍隔离、高清导出与转场缓存。"""
import json

import pytest

from tests.test_direction import proj
from tools import animatic, brief, cinema, cut_trial, ops_registry as ops, workbench_api as api


def stage(proj):
    (proj/"plan/storyboard.json").write_text(json.dumps({"fps":30,"scenes":[
        {"title":title,"shots":[{"startFrame":i*12,"endFrameExclusive":(i+1)*12}]}
        for i,title in enumerate(["看合同","三天 vs 一个月","证据链"])]}))
    return animatic.plan(proj)


def test_script_evidence_and_repetition():
    def shot(title,lines="",previous=None):
        return cinema.proposal({"title":title,"lines":[{"text":lines}],"cues":[]},previous)
    assert shot("看实质")["prop"]=="scale"
    assert shot("第一章","检查文件","loupe")["prop"]=="folio"
    assert shot("一个月","只等三天或一个月")["values"]==["三天","一个月"]
    for title in ("一周", "三天、五天、七天", "未知"):
        assert not shot(title)["values"]
    assert not shot("留痕","邮件交付")["records"]
    assert shot("留痕","邮件交付物和验收")["records"]
    assert "核对" in shot("未知")["reason"]
    rows=[{"title":"看合同","lines":[],"cues":[]},
          {"title":"第二幕","lines":[{"text":"检查文件"}],"cues":[]}]
    cinema.annotate(rows,{})
    before=rows[1]["studio"]["suggested"]
    cinema.annotate(rows,{"props":{"0":"loupe"}})
    assert before==rows[1]["studio"]["prop"]=="loupe"
    assert rows[1]["studio"]["repeat"]


def test_cinema_selection(tmp_path,proj):
    (tmp_path/"system").symlink_to(animatic.ROOT/"system")
    data=stage(proj)
    assert [s["studio"]["prop"] for s in data["shots"]]==["folio","dates","chain"]
    body={"revision":data["revision"],"route":"cinema","links":{"12":"match"},
          "studio":{"props":{"0":"scale"},"view":"top","light":"moon"}}
    for bad in ({"props":{"0":"foo"}},{"props":{"3":"scale"}},{"light":[]},{"view":"xyz"}):
        with pytest.raises(api.WorkbenchError):
            api.choose_art_api(tmp_path,proj.name,{**body,"studio":bad})
    assert not (proj/"review/art-direction.json").exists()
    current=api.choose_art_api(tmp_path,proj.name,body)
    assert current["shots"][1]["entry"]["from"]["studio"]["prop"]=="scale"
    assert current["shots"][0]["studio"]["suggested"]=="folio"
    assert "冷月轮廓光" in brief.build(tmp_path,project_id=proj.name)["text"]
    with pytest.raises(api.WorkbenchError):
        api.choose_art_api(tmp_path,proj.name,body)
    (proj/"inputs/script.txt").write_text("改过脚本。")
    new=animatic.plan(proj)
    assert new["art"]["stale"] and new["art"]["route"]=="board"
    assert new["shots"][0]["studio"]["prop"]=="folio"


@pytest.mark.slow
def test_offline_proof_and_export(tmp_path,proj):
    data=stage(proj)
    ctx=ops.Ctx(root=tmp_path)
    args={"projectId":proj.name,"revision":data["revision"],"frame":8,"route":"cinema",
          "prop":"compass","light":"moon","view":"top","world":"atlas","space":"hall"}
    proof=ops.call("project.art_frames",args,ctx)["result"]
    assert proof["order"]==["cinema"] and (proj/proof["path"]).read_bytes().startswith(b"\x89PNG")
    with pytest.raises(ops.OpError):
        ops.call("project.art_frames",{**args,"prop":"invalid"},ctx)
    manager=api.JobManager(tmp_path)
    command=manager._build_cli("export_animatic",proj.name,{"route":"cinema","quality":"hd"})
    assert command[-3:]==["--quality","hd","--cinema"]
    with pytest.raises(api.WorkbenchError):
        manager._build_cli("export_animatic",proj.name,{"quality":"full"})
    def movie(**options):
        return animatic.export_board(proj,trial_route="cinema",trial_links={"12":"match"},**options)
    video=movie()
    assert video["route"]=="cinema" and video["frames"]==36
    assert movie()["reused"]==3
    options={"props":{"0":"scale"},"view":"top","light":"moon","world":"scroll"}
    args={"studio":options,"route":"cinema","revision":data["revision"]}
    command=manager._build_cli("export_animatic",proj.name,args)
    assert command[-2]=="--studio" and json.loads(command[-1])==options
    for invalid in ({"studio":{"props":{"99":"orbit"}}},{"studio":{"other":True}},{"route":None}):
        with pytest.raises(api.WorkbenchError):
            manager._build_cli("export_animatic",proj.name,{**args,**invalid})
    draft=animatic.export_board(proj,trial_route="cinema",studio=options,revision=data["revision"])
    assert draft["sceneAudit"]["frames"]==36
    assert draft["studioTrial"]==options and draft["url"]!=video["url"]
    hd=movie(quality="hd",aspect="16:9")
    assert hd["size"]==[1920,1080] and not hd["reused"] and hd["url"]!=video["url"]
    trial=cut_trial.run(proj,12,data["revision"],"cinema")
    assert trial["route"]=="cinema"
    assert animatic.plan(proj)==data and not (proj/"review/art-direction.json").exists()


def test_world_advice_and_override(proj):
    def row(title, intent="", line=""):
        return {"title":title,"intent":intent,"lines":[{"text":line}],"cues":[]}
    for title in ("", "未知"):
        assert cinema.world_advice([row(title)])["world"] is None
    assert cinema.world_advice([row("合同"),row("山水")])["world"] is None
    advice=cinema.world_advice([{"gap":True},row("合同","江南","星空"*10)])
    assert advice["world"]=="scroll"
    assert advice["evidence"]["scroll"]==[dict(shot=2,source="画面意图",word="江南",weight=3)]
    rows=[row("行星"),row("宇宙")]
    studio=cinema.annotate(rows,{"world":"scroll"})
    assert studio["advice"]["world"]=="atlas"
    assert all(r["studio"]["world"]=="scroll" for r in rows)
    for world in ("unknown",None,[]):
        with pytest.raises(ValueError):
            cinema.settings({"world":world},rows)
    data=stage(proj)
    assert all(s["studio"]["world"]=="archive" for s in data["shots"])
    with pytest.raises(ValueError):
        animatic.art_frames(proj,8,data["revision"],world="atlas")
