import pytest

from tools import _hf


@pytest.mark.parametrize("sub", ["auth", "share", "publish", "cloud", "lambda", "cloudrun", "events", "feedback"])
def test_forbidden_subcommands_are_blocked(sub):
    with pytest.raises(_hf.ForbiddenCommand):
        _hf.build_cmd([sub, "login"])


def test_allowed_command_uses_locked_local_binary():
    cmd = _hf.build_cmd(["check", "--json"])
    assert cmd[0].endswith("node_modules/.bin/hyperframes")
    assert cmd[1:] == ["check", "--json"]


def test_env_disables_telemetry():
    env = _hf.hf_env()
    assert env["HYPERFRAMES_NO_TELEMETRY"] == "1"
    assert env["DO_NOT_TRACK"] == "1"


def test_empty_args_rejected():
    with pytest.raises(ValueError):
        _hf.build_cmd([])
