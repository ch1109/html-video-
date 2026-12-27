"""Phase 4 阶段二 · 2B 工程修复与主工作台闭环单元测试。"""
from __future__ import annotations

import shutil
import subprocess
import time
from pathlib import Path

import pytest

from tools import (
    look_atlas as atlas,
    look_jobs as jobs,
    look_resolve as look,
    look_t05_fx as t05fx,
    look_views as views,
    look_works as works,
    tasks,
)

REPO = Path(__file__).resolve().parents[1]


@pytest.fixture()
def root(tmp_path: Path) -> Path:
    """隔离工作区，验证建单与认领链路不污染主仓。"""
    r = tmp_path / "ws"
    (r / "projects").mkdir(parents=True)
    shutil.copytree(REPO / "styles", r / "styles")
    (r / "library").symlink_to(REPO / "library")
    (r / "system").symlink_to(REPO / "system")
    return r


# ---------------------------------------------------------------- 1. 2B-P0-1: 建单入口保留 exclude

def test_composer_preserves_exclude_and_tasks_pipeline(root: Path):
    composer_src = (REPO / "workbench/js/composer.js").read_text(encoding="utf-8")
    assert "exclude" in composer_src and "draft.look" in composer_src

    t = tasks.create(
        root,
        {
            "title": "排除项透传测试",
            "brief": "测试黑底和翻页被完整透传。",
            "aspect": "16:9",
            "look": {
                "entries": [{"style": "S002"}],
                "locks": [{"dim": "color"}],
                "note": "版式模式：双栏对比",
                "exclude": ["黑底", "翻页"],
            },
        },
        by="user",
        source="workbench",
    )
    assert t["look"]["exclude"] == ["黑底", "翻页"]
    assert "版式模式：双栏对比" in t["look"]["note"]

    claimed = tasks.claim(root, t["id"], project_id="P-EXC-TEST")
    assert claimed["projectCreated"] is True
    proj = root / "projects" / "P-EXC-TEST"
    ctx_text = look.context(root, proj)["text"]
    assert "黑底" in ctx_text and "翻页" in ctx_text
    assert "版式模式：双栏对比" in ctx_text


# ---------------------------------------------------------------- 2. 2B-P0-3: seek=False 与 X 平台边界

def test_look_works_seek_false_and_x_external_link():
    dy = works.player("https://www.douyin.com/video/7300000000000000000", 12)
    assert dy is not None and dy["site"] == "douyin" and dy["seek"] is False

    tk = works.player("https://www.tiktok.com/@creator/video/7300000000000000000", 18)
    assert tk is not None and tk["site"] == "tiktok" and tk["seek"] is False

    assert works.player("https://x.com/user/status/1234567890") is None
    assert works.player("https://twitter.com/user/status/1234567890") is None
    x_work = {"links": [{"url": "https://x.com/user/status/1234567890", "platform": "X", "why": ""}]}
    assert works.watch(x_work) == "https://x.com/user/status/1234567890"

    stage_src = (REPO / "workbench/js/look-v2-stage.js").read_text(encoding="utf-8")
    assert "该平台不支持直接跳秒，打开后请手动拖到" in stage_src
    assert "暂不支持站内嵌入播放" in stage_src


# ---------------------------------------------------------------- 3. 2B-P1-1: E2E 写状态串行

def test_e2e_looks_serializes_write_suites():
    src = (REPO / "tests/e2e_looks.mjs").read_text(encoding="utf-8")
    assert "WRITE_SUITES" in src
    for name in ("like", "use", "params", "prompt", "browse", "atlas", "taste"):
        assert f'"{name}"' in src
    assert "for (const entry of writeSuites) await runOne(entry);" in src
    assert "Promise.all(readOnlySuites.map(runOne))" in src


# ---------------------------------------------------------------- 4. 2B-P1-2 + 2B-P1-3: 剪辑台回显 + note 契约

def test_editor_postmessage_and_picker_note_contract():
    apply_src = (REPO / "workbench/js/look-apply.js").read_text(encoding="utf-8")
    assert 'type: "avs-look-applied"' in apply_src
    assert "window.parent.postMessage" in apply_src
    assert "window.location.origin" in apply_src

    looks_tsx = (REPO / "workbench/editor/looks.tsx").read_text(encoding="utf-8")
    assert "avs-look-applied" in looks_tsx
    assert "e.origin !== window.location.origin" in looks_tsx
    assert "onApplied?:" in looks_tsx
    assert "appliedLabel" in looks_tsx

    engine_src = (REPO / "workbench/js/look-v2-engine.js").read_text(encoding="utf-8")
    assert "st.t02Mode" in engine_src and "st.t05Note" in engine_src

    stage_src = (REPO / "workbench/js/look-v2-stage.js").read_text(encoding="utf-8")
    assert "state.t02Mode" in stage_src and "state.t05Note" in stage_src

    sb_src = (REPO / "workbench/js/storyboard.js").read_text(encoding="utf-8")
    assert "onApplied" in sb_src

    picker_src = (REPO / "workbench/js/look-picker.js").read_text(encoding="utf-8")
    assert "mergeLookNote" in picker_src and "buildLookSelection" in picker_src

    if shutil.which("node"):
        # 验证 mergeLookNote 的纯逻辑行为（截断 400 字、去重、向下兼容空参）
        script = r"""
import fs from "node:fs";
const src = fs.readFileSync("workbench/js/look-picker.js", "utf8");
const m = src.match(/export function mergeLookNote[\s\S]*?\n\}/);
const fn = new Function(m[0].replace("export ", "") + "; return mergeLookNote;")();
const res = fn("原有说明", { viewMode: "双栏对比（长中文）", gradeNote: "暗部", note: "保持留白" });
if (!res.includes("原有说明") || !res.includes("版式模式：双栏对比（长中文）") || !res.includes("调色要点：暗部") || !res.includes("保持留白")) {
  throw new Error("mergeLookNote failed: " + res);
}
if (fn("x".repeat(500)).length !== 400) throw new Error("length cap failed");
if (fn("") !== "") throw new Error("empty failed");
console.log("OK");
"""
        out = subprocess.run(["node", "--input-type=module", "-e", script], cwd=REPO, check=True, capture_output=True, text=True)
        assert out.stdout.strip() == "OK"


# ---------------------------------------------------------------- 5. 2B-P1-4: look_views 二级缺口透出

def test_look_views_ledger_secondary_gaps(capsys):
    t0 = time.perf_counter()
    rows = views.ledger(REPO)
    assert time.perf_counter() - t0 < 3.0
    assert "interactiveKind" in rows[0]

    assert views.main(["ledger"]) == 0
    out = capsys.readouterr().out
    assert "缺观测说明 0 条" in out or "缺 gradeNotes ID（" in out
    assert "次看法 T05：" in out
    assert "其中：二级交互类型分布：" in out
    assert "drag-snap" in out and "card-expand" in out and "inline-validate" in out and "toggle-switch" in out
    for nid in ("N049", "N056"):
        assert nid in out


# ---------------------------------------------------------------- 6. 2B-P1-5: combos 非 own 词条前端降级保护

def test_combo_view_degrades_non_own_parts():
    src = (REPO / "workbench/js/look-atlas.js").read_text(encoding="utf-8")
    assert "isUsablePart" in src
    assert 'd.byId[p.id]?.state === "own"' in src
    assert "at-part-ro" in src
    assert "parts.filter(isUsablePart)" in src


# ---------------------------------------------------------------- 7. 2B-P2-4: look_t05_fx 几何参数化

def test_t05_fx_geometry_params_and_determinism(tmp_path: Path):
    src = tmp_path / "src.png"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", str(REPO / "library/media/N069/before-f21df5a8.webp"), "-vf", "scale=320:180", str(src)],
        check=True,
    )

    # 默认值与显式默认参数字节级一致（零回归）
    r_def = t05fx.render_pair("e011_local_develop", src, tmp_path / "d_b.png", tmp_path / "d_a.png")
    r_exp = t05fx.render_pair(
        "e011_local_develop", src, tmp_path / "e_b.png", tmp_path / "e_a.png",
        cx=0.5, cy=0.5, rx=0.34, ry=0.40,
    )
    assert r_def["ok"] is True and r_exp["ok"] is True
    assert r_def["shaAfter"] == r_exp["shaAfter"]

    # 自定义几何参数生效且双次渲染 SHA256 一致
    r_c1 = t05fx.render_pair(
        "e011_local_develop", src, tmp_path / "c1_b.png", tmp_path / "c1_a.png",
        cx=0.28, cy=0.38, rx=0.22, ry=0.28,
    )
    r_c2 = t05fx.render_pair(
        "e011_local_develop", src, tmp_path / "c2_b.png", tmp_path / "c2_a.png",
        cx=0.28, cy=0.38, rx=0.22, ry=0.28,
    )
    assert r_c1["ok"] is True
    assert r_c1["shaAfter"] != r_def["shaAfter"]
    assert r_c1["shaAfter"] == r_c2["shaAfter"]
    assert r_c1["geom"] == {"cx": 0.28, "cy": 0.38, "rx": 0.22, "ry": 0.28}

    # 非法几何参数校验
    with pytest.raises(ValueError, match="几何半径"):
        t05fx.render_pair("e011_local_develop", src, tmp_path / "x_b.png", tmp_path / "x_a.png", rx=0.0)
    with pytest.raises(ValueError, match="几何中心"):
        t05fx.render_pair("e011_local_develop", src, tmp_path / "x_b.png", tmp_path / "x_a.png", cx=1.5)


# ---------------------------------------------------------------- 8. look_jobs 跨域 own 词条（如 CB10 含 W0897）

def test_look_jobs_picture_item_handles_cross_field_own_term(monkeypatch):
    all_terms = atlas.terms(REPO)
    assert all_terms["W0897"]["field"] == "05" and all_terms["W0897"]["state"] == "own"
    f01_own = next(i for i, t in all_terms.items() if t.get("field") == "01" and t["state"] == "own" and t.get("signs"))
    orig_combos = atlas.combos
    fake_combo = {
        "id": "CB99",
        "name": "跨域组合回归测试",
        "say": "测试领域 01 与领域 05 词条及 SEE 特征混合",
        "parts": [f01_own, "W0897", "SEE-image-shape-ornate"],
        "asset": "N001",
        "role": "near",
    }
    monkeypatch.setattr(atlas, "combos", lambda r: [*orig_combos(r), fake_combo])

    wants = jobs._picture_wants(REPO)
    item = jobs._picture_item(REPO, {"combo": "CB99", "name": fake_combo["name"]})
    assert item["combo"] == "CB99"
    assert "阳极氧化磨砂金属" in item["files"][0]["prompt"]
    assert all_terms[f01_own]["name"] in item["files"][0]["prompt"]
    # 仅在 W0897 自身具备 signs 时才进入 wants
    if all_terms["W0897"].get("signs"):
        assert any(w.get("combo") == "CB99" for w in wants)
    else:
        assert not any(w.get("combo") == "CB99" for w in wants)

