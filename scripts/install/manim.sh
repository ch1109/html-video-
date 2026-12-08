#!/usr/bin/env bash
# 前置：brew install cairo pkgconf（pycairo 编译用）。
# S8-J4b：Manim CE 0.22.1（依赖按 manim.lock.txt 带哈希锁定）+ TinyTeX v2026.12.04（sha256 写死）+ Manim 所需 LaTeX 宏包（含中文 ctex）。
# 安装到 ~/.avs-tools/{manim,tinytex}；可重复执行。宏包由 tlmgr 从 CTAN 安装（版本随 TeX Live 2026 当时仓库，清单写入 tlmgr-installed.txt 备查）。
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
BASE="${AVS_TOOLS_HOME:-$HOME/.avs-tools}"
M="$BASE/manim"; T="$BASE/tinytex"
TT_VER=v2026.12.04
TT_SHA=e2e921e6f5af4a49ff326c7082f82657228dda3fe6294187ee0177b88824b268
TT_URL="https://github.com/rstudio/tinytex-releases/releases/download/$TT_VER/TinyTeX-1-darwin-$TT_VER.tar.xz"
PKGS="standalone preview doublestroke relsize fundus-calligra wasysym physics dvisvgm rsfs wasy cm-super jknapltx ragged2e everysel setspace microtype babel-english xcolor ctex xecjk fandol zhnumber"

# 1) Manim
mkdir -p "$M"
[[ -x "$M/venv/bin/python" ]] || uv venv -q --python 3.11 "$M/venv"
# pycairo 在 macOS 无预编译 wheel：用 Homebrew 的 cairo + pkgconf 从（哈希锁定的）源码包编译
command -v pkg-config >/dev/null || { echo "需要：brew install cairo pkgconf" >&2; exit 1; }
pkg-config --exists cairo || { echo "需要：brew install cairo" >&2; exit 1; }
VIRTUAL_ENV="$M/venv" uv pip install -q --require-hashes -r "$HERE/manim.lock.txt"
"$M/venv/bin/manim" --version

# 2) TinyTeX
mkdir -p "$BASE/cache" "$T"
TAR="$BASE/cache/TinyTeX-1-darwin-$TT_VER.tar.xz"
if [[ ! -d "$T/$TT_VER/TinyTeX" ]]; then
  if [[ ! -f "$TAR" ]] || [[ "$(shasum -a 256 "$TAR" | cut -d' ' -f1)" != "$TT_SHA" ]]; then
    curl -fsSL --retry 3 -o "$TAR.part" "$TT_URL" && mv "$TAR.part" "$TAR"
  fi
  [[ "$(shasum -a 256 "$TAR" | cut -d' ' -f1)" == "$TT_SHA" ]] || { echo "TinyTeX sha256 不符" >&2; rm -f "$TAR"; exit 1; }
  mkdir -p "$T/$TT_VER" && tar -xJf "$TAR" -C "$T/$TT_VER"
fi
TBIN="$(ls -d "$T/$TT_VER/TinyTeX/bin/"*/ | head -1)"
"$TBIN/tlmgr" option sys_bin "$T/$TT_VER/bin" >/dev/null 2>&1 || true
"$TBIN/tlmgr" install $PKGS >/dev/null
"$TBIN/tlmgr" info --only-installed --data name,localrev > "$T/$TT_VER/tlmgr-installed.txt"
ln -sfn "$TBIN" "$T/bin"
"$T/bin/latex" --version | head -1
echo "已安装：manim $("$M/venv/bin/manim" --version | head -1)；TinyTeX ${TT_VER}（$T/bin）"
