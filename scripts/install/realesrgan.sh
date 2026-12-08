#!/usr/bin/env bash
# S8-J4c：Real-ESRGAN ncnn-vulkan 官方 macOS 预编译包（v0.2.5.0 / 20220424，universal，BSD-3-Clause，sha256 写死）。
# 装到 ~/.avs-tools/realesrgan/；自带 realesrgan-x4plus / x4plus-anime / realesr-animevideov3-x2/x3/x4 模型；Apple GPU（MoltenVK）。
set -euo pipefail
BASE="${AVS_TOOLS_HOME:-$HOME/.avs-tools}"; D="$BASE/realesrgan"
URL=https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-macos.zip
SHA=e0ad05580abfeb25f8d8fb55aaf7bedf552c375b5b4d9bd3c8d59764d2cc333a
if [[ -x "$D/realesrgan-ncnn-vulkan" ]]; then echo "已安装：$D"; exit 0; fi
mkdir -p "$BASE/cache"; Z="$BASE/cache/realesrgan-ncnn-vulkan-20220424-macos.zip"
if [[ ! -f "$Z" ]] || [[ "$(shasum -a 256 "$Z" | cut -d' ' -f1)" != "$SHA" ]]; then curl -fsSL --retry 3 -o "$Z.part" "$URL" && mv "$Z.part" "$Z"; fi
[[ "$(shasum -a 256 "$Z" | cut -d' ' -f1)" == "$SHA" ]] || { echo "sha256 不符" >&2; rm -f "$Z"; exit 1; }
TMP="$(mktemp -d)"; unzip -q "$Z" -d "$TMP"
mkdir -p "$D"; mv "$TMP/realesrgan-ncnn-vulkan" "$TMP/models" "$TMP/README_macos.md" "$D/"; rm -rf "$TMP"
chmod +x "$D/realesrgan-ncnn-vulkan"; xattr -cr "$D" 2>/dev/null || true
echo "已安装 Real-ESRGAN ncnn-vulkan 20220424：$D"
