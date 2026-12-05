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
