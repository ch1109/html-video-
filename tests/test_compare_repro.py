import json

import pytest

from tools import compare_repro as cr


def test_to_repro_time_scales_linearly():
    # 原段 10 s、复刻 12 s：原段相对 5 s 对应复刻 6 s
    assert cr.to_repro_time(5.0, ref_dur=10.0, repro_dur=12.0) == pytest.approx(6.0)
    assert cr.to_ref_time(6.0, ref_dur=10.0, repro_dur=12.0) == pytest.approx(5.0)


def test_window_events_relative_and_long_windows_marked_continuous():
    m = {"start": 100.0, "windows": [
        {"start": 100.5, "end": 101.0, "what": ["appear r1c1"]},
        {"start": 102.0, "end": 106.5, "what": ["change r0c0"]},   # 4.5 s：连续运动，不参与配对
        {"start": 107.0, "end": 107.2, "what": ["cut"]},
    ]}
    ev, cont = cr.window_events(m, origin=100.0, max_window=2.0)
    assert [e["t"] for e in ev] == pytest.approx([0.5, 7.0])
    assert ev[1]["what"] == ["cut"]
    assert cont == [{"start": pytest.approx(2.0), "end": pytest.approx(6.5), "what": ["change r0c0"]}]


def test_pair_events_in_order_with_tolerance_and_unpaired_listed():
    ref = [1.0, 2.0, 5.0, 9.0]
    rep = [1.1, 4.6, 5.1, 12.0]
    out = cr.pair_events(ref, rep, tol=0.6, fps=30)
    assert [(p["ref"], p["repro"]) for p in out["pairs"]] == [(1.0, 1.1), (5.0, 5.1)]
    assert out["pairs"][0]["deltaFrames"] == 3
    assert out["unpairedRef"] == [2.0, 9.0]
    assert out["unpairedRepro"] == [4.6, 12.0]
    # 每个事件要么配对、要么列为未配对（R4.5）
    n_ref = len(out["pairs"]) + len(out["unpairedRef"])
    n_rep = len(out["pairs"]) + len(out["unpairedRepro"])
    assert (n_ref, n_rep) == (len(ref), len(rep))


def test_pair_events_does_not_cross_pair():
    # 顺序配对：不能让后面的原片事件去配前面的复刻事件
    out = cr.pair_events([1.0, 1.4], [1.3], tol=0.5, fps=30)
    assert len(out["pairs"]) == 1 and out["pairs"][0]["ref"] == 1.4
    assert out["unpairedRef"] == [1.0]


def test_merge_moments_dedupes_and_caps():
    ts = [0.0, 0.1, 1.0, 1.05, 3.0, 5.0, 7.0]
    assert cr.merge_moments(ts, min_gap=0.4, cap=10) == [0.0, 1.0, 3.0, 5.0, 7.0]
    capped = cr.merge_moments([i * 1.0 for i in range(20)], min_gap=0.4, cap=5)
    assert len(capped) == 5 and capped[0] == 0.0 and capped[-1] == 19.0


def test_rhythm_metrics():
    m = {"duration": 10.0, "windows": [{"start": 0, "end": 1}, {"start": 2, "end": 3}, {"start": 4, "end": 9}],
         "holds": [{"t": 1, "seconds": 1.0}, {"t": 3, "seconds": 0.5}, {"t": 9, "seconds": 2.0}]}
    r = cr.rhythm(m)
    assert r["windows"] == 3 and r["windowsPerSec"] == pytest.approx(0.3)
    assert r["holdMedianSec"] == pytest.approx(1.0) and r["holdLongestSec"] == pytest.approx(2.0)


def test_render_md_has_verdict_placeholders_and_lists_every_event():
    data = {
        "segment": "B", "ref": {"rangeSec": [20.957, 34.087], "durationSec": 13.13}, "repro": {"path": "x.mp4", "durationSec": 14.0},
        "events": {"pairs": [{"ref": 1.0, "repro": 1.1, "deltaFrames": 3, "refWhat": ["appear"], "reproWhat": ["appear"]}],
                   "unpairedRef": [2.0], "unpairedRepro": [4.6], "continuousRef": [], "continuousRepro": []},
        "rhythm": {"ref": {"windows": 3, "windowsPerSec": 0.2, "holdMedianSec": 1, "holdLongestSec": 2},
                   "repro": {"windows": 4, "windowsPerSec": 0.3, "holdMedianSec": 0.9, "holdLongestSec": 1.5}},
        "look": {"luma_ratio": 1.03, "contrast_ratio": 0.94, "saturation_ratio": 0.85, "warmth_diff": -0.9, "same_look": True},
        "curves": [],
        "local": {"sideBySide": "local/side-by-side.mp4", "pairs": "local/pairs.png"},
    }
    md = cr.render_md(data)
    assert "unverified" in md
    assert "2.00" in md and "4.60" in md          # 未配对事件逐个列出
    assert "+3" in md                              # 帧偏差带符号
    assert "local/side-by-side.mp4" in md and "不入库" in md


def test_parse_curve_spec_roundtrip(tmp_path):
    spec = [{"name": "bluesq", "ref": {"from": 8.7, "to": 9.6, "roi": [100, 200, 300, 260]},
             "repro": {"from": 8.9, "roi": [200, 400, 620, 540]}}]
    p = tmp_path / "curves.json"
    p.write_text(json.dumps(spec), encoding="utf-8")
    args = cr.curve_args(cr.load_curves(p)[0], ref="r.mp4", repro="p.mp4", ref_start=0.0)
    assert args[:2] == ["curve", "r.mp4"]
    assert args[args.index("--compare") + 1] == "p.mp4"
    assert args[args.index("--roi") + 1] == "100,200,300,260"
    assert args[args.index("--compare-roi") + 1] == "200,400,620,540"
    assert args[args.index("--compare-start") + 1] == "8.9"


def test_load_curves_rejects_bad_roi(tmp_path):
    p = tmp_path / "c.json"
    p.write_text(json.dumps([{"name": "x", "ref": {"from": 1, "to": 2, "roi": [1, 2, 3]}, "repro": {"from": 1, "roi": [1, 2, 3, 4]}}]))
    with pytest.raises(ValueError):
        cr.load_curves(p)


def test_keep_conclusion_preserves_human_verdict_on_rerun():
    new = "# 新表格\n\n" + cr.CONCLUSION_MARK + "\n\n| 版式 | unverified | |\n"
    old = "# 旧表格\n\n" + cr.CONCLUSION_MARK + "\n\n| 版式 | equivalent | 网点与色块一致 |\n"
    merged = cr.keep_conclusion(new, old)
    assert merged.startswith("# 新表格") and "equivalent" in merged and "unverified" not in merged
    assert cr.keep_conclusion(new, None) == new


def test_curve_rows_from_compare_output():
    d = {"compare": [{"prop": "x", "duration_frames": "13 → 17", "ease": "power1.out → power1.out", "same_family": True,
                      "overshoot_pct": "0 → 0", "curve_rmse": 0.05}], "reference": [], "yours": []}
    rows = cr.curve_rows(d)
    assert rows == [{"prop": "x", "frames": "13 → 17", "ease": "power1.out → power1.out", "overshoot": "0 → 0",
                     "sameFamily": True, "rmse": 0.05}]
    assert cr.curve_rows({}) == []
