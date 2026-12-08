#!/usr/bin/env bash
# S8-J4c：rembg 2.0.89（CPU / onnxruntime；依赖按 rembg.lock.txt 带哈希锁定）+ 两个本地模型（sha256 写死）。
# 装到 ~/.avs-tools/rembg/；运行时 U2NET_HOME 指向 models/，只允许这两个本地模型（云端 session 一律不用）。
# 模型：isnet-general-use（通用抠图，DIS，Apache-2.0）、u2net_human_seg（人像，U²-Net，Apache-2.0）。
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
D="${AVS_TOOLS_HOME:-$HOME/.avs-tools}/rembg"
mkdir -p "$D/models"
[[ -x "$D/venv/bin/python" ]] || uv venv -q --python 3.11 "$D/venv"
VIRTUAL_ENV="$D/venv" uv pip install -q --require-hashes -r "$HERE/rembg.lock.txt"
fetch() {  # 名称 sha256
  local f="$D/models/$1.onnx"
  if [[ ! -f "$f" ]] || [[ "$(shasum -a 256 "$f" | cut -d' ' -f1)" != "$2" ]]; then
    curl -fsSL --retry 3 -o "$f.part" "https://github.com/danielgatis/rembg/releases/download/v0.0.0/$1.onnx" && mv "$f.part" "$f"
  fi
  [[ "$(shasum -a 256 "$f" | cut -d' ' -f1)" == "$2" ]] || { echo "$1 sha256 不符" >&2; rm -f "$f"; exit 1; }
}
fetch isnet-general-use 60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a
fetch u2net_human_seg 01eb6a29a5c4d8edb30b56adad9bb3a2a0535338e480724a213e0acfd2d1c73c
echo "已安装 rembg $("$D/venv/bin/python" -I -c 'import importlib.metadata as m;print(m.version("rembg"))')；模型：$(ls "$D/models" | tr '\n' ' ')"
