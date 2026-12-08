#!/usr/bin/env bash
# S8-J4d：EffectCraft（storytold/effectcraft，MIT OR Apache-2.0）锁 commit 本地编译 headless CLI。
# 前置：brew install rustup（keg-only，不改 PATH）。
# 前置：brew install rustup（keg-only，不改 PATH）。
# - Rust 工具链隔离装到 ~/.avs-tools/rust（RUSTUP_HOME / CARGO_HOME），不改动本机已有 Rust 环境；
# - 依赖按仓库 Cargo.lock 锁定：先 cargo fetch --locked（唯一联网步骤），再在断网沙箱里 cargo build --offline；
# - 只编 effectcraft-cli（headless 渲染 / 命令），桌面 GUI 不编；运行时由 tools/effectcraft.py 放进断网沙箱。
set -euo pipefail
COMMIT=661bb73e74921de2e194295e6326c29a74e66487
TOOLCHAIN=1.95.0
BASE="${AVS_TOOLS_HOME:-$HOME/.avs-tools}"; D="$BASE/effectcraft"
export RUSTUP_HOME="$BASE/rust/rustup" CARGO_HOME="$BASE/rust/cargo"
RUSTUP="$(brew --prefix rustup 2>/dev/null)/bin/rustup"
[[ -x "$RUSTUP" ]] || { echo "需要：brew install rustup" >&2; exit 1; }
mkdir -p "$RUSTUP_HOME" "$CARGO_HOME"
"$RUSTUP" toolchain install --profile minimal "$TOOLCHAIN" >/dev/null
TC_BIN="$(ls -d "$RUSTUP_HOME/toolchains/$TOOLCHAIN-"*/bin | head -1)"
export PATH="$TC_BIN:$PATH" RUSTC="$TC_BIN/rustc"
CARGO=("$TC_BIN/cargo")
mkdir -p "$D/bin"
[[ -d "$D/src/.git" ]] || git clone -q https://github.com/storytold/effectcraft "$D/src"
git -C "$D/src" fetch -q --depth 1 origin "$COMMIT" 2>/dev/null || git -C "$D/src" fetch -q origin
git -C "$D/src" -c advice.detachedHead=false checkout -q "$COMMIT"
[[ "$(git -C "$D/src" rev-parse HEAD)" == "$COMMIT" ]] || { echo "commit 不符" >&2; exit 1; }
cd "$D/src"
"${CARGO[@]}" fetch --locked
sandbox-exec -p '(version 1)(allow default)(deny network-outbound)(allow network-outbound (remote unix-socket))' \
  "${CARGO[@]}" build --release --locked --offline -p effectcraft-cli
cp target/release/effectcraft-cli "$D/bin/effectcraft-cli"
ln -sfn "$D/bin/effectcraft-cli" "$D/bin/effectcraft"
"$D/bin/effectcraft-cli" --version 2>/dev/null || "$D/bin/effectcraft-cli" --help | head -3
echo "已安装 EffectCraft CLI @ ${COMMIT:0:12}（$D/bin/effectcraft-cli）"
