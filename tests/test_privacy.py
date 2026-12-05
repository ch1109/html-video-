from tools import _privacy, _hf


def test_all_known_telemetry_disabled():
    env = _privacy.privacy_env(base={"PYANNOTE_METRICS_ENABLED": "1"})
    assert env["PYANNOTE_METRICS_ENABLED"] == "0"
    assert env["HYPERFRAMES_NO_TELEMETRY"] == "1"
    assert env["HF_HUB_DISABLE_TELEMETRY"] == "1"
    assert env["DO_NOT_TRACK"] == "1"


def test_offline_by_default_and_explicit_download_still_no_telemetry():
    assert _privacy.privacy_env(base={})["HF_HUB_OFFLINE"] == "1"
    env = _privacy.privacy_env(offline=False, base={"HF_HUB_OFFLINE": "1"})
    assert "HF_HUB_OFFLINE" not in env and env["PYANNOTE_METRICS_ENABLED"] == "0"


def test_hf_env_reuses_privacy_env():
    env = _hf.hf_env()
    assert env["HYPERFRAMES_NO_TELEMETRY"] == "1" and env["PYANNOTE_METRICS_ENABLED"] == "0"
