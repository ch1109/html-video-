"""S7-C Remotion 调用封装：白名单、禁止 licenseKey、断网环境、本机浏览器、Studio 只监听本机。"""
from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path

import pytest

from tools import _privacy, _remotion

ROOT = Path(__file__).resolve().parent.parent


def test_whitelist_and_forbidden_flags(tmp_path):
    fake = tmp_path / "chrome-headless-shell"
    fake.write_text("")
    cmd = _remotion.build_cmd(["render", "src/index.ts", "Main", "out.mp4"], browser=fake)
    assert cmd[0] == str(_remotion.REMOTION_BIN) and cmd[-1] == f"--browser-executable={fake}"
    assert _remotion.build_cmd(["studio", "src/index.ts", "--port", "4000"])[-1] == "4000"  # studio 不需要浏览器参数
    for bad in ("lambda", "cloudrun", "upgrade", "browser", "skills", "benchmark"):
        with pytest.raises(_remotion.ForbiddenCommand):
            _remotion.build_cmd([bad])
    for flag in ("--license-key=free-license", "--license-key", "--api-key=x"):
        with pytest.raises(_remotion.ForbiddenCommand):
            _remotion.build_cmd(["render", "src/index.ts", flag], browser=fake)


def test_env_is_offline_and_loopback(monkeypatch):
    monkeypatch.setenv("https_proxy", "http://corp-proxy:8080")
    e = _remotion.env()
    for k, v in _privacy.NODE_OFFLINE.items():
        assert e[k] == v
    assert "https_proxy" not in e and e["BROWSER"] == "none" and e["DO_NOT_TRACK"] == "1"
    assert e["NODE_OPTIONS"] == f"--require={_remotion.LOOPBACK_PRELOAD}"


def test_browser_env_override(monkeypatch, tmp_path):
    monkeypatch.setenv(_remotion.BROWSER_ENV, str(tmp_path / "missing"))
    with pytest.raises(_remotion.BrowserMissing):
        _remotion.browser_executable()
    exe = tmp_path / "shell"
    exe.write_text("")
    monkeypatch.setenv(_remotion.BROWSER_ENV, str(exe))
    assert _remotion.browser_executable() == exe


def test_locked_versions_match_installed():
    dev = json.loads((ROOT / "package.json").read_text())["devDependencies"]
    for pkg in ("remotion", "@remotion/cli", "@remotion/renderer", "@remotion/bundler", "@remotion/fonts"):
        assert dev[pkg] == "4.0.549"
        installed = json.loads((ROOT / "node_modules" / pkg / "package.json").read_text())["version"]
        assert installed == dev[pkg], pkg


NODE_PROBE = r"""
const net = require("node:net");
const out = [];
const forms = [(s, cb) => s.listen(0, cb), (s, cb) => s.listen({ port: 0, host: "::" }, cb),
               (s, cb) => s.listen({ port: 0, host: "0.0.0.0" }, cb), (s, cb) => s.listen(null, cb),
               (s, cb) => s.listen(cb), (s, cb) => s.listen(0, "0.0.0.0", cb)];
let i = 0;
const next = () => {
  if (i >= forms.length) { console.log(JSON.stringify(out)); process.exit(0); }
  const s = net.createServer();
  forms[i++](s, () => { out.push(s.address().address); s.close(next); });
};
next();
"""


def test_loopback_preload_rewrites_wildcard_listen():
    env = {**os.environ, "NODE_OPTIONS": f"--require={_remotion.LOOPBACK_PRELOAD}"}
    cp = subprocess.run(["node", "-e", NODE_PROBE], env=env, capture_output=True, text=True, timeout=30)
    assert cp.returncode == 0, cp.stderr
    assert json.loads(cp.stdout) == ["127.0.0.1"] * 6


def test_offline_env_blocks_external_https():
    js = ("require('node:https').get('https://registry.npmjs.org/remotion',{timeout:5000},"
          "r=>{console.log('REACHED');process.exit(0)}).on('error',e=>{console.log('BLOCKED',e.code);process.exit(0)})")
    cp = subprocess.run(["node", "-e", js], env=_privacy.node_offline_env(), capture_output=True, text=True, timeout=30)
    assert cp.stdout.startswith("BLOCKED"), cp.stdout + cp.stderr


def test_render_commands_get_a_free_port(tmp_path):
    fake = tmp_path / "chrome"
    fake.write_text("x")
    for sub in ("render", "still", "compositions"):
        cmd = _remotion.build_cmd([sub, "src/index.ts"], browser=fake)
        port = int(next(a for a in cmd if a.startswith("--port=")).split("=")[1])
        assert port >= 1024 and port != 3000
    given = _remotion.build_cmd(["render", "a", "--port=4100"], browser=fake)
    assert [a for a in given if a.startswith("--port")] == ["--port=4100"]
    assert not any(a.startswith("--port") for a in _remotion.build_cmd(["bundle", "src/index.ts"]))
