"""分类检验（S35，PRD T61–T64）：覆盖率、名词去处、换目录重放、照实报缺口。"""
import json
import shutil
from pathlib import Path

import pytest

from tools import look_audit as audit, look_catalog as cat, look_library as lib, look_works as works

REPO = Path(__file__).resolve().parents[1]


@pytest.fixture
def root(tmp_path):
    (tmp_path / "library").mkdir()
    for f in (REPO / "library").iterdir():  # 只复制会写的几处，其余连过去读
        if f.name in ("works", "catalog", "front"):
            shutil.copytree(f, tmp_path / "library" / f.name)
        else:
            (tmp_path / "library" / f.name).symlink_to(f)
    return tmp_path


def film(root, n, seen="page"):
    clip = {"from": 1, "to": 3, "title": "一段", "see": "左边的圆移到右边", "why": "看得出方向", "refs": ["M03-03"], "dims": ["transition"]}
    return works.save(root, {"title": f"样本片 {n}", "author": f"作者 {n}", "published": "2026-10-01", "kinds": ["edit"], "links": [{"url": f"https://www.bilibili.com/video/BV1GJ411x7{n:02d}"}],
                             "seen": seen, "access": "ok", "clips": [clip] if seen == "page" else []})["id"]


def point(match="direct", entries=("M03-03",), **k):
    return {"text": "甩过去接下一个画面", "evidence": "第 1 秒到第 3 秒", "match": match, "entries": list(entries), **k}


def test_t61_ten_samples_two_unseen_six_full_reads_six_of_eight(root):
    for n in range(10):
        pts = [point()] if n < 5 else [point("combine", ("M03-03", "D01-01"), how="先甩再接动作")] if n == 5 else [point("missing", ())] if n == 6 else [point(), point("forced", ("M03-01",))]
        audit.sample(root, {"ref": film(root, n, "page" if n < 8 else "text"), "group": "edit", **({"points": pts} if n < 8 else {"unjudged": "原片要登录才能看"})})
    r = audit.report(root)
    g = next(x for x in r["groups"] if x["id"] == "edit")
    assert (g["say"], g["rate"], g["unjudged"], g["samples"]) == ("6/8", 0.75, 2, 10)
    assert len(g["missing"]) == 2 and all(x["why"] for x in g["missing"]) and len(g["failed"]) == 2
    assert next(x for x in r["groups"] if x["id"] == "design")["say"] == "还没测"
    assert "6/8" in r["say"] and "2 件缺证据" in r["say"] and "还没有验证过" in r["say"]
    with pytest.raises(lib.LookError):  # 没看过画面就不能判断
        audit.sample(root, {"ref": film(root, 20, "text"), "group": "edit", "points": [point()]})


def test_t62_only_an_independent_mechanism_becomes_a_proposal(root):
    a, b = film(root, 1), film(root, 2)
    audit.term(root, {"name": "鞭打摇镜", "kind": "alias", "to": ["M03-03"], "why": "说的是同一个动作"})
    audit.term(root, {"name": "超慢甩镜", "kind": "variant", "to": ["M03-03"], "why": "只变快慢"})
    audit.term(root, {"name": "甩镜接手", "kind": "recipe", "to": ["M03-03", "D01-01"], "why": "先甩再接动作"})
    proof = {"differs": "靠观众眨眼换景", "counter": "黑场不算", "swap": "闭眼时长不变", "fails": "没有人脸时"}
    new = audit.term(root, {"name": "眨眼换景", "kind": "entry", "why": "目录里没有以眨眼为因的切换", "proof": proof, "sources": [a, b]})
    assert new["kind"] == "entry" and [x["name"] for x in audit.proposals(root)] == ["眨眼换景"]
    for q, want in (("鞭打摇镜", {"M03-03"}), ("超慢甩镜", {"M03-03"}), ("甩镜接手", {"M03-03", "D01-01"})):
        assert want <= {r["id"] for r in cat.find(root, q, 5)}, q
    assert len(cat.entries(root)) == len(cat.entries(REPO))  # 提案不会自己变成条目
    weak = audit.term(root, {"name": "孤例做法", "kind": "entry", "why": "只见过一次", "proof": proof, "sources": [a]})
    assert weak["kind"] == "study" and weak["lack"] and len(audit.proposals(root)) == 1


def test_t63_replay_reports_what_a_merge_would_lose(root):
    audit.sample(root, {"ref": film(root, 1), "group": "edit", "points": [point("combine", ("M03-03", "M03-01"), how="遮住再甩")]})
    d = cat.load(root)
    keep = [e for e in d["entries"] if e["id"] != "M03-03"]
    new = {**d, "version": "2.2", "entries": keep, "tasks": [{**t, "ids": [i for i in t["ids"] if i != "M03-03"]} for t in d["tasks"]]}
    f = cat.folder(root) / "2.2.json"
    f.write_text(json.dumps(new, ensure_ascii=False), "utf-8")
    r = audit.replay(root, "2.2")
    assert not r["ok"] and [x["id"] for x in r["lost"]] == ["M03-03"] and r["lost"][0]["places"] >= 2 and r["points"]["worse"]
    f.write_text(json.dumps({**new, "moved": {"M03-03": ["M03-01"]}}, ensure_ascii=False), "utf-8")
    r = audit.replay(root, "2.2")
    assert r["moved"] == {"M03-03": ["M03-01"]} and not r["lost"] and not r["gone"] and not r["points"]["worse"]
    assert (r["points"]["before"]["combine"], r["points"]["after"]["direct"]) == (1, 1) and r["checked"] > 0
    linked = {x["asset"] for x in cat.links(root) if x["entry"] == "M03-03"}
    (cat.folder(root) / "switch.json").write_text(json.dumps({"catalog": "2.2"}), "utf-8")
    assert cat.entry(root, "M03-03")["id"] == "M03-01" and cat.entry(root, "M03-03", "2.1")["id"] == "M03-03"
    assert linked <= {x["asset"] for x in cat.links(root) if x["entry"] == "M03-01"}


def test_t64_the_real_library_says_how_little_was_tested():
    r = audit.report(REPO)
    assert audit.check(REPO) == [] and not r["enough"] and r["total"]["samples"] < r["total"]["target"] == 500
    assert "还没有验证过" in r["say"] and r["lack"] and r["entries"]["entries"] == len(cat.entries(REPO))
    assert all(x["entries"] for x in r["textOnly"]) and r["search"]["asked"] == len(r["search"]["rows"]) > 9
