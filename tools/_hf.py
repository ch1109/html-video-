"""HyperFrames 调用封装：锁定仓库内版本、关闭遥测、拦截外传类子命令。"""
from __future__ import annotations

import subprocess
from pathlib import Path

from tools._privacy import privacy_env

ROOT = Path(__file__).resolve().parent.parent
HF_BIN = ROOT / "node_modules" / ".bin" / "hyperframes"
# 会把数据传出本机或绑定账号的子命令：本项目一律禁止（AGENTS.md 隐私红线）
FORBIDDEN = frozenset({"auth", "share", "publish", "cloud", "lambda", "cloudrun", "events", "feedback"})


class ForbiddenCommand(RuntimeError):
    pass


def hf_env() -> dict[str, str]:
    # HyperFrames 自身需联网拉取浏览器/whisper 模型时由其缓存兜底，这里只关遥测、不强制离线
    return privacy_env(offline=False)


def build_cmd(args: list[str]) -> list[str]:
    if not args:
        raise ValueError("缺少 HyperFrames 子命令")
    if args[0] in FORBIDDEN:
        raise ForbiddenCommand(f"禁止调用外传类子命令: {args[0]}")
    return [str(HF_BIN), *args]


def run(args: list[str], cwd: str | Path, timeout: int = 900) -> subprocess.CompletedProcess:
    return subprocess.run(build_cmd(args), cwd=cwd, env=hf_env(), capture_output=True,
                          text=True, timeout=timeout)
