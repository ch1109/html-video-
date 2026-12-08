#!/usr/bin/env bash
# S10：Agent 标准接口层的 MCP 服务依赖。官方 Python SDK mcp==2.3.0，装进仓库 .venv（依赖按 mcp.lock.txt 带哈希锁定，
# 与 .venv 现有版本一致，安装不改动其他包）。升级须重跑 tests/test_mcp_server.py 并更新 tools/mcp_server.py 的 MCP_VERSION_LOCK。
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
uv pip install -q --python "$ROOT/.venv/bin/python" --require-hashes -r "$HERE/mcp.lock.txt"
echo "已安装 mcp $("$ROOT/.venv/bin/python" -I -c 'import importlib.metadata as m;print(m.version("mcp"))')"
