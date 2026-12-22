"""剪辑核心不依赖工作台接口层，接口层仍转出同一批对象。"""
import subprocess
import sys

import pytest


@pytest.mark.parametrize("name", ["edit", "edit_media", "edit_recovery", "edit_usage", "edit_render", "revision_inbox"])
def test_core_loads_without_workbench_api(name):
    code = f"import sys, tools.{name}; sys.exit('tools.workbench_api' in sys.modules)"
    assert subprocess.run([sys.executable, "-c", code]).returncode == 0


def test_workbench_api_reexports_same_objects():
    from tools import _workspace, workbench_api
    for name in ("WorkbenchError", "safe_resolve", "validate_ident", "_ensure_writable", "_read_json_safe", "export_versions"):
        assert getattr(workbench_api, name) is getattr(_workspace, name)
