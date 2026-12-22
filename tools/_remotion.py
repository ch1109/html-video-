"""Remotion 调用封装（S7）：锁定仓库内版本、强制断网、拦截云端与账号类子命令、固定本机浏览器。

- 只调用 `node_modules/.bin/remotion`（版本见根 package.json，4.0.549）；
- 子命令白名单：studio / render / still / compositions / bundle。拒绝 lambda、cloudrun、upgrade、
  browser（会下载 Chrome Headless Shell）、skills 等；
- 禁止 `--license-key` / `--api-key`：不传 licenseKey 时渲染不向 remotion.pro 上报（见 _privacy.NODE_OFFLINE 注释）；
- 环境来自 `_privacy.node_offline_env()`：一切非本机外连立即失败；Studio 经 `--ipv4` + 预加载
  `node_loopback_only.cjs` 只监听 127.0.0.1；
- render/still/compositions 自动追加 `--port`，避开本机其他开发服务；
- render/still/compositions/benchmark 自动追加 `--browser-executable`，用本机已有的 Chrome Headless Shell，
  避免 Remotion 首次运行时联网下载浏览器。
"""
from __future__ import annotations

import glob
import os
import socket
import subprocess
from pathlib import Path

from tools._privacy import node_offline_env

ROOT = Path(__file__).resolve().parent.parent
REMOTION_BIN = ROOT / "node_modules" / ".bin" / "remotion"
ALLOWED = frozenset({"studio", "render", "still", "compositions", "bundle"})
NEEDS_BROWSER = frozenset({"render", "still", "compositions"})
FORBIDDEN_FLAGS = ("--license-key", "--api-key")
BROWSER_ENV = "AVS_REMOTION_BROWSER"
_BROWSER_GLOBS = (
    "~/.cache/hyperframes/chrome/chrome-headless-shell/*/chrome-headless-shell-*/chrome-headless-shell",
    "~/.cache/puppeteer/chrome-headless-shell/*/chrome-headless-shell-*/chrome-headless-shell",
    "~/.cache/ms-playwright/chromium_headless_shell-*/chrome-*/chrome-headless-shell",
)


class ForbiddenCommand(RuntimeError):
    pass


class BrowserMissing(RuntimeError):
    pass


def browser_executable() -> Path:
    """本机已有的 Chrome Headless Shell；环境变量 AVS_REMOTION_BROWSER 可显式指定。"""
    explicit = os.environ.get(BROWSER_ENV)
    if explicit:
        p = Path(explicit).expanduser()
        if p.is_file():
            return p
        raise BrowserMissing(f"{BROWSER_ENV} 指向的浏览器不存在：{p}")
    for pattern in _BROWSER_GLOBS:
        hits = sorted(glob.glob(os.path.expanduser(pattern)), reverse=True)
        for h in hits:
            if os.access(h, os.X_OK):
                return Path(h)
    raise BrowserMissing("未找到本机 Chrome Headless Shell；请设置 AVS_REMOTION_BROWSER（不允许 Remotion 自动下载）")


def free_port() -> int:
    """IPv4 与 IPv6 都空闲的随机端口。

    Remotion 默认从 3000 起自行探测，但 node_loopback_only.cjs 会把它对 '::' 的探测改到 127.0.0.1，
    于是别的开发服务占着 [::]:3000 时仍判为空闲，浏览器经 localhost 连到那个服务，渲染失败。
    """
    for _ in range(20):
        with socket.create_server(("127.0.0.1", 0)) as s:
            port = s.getsockname()[1]
            if not socket.has_ipv6:
                return port
            try:
                with socket.create_server(("::", port), family=socket.AF_INET6):
                    return port
            except OSError:
                continue
    raise RuntimeError("找不到空闲的本机端口")


def build_cmd(args: list[str], *, browser: Path | None = None) -> list[str]:
    if not args:
        raise ValueError("缺少 Remotion 子命令")
    if args[0] not in ALLOWED:
        raise ForbiddenCommand(f"Remotion 子命令不在本地白名单内（可能联网、下载或绑定账号）: {args[0]}")
    for a in args[1:]:
        if any(a == f or a.startswith(f + "=") for f in FORBIDDEN_FLAGS):
            raise ForbiddenCommand(f"禁止传入 {a.split('=')[0]}：会触发向 remotion.pro 的使用量上报")
    cmd = [str(REMOTION_BIN), *args]
    if args[0] in NEEDS_BROWSER and not any(a == "--port" or a.startswith("--port=") for a in args):
        cmd.append(f"--port={free_port()}")
    if args[0] in NEEDS_BROWSER and not any(a.startswith("--browser-executable") for a in args):
        cmd.append(f"--browser-executable={browser or browser_executable()}")
    return cmd


LOOPBACK_PRELOAD = ROOT / "tools" / "node_loopback_only.cjs"


def env() -> dict[str, str]:
    e = node_offline_env()
    e["BROWSER"] = "none"  # Studio 不自动打开系统浏览器，由工作台给出地址
    # Studio 监听地址写死为全部网卡，预加载脚本把它收回到 127.0.0.1（不暴露给局域网）
    e["NODE_OPTIONS"] = f"--require={LOOPBACK_PRELOAD}"
    return e


def run(args: list[str], cwd: str | Path, timeout: int = 1800) -> subprocess.CompletedProcess:
    return subprocess.run(build_cmd(args), cwd=cwd, env=env(), capture_output=True, text=True, timeout=timeout)


def popen(args: list[str], cwd: str | Path, **kw) -> subprocess.Popen:
    """长驻进程（Studio）：新会话启动，便于工作台按进程组回收。"""
    return subprocess.Popen(build_cmd(args), cwd=cwd, env=env(), start_new_session=True, **kw)
