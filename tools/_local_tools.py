"""S8-J4 本机重依赖工具（Blender / Manim / rembg / Real-ESRGAN / EffectCraft）的共用封装。

- 工具装在 ~/.avs-tools/（AVS_TOOLS_HOME 可改），由 scripts/install/*.sh 锁版本安装，不进仓库；
- 一律经 sandbox-exec 断网运行（只放行本机），环境来自 _privacy.privacy_env(offline=True)；
- 输入/脚本必须在项目目录内，产物写到 projects/<PID>/assets/generated/<tool>/ 并登记 assets.json（按 sha256 去重）。
"""
from __future__ import annotations

import os
import re
import subprocess
from datetime import datetime
from pathlib import Path
from typing import Any

from tools._hf import NO_NETWORK_PROFILE
from tools._privacy import privacy_env

TOOLS_HOME = Path(os.environ.get("AVS_TOOLS_HOME", Path.home() / ".avs-tools"))
NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_\-]{0,63}$")

# 工具 → (锁定版本, 可执行文件相对 TOOLS_HOME 的路径, 安装脚本)
TOOLS: dict[str, tuple[str, str, str]] = {
    "blender": ("5.3.0", "blender/5.3.0/Blender.app/Contents/MacOS/Blender", "scripts/install/blender.sh"),
    "manim": ("0.22.1", "manim/venv/bin/manim", "scripts/install/manim.sh"),
    "rembg": ("2.0.89", "rembg/venv/bin/python", "scripts/install/rembg.sh"),
    "realesrgan": ("0.2.5.0", "realesrgan/realesrgan-ncnn-vulkan", "scripts/install/realesrgan.sh"),
    "effectcraft": ("0.26.0", "effectcraft/bin/effectcraft-cli", "scripts/install/effectcraft.sh"),
    # S13-P2 本机中文 TTS（Apache-2.0；模型 revision 见 tools/tts_local.ENGINES）
    "qwen3tts": ("0.1.1", "qwen3tts/venv/bin/python", "scripts/install/qwen3tts.sh"),
    "cosyvoice3": ("074ca6d", "cosyvoice3/venv/bin/python", "scripts/install/cosyvoice3.sh"),
}


class ToolError(RuntimeError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def tool_path(name: str) -> Path:
    ver, rel, _ = TOOLS[name]
    return TOOLS_HOME / rel


def require(name: str) -> Path:
    p = tool_path(name)
    if not p.exists():
        raise ToolError("TOOL_MISSING", f"{name} 未安装（{p}）；运行 {TOOLS[name][2]}")
    return p


def status() -> dict[str, dict[str, Any]]:
    """doctor / 工作台工具箱页用：各工具是否就绪。"""
    return {n: {"version": v, "installed": (TOOLS_HOME / rel).exists(), "path": str(TOOLS_HOME / rel), "installer": inst}
            for n, (v, rel, inst) in TOOLS.items()}


def inside(project: Path, rel: str | Path) -> Path:
    """解析项目内路径；越界（.. / 绝对路径到项目外 / 符号链接逃逸）报错。"""
    proj = project.resolve()
    p = (proj / rel).resolve()
    try:
        p.relative_to(proj)
    except ValueError as exc:
        raise ToolError("PATH_OUTSIDE_PROJECT", f"{rel} 不在项目目录内") from exc
    return p


def out_dir(project: Path, tool: str, name: str) -> Path:
    if not NAME_RE.match(name):
        raise ToolError("NAME_INVALID", f"产物名 {name!r} 只能含字母、数字、-、_")
    d = project / "assets" / "generated" / tool / name
    d.mkdir(parents=True, exist_ok=True)
    return d


def sandboxed(cmd: list[str]) -> list[str]:
    return ["sandbox-exec", "-p", NO_NETWORK_PROFILE, *cmd]


def run(cmd: list[str], *, cwd: Path, timeout: int = 1800, extra_env: dict[str, str] | None = None,
        sandbox: bool = True) -> subprocess.CompletedProcess:
    env = privacy_env(offline=True)
    for k in ("https_proxy", "http_proxy", "all_proxy", "HTTPS_PROXY", "HTTP_PROXY", "ALL_PROXY"):
        env.pop(k, None)
    env.update(extra_env or {})
    return subprocess.run(sandboxed(cmd) if sandbox else cmd, cwd=str(cwd), env=env, capture_output=True, text=True,
                          timeout=timeout)


def register(project: Path, *, asset_id: str, path: Path, tool: str, license: str, params: dict[str, Any],
             purpose: str = "") -> dict[str, Any]:
    from tools._fingerprint import file_sha256
    from tools.asset_acquire import _register_asset
    entry = {"id": asset_id, "provider": f"local:{tool}@{TOOLS[tool][0]}", "license": license,
             "retrievedAt": datetime.now().isoformat(timespec="seconds"),
             "path": path.relative_to(project).as_posix(), "sha256": file_sha256(path), "params": params,
             "purpose": purpose or f"{tool} 本地生成"}
    stored, _ = _register_asset(project, entry)
    return stored


IMAGE_EXT = {".png", ".jpg", ".jpeg", ".webp"}
VIDEO_EXT = {".mp4", ".mov", ".webm", ".m4v", ".mkv"}
PRORES_4444 = ["-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le"]


def source_license(project: Path, src: Path) -> tuple[str, str | None]:
    """派生素材（抠图/超分）继承源素材授权；源文件未在 assets.json 登记则为 unverified（商用成片会被拦截）。"""
    import json
    f = project / "assets" / "assets.json"
    rows = json.loads(f.read_text(encoding="utf-8")).get("assets", []) if f.is_file() else []
    rel = src.relative_to(project.resolve()).as_posix()
    row = next((a for a in rows if a.get("path") == rel), None)
    return (row.get("license", "unverified"), row.get("id")) if row else ("unverified", None)


def video_fps(video: Path) -> str:
    cp = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate",
                         "-of", "csv=p=0", str(video)], capture_output=True, text=True, check=True)
    return cp.stdout.strip() or "30"


def extract_frames(video: Path, dst: Path) -> str:
    dst.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(video), str(dst / "f%05d.png")], check=True)
    return video_fps(video)


def encode_frames(src: Path, fps: str, out: Path, codec: list[str], audio_from: Path | None = None) -> subprocess.CompletedProcess:
    cmd = ["ffmpeg", "-y", "-v", "error", "-framerate", fps, "-i", str(src / "f%05d.png")]
    if audio_from is not None:
        cmd += ["-i", str(audio_from), "-map", "0:v", "-map", "1:a?", "-c:a", "aac", "-shortest"]
    return subprocess.run([*cmd, *codec, str(out)], capture_output=True, text=True)


def tail(cp: subprocess.CompletedProcess, n: int = 600) -> str:
    return ((cp.stderr or "") + (cp.stdout or ""))[-n:]
