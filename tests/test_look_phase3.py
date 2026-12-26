"""Phase 3 战线 2 后端工程提质单元测试。"""
from __future__ import annotations

import json
import shutil
import subprocess
import time
from pathlib import Path

import pytest

from tools import (
    look_intake as intake,
    look_intake_ft as ft,
    look_pages as pages,
    look_t05_fx as t05fx,
    look_views as views,
    look_works as works,
)

REPO = Path(__file__).resolve().parents[1]
T08_REAL = REPO.parent / "灵感库内容生产/任务/T08-1/交付"


@pytest.fixture
def root(tmp_path):
    """隔离写入目录，避免任何测试污染主 worktree 的 library/production。"""
    (tmp_path / "library").mkdir()
    for f in (REPO / "library").iterdir():
        dst = tmp_path / "library" / f.name
        if f.name in ("pages", "works", "media", "production"):
            shutil.copytree(f, dst, ignore=shutil.ignore_patterns("evidence"))
        else:
            dst.symlink_to(f)
    (tmp_path / "system").symlink_to(REPO / "system")
    return tmp_path


# ---------------------------------------------------------------- 1. look_views 二级证据透出

def test_views_ledger_substats_and_speed(capsys):
    t0 = time.perf_counter()
    rows = views.ledger(REPO)
    dt = time.perf_counter() - t0
    assert dt < 3.0, f"ledger 耗时 {dt:.2f}s，超过 3s 上限"
    assert all(k in rows[0] for k in ("layoutCompare", "gradeNotes", "camera", "templateMeta"))

    rc = views.main(["ledger"])
    assert rc == 0
    out = capsys.readouterr().out
    assert "其中：结构化版式对照" in out
    assert "其中：含调色观测说明" in out and "缺观测说明" in out
    assert "其中：已标机位" in out and "缺机位" in out
    assert "其中：含模板元数据" in out
    assert "live 风格样片 templateMeta：" in out


# ---------------------------------------------------------------- 2. T_TASK_RE 与 infer_kind

def test_task_re_and_infer_kind(tmp_path):
    for tid in ("T05-notes", "T12-meta", "T08-1", "P-1", "M4-2", "A01-1"):
        assert ft.T_TASK_RE.fullmatch(tid), tid

    d1 = tmp_path / "d1"
    d1.mkdir()
    (d1 / "条目.json").write_text(json.dumps({"条目": [{"编号": "N007", "gradeNotes": {"summary": "s", "checks": []}}]}, ensure_ascii=False), "utf-8")
    assert ft.infer_kind(d1, "") == "grade_notes"
    assert ft.infer_kind(tmp_path, "T05-notes") == "grade_notes"

    d2 = tmp_path / "d2"
    d2.mkdir()
    (d2 / "条目.json").write_text(json.dumps({"条目": [{"编号": "S002", "templateMeta": {"slots": []}}]}, ensure_ascii=False), "utf-8")
    assert ft.infer_kind(d2, "") == "template_meta"
    assert ft.infer_kind(tmp_path, "T12-meta") == "template_meta"

    d3 = tmp_path / "d3"
    d3.mkdir()
    (d3 / "条目.json").write_text(json.dumps({"作品": [{"片名": "x"}]}, ensure_ascii=False), "utf-8")
    assert ft.infer_kind(d3, "") == "works"
    assert ft.infer_kind(tmp_path, "T08-1") == "works"


# ---------------------------------------------------------------- 3. grade_notes 通道

def test_grade_notes_scan_import_rollback(root, tmp_path):
    # 使用独立测试 task_id，避免与主仓已真实入库的 T05-notes 冲突
    orig_notes = pages.build(root, "N007")["gradeNotes"]
    good = tmp_path / "任务/T05-notes-test/交付"
    good.mkdir(parents=True)
    (good / "完成.txt").write_text("ok", "utf-8")
    payload = {
        "任务": "T05-notes-test",
        "条目": [{
            "编号": "N007",
            "gradeNotes": {
                "summary": "测试暗部压冷、高光暖亮，轮廓清晰。",
                "checks": [
                    {"zone": "shadow", "label": "暗部", "before": "中性灰", "after": "微青冷"},
                    {"zone": "highlight", "label": "高光", "before": "发白", "after": "偏暖"},
                ],
            },
        }],
    }
    (good / "条目.json").write_text(json.dumps(payload, ensure_ascii=False), "utf-8")
    res = ft.scan(root, tmp_path, "T05-notes-test")
    assert res["kind"] == "grade_notes" and res["ok"] is True

    r1 = ft.import_grade_notes(root, good, task_id="T05-notes-test")
    assert r1[0]["done"] is True and r1[0]["same"] is False
    r2 = ft.import_grade_notes(root, good, task_id="T05-notes-test")
    assert r2[0]["done"] is True and r2[0]["same"] is True
    assert pages.build(root, "N007")["gradeNotes"]["summary"] == "测试暗部压冷、高光暖亮，轮廓清晰。"

    rb = ft.rollback(root, "T05-notes-test")
    assert rb and all(x["done"] for x in rb)
    assert pages.build(root, "N007")["gradeNotes"] == orig_notes

    # 反例：非法 zone
    payload["条目"][0]["gradeNotes"]["checks"][0]["zone"] = "sky"
    (good / "条目.json").write_text(json.dumps(payload, ensure_ascii=False), "utf-8")
    assert ft.scan_grade_notes(root, good, task_id="T05-notes-test")["ok"] is False


# ---------------------------------------------------------------- 4. template_meta 通道

def test_template_meta_scan_import_rollback_and_negatives(root, tmp_path):
    # 使用独立测试 task_id，避免与主仓已真实入库的 T12-meta 冲突
    orig_meta = pages.build(root, "S002")["templateMeta"]
    good = tmp_path / "任务/T12-meta-test/交付"
    good.mkdir(parents=True)
    (good / "完成.txt").write_text("ok", "utf-8")
    meta = {
        "slots": [{"key": "headline", "label": "主标题", "effect": "测试顶部两行大字", "example": "每千元/少一百"}],
        "locked": ["12 栏网格线与红黑白配色"],
        "deps": ["DOM 与内置字体"],
        "outputNote": "测试支持 16:9/9:16/1:1，时长 8 秒。",
    }
    (good / "条目.json").write_text(json.dumps({"任务": "T12-meta-test", "条目": [{"编号": "S002", "templateMeta": meta}]}, ensure_ascii=False), "utf-8")

    res = ft.scan(root, tmp_path, "T12-meta-test")
    assert res["kind"] == "template_meta" and res["ok"] is True

    r1 = ft.import_template_meta(root, good, task_id="T12-meta-test")
    assert r1[0]["done"] is True and r1[0]["same"] is False
    # 确保既有 layoutCompare 未被覆盖
    p = pages.build(root, "S002")
    assert p["templateMeta"]["outputNote"] == "测试支持 16:9/9:16/1:1，时长 8 秒。"
    assert p["layoutCompare"] is not None

    r2 = ft.import_template_meta(root, good, task_id="T12-meta-test")
    assert r2[0]["same"] is True

    rb = ft.rollback(root, "T12-meta-test")
    assert rb and all(x["done"] for x in rb)
    assert pages.build(root, "S002")["templateMeta"] == orig_meta

    # 反例 1：不存在的 key
    bad_key = {"slots": [{"key": "no_such_param", "label": "错", "effect": "e", "example": "x"}], "locked": [], "deps": [], "outputNote": "n"}
    (good / "条目.json").write_text(json.dumps({"任务": "T12-meta", "条目": [{"编号": "S002", "templateMeta": bad_key}]}, ensure_ascii=False), "utf-8")
    assert "不在样片 params 中" in "；".join(ft.scan_template_meta(root, good)["bad"])

    # 反例 2：重复 key
    dup_key = {"slots": [{"key": "headline", "label": "a", "effect": "e", "example": "x"}, {"key": "headline", "label": "b", "effect": "e", "example": "x"}], "locked": [], "deps": [], "outputNote": "n"}
    (good / "条目.json").write_text(json.dumps({"任务": "T12-meta", "条目": [{"编号": "S002", "templateMeta": dup_key}]}, ensure_ascii=False), "utf-8")
    assert "重复" in "；".join(ft.scan_template_meta(root, good)["bad"])

    # 反例 3：非 live 样片资产
    (good / "条目.json").write_text(json.dumps({"任务": "T12-meta", "条目": [{"编号": "N069", "templateMeta": meta}]}, ensure_ascii=False), "utf-8")
    assert "没有对应的 live 样片" in "；".join(ft.scan_template_meta(root, good)["bad"])


# ---------------------------------------------------------------- 5. works 通道（兼容真实 T08-1）

def test_works_scan_import_rollback(root, tmp_path):
    if T08_REAL.is_dir():
        res = ft.scan_works(root, T08_REAL, task_id="T08-1")
        assert res["ok"] is True, res["bad"]
        assert len(res["items"]) == 5

    # 合成最小作品包验证导入、幂等、撤回与重复截图拦截
    d = tmp_path / "任务/T08-syn/交付"
    d.mkdir(parents=True)
    (d / "完成.txt").write_text("ok", "utf-8")
    (d / "a.jpg").write_bytes(b"IMG-A-1234")
    (d / "b.jpg").write_bytes(b"IMG-B-5678")
    payload = {
        "任务": "T08-syn",
        "作品": [{
            "片名": "测试真实作品",
            "作者": "测试作者",
            "链接": "https://www.bilibili.com/video/BV1test00001/",
            "类型": ["无真人出镜"],
            "发布日期": "2026-12-01",
            "片长秒": 30,
            "怎么看的": "看过画面",
            "讲了什么": "用于单元测试的简洁说明。",
            "最值得学": "节奏利落。",
            "不足": "无",
            "用了什么工具": "没有说明",
            "热度": [{"指标": "播放", "数值": 100, "看到的日期": "2026-12-26", "在哪看到": "页面下方"}],
            "片段": [{
                "从": 1.0, "到": 5.0, "看哪里": "开场",
                "看到了什么": "黑底亮出主体轮廓。", "为什么好": "一眼锁定焦点。", "怎么做": "压暗背景。",
                "对应编号": ["N137"], "维度": ["材质光影"], "截图": ["a.jpg", "b.jpg"],
            }],
        }],
    }
    (d / "条目.json").write_text(json.dumps(payload, ensure_ascii=False), "utf-8")
    assert ft.scan(root, tmp_path, "T08-syn")["ok"] is True
    r1 = ft.import_works(root, d, task_id="T08-syn")
    assert r1[0]["done"] is True and r1[0]["same"] is False
    wid = r1[0]["id"]
    assert wid in works.load_all(root)
    assert ft.import_works(root, d, task_id="T08-syn")[0]["same"] is True

    rb = ft.rollback(root, "T08-syn")
    assert rb and all(x["done"] for x in rb)
    assert wid not in works.load_all(root)

    # 反例：重复截图
    (d / "b.jpg").write_bytes(b"IMG-A-1234")
    bad = ft.scan_works(root, d, task_id="T08-syn")
    assert bad["ok"] is False and any("截图重复" in x for x in bad["bad"])


def test_scan_asset_validates_optional_grade_notes(root, tmp_path):
    d = tmp_path / "A01-1/交付"
    d.mkdir(parents=True)
    (d / "完成.txt").write_text("ok", "utf-8")
    src = REPO / "library/media/N069/before-f21df5a8.webp"
    shutil.copyfile(src, d / "N01-1-01-sample.webp")
    row = {
        "编号": "N069",
        "看完要明白": "测试带 gradeNotes 的素材校验",
        "必须看得到": {"1": "有", "2": "有", "3": "有"},
        "画面说明": "测试图片说明",
        "工具": "测试工具",
        "来源和许可": "原创 / CC0",
        "文件": [{"文件名": "N01-1-01-sample.webp", "用途": "处理前"}],
        "gradeNotes": {"summary": "错区检查", "checks": [{"zone": "invalid", "label": "错", "before": "前", "after": "后"}]},
    }
    (d / "条目.json").write_text(json.dumps({"任务": "A01-1", "条目": [row]}, ensure_ascii=False), "utf-8")
    res = ft.scan_asset(root, d, task_id="A01-1")
    assert res["ok"] is False and any("gradeNotes" in x for x in res["bad"])


def test_look_intake_cli_forwards_new_kind(tmp_path):
    d = tmp_path / "任务/T05-notes/交付"
    d.mkdir(parents=True)
    (d / "完成.txt").write_text("ok", "utf-8")
    (d / "条目.json").write_text(json.dumps({
        "任务": "T05-notes",
        "条目": [{"编号": "N007", "gradeNotes": {"summary": "ok", "checks": [{"zone": "shadow", "label": "暗部", "before": "a", "after": "b"}]}}],
    }, ensure_ascii=False), "utf-8")
    assert intake.main(["ft", "scan", "T05-notes", "--kind", "grade_notes", "--root", str(REPO), "--work", str(tmp_path)]) == 0


# ---------------------------------------------------------------- 6. look_t05_fx 确定性生成

def test_t05_fx_all_seven_presets_and_determinism(tmp_path):
    expected = {"s027_vhs", "s028_silent_film", "s088_glitch", "s190_darkroom_split", "s212_thermal", "e011_local_develop", "n130_blue_hour"}
    assert set(t05fx.PRESETS) == expected

    # 用 ffmpeg 缩小源图到 320x180 加速测试且保持真实照片纹理
    src = tmp_path / "src.png"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", str(REPO / "library/media/N069/before-f21df5a8.webp"), "-vf", "scale=320:180", str(src)],
        check=True,
    )
    for preset in sorted(expected):
        b1, a1 = tmp_path / f"{preset}_b.png", tmp_path / f"{preset}_a.png"
        r1 = t05fx.render_pair(preset, src, b1, a1)
        assert r1["ok"] is True, (preset, r1)
        assert r1["sameSize"] is True and r1["meanAbsDiff"] >= 3.0 and r1["edgeCorr"] >= 0.55

    # 双次运行字节 SHA256 完全一致
    for preset in ("s027_vhs", "s212_thermal"):
        b2, a2 = tmp_path / f"{preset}_b2.png", tmp_path / f"{preset}_a2.png"
        r2 = t05fx.render_pair(preset, src, b2, a2)
        assert r2["shaBefore"] == t05fx._sha256(tmp_path / f"{preset}_b.png")
        assert r2["shaAfter"] == t05fx._sha256(tmp_path / f"{preset}_a.png")


# ---------------------------------------------------------------- 7. 2-cautions.md 沉淀确认

def test_cautions_doc_updated_with_phase12_rules():
    txt = (REPO / "specs/S38-outsourcing/2-cautions.md").read_text("utf-8")
    assert "## 谁做什么" in txt
    assert "Phase 1–2 实战铁律" in txt
    assert "filter: blur" in txt and "look_t05_fx.py" in txt
