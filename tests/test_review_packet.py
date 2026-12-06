import json

from tools import review_packet as rp


def test_timecodes_strip_director_intent():
    sb = {"fps": 30, "scenes": [{"concept": "导演意图", "shots": [
        {"shotId": "S001", "startFrame": 0, "endFrameExclusive": 10, "purpose": "自评", "scriptText": "x",
         "displayText": "y", "cues": [{"name": "a", "frame": 3, "anchor": {"token": 0, "text": "x"}}]}]}]}
    tc = rp.timecodes(sb)
    dumped = str(tc)
    assert "导演意图" not in dumped and "自评" not in dumped
    assert tc["shots"][0]["cues"] == [{"name": "a", "frame": 3, "anchorText": "x"}]


def test_hf_coverage_reports_counts():
    cov = rp.hf_coverage({"contrast": {"checked": 22, "passed": 22, "samples": 5},
                          "motion": {"specPath": "/a/index.motion.json", "samples": 223, "enabled": True}})
    assert cov["contrast"]["auto"]["checked"] == 22 and cov["motion"]["assertionsFile"] == "index.motion.json"


def test_timecodes_keep_declared_tail_hold():
    # 尾部静帧是否有意须让复核员可见（v006 复核：复核包无 storyboard，无法判断尾留是否有意）
    sb = {"fps": 30, "tailNote": "尾留 33 帧", "endHold": {"frames": 33, "reason": "末行停留"},
          "scenes": [{"shots": [{"shotId": "S001", "startFrame": 0, "endFrameExclusive": 10}]}]}
    tc = rp.timecodes(sb)
    assert tc["tailNote"] == "尾留 33 帧" and tc["endHold"]["frames"] == 33


def test_hf_coverage_lists_assertions_and_steady_contrast():
    report = {"contrast": {"checked": 30, "passed": 26, "samples": [0, 6.217],
                           "findings": [{"time": 6.217, "severity": "warning"}, {"time": 1.0, "severity": "info"}]},
              "motion": {"specPath": "/a/index.motion.json", "samples": 223, "enabled": True}}
    motion = {"assertions": [{"kind": "appearsBy", "selector": "#a", "bySec": 1.8}]}
    result = {"checks": [{"name": "contrast-steady", "state": "pass",
                          "value": {"sampleTimes": [1.8], "checked": 5, "passed": 5, "warnings": 0, "errors": 0}}]}
    cov = rp.hf_coverage(report, motion=motion, result=result)
    assert cov["motion"]["assertions"] == motion["assertions"]
    assert cov["contrast"]["auto"]["warnings"] == 1 and cov["contrast"]["auto"]["sampleTimes"] == [0, 6.217]
    assert cov["contrast"]["steady"]["sampleTimes"] == [1.8]


MOTION_MD = """## 9. 逐镜时间表

| 镜头 | 时间码 | 镜长 | 台词 | 表达目的 | 过程帧 | 运动过程 |
|---|---|---|---|---|---|---|
| 00 | 0.00–20.96 | 21.0 s | 台词甲 | 目的 | process/a-floor、a-card、a-bluesq | 运动 |
| 01 | 20.96–34.09 | 13.1 s | 台词乙 | 目的 | process/b-label | 运动 |
| 02 | 34.09–39.09 | 5.0 s | 台词丙 | 目的 | keyframes/shot-02.jpg | 运动 |

## 10. 风格 DNA

### GEN-001 色彩系统
- observation：冷灰底
- verification：对照色调

### GEN-002 黑标签
- observation：标签揭示

### GEN-003 人物卡
- observation：抠像
"""


def test_process_dirs_from_shot_table():
    assert rp.process_dirs(MOTION_MD, 0) == ["a-floor", "a-card", "a-bluesq"]
    assert rp.process_dirs(MOTION_MD, 1) == ["b-label"]
    assert rp.process_dirs(MOTION_MD, 2) == []      # 只有关键帧的镜头没有过程帧


def test_gen_sections_extracts_only_requested():
    text = rp.gen_sections(MOTION_MD, ["GEN-001", "GEN-003"])
    assert "### GEN-001 色彩系统" in text and "### GEN-003 人物卡" in text
    assert "GEN-002" not in text and "台词甲" not in text


def test_strip_conclusion_removes_self_assessment():
    from tools import compare_repro as cr
    md = "# 对照\n\n| 表 |\n\n## 结论\n\n" + cr.CONCLUSION_MARK + "\n\n| 版式 | equivalent | 模型自评 |\n"
    out = rp.strip_conclusion(md)
    assert "| 表 |" in out and "模型自评" not in out and "equivalent" not in out and cr.CONCLUSION_MARK not in out


def test_alignment_result_follows_selected_engine():
    assert rp.alignment_result_rel({"timing": {"aligner": {"engine": "whisperx"}}}) == "checks/align/whisperx.result.json"
    assert rp.alignment_result_rel({}) == "checks/align/funasr.result.json"


def test_build_compare_blind_packet_hides_identity_and_key(tmp_path):
    from tools import compare_repro as cr

    pa = tmp_path / "PROJECT-S2-MIG-3"
    pb = tmp_path / "PROJECT-S2-EVOLVE"
    for p, txt in ((pa, "脚本正文"), (pb, "脚本正文")):
        (p / "previews").mkdir(parents=True)
        (p / "inputs").mkdir(parents=True)
        (p / "previews/contact-sheet.png").write_bytes(b"PNG-CS")
        (p / "inputs/script.txt").write_text(txt, encoding="utf-8")

    cdir = tmp_path / "compare"
    local = cdir / "local"
    local.mkdir(parents=True)
    (local / "blind-pairs.png").write_bytes(b"PNG-PAIRS")
    (local / "blind-key.json").write_text(json.dumps({
        "seed": 7,
        "X": {"slot": "b", "label": "PROJECT-S2-EVOLVE (v001)", "projectDir": str(pb)},
        "Y": {"slot": "a", "label": "PROJECT-S2-MIG-3 (v001)", "projectDir": str(pa)},
    }), encoding="utf-8")
    (local / "blind-compare.json").write_text(json.dumps({
        "blind": True,
        "variants": {"X": {"name": "Version X", "durationSec": 10.0}, "Y": {"name": "Version Y", "durationSec": 10.0}},
        "look": {"same_look": True},
    }), encoding="utf-8")
    (local / "blind-compare.md").write_text(
        "# 双版本盲序对照\n\n| 指标 | Version X | Version Y |\n|---|---|---|\n| 时长 | 10.0 | 10.0 |\n\n"
        "## 结论\n\n" + cr.CONCLUSION_MARK + "\n\n| 内容表达 | better | 模型自评不应入包 |\n",
        encoding="utf-8",
    )

    res = rp.build_compare(cdir)
    assert res.final_status() == "pass", res.issues
    pkt = local / "review-packet-compare"
    assert not (pkt / "blind-key.json").exists()
    for name in ("pairs-X-vs-Y.png", "contact-sheet-X.png", "contact-sheet-Y.png",
                 "compare-metrics.md", "compare.json", "check-summary.json", "script.txt"):
        assert (pkt / name).exists(), name

    bundled_text = "\n".join(
        f.read_text(encoding="utf-8") for f in pkt.iterdir() if f.suffix in (".md", ".json", ".txt")
    )
    for leak in ("PROJECT-S2-MIG-3", "PROJECT-S2-EVOLVE", "faithful", "evolve", "模型自评不应入包", "blind-key"):
        assert leak not in bundled_text
