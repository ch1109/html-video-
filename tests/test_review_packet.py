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
    assert cov["contrast"]["elementsChecked"] == 22 and cov["motion"]["assertionsFile"] == "index.motion.json"
