#!/usr/bin/env bash
# S8-J4a（可选）：blender-mcp（ahujasid/mcp-for-blender，GPL-3.0）锁 commit 安装到 ~/.avs-tools/blender-mcp/。
# - MCP server 装进独立 uv venv；addon 放进独立的 BLENDER_USER_SCRIPTS 目录（不碰本机已有 Blender 配置）；
# - 启动器固定关闭遥测（DISABLE_TELEMETRY / BLENDER_MCP_DISABLE_TELEMETRY / MCP_DISABLE_TELEMETRY）；
# - addon 的 Poly Haven / Sketchfab / Hyper3D / Meshy / Tripo / 生图生视频默认关闭，请保持关闭（S8-E3 全部离线）；
# - 不写仓库 .mcp.json；是否注册到 Claude Code 由用户决定（脚本最后打印命令）。工作台 Agent 不放行任何 mcp__ 工具。
set -euo pipefail
COMMIT=69efd711b98d028424098e6deeb77f0327e2dcd6
BASE="${AVS_TOOLS_HOME:-$HOME/.avs-tools}"
D="$BASE/blender-mcp"
BLENDER="$BASE/blender/5.3.0/Blender.app/Contents/MacOS/Blender"
[[ -x "$BLENDER" ]] || { echo "先运行 scripts/install/blender.sh" >&2; exit 1; }
mkdir -p "$D/src" "$D/scripts/addons" "$D/bin"
if [[ ! -d "$D/src/.git" ]]; then git clone -q https://github.com/ahujasid/mcp-for-blender "$D/src"; fi
git -C "$D/src" fetch -q --depth 1 origin "$COMMIT" 2>/dev/null || git -C "$D/src" fetch -q origin
git -C "$D/src" -c advice.detachedHead=false checkout -q "$COMMIT"
[[ "$(git -C "$D/src" rev-parse HEAD)" == "$COMMIT" ]] || { echo "commit 不符" >&2; exit 1; }
[[ -x "$D/venv/bin/python" ]] || uv venv -q --python 3.11 "$D/venv"
VIRTUAL_ENV="$D/venv" uv pip install -q "$D/src"
cp "$D/src/addon.py" "$D/scripts/addons/blender_mcp.py"
cat > "$D/bin/mcp-server" <<SH
#!/usr/bin/env bash
export DISABLE_TELEMETRY=1 BLENDER_MCP_DISABLE_TELEMETRY=1 MCP_DISABLE_TELEMETRY=1
exec "$D/venv/bin/mcp-for-blender" "\$@"
SH
cat > "$D/bin/blender-gui" <<SH
#!/usr/bin/env bash
# 带 MCP addon 的 Blender（独立用户脚本目录，离线模式）
export BLENDER_USER_SCRIPTS="$D/scripts" DISABLE_TELEMETRY=1 BLENDER_MCP_DISABLE_TELEMETRY=1
exec "$BLENDER" --offline-mode --addons blender_mcp "\$@"
SH
chmod +x "$D/bin/mcp-server" "$D/bin/blender-gui"
echo "已安装 blender-mcp @ ${COMMIT:0:12}"
echo "1) 打开 Blender：$D/bin/blender-gui （N 面板 → MCP for Blender → Connect；外部资产与生成开关保持关闭）"
echo "2) 如需在 Claude Code 中使用（由你决定是否执行）：claude mcp add blender -s user -- $D/bin/mcp-server"
