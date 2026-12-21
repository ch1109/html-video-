import pytest
from tests.test_direction import proj
from tests.test_cinema import stage
from tools import cinema,art_audit,animatic,workbench_api as api

def test_lens_checks_and_seam(tmp_path,proj):
    plan=stage(proj)
    for bad in [{"end":[1,2]}, {"spot":True},{"contact":1.01},{"spot":-1},{"contact":None},{"aperture":False},{"zoom":1.55},{"grade":float("nan")},{"other":1}]:
        with pytest.raises(ValueError):
            cinema.lens(bad)
    with pytest.raises(ValueError):
        cinema.settings({"lenses":{"6":{}}},plan["shots"])
    saved=api.choose_art_api(tmp_path,proj.name,{"revision":plan["revision"],"route":"cinema",
        "links":{"12":"match"},"studio":{"lenses":{"0":{"zoom":1.1,"spot":.64,"contact":.41}}}})
    assert saved["shots"][1]["entry"]["from"]["studio"]["lens"]["zoom"]==1.1
    assert saved["shots"][1]["entry"]["from"]["studio"]["lens"]["spot"]==.64
    assert saved["shots"][0]["studio"]["lens"]["contact"]==.41
    assert "lens" not in saved["shots"][1]["studio"]

def test_lens_export(proj):
    plan=stage(proj)
    def render():
        return animatic.export_board(proj,revision=plan["revision"],trial_route="cinema",
                studio={"lenses":{"0":{"end":[1,1,.6],"spot":.52,"contact":.74},"1":{"start":[2,0,0]}}})
    a=render()
    b=render()
    assert b["reused"]==3 and a["sceneAudit"]==b["sceneAudit"]
    first,second,last=b["sceneAudit"]["art"]
    assert first["point"][0]>.5 and second["point"] and last["point"] is None
    assert first["focusDetail"]>0
    assert 0<=first["focusLuma"]<=255 and 0<=first["outsideLuma"]<=255
    assert animatic.plan(proj)==plan

def test_detail_and_balance():
    rgb=bytes([255,255,255]*10000)
    data=art_audit.evaluate(rgb,100,100,[0,0])
    assert data["whitePercent"]==100 and len(data["notes"])==2
    rgb=bytes(c for y in range(100) for x in range(100) for c in ([255,100,50] if x<25 and y%2 else [5,5,5]))
    data=art_audit.evaluate(rgb,100,100,[.5,.5])
    assert data["edgeCenterX"]<.25 and data["redMinusBlue"]>0 and len(data["notes"])==2


def test_light_precedence_and_brightness():
    assert cinema.lens({})["spot"]==cinema.lens({})["contact"]==0
    assert cinema.light_plan("dates")["spot"]<cinema.light_plan("scale")["spot"]
    assert cinema.light_plan("loupe","harbor")==cinema.light_plan("chain","harbor")
    rgb=bytes(c for y in range(100) for x in range(100) for c in
              ([216]*3 if (x-50)**2+(y-50)**2<121 else [40]*3))
    measures=art_audit.evaluate(rgb,100,100,[.5,.5])
    assert measures["focusLuma"]==216 and 40<=measures["outsideLuma"]<43
