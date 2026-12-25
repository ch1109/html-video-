"""S34 用到作品：只带选中的、重发不重写、撤销干净、配方不带客户资料、来源失效与升级、缺材料要说。"""
from __future__ import annotations

import json
import re
import shutil
import subprocess

import pytest

from test_look_library import R, project  # noqa: F401
from test_research import ROOT, clip, code, finish, media  # noqa: F401
from tools import look_api as api, look_catalog as cat, look_library as lib, look_resolve as look, look_taxonomy as tax, research as rs, research_tasks as rt

@pytest.fixture()
def root(tmp_path):
    skip = shutil.ignore_patterns("*.webm", "*.jpg", "*.webp", "*.ogg")
    for x in ("source", "revisions", "catalog", "samples"):
        shutil.copytree(ROOT / "library" / x, tmp_path / "library" / x, ignore=skip)
    for f in ("taxonomy.json", "placement.txt", "facets.txt", "tests.json"):
        shutil.copy(ROOT / "library" / f, tmp_path / "library" / f)
    (tmp_path / "library/recipes").mkdir()
    return tmp_path


KEY = "same-submit-0001"
pick = lambda *refs, scope=None, **k: {"entries": [{**({"scope": scope} if scope else {}), "rules": [{"ref": r} for r in refs]}], **k}


def other(root, name="P-NEXT"):
    p = root / "projects" / name
    p.mkdir(parents=True)
    (p / "project.json").write_text(json.dumps({"projectId": name, "title": "下一期", "delivery": {"width": 1080, "height": 1920, "fps": 30}}), "utf-8")
    return p


# ---------------------------------------------------------------- 写入、重发、撤销（T13、T33）

def test_resend_writes_once_and_changed_content_is_refused(root, project):
    sel = pick("M01-02", scope=R(60, 120))
    a = look.apply(root, project, sel, base_revision=0, request_key=KEY)
    assert look.apply(root, project, sel, base_revision=0, request_key=KEY)["revision"] == a["revision"] == 1
    assert len(list((project / "review/look").glob("r*.json"))) == 1
    assert code(look.apply, root, project, pick("M01-01"), base_revision=0, request_key=KEY) == "KEY_CONFLICT"
    assert code(look.apply, root, project, pick("M01-01"), base_revision=0, request_key="another-window-1") == "REVISION_CONFLICT"  # 另一个窗口已经改过
    now = api.preview(root, project, {"selection": pick("M01-01")})
    look.apply(root, project, pick("M01-01"), base_revision=now["baseRevision"], request_key="another-window-1")
    assert look.current(project)["revision"] == 2


def test_undo_removes_the_rule_from_the_next_request(root, project):
    look.apply(root, project, {"entries": [{"style": "S002"}]}, base_revision=0)
    look.apply(root, project, {"entries": [{"style": "S002"}, {"scope": R(60, 120), "rules": [{"ref": "M01-02"}]}]}, base_revision=1)
    assert "原句牵出" in look.context(root, project)["text"]
    s = look.step(root, project, "undo", base_revision=2)
    text = look.context(root, project)["text"]
    assert "原句牵出" not in text and "S002" in text and s["canRedo"]


def test_replacing_the_main_style_lists_what_goes_away(root, project):
    look.apply(root, project, {"entries": [{"style": "S002", "effect": "E024", "rules": [{"ref": "M01-02"}]}]}, base_revision=0)
    d = api.preview(root, project, {"selection": {"entries": [{"style": "S203"}]}})["diff"]
    assert {x.strip("动效单独借用的「」") for x in d["drop"]} >= {lib.get(root, "S002")["name"], lib.get(root, "E024")["name"], "原句牵出"}


# ---------------------------------------------------------------- 只带选中的（T32）、缺材料（T12）

def test_only_the_action_goes_out_and_no_local_path_leaves(root, project):
    text = look.context(root, project, pick("M01-02", scope=R(60, 120), locks=[{"dim": d} for d in ("copy", "audio", "type", "color")], exclude=["page_flip"]), external=True)["text"]
    body = text.split("单独借用的规则")[1].split("## 4")[0]
    assert "从原文准确位置引出副本" in body and look._frames(30, 60, 120) in body
    for leak in ("X01-01", "证据型", "网格", "D04-04"):
        assert leak not in body, leak
    assert str(root) not in text and "projects/" not in text
    for keep in ("文案", "音轨", "字体排版", "色彩", "不要出现：翻页"):
        assert keep in text


def test_missing_source_is_said_before_and_told_to_the_agent(root, project):
    p = api.preview(root, project, {"selection": pick("M01-02", "D01-05")})
    assert len(p["needs"]) == 2 and "文件原件" in p["needs"][0] and "现场声" in p["needs"][1] and not p["blocked"]
    assert p["context"].count("没有就停下来告诉用户缺什么") == 2
    assert api.preview(root, project, {"selection": pick("V01-02")})["needs"] == []
    assert "【先准备】每一项的数值" in cat.prompt(root, "V06-01", "两家店")["text"] and "【先准备】" not in cat.prompt(root, "V01-02")["text"]


def test_borrowing_two_traits_from_a_picture_style_keeps_the_rest_out(root, project):
    """书封旅程：只要画法，换成山顶车站，标题区不动；例子里的书店不跟着走。"""
    text = look.context(root, project, pick("V01-02", locks=[{"dim": "layout"}]))["text"]
    assert "细墨线交代结构" in text and "书店" not in text.split("单独借用的规则")[1].split("## 4")[0]
    p = cat.prompt(root, "V01-02", "山顶车站，保留上方标题区")["text"]
    assert "山顶车站" in p.splitlines()[0]
    again = cat.prompt(root, "V01-02")["text"]
    assert "车站" not in again and "客户" not in again


# ---------------------------------------------------------------- 配方（T14、T29、T55）

def test_recipe_leaves_the_client_behind_and_keeps_its_version(root, project):
    sel = {"entries": [{"style": "S203", "params": {"_duration": 8}, "scope": R(0, 120), "rules": [{"ref": "M01-02"}]}],
           "locks": [{"dim": "color", "note": "甲客户品牌橙 #F26B1D"}], "note": "甲客户第 12 页，联系人小李"}
    look.apply(root, project, sel, base_revision=0)
    r = look.save_recipe(root, "条文解读", look.current(project)["selection"], project=project)
    raw = json.dumps(r, ensure_ascii=False)
    assert not re.search("甲客户|小李|第 12 页|F26B1D|P-LOOK|startFrame|本法所称", raw) and "scope" not in r["selection"]["entries"][0]
    old = r["selection"]["entries"][0]["style"]
    a = lib.get(root, "S203")
    lib.save(root, "S203", {"visual": "改过的新写法"}, base_revision=a["revision"])
    nxt = other(root)
    p = api.preview(root, nxt, {"selection": r["selection"]})
    assert p["selection"]["entries"][0]["style"] == old and "改过的新写法" not in p["context"]
    assert [(u["ref"], u["to"]) for u in p["updates"]] == [(old, f"S203@{a['revision'] + 1}")]
    assert "改过的新写法" not in look.context(root, project)["text"] and look.state(root, project)["updates"]  # 旧作品不变，只提示
    new = api.preview(root, nxt, {"selection": {"entries": [{**r["selection"]["entries"][0], "style": p["updates"][0]["to"]}]}})
    assert "改过的新写法" in new["context"] and not new["updates"]
    assert not re.search("甲客户|小李|本法所称", new["context"])


def test_old_recipe_still_works_after_its_source_is_revoked(root, project, media):
    sid = clip(root, media)["sourceId"]
    finish(root, sid)
    r = look.save_recipe(root, "先后展开", {"entries": [{"style": "S002", "rules": [{"ref": f"{sid}@1", "rules": ["r1"]}]}], "exclude": ["黑底"]})
    rs.mark(root, sid, "revoke")
    nxt = other(root)
    look.apply(root, nxt, r["selection"], base_revision=0)
    text = look.context(root, nxt)["text"]
    assert "近层先开始" in text and "来源已失效" in text and "S002" in text
    assert code(rs.media_file, root, sid, 1, "i1", "file") == "MEDIA_UNAVAILABLE"
    assert look.save_recipe(root, "再存一次", look.current(nxt)["selection"], project=nxt)["selection"]["entries"][0]["rules"][0]["gone"]
    forged = pick(f"{sid}@2")
    assert code(look.resolve, root, other(root, "P-X"), forged) == "SOURCE_NOT_FOUND"  # 没存过的版本不能凭空借


def test_new_confirmed_version_is_offered_not_forced(root, project, media):
    sid = clip(root, media)["sourceId"]
    finish(root, sid)
    look.apply(root, project, pick(f"{sid}@1"), base_revision=0)
    rt.rerun(root, sid)
    finish(root, sid, ("r2",))
    s = look.state(root, project)
    assert s["updates"][0]["to"] == f"{sid}@2" and "近层先开始" in look.context(root, project)["text"] and "粗的黑体" not in look.context(root, project)["text"]


# ---------------------------------------------------------------- 目录更新与退回（T34、T64 的数据部分）

def release(root, version="2.2"):
    d = json.loads((root / "library/catalog/2.1.json").read_text("utf-8")) | {"version": version}
    next(e for e in d["entries"] if e["id"] == "M01-02")["rule"] = "新写法：先停一拍再牵出"
    (root / f"library/catalog/{version}.json").write_text(json.dumps(d, ensure_ascii=False), "utf-8")
    (root / "library/catalog/switch.json").write_text(json.dumps({"catalog": version}), "utf-8")


def test_catalog_update_never_rewrites_an_old_project(root, project):
    look.apply(root, project, pick("M01-02"), base_revision=0)
    before = look.context(root, project)["text"]
    release(root)
    assert cat.current(root) == "2.2" and cat.entry(root, "M01-02")["rule"].startswith("新写法")
    assert look.context(root, project)["text"] == before
    assert look.state(root, project)["updates"][0]["to"] == "M01-02@2.2"
    look.apply(root, project, pick("M01-02@2.2"), base_revision=1)
    assert "新写法" in look.context(root, project)["text"]
    (root / "library/catalog/switch.json").write_text('{"catalog": "2.1"}', "utf-8")  # 退回旧目录
    assert cat.current(root) == "2.1" and "新写法" in look.context(root, project)["text"]


def test_going_back_to_the_old_library_keeps_what_the_user_added(root, project):
    (root / "library/catalog/switch.json").write_text('{"catalog": "2.1"}', "utf-8")
    lib.mark(root, favorite="S002")
    a = lib.save(root, "N099", {"summary": "我自己的说法"}, base_revision=lib.get(root, "N099")["revision"])
    look.apply(root, project, {"entries": [{"style": "S002", "rules": [{"ref": "M01-02"}]}]}, base_revision=0)
    new_place = tax.place(root, lib.get(root, "N099"))
    text = (root / "library/catalog/switch.json").read_text("utf-8")
    (root / "library/catalog/switch.json").unlink()
    assert "S002" in lib.user_state(root)["favorites"] and lib.get(root, "N099")["summary"] == "我自己的说法" and lib.get(root, "N099")["revision"] == a["revision"]
    assert "原句牵出" in look.context(root, project)["text"]
    (root / "library/catalog/switch.json").write_text(text, "utf-8")
    assert tax.place(root, lib.get(root, "N099")) == new_place  # 再切回来，归属和之前一样


# ---------------------------------------------------------------- 数据题（T31）

STUB = """
const fs=require('fs'); let D; const ctx=new Proxy({},{get:(t,k)=>k==='measureText'?()=>({width:100}):(k in t?t[k]:()=>{}),set:(t,k,v)=>(t[k]=v,true)});
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
global.AVSLook={sample:(i,d)=>{D=d},clamp,lerp:(a,b,k)=>a+(b-a)*k,ease:{},seg:(t,a,b)=>clamp((t-a)/(b-a))}; const said=[];
global.AVSDraw={canvas:()=>ctx,luma:()=>.8,mix:()=>'#888888',fit:()=>40,text:(c,s)=>{if(ctx.globalAlpha>.5)said.push(s);return 50}};
eval(fs.readFileSync(process.argv[1],'utf8'));
const s=D.create({root:{},w:1920,h:1080,wide:true,tall:false,params:{title:'t',rows:process.argv[2],part:'退货',whole:'卖出',unit:'单',source:'s',bg:'#ffffff'}});
for(let t=0;t<=10;t+=.25)s.seek(t); console.log(JSON.stringify({...s.facts(),said:[...new Set(said)]}));
"""


def ratio(rows):
    f = ROOT / "library/samples/N282/sample.js"
    return json.loads(subprocess.run(["node", "-e", STUB, str(f), rows], check=True, capture_output=True, text=True).stdout)


@pytest.mark.skipif(not shutil.which("node"), reason="没有 node")
def test_ratio_sample_recomputes_and_never_invents(root):
    a = ratio("甲店，8，40\n乙店，12，120")
    assert a["byPart"] == ["乙店", "甲店"] and a["byRate"] == ["甲店", "乙店"] and [r["rate"] for r in a["rows"]] == ["20%", "10%"]
    b = ratio("一班，3，20\n二班，5，50")
    assert [r["rate"] for r in b["rows"]] == ["15%", "10%"]
    c = ratio("甲店，8，40\n乙店，12")
    assert c["rows"][1]["rate"] is None and "还不能下结论" in c["end"] and "缺总数，算不出比例" in c["said"] and not any(x in ("10%", "0%") for x in c["said"])
    assert "数对不上" in ratio("甲店，8，40\n乙店，12，6")["end"]
