#!/usr/bin/env bash
# S13-P2：Qwen3-TTS 0.1.1（qwen-tts，Apache-2.0；依赖按 qwen3tts.lock.txt 带哈希锁定）
# + 模型 Qwen3-TTS-12Hz-1.7B-CustomVoice（Apache-2.0，固定 revision，主权重 sha256 写死）。
# 装到 ~/.avs-tools/qwen3tts/；只有安装时联网，运行时由 tools/tts_local.py 经断网沙箱调用。
# 只用预置音色（CustomVoice），不装克隆用的 Base 模型（S13 决策 P2-Q3）。
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
D="${AVS_TOOLS_HOME:-$HOME/.avs-tools}/qwen3tts"
REPO="Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice"
REV="0c0e3051f131929182e2c023b9537f8b1c68adfe"
M="$D/models/Qwen3-TTS-12Hz-1.7B-CustomVoice"
mkdir -p "$D/models"
[[ -x "$D/venv/bin/python" ]] || uv venv -q --python 3.11 "$D/venv"
VIRTUAL_ENV="$D/venv" uv pip install -q --require-hashes -r "$HERE/qwen3tts.lock.txt"
HF_HUB_DISABLE_TELEMETRY=1 "$D/venv/bin/hf" download "$REPO" --revision "$REV" --local-dir "$M" \
  --exclude "*.safetensors" >/dev/null  # 配置与分词表（小文件）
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
fetch model.safetensors 3833402552 38b1d5971bdbd982b561cccec982669a53b0537c3cf5e9bd4778ed07bb2f5137
fetch speech_tokenizer/model.safetensors 682293092 836b7b357f5ea43e889936a3709af68dfe3751881acefe4ecf0dbd30ba571258
echo "$REPO@$REV" > "$M/.avs-installed"  # tools/tts_local.installed() 以此为准
echo "已安装 qwen-tts $("$D/venv/bin/python" -I -c 'import importlib.metadata as m;print(m.version("qwen-tts"))')；模型 $REPO@${REV:0:7}"
