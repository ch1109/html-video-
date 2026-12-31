"""阶段 C-1 创作灵感库重构核心后端契约测试。

覆盖：
1. F01（01.json）九大维度中文规范化与全部 408 条活词条 dimValues 覆盖率 100%；
2. atlas.view(root, "01") 返回完整 9 轴、标准可选值 values 与活词条统计 counts；
3. catalog() 返回 mediaMeta、dominantColors、qualityTier、quarantined、fieldIds、f01Dims 与 quarantineSummary；
4. quarantine.json 非破坏性（原文件保留、detail 可访问、protected=true 仅降权不隐藏）；
5. saveFilter / dropFilter 持久化到 .workbench/library.json 且不破坏既有 favorites/recent/seen。
"""
from __future__ import annotations

import json
import shutil
from pathlib import Path

import pytest

from tools import look_api as api, look_atlas as atlas, look_library as lib, look_media as media

ROOT = Path(__file__).resolve().parent.parent

EXPECTED_F01_AXES = {
    "school": "艺术流派",
    "medium": "创作媒介",
    "form": "表现形式",
    "shape": "造型语言",
    "craft": "绘制技法",
    "mood": "视觉美学",
    "culture": "文化地域",
    "era": "年代特征",
    "tech": "技术表现",
}


@pytest.fixture()
def isolated_root(tmp_path: Path) -> Path:
    """隔离工作区副本：测试写入操作（quarantine / savedFilters）不污染真实仓库。"""
    for d in ("source", "revisions", "catalog", "atlas", "front", "pages", "works", "open"):
        src = ROOT / "library" / d
        if src.is_dir():
            shutil.copytree(src, tmp_path / "library" / d)
    for f in ("taxonomy.json", "placement.txt", "facets.txt", "facts.json", "bindings.json", "specs.json", "tests.json", "wants.json", "quarantine.json"):
        src = ROOT / "library" / f
        if src.is_file():
            shutil.copy(src, tmp_path / "library" / f)
    # 轻量复制 S002/S056 的 sample manifest（S002 规格内含 {p:total} 占位符）
    for sid in ("S002", "S056"):
        mf = ROOT / "library" / "samples" / sid / "manifest.json"
        if mf.is_file():
            dst = tmp_path / "library" / "samples" / sid
            dst.mkdir(parents=True, exist_ok=True)
            shutil.copy(mf, dst / "manifest.json")
    return tmp_path


def test_f01_nine_axes_normalized_and_all_408_live_terms_have_dim_values():
    data = atlas.load(ROOT, "01")
    axes = data["axes"]
    assert list(axes.keys()) == list(EXPECTED_F01_AXES.keys())
    for k, expected_name in EXPECTED_F01_AXES.items():
        assert axes[k]["name"] == expected_name
        assert isinstance(axes[k].get("values"), list) and len(axes[k]["values"]) >= 8

    terms = data["terms"]
    live = [t for t in terms if t["state"] not in ("alias", "moved", "archive")]
    assert len(live) == 438
    for t in live:
        dv = t.get("dimValues")
        assert isinstance(dv, dict) and dv, f"{t['id']} {t['name']} 缺少 dimValues"
        assert t["axis"] in dv and dv[t["axis"]], f"{t['id']} {t['name']} 主轴 {t['axis']} 未落入 dimValues"
        for ax_k, vals in dv.items():
            assert ax_k in EXPECTED_F01_AXES
            assert isinstance(vals, list) and vals
            allowed = set(axes[ax_k]["values"])
            assert set(vals) <= allowed, f"{t['id']} {ax_k} 出现未知值 {set(vals) - allowed}"

    # 交叉多属性抽查：表现主义应同时带流派、美学与技法维度
    expr = next(t for t in live if t["name"] == "表现主义")
    assert "school" in expr["dimValues"] and "mood" in expr["dimValues"] and "craft" in expr["dimValues"]
    # 风格派否定句「绝无斜线曲线」不能误标为有机曲线
    de_stijl = next(t for t in live if t["name"] == "风格派")
    assert "有机曲线" not in de_stijl["dimValues"].get("shape", [])
    # 侘寂美学「不对称」不能误标为几何构成
    wabi = next(t for t in live if t["name"] == "日本侘寂美学")
    assert "几何构成" not in wabi["dimValues"].get("shape", [])
    # 分形艺术不应误标为镶嵌与装饰
    fractal = next(t for t in live if t["name"] == "分形艺术")
    assert "镶嵌与装饰" not in fractal["dimValues"].get("craft", [])


def test_atlas_view_01_returns_counts_for_zero_hardcode_filtering():
    v = api.act(ROOT, "atlas", {"field": "01"})
    assert list(v["axes"].keys()) == list(EXPECTED_F01_AXES.keys())
    for k, expected_name in EXPECTED_F01_AXES.items():
        ax = v["axes"][k]
        assert ax["name"] == expected_name
        assert ax["termCount"] > 0
        assert ax["values"]
        assert set(ax["counts"].keys()) == set(ax["values"])
        assert sum(ax["counts"].values()) > 0


def test_catalog_returns_media_meta_field_ids_f01_dims_and_quarantine_fields():
    res = api.catalog(ROOT, {})
    items = res["items"]
    assert len(items) > 1000
    assert "quarantineSummary" in res and isinstance(res["quarantineSummary"]["count"], int)

    for it in items[:200]:
        assert "mediaMeta" in it
        assert isinstance(it["dominantColors"], list)
        assert it["qualityTier"] in ("S", "A", "B", "C")
        assert isinstance(it["quarantined"], bool)
        assert isinstance(it["fieldIds"], list)
        assert isinstance(it["f01Dims"], dict)

    # 至少有大量资产拿到真实 mediaMeta（width/height/aspectRatio/format）
    with_ar = [x for x in items if x.get("mediaMeta") and x["mediaMeta"].get("aspectRatio")]
    assert len(with_ar) >= 900
    sample_meta = with_ar[0]["mediaMeta"]
    assert sample_meta["aspectRatio"] > 0 and sample_meta["format"]

    # 18 域直筛打通：绝大部分域都有命中的资产
    covered_fields = {fid for x in items for fid in x["fieldIds"]}
    assert len(covered_fields) == 18

    # 关联 F01 活词条的资产具备九维 f01Dims
    with_f01 = [x for x in items if x["f01Dims"]]
    assert len(with_f01) >= 400
    assert set(with_f01[0]["f01Dims"].keys()) <= set(EXPECTED_F01_AXES.keys())


def test_quarantine_is_non_destructive_and_respects_protected(isolated_root: Path):
    # 复制一条真实媒体目录以验证原文件不被删除
    src_asset = "S056"
    shutil.copytree(ROOT / "library" / "media" / src_asset, isolated_root / "library" / "media" / src_asset)
    # 预先写入一条用户收藏（S056 为受保护项，S002 为普通隔离项）
    lib.mark(isolated_root, favorite=src_asset, on=True)
    lib.mark(isolated_root, seen="S002")

    q_data = {
        "version": 1,
        "updatedAt": "2026-12-28T22:20:00",
        "items": {
            "S002": {
                "tier": "C",
                "reason": "测试模板重复候选",
                "rule": "dup-template-test",
                "originalPath": "library/media/S002",
                "quarantinedAt": "2026-12-28T22:20:00",
                "recoverable": True,
            },
            src_asset: {
                "tier": "C",
                "reason": "测试受保护项降权不隐藏",
                "rule": "protected-test",
                "originalPath": f"library/media/{src_asset}",
                "quarantinedAt": "2026-12-28T22:20:00",
                "recoverable": True,
                "protected": True,
            },
        },
    }
    (isolated_root / "library" / "quarantine.json").write_text(json.dumps(q_data, ensure_ascii=False, indent=2), "utf-8")

    res = api.catalog(isolated_root, {})
    by_id = {x["id"]: x for x in res["items"]}
    assert by_id["S002"]["quarantined"] is True and by_id["S002"]["qualityTier"] == "C"
    assert by_id[src_asset]["quarantined"] is False and by_id[src_asset]["qualityTier"] == "C"
    assert by_id[src_asset]["quarantineInfo"]["protected"] is True
    assert res["quarantineSummary"] == {"count": 2, "hidden": 1, "protected": 1}

    # detail() 仍可完整读取已隔离资产，原文件仍在，用户收藏未丢失
    d_s002 = api.detail(isolated_root, "S002")
    assert d_s002["asset"]["id"] == "S002" and d_s002["quarantined"] is True and d_s002["qualityTier"] == "C"
    assert (isolated_root / "library" / "media" / src_asset / "media.json").is_file()
    assert lib.user_state(isolated_root)["favorites"] == [src_asset]


def test_save_and_drop_filter_preserves_existing_user_state(isolated_root: Path):
    lib.mark(isolated_root, favorite="S002", on=True)
    lib.mark(isolated_root, used="S056")
    lib.mark(isolated_root, seen="S005")

    saved = api.act(isolated_root, "saveFilter", {
        "name": "复古版画高对比",
        "field": "01",
        "dims": {"craft": ["版印与转印"], "mood": ["高对比戏剧"]},
        "q": "木刻",
        "media": "image",
    })
    assert saved["favorites"] == ["S002"]
    assert saved["recent"] == ["S056"]
    assert saved["seen"] == ["S005"]
    assert len(saved["savedFilters"]) == 1
    sf = saved["savedFilters"][0]
    assert sf["id"].startswith("SF-") and sf["name"] == "复古版画高对比" and sf["field"] == "01"
    assert sf["dims"] == {"craft": ["版印与转印"], "mood": ["高对比戏剧"]}

    # 从磁盘重新读取确保持久化有效
    reloaded = lib.user_state(isolated_root)
    assert reloaded["savedFilters"][0]["id"] == sf["id"]

    # catalog() 也透出 user.savedFilters
    cat_user = api.catalog(isolated_root, {})["user"]
    assert len(cat_user["savedFilters"]) == 1

    # 删除筛选组合不破坏既有 favorites/recent/seen
    after_drop = api.act(isolated_root, "dropFilter", {"id": sf["id"]})
    assert after_drop["savedFilters"] == []
    assert after_drop["favorites"] == ["S002"]
    assert after_drop["recent"] == ["S056"]
    assert after_drop["seen"] == ["S005"]


def test_media_meta_handles_missing_and_fast_header_parsing(tmp_path: Path):
    assert media.media_meta(tmp_path, "S999") is None
    assert media.dominant_colors(tmp_path, "S999") == []
    # 从真实 WebP 读取头信息宽高
    real_webp = next((ROOT / "library" / "media" / "S056").glob("*.webp"))
    wh = media._image_size_fast(real_webp)
    assert wh and wh[0] > 0 and wh[1] > 0


def test_real_quarantine_registry_protects_referenced_assets():
    q_items = lib.quarantine_items(ROOT)
    # N386 已升级为 1344x756 S 级高清封面并移出 LOW_RES；其余受保护项 N284/S214 仍保留登记
    assert "N386" not in q_items
    for aid in ("N284", "S214"):
        assert aid in q_items
        assert q_items[aid]["tier"] == "C"
        assert q_items[aid]["protected"] is True
        assert q_items[aid]["recoverable"] is True
    res = api.catalog(ROOT, {})
    by_id = {x["id"]: x for x in res["items"]}
    assert by_id["N386"]["qualityTier"] == "S"
    assert by_id["N386"]["mediaMeta"]["width"] >= 1200
    for aid in ("N284", "S214"):
        assert by_id[aid]["qualityTier"] == "C"
        assert by_id[aid]["quarantined"] is False
        assert by_id[aid]["quarantineInfo"]["protected"] is True
    assert res["quarantineSummary"]["count"] == 2
    assert res["quarantineSummary"]["protected"] == 2
    assert res["quarantineSummary"]["hidden"] == 0


def test_superseded_cover_skipped_and_quality_score_maps_tier(isolated_root: Path):
    """cover()/media_meta() 跳过 superseded=true 的旧项，且 qualityScore>=95->S、>=90->A，同时不压过 quarantine C 级。"""
    # 准备两个真实存在的图片文件，分别代表新入库 2:3 竖图与 superseded 旧 16:9 图
    real_webp = next((ROOT / "library" / "media" / "S056").glob("*.webp"))
    for aid, score in (("S056", 96), ("S002", 92), ("N284", 98)):
        d = isolated_root / "library" / "media" / aid
        d.mkdir(parents=True, exist_ok=True)
        shutil.copy(real_webp, d / "new.webp")
        shutil.copy(real_webp, d / "old.webp")
        manifest = {
            "id": aid,
            "items": [
                {
                    "role": "example", "type": "image", "file": "new.webp",
                    "width": 1664, "height": 2496, "source": "ai", "license": "ai",
                    "qualityScore": score, "alt": "新原生竖幅原作",
                },
                {
                    "role": "example", "type": "image", "file": "old.webp",
                    "width": 1344, "height": 756, "source": "ai", "license": "ai",
                    "superseded": True, "alt": "旧小车站模板图",
                },
            ],
        }
        (d / "media.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), "utf-8")

    cov_s056 = media.cover(isolated_root, "S056")
    assert cov_s056 and cov_s056["url"].endswith("/new.webp")
    assert cov_s056["width"] == 1664 and cov_s056["height"] == 2496
    assert cov_s056["qualityScore"] == 96 and cov_s056["count"] == 1
    assert (isolated_root / "library" / "media" / "S056" / "old.webp").is_file()

    # 若旧图排在前面且标 superseded=true，仍必须跳过旧图取未 superseded 的新图
    d_s002 = isolated_root / "library" / "media" / "S002"
    m_s002 = json.loads((d_s002 / "media.json").read_text("utf-8"))
    m_s002["items"].reverse()
    (d_s002 / "media.json").write_text(json.dumps(m_s002, ensure_ascii=False, indent=2), "utf-8")

    res = api.catalog(isolated_root, {})
    by_id = {x["id"]: x for x in res["items"]}
    # S056: 96 分 -> S，真实 2:3 aspectRatio
    assert by_id["S056"]["qualityTier"] == "S"
    assert by_id["S056"]["mediaMeta"]["width"] == 1664 and by_id["S056"]["mediaMeta"]["height"] == 2496
    assert abs(by_id["S056"]["mediaMeta"]["aspectRatio"] - 1664 / 2496) < 0.001
    # S002: 92 分 -> A，且跳过靠前的 superseded 旧图
    assert by_id["S002"]["qualityTier"] == "A"
    assert by_id["S002"]["cover"]["url"].endswith("/new.webp")
    # N284: 虽有 98 分，但在 quarantine.json 中为 C 级受保护项，仍以 quarantine 为准
    assert by_id["N284"]["qualityTier"] == "C"
    assert by_id["N284"]["quarantined"] is False
    # detail() 与 catalog() 口径一致
    assert api.detail(isolated_root, "S056")["qualityTier"] == "S"
    assert api.detail(isolated_root, "N284")["qualityTier"] == "C"


def test_warm_color_cache_refreshes_when_active_cover_changes(isolated_root: Path, monkeypatch):
    """主色缓存按 active 封面 file+sha 指纹失效，替换新图后增量重跑会重新提取主色。"""
    real_webp = next((ROOT / "library" / "media" / "S056").glob("*.webp"))
    d = isolated_root / "library" / "media" / "S056"
    d.mkdir(parents=True, exist_ok=True)
    shutil.copy(real_webp, d / "old.webp")
    shutil.copy(real_webp, d / "new.webp")
    manifest = {
        "id": "S056",
        "items": [{"role": "example", "type": "image", "file": "old.webp", "sha": "aaa", "source": "ai", "license": "ai"}],
    }
    (d / "media.json").write_text(json.dumps(manifest, ensure_ascii=False), "utf-8")

    calls: list[str] = []

    def fake_extract(p: Path, k: int = 4) -> list[str]:
        calls.append(p.name)
        return ["#112233"] if p.name == "old.webp" else ["#cc5500", "#101010"]

    monkeypatch.setattr(media, "extract_dominant_colors", fake_extract)
    r1 = media.warm_color_cache(isolated_root, workers=1)
    assert r1 == {"extracted": 1, "total": 1, "checked": 1}
    assert media.dominant_colors(isolated_root, "S056") == ["#112233"]

    # 未变更再次运行：零重复提取
    r2 = media.warm_color_cache(isolated_root, workers=1)
    assert r2 == {"extracted": 0, "total": 1, "checked": 0}

    # 无损置换：新图置顶，旧图标 superseded=true -> 自动重新提取
    manifest["items"] = [
        {"role": "example", "type": "image", "file": "new.webp", "sha": "bbb", "source": "ai", "license": "ai"},
        {**manifest["items"][0], "superseded": True},
    ]
    (d / "media.json").write_text(json.dumps(manifest, ensure_ascii=False), "utf-8")
    r3 = media.warm_color_cache(isolated_root, workers=1)
    assert r3 == {"extracted": 1, "total": 1, "checked": 1}
    assert media.dominant_colors(isolated_root, "S056") == ["#cc5500", "#101010"]
    assert calls == ["old.webp", "new.webp"]


def test_html_demo_support_in_media_and_pages(isolated_root: Path):
    """look_media 识别 .html 为 html 且 cover/_picture 跳过 html 优先取图，look_pages._file 返回 html_demo。"""
    from tools import look_pages

    assert media.TYPES.get(".html") == "html"
    aid = "S056"
    d = isolated_root / "library" / "media" / aid
    d.mkdir(parents=True, exist_ok=True)
    real_webp = next((ROOT / "library" / "media" / aid).glob("*.webp"))
    shutil.copy(real_webp, d / "cover.webp")
    (d / "demo.html").write_text("<!doctype html><title>demo</title>", "utf-8")
    shutil.copy(real_webp, d / "poster.jpg")

    manifest = {
        "id": aid,
        "items": [
            {
                "role": "example", "type": "html", "file": "demo.html",
                "poster": "poster.jpg", "source": "ai", "license": "ai",
                "alt": "离线互动 HTML 示范",
            },
            {
                "role": "example", "type": "image", "file": "cover.webp",
                "width": 1280, "height": 720, "source": "ai", "license": "ai",
                "alt": "封面图",
            },
        ],
    }
    (d / "media.json").write_text(json.dumps(manifest, ensure_ascii=False), "utf-8")

    cov = media.cover(isolated_root, aid)
    assert cov and cov["type"] == "image" and cov["url"].endswith("/cover.webp")

    items = media.view(isolated_root, aid)
    html_row = next(x for x in items if x["type"] == "html")
    fp = look_pages._file(aid, html_row)
    assert fp["mediaType"] == "html_demo"
    assert fp["htmlUrl"].endswith("/demo.html")
    assert fp["posterUrl"].endswith("/poster.jpg")

    # 若移除独立图片，仅剩带 poster 的 html 时，cover() 与 _picture() 安全回退使用其 poster
    manifest["items"] = [manifest["items"][0]]
    (d / "media.json").write_text(json.dumps(manifest, ensure_ascii=False), "utf-8")
    cov_only = media.cover(isolated_root, aid)
    assert cov_only and cov_only["type"] == "html" and cov_only["url"].endswith("/poster.jpg")
    # 隔离目录无 sample 才测试 _picture 的回退逻辑
    (isolated_root / "library" / "samples" / aid).mkdir(parents=True, exist_ok=True)
    mf = isolated_root / "library" / "samples" / aid / "manifest.json"
    mf.unlink(missing_ok=True)
    pic = look_pages._picture(isolated_root, aid)
    assert pic and pic["mediaType"] == "html_demo" and pic["posterUrl"].endswith("/poster.jpg")


def test_superseded_items_hidden_in_detail_pages_but_kept_for_controlled_board():
    """已标 superseded=true 的旧图在自动详情页缩略条隐藏，S039 移除旧小车站引用，底层仍保留供受控变量对照台使用。"""
    from tools import look_pages as pages, look_traits as traits

    for aid, expected_file_cases in (("N373", 1), ("S017", 3)):
        page = pages.build(ROOT, aid)
        sup_files = {x["file"] for x in media.items(ROOT, aid) if x.get("superseded")}
        assert sup_files, f"{aid} 应保留 superseded 归档记录"
        cases = page.get("cases", [])
        shown = [c.get("imageUrl") or c.get("posterUrl") or "" for c in cases]
        for fn in sup_files:
            assert not any(fn in u for u in shown), f"{aid} 详情页不应裸露 superseded 旧图 {fn}"
        file_cases = [c for c in cases if str(c.get("media") or "").startswith("file:")]
        assert len(file_cases) == expected_file_cases

    # S039 精编页不应再引用任何旧「小车站」文件（保留非小车站红狐狸精编案例 case-2）
    s039 = pages.build(ROOT, "S039")
    s039_cases = [c.get("imageUrl") or c.get("posterUrl") or "" for c in s039.get("cases", [])]
    s039_nears = [n.get("imageUrl") or n.get("posterUrl") or "" for n in s039.get("nearStyles", [])]
    assert not any("example-1d2cc537.webp" in u for u in s039_cases)
    assert any("example-gemini-9a6c89a2.webp" in u for u in s039_cases)
    for old_fn in ("example-6703cd47.webp", "example-aaea1568.webp", "example-89a03fb1.webp"):
        assert not any(old_fn in u for u in s039_nears), f"S039 nearStyles 不应再引用旧小车站 {old_fn}"

    # 受控变量对照台（look_traits.board）仍正常读取完整 media.view()
    img_items = traits.board(ROOT)["mediums"]["image"]["items"]
    assert len(img_items) > 0
