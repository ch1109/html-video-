"""S34 归属迁移：把现有资产接到目录 2.1。

  python scripts/s34_migrate.py --dry-run    只生成对照表，不改归属
  python scripts/s34_migrate.py --apply      打开新归属
  python scripts/s34_migrate.py --rollback   关掉新归属，回到旧表

只写一个开关文件 library/catalog/switch.json。资产修订、原归属表、作品选择都不改，
所以重复执行结果相同，关掉就和原来一样。
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from tools import _cache, look_catalog as cat, look_library as lib, look_taxonomy as tax  # noqa: E402

HEAD = ["旧编号", "名称", "类型", "原主库", "原二级分类", "原关联库", "新主库", "新二级分类", "新关联库", "变化", "直接示范的条目", "相近的条目", "依据", "待复核原因"]


def placed(root: Path) -> dict[str, dict]:
    return {i: tax.place(root, a) for i, a in lib.load_all(root).items()}


def digest(rows: dict[str, dict]) -> str:
    return hashlib.sha256(json.dumps(rows, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


def compare(root: Path) -> tuple[dict[str, dict], dict[str, dict]]:
    """同一批资产在旧归属和新归属下的位置。用真实读取函数算两遍，不另写一套规则。"""
    keep = tax.switched
    try:
        tax.switched = lambda _: False
        old = placed(root)
        tax.switched = lambda _: True
        new = placed(root)
    finally:
        tax.switched = keep
    return old, new


def rows(root: Path) -> list[list[str]]:
    old, new = compare(root)
    every, out = lib.load_all(root), []
    linked = {i: cat.for_asset(root, i) for i in every}
    for i, a in every.items():
        o, n = old[i], new[i]
        demo, near = ([r["id"] for r in linked[i] if r["role"] == k] for k in ("demo", "near"))
        what = "换主库" if o["lib"] != n["lib"] else "补关联" if (o["also"], o["sub"]) != (n["also"], n["sub"]) else "不变"
        why = [] if demo else ["只有相近条目，需确认是不是变体"] if near else ["没有对应条目，按现有分类浏览"]
        if n["pending"]:
            why.append("还没有主库")
        out.append([i, a["name"], lib.KIND_NAMES[a["kind"]], o["lib"], o["sub"], " ".join(o["also"]), n["lib"], n["sub"], " ".join(n["also"]), what,
                    " ".join(demo), " ".join(near), (n.get("note") or "原归属") if what != "不变" else "原归属", "；".join(why)])
    return out


def write_table(root: Path, target: Path) -> dict[str, int]:
    data = rows(root)
    missing = set(lib.all_ids(root)) - {r[0] for r in data}
    if missing:
        raise SystemExit(f"对照表漏了 {len(missing)} 条：{sorted(missing)[:5]}")
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("w", encoding="utf-8-sig", newline="") as f:
        csv.writer(f).writerows([HEAD, *data])
    return {"全部旧编号": len(data), **{k: sum(r[9] == k for r in data) for k in ("换主库", "补关联", "不变")},
            "有直接示范条目": sum(bool(r[10]) for r in data), "只有相近条目": sum(bool(r[11]) and not r[10] for r in data), "没有对应条目": sum(not r[10] and not r[11] for r in data)}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group(required=True)
    for k in ("dry-run", "apply", "rollback"):
        g.add_argument(f"--{k}", action="store_true")
    ap.add_argument("--root", type=Path, default=ROOT)
    a = ap.parse_args(argv)
    root, switch = a.root, a.root / "library/catalog/switch.json"
    if bad := [*cat.check(root), *tax.check(root)]:
        print("\n".join(bad[:20]), file=sys.stderr)
        return 1
    if a.rollback:
        switch.unlink(missing_ok=True)
    if a.apply and not switch.is_file():
        _cache._atomic_write_json(switch, {"catalog": cat.load(root)["version"], "at": lib.now()})
    out = write_table(root, root / "specs/S34-inspiration-v4/migration.csv") if a.dry_run else {}
    print(json.dumps({"新归属": "开" if switch.is_file() else "关", "当前归属摘要": digest(placed(root)), **out}, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
