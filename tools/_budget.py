"""原子预算账本、授权检查与分类有界重试守卫（S3-T1，R1.4 / AT-20 / AT-22）。

- 所有外部付费/网络/生图调用前必须检查 permissions 并预留预算；
- 无论成功或失败均在 `<project>/runs/budget-ledger.json` 对账结算（缺失实际报价写 unknown）；
- 确定性故障按同根因两轮上限升级人工，临时故障受限于 maxRetryPerTransientFailure；
- 审美探索与导演迭代（category="aesthetic"）永不受重试计数器阻断。
"""
from __future__ import annotations

import json
import math
import fcntl
from functools import wraps
import os
import secrets
from datetime import datetime
from pathlib import Path
from typing import Any

LEDGER_REL = Path("runs/budget-ledger.json")
RETRY_CATEGORIES = {"transient", "deterministic", "aesthetic"}


class PermissionDeniedError(RuntimeError):
    code = "PERMISSION_DENIED"


class BudgetExceededError(RuntimeError):
    code = "BUDGET_EXCEEDED"


class RetryExhaustedError(RuntimeError):
    code = "RETRY_EXHAUSTED"


def _read_project_cfg(project: Path) -> dict[str, Any]:
    p = project / "project.json"
    if not p.exists():
        return {}
    return json.loads(p.read_text(encoding="utf-8"))


def _atomic_write_json(path: Path, data: dict[str, Any]) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.parent / f".{path.name}.{secrets.token_hex(4)}.tmp"
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)
    return path


def load_ledger(project: str | Path) -> dict[str, Any]:
    """读取项目预算账本；首次创建时继承 project.json 中的 budget 配置。"""
    proj_path = Path(project)
    p = proj_path / LEDGER_REL
    if p.exists():
        ledger = json.loads(p.read_text(encoding="utf-8"))
        # Older ledgers recorded unknown costs only on individual calls.
        if "unresolved" not in ledger:
            ledger["unresolved"] = round(sum(
                float(call.get("estimatedCost", 0)) for call in ledger.get("calls", [])
                if call.get("costNote") == "unknown"
            ), 6)
        return ledger
    cfg = _read_project_cfg(proj_path)
    budget = cfg.get("budget") or {}
    return {
        "currency": budget.get("currency", "CNY"),
        "maxExternalSpend": float(budget.get("maxExternalSpend", 0.0) or 0.0),
        "spent": 0.0,
        "reserved": 0.0,
        "unresolved": 0.0,
        "maxRetryPerTransientFailure": int(
            1 if budget.get("maxRetryPerTransientFailure") is None else budget.get("maxRetryPerTransientFailure")
        ),
        "maxDeterministicRoundsPerRootCause": int(
            2
            if budget.get("maxDeterministicRoundsPerRootCause") is None
            else budget.get("maxDeterministicRoundsPerRootCause")
        ),
        "calls": [],
        "retryCounts": {},
    }


def save_ledger(project: str | Path, ledger: dict[str, Any]) -> Path:
    """原子落盘 `<project>/runs/budget-ledger.json`。"""
    return _atomic_write_json(Path(project) / LEDGER_REL, ledger)


def check_permission(project_cfg: dict[str, Any], capability: str) -> None:
    """核验项目显式授权开关，未开启为 True 即抛出 PermissionDeniedError。"""
    perms = project_cfg.get("permissions") or {}
    if perms.get(capability) is not True:
        raise PermissionDeniedError(f"项目未授权 {capability}=true，禁止执行外部/敏感操作")


def _serialized(fn):
    @wraps(fn)
    def locked(project, *args, **kwargs):
        folder = Path(project) / LEDGER_REL.parent
        folder.mkdir(parents=True, exist_ok=True)
        with (folder / ".budget.lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            return fn(project, *args, **kwargs)
    return locked


@_serialized
def reserve(
    project: str | Path,
    *,
    provider: str,
    action: str,
    estimated_cost: float = 0.0,
    required_permissions: tuple[str, ...] = (),
) -> str:
    """在外部调用前原子校验权限与预算余量并预留额度，返回 callId。"""
    if not math.isfinite(estimated_cost) or estimated_cost < 0:
        raise ValueError("estimated_cost 不能为负数")
    proj_path = Path(project)
    cfg = _read_project_cfg(proj_path)
    for cap in required_permissions:
        check_permission(cfg, cap)

    ledger = load_ledger(proj_path)
    limit = float(ledger.get("maxExternalSpend", 0.0))
    projected = float(ledger.get("spent", 0.0)) + float(ledger.get("reserved", 0.0)) + float(ledger.get("unresolved", 0)) + float(estimated_cost)
    if projected > limit + 1e-9:
        raise BudgetExceededError(
            f"预算不足：{provider}/{action} 预估 {estimated_cost} 将使累计占用 {projected:.4f} 超过上限 {limit:.4f}"
        )

    call_id = f"CAL-{len(ledger.get('calls', [])) + 1:03d}-{secrets.token_hex(2)}"
    ledger["reserved"] = round(float(ledger.get("reserved", 0.0)) + float(estimated_cost), 6)
    ledger.setdefault("calls", []).append({
        "callId": call_id,
        "provider": provider,
        "action": action,
        "estimatedCost": float(estimated_cost),
        "actualCost": None,
        "status": "reserved",
        "at": datetime.now().isoformat(timespec="seconds"),
    })
    save_ledger(proj_path, ledger)
    return call_id


@_serialized
def settle(
    project: str | Path,
    call_id: str,
    *,
    actual_cost: float | None,
    status: str = "settled",
    note: str | None = None,
) -> dict[str, Any]:
    """按 callId 释放预留额度并实记实际费用（无法获知费用时标 unknown）。"""
    proj_path = Path(project)
    ledger = load_ledger(proj_path)
    target = next((c for c in ledger.get("calls", []) if c.get("callId") == call_id), None)
    if target is None:
        raise KeyError(f"未找到预算预留记录: {call_id}")
    pending = target.get("costNote") == "unknown"
    if (pending and actual_cost is None) or (not pending and target.get("status") != "reserved"):
        return target
    if status == "reserved":
        raise ValueError("结算后不可继续处于预留状态")
    if actual_cost is not None and (not math.isfinite(actual_cost) or actual_cost < 0):
        raise ValueError("实际费用无效")
    est = float(target.get("estimatedCost", 0.0))
    bucket = "unresolved" if pending else "reserved"
    ledger[bucket] = max(0.0, round(float(ledger.get(bucket, 0.0)) - est, 6))
    target.pop("costNote", None)
    if actual_cost is None:
        target["actualCost"] = None
        target["costNote"] = "unknown"
        ledger["unresolved"] = round(ledger.get("unresolved", 0) + est, 6)
    else:
        target["actualCost"] = float(actual_cost)
        ledger["spent"] = round(float(ledger.get("spent", 0.0)) + float(actual_cost), 6)
    target["status"] = status
    target["settledAt"] = datetime.now().isoformat(timespec="seconds")
    if note:
        target["note"] = note
    save_ledger(proj_path, ledger)
    return target


@_serialized
def record_retry(project: str | Path, *, category: str, root_cause: str) -> int:
    """记录故障或修订次数；transient 与 deterministic 超限抛 RetryExhaustedError，aesthetic 永不阻断。"""
    if category not in RETRY_CATEGORIES:
        raise ValueError(f"未知重试类别: {category!r}")
    proj_path = Path(project)
    ledger = load_ledger(proj_path)
    counts = ledger.setdefault("retryCounts", {})
    key = f"{category}:{root_cause}"
    next_count = int(counts.get(key, 0)) + 1

    if category == "transient":
        limit = int(ledger.get("maxRetryPerTransientFailure", 1))
        if next_count > limit:
            raise RetryExhaustedError(f"临时故障 [{root_cause}] 重试已达上限 {limit} 次")
    elif category == "deterministic":
        limit = int(ledger.get("maxDeterministicRoundsPerRootCause", 2))
        if next_count > limit:
            raise RetryExhaustedError(f"确定性故障 [{root_cause}] 同根因修复已达上限 {limit} 轮，须升级人工")

    counts[key] = next_count
    save_ledger(proj_path, ledger)
    return next_count
