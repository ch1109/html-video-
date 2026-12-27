"""Phase 5 组 3A 专项测试：ft_intake 模块化拆分门面、独立导入与 measure_cuts 剪点联检。"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

from tools import look_intake_ft as ft

REPO = Path(__file__).resolve().parents[1]
PY = sys.executable

# 原 tools/look_intake_ft.py 基线（6895a571）全部顶层常量与函数符号
ORIGINAL_SYMBOLS = {
    "ROOT", "LookError", "WORK", "MAX_JSON", "MAX_MD", "MAX_HTML", "MAX_ASSET",
    "F_TASK_RE", "T_TASK_RE", "ASSET_NAME_RE", "URL_RE", "VAR_RE", "SLUG_RE",
    "CODE_RE", "PLACEHOLDER_RE", "FLUFF", "BANNED_HTML", "UNSTEADY_HTML",
    "IMAGE_AXES_NAMES", "CAMERA_ZH_MAP", "MEDIA_ROLE_ZH", "PAIR_HINTS", "KINDS",
    "TERMS_STATE_MAP", "KIT3_KEYS",
    "_strings", "count_vars", "_check_text_safety", "_url_host",
    "_ensure_not_symlink_chain", "_safe_file", "_read_json_file", "_check_done_marker",
    "locate", "infer_kind", "_infer_field",
    "ledger_path", "load_ledger", "_save_ledger", "_digest", "_snapshot_files",
    "_atomic_write_text", "_track_write", "rollback", "_all_known_ids",
    "_field_existing_ids", "_next_wid", "_load_field_schema", "_frozen_asks_path",
    "_search_field_terms",
    "scan_research", "import_research", "scan_terms", "import_terms",
    "scan_classify", "reconcile_classify", "import_classify", "scan_blind", "import_blind",
    "scan_story", "_merge_page_fields", "import_story",
    "_resolve_media_duration", "_normalize_camera_kind",
    "scan_cut_camera", "import_cut_camera",
    "scan_page", "import_page",
    "_scan_html_static", "scan_asset", "import_asset",
    "scan_layout_compare", "import_layout_compare",
    "scan_grade_notes", "import_grade_notes",
    "scan_template_meta", "import_template_meta",
    "scan_works", "import_works",
    "scan_sound_lab", "import_sound_lab",
    "scan", "accept", "main",
}


def test_facade_size_and_symbol_completeness():
    facade = REPO / "tools/look_intake_ft.py"
    lines = facade.read_text("utf-8").splitlines()
    assert len(lines) < 250, f"门面行数超出上限：{len(lines)} >= 250"

    missing = sorted(sym for sym in ORIGINAL_SYMBOLS if not hasattr(ft, sym))
    assert not missing, f"门面缺少原顶层符号：{missing}"
    assert hasattr(ft, "verify_cut_with_measure"), "门面未透出 verify_cut_with_measure"


def test_subpackage_line_limits_and_independent_imports():
    pkg_dir = REPO / "tools/ft_intake"
    assert pkg_dir.is_dir()
    assert not (REPO / "tools/look_intake_ft").exists(), "禁止创建同名包目录 tools/look_intake_ft/"

    py_files = sorted(pkg_dir.glob("*.py"))
    assert {f.name for f in py_files} == {"__init__.py", "common.py", "atlas.py", "content.py", "media.py", "cli.py"}

    for f in py_files:
        nlines = len(f.read_text("utf-8").splitlines())
        assert nlines <= 1100, f"{f.name} 行数 {nlines} 超过 1100 上限"

    # 在干净子进程中逐个独立 import，验证无循环导入
    for mod in (
        "tools.ft_intake",
        "tools.ft_intake.common",
        "tools.ft_intake.atlas",
        "tools.ft_intake.content",
        "tools.ft_intake.media",
        "tools.ft_intake.cli",
        "tools.look_intake_ft",
    ):
        res = subprocess.run(
            [PY, "-c", f"import {mod}"],
            cwd=str(REPO),
            capture_output=True,
            text=True,
        )
        assert res.returncode == 0, f"独立导入 {mod} 失败：{res.stderr}"


def test_cli_help_both_invocation_modes():
    for args in ([PY, "tools/look_intake_ft.py", "--help"], [PY, "-m", "tools.look_intake_ft", "--help"]):
        res = subprocess.run(args, cwd=str(REPO), capture_output=True, text=True)
        assert res.returncode == 0, f"{args} 失败：{res.stderr}"
        assert "reconcile" in res.stdout and "rollback" in res.stdout


def test_verify_cut_with_measure_real_and_mock_cases(tmp_path):
    # 1. 对真实带视频资产 N031（3.5s 单切点，无音轨）运行真实 ffprobe 联检
    ok_real = ft.verify_cut_with_measure(
        REPO, "N031", {"kind": "single", "at": 3.5, "sound": None, "hasAudio": False, "note": "实测单切点"},
    )
    assert ok_real["checked"] is True and not ok_real["skipped"]
    assert ok_real["bad"] == [] and ok_real["warn"] == []
    assert ok_real["meta"]["hasAudio"] is False

    # 2. 无音轨谎报 hasAudio=true 或音频先行切点 sound 必须硬错拦截
    bad_audio = ft.verify_cut_with_measure(
        REPO, "N031", {"kind": "single", "at": 3.5, "sound": 3.2, "hasAudio": True, "note": "谎报音轨"},
        probe_fn=lambda _: {"duration": 6.0, "fps": 30.0, "hasAudio": False},
    )
    assert bad_audio["checked"] is True
    joined_bad = "；".join(bad_audio["bad"])
    assert "hasAudio=true" in joined_bad and "sound=3.2" in joined_bad

    # 3. 切点超出真实媒体时长必须硬错拦截
    bad_oob = ft.verify_cut_with_measure(
        REPO, "N031", {"kind": "rhythm", "at": 2.0, "cuts": [2.0, 7.5], "sound": 6.5, "hasAudio": True, "note": "越界测试"},
        probe_fn=lambda _: {"duration": 6.0, "fps": 30.0, "hasAudio": True},
    )
    joined_oob = "；".join(bad_oob["bad"])
    assert "7.5" in joined_oob and "6.5" in joined_oob and "超出实测媒体时长" in joined_oob

    # 4. 实测切点偏差明显时给出清晰告警（不阻断 bad）
    warn_dev = ft.verify_cut_with_measure(
        REPO, "N031", {"kind": "single", "at": 2.8, "sound": None, "hasAudio": False, "note": "偏差测试"},
        probe_fn=lambda _: {"duration": 6.0, "fps": 30.0, "hasAudio": False},
        measure_fn=lambda *_: {"fusedCuts": [3.5]},
    )
    assert warn_dev["bad"] == []
    assert any("偏差" in w and "0.70s" in w for w in warn_dev["warn"])

    # 5. na 切点平滑跳过
    skip_na = ft.verify_cut_with_measure(REPO, "N031", {"kind": "na", "at": None, "sound": None, "hasAudio": False, "note": "无硬切"})
    assert skip_na["skipped"] is True and not skip_na["checked"] and skip_na["bad"] == []

    # 6. 假目录/无真实视频平滑跳过
    skip_none = ft.verify_cut_with_measure(tmp_path, "FAKE01", {"kind": "single", "at": 1.0, "sound": None, "hasAudio": False, "note": "假目录"})
    assert skip_none["skipped"] is True and skip_none["bad"] == [] and skip_none["warn"] == []


def test_scan_cut_camera_integrates_measure_cuts(tmp_path):
    d = tmp_path / "任务/M4-P5/交付"
    d.mkdir(parents=True)
    (d / "完成.txt").write_text("ok", "utf-8")

    def _write(cut_obj: dict):
        doc = {
            "任务": "M4-P5",
            "条目": [{"编号": "N031", "切点": cut_obj}],
        }
        (d / "条目.json").write_text(json.dumps(doc, ensure_ascii=False), "utf-8")

    # 合法剪点 + 真实 N031 视频放行
    _write({"kind": "single", "at": 3.5, "sound": None, "hasAudio": False, "note": "在 3.5 秒硬切切换前后画面"})
    r_ok = ft.scan_cut_camera(
        REPO, d, task_id="M4-P5",
        probe_fn=lambda _: {"duration": 6.0, "fps": 30.0, "hasAudio": False},
        measure_fn=lambda *_: {"fusedCuts": [3.5]},
    )
    assert r_ok["ok"] is True and r_ok["bad"] == [] and r_ok["warn"] == []

    # 无音轨谎报拦截
    _write({"kind": "single", "at": 3.5, "sound": 3.3, "hasAudio": True, "note": "谎报存在音频先行切点"})
    r_audio = ft.scan_cut_camera(
        REPO, d, task_id="M4-P5",
        probe_fn=lambda _: {"duration": 6.0, "fps": 30.0, "hasAudio": False},
    )
    assert r_audio["ok"] is False and any("hasAudio=true" in b for b in r_audio["bad"])

    # 切点越界拦截
    _write({"kind": "single", "at": 9.9, "sound": None, "hasAudio": False, "note": "切点超出实际视频长度"})
    r_oob = ft.scan_cut_camera(
        REPO, d, task_id="M4-P5",
        probe_fn=lambda _: {"duration": 6.0, "fps": 30.0, "hasAudio": False},
    )
    assert r_oob["ok"] is False and any("超出" in b for b in r_oob["bad"])

    # 偏差告警（仍可通过）
    _write({"kind": "single", "at": 2.9, "sound": None, "hasAudio": False, "note": "切点偏早 0.6 秒"})
    r_warn = ft.scan_cut_camera(
        REPO, d, task_id="M4-P5",
        probe_fn=lambda _: {"duration": 6.0, "fps": 30.0, "hasAudio": False},
        measure_fn=lambda *_: {"fusedCuts": [3.5]},
    )
    assert r_warn["ok"] is True and any("偏差" in w for w in r_warn["warn"])
