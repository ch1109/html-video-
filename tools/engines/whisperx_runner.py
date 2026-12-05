"""在独立 .venv-whisperx 中运行（与主环境依赖隔离），stdout 输出 {"model", "units": [{text,start,end}]}。"""
import contextlib
import json
import sys

with contextlib.redirect_stdout(sys.stderr):  # whisperx/pyannote 会向 stdout 打印，保持 stdout 只含结果 JSON
    import whisperx

MODEL = "small"


def run(audio_path: str) -> list[dict]:
    audio = whisperx.load_audio(audio_path)
    model = whisperx.load_model(MODEL, device="cpu", compute_type="int8", language="zh")
    result = model.transcribe(audio, batch_size=8, language="zh")
    align_model, meta = whisperx.load_align_model(language_code="zh", device="cpu")
    aligned = whisperx.align(result["segments"], align_model, meta, audio, device="cpu",
                             return_char_alignments=True)
    units = []
    for seg in aligned["segments"]:
        for ch in seg.get("chars", []):
            if "start" in ch and "end" in ch and ch.get("char", "").strip():
                units.append({"text": ch["char"], "start": float(ch["start"]), "end": float(ch["end"])})
    return units


def main(audio_path: str) -> None:
    with contextlib.redirect_stdout(sys.stderr):
        units = run(audio_path)
    json.dump({"model": f"whisperx/{MODEL}+wav2vec2-zh", "units": units}, sys.stdout, ensure_ascii=False)


if __name__ == "__main__":
    main(sys.argv[1])
