"""波次一工程提质单测：A01-4 检索优化、sound_lab 入库通道与 D2 剪点双存核查。"""
from __future__ import annotations

import json
import math
import shutil
from pathlib import Path

import pytest

from tools import (
    look_atlas as atlas,
    look_intake_ft as ft,
    look_library as lib,
    look_pages as pages,
)

ROOT = Path(__file__).resolve().parent.parent


def _write_json(path: Path, obj: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2), "utf-8")


@pytest.fixture()
def sandbox(tmp_path: Path):
    """构造隔离主仓副本，仅拷贝 sound_lab / pages 校验与回滚所需的真实文件。"""
    root = tmp_path / "repo"
    work = tmp_path / "work"
    work.mkdir(parents=True)
    for rel in ("library/revisions", "library/catalog", "library/pages", "library/media"):
        shutil.copytree(ROOT / rel, root / rel)
    for rel in ("library/taxonomy.json", "library/placement.txt", "library/facets.txt"):
        (root / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(ROOT / rel, root / rel)
    # 复用真实 samples 中用于 soundLab 的样例（软链只读即可，或拷贝清单）
    (root / "library/samples").mkdir(parents=True, exist_ok=True)
    for sid in ("S230", "S056", "E124"):
        src = ROOT / "library/samples" / sid
        if src.is_dir():
            shutil.copytree(src, root / "library/samples" / sid)
    return root, work


# ---------------------------------------------------------------- A01-4 中文大白话检索优化

def _is_hit(rows: list[dict], want: list[str], terms_by_id: dict, sub_names: dict) -> bool:
    for r in rows:
        t = terms_by_id.get(r["id"], {})
        sn = sub_names.get(t.get("sub") or "") or ""
        if (
            r["id"] in want
            or r["name"] in want
            or t.get("sub") in want
            or sn in want
            or any(
                w in r["name"]
                or r["name"] in w
                or (sn and (w in sn or sn in w))
                for w in want
                if w
            )
        ):
            return True
    return False


def test_atlas_find_field01_reaches_18_and_all_fields_no_below_16():
    """冻结题一字未改：领域 01 atlas.find Top-5 >= 18/20，全 18 域无任何领域低于 16/20。"""
    for i in range(1, 19):
        fid = f"{i:02d}"
        af = atlas.folder(ROOT) / ("asks.json" if fid == "01" else f"asks-{fid}.json")
        asks = json.loads(af.read_text("utf-8"))["items"]
        d = atlas.load(ROOT, fid)
        sn = {s["id"]: str(s.get("name") or "") for s in d.get("subs") or [] if s.get("id")}
        tm = {t["id"]: t for t in d.get("terms") or []}
        ha = sum(
            _is_hit(atlas.find(ROOT, it["say"], limit=5, field=fid), [str(w).strip() for w in it["want"]], tm, sn)
            for it in asks
        )
        hf = sum(
            _is_hit(ft._search_field_terms(ROOT, fid, it["say"], limit=5), [str(w).strip() for w in it["want"]], tm, sn)
            for it in asks
        )
        if fid == "01":
            # fca90033 自然语义校准后，领域 01 Top-5 稳定恢复至 >=18/20
            assert ha >= 18, f"领域 01 atlas.find 仅 {ha}/20"
        assert ha >= 16, f"领域 {fid} atlas.find 仅 {ha}/20 < 16"
        assert hf >= 16, f"领域 {fid} ft._search 仅 {hf}/20 < 16"


def test_atlas_find_strip_stop_and_empty_boundary():
    """通用口语虚词清洗不依赖领域词；空输入与纯虚词不异常报错。"""
    assert "的" not in atlas._strip_stop("这是那种看起来很厚的颜色")
    assert atlas.find(ROOT, "   ", limit=5, field="01") == []
    assert atlas.find(ROOT, "的了着过", limit=5, field="01") == []


def test_c4_asks05_asks07_exact_terms_negation_and_ood30():
    """C4 升级验证：asks-05/07 无粗粒度小类码、否定词惩罚生效、OOD 30 题 Top-5 >= 25/30。"""
    import re
    for fn in ("asks-05.json", "asks-07.json"):
        asks = json.loads((atlas.folder(ROOT) / fn).read_text("utf-8"))["items"]
        for it in asks:
            assert all(not re.fullmatch(r"[A-F]\d{2}", str(w)) for w in it["want"]), f"{fn} 仍含粗粒度小类码: {it}"

    # 否定词惩罚：搜“极简画面，不要漫画”不得把名称含“漫画”的词条排在第一位
    res = atlas.find(ROOT, "极简画面，不要漫画", limit=5, field="01")
    assert res and "漫画" not in res[0]["name"], f"否定词惩罚未生效，首位为 {res[0]}"

    ood = json.loads((atlas.folder(ROOT) / "asks-ood-30.json").read_text("utf-8"))["items"]
    assert len(ood) == 30
    hits = 0
    for it in ood:
        rows = atlas.find(ROOT, it["say"], limit=5, field=it["field"])
        want = set(it["want"])
        if any(r["id"] in want or r["name"] in want for r in rows):
            hits += 1
    assert hits >= 25, f"OOD 30 题 Top-5 仅 {hits}/30 < 25"


# ---------------------------------------------------------------- sound_lab 通道

def _make_sound_lab_delivery(work: Path, task_id: str, rows: list[dict]) -> Path:
    d = work / "任务" / task_id / "交付"
    _write_json(d / "条目.json", {"任务": task_id, "条目": rows})
    (d / "完成.txt").write_text("ok\n", "utf-8")
    return d


def test_sound_lab_infer_scan_import_idempotent_and_rollback(sandbox):
    """sound_lab 通道：自动识别、合法校验、增量合并保留既有字段、幂等跳过、字节级回滚。"""
    root, work = sandbox
    target = "N008"
    page_file = root / "library/pages" / f"{target}.json"
    before_bytes = page_file.read_bytes()
    orig_page = json.loads(before_bytes.decode("utf-8"))

    new_sl = {
        "scenes": ["sample:S230", "sample:E124"],
        "tracks": [
            {"id": "N008", "note": "稀疏钢琴单音，中频留给旁白"},
            {"id": "N163", "note": "低沉撞击，对比持续铺底差异"},
        ],
        "hits": {"sample:E124": 0.65},
    }
    _make_sound_lab_delivery(work, "T09-TEST", [{"编号": target, "soundLab": new_sl}])
    assert ft.infer_kind(work / "任务/T09-TEST/交付", "T09-TEST") == "sound_lab"
    assert ft.infer_kind(work / "任务/T09-TEST/交付", "") == "sound_lab"

    scan = ft.scan(root, work, "T09-TEST")
    assert scan["ok"] is True and scan["kind"] == "sound_lab"

    res1 = ft.accept(root, work, "T09-TEST", kind="sound_lab")
    assert res1[0]["done"] is True and res1[0]["same"] is False
    merged = json.loads(page_file.read_text("utf-8"))
    # 既有字段完整保留
    assert merged["definition"] == orig_page["definition"]
    assert merged["coreTraits"] == orig_page["coreTraits"]
    assert merged["soundLab"] == new_sl

    # 幂等重导跳过
    res2 = ft.accept(root, work, "T09-TEST", kind="sound_lab")
    assert res2[0]["done"] is True and res2[0]["same"] is True

    # 修改内容后重导被拒绝
    mod_sl = {**new_sl, "tracks": [{"id": "N008", "note": "改了说明"}, {"id": "N163", "note": "低沉撞击"}]}
    _make_sound_lab_delivery(work, "T09-TEST", [{"编号": target, "soundLab": mod_sl}])
    res3 = ft.accept(root, work, "T09-TEST", kind="sound_lab")
    assert res3[0]["done"] is False and "rollback" in res3[0]["why"]

    # 回滚字节级还原
    rb = ft.rollback(root, "T09-TEST")
    assert rb[0]["done"] is True
    assert page_file.read_bytes() == before_bytes
    assert ft.load_ledger(root)["items"] == {}


@pytest.mark.parametrize("bad_sl,expect_msg", [
    ({"scenes": [], "tracks": [{"id": "N008", "note": "测试"}]}, "至少需要 1 个画面引用"),
    ({"scenes": ["sample:NOEXIST"], "tracks": [{"id": "N008", "note": "测试"}]}, "画面不存在"),
    ({"scenes": ["sample:S230"], "tracks": [{"id": "N163", "note": "缺少自身"}]}, "必须包含本条音轨自身"),
    ({"scenes": ["sample:S230"], "tracks": [{"id": "N008", "note": "a"}, {"id": "N008", "note": "b"}]}, "重复"),
    ({"scenes": ["sample:S230"], "tracks": [{"id": "N008", "note": "测试"}], "hits": {"sample:E124": 0.5}}, "非负秒数"),
    ({"scenes": ["sample:S230"], "tracks": [{"id": "N008", "note": "测试"}], "hits": {"sample:S230": -0.1}}, "非负秒数"),
    ({"scenes": ["sample:S230"], "tracks": [{"id": "N008", "note": "测试"}], "hits": {"sample:S230": True}}, "非负秒数"),
])
def test_sound_lab_rejects_invalid_configs(sandbox, bad_sl, expect_msg):
    root, work = sandbox
    _make_sound_lab_delivery(work, "T09-BAD", [{"编号": "N008", "soundLab": bad_sl}])
    res = ft.scan(root, work, "T09-BAD", kind="sound_lab")
    assert res["ok"] is False
    assert any(expect_msg in msg for msg in res["bad"]), res["bad"]


def test_sound_lab_rejects_nan_hit(sandbox):
    root, _ = sandbox
    with pytest.raises(lib.LookError, match="非负秒数"):
        pages._sound_lab(
            root,
            {"scenes": ["sample:S230"], "tracks": [{"id": "N008", "note": "测试"}], "hits": {"sample:S230": math.nan}},
            owner_id="N008",
        )


# ---------------------------------------------------------------- D2 剪点双存核查

def test_d2_media_cut_unique_fields_preserved():
    """核查 N283/N284 的 media.json 仍保有 look-cuts.js 所需的独有轨道字段（lanes/markName/same）。"""
    n283 = json.loads((ROOT / "library/media/N283/media.json").read_text("utf-8"))
    n284 = json.loads((ROOT / "library/media/N284/media.json").read_text("utf-8"))
    assert all("lanes" in it["cut"] and "markName" in it["cut"] for it in n283["items"])
    assert all("lanes" in it["cut"] and it["cut"].get("same") is True for it in n284["items"])
