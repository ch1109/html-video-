#!/usr/bin/env bash
# S13-P2：Fun-CosyVoice3-0.5B（代码与模型均 Apache-2.0）。源码固定 commit，依赖按 cosyvoice3.lock.txt 带哈希锁定，
# 模型固定 revision、主权重 sha256 写死；只下推理需要的文件（不含 TensorRT onnx 与批量 tokenizer）。
# 上游只认 CUDA，Mac 上用 CPU 推理。
# 零样本模型需要参考声：不用任何真人录音，由 Qwen3-TTS 预置音色合成（S13 决策 P2-Q3），因此须先装 qwen3tts.sh。
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
H="${AVS_TOOLS_HOME:-$HOME/.avs-tools}"
D="$H/cosyvoice3"
SRC_COMMIT="074ca6dc9e80a2f424f1f74b48bdd7d3fea531cc"
REPO="FunAudioLLM/Fun-CosyVoice3-0.5B-2512"
REV="29e01c4e8d000f4bcd70751be16fa94bf3d85a18"
M="$D/models/Fun-CosyVoice3-0.5B"
[[ -f "$H/qwen3tts/models/Qwen3-TTS-12Hz-1.7B-CustomVoice/.avs-installed" ]] || { echo "请先运行 scripts/install/qwen3tts.sh（用来合成参考声）" >&2; exit 1; }
mkdir -p "$D/models" "$D/prompts"
if [[ ! -d "$D/src/.git" ]]; then
  git clone -q https://github.com/FunAudioLLM/CosyVoice.git "$D/src"
fi
git -C "$D/src" fetch -q --depth 1 origin "$SRC_COMMIT" && git -C "$D/src" checkout -q "$SRC_COMMIT"
git -C "$D/src" submodule update -q --init --depth 1 third_party/Matcha-TTS
[[ -x "$D/venv/bin/python" ]] || uv venv -q --python 3.10 "$D/venv"
VIRTUAL_ENV="$D/venv" uv pip install -q "setuptools==69.5.1" wheel
VIRTUAL_ENV="$D/venv" uv pip install -q --require-hashes --no-build-isolation-package openai-whisper --no-build-isolation-package wget -r "$HERE/cosyvoice3.lock.txt"
HF_HUB_DISABLE_TELEMETRY=1 "$H/qwen3tts/venv/bin/hf" download "$REPO" --revision "$REV" --local-dir "$M" \
  --include "CosyVoice-BlankEN/*.json" "CosyVoice-BlankEN/merges.txt" config.json configuration.json cosyvoice3.yaml >/dev/null
fetch() {  # 相对路径 大小 sha256：大文件用 curl 断点续传（hf 的 Xet 下载中断后不续传，S13-P2 实测），校验 sha256
  local f="$M/$1" url="https://huggingface.co/$REPO/resolve/$REV/$1"
  mkdir -p "$(dirname "$f")"
  if [[ ! -f "$f" ]] || [[ "$(shasum -a 256 "$f" | cut -d' ' -f1)" != "$3" ]]; then
    for _ in 1 2 3 4 5 6 7 8 9 10; do
      [[ -f "$f.part" && "$(stat -f %z "$f.part")" == "$2" ]] && break
      curl -fL -sS -C - --retry 5 --connect-timeout 20 --speed-limit 20000 --speed-time 60 -o "$f.part" "$url" || true
    done
    mv "$f.part" "$f"
  fi
  [[ "$(shasum -a 256 "$f" | cut -d' ' -f1)" == "$3" ]] || { echo "$1 sha256 不符" >&2; rm -f "$f"; exit 1; }
}
fetch llm.pt 2024669519 69f43bd545131c30e98947fb360ea8b4dc9916d8e83dded7757c7ea4f5a24970
fetch flow.pt 1329116148 a6fab32a7825e5b0bc855ddd948f8db9370b0a786fbc249caa4595e95b608e4b
fetch hift.pt 83202622 b279d7641eb97ae55b3b540cfba4f953c26492a2df758328a89a4d007ab87a65
fetch speech_tokenizer_v3.onnx 969451503 23236a74175dbdda47afc66dbadd5bcb41303c467a57c261cb8539ad9db9208d
fetch campplus.onnx 28303423 a6ac6a63997761ae2997373e2ee1c47040854b4b759ea41ec48e4e42df0f4d73
fetch CosyVoice-BlankEN/model.safetensors 988097824 130282af0dfa9fe5840737cc49a0d339d06075f83c5a315c3372c9a0740d0b96
# 合成参考声：Qwen3-TTS 预置音色 serena 读一句固定文本（断网沙箱外的安装期一次性运行，模型已在本地）
P="$D/prompts"
PROMPT_TEXT="大家好，今天用三分钟，把一件容易被忽略的小事讲清楚。"
if [[ ! -f "$P/serena.wav" ]]; then
  T="$(mktemp -d)"
  printf '{"modelDir":"%s","outDir":"%s","sentences":["%s"],"speaker":"serena","language":"Chinese","instruct":"","seed":1234}' \
    "$H/qwen3tts/models/Qwen3-TTS-12Hz-1.7B-CustomVoice" "$T/out" "$PROMPT_TEXT" > "$T/job.json"
  HF_HUB_OFFLINE=1 PYTORCH_ENABLE_MPS_FALLBACK=1 "$H/qwen3tts/venv/bin/python" -I "$ROOT/tools/runtime/tts_worker_qwen3.py" "$T/job.json" >/dev/null
  ffmpeg -v error -y -i "$T/out/s0001.wav" -ar 16000 -ac 1 "$P/serena.wav"
  printf '%s\n' "$PROMPT_TEXT" > "$P/serena.txt"
  rm -rf "$T"
fi
echo "$REPO@$REV" > "$M/.avs-installed"  # tools/tts_local.installed() 以此为准
echo "已安装 CosyVoice3（源码 ${SRC_COMMIT:0:7}，模型 $REPO@${REV:0:7}）；参考声：$(ls "$P" | tr '\n' ' ')"
