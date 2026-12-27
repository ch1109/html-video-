"""终局收仓 X04-eng 单测：T12 只读 recipeProof 端到端契约、双轨证据判定与 ledger 统计。"""
from __future__ import annotations

import json
import shutil
from pathlib import Path

import pytest

from tools import look_library as lib, look_pages as pages, look_views as views

ROOT = Path(__file__).resolve().parent.parent


def _real_file_ref() -> str:
    """获取仓库中真实存在的一张 example 图片引用。"""
    for d in sorted((ROOT / "library/media").iterdir()):
        mj = d / "media.json"
        if not mj.is_file():
            continue
        data = json.loads(mj.read_text("utf-8"))
        for it in data.get("items") or []:
            if it.get("type") == "image" and (d / it["file"]).is_file():
                return f"file:{d.name}/{it['file']}"
    raise AssertionError("未找到可用的真实图片引用")


def _sample_rp(ref: str, *, mode: str = "multi-frame") -> dict:
    return {
        "mode": mode,
        "tool": "离线参考生成流水线（仅对照）",
        "modelNote": "固定种子与参考图对照，不代表当前工作台在线生成能力。",
        "outputNote": "仅保存约束与提示词到作品，不自动执行外部生成。",
        "inputs": [
            {"role": "ref", "label": "主体参考图", "media": ref},
            {"role": "prompt", "label": "构图条件", "text": "保持角色正面比例与左侧主光方向不变。"},
        ],
        "outputs": [
            {"label": "镜头一", "media": ref, "check": "脸型、发际线与衣领配色保持一致。"},
            {"label": "镜头二", "media": ref, "check": "转身角度下饰品位置不漂移。"},
        ],
        "locks": ["角色五官比例不变", "主光方向保持在左前 45 度"],
        "freeVars": ["背景环境可按场景替换", "景别支持中景至特写"],
        "failureExample": {"media": ref, "note": "缺少正面参考约束时，侧颜眼距与衣领纹样易发生漂移。"},
        "relatedAssets": ["N223", "N224"],
    }


@pytest.fixture()
def sandbox(tmp_path: Path):
    """隔离主仓副本，仅拷贝 pages.clean/build 与 views.ledger 所需文件。"""
    for rel in ("library/source", "library/revisions", "library/catalog", "library/pages", "library/media", "library/atlas"):
        shutil.copytree(ROOT / rel, tmp_path / rel)
    for rel in ("library/samples", "library/works", "library/sketches"):
        if (ROOT / rel).is_dir():
            (tmp_path / rel).symlink_to(ROOT / rel)
    for rel in ("library/taxonomy.json", "library/placement.txt", "library/facets.txt"):
        shutil.copy(ROOT / rel, tmp_path / rel)
    return tmp_path


@pytest.mark.parametrize("mode", ["multi-frame", "compare", "sequence"])
def test_recipe_proof_valid_modes(mode: str):
    ref = _real_file_ref()
    cleaned = pages._recipe_proof(ROOT, _sample_rp(ref, mode=mode))
    assert cleaned["mode"] == mode
    assert len(cleaned["inputs"]) == 2
    assert len(cleaned["outputs"]) == 2
    assert cleaned["failureExample"]["media"] == ref
    assert cleaned["relatedAssets"] == ["N223", "N224"]


@pytest.mark.parametrize("mutate,expect", [
    (lambda rp: rp.update(mode="bad-mode"), "mode"),
    (lambda rp: rp.update(tool=""), "tool"),
    (lambda rp: rp.update(inputs=[]), "inputs"),
    (lambda rp: rp.update(inputs=[{"role": "unknown", "label": "x", "text": "y"}]), "role"),
    (lambda rp: rp.update(inputs=[{"role": "prompt", "label": "x"}]), "media 或 text"),
    (lambda rp: rp.update(inputs=[{"role": "ref", "label": "x", "media": "file:N223/not-exist.png"}]), "画面不存在"),
    (lambda rp: rp.update(outputs=rp["outputs"][:1]), "outputs"),
    (lambda rp: rp.update(outputs=[{"label": "a", "media": "file:N223/missing.png", "check": "c"}, rp["outputs"][1]]), "画面不存在"),
    (lambda rp: rp.update(outputs=[{"label": "a", "media": rp["outputs"][0]["media"], "check": ""}, rp["outputs"][1]]), "check"),
    (lambda rp: rp.update(locks=[]), "locks"),
    (lambda rp: rp.update(freeVars=[]), "freeVars"),
    (lambda rp: rp.update(failureExample={"media": rp["outputs"][0]["media"], "note": ""}), "note"),
    (lambda rp: rp.update(relatedAssets=["NO_SUCH_ID"]), "未知编号"),
])
def test_recipe_proof_rejects_invalid(mutate, expect: str):
    rp = _sample_rp(_real_file_ref())
    mutate(rp)
    with pytest.raises(lib.LookError, match=expect):
        pages._recipe_proof(ROOT, rp)


def test_views_proof_t12_dual_track():
    base = {"still": False, "pair": False, "moving": False, "join": False, "film": False,
            "segments": False, "cut": False, "cutNa": False, "live": False, "swap": False,
            "interactive": False, "layoutCompare": False, "gradeNotes": False,
            "templateMeta": False, "recipeProof": False, "audio": False, "scene": False,
            "story": False, "camera": False, "text": True}
    assert views.proof("T12", base)[0] == "part"
    assert views.proof("T12", {**base, "live": True}) == ("full", "")
    assert views.proof("T12", {**base, "recipeProof": True}) == ("full", "")


def test_pages_build_fills_recipe_proof_and_ledger_counts(sandbox: Path, capsys):
    ref = _real_file_ref()
    aid = "N223"
    cur = pages.load(sandbox, aid) or {"v": 1, "id": aid}
    saved = pages.save(sandbox, {**cur, "recipeProof": _sample_rp(ref)})
    assert "recipeProof" in saved

    built = pages.build(sandbox, aid, with_near=False)
    rp = built["recipeProof"]
    assert rp is not None
    assert rp["inputs"][0]["imageUrl"].startswith("/files/library/media/")
    assert rp["outputs"][0]["imageUrl"].startswith("/files/library/media/")
    assert rp["failureExample"]["imageUrl"].startswith("/files/library/media/")
    assert rp["relatedAssets"] and rp["relatedAssets"][0]["id"] == "N223" and rp["relatedAssets"][0]["name"]
    # T12 已成为可用的可选看法且判定为 full
    t12 = next(o for o in built["view"]["others"] if o["type"] == "T12")
    assert t12["state"] == "full"

    rows = views.ledger(sandbox)
    row = next(r for r in rows if r["id"] == aid)
    assert row["recipeProof"] is True
    # 确认 CLI ledger 打印兼容现有子串并附配方对照证据统计
    orig_root = views.ROOT
    views.ROOT = sandbox
    try:
        rc = views.main(["ledger"])
    finally:
        views.ROOT = orig_root
    out = capsys.readouterr().out
    assert rc == 0
    assert "含模板元数据 " in out and "，含配方对照证据 " in out
