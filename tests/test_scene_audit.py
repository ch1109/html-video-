from io import BytesIO
import pytest

from tools import animatic, cinema, scenography, scene_audit, workbench_api as api
from tests.test_direction import proj


def test_custom_scenery_saved_without_altering_script(tmp_path,proj):
    script=proj/"inputs/script.txt"
    script.write_text("跨境服务费，材料对不上。证据链。")
    plan=animatic.plan(proj)
    scene=plan["art"]["studio"]["designs"]["0"]["scene"]
    assert scene["solo"] and scene["parts"][-1]["span"]
    updated=api.choose_art_api(tmp_path,proj.name,{"revision":plan["revision"],"route":"cinema",
                                               "studio":{"scenes":{"0":scene}}})
    assert updated["shots"][0]["studio"]["scene"]==scene
    assert script.read_text()=="跨境服务费，材料对不上。证据链。"
    script.write_text("新的内容。")
    assert animatic.plan(proj)["art"]["stale"]


def test_scene_validation(proj):
    d=animatic.plan(proj)
    part={"shape":"ball","at":[0,0,0],"size":[1,1,1],"finish":"silver"}
    for bad in [{"turn":[0,0,float("inf")]},{"at":[0,0,6]},{"cue":-1},{"script":"x"},
                {"shape":"pipe","path":[[0,0,0],[0,0,0]]},{"size":[0,0,0]},{"span":"yes"}]:
        with pytest.raises(ValueError):
            cinema.settings({"scenes":{"0":{"parts":[{**part,**bad}]}}},d["shots"])
    with pytest.raises(ValueError):
        scenography.validate({"0":{"parts":[part]*97}},d["shots"])


def test_detect_dark_stall_repeat_and_jump():
    shots=[dict(startFrame=i*20,endFrameExclusive=i*20+20,direction={"landing":i*20+10})
           for i in range(3)]
    data={"shots":shots,"fps":10,"totalFrames":60}
    report=scene_audit.measure(BytesIO(bytes([64]*40+[0]*15+[127]*5)),data,1)
    assert report["frames"]==60
    assert {(i["kind"],i["frame"]) for i in report["issues"]} >= {
        ("repeat",30),("hold",0),("dark",40),("jump",55)}
    with pytest.raises(ValueError,match="缺帧"):
        scene_audit.measure(BytesIO(b""),data,1)


def test_space_plan_and_seams(proj):
    from tools import continuity, director_trials
    from tests.test_cinema import stage
    data=stage(proj)
    rows=data["shots"]
    rows[0]["intent"]="过河"
    rows[1]["title"]="无提示"
    rows[1]["lines"]=[{"startFrame":11,"text":"合同"}]
    rows[2]["title"]="天平"
    assert scenography.space_plan(rows)=={
        "0":{"space":"harbor","reason":"画面意图中的「过河」"},
        "2":{"space":"hall","reason":"镜名中的「天平」"}}
    for spaces in ([],{"1":"foo"},{"0":[]},{"3":"hall"},{"01":"bare"}):
        with pytest.raises(ValueError):
            cinema.settings({"spaces":spaces},rows)
    data=stage(proj)
    rows=data["shots"]
    data["art"]["studio"]=cinema.annotate(rows,{"spaces":{"0":"bare"}})
    configs=director_trials.proposals(data)
    assert configs[1]["spaces"]=={"0":"bare","1":"dial","2":"vault"}
    assert configs[0]["spaces"]=={"0":"bare"}
    for s in rows:
        s["direction"]["route"]="cinema"
    cinema.annotate(rows,configs[1])
    continuity.bind(rows,30,{"12":"match","24":"match"})
    assert rows[1]["entry"]["to"]["studio"]["space"]=="dial"
    assert rows[1]["exit"]["to"]["studio"]["space"]=="vault"
    director_trials.copy_shot(configs[1],configs[0],"1")
    assert "1" not in configs[1]["spaces"]
