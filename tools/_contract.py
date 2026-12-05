"""统一工具返回契约（PRD §11.2 / DOCUMENTATION §9.2）。

所有 tools/ 脚本输出 {tool, status, runId, artifacts, issues, checks, metrics, nextAction}，
写 stdout 并（给定项目目录时）落盘到 <project>/runs/<runId>.json。
"""
from __future__ import annotations

import json
import secrets
import sys
import time
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

CHECK_STATES = ("pass", "fail", "not-tested", "not-applicable", "needs-review")
RESULT_STATES = ("pass", "fail", "blocked", "needs-review")
EXIT_CODES = {"pass": 0, "needs-review": 0, "fail": 1, "blocked": 2}


def new_run_id() -> str:
    return f"RUN-{datetime.now():%Y%m%d-%H%M%S}-{secrets.token_hex(2)}"


def aggregate(states: list[str]) -> str:
    """fail 优先；未测或待复核不得视为通过。"""
    if "fail" in states:
        return "fail"
    if "needs-review" in states or "not-tested" in states:
        return "needs-review"
    return "pass"


@dataclass
class Check:
    name: str
    state: str
    value: Any = None
    detail: str | None = None

    def __post_init__(self) -> None:
        if self.state not in CHECK_STATES:
            raise ValueError(f"未知检查状态: {self.state}")


@dataclass
class Result:
    tool: str
    runId: str = field(default_factory=new_run_id)
    status: str | None = None
    artifacts: list[str] = field(default_factory=list)
    issues: list[dict] = field(default_factory=list)
    checks: list[Check] = field(default_factory=list)
    metrics: dict[str, Any] = field(default_factory=dict)
    nextAction: str | None = None
    _t0: float = field(default_factory=time.perf_counter, repr=False)

    def add_check(self, check: Check) -> Check:
        self.checks.append(check)
        return check

    def add_issue(self, code: str, message: str, *, severity: str = "blocking",
                  location: str | None = None, retryable: bool = False, **extra: Any) -> None:
        self.issues.append({"code": code, "severity": severity, "location": location,
                            "message": message, "retryable": retryable, **extra})

    def final_status(self) -> str:
        if self.status is not None:
            if self.status not in RESULT_STATES:
                raise ValueError(f"未知结果状态: {self.status}")
            return self.status
        states = [c.state for c in self.checks]
        if any(i["severity"] == "blocking" for i in self.issues):
            states.append("fail")
        return aggregate(states)

    def to_dict(self) -> dict:
        metrics = {**self.metrics, "durationMs": round((time.perf_counter() - self._t0) * 1000)}
        return {
            "tool": self.tool,
            "status": self.final_status(),
            "runId": self.runId,
            "artifacts": self.artifacts,
            "issues": self.issues,
            "checks": [c.__dict__ for c in self.checks],
            "metrics": metrics,
            "nextAction": self.nextAction,
        }

    def emit(self, project_dir: str | Path | None = None, stream=None) -> int:
        data = self.to_dict()
        text = json.dumps(data, ensure_ascii=False, indent=2)
        if project_dir is not None:
            runs = Path(project_dir) / "runs"
            runs.mkdir(parents=True, exist_ok=True)
            (runs / f"{self.runId}.json").write_text(text + "\n", encoding="utf-8")
        print(text, file=stream or sys.stdout)
        return EXIT_CODES[data["status"]]
