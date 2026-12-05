from tools import hf_check as hc


def sec(errors=0, warnings=0, findings=None, **kw):
    return {"ok": errors == 0, "errorCount": errors, "warningCount": warnings, "findings": findings or [], **kw}


def report(**over):
    r = {"ok": True, "browserSkipped": False, "lint": sec(), "runtime": sec(), "layout": sec(),
         "motion": sec(enabled=False), "contrast": sec(enabled=True), "craft": sec(enabled=True), "audio": sec()}
    r.update(over)
    return r


SAFE = {"severity": "warning", "code": "outside_safe_zone", "selector": "#t", "time": 1.0,
        "message": '<div> "x" is outside the safe area: TikTok (right edge).'}
OVER = {"severity": "warning", "code": "content_overlap", "selector": "#a", "time": 2.0, "message": "overlap"}


def states(res):
    return {c.name: c.state for c in res.checks}


def test_clean_report_passes_and_motion_not_tested():
    res = hc.summarize(report(), platforms=[])
    s = states(res)
    assert s["lint"] == "pass" and s["motion"] == "not-tested"
    assert res.final_status() == "needs-review"  # 未测项不得视为通过


def test_motion_enabled_counts():
    res = hc.summarize(report(motion=sec(enabled=True)), platforms=[])
    assert res.final_status() == "pass"


def test_browser_skipped_fails():
    res = hc.summarize(report(browserSkipped=True), platforms=[])
    assert res.final_status() == "fail"


def test_platform_safe_zone_escalated_only_for_declared_platform():
    r = report(layout=sec(warnings=2, findings=[SAFE, OVER]), motion=sec(enabled=True))
    res = hc.summarize(r, platforms=["tiktok"])
    codes = {(i["code"], i["severity"]) for i in res.issues}
    assert ("PLATFORM_SAFE_ZONE", "blocking") in codes
    assert ("content_overlap", "warning") in codes
    assert res.final_status() == "fail"
    res2 = hc.summarize(r, platforms=["shorts"])
    assert res2.final_status() == "pass"


def test_section_errors_fail():
    bad = {"severity": "error", "code": "text_overflow", "selector": "#x", "time": 3, "message": "overflow"}
    res = hc.summarize(report(layout=sec(errors=1, findings=[bad]), motion=sec(enabled=True)), platforms=[])
    assert states(res)["layout"] == "fail"
    assert res.issues[0]["code"] == "text_overflow"


def test_safe_zone_flag():
    assert hc.safe_zone_flag([]) == "off"
    assert hc.safe_zone_flag(["tiktok"]) == "tiktok"
    assert hc.safe_zone_flag(["tiktok", "shorts"]) is None  # 默认三平台全测，再按声明过滤


def _sb(cues, total=333, fps=30):
    return {"fps": fps, "scenes": [{"shots": [
        {"shotId": "S001", "startFrame": 0, "endFrameExclusive": 173, "cues": cues[:1]},
        {"shotId": "S002", "startFrame": 173, "endFrameExclusive": total, "cues": cues[1:]}]}]}


def test_steady_times_after_each_cue_by_frame_and_within_last_frame():
    # cue 后 15 帧为稳态采样点；超出末帧的收到末帧；末帧本身必采；按帧号换算秒，去重排序
    sb = _sb([{"name": "a", "frame": 39}, {"name": "b", "frame": 271}, {"name": "c", "frame": 325}])
    assert hc.steady_times(sb) == [1.8, 9.533, 11.067]


def test_steady_times_stop_before_next_cue():
    # 稳态点不得落进下一个 cue 的动画：170 号 cue 后 15 帧会进入 179 号 cue 的退场，应收到 178
    sb = _sb([{"name": "a", "frame": 170}, {"name": "b", "frame": 179}])
    assert hc.steady_times(sb)[:2] == [5.933, 6.467]


def test_chunks_respect_contrast_cap():
    assert hc.chunks([1, 2, 3, 4, 5, 6, 7], 5) == [[1, 2, 3, 4, 5], [6, 7]]


def test_contrast_steady_check_merges_runs():
    runs = [{"contrast": {"samples": [1.8, 3.867], "checked": 10, "passed": 10, "findings": []}},
            {"contrast": {"samples": [9.533], "checked": 4, "passed": 3,
                          "findings": [{"code": "low_contrast", "severity": "warning", "selector": "#x", "time": 9.533,
                                        "message": "2.1:1"}]}}]
    res = hc.Result(tool="t")
    hc.merge_steady(res, runs)
    c = {x["name"]: x for x in res.to_dict()["checks"]}["contrast-steady"]
    assert c["state"] == "pass" and c["value"] == {"sampleTimes": [1.8, 3.867, 9.533], "checked": 14, "passed": 13,
                                                   "warnings": 1, "errors": 0}
    assert res.issues[0]["code"] == "low_contrast" and res.issues[0]["section"] == "contrast-steady"


def test_steady_times_custom_settle():
    sb = _sb([{"name": "a", "frame": 0}, {"name": "b", "frame": 200}])
    assert hc.steady_times(sb, settle_frames=30) == [1.0, 7.667, 11.067]
