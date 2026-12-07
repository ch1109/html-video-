#!/usr/bin/env python3
"""假 Claude Code 命令行（S6-W1 测试用，不产生任何 API 调用）。

按环境变量 FAKE_CLAUDE_SCENARIO 回放预录的 stream-json，并模拟 Agent 对项目的改动：
- fix        修改工程文件 → 模拟 render 导出新版本 → 报告全部 fixed
- partial    第一条 fixed，其余 not_fixed
- no_report  有改动和新版本，但不写报告
- outside    正常修复，但额外在项目目录之外写了文件
- error      预算耗尽，is_error=true，退出码 1
- sleep      启动后长时间等待（用于测试取消）
- denied     有一次操作被权限规则拒绝，其余同 fix
- noop       只读不改，报告全部 not_fixed（模拟 Agent 误以为无权执行而放弃）
FAKE_CLAUDE_ARGV_LOG 指定时，把收到的参数写入该文件供断言。
FAKE_CLAUDE_OUTPUT_CHECK=pass|needs-review|stale 时，模拟 render 写出 checks/output.json（stale 表示 sha256 不对应新版本）。
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import sys
import time
from pathlib import Path


def emit(ev: dict) -> None:
    print(json.dumps(ev, ensure_ascii=False), flush=True)


def main() -> int:
    argv = sys.argv[1:]
    log = os.environ.get("FAKE_CLAUDE_ARGV_LOG")
    if log:
        Path(log).write_text(json.dumps(argv, ensure_ascii=False), encoding="utf-8")
    scenario = os.environ.get("FAKE_CLAUDE_SCENARIO", "fix")
    prompt = argv[argv.index("-p") + 1]
    session = argv[argv.index("--resume") + 1] if "--resume" in argv else argv[argv.index("--session-id") + 1]
    pid = re.search(r"projects/(PROJECT-[A-Za-z0-9_-]+)/", prompt).group(1)
    rev = re.search(r"(REV-\d{3,})", prompt).group(1)
    fb_ids = list(dict.fromkeys(re.findall(r"\[(FB-\d+)\]", prompt)))
    root = Path.cwd()
    proj = root / "projects" / pid

    emit({"type": "system", "subtype": "init", "session_id": session, "model": "fake-model", "tools": []})
    if scenario == "sleep":
        time.sleep(60)
        return 0
    time.sleep(float(os.environ.get("FAKE_CLAUDE_DELAY", "0")))  # 界面走查：留出截图「修订中」的时间
    emit({"type": "assistant", "message": {"content": [
        {"type": "text", "text": "先看分镜和工程文件。"},
        {"type": "tool_use", "name": "Read", "input": {"file_path": str(proj / "plan" / "storyboard.json")}},
    ]}})
    emit({"type": "user", "message": {"content": [{"type": "tool_result", "content": "{...}", "is_error": False}]}})

    if scenario == "error":
        emit({"type": "result", "subtype": "error_max_budget_usd", "is_error": True, "total_cost_usd": 5.01,
              "duration_ms": 1200, "num_turns": 3, "session_id": session, "result": ""})
        return 1

    if scenario == "denied":
        emit({"type": "assistant", "message": {"content": [
            {"type": "tool_use", "name": "Write", "input": {"file_path": str(root / "styles" / "x.css")}}]}})
        emit({"type": "system", "subtype": "permission_denied"})
        emit({"type": "user", "message": {"content": [
            {"type": "tool_result", "content": "Permission to use Write has been denied", "is_error": True}]}})

    if scenario == "noop":
        rep = proj / "review" / "revisions" / f"{rev}.agent.json"
        rep.parent.mkdir(parents=True, exist_ok=True)
        rep.write_text(json.dumps({"results": [{"feedbackId": f, "outcome": "not_fixed", "summary": "Bash 被拒绝，未修改"}
                                               for f in fb_ids], "notes": ""}, ensure_ascii=False), encoding="utf-8")
        emit({"type": "result", "subtype": "success", "is_error": False, "total_cost_usd": 0.3,
              "duration_ms": 900, "num_turns": 4, "session_id": session, "result": "未修改"})
        return 0

    comp = proj / "composition" / "index.html"
    comp.write_text(comp.read_text(encoding="utf-8") + "\n<!-- fixed -->\n", encoding="utf-8")
    emit({"type": "assistant", "message": {"content": [
        {"type": "tool_use", "name": "Edit", "input": {"file_path": str(comp)}}]}})

    if scenario == "revise_twice":
        emit({"type": "assistant", "message": {"content": [
            {"type": "tool_use", "name": "Bash",
             "input": {"command": f".venv/bin/python tools/studio.py revise --project projects/{pid} --kind scene_text --reason \"首轮渲染后复核微调\""}}]}})

    # 模拟 studio.py render：追加新导出版本
    cfg = json.loads((proj / "project.json").read_text(encoding="utf-8"))
    ver = f"v{len(cfg.get('exports') or []) + 1:03d}"
    prev = proj / "exports" / f"v{len(cfg.get('exports') or []):03d}.mp4"
    if os.environ.get("FAKE_CLAUDE_COPY_EXPORT") and prev.is_file():
        (proj / "exports" / f"{ver}.mp4").write_bytes(prev.read_bytes())  # 界面走查：让新版本可播放
    else:
        (proj / "exports" / f"{ver}.mp4").write_bytes(b"fake-mp4")
    oc = os.environ.get("FAKE_CLAUDE_OUTPUT_CHECK")
    if oc:
        sha = hashlib.sha256((proj / "exports" / f"{ver}.mp4").read_bytes()).hexdigest()
        checks = [{"name": "spec", "state": "pass", "value": None, "detail": None}]
        if oc == "needs-review":
            checks += [{"name": "first-frame", "state": "needs-review", "value": 0.0, "detail": "首帧亮像素占比"},
                       {"name": "blank-run", "state": "needs-review",
                        "value": [{"startFrame": 110, "endFrame": 135, "sec": 0.867}], "detail": "转场空帧"}]
        (proj / "checks").mkdir(exist_ok=True)
        (proj / "checks" / "output.json").write_text(json.dumps({
            "tool": "check_output", "status": "pass" if oc == "pass" else "needs-review",
            "metrics": {"sha256": "0" * 64 if oc == "stale" else sha}, "checks": checks}), encoding="utf-8")
    cfg.setdefault("exports", []).append({
        "version": ver,
        "path": f"exports/{ver}.mp4",
        "sha256": hashlib.sha256((proj / "exports" / f"{ver}.mp4").read_bytes()).hexdigest(),
        "changes": rev,
    })
    if os.environ.get("FAKE_CLAUDE_ADVANCE_AWAITING"):
        cfg["status"] = "awaiting_review"
    (proj / "project.json").write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")
    emit({"type": "assistant", "message": {"content": [
        {"type": "tool_use", "name": "Bash",
         "input": {"command": f".venv/bin/python tools/studio.py render --project projects/{pid} --changes \"{rev}\""}}]}})

    if scenario == "outside":
        (root / "stray.txt").write_text("越界", encoding="utf-8")

    if scenario != "no_report":
        results = []
        for i, fid in enumerate(fb_ids):
            fixed = scenario != "partial" or i == 0
            results.append({"feedbackId": fid, "outcome": "fixed" if fixed else "not_fixed",
                            "summary": "已调整入场节奏" if fixed else "需要换素材，超出本次范围",
                            "checkedFrames": [90, 96, 102]})
        rep = proj / "review" / "revisions" / f"{rev}.agent.json"
        rep.parent.mkdir(parents=True, exist_ok=True)
        rep.write_text(json.dumps({"results": results, "notes": "无"}, ensure_ascii=False), encoding="utf-8")

    emit({"type": "result", "subtype": "success", "is_error": False, "total_cost_usd": 0.42,
          "duration_ms": 3400, "num_turns": 6, "session_id": session, "result": f"{rev} 修订完成。"})
    return 0


if __name__ == "__main__":
    sys.exit(main())
