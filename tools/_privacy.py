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


def privacy_env(offline: bool = True, base: dict[str, str] | None = None) -> dict[str, str]:
    env = dict(os.environ if base is None else base)
    env.update(TELEMETRY_OFF)
    if offline:
        env.update(OFFLINE)
    else:
        for k in OFFLINE:
            env.pop(k, None)
    return env


def apply_in_process(offline: bool = True) -> None:
    """进程内引擎（如 funasr）须在 import 前调用。"""
    os.environ.update(privacy_env(offline, base={}))
    if not offline:
        for k in OFFLINE:
            os.environ.pop(k, None)
