"""S13-P2 本机 TTS worker：Qwen3-TTS CustomVoice（预置音色，不克隆）。

在 ~/.avs-tools/qwen3tts/venv 里由 tools/tts_local.py 经断网沙箱调用，不导入仓库模块。
用法：python -I tts_worker_qwen3.py <job.json>
job：{"modelDir", "outDir", "sentences": [str], "speaker", "language", "instruct", "device", "seed"}
产出：outDir/s0001.wav… 与 outDir/manifest.json（每句时长、采样率、设备、合成耗时）。
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path


def main() -> int:
    job = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    import soundfile as sf
    import torch
    from qwen_tts import Qwen3TTSModel

    device = job.get("device") or ("mps" if torch.backends.mps.is_available() else "cpu")
    # MPS 上 bf16 支持不完整，统一 fp32；CPU 同样 fp32
    t0 = time.time()
    model = Qwen3TTSModel.from_pretrained(job["modelDir"], device_map=device, dtype=torch.float32,
                                          attn_implementation="sdpa")
    load_sec = time.time() - t0
    speakers = model.get_supported_speakers() or []
    job["speaker"] = str(job["speaker"]).lower()  # 模型的音色名是小写（serena、uncle_fu…），不区分大小写接受
    if job["speaker"] not in speakers:
        print(json.dumps({"ok": False, "code": "SPEAKER_UNKNOWN", "speakers": speakers}, ensure_ascii=False))
        return 2
    out = Path(job["outDir"])
    out.mkdir(parents=True, exist_ok=True)
    rows = []
    t1 = time.time()
    for i, text in enumerate(job["sentences"], 1):
        torch.manual_seed(int(job.get("seed", 1234)) + i)
        ts = time.time()
        wavs, sr = model.generate_custom_voice(text=text, language=job.get("language") or "Chinese",
                                               speaker=job["speaker"], instruct=job.get("instruct") or None)
        f = out / f"s{i:04d}.wav"
        sf.write(str(f), wavs[0], sr)
        rows.append({"index": i, "text": text, "file": f.name, "sr": sr,
                     "durationSec": round(len(wavs[0]) / sr, 3), "synthSec": round(time.time() - ts, 2)})
    manifest = {"ok": True, "engine": "qwen3-tts", "speaker": job["speaker"], "instruct": job.get("instruct") or "",
                "device": device, "loadSec": round(load_sec, 1), "synthSec": round(time.time() - t1, 1), "sentences": rows}
    (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"ok": True, "manifest": str(out / "manifest.json")}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
