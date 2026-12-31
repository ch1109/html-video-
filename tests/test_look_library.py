"""S30：风格与动效库的数据、解析、推荐、接入。全部在临时工作区里跑，不碰真实资产与作品。"""
from __future__ import annotations

import json
import shutil
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest

from tools import brief, look_api, look_library as lib, look_recommend as rec, look_resolve as look, look_review, look_samples, ops_registry as reg, tasks

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture()
def root(tmp_path):
    shutil.copytree(ROOT / "library/source", tmp_path / "library/source")
    shutil.copytree(ROOT / "library/samples", tmp_path / "library/samples", ignore=shutil.ignore_patterns("*.webm", "*.jpg", "*.webp", "*.ogg"))
    for f in ("facets.txt", "tests.json"):
        if (ROOT / "library" / f).exists():
            shutil.copy(ROOT / "library" / f, tmp_path / "library" / f)
    (tmp_path / "library/recipes").mkdir()
    for aid, spec in json.loads((ROOT / "library/specs.json").read_text("utf-8")).items():
        lib.save(tmp_path, aid, {"spec": spec}, base_revision=1, by="agent", basis="ai")
    return tmp_path


@pytest.fixture()
def project(root):
    p = root / "projects/P-LOOK"
    (p / "plan").mkdir(parents=True)
    (p / "inputs").mkdir()
    (p / "inputs/script.txt").write_text("第三条 本法所称数据，是指任何以电子或者其他方式对信息的记录。", "utf-8")
    (p / "project.json").write_text(json.dumps({"projectId": "P-LOOK", "title": "测试", "status": "planned", "delivery": {"width": 1920, "height": 1080, "fps": 30}}), "utf-8")
    shot = lambda i, a, b: {"shotId": f"SH{i}", "startFrame": a, "endFrameExclusive": b, "scriptText": f"第{i}句"}
    (p / "plan/storyboard.json").write_text(json.dumps({"fps": 30, "scenes": [
        {"sceneId": "SC01", "shots": [shot(1, 0, 60), shot(2, 60, 150)]}, {"sceneId": "SC02", "shots": [shot(3, 150, 300)]}]}), "utf-8")
    return p


R = lambda a, b: {"level": "range", "start": a, "end": b}


# ---------------------------------------------------------------- 资料与版本

def test_baseline_complete_and_unbound_styles_stay_unbound(root):
    a = lib.load_all(root)
    assert [sum(x["kind"] == k for x in a.values()) for k in ("style", "effect", "tech")] == [239, 60, 70]
    raw = json.loads(lib.source_file(root).read_text("utf-8"))
    assert lib.check_source(raw)["problems"] == []
    for s in raw["styles"]:
        assert {k: a[s["id"]][k] for k in s if k != "revision"} == {k: v for k, v in s.items() if k != "revision"}
    assert not any(a[f"S{i:03}"].get("effects") for i in range(1, 180))


def test_reimport_is_idempotent_and_upstream_change_keeps_user_edit(root, tmp_path):
    src = lib.source_file(root)
    assert lib.import_source(root, src)["changed"] is False
    lib.save(root, "S203", {"visual": "我改过的描述"}, base_revision=2)
    data = json.loads(src.read_text("utf-8"))
    next(s for s in data["styles"] if s["id"] == "S203")["visual"] = "上游新描述"
    new = tmp_path / "new.json"
    new.write_text(json.dumps(data, ensure_ascii=False), "utf-8")
    rep = lib.import_source(root, new)
    assert rep["conflicts"] == [{"id": "S203", "field": "visual", "source": "上游新描述", "kept": "我改过的描述"}]
    assert lib.get(root, "S203")["visual"] == "我改过的描述"


def test_new_ids_continue_and_never_collide_under_concurrency(root):
    with ThreadPoolExecutor(8) as ex:
        ids = list(ex.map(lambda i: lib.quick_add(root, f"灵感{i}，斜切纸片")["id"], range(12)))
    assert sorted(ids) == [f"S{i}" for i in range(240, 252)]
    assert lib.quick_add(root, "字块翻滚落位", kind="effect")["id"] == "E061"


def test_concurrent_edit_conflicts_and_restore_keeps_history(root):
    bar, out = threading.Barrier(2), []

    def edit(text):
        bar.wait()
        try:
            out.append(lib.save(root, "S010", {"use": text}, base_revision=1)["revision"])
        except lib.LookError as e:
            out.append(e.code)
    ts = [threading.Thread(target=edit, args=(t,)) for t in "ab"]
    [t.start() for t in ts], [t.join() for t in ts]
    assert sorted(map(str, out)) == ["2", "REVISION_CONFLICT"]
    old = lib.get(root, "S010", 1)["use"]
    assert lib.restore(root, "S010", 1, base_revision=2)["use"] == old
    assert len(lib.revisions(root, "S010")) == 2 and lib.get(root, "S010", 2)["use"] in "ab"


def test_ai_proposal_needs_user_and_does_not_overwrite(root):
    p = lib.propose(root, "S010", {"visual": "拆解结果"}, reason="看样片得出")
    assert lib.get(root, "S010")["revision"] == 1
    lib.save(root, "S010", {"visual": "用户自己写的"}, base_revision=1)
    with pytest.raises(lib.LookError, match="又改过"):
        lib.decide(root, p["id"], True)
    assert lib.decide(root, p["id"], False)["status"] == "declined"


def test_bad_input_is_rejected(root):
    for patch, code in (({"nope": "x"}, "INVALID_FIELD"), ({"links": ["javascript:alert(1)"]}, "INVALID_FIELD"), ({"effects": ["E999"]}, "DANGLING_REF")):
        with pytest.raises(lib.LookError) as e:
            lib.save(root, "S010", patch, base_revision=1)
        assert e.value.code == code
    with pytest.raises(lib.LookError):
        lib.get(root, "../../etc")
    rep = lib.bulk_add(root, ["雨夜玻璃字", {"name": "无描述"}, "雨夜玻璃字"])
    assert [len(rep[k]) for k in ("added", "failed", "skipped")] == [1, 1, 1]


# ---------------------------------------------------------------- 解析

def test_priority_lock_over_range_over_shot_over_scene_over_project(root, project):
    sel = {"entries": [
        {"style": "S203"},
        {"borrow": [{"asset": "S002", "dims": ["layout"]}], "scope": {"level": "scene", "sceneId": "SC01"}},
        {"borrow": [{"asset": "S180", "dims": ["layout"]}], "scope": {"level": "shot", "shotId": "SH2"}},
        {"borrow": [{"asset": "S184", "dims": ["layout"]}], "scope": R(90, 120)}]}
    at = lambda res, f: next(s for s in res["segments"] if s["start"] <= f < s["end"])["dims"]["layout"]["asset"].split("@")[0]
    res = look.resolve(root, project, sel)
    assert [at(res, f) for f in (10, 70, 100, 200)] == ["S002", "S180", "S184", "S203"]
    res = look.resolve(root, project, {**sel, "locks": [{"dim": "layout", "asset": "S002"}]})
    assert {at(res, f) for f in (10, 70, 100, 200)} == {"S002"}


def test_borrow_beats_main_and_other_dims_do_not_leak(root, project):
    res = look.resolve(root, project, {"entries": [{"style": "S203", "borrow": [{"asset": "S002", "dims": ["layout", "type"]}]}]})
    dims = res["segments"][0]["dims"]
    assert {d for d, r in dims.items() if r["asset"].startswith("S002")} == {"layout", "type"} and not res["blocked"]


def test_same_level_conflict_blocks_and_names_both(root, project):
    sel = {"entries": [{"style": "S203"}, {"style": "S002"}]}
    res = look.resolve(root, project, sel)
    assert res["blocked"] and "证据放映机" in res["conflicts"][0]["message"] and "瑞士" in res["conflicts"][0]["message"]
    with pytest.raises(lib.LookError) as e:
        look.apply(root, project, sel, base_revision=0)
    assert e.value.code == "LOOK_CONFLICT" and not look.history(project)


def test_effect_conflicts(root, project):
    codes = lambda sel: {c["code"] for c in look.resolve(root, project, sel)["conflicts"]}
    assert "EFFECT_LOCKED" in codes({"entries": [{"effect": "E024", "scope": R(60, 150)}], "locks": [{"dim": "motion"}]})
    assert "EFFECT_SHORT" in codes({"entries": [{"effect": "E024", "scope": R(60, 90)}]})
    with pytest.raises(lib.LookError):
        look.resolve(root, project, {"entries": [{"effect": "E024", "scope": R(60, 999)}]})


def test_range_effect_leaves_other_segments_identical(root, project):
    a = look.resolve(root, project, {"entries": [{"style": "S203"}]})
    b = look.resolve(root, project, {"entries": [{"style": "S203"}, {"effect": "E024", "scope": R(60, 120)}]})
    assert [(s["start"], s["end"]) for s in b["segments"]] == [(0, 60), (60, 120), (120, 300)]
    assert all(s["dims"] == a["segments"][0]["dims"] for s in b["segments"]) and [bool(s["effect"]) for s in b["segments"]] == [False, True, False]


def test_pinned_revision_survives_library_update(root, project):
    look.apply(root, project, {"entries": [{"style": "S203"}]}, base_revision=0)
    before = look.context(root, project)
    lib.save(root, "S203", {"visual": "后来改的描述"}, base_revision=2)
    assert look.context(root, project)["sha"] == before["sha"] and "后来改的描述" not in look.context(root, project)["text"]


def test_undo_redo_branch_and_conflict(root, project):
    s = look.apply(root, project, {"entries": [{"style": "S203"}]}, base_revision=0)
    s = look.apply(root, project, {"entries": [{"style": "S002"}]}, base_revision=s["revision"])
    s = look.step(root, project, "undo", base_revision=2)
    assert s["revision"] == 1 and s["canRedo"]
    assert look.step(root, project, "redo", base_revision=1)["revision"] == 2
    look.step(root, project, "undo", base_revision=2)
    s = look.apply(root, project, {"entries": [{"style": "S184"}]}, base_revision=1)
    assert s["revision"] == 3 and not s["canRedo"] and len(s["history"]) == 3
    with pytest.raises(lib.LookError) as e:
        look.apply(root, project, {"entries": [{"style": "S203"}]}, base_revision=1)
    assert e.value.status == 409


# ---------------------------------------------------------------- 上下文与接入

def test_context_has_everything_and_only_used_assets(root, project):
    ctx = look.context(root, project, {"entries": [{"style": "S203"}, {"effect": "E024", "scope": R(60, 120)}], "locks": [{"dim": "audio"}]})
    t = ctx["text"]
    for must in ("## 1.", "## 8.", "第 60–120 帧", "锁定音轨", "字符逐字核对", "本法所称数据", "AI 推断"):
        assert must in t
    assert "S002" not in t and "S180" not in t


def test_external_context_is_standalone(root, project):
    t = look.context(root, project, {"entries": [{"style": "S203", "effect": "E024"}]}, external=True)["text"]
    prose = t.split("## 9.")[0]
    assert "/Users/" not in t and "library/" not in t and "S203" not in prose and "E024" not in prose and "look." not in prose
    assert "```js" in t and "证据放映机" in prose


def test_ack_only_accepts_current_context(root, project):
    look.apply(root, project, {"entries": [{"style": "S203"}]}, base_revision=0)
    sha = look.context(root, project)["sha"]
    look.apply(root, project, {"entries": [{"style": "S002"}]}, base_revision=1)
    with pytest.raises(lib.LookError) as e:
        look.ack(root, project, sha, "准备用")
    assert e.value.code == "CONTEXT_STALE" and look.export_stamp(project)["acknowledged"] is False
    look.ack(root, project, look.context(root, project)["sha"], "先搭网格再放字")
    assert look.export_stamp(project)["acknowledged"] is True


@pytest.mark.parametrize("focus", ["sketch", "revise", "full"])
def test_brief_carries_full_look_even_when_tight(root, project, focus, monkeypatch):
    look.apply(root, project, {"entries": [{"style": "S203"}]}, base_revision=0)
    monkeypatch.setattr(brief, "sec_project", lambda *_: ["## 项目现状", "来源", "x" * 50])
    for d in ("system/registry", "styles"):
        (root / d).mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(brief, "SECTIONS", [("taste", None)])
    monkeypatch.setattr(brief, "sec_taste", lambda *_: ["## 审美", "来源", "y" * 3000])
    text = brief.build(root, project_id="P-LOOK", focus=focus, max_chars=2000)["text"]
    assert look.context(root, project)["text"] in text


def test_task_carries_look_into_project(root):
    ctx = reg.Ctx(root=root, caller="test")
    t = reg.call("task.create", {"brief": "数据安全法第三条解读", "aspect": "16:9", "voice": "none", "look": {"entries": [{"style": "S203", "effect": "E024"}]}}, ctx)["result"]
    reg.call("task.claim", {"taskId": t["id"]}, ctx)
    got = reg.call("look.context", {"projectId": f"P-{t['id']}"}, ctx)["result"]
    assert "证据放映机" in got["text"] and "数据安全法第三条解读" in got["text"]
    with pytest.raises(tasks.TaskError):
        tasks.create(root, {"brief": "x", "look": {"entries": [{"style": "S203"}, {"style": "S002"}]}}, by="user", source="workbench")


def test_agent_cannot_edit_or_judge(root):
    for op in ("library.edit", "look.answer"):
        with pytest.raises(reg.OpError) as e:
            reg.call(op, {}, reg.Ctx(root=root, caller="test"))
        assert e.value.code == "HUMAN_ONLY"


def test_install_copies_module_and_evidence_needs_ack(root, project):
    out = look.install(root, project, "E024")
    assert all((project / f).is_file() for f in out["files"])
    look.apply(root, project, {"entries": [{"style": "S203"}]}, base_revision=0)
    look.note_export(project, "v001")
    assert lib.evidence(root, "S203") == []
    look.ack(root, project, look.context(root, project)["sha"], "照做")
    look.note_export(project, "v001")
    assert lib.states(root, lib.get(root, "S203"))["agent"] is True
    f = root / "library/samples/S203/sample.js"
    f.write_text(f.read_text("utf-8") + "\n// 改动", "utf-8")
    assert lib.states(root, lib.get(root, "S203"))["agent"] is False  # 样片代码变了，旧证据失效


def test_locked_copy_change_is_reported(root, project):
    look.apply(root, project, {"entries": [{"effect": "E024", "scope": R(0, 90)}], "locks": [{"dim": "copy"}, {"dim": "duration"}]}, base_revision=0)
    cfg = json.loads((project / "project.json").read_text("utf-8"))
    cfg["exports"] = [{"version": "v001", "path": "exports/a.mp4", "look": look.export_stamp(project)}]
    (project / "project.json").write_text(json.dumps(cfg), "utf-8")
    (project / "inputs/script.txt").write_text("改了字", "utf-8")
    rows = {r["name"]: r["result"] for r in look_review.evaluate(root, project)["rules"]}
    assert rows["锁定文案"] == "fail" and rows["锁定时长"] == "pass" and rows["Agent 读过要求"] == "fail"
    with pytest.raises(lib.LookError):
        look_review.answer(root, project, {"verdict": "off", "question": "是否抢戏"})


def test_recipe_drops_project_scope(root, project):
    r = look.save_recipe(root, "条文解读", {"entries": [{"style": "S203"}, {"borrow": [{"asset": "S002", "dims": ["layout"]}], "scope": R(0, 60)}, {"effect": "E024", "scope": R(60, 150)}]})
    e = r["selection"]["entries"]
    assert len(e) == 1 and "scope" not in e[0] and e[0]["effect"].startswith("E024") and e[0]["borrow"][0]["dims"] == ["layout"]
    assert look.save_recipe(root, "条文解读", r["selection"], recipe_id=r["id"])["revision"] == 2


# ---------------------------------------------------------------- 推荐与样片

def test_facets_cover_every_style(root):
    f = rec.facets(root)
    assert set(f) == {i for i, a in lib.load_all(root).items() if a["kind"] == "style"}
    assert all(set(x["moods"]) <= set(rec.MOODS) and set(x["contents"]) <= set(rec.CONTENTS) for x in f.values())


def test_policy_request_respects_negations(root):
    out = rec.recommend(root, "我想做一条高级、年轻、有杂志感的政策解读视频，保留原文出处，避免传统企业宣传片的沉闷感，不要翻页动效。")
    ids = [i["id"] for i in out["items"]]
    assert ids[0] == "S203" and len(ids) == 3 and not {"S060", "S072", "S080", "S232"} & set(ids)
    assert "翻页" in out["intent"]["avoid"] and "年轻" in out["intent"]["moods"]
    assert all(i["why"] and i["difference"] and i["costNote"] for i in out["items"])


def test_negation_scope_and_unknown(root):
    assert "三维" in rec.parse("温暖一点，不要三维")["avoid"] and "温暖" in rec.parse("温暖一点，不要三维")["moods"]
    stripped = rec.NEGATION.sub(" ", "不要鸡汤的科普")
    assert "科普" in stripped and "鸡汤" not in stripped
    assert rec.recommend(root, "qwerty")["items"] == []
    with pytest.raises(lib.LookError):
        rec.recommend(root, intent={"moods": ["不存在"]})


def test_search_by_id_tech_and_style(root):
    assert rec.search(root, "s203")[0]["id"] == "S203"
    assert {"S222", "E043"} <= {r["id"] for r in rec.search(root, tech="Matter.js")}
    d = look_api.detail(root, "E024")
    assert [x["id"] for x in d["related"]["example"]] == ["S203"]


def test_stage_escapes_text_and_rejects_bad_params(root):
    page = look_samples.html(root, "S203", params={"quote": "</script><script>alert(1)</script>"})
    assert "<script>alert(1)" not in page
    for bad in ({"nope": 1}, {"layout": "x"}, {"quote": "字" * 500}):
        with pytest.raises(lib.LookError):
            look_samples.html(root, "S203", params=bad)



def test_palette_check_accepts_dimmed_palette_but_not_foreign_color(tmp_path):
    """压暗后的纸色仍算同一套色；换成别的颜色就不算。"""
    import subprocess
    from tools import look_review
    colors = ["#EFE8D8", "#17252A", "#F2BF3A"]
    for name, color, low, high in (("dim", "0xA5A698", 0.99, 1), ("foreign", "0xC02090", 0, 0.01)):
        f = tmp_path / f"{name}.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", f"color={color}:s=128x128:d=1", "-pix_fmt", "yuv420p", str(f)], check=True)
        assert low <= look_review._palette_share(f, colors, 0, 1) <= high


def test_shared_copy_never_keeps_example_numbers():
    """换上没有数字的测试内容时，样片自带的示例金额要归零。"""
    from tools import look_samples
    m = {"params": [{"key": "start", "type": "number", "role": "start", "min": 0, "max": 9999, "default": 1000},
                    {"key": "total", "type": "number", "role": "total", "min": 4, "max": 12, "default": 10},
                    {"key": "size", "type": "number", "min": 0, "max": 9, "default": 5}]}
    assert look_samples.test_params(ROOT, m, {"text": {}}) == {"start": 0, "total": 4}
    assert look_samples.test_params(ROOT, m, {"text": {"start": 12000, "total": 8}}) == {"start": 9999, "total": 8}


def test_recommend_understands_everyday_wording():
    from tools import look_recommend
    for q in ("解释月食怎么发生，给小学生", "合同条款里的坑，提醒老板"):
        assert look_recommend.recommend(ROOT, q)["items"], q


def test_recommend_by_feeling_or_picture_alone():
    from tools import look_recommend as r
    assert all("治愈" in " ".join(i["why"]) for i in r.recommend(ROOT, "治愈的短片")["items"]) and r.recommend(ROOT, "治愈的短片")["items"]
    d = r.recommend(ROOT, "想做一个讲星空和海洋的安静短片，不要霓虹")
    assert d["intent"]["subjects"] == ["星空", "海洋"] and len(d["items"]) == 3
    assert any("星空" in w or "海洋" in w for i in d["items"] for w in i["why"])
    no = r.parse("安静的风景，不要下雪")
    assert "雪" in no["avoidSubjects"] and "雪" not in no["subjects"]
    assert r.parse("上海的活动海报")["subjects"] == []
    first = {q: r.recommend(ROOT, q)["items"][0]["name"] for q in ("圣诞祝福", "热血的体育比赛")}
    assert "圣诞" in first["圣诞祝福"] and "体育" in first["热血的体育比赛"]
    assert "怀旧" not in r.parse("合同条款里的坑，提醒老板")["moods"]
    assert "像素" in r.recommend(ROOT, "像素风的故事，不要漫画")["items"][0]["name"]
    assert r.recommend(ROOT, intent={"subjects": ["海洋"]})["items"]
    assert "再补一句" in r.recommend(ROOT, "不要霓虹")["message"]


# ---------------------------------------------------------------- 效果示意

def test_every_style_and_effect_has_something_to_watch():
    idx, smp, every = lib.sketch_index(ROOT), lib.samples(ROOT), lib.load_all(ROOT)
    base = {i: a for i, a in every.items() if a.get("origin") and a["kind"] in ("style", "effect")}
    assert [i for i, a in base.items() if i not in smp and not lib.sketch(ROOT, a, idx, smp)] == []
    assert [i for i in idx if not all((ROOT / f"library/sketches/media/{i}.{x}").is_file() for x in ("webm", "jpg"))] == []
    assert not set(idx) & set(smp)


def test_sketch_never_counts_as_a_full_sample():
    idx, smp, every = lib.sketch_index(ROOT), lib.samples(ROOT), lib.load_all(ROOT)
    assert not set(look_api.catalog(ROOT, {})["sketches"]) & set(smp)
    s = lib.states(ROOT, every["S001"], smp, idx)
    assert s["sketched"] and not s["previewable"] and not s["copyable"] and not s["exported"]
    full = next(iter(i for i in smp if every[i]["kind"] == "style"))
    assert not lib.states(ROOT, every[full], smp, idx)["sketched"]


def test_effect_without_own_sketch_borrows_its_example_style():
    idx, smp, every = lib.sketch_index(ROOT), lib.samples(ROOT), lib.load_all(ROOT)
    e = next(a for a in every.values() if a["kind"] == "effect" and a["id"] not in smp and a.get("exampleStyle") in idx)
    assert lib.sketch(ROOT, e, idx, smp)["from"] == e["exampleStyle"]
    assert lib.sketch(ROOT, {**e, "exampleStyle": "S999"}, idx, smp) is None


# ---------------------------------------------------------------- 技术示例

def test_every_technology_has_five_distinct_examples_with_prompts():
    data = lib.read_json(ROOT / "library/techdemos/demos.json")
    every, demos = lib.load_all(ROOT), data["demos"]
    base = {i for i, a in every.items() if a["kind"] == "tech" and a.get("origin")}
    assert set(data["techs"]) == base == {d["tech"] for d in demos}
    assert all(sum(d["tech"] == t for d in demos) >= 5 for t in base)
    for key in ("id", "name", "prompt"):
        assert len({d[key] for d in demos}) == len(demos)
    assert all(d["id"].startswith(d["tech"] + "-") and d["basis"] in ("real", "asset", "simulated") for d in demos)


def test_rendered_tech_examples_have_files_and_pending_ones_say_so():
    idx, every = lib.tech_index(ROOT), lib.load_all(ROOT)
    rows = {d["id"]: d for a in every.values() for d in lib.tech_demos(ROOT, a)}
    assert idx and set(idx) <= set(rows)
    for i, d in rows.items():
        assert bool(d["loop"]) == (i in idx) == bool(d["poster"])
        assert d["prompt"].startswith("用 ") and d["text"] in d["prompt"]
    assert [i for i in idx if not all((ROOT / f"library/techdemos/media/{i}.{x}").is_file() for x in ("webm", "jpg"))] == []


def test_tech_example_is_a_sketch_not_a_full_sample():
    every = lib.load_all(ROOT)
    done = every[next(iter(lib.tech_index(ROOT))).split("-")[0]]
    s = lib.states(ROOT, done)
    assert s["sketched"] and not s["previewable"] and not s["exported"]
    assert len(look_api.detail(ROOT, done["id"])["demos"]) >= 5
    assert look_api.detail(ROOT, "S001")["demos"] == []


def test_tech_sources_match_the_rendered_videos():
    from tools import look_tech
    src, idx = look_tech.blocks(ROOT), lib.tech_index(ROOT)
    assert {i: x["sha"] for i, x in src.items()} == {i: x["sha"] for i, x in idx.items()}
