#!/usr/bin/env python3
"""模拟用户在会话里说「做下一个任务」后 Agent 的取单与交付（e2e 用，不调用模型，S11-T4.4）。

走与真实 Agent 相同的接口：task.next → task.claim（关联已有项目）→ task.deliver（已导出版本 + 说明）。
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from tools import ops_registry as reg  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True)
    ap.add_argument("--project", required=True)
    ap.add_argument("--version", required=True)
    a = ap.parse_args()
    ctx = reg.Ctx(root=Path(a.root), caller="test")
    task = reg.call("task.next", {}, ctx)["result"]["task"]
    if task is None:
        print("NO_TASK", file=sys.stderr)
        return 2
    reg.call("task.claim", {"taskId": task["id"], "projectId": a.project}, ctx)
    out = reg.call("task.deliver", {"taskId": task["id"], "version": a.version,
                                    "note": f"按任务做完 {a.version}，标题卡已提亮；缺真实数据处保持定性表达"}, ctx)["result"]
    print(json.dumps({"taskId": out["id"], "status": out["status"]}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
