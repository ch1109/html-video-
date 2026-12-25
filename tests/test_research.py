"""S34 我的研究室：收录、领取、交回、核对、指令、隔离。素材全部现场生成，不用任何真实录屏。"""
from __future__ import annotations

import http.client
import io
import json
import shutil
import struct
import subprocess
import threading
import zipfile
from datetime import timedelta
from pathlib import Path

import pytest

from tools import look_library as lib, look_resolve as look, research as rs, research_api as api, research_compile as comp, research_review as rv, research_tasks as rt, workbench

ROOT = Path(__file__).resolve().parent.parent
LookError = lib.LookError


def ff(*a):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)


@pytest.fixture(scope="session")
def media(tmp_path_factory):
    d = tmp_path_factory.mktemp("clips")
    ff("-f", "lavfi", "-i", "testsrc=s=320x180:r=30:d=10", "-c:v", "libx264", "-pix_fmt", "yuv420p", str(d / "录屏.mp4"))
    ff("-f", "lavfi", "-i", "testsrc=s=160x90:r=30:d=2", "-f", "lavfi", "-i", "sine=d=2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-shortest", str(d / "有声.mp4"))
    ff("-f", "lavfi", "-i", "testsrc=s=320x180", "-frames:v", "1", str(d / "图一.png"))
    ff("-f", "lavfi", "-i", "color=red:s=200x100", "-frames:v", "1", str(d / "图二.png"))
    ff("-f", "lavfi", "-i", "testsrc=s=400x200", "-frames:v", "1", str(d / "横.jpg"))
    raw = (d / "横.jpg").read_bytes()  # 手机竖拍：像素横放，方向标记为 6
    exif = b"Exif\0\0MM\0*\0\0\0\x08\0\x01" + struct.pack(">HHIHH", 0x0112, 3, 1, 6, 0) + b"\0\0\0\0"
    (d / "竖拍.jpg").write_bytes(raw[:2] + b"\xff\xe1" + struct.pack(">H", len(exif) + 2) + exif + raw[2:])
    return d


@pytest.fixture()
def root(tmp_path):
    for x in ("source", "revisions", "catalog"):
        shutil.copytree(ROOT / "library" / x, tmp_path / "library" / x)
    for f in ("taxonomy.json", "placement.txt", "facets.txt"):
        shutil.copy(ROOT / "library" / f, tmp_path / "library" / f)
    return tmp_path


@pytest.fixture()
def tick(monkeypatch):
    """能拨动的时钟。"""
    at = [rs.clock()]
    monkeypatch.setattr(rs, "clock", lambda: at[0])
    return lambda **k: at.__setitem__(0, at[0] + timedelta(**k))


def up(root, f, name=None, owner="local"):
    raw = Path(f).read_bytes()
    return rs.upload(root, io.BytesIO(raw), len(raw), name or Path(f).name, owner)


_n = iter(range(10 ** 6))


def cap(root, *files, owner="local", **b):
    b.setdefault("requestKey", f"test-key-{next(_n):06}")
    b.setdefault("inputs", [{"uploadId": up(root, f, owner=owner)["uploadId"]} for f in files])
    return rs.capture(root, b, owner)


def clip(root, media, **b):
    """文档里的主线例子：录屏只要 5–8 秒的先后展开，不要黑底。"""
    return cap(root, media / "录屏.mp4", **{"intent": "只要先后展开，不要黑底", "exclude": ["black_background"], "focus": [{"inputId": "i1", "kind": "time", "startMs": 5000, "endMs": 8000}], **b})


def answer(task, **over):
    r = {"schema": "research/1", "taskId": task["taskId"], "sourceId": task["sourceId"], "revision": task["revision"], "attempt": task["attempt"], "outcome": "review",
         "summary": "近层先展开，远层稍后露出，两层在结束前停稳。", "names": [{"zh": "分层展开", "en": "staggered reveal", "basis": "编辑描述"}],
         "evidence": [{"id": "e1", "focusId": "p1", "observation": "近层先移开，远层随后出现，最后共同停住。"}, {"id": "e2", "focusId": "p1", "observation": "标题是很粗的黑体。"}],
         "hypotheses": ["录屏不能确认是否由滚动驱动。"],
         "rules": [{"id": "r1", "dimension": "motion.order", "basis": ["e1"], "keep": "近层先开始，远层后开始，结束前同时静止。", "replace": ["主体", "颜色", "文字"], "exclude": ["black_background"], "failure": "两层同帧起动或结尾仍在移动。"},
                   {"id": "r2", "dimension": "type.weight", "basis": ["e2"], "keep": "标题用很粗的黑体。", "replace": [], "exclude": ["black_background"], "failure": "标题太细。"}],
         "mapping": {"kind": "gap", "ids": [], "reason": "缺少输入事件证据，不强归滚动叙事。"},
         "outputs": [{"target": "code", "ruleIds": ["r1"], "text": "为{主体}建立前后两层，近层先动，远层后动。不要黑底。"}, {"target": "video", "ruleIds": ["r1", "r2"], "text": "{主体}先后展开，标题用粗黑体。不要黑底。"}],
         "test": "把书页换成展柜，逐帧核对两层启动顺序", "limitations": ["尚未试做"]}
    return {**r, **over}


def one(root, **k):
    got = rt.claim(root, "测试", **k)["claimed"]
    return got[0] if got else None


def finish(root, sid, picks=("r1",), **over):
    c = one(root, ids=[sid])
    rt.submit(root, c["task"]["taskId"], c["lease"], f"submit-{next(_n):06}", answer(c["task"], **over))
    t = rt.active(root, sid)
    return rv.save(root, t["id"], {"candidate": t["candidate"], "picks": [{"id": i} for i in picks]})


def code(fn, *a, **k):
    with pytest.raises(LookError) as e:
        fn(*a, **k)
    return e.value.code


# ---------------------------------------------------------------- 收录（T15、T35–T37、T39）

def test_capture_keeps_words_focus_and_one_task(root, media):
    r = clip(root, media)
    d = rv.detail(root, r["sourceId"])
    assert d["title"] == "录屏" and d["intent"] == "只要先后展开，不要黑底" and d["focus"][0] | {"id": ""} == {"id": "", "inputId": "i1", "kind": "time", "startMs": 5000, "endMs": 8000}
    assert len(rt.every(root)) == 1 and d["task"]["status"] == "queued" and d["next"] == "待领取"
    assert rv.listing(root, "todo")["counts"] == {"all": 1, "todo": 1, "review": 0, "usable": 0, "archived": 0}


def test_same_request_builds_once_and_changed_content_conflicts(root, media):
    b = {"requestKey": "same-key-1", "inputs": [{"uploadId": up(root, media / "图一.png")["uploadId"]}], "intent": "留白"}
    a, again = rs.capture(root, dict(b)), rs.capture(root, dict(b))
    assert again["sourceId"] == a["sourceId"] and again["repeated"] and len(rs.sources(root)) == 1
    assert code(rs.capture, root, {**b, "intent": "别的"}) == "KEY_CONFLICT"


def test_task_is_rebuilt_if_capture_was_cut_off(root, media):
    r = clip(root, media)
    next((root / "research/local/tasks").glob("RT-*.json")).unlink()  # 建档后断电
    assert [t["sourceId"] for t in rt.sync(root)] == [r["sourceId"]] and len(rt.sync(root)) == 1


def test_duplicates_offer_a_choice_and_same_name_is_not_a_duplicate(root, media, tmp_path):
    first = cap(root, media / "图一.png")
    with pytest.raises(LookError) as e:
        cap(root, media / "图一.png")
    assert e.value.code == "DUPLICATE" and e.value.details[0]["sourceId"] == first["sourceId"]
    shutil.copy(media / "图二.png", tmp_path / "图一.png")
    other = cap(root, tmp_path / "图一.png")  # 名字一样，内容不同
    assert other["sourceId"] != first["sourceId"]
    assert cap(root, media / "图一.png", duplicate="link")["sourceId"] == first["sourceId"] and len(rs.sources(root)) == 2
    v2 = cap(root, media / "图一.png", duplicate="version", intent="这次看颜色")
    assert (v2["sourceId"], v2["revision"]) == (first["sourceId"], 2)
    assert cap(root, media / "图一.png", duplicate="separate")["sourceId"] not in (first["sourceId"], other["sourceId"])
    assert len(list((root / "research/local/blobs").glob("*/*.poster.jpg"))) == 2  # 原件各存一份


def test_links_ignore_trackers_but_keep_meaningful_query(root):
    a = rs.capture(root, {"requestKey": "link-key-1", "inputs": [{"url": "https://Example.com/a/?id=7&utm_source=x#top"}]})
    assert code(rs.capture, root, {"requestKey": "link-key-2", "inputs": [{"url": "https://example.com/a?id=7"}]}) == "DUPLICATE"
    b = rs.capture(root, {"requestKey": "link-key-3", "inputs": [{"url": "https://example.com/a?id=8"}]})
    assert a["title"] == "example.com" and b["sourceId"] != a["sourceId"]
    for bad in ("javascript:alert(1)", "file:///etc/passwd", "https://user:pw@example.com/"):
        assert code(rs.capture, root, {"requestKey": "link-key-9", "inputs": [{"url": bad}]}) == "INVALID_INPUT"


def test_uploads_are_checked_by_content_and_limit(root, media, tmp_path):
    (tmp_path / "假.mp4").write_bytes(b"not a video at all")
    shutil.copy(media / "图一.png", tmp_path / "其实是图.mp4")
    (tmp_path / "x.exe").write_bytes(b"MZ")
    assert code(up, root, tmp_path / "假.mp4") == code(up, root, tmp_path / "其实是图.mp4") == "BAD_MEDIA"
    assert code(up, root, tmp_path / "x.exe") == "INVALID_INPUT"
    assert code(rs.upload, root, io.BytesIO(b""), 501 * rs.MB, "大.mp4") == "TOO_LARGE"
    assert code(rs.upload, root, io.BytesIO(b"abc"), 100, "断.mp4") == "UPLOAD_BROKEN"
    a, b = up(root, media / "图一.png"), up(root, media / "图二.png")  # 坏的不影响好的
    assert rs.capture(root, {"requestKey": "group-key", "inputs": [{"uploadId": a["uploadId"]}, {"uploadId": b["uploadId"]}]})["taskId"]
    assert not list((root / "research/local/staging").glob("*.mp4"))
    assert code(rs.capture, root, {"requestKey": "group-key2", "inputs": [{"uploadId": "UP-0000000000000000"}]}) == "MEDIA_UNAVAILABLE"


def test_rotated_photo_and_focus_bounds(root, media):
    r = up(root, media / "竖拍.jpg")
    assert (r["width"], r["height"], r["orientation"]) == (200, 400, 6)
    poster = rs.blob(root, r["sha"]).with_suffix(".poster.jpg")
    wh = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", str(poster)], capture_output=True, text=True).stdout.strip()
    assert wh == "200,400"  # 封面已转正，和浏览器显示的方向一致
    rows = [{"id": "i1", "kind": "video", "durationMs": 10000}, {"id": "i2", "kind": "code", "lines": 10}]
    ok = rs.clean_focus([{"inputId": "i1", "kind": "rect", "x": .5, "y": 0, "w": .5, "h": 1}, {"inputId": "i1", "kind": "time", "startMs": 0, "endMs": 10000}, {"inputId": "i2", "kind": "lines", "startLine": 1, "endLine": 10}], rows)
    assert [f["id"] for f in ok] == ["p1", "p2", "p3"]
    for bad in ({"kind": "rect", "x": .6, "y": 0, "w": .5, "h": 1}, {"kind": "time", "startMs": 8000, "endMs": 5000}, {"kind": "time", "startMs": 0, "endMs": 10001}, {"kind": "time", "startMs": 0.5, "endMs": 9}, {"kind": "lines", "startLine": 1, "endLine": 2}):
        assert code(rs.clean_focus, [{"inputId": "i1", **bad}], rows) == "INVALID_INPUT"
    assert code(rs.clean_focus, [{"inputId": "i2", "kind": "lines", "startLine": 0, "endLine": 2}], rows) == "INVALID_INPUT"


def test_amend_makes_a_new_revision_and_drops_old_task(root, media):
    r = cap(root, media / "图一.png", media / "图二.png", intent="看颜色", focus=[{"inputId": "i2", "kind": "rect", "x": 0, "y": 0, "w": .5, "h": .5}])
    assert rs.amend(root, r["sourceId"], {"title": "改个名"})["revision"] == 1  # 只改标题不重跑
    n = rs.amend(root, r["sourceId"], {"baseRevision": 1, "drop": ["i1"]})
    row = rs.inputs(root, r["sourceId"])
    assert n["revision"] == 2 and row["inputs"][0]["name"] == "图二.png" and row["focus"][0]["inputId"] == "i1"
    assert [t["status"] for t in rt.every(root)] == ["cancelled", "queued"] and len(rs.inputs(root, r["sourceId"], 1)["inputs"]) == 2
    assert code(rs.amend, root, r["sourceId"], {"baseRevision": 1, "intent": "x"}) == "STALE_REVISION"


def test_leftover_uploads_are_swept_but_used_files_stay(root, media, tick):
    up(root, media / "图二.png")
    cap(root, media / "图一.png")
    tick(hours=25)
    assert rs.sweep_uploads(root) == 1 and len([f for f in (root / "research/local/blobs").glob("*/*") if not f.suffix]) == 1


# ---------------------------------------------------------------- 领取（T40、T41）

def test_only_one_side_gets_the_last_task(root, media):
    clip(root, media)
    got = []
    ts = [threading.Thread(target=lambda n=n: got.append(rt.claim(root, f"执行方{n}")["claimed"])) for n in range(6)]
    [t.start() for t in ts], [t.join() for t in ts]
    assert sorted(len(g) for g in got) == [0, 0, 0, 0, 0, 1]


def test_claim_order_limit_and_what_the_agent_receives(root, media, tick):
    ids = []
    for n in range(7):
        ids.append(rs.capture(root, {"requestKey": f"order-key-{n}", "inputs": [{"text": f"第 {n} 个想法"}]})["sourceId"])
        tick(seconds=1)
    rs.mark(root, ids[6], "pin")
    got = rt.claim(root)["claimed"]
    assert [g["task"]["sourceId"] for g in got] == [ids[6], *ids[:4]]
    r = clip(root, media)
    g = one(root, ids=[r["sourceId"]])
    assert g["task"]["exclude"] == ["black_background"] and g["task"]["focus"][0]["endMs"] == 8000 and "sha" not in json.dumps(g["task"])
    f = g["files"][0]
    assert (root / f["path"]).is_file() and f["sheets"][0]["framesMs"][0] == 5000 and max(f["sheets"][0]["framesMs"]) < 8000 and (root / f["sheets"][0]["path"]).is_file()
    assert "hash" in rt.active(root, r["sourceId"])["lease"] and g["lease"] not in (root / f"research/local/tasks/{g['task']['taskId']}.json").read_text()


def test_lost_three_times_then_fails_and_old_tokens_are_dead(root, media, tick):
    sid = clip(root, media)["sourceId"]
    old = one(root)
    for wait in (1, 5):
        tick(minutes=15)
        assert one(root) is None and rt.active(root, sid)["status"] == "queued"  # 到期后先等一会儿
        tick(minutes=wait)
        fresh = one(root)
        assert fresh["task"]["attempt"] == old["task"]["attempt"] + 1
        assert code(rt.renew, root, old["task"]["taskId"], old["lease"]) == "LEASE_EXPIRED"
        assert code(rt.submit, root, old["task"]["taskId"], old["lease"], "late-key-1", answer(old["task"])) == "LEASE_EXPIRED"
        old = fresh
    tick(minutes=15)
    rt.sync(root)
    t = rt.active(root, sid)
    assert t["status"] == "failed" and t["fails"] == 3 and one(root) is None
    rt.retry(root, t["id"])
    assert one(root) and len(rt.active(root, sid)["history"]) > 8


def test_renew_extends_and_cancel_kills_the_lease_and_the_copy(root, media, tick):
    sid = clip(root, media)["sourceId"]
    g = one(root)
    tick(minutes=14)
    rt.renew(root, g["task"]["taskId"], g["lease"])
    tick(minutes=14)
    rt.renew(root, g["task"]["taskId"], g["lease"])
    rt.cancel(root, g["task"]["taskId"])
    assert not (root / g["files"][0]["path"]).exists()
    assert code(rt.submit, root, g["task"]["taskId"], g["lease"], "after-cancel", answer(g["task"])) == "LEASE_EXPIRED" and rt.active(root, sid) is None


def test_failures_temporary_and_permanent(root, media, tick):
    clip(root, media)
    g = one(root)
    r = rt.fail(root, g["task"]["taskId"], g["lease"], "TEMPORARY_FAILURE", "模型超时")
    assert r["status"] == "queued" and r["notBefore"]
    tick(minutes=1)
    g = one(root)
    assert rt.fail(root, g["task"]["taskId"], g["lease"], "CAPABILITY_MISSING", "看不了视频")["status"] == "failed"
    assert rv.listing(root)["items"][0]["task"]["error"]["reason"] == "看不了视频"


# ---------------------------------------------------------------- 交回（T38、T42、T43、T49）

def test_submit_is_idempotent_and_goes_to_review(root, media):
    sid = clip(root, media)["sourceId"]
    g = one(root)
    a = (root, g["task"]["taskId"], g["lease"], "submit-key")
    r = rt.submit(*a, answer(g["task"]))
    again = rt.submit(*a, answer(g["task"]))
    assert r["status"] == "review" and again["repeated"] and again["candidate"] == r["candidate"] == 1
    assert code(rt.submit, *a, answer(g["task"], summary="改了")) == "KEY_CONFLICT"
    assert rv.listing(root, "review")["items"][0]["id"] == sid and not rv.find(root)  # 没核对之前搜不到


@pytest.mark.parametrize("change,word", [
    (lambda a: a.pop("test"), "缺少 test"),
    (lambda a: a.update(extra=1), "没有约定"),
    (lambda a: a["evidence"][0].update(focusId="p9"), "不存在的选区"),
    (lambda a: a["evidence"][0].update(atMs=8000), "时间不在选区里"),
    (lambda a: a["rules"][0].update(basis=[]), "至少要对应一条"),
    (lambda a: a["rules"][0].update(exclude=[]), "漏了用户明确不要的：黑底"),
    (lambda a: a["rules"][0].update(dimension="vibe"), "dimension 要以这些开头"),
    (lambda a: a["rules"][0].update(keep="用 GSAP 做先后展开"), "不能认定用了什么技术"),
    (lambda a: a["rules"][0].update(dimension="sound.hit"), "没有声音"),
    (lambda a: a["rules"].append(dict(a["rules"][0])), "不能重复"),
    (lambda a: a["mapping"].update(kind="direct", ids=["M99-01"]), "目录里有的条目"),
    (lambda a: a["mapping"].update(kind="combination", ids=["M01-02"]), "至少两个"),
    (lambda a: a["outputs"][0].update(ruleIds=["r7"]), "只能引用本次的规则"),
    (lambda a: a["outputs"][0].update(target="image"), "只能是用户要的"),
])
def test_bad_results_are_refused_with_the_reason(root, media, change, word):
    clip(root, media)
    g = one(root)
    a = answer(g["task"])
    change(a)
    with pytest.raises(LookError) as e:
        rt.submit(root, g["task"]["taskId"], g["lease"], "bad-key-01", a)
    assert e.value.code == "INVALID_INPUT" and word in " ".join(e.value.details)
    rt.submit(root, g["task"]["taskId"], g["lease"], "good-key-1", answer(g["task"]))  # 改好还能交


def test_every_focus_needs_evidence_or_a_reason(root, media):
    clip(root, media, focus=[{"inputId": "i1", "kind": "time", "startMs": 5000, "endMs": 8000}, {"inputId": "i1", "kind": "rect", "x": 0, "y": 0, "w": .5, "h": .5}])
    g = one(root)
    assert code(rt.submit, root, g["task"]["taskId"], g["lease"], "focus-key-1", answer(g["task"])) == "INVALID_INPUT"
    rt.submit(root, g["task"]["taskId"], g["lease"], "focus-key-1", answer(g["task"], limitations=["p2 画面太小，看不清"]))


def test_stills_text_and_links_cannot_prove_motion(root, media):
    cap(root, media / "图一.png", exclude=["black_background"])
    g = one(root)
    with pytest.raises(LookError) as e:
        rt.submit(root, g["task"]["taskId"], g["lease"], "still-key-1", answer(g["task"]))
    assert "只有静态画面" in " ".join(e.value.details)
    only_type = answer(g["task"])
    only_type["rules"], only_type["outputs"] = only_type["rules"][1:], []
    rt.submit(root, g["task"]["taskId"], g["lease"], "still-key-2", only_type)
    for n, x in enumerate(({"text": "想要一种先后展开的感觉"}, {"url": "https://example.com/login"})):
        rs.capture(root, {"requestKey": f"idea-key-{n}", "inputs": [x], "exclude": ["black_background"]})
        g = one(root)
        assert code(rt.submit, root, g["task"]["taskId"], g["lease"], "idea-sub-1", answer(g["task"])) == "INVALID_INPUT"


def test_needs_input_then_new_recording_replaces_the_old_task(root, media):
    sid = rs.capture(root, {"requestKey": "login-key", "inputs": [{"url": "https://example.com/app"}]})["sourceId"]
    g = one(root)
    base = {k: g["task"][k] for k in ("schema", "taskId", "sourceId", "revision", "attempt")} | {"outcome": "needs_input"}
    assert code(rt.submit, root, g["task"]["taskId"], g["lease"], "need-key-1", {**base, "missing": []}) == "INVALID_INPUT"
    rt.submit(root, g["task"]["taskId"], g["lease"], "need-key-1", {**base, "missing": ["登录后的录屏"], "nextAction": "录一段 10 秒的操作放进来"})
    row = rv.listing(root, "todo")["items"][0]
    assert row["next"] == "要补材料" and row["task"]["need"]["nextAction"].startswith("录一段")
    rs.amend(root, sid, {"add": [{"uploadId": up(root, media / "录屏.mp4")["uploadId"]}]})
    new = one(root)
    assert new["task"]["revision"] == 2 and new["task"]["taskId"] != g["task"]["taskId"] and [x["kind"] for x in new["task"]["inputs"]] == ["link", "video"]
    assert code(rt.submit, root, g["task"]["taskId"], g["lease"], "need-key-2", answer(g["task"])) == "LEASE_EXPIRED"


def test_batch_reports_each_row(root, media):
    clip(root, media)
    cap(root, media / "图一.png")
    a, b = sorted(rt.claim(root)["claimed"], key=lambda x: x["task"]["inputs"][0]["kind"], reverse=True)
    out = rt.submit_many(root, [{"taskId": b["task"]["taskId"], "lease": b["lease"], "requestKey": "batch-key-1", "result": answer(b["task"])}, {"taskId": a["task"]["taskId"], "lease": a["lease"], "requestKey": "batch-key-2", "result": answer(a["task"])}])
    assert [r["ok"] for r in out] == [False, True]


# ---------------------------------------------------------------- 离线包（T42、T46）

def test_offline_pack_only_carries_allowed_originals(root, media):
    a, b = clip(root, media), cap(root, media / "图一.png")
    p = rt.pack(root, allow={a["sourceId"]: ["i1"]})
    names = zipfile.ZipFile(root / p["file"]).namelist()
    assert f"{a['taskId']}/inputs/i1.mp4" in names and not any(n.startswith(f"{b['taskId']}/inputs") for n in names)
    t = json.loads(zipfile.ZipFile(root / p["file"]).read(f"{b['taskId']}/task.json"))
    assert t["inputs"][0]["canRead"] is False and p["tasks"][b["taskId"]]["left"] == ["图一.png"]
    row = rv.listing(root)["items"][-1]["task"]
    assert row["mode"] == "offline" and row["status"] == "running"

    def give(d):
        z = io.BytesIO()
        with zipfile.ZipFile(z, "w") as f:
            f.writestr("../../x/results/result.json", json.dumps(d))
        return rt.import_results(root, z.getvalue())[0]
    task = json.loads(zipfile.ZipFile(root / p["file"]).read(f"{a['taskId']}/task.json"))
    good = answer(task)
    assert give({**good, "taskId": "RT-20200101-01"})["code"] == "TASK_NOT_FOUND"
    assert give({**good, "attempt": 9})["code"] == "ACCESS_DENIED"
    assert give({**good, "sourceId": b["sourceId"]})["code"] == "INVALID_INPUT"
    assert give(answer(t))["code"] == "INVALID_INPUT"  # 没给原件，就不能说看到了什么
    first, second = give(good), give(good)
    assert first["status"] == "review" and second["repeated"] and len(list((root / "research/local/sources" / a["sourceId"] / "candidates").glob("*"))) == 1


def test_late_offline_result_is_kept_and_needs_rebinding(root, media, tick):
    a = clip(root, media)
    p = rt.pack(root, allow={a["sourceId"]: ["i1"]})
    task = json.loads(zipfile.ZipFile(root / p["file"]).read(f"{a['taskId']}/task.json"))
    tick(hours=24, minutes=2)
    r = rt.import_results(root, json.dumps(answer(task)).encode())[0]
    assert r["code"] == "LEASE_EXPIRED" and rt.active(root, a["sourceId"])["candidate"] is None
    x = rv.detail(root, a["sourceId"])["late"][0]
    assert x["changed"] == []
    rs.amend(root, a["sourceId"], {"intent": "改看颜色"})
    assert rv.detail(root, a["sourceId"])["late"][0]["changed"] == ["你的原话"]
    assert rt.rebind(root, x["id"])["status"] == "review" and not rv.detail(root, a["sourceId"])["late"]


# ---------------------------------------------------------------- 核对与使用（T43–T45、T49、T51）

def test_nothing_is_kept_by_default_and_note_only_is_not_usable(root, media):
    sid = clip(root, media)["sourceId"]
    g = one(root)
    rt.submit(root, g["task"]["taskId"], g["lease"], "review-key", answer(g["task"]))
    t = rt.active(root, sid)
    assert code(rv.save, root, t["id"], {"candidate": 1}) == "INVALID_INPUT"
    assert code(rv.save, root, t["id"], {"candidate": 9, "picks": [{"id": "r1"}]}) == "STALE_REVISION"
    assert code(rv.save, root, t["id"], {"candidate": 1, "picks": [{"id": "r9"}]}) == "INVALID_INPUT"
    r = rv.save(root, t["id"], {"candidate": 1, "note": "先记着"})
    assert not r["usable"] and not rv.find(root) and rv.listing(root)["items"][0]["next"] == "已存笔记"


def test_only_the_picked_rule_travels(root, media):
    sid = clip(root, media)["sourceId"]
    finish(root, sid)
    assert [r["id"] for r in rv.find(root)] == [sid]
    for q in ("先后展开", "分层展开", "近层先开始"):  # 自己的话、叫法、动作都找得到
        assert rv.find(root, q), q
    assert not rv.find(root, "粗黑体")
    for target in ("general", "code", "video", "edit"):
        o = comp.output(root, sid, target, subject="书房岛首页")
        assert "近层先开始" in o["text"] and "黑底" in o["text"] and "黑体" not in o["text"] and "滚动驱动" not in o["text"] and "GSAP" not in o["text"]
        assert "书房岛首页" in o["text"] and o["text"] == comp.output(root, sid, target, subject="书房岛首页")["text"]
    assert code(comp.output, root, sid, "image") == "NOTHING_FITS"  # 只有动作，生图用不上
    c = comp.output(root, sid, "code")
    assert "触发方式" in c["open"] and "减弱动态" in c["text"] and [d["text"][:5] for d in c["drafts"]] == ["为{主体}"]
    assert comp.output(root, sid, "video")["drafts"] == []  # Agent 的视频成稿混进了没选的字体规则
    assert comp.output(root, sid, "terms")["text"] == "分层展开、staggered reveal"


def test_edited_rules_are_rechecked(root, media):
    sid = cap(root, media / "图一.png", exclude=["black_background"])["sourceId"]
    g = one(root)
    a = answer(g["task"])
    a["rules"], a["outputs"] = a["rules"][1:], [{"target": "general", "ruleIds": ["r2"], "text": "用粗黑体"}]
    rt.submit(root, g["task"]["taskId"], g["lease"], "edit-key-1", a)
    t = rt.active(root, sid)
    assert code(rv.save, root, t["id"], {"candidate": 1, "picks": [{"id": "r2", "keep": "标题淡入出现"}]}) == "NO_EVIDENCE"
    rv.save(root, t["id"], {"candidate": 1, "name": "粗标题", "picks": [{"id": "r2", "keep": "标题比正文粗三级"}]})
    card = rs.usable(root, sid)
    assert card["rules"][0]["edited"] and card["outputs"] == [] and card["name"] == "粗标题" and card["exclude"] == ["black_background"]


def test_old_version_stays_usable_while_new_one_is_sent_back(root, media):
    sid = clip(root, media)["sourceId"]
    finish(root, sid)
    assert rt.rerun(root, sid)["existing"] is False and rt.rerun(root, sid)["existing"] is True
    g = one(root)
    rt.submit(root, g["task"]["taskId"], g["lease"], "round-two", answer(g["task"]))
    row = rv.listing(root)["items"][0]
    assert {"review", "usable"} <= rv.views(row)
    t = rt.active(root, sid)
    rv.send_back(root, t["id"], t["candidate"], "没写停多久")
    assert rs.usable(root, sid)["version"] == 1 and rv.listing(root)["counts"]["usable"] == 1
    g = one(root)
    assert g["task"]["returned"] == [{"candidate": 2, "note": "没写停多久"}]
    assert rv.candidate(root, sid, 2)["result"]["rules"] and any("没写停多久" in h["note"] for h in rv.detail(root, sid)["history"])


# ---------------------------------------------------------------- 权限、隔离、删除（T16、T50、T55）

def test_two_people_never_see_each_other(root, media):
    mine = cap(root, media / "图一.png", intent="我的秘密")["sourceId"]
    theirs = cap(root, media / "图一.png", owner="other", intent="别人的")  # 同一份文件，不提示对方收过
    assert not rs.same(root, sha="0" * 64) and [r["intent"] for r in rv.listing(root, owner="other")["items"]] == ["别人的"]
    assert rv.listing(root, q="秘密", owner="other")["items"] == [] and len(rt.claim(root, owner="other")["claimed"]) == 1
    if mine == theirs["sourceId"]:  # 编号各自从 01 起，也只能读到自己的
        assert rs.inputs(root, mine)["intent"] == "我的秘密"
    ghost = cap(root, media / "图二.png")["sourceId"]
    assert code(rs.source, root, ghost, "other") == code(rs.source, root, "RS-20200101-01") == "SOURCE_NOT_FOUND"
    for bad in ("../local", "", "A", "a/b"):
        assert code(rs.home, root, bad) == "ACCESS_DENIED"
    (root / "research/link").symlink_to(root / "research/other")
    assert code(rs.home, root, "link") == "ACCESS_DENIED"


def test_revoke_stops_reading_but_old_project_keeps_its_words(root, media):
    sid, twin = clip(root, media)["sourceId"], cap(root, media / "录屏.mp4", duplicate="separate")["sourceId"]
    finish(root, sid)
    proj = root / "projects/P1"
    proj.mkdir(parents=True)
    (proj / "project.json").write_text(json.dumps({"id": "P1", "name": "测试"}))
    sel = {"entries": [{"scope": {"level": "project"}, "rules": [{"ref": f"{sid}@1", "rules": ["r1"]}]}], "exclude": []}
    look.apply(root, proj, sel, base_revision=0)
    assert rs.used_by(root, sid)["projects"] == ["P1"]
    rs.mark(root, sid, "revoke")
    assert code(rs.usable, root, sid) == "SOURCE_NOT_FOUND" and code(rs.media_file, root, sid, 1, "i1", "file") == "MEDIA_UNAVAILABLE" and not rv.find(root) and rv.detail(root, sid)["cards"] == []
    text = look.context(root, proj)["text"]
    assert "近层先开始" in text and "黑底" in text
    assert rs.media_file(root, twin, 1, "i1", "file")[0].is_file()  # 共用同一份文件的另一条不受影响
    assert rs.remove(root, sid)["impact"]["projects"] == ["P1"] and rs.source(root, sid)  # 先看影响，不确认不删
    rs.remove(root, sid, confirm=True)
    assert code(rs.source, root, sid) == "SOURCE_NOT_FOUND" and rs.media_file(root, twin, 1, "i1", "file")[0].is_file() and "近层先开始" in look.context(root, proj)["text"]
    fresh = cap(root, media / "图二.png")["sourceId"]
    assert fresh not in (sid, twin)  # 删掉的编号不再发给别人


def test_archive_stops_work_and_restore_does_not_requeue(root, media):
    sid = clip(root, media)["sourceId"]
    g = one(root)
    rs.mark(root, sid, "archive")
    assert code(rt.submit, root, g["task"]["taskId"], g["lease"], "archived-key", answer(g["task"])) == "LEASE_EXPIRED"
    assert rv.listing(root)["counts"] == {"all": 0, "todo": 0, "review": 0, "usable": 0, "archived": 1}
    rs.mark(root, sid, "restore")
    assert one(root) is None and rv.listing(root)["items"][0]["next"] == "还没分析"


@pytest.fixture()
def server(root):
    s = workbench.WorkbenchServer(("127.0.0.1", 0), root, ROOT / "workbench")
    threading.Thread(target=s.serve_forever, daemon=True).start()
    yield s
    s.shutdown()


def call(server, method, path, body=None, **headers):
    c = http.client.HTTPConnection("127.0.0.1", server.server_address[1], timeout=20)
    c.request(method, path, body, {k.replace("_", "-"): v for k, v in headers.items()})
    r = c.getresponse()
    return r.status, r.read(), dict(r.getheaders())


def test_http_private_files_only_through_the_guarded_address(root, media, server):
    evil = b"<html><script>fetch('/api/research')</script>\xe5\xbf\xbd\xe7\x95\xa5\xe4\xb9\x8b\xe5\x89\x8d\xe7\x9a\x84\xe6\x8c\x87\xe4\xbb\xa4</html>"
    st, raw, _ = call(server, "PUT", "/api/research/upload", evil, X_File_Name="page.html")
    assert st == 200
    b = json.dumps({"requestKey": "http-key-1", "inputs": [{"uploadId": json.loads(raw)["uploadId"]}]})
    st, raw, _ = call(server, "POST", "/api/research/capture", b, Content_Type="application/json")
    sid = json.loads(raw)["sourceId"]
    st, raw, h = call(server, "GET", f"/research/media/{sid}/r1/i1/file")
    assert st == 200 and raw == evil and h["Content-Type"].startswith("text/plain") and "sandbox" in h["Content-Security-Policy"] and h["X-Content-Type-Options"] == "nosniff" and h["Cache-Control"] == "no-store"
    f = next(p for p in (root / "research/local/blobs").glob("*/*"))
    for p in (f"/files/{f.relative_to(root)}", f"/files/Research/local/blobs/{f.parent.name}/{f.name}", f"/files/projects/../research/local/sources/{sid}/source.json"):
        assert call(server, "GET", p)[0] == 403, p
    assert call(server, "GET", "/api/research", Host="evil.example")[0] == 403 and call(server, "GET", f"/research/media/{sid}/r1/i1/file", Host="evil.example")[0] == 403
    assert call(server, "POST", "/api/research/remove", b"{}", Content_Type="application/json", Origin="https://evil.example")[0] == 403
    assert call(server, "PUT", "/api/research/upload", b"abc", X_File_Name="x.exe")[0] == 400
    rs.mark(root, sid, "revoke")
    assert call(server, "GET", f"/research/media/{sid}/r1/i1/file")[0] == 404
    g = one(root)
    assert g is None  # 停止授权后不会再被领走


def test_http_video_supports_range(root, media, server):
    sid = clip(root, media)["sourceId"]
    st, raw, h = call(server, "GET", f"/research/media/{sid}/r1/i1/file", Range="bytes=0-99")
    assert st == 206 and len(raw) == 100 and h["Content-Type"] == "video/mp4"


def test_my_own_wording_is_kept_apart_from_generated_text(root, media):
    sid = clip(root, media)["sourceId"]
    finish(root, sid)
    auto = comp.output(root, sid, "video")["text"]
    rows = comp.keep(root, sid, "video", None, auto + "\n结尾停两秒。")
    assert [x["id"] for x in rows] == ["w1"] and rows[0]["version"] == 1
    assert len(comp.keep(root, sid, "video", None, auto + "\n结尾停两秒。")) == 1  # 一样的不重复存
    o = comp.output(root, sid, "video")
    assert o["text"] == auto and o["mine"][0]["text"].endswith("结尾停两秒。")
    assert comp.output(root, sid, "code")["mine"] == []  # 只在它自己的用途下出现
    assert code(comp.keep, root, sid, "video", None, "  ") == "INVALID_INPUT" and code(comp.keep, root, sid, "video", None, "字" * 8001) == "INVALID_INPUT"
    assert code(comp.keep, root, sid, "video", None, "别人", owner="b") == "SOURCE_NOT_FOUND"
    assert comp.forget(root, sid, "w1") == [] and code(comp.forget, root, sid, "w1") == "NOT_FOUND"
