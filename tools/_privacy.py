"""第三方工具的隐私环境：关闭所有已知遥测；模型已缓存时强制离线，禁止静默下载。

S0 实测：WhisperX 依赖的 pyannote 默认开启 OpenTelemetry（otel.pyannote.ai）；
transformers 在已有 pytorch_model.bin 时仍会再拉取一份 model.safetensors。
新增引擎时须在此登记其遥测开关，不得在调用处零散设置。
"""
from __future__ import annotations

import os

TELEMETRY_OFF = {
    "DO_NOT_TRACK": "1",
    "HYPERFRAMES_NO_TELEMETRY": "1",
    "PYANNOTE_METRICS_ENABLED": "0",
    "HF_HUB_DISABLE_TELEMETRY": "1",
    "TRANSFORMERS_NO_ADVISORY_WARNINGS": "1",
}
OFFLINE = {"HF_HUB_OFFLINE": "1", "TRANSFORMERS_OFFLINE": "1"}
# Node 子进程断网（S7 实测 Node 24.9）：NODE_USE_ENV_PROXY=1 时内置 http/https 与 fetch 都走环境代理，
# 指向本机不可用端口即令所有外连立即 ECONNREFUSED；NO_PROXY 放行本机，Studio/渲染的本地服务不受影响。
# Remotion 4.0.549 实查：未传 licenseKey 时 renderMedia/renderStill 不调用 @remotion/licensing 上报
# （传 "free-license" 仍会上报，故禁止传）；Studio 服务端会请求 registry.npmjs.org 查更新——由本开关阻断。
NODE_OFFLINE = {
    "NODE_USE_ENV_PROXY": "1",
    "HTTPS_PROXY": "http://127.0.0.1:9",
    "HTTP_PROXY": "http://127.0.0.1:9",
    "NO_PROXY": "localhost,127.0.0.1,::1",
}


def privacy_env(offline: bool = True, base: dict[str, str] | None = None) -> dict[str, str]:
    env = dict(os.environ if base is None else base)
    env.update(TELEMETRY_OFF)
    if offline:
        env.update(OFFLINE)
    else:
        for k in OFFLINE:
            env.pop(k, None)
    return env


def node_offline_env(base: dict[str, str] | None = None) -> dict[str, str]:
    """Node 引擎（Remotion）用：关遥测 + 断开一切非本机网络。"""
    env = privacy_env(offline=True, base=base)
    for k in ("https_proxy", "http_proxy", "no_proxy", "all_proxy", "ALL_PROXY"):
        env.pop(k, None)
    env.update(NODE_OFFLINE)
    return env


def apply_in_process(offline: bool = True) -> None:
    """进程内引擎（如 funasr）须在 import 前调用。"""
    os.environ.update(privacy_env(offline, base={}))
    if not offline:
        for k in OFFLINE:
            os.environ.pop(k, None)
