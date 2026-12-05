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
