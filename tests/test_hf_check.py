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
