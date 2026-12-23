#!/usr/bin/env python3
"""把随仓库维护的规格写成资产修订（AI 推断，待用户确认）。内容没变时不产生新修订，可反复运行。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools import look_library as lib  # noqa: E402


def main() -> int:
    specs = json.loads((ROOT / "library/specs.json").read_text(encoding="utf-8"))
    for aid, spec in specs.items():
        cur = lib.get(ROOT, aid)
        prov = (cur["provenance"].get("spec") or {})
        if cur.get("spec") == lib._spec(spec):
            print(aid, "未变化")
        elif prov.get("basis") == "human":
            print(aid, "用户改过规格，跳过；差异请用 library.propose 提交")
        else:
            a = lib.save(ROOT, aid, {"spec": spec}, base_revision=cur["revision"], by="agent", basis="ai", note="按样片实测整理的规格", replace=True)
            print(aid, "第", a["revision"], "版")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
