#!/usr/bin/env bash
# S8-J4a：安装锁定版本的 Blender 到 ~/.avs-tools/blender/<版本>/Blender.app（不进 /Applications、不进仓库）。
# 可重复执行：已安装且版本一致则跳过；下载件按官方 sha256 校验（已写死在本脚本中）。
set -euo pipefail
VER=5.3.0
SHA=2d802b54766741e612cead50b03ebbc8eb64dadc71eda932573d256b8a784720
URL="https://download.blender.org/release/Blender${VER%.*}/blender-${VER}-macos-arm64.dmg"
BASE="${AVS_TOOLS_HOME:-$HOME/.avs-tools}"
DEST="$BASE/blender/$VER"
APP="$DEST/Blender.app"
BIN="$APP/Contents/MacOS/Blender"

if [[ -x "$BIN" ]] && "$BIN" --factory-startup -b --version 2>/dev/null | grep -q "Blender $VER"; then
  echo "Blender $VER 已安装：$BIN"; exit 0
fi
[[ "$(uname -m)" == "arm64" ]] || { echo "仅支持 Apple Silicon（arm64）" >&2; exit 1; }
mkdir -p "$BASE/cache" "$DEST"
DMG="$BASE/cache/blender-${VER}-macos-arm64.dmg"
if [[ ! -f "$DMG" ]] || [[ "$(shasum -a 256 "$DMG" | cut -d' ' -f1)" != "$SHA" ]]; then
  echo "下载 $URL"
  curl -fL --retry 3 -o "$DMG.part" "$URL"
  mv "$DMG.part" "$DMG"
fi
GOT="$(shasum -a 256 "$DMG" | cut -d' ' -f1)"
[[ "$GOT" == "$SHA" ]] || { echo "sha256 不符：$GOT ≠ $SHA" >&2; rm -f "$DMG"; exit 1; }
MNT="$(mktemp -d)"
hdiutil attach -nobrowse -readonly -mountpoint "$MNT" "$DMG" >/dev/null
trap 'hdiutil detach "$MNT" >/dev/null 2>&1 || true; rmdir "$MNT" 2>/dev/null || true' EXIT
rm -rf "$APP"
ditto "$MNT/Blender.app" "$APP"
"$BIN" --factory-startup -b --version | head -1
echo "已安装：$BIN"
