"""S34 试做与核对：结论只认实物，规则、工具或用途一换就重新开始。"""
from __future__ import annotations

import shutil

import pytest

from test_research import ROOT, answer, clip, code, finish, media, one, root, up  # noqa: F401 - 夹具与造数
from tools import look_trials as tr, ops_registry as reg, research as rs, research_review as rv, research_tasks as rt


@pytest.fixture()
def sid(root, media):
    s = clip(root, media)["sourceId"]
    finish(root, s)
    return s


def go(root, media, sid, n, **k):
    f = up(root, media / k.pop("file", "图一.png"))
    return tr.add(root, {"requestKey": f"try-key-{n:03}", "ref": f"{sid}@1", "rules": ["r1"], "target": "video", "kind": "same", "topic": "夜读的书", "tool": {"name": "AE", "version": "24"}, "files": [f["uploadId"]], **k})


def every(row, value="pass", **k):
    return {"results": {c["id"]: k.get(c["id"], value) for c in row["checks"]}}


def test_one_topic_is_not_enough_and_a_failed_swap_is_kept(root, media, sid):
    """T52：原题材做到了不算已验证；换题丢了特征，两次证据都留着。"""
    ref = f"{sid}@1"
    assert tr.listing(root, ref, ["r1"])["overall"]["say"] == "未试做"
    a = go(root, media, sid, 1)
    assert [c["kind"] for c in a["checks"]] == ["core", "exclude"] and "黑底" in a["checks"][1]["text"]
    assert tr.listing(root, ref, ["r1"])["groups"][0]["say"] == "待核对"
    assert code(tr.review, root, a["id"], {"results": {"c1": "pass"}}) == "INCOMPLETE"
    assert tr.review(root, a["id"], every(a))["review"]["verdict"] == "ok"
    g = tr.listing(root, ref, ["r1"])["groups"][0]
    assert g["say"] == "部分有效" and "还没换题" in g["why"]
    assert code(go, root, media, sid, 2, kind="swap", topic="夜读的书。") == "SAME_TOPIC"
    b = go(root, media, sid, 3, kind="swap", topic="展柜的两扇门")
    assert code(tr.review, root, b["id"], every(b, c1="fail")) == "INCOMPLETE"  # 失败要写原因
    done = tr.review(root, b["id"], {**every(b, c1="fail"), "fails": [{"kind": "动作节奏", "where": "1.2 秒"}]})
    assert done["review"]["verdict"] == "fail"
    g = tr.listing(root, ref, ["r1"])["groups"][0]
    assert g["say"] == "部分有效" and len(g["items"]) == 2 and g["items"][0]["review"]["fails"][0]["where"] == "1.2 秒"
    c = go(root, media, sid, 4, kind="swap", topic="展柜的两扇门", retryOf=b["id"])  # 重试另起一份
    assert c["attempt"] == 2 and tr.listing(root, ref, ["r1"])["groups"][0]["tries"] == 3
    tr.review(root, c["id"], every(c))
    assert tr.listing(root, ref, ["r1"])["groups"][0]["say"] == "已验证"
    tr.review(root, c["id"], {**every(c, x1="fail"), "fails": [{"kind": "内容残留", "where": ""}]})  # 改主意：硬条件破了就是失败
    g = tr.listing(root, ref, ["r1"])["groups"][0]
    assert g["say"] == "部分有效" and g["items"][0]["past"][0]["verdict"] == "ok"


def test_new_wording_tool_or_use_starts_over(root, media, sid):
    """T53：改了规则、换了工具或用途，都不沿用旧结论；旧结论还查得到。"""
    for n, (kind, topic) in enumerate((("same", "夜读的书"), ("swap", "两扇门")), 1):
        r = go(root, media, sid, n, kind=kind, topic=topic)
        tr.review(root, r["id"], every(r))
    ref = f"{sid}@1"
    assert tr.listing(root, ref, ["r1"])["groups"][0]["say"] == "已验证"
    go(root, media, sid, 3, tool={"name": "AE", "version": "25"})
    go(root, media, sid, 4, target="code")
    assert sorted(g["say"] for g in tr.listing(root, ref, ["r1"])["groups"]) == ["已验证", "待核对", "待核对"]
    rt.rerun(root, sid, False)
    g = one(root, ids=[sid])
    rt.submit(root, g["task"]["taskId"], g["lease"], "submit-again-1", answer(g["task"]))
    t = rt.active(root, sid)
    rv.save(root, t["id"], {"candidate": t["candidate"], "picks": [{"id": "r1", "keep": "远层先开始，近层后跟上"}]})
    d = tr.listing(root, f"{sid}@2", ["r1"])
    assert d["overall"]["say"] == "未试做" and not d["groups"] and sorted(g["say"] for g in d["old"]) == ["已验证", "待核对", "待核对"]
    assert tr.listing(root, ref, ["r1"])["groups"]  # 按旧版查，旧结论还在


def test_ai_check_is_marked_and_never_counts_as_verified(root, media, sid):
    for n, (kind, topic) in enumerate((("same", "夜读的书"), ("swap", "两扇门")), 1):
        r = go(root, media, sid, n, kind=kind, topic=topic)
        tr.review(root, r["id"], every(r), by="agent")
    g = tr.listing(root, f"{sid}@1", ["r1"])["groups"][0]
    assert g["say"] == "待核对" and "AI" in g["why"] and g["waiting"] == 2


def test_only_same_inputs_count_as_one_change(root, media, sid):
    """T48：题材、画幅不同时说明不受控；完全一样才算只变了一项。"""
    a = go(root, media, sid, 1)
    b = go(root, media, sid, 2, topic="山顶车站", file="图二.png", kind="swap")
    c = go(root, media, sid, 3)
    assert tr.same_inputs(a, b) == {"controlled": False, "diff": ["题材", "画幅"]}
    assert tr.same_inputs(a, c)["controlled"]


def test_trials_are_private_repeatable_and_keep_their_files(root, media, sid):
    a = go(root, media, sid, 1)
    assert code(go, root, media, sid, 1, note="不一样") == "KEY_CONFLICT"
    assert tr.media(root, a["id"], "i1", "file")[0].is_file()
    assert code(tr.media, root, a["id"], "i1", "file", owner="other") == "MEDIA_UNAVAILABLE" and code(tr.review, root, a["id"], every(a), owner="other") == "NOT_FOUND"
    assert code(tr.media, root, "../../x", "i1", "file") == "MEDIA_UNAVAILABLE"
    rs.sweep_uploads(root, hours=-1)
    assert tr.media(root, a["id"], "i1", "file")[0].is_file()  # 清理未提交的上传时不能误删
    for bad in ({"target": "general"}, {"kind": "x"}, {"tool": {}}, {"topic": " "}, {"files": []}):
        assert code(tr.add, root, {"requestKey": "bad-key-001", "ref": f"{sid}@1", "target": "image", "kind": "same", "topic": "书", "tool": {"name": "x"}, "files": [], **bad}) == "INVALID_INPUT"


def test_catalog_entries_can_be_tried_and_agents_can_hand_in(root, media):
    (root / "inbox").mkdir()
    (root / "inbox/车站.png").write_bytes((media / "图一.png").read_bytes())
    ctx = reg.Ctx(root=root)
    r = reg.call("research.trial", {"requestKey": "agent-key-1", "ref": "V01-02", "target": "image", "kind": "swap", "topic": "山顶车站", "tool": {"name": "生图工具"}, "files": ["inbox/车站.png"], "check": {"results": {"c1": "pass"}}}, ctx)["result"]
    assert r["aiReview"]["verdict"] == "ok" and r["states"][0]["state"] == "待核对" and "用户" in r["next"]
    assert reg.call("library.entry", {"entryId": "V01-02"}, ctx)["result"]["trials"][0]["tool"] == "生图工具 版本未知"


SIX = {"V01", "X01", "M01", "M02", "M03", "D01"}


def test_six_libraries_ship_one_swap_each_checked_by_ai_only():
    """W07：六个库各有一条换题试做。AI 核对过，仍是待核对；没成立的一次也留着。"""
    rows = tr._public(ROOT)
    assert {r["base"][:3] for r in rows} == SIX and all(r["kind"] == "swap" and r["review"] is None and r["aiReview"]["by"] == "agent" for r in rows)
    for r in rows:
        assert r["sha"] == tr.subject(ROOT, r["ref"])["sha"], f"{r['base']} 的规则改过字，要重新试做"
        assert all((ROOT / f["url"].removeprefix("/files/")).is_file() and (not f.get("posterUrl") or (ROOT / f["posterUrl"].removeprefix("/files/")).is_file()) for f in r["files"])
    g = tr.listing(ROOT, "X01-05")["groups"][0]
    assert g["say"] == "待核对" and "AI" in g["why"] and [x["aiReview"]["verdict"] for x in g["items"]] == ["ok", "fail"]


def test_user_can_judge_a_shipped_trial_without_touching_the_library(root):
    shutil.copy(ROOT / "library/catalog/trials.json", root / "library/catalog/trials.json")
    was = (root / "library/catalog/trials.json").read_bytes()
    r = next(x for x in tr._public(root) if x["base"] == "D01-01")
    tr.review(root, r["id"], every(r))
    g = tr.listing(root, "D01-01")["groups"][0]
    assert g["say"] == "已验证" and g["tries"] == 1 and (root / "library/catalog/trials.json").read_bytes() == was
