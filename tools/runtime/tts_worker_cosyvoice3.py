"""S13-P2 本机 TTS worker：Fun-CosyVoice3-0.5B（零样本，参考段只用合成声，不克隆真人）。

在 ~/.avs-tools/cosyvoice3/venv 里由 tools/tts_local.py 经断网沙箱调用，不导入仓库模块。
上游代码只认 CUDA，否则用 CPU（cosyvoice/cli/model.py），本机即 CPU 推理。
用法：python -I tts_worker_cosyvoice3.py <job.json>
job：{"srcDir", "modelDir", "outDir", "sentences": [str], "promptWav", "promptText", "speed", "seed"}
产出：outDir/s0001.wav… 与 outDir/manifest.json。
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path


def main() -> int:
    job = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    src = Path(job["srcDir"])
    sys.path[:0] = [str(src), str(src / "third_party" / "Matcha-TTS")]
    import soundfile as sf
    import torch
    from cosyvoice.cli.cosyvoice import AutoModel

    t0 = time.time()
    model = AutoModel(model_dir=job["modelDir"])
    load_sec = time.time() - t0
    prompt_text = "You are a helpful assistant.<|endofprompt|>" + job["promptText"]
    out = Path(job["outDir"])
    out.mkdir(parents=True, exist_ok=True)
    rows = []
    t1 = time.time()
    for i, text in enumerate(job["sentences"], 1):
        torch.manual_seed(int(job.get("seed", 1234)) + i)
        ts = time.time()
        chunks = [c["tts_speech"] for c in model.inference_zero_shot(text, prompt_text, job["promptWav"], stream=False,
                                                                     speed=float(job.get("speed", 1.0)))]
        wav = torch.cat(chunks, dim=1).squeeze(0).numpy()
        f = out / f"s{i:04d}.wav"
        sf.write(str(f), wav, model.sample_rate)
        rows.append({"index": i, "text": text, "file": f.name, "sr": model.sample_rate,
                     "durationSec": round(len(wav) / model.sample_rate, 3), "synthSec": round(time.time() - ts, 2)})
    manifest = {"ok": True, "engine": "cosyvoice3", "prompt": Path(job["promptWav"]).name, "device": "cpu",
                "loadSec": round(load_sec, 1), "synthSec": round(time.time() - t1, 1), "sentences": rows}
    (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"ok": True, "manifest": str(out / "manifest.json")}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
