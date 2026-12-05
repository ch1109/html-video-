"""HyperFrames 调用封装：锁定仓库内版本、关闭遥测、拦截外传类子命令。"""
from __future__ import annotations

import subprocess
from pathlib import Path

from tools._privacy import privacy_env

ROOT = Path(__file__).resolve().parent.parent
HF_BIN = ROOT / "node_modules" / ".bin" / "hyperframes"
# 白名单：只放行实测/审计过的本地子命令；未知或新增子命令默认拒绝（AGENTS.md 隐私红线）。
# S1 前审计（0.10.15）：黑名单漏掉了 `reverse`（向 HeyGen 登记会话并引导 auth login）；
# `audio` 的 describe 会把分轨上传 HeyGen LLM。故改为白名单 + 内容分析断网沙箱。
ALLOWED = frozenset({
    "init", "lint", "check", "render", "snapshot", "keyframes", "compare", "grade-compare", "media-treatment",
    "preview", "play", "info", "compositions", "timeline", "history", "docs",
    "doctor", "browser", "telemetry", "models", "tts", "normalize-audio",
    "measure", "audio", "diff", "transcribe", "beats",
})
# 读取参考片等外部内容、且不依赖 Chrome 的分析命令：在 macOS sandbox-exec 中禁止外连（仅放行本机回环）。
# Chrome 类命令（check/render/snapshot）在嵌套沙箱中会崩溃（S1 前实测 SIGTRAP），只处理自有工程，靠白名单 + 关遥测。
SANDBOXED = frozenset({"measure", "audio", "diff", "transcribe", "beats"})
NO_NETWORK_PROFILE = (
    "(version 1)(allow default)(deny network-outbound)"
    '(allow network-outbound (remote ip "localhost:*"))(allow network-outbound (remote unix-socket))'
)


class ForbiddenCommand(RuntimeError):
    pass


def hf_env() -> dict[str, str]:
    # HyperFrames 自身需联网拉取浏览器/whisper 模型时由其缓存兜底，这里只关遥测、不强制离线
    return privacy_env(offline=False)


def build_cmd(args: list[str]) -> list[str]:
    if not args:
        raise ValueError("缺少 HyperFrames 子命令")
    if args[0] not in ALLOWED:
        raise ForbiddenCommand(f"子命令不在本地白名单内（可能外传或绑定账号）: {args[0]}")
    cmd = [str(HF_BIN), *args]
    return ["sandbox-exec", "-p", NO_NETWORK_PROFILE, *cmd] if args[0] in SANDBOXED else cmd


def run(args: list[str], cwd: str | Path, timeout: int = 900) -> subprocess.CompletedProcess:
    return subprocess.run(build_cmd(args), cwd=cwd, env=hf_env(), capture_output=True,
                          text=True, timeout=timeout)
