"""三案同场、动机、回退与用户选稿边界。"""
import json
from copy import deepcopy

import pytest

from tests.test_direction import proj
from tests.test_cinema import stage
from tools import animatic, cinema, director_trials as dt, workbench_api as api
from tools._fingerprint import file_sha256


def sample(config,notes=()):
    return {"studioTrial":deepcopy(config),"sceneAudit":{"issues":[],"art":[
        {"shot":i,"notes":["焦点不清"] if i in notes else []} for i in range(3)]}}


def test_candidate_isolation_and_reading(proj):
    data=stage(proj)
    before=deepcopy(data)
    configs=dt.proposals(data)
    for c in configs:
        cinema.settings(c,data["shots"])
    assert data==before
    variants=[sample(c) for c in configs]
    variants[0]["sceneAudit"]["issues"]=[{"shot":1,"kind":"hold"}]
    mix,rows=dt.choose(data,variants)
    assert [d["lane"] for d in rows]==[1,0,1]
    assert "1" not in mix["scenes"]
    variants[1]["sceneAudit"]["art"][0]["notes"]=["画外"]
    assert dt.choose(data,variants)[1][0]["lane"]!=1
    assert data==before


@pytest.mark.parametrize("improves",[True,False])
def test_second_pass(proj,monkeypatch,improves):
    data=stage(proj)
    videos=[sample(c,[0]) for c in dt.proposals(data)]
    def render(p,d,c):
        fixed=c["lenses"]["0"]["aperture"]==.12
        return sample(c,[] if improves and fixed else [0])
    monkeypatch.setattr(dt,"render",render)
    decisions,initial,attempt,result=dt.resolve(proj,data,videos)
    assert initial!=attempt and decisions[0]["kept"] is improves
    assert result==(attempt if improves else initial)


def test_trials_roundtrip(tmp_path,proj):
    data=stage(proj)
    with pytest.raises(ValueError):
        dt.run(proj,"old")
    manager=api.JobManager(tmp_path)
    with pytest.raises(api.WorkbenchError):
        manager._build_cli("director_trials",proj.name,{"revision":"old"})
    assert "--director-trials" in manager._build_cli("director_trials",proj.name,{"revision":data["revision"]})
    result=dt.run(proj,data["revision"])
    assert result["frames"]==36 and result["size"]==[1296,768]
    path=tmp_path/result["reportUrl"].removeprefix("/files/")
    assert file_sha256(path)==result["reportSha256"]
    report=json.loads(path.read_text())
    assert len(report["versions"])==3 and len(report["decisions"])==3
    assert result["suggestionUrl"]==report["result"]["url"]
    assert animatic.plan(proj)==data and not (proj/"review/art-direction.json").exists()


def test_repair_from_real_decoded_focus(proj):
    path=proj/"plan/storyboard.json"
    path.write_text(json.dumps({"fps":30,"scenes":[{"title":"看合同","shots":[
        {"startFrame":0,"endFrameExclusive":12}]}]}))
    data=animatic.plan(proj)
    # 三个候选均落在文字区之外，先真实编码，再检查重新对焦后的重音帧。
    config={"lenses":{"0":{"end":[5,5,0],"zoom":1.25}}}
    bad=dt.render(proj,data,config)
    assert bad["sceneAudit"]["art"][0]["notes"]
    rows,initial,attempt,final=dt.resolve(proj,data,[bad]*3)
    assert rows[0]["kept"] and initial["url"]!=attempt["url"]==final["url"]
    assert not final["sceneAudit"]["art"][0]["notes"]
    assert animatic.plan(proj)==data


@pytest.mark.parametrize("issue",["dark","white"])
def test_relight_before_reframe(issue):
    original=cinema.lens({"spot":.8,"contact":.48,"end":[1,2,.3],"zoom":1.16})
    row={"shot":1,"before":{"flags":["dark"] if issue=="dark" else [],
                           "whitePercent":9 if issue=="white" else 0,"notes":[]}}
    result=dt.adjust({"lenses":{"1":original}},[row])
    assert result["lenses"]["1"]=={**original,"spot":0,"contact":0}
    assert original["spot"]==.8 and "追光" in row["change"]
