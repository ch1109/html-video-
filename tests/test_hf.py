import shutil
import subprocess

import pytest

from tools import _hf


@pytest.mark.parametrize("sub", ["auth", "share", "publish", "cloud", "lambda", "cloudrun", "events", "feedback",
                                 # S1 前审计：reverse start 向 HeyGen 登记会话并引导 auth login；
                                 # 黑名单曾漏掉它，故改为白名单，未知/新增子命令默认拒绝
                                 "reverse", "media-use", "auto", "billing", "usage", "templates", "skills",
                                 "update", "upgrade", "capture", "figma", "open", "present", "memory",
                                 "definitely-new-subcommand"])
def test_non_allowlisted_subcommands_are_blocked(sub):
    with pytest.raises(_hf.ForbiddenCommand):
        _hf.build_cmd([sub, "x"])


def test_allowed_command_uses_locked_local_binary():
    cmd = _hf.build_cmd(["check", "--json"])
    assert cmd[0].endswith("node_modules/.bin/hyperframes")
    assert cmd[1:] == ["check", "--json"]


@pytest.mark.parametrize("sub", ["measure", "audio", "diff", "transcribe", "beats"])
def test_content_analysis_runs_in_network_sandbox(sub):
    # 这些命令读取参考片等外部内容，且不依赖 Chrome；audio describe 会把分轨上传 HeyGen LLM
    cmd = _hf.build_cmd([sub, "probe", "ref.mp4"])
    assert cmd[:2] == ["sandbox-exec", "-p"] and "(deny network-outbound)" in cmd[2]
    assert cmd[3].endswith("node_modules/.bin/hyperframes") and cmd[4] == sub


@pytest.mark.skipif(shutil.which("sandbox-exec") is None, reason="仅 macOS")
def test_sandbox_profile_blocks_outbound_network():
    p = subprocess.run(["sandbox-exec", "-p", _hf.NO_NETWORK_PROFILE, "curl", "-s", "-m", "5", "https://example.com"],
                       capture_output=True)
    assert p.returncode != 0


def test_env_disables_telemetry():
    env = _hf.hf_env()
    assert env["HYPERFRAMES_NO_TELEMETRY"] == "1"
    assert env["DO_NOT_TRACK"] == "1"


def test_empty_args_rejected():
    with pytest.raises(ValueError):
        _hf.build_cmd([])
