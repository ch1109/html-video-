#!/usr/bin/env python3
"""S6-W4 日常管理与跨项目可观测性账本沙箱单测。"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from tools.workbench_ledger import (
    LedgerError,
    clone_project,
    collect_studio_ledger,
    update_project_meta,
)


def _write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def _snapshot_tree(base: Path) -> dict[str, bytes]:
    snap: dict[str, bytes] = {}
    for p in sorted(base.rglob("*")):
        if p.is_symlink():
            snap[p.relative_to(base).as_posix() + "->symlink"] = b"SYMLINK"
        elif p.is_file():
            snap[p.relative_to(base).as_posix()] = p.read_bytes()
    return snap


def _make_rich_source_project(root: Path, pid: str = "PROJ-SRC") -> Path:
    proj = root / "projects" / pid
    _write_json(
        proj / "project.json",
        {
            "projectId": pid,
            "title": "跨境税负解读",
            "status": "approved",
            "createdAt": "2026-12-01",
            "updatedAt": "2026-12-06T12:00:00",
            "engine": "hyperframes",
            "timingDriver": "speech",
            "directMode": False,
            "delivery": {"width": 1080, "height": 1920, "fps": 30, "audio": "required", "format": "mp4"},
            "permissions": {"network": False, "publicAssetSearch": False},
            "exports": [{"version": "v001", "path": "exports/v001.mp4"}],
            "approval": {"approvedBy": "director", "approvedAt": "2026-12-06T11:50:00", "version": "v001"},
            "archived": True,
            "archivedAt": "2026-12-06T12:00:00",
            "statusHistory": [{"status": "approved", "at": "2026-12-06T11:50:00"}],
            "styleRef": "STYLE-002@1.0.0",
        },
    )

    # 白名单目录与文件
    (proj / "inputs").mkdir(parents=True, exist_ok=True)
    (proj / "inputs" / "script.txt").write_text("第一句旁白。\n", encoding="utf-8")
    _write_json(proj / "plan" / "storyboard.json", {"scenes": [{"id": "SC01"}]})
    (proj / "style").mkdir(parents=True, exist_ok=True)
    _write_json(proj / "style" / "tokens.json", {"id": "TOKENS-CUSTOM"})
    _write_json(proj / "assets" / "assets.json", {"assets": [{"id": "AST-1", "path": "assets/bg.png"}]})
    (proj / "assets" / "bg.png").write_bytes(b"PNGDATA")

    # 隐藏文件与符号链接（应被严格过滤）
    (proj / "inputs" / ".DS_Store").write_bytes(b"JUNK")
    (proj / "inputs" / ".hidden_dir").mkdir(parents=True, exist_ok=True)
    (proj / "inputs" / ".hidden_dir" / "secret.txt").write_text("secret", encoding="utf-8")
    outside_secret = root / "outside_secret.txt"
    outside_secret.write_text("DO_NOT_COPY", encoding="utf-8")
    (proj / "inputs" / "link_file.txt").symlink_to(outside_secret)
    (proj / "plan" / "link_dir").symlink_to(root)
    (proj / "assets" / "dangling_link.png").symlink_to(root / "nonexistent.png")

    # 绝不拷贝的历史产物/审片/交付/运行/检查/预览/合成目录
    (proj / "exports").mkdir(parents=True, exist_ok=True)
    (proj / "exports" / "v001.mp4").write_bytes(b"MP4")
    _write_json(proj / "review" / "feedback.json", {"items": [{"id": "FB-1", "status": "open", "comment": "x"}]})
    _write_json(proj / "review" / "revisions" / "REV-001.json", {"id": "REV-001", "costUsd": 0.5})
    _write_json(proj / "deliverables" / "v1" / "delivery-manifest.json", {"version": "v1"})
    _write_json(proj / "runs" / "effort-ledger.json", {"version": 1})
    _write_json(proj / "checks" / "output.json", {"status": "pass"})
    (proj / "previews").mkdir(parents=True, exist_ok=True)
    (proj / "previews" / "contact-sheet.png").write_bytes(b"PNG")
    (proj / "composition").mkdir(parents=True, exist_ok=True)
    (proj / "composition" / "index.html").write_text("<html></html>", encoding="utf-8")
    (proj / "composition" / ".hyperframes").mkdir(parents=True, exist_ok=True)
    (proj / "composition" / ".hyperframes" / "cache.bin").write_bytes(b"CACHE")
    return proj


# ---------------------------------------------------------------- clone_project


def test_clone_project_clean_copy_and_source_untouched(tmp_path: Path) -> None:
    src_dir = _make_rich_source_project(tmp_path, "PROJ-SRC")
    before_snap = _snapshot_tree(src_dir)

    res = clone_project(tmp_path, "PROJ-SRC", {"newProjectId": "PROJ-CLONE"})
    assert res["ok"] is True
    assert res["projectId"] == "PROJ-CLONE"
    assert res["clonedFrom"] == "PROJ-SRC"

    # 源项目必须零改动
    assert _snapshot_tree(src_dir) == before_snap

    dst_dir = tmp_path / "projects" / "PROJ-CLONE"
    cfg = res["project"]
    assert json.loads((dst_dir / "project.json").read_text(encoding="utf-8")) == cfg
    assert cfg["projectId"] == "PROJ-CLONE"
    assert cfg["title"] == "跨境税负解读（副本）"
    assert cfg["status"] == "planned"
    assert cfg["exports"] == []
    assert cfg["clonedFrom"] == "PROJ-SRC"
    assert cfg["styleRef"] == "STYLE-002@1.0.0"
    assert cfg["createdAt"]
    assert cfg["updatedAt"]
    for forbidden_key in ("approval", "archived", "archivedAt", "statusHistory"):
        assert forbidden_key not in cfg

    # 白名单文件存在
    assert (dst_dir / "inputs" / "script.txt").read_text(encoding="utf-8") == "第一句旁白。\n"
    assert (dst_dir / "plan" / "storyboard.json").is_file()
    assert (dst_dir / "style" / "tokens.json").is_file()
    assert (dst_dir / "assets" / "bg.png").read_bytes() == b"PNGDATA"
    assert json.loads((dst_dir / "assets" / "assets.json").read_text(encoding="utf-8"))["assets"][0]["id"] == "AST-1"

    # 隐藏文件与符号链接被过滤
    assert not (dst_dir / "inputs" / ".DS_Store").exists()
    assert not (dst_dir / "inputs" / ".hidden_dir").exists()
    assert not (dst_dir / "inputs" / "link_file.txt").exists()
    assert not (dst_dir / "inputs" / "link_file.txt").is_symlink()
    assert not (dst_dir / "plan" / "link_dir").exists()
    assert not (dst_dir / "plan" / "link_dir").is_symlink()
    assert not (dst_dir / "assets" / "dangling_link.png").is_symlink()

    # 黑名单目录绝不拷贝；空目录存在且为空
    for absent in ("review", "deliverables"):
        assert not (dst_dir / absent).exists()
    # 引擎作品源文件随克隆带走（HyperFrames 为 composition/），其中的隐藏缓存不带
    assert (dst_dir / "composition" / "index.html").read_text(encoding="utf-8") == "<html></html>"
    assert not (dst_dir / "composition" / ".hyperframes").exists()
    for empty_dir in ("checks", "exports", "previews", "runs"):
        d = dst_dir / empty_dir
        assert d.is_dir()
        assert list(d.iterdir()) == []



def test_clone_drops_bench_tags_and_honors_given_tags(tmp_path: Path) -> None:
    """S15 自测：复制标杆 / 测试片得到的是用户自己的视频，不能继承「标杆 / 测试」被收进「样片与测试」。"""
    src = _make_rich_source_project(tmp_path, "PROJ-BENCH")
    cfg = json.loads((src / "project.json").read_text(encoding="utf-8"))
    cfg["tags"] = ["标杆", "开发测试", "财税"]
    _write_json(src / "project.json", cfg)

    inherited = clone_project(tmp_path, "PROJ-BENCH", {"newProjectId": "PROJ-MINE"})["project"]
    assert inherited["tags"] == ["财税"]

    given = clone_project(tmp_path, "PROJ-BENCH", {"newProjectId": "PROJ-MINE-2", "tags": []})["project"]
    assert given["tags"] == []

    with pytest.raises(LedgerError):
        clone_project(tmp_path, "PROJ-BENCH", {"newProjectId": "PROJ-BAD", "tags": "标杆"})
    assert not (tmp_path / "projects" / "PROJ-BAD").exists()
    # 来源项目的标签不动
    assert json.loads((src / "project.json").read_text(encoding="utf-8"))["tags"] == ["标杆", "开发测试", "财税"]

def _set_engine(proj: Path, engine: str) -> None:
    cfg = json.loads((proj / "project.json").read_text(encoding="utf-8"))
    cfg["engine"] = engine
    _write_json(proj / "project.json", cfg)


def test_clone_html_director_project_keeps_output_video_html(tmp_path: Path) -> None:
    src = _make_rich_source_project(tmp_path, "PROJ-DIR")
    _set_engine(src, "html-director")
    (src / "output_video.html").write_text("<html>导演作品</html>", encoding="utf-8")
    (src / "STYLE_PACK.md").write_text("# 风格包\n", encoding="utf-8")
    (src / "tokens.css").write_text(":root{}\n", encoding="utf-8")

    clone_project(tmp_path, "PROJ-DIR", {"newProjectId": "PROJ-DIR-2"})
    dst = tmp_path / "projects" / "PROJ-DIR-2"
    assert (dst / "output_video.html").read_text(encoding="utf-8") == "<html>导演作品</html>"
    assert (dst / "STYLE_PACK.md").is_file() and (dst / "tokens.css").is_file()
    # 导演 HTML 引用的 composition/tokens.css、字体、GSAP、配音混音都在 composition/ 下
    assert (dst / "composition" / "index.html").is_file()


def test_clone_remotion_project_keeps_custom_sources_without_build_dirs(tmp_path: Path) -> None:
    src = _make_rich_source_project(tmp_path, "PROJ-RMT")
    _set_engine(src, "remotion")
    r = src / "remotion"
    (r / "src" / "scenes").mkdir(parents=True)
    (r / "src" / "Video.tsx").write_text("// 自定义 Video\n", encoding="utf-8")
    (r / "src" / "Stage.tsx").write_text("// 自定义 Stage\n", encoding="utf-8")
    (r / "src" / "scenes" / "SC01.tsx").write_text("// SC01\n", encoding="utf-8")
    (r / "package.json").write_text("{}", encoding="utf-8")
    (r / "node_modules" / "pkg").mkdir(parents=True)
    (r / "node_modules" / "pkg" / "index.js").write_text("x", encoding="utf-8")
    (r / "out").mkdir()
    (r / "out" / "tmp.mp4").write_bytes(b"MP4")

    clone_project(tmp_path, "PROJ-RMT", {"newProjectId": "PROJ-RMT-2"})
    d = tmp_path / "projects" / "PROJ-RMT-2" / "remotion"
    assert (d / "src" / "Video.tsx").read_text(encoding="utf-8") == "// 自定义 Video\n"
    assert (d / "src" / "Stage.tsx").is_file() and (d / "src" / "scenes" / "SC01.tsx").is_file()
    assert (d / "package.json").is_file()
    assert not (d / "node_modules").exists() and not (d / "out").exists()


def test_clone_project_without_assets_and_without_storyboard(tmp_path: Path) -> None:
    proj = tmp_path / "projects" / "PROJ-NO-SB"
    _write_json(proj / "project.json", {"projectId": "PROJ-NO-SB", "title": "无分镜工程", "status": "created"})
    (proj / "inputs").mkdir(parents=True, exist_ok=True)
    (proj / "inputs" / "script.txt").write_text("hello", encoding="utf-8")
    (proj / "assets").mkdir(parents=True, exist_ok=True)
    (proj / "assets" / "large.mp4").write_bytes(b"VIDEO")
    _write_json(proj / "assets" / "assets.json", {"assets": [{"id": "A1"}]})

    res = clone_project(
        tmp_path,
        "PROJ-NO-SB",
        {"newProjectId": "PROJ-LITE", "title": "轻量版本", "includeAssets": False},
    )
    cfg = res["project"]
    assert cfg["title"] == "轻量版本"
    assert cfg["status"] == "created"
    dst_dir = tmp_path / "projects" / "PROJ-LITE"
    assert not (dst_dir / "assets" / "large.mp4").exists()
    assert json.loads((dst_dir / "assets" / "assets.json").read_text(encoding="utf-8")) == {"assets": []}
    assert not (dst_dir / "style").exists()


def test_clone_project_errors_404_409_400(tmp_path: Path) -> None:
    _make_rich_source_project(tmp_path, "PROJ-EXIST")

    # 源不存在 -> 404
    with pytest.raises(LedgerError) as exc_nf:
        clone_project(tmp_path, "PROJ-MISSING", {"newProjectId": "PROJ-NEW"})
    assert exc_nf.value.code == "PROJECT_NOT_FOUND"
    assert exc_nf.value.status == 404

    # 目标已存在 -> 409
    with pytest.raises(LedgerError) as exc_ex:
        clone_project(tmp_path, "PROJ-EXIST", {"newProjectId": "PROJ-EXIST"})
    assert exc_ex.value.code == "PROJECT_EXISTS"
    assert exc_ex.value.status == 409

    # 非法 ID -> 400
    bad_ids = ["", "..", "../escape", "a/b", ".hidden", "bad.id", "-lead", "bad id", None]
    for bad in bad_ids:
        with pytest.raises(LedgerError) as exc_id:
            clone_project(tmp_path, "PROJ-EXIST", {"newProjectId": bad})
        assert exc_id.value.code == "INVALID_ID"
        assert exc_id.value.status == 400

        with pytest.raises(LedgerError) as exc_src_id:
            clone_project(tmp_path, bad, {"newProjectId": "PROJ-OK"})  # type: ignore[arg-type]
        assert exc_src_id.value.code == "INVALID_ID"
        assert exc_src_id.value.status == 400


# ---------------------------------------------------------------- update_project_meta


def test_update_project_meta_whitelist_and_archive_toggle(tmp_path: Path) -> None:
    proj = tmp_path / "projects" / "PROJ-META"
    _write_json(
        proj / "project.json",
        {
            "projectId": "PROJ-META",
            "title": "原标题",
            "status": "awaiting_review",
            "exports": [{"version": "v001", "path": "exports/v001.mp4"}],
            "approval": {"approvedBy": "alice"},
        },
    )

    res1 = update_project_meta(
        tmp_path,
        "PROJ-META",
        {
            "title": "  新标题  ",
            "archived": True,
            "tags": [" 金融 ", "合规", "金融", "横屏"],
            "notes": "重点复核第 3 幕",
        },
    )
    assert res1["ok"] is True
    cfg1 = res1["project"]
    assert cfg1["title"] == "新标题"
    assert cfg1["archived"] is True
    assert cfg1["archivedAt"]
    assert cfg1["tags"] == ["金融", "合规", "横屏"]
    assert cfg1["notes"] == "重点复核第 3 幕"
    assert cfg1["updatedAt"]
    # 核心状态字段绝不被触碰
    assert cfg1["status"] == "awaiting_review"
    assert cfg1["exports"] == [{"version": "v001", "path": "exports/v001.mp4"}]
    assert cfg1["approval"] == {"approvedBy": "alice"}

    # 取消归档时清理 archivedAt
    res2 = update_project_meta(tmp_path, "PROJ-META", {"archived": False})
    cfg2 = res2["project"]
    assert cfg2["archived"] is False
    assert "archivedAt" not in cfg2
    persisted = json.loads((proj / "project.json").read_text(encoding="utf-8"))
    assert persisted == cfg2


@pytest.mark.parametrize(
    "forbidden_patch",
    [
        {"status": "approved"},
        {"exports": []},
        {"projectId": "OTHER"},
        {"approval": {"approvedBy": "hacker"}},
        {"delivery": {"fps": 60}},
        {"permissions": {"network": True}},
        {"clonedFrom": "FAKE"},
    ],
)
def test_update_project_meta_blocks_forbidden_fields(tmp_path: Path, forbidden_patch: dict[str, Any]) -> None:
    proj = tmp_path / "projects" / "PROJ-GUARD"
    orig = {"projectId": "PROJ-GUARD", "title": "守卫测试", "status": "created", "exports": []}
    _write_json(proj / "project.json", orig)

    with pytest.raises(LedgerError) as exc:
        update_project_meta(tmp_path, "PROJ-GUARD", {"title": "合法标题", **forbidden_patch})
    assert exc.value.code == "FIELD_FORBIDDEN"
    assert exc.value.status == 400
    assert json.loads((proj / "project.json").read_text(encoding="utf-8")) == orig


def test_update_project_meta_engine_switch(tmp_path: Path) -> None:
    """S11-T3：切引擎走接口（校验引擎名，已批准项目拒绝），不再手改 project.json。"""
    proj = tmp_path / "projects" / "PROJ-ENG"
    _write_json(proj / "project.json", {"projectId": "PROJ-ENG", "title": "t", "status": "assembled", "engine": "hyperframes"})
    out = update_project_meta(tmp_path, "PROJ-ENG", {"engine": "html-director"})
    assert out["project"]["engine"] == "html-director"
    with pytest.raises(LedgerError) as bad:
        update_project_meta(tmp_path, "PROJ-ENG", {"engine": "after-effects"})
    assert bad.value.code == "INVALID_PARAM"
    _write_json(proj / "project.json", {"projectId": "PROJ-ENG", "title": "t", "status": "approved", "engine": "hyperframes"})
    with pytest.raises(LedgerError) as locked:
        update_project_meta(tmp_path, "PROJ-ENG", {"engine": "remotion"})
    assert locked.value.code == "ENGINE_LOCKED" and locked.value.status == 409


def test_update_project_meta_validation_and_not_found(tmp_path: Path) -> None:
    with pytest.raises(LedgerError) as exc_nf:
        update_project_meta(tmp_path, "NO-SUCH-PROJ", {"title": "hi"})
    assert exc_nf.value.code == "PROJECT_NOT_FOUND"
    assert exc_nf.value.status == 404

    proj = tmp_path / "projects" / "PROJ-VAL"
    _write_json(proj / "project.json", {"projectId": "PROJ-VAL", "title": "校验测试", "status": "created"})

    invalid_patches: list[dict[str, Any]] = [
        {"title": "   "},
        {"title": "x" * 121},
        {"archived": 1},
        {"archived": "true"},
        {"tags": "not-a-list"},
        {"tags": ["   "]},
        {"tags": ["x" * 33]},
        {"tags": [f"t{i}" for i in range(13)]},
        {"notes": "n" * 501},
        {"notes": 123},
    ]
    for bad in invalid_patches:
        with pytest.raises(LedgerError) as exc:
            update_project_meta(tmp_path, "PROJ-VAL", bad)
        assert exc.value.code == "INVALID_PARAM"
        assert exc.value.status == 400


# ---------------------------------------------------------------- collect_studio_ledger


class _FakeJobManager:
    def __init__(self, jobs: list[dict[str, Any]]) -> None:
        self._jobs = jobs

    def list_jobs(self) -> list[dict[str, Any]]:
        return list(self._jobs)


def test_collect_studio_ledger_empty_boundaries(tmp_path: Path) -> None:
    # 无 projects/ 目录
    empty1 = collect_studio_ledger(tmp_path)
    assert empty1["projects"] == []
    assert empty1["recentRevisions"] == []
    assert empty1["summary"]["totalProjects"] == 0
    assert empty1["summary"]["totalCostUsd"] == 0.0
    assert empty1["summary"]["jobSuccessRate"] is None

    # 存在隐藏目录与无 project.json 的目录，均应跳过
    (tmp_path / "projects" / ".hidden").mkdir(parents=True)
    (tmp_path / "projects" / "ORPHAN-DIR").mkdir(parents=True)
    empty2 = collect_studio_ledger(tmp_path, _FakeJobManager([]))
    assert empty2["projects"] == []
    assert empty2["summary"]["totalProjects"] == 0
    assert empty2["summary"]["jobsTotal"] == 0
    assert empty2["summary"]["jobSuccessRate"] is None


def test_collect_studio_ledger_aggregation_accuracy(tmp_path: Path) -> None:
    # 项目 A：approved、2 次导出、1 个有效交付物 + 1 个无效交付目录、2 条修订（含 REV 与 ledger 去重）
    pa = tmp_path / "projects" / "PROJ-A"
    _write_json(
        pa / "project.json",
        {
            "projectId": "PROJ-A",
            "title": "项目甲",
            "status": "approved",
            "engine": "hyperframes",
            "exports": [{"version": "v001"}, {"version": "v002"}],
            "tags": ["标杆"],
            "updatedAt": "2026-12-07T09:00:00",
        },
    )
    _write_json(pa / "deliverables" / "v001" / "delivery-manifest.json", {"version": "v001", "draft": False})
    (pa / "deliverables" / "v002-incomplete").mkdir(parents=True)  # 无 manifest，不计入
    (pa / "deliverables" / "v003-broken").mkdir(parents=True)
    (pa / "deliverables" / "v003-broken" / "delivery-manifest.json").write_text("{bad json", encoding="utf-8")
    _write_json(
        pa / "review" / "feedback.json",
        {
            "items": [
                {"id": "FB-1", "status": "open", "comment": "a"},
                {"id": "FB-2", "status": "reopened", "comment": "b"},
                {"id": "FB-3", "status": "fixed", "comment": "c"},
                {"id": "FB-4", "status": "resolved", "comment": "d"},
            ]
        },
    )
    _write_json(
        pa / "review" / "revisions" / "REV-001.json",
        {
            "id": "REV-001",
            "status": "done",
            "startedAt": "2026-12-07T08:00:00",
            "model": "claude-sonnet",
            "costUsd": 0.42,
            "wallSec": 15.2,
            "feedbackIds": ["FB-1", "FB-3"],
        },
    )
    # *.agent.json 不应重复计入
    _write_json(pa / "review" / "revisions" / "REV-001.agent.json", {"results": []})
    _write_json(
        pa / "review" / "revisions" / "REV-002.json",
        {
            "id": "REV-002",
            "status": "done-with-warnings",
            "startedAt": "2026-12-07T08:30:00",
            "costUsd": "unknown",
            "wallSec": 8.3,
            "feedbackIds": ["FB-2"],
        },
    )
    _write_json(
        pa / "runs" / "effort-ledger.json",
        {
            "version": 1,
            "cohort": "s4-reuse",
            "reviewerScore": {"weighted": 4.4, "minDim": 4.1},
            "userApproved": True,
            "agentRevisions": [
                # 与 REV-001 同 ID，不应重复累计成本/耗时
                {"revisionId": "REV-001", "at": "2026-12-07T08:00:30", "costUsd": 0.42, "wallSec": 15.2},
            ],
        },
    )

    # 项目 B：已归档、生成 22 条修订测试 recentRevisions 最多 20 条与倒序截断
    pb = tmp_path / "projects" / "PROJ-B"
    _write_json(
        pb / "project.json",
        {
            "projectId": "PROJ-B",
            "title": "项目乙",
            "status": "awaiting_review",
            "archived": True,
            "archivedAt": "2026-12-06T10:00:00",
            "exports": [{"version": "v001"}],
            "updatedAt": "2026-12-06T10:00:00",
        },
    )
    for idx in range(1, 22):
        _write_json(
            pb / "review" / "revisions" / f"REV-{idx:03d}.json",
            {
                "id": f"REV-{idx:03d}",
                "status": "done",
                "startedAt": f"2026-12-06T12:{idx:02d}:00",
                "costUsd": 0.1,
                "wallSec": 2.0,
                "feedbackIds": [],
            },
        )

    jobs = [
        {"id": "J1", "status": "done"},
        {"id": "J2", "status": "done-with-warnings"},
        {"id": "J3", "status": "failed"},
        {"id": "J4", "status": "cancelled"},
        {"id": "J5", "status": "interrupted"},
        {"id": "J6", "status": "needs-attention"},
        {"id": "J7", "status": "running"},
    ]
    ledger = collect_studio_ledger(tmp_path, _FakeJobManager(jobs))
    summary = ledger["summary"]

    assert summary["totalProjects"] == 2
    assert summary["activeProjects"] == 1
    assert summary["archivedProjects"] == 1
    assert summary["approvedProjects"] == 1
    assert summary["byStatus"] == {"approved": 1, "awaiting_review": 1}
    assert summary["totalExports"] == 3
    assert summary["totalDeliverables"] == 1
    assert summary["totalRevisions"] == 23
    assert summary["totalCostUsd"] == pytest.approx(0.42 + 21 * 0.1, abs=1e-6)
    assert summary["unknownCostRevisions"] == 1
    assert summary["totalWallSec"] == pytest.approx(15.2 + 8.3 + 21 * 2.0, abs=0.1)
    assert summary["openFeedbackCount"] == 2
    assert summary["fixedFeedbackCount"] == 1
    assert summary["jobsTotal"] == 7
    assert summary["jobsSucceeded"] == 2
    assert summary["jobsFailed"] == 4
    assert summary["jobsRunning"] == 1
    assert summary["jobSuccessRate"] == 28.6

    # 活跃项目排在归档项目之前
    assert [p["projectId"] for p in ledger["projects"]] == ["PROJ-A", "PROJ-B"]
    pa_row = ledger["projects"][0]
    assert pa_row["deliverableCount"] == 1
    assert pa_row["openFeedbackCount"] == 2
    assert pa_row["fixedFeedbackCount"] == 1
    assert pa_row["verifiedFeedbackCount"] == 1
    assert pa_row["cohort"] == "s4-reuse"
    assert pa_row["reviewerScoreWeighted"] == 4.4
    assert pa_row["userApproved"] is True
    assert pa_row["costUsd"] == 0.42
    assert pa_row["unknownCostRevisions"] == 1

    # recentRevisions 最多 20 条且按 startedAt 倒序
    recent = ledger["recentRevisions"]
    assert len(recent) == 20
    started_list = [r["startedAt"] for r in recent]
    assert started_list == sorted(started_list, reverse=True)
    assert recent[0]["projectId"] == "PROJ-A"
    assert recent[0]["revisionId"] == "REV-002"
    assert recent[0]["costUsd"] == "unknown"
    assert recent[1]["revisionId"] == "REV-001"
    assert recent[1]["costUsd"] == 0.42


# ── S13-T1：没有 project.json 的导演手工项目用旁挂元数据归档与打标签 ──

def _make_legacy_director(root: Path, pid: str = "PROJECT-LEGACY-DIRECTOR") -> Path:
    proj = root / "projects" / pid
    (proj / "assets").mkdir(parents=True)
    (proj / "output_video.html").write_text("<html><head><title>手工导演片</title></head></html>", encoding="utf-8")
    (proj / "STYLE_PACK.md").write_text("STYLE-002@1.0.0", encoding="utf-8")
    (proj / "assets" / "a.svg").write_text("<svg/>", encoding="utf-8")
    return proj


def test_legacy_director_meta_archive_tags_and_unarchive(tmp_path: Path) -> None:
    from tools import workbench_api
    from tools._fingerprint import director_fingerprint

    proj = _make_legacy_director(tmp_path)
    fp_before = director_fingerprint(proj)

    res = update_project_meta(tmp_path, proj.name, {"archived": True, "tags": ["标杆"], "notes": "S13 归档"})
    assert res["ok"] is True
    assert res["project"]["archived"] is True and res["project"]["archivedAt"]
    assert not (proj / "project.json").exists()  # 不补写 project.json，推断逻辑不变
    side = json.loads((proj / "workbench-meta.json").read_text(encoding="utf-8"))
    assert set(side) <= {"title", "archived", "archivedAt", "tags", "notes", "updatedAt"}
    assert director_fingerprint(proj) == fp_before  # 旁挂文件不进导演指纹

    row = next(r for r in workbench_api.list_projects(tmp_path) if r["projectId"] == proj.name)
    assert row["archived"] is True and row["tags"] == ["标杆"] and row["notes"] == "S13 归档"
    assert row["inferred"] is True and row["engine"] == "html-director"
    assert row["title"] == "手工导演片"  # 未改 title 时沿用推断值

    res2 = update_project_meta(tmp_path, proj.name, {"archived": False})
    assert res2["project"]["archived"] is False and "archivedAt" not in res2["project"]
    row2 = next(r for r in workbench_api.list_projects(tmp_path) if r["projectId"] == proj.name)
    assert row2["archived"] is False and row2["tags"] == ["标杆"]


@pytest.mark.parametrize("patch", [{"engine": "hyperframes"}, {"alpha": True}, {"previewBackground": "#808080"}])
def test_legacy_director_meta_rejects_engine_fields(tmp_path: Path, patch: dict[str, Any]) -> None:
    proj = _make_legacy_director(tmp_path)
    with pytest.raises(LedgerError) as exc:
        update_project_meta(tmp_path, proj.name, patch)
    assert exc.value.code == "UNSUPPORTED_PROJECT"
    assert not (proj / "workbench-meta.json").exists()


def test_dir_without_project_json_or_director_html_still_unsupported(tmp_path: Path) -> None:
    (tmp_path / "projects" / "PROJ-EMPTY").mkdir(parents=True)
    with pytest.raises(LedgerError) as exc:
        update_project_meta(tmp_path, "PROJ-EMPTY", {"archived": True})
    assert exc.value.code == "UNSUPPORTED_PROJECT"


def test_sidecar_ignored_when_project_json_exists(tmp_path: Path) -> None:
    from tools import workbench_api

    proj = tmp_path / "projects" / "PROJ-REAL"
    _write_json(proj / "project.json", {"projectId": "PROJ-REAL", "title": "真项目", "status": "created"})
    _write_json(proj / "workbench-meta.json", {"archived": True, "title": "旁挂不该生效"})
    row = next(r for r in workbench_api.list_projects(tmp_path) if r["projectId"] == "PROJ-REAL")
    assert row["archived"] is False and row["title"] == "真项目"
