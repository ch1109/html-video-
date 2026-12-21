"""脚本逐句来源与分镜素材核对。仅记录依据，不代替事实核查或授权判断。"""
from __future__ import annotations

import hashlib
import json
import os
import re
import tempfile
from pathlib import Path

from tools import asset_licenses, project_meta

NUMBER = re.compile(r"\d+(?:[.,]\d+)*(?:%|％|万|亿|天|年|元|个月)?|[零〇一二两三四五六七八九十百千万亿]+(?:成|倍|天|年|元|次|小时|分钟|秒|个月|周|日|月|%|％)")
MARKERS = re.compile(r"必须|禁止|不得|严禁|唯一|最高|最低|第一名|全部|一定|总是|从不|都不能|根据|数据显示|研究表明")


def _hash(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _load(project: Path) -> tuple[dict, str]:
    path = project / "plan" / "evidence.json"
    if path.resolve() != project.resolve() / "plan" / "evidence.json":
        raise ValueError("来源记录路径异常")
    raw = path.read_bytes() if path.exists() else b"{}"
    data = json.loads(raw)
    if not isinstance(data, dict) or any(not isinstance(item, dict) or not isinstance(item.get("source"), str)
                                        or not isinstance(item.get("text"), str) for item in data.values()):
        raise ValueError("来源记录无法读取，请先检查文件")
    return data, _hash(raw)


def inspect(project: Path) -> dict:
    records, revision = _load(project)
    cfg = project_meta.load_cfg(project)
    _, script = project_meta.find_script(project)
    lines = []
    occurrences = {}
    for sentence in re.split(r"(?<=[。！？!?；;])|\n+", script):
        text = sentence.strip()
        if not text:
            continue
        occurrences[text] = occurrences.get(text, 0) + 1
        key = _hash(text.encode())[:24] + "-" + str(occurrences[text])
        flags = list(dict.fromkeys(NUMBER.findall(text) + MARKERS.findall(text)))
        source = records.get(key, {}).get("source", "")
        lines.append({"id": key, "text": text, "flags": flags, "source": source})
    active = {row["id"] for row in lines}
    stale = [dict(value, id=key) for key, value in records.items() if key not in active]
    plan = project / "plan/storyboard.json"
    sb = asset_licenses._read_json_safe(plan)
    assets, violations = asset_licenses.scan_assets(sb, cfg, asset_licenses.collect_index(project.parent.parent, project))
    missing = [row for row in assets if not row["commercialEligible"] or not row["source"]]
    gaps = sum(bool(row["flags"]) and not row["source"] for row in lines)
    readonly = project_meta.readonly_reason(project)
    if cfg.get("status") == "approved":
        readonly = "已验收，若需改动请先复制项目"
    return {"projectId": project.name, "revision": revision, "scriptSha256": _hash(script.encode()),
            "readonly": readonly, "lines": lines, "unmatched": stale, "assets": assets, "violations": violations,
            "summary": {"lines": len(lines), "flaggedWithoutSource": gaps, "unmatched": len(stale),
                        "assets": len(assets), "assetsToCheck": len(missing), "violations": len(violations),
                        "storyboardAvailable": isinstance(sb, dict)},
            "scope": "仅检查当前脚本与可识别的分镜引用。关键词提示可能有遗漏，登记来源不表示已经核实。"}


def update(project: Path, body: dict) -> dict:
    before = inspect(project)
    if before["readonly"]:
        raise PermissionError(before["readonly"])
    if any(body.get(k) != before[k] for k in ("revision", "scriptSha256")):
        raise FileExistsError("脚本或来源已变化，请刷新后核对")
    entries, _ = _load(project)
    line = next((row for row in before["lines"] if row["id"] == body.get("lineId")), None)
    source = body.get("source")
    if not line or not isinstance(source, str) or not source.strip() or len(source) > 1500:
        raise ValueError("请选择原句并填写来源，最多 1500 字")
    entries[line["id"]] = {"text": line["text"], "source": source.strip()}
    path = project / "plan/evidence.json"
    path.parent.mkdir(exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, mode="w", encoding="utf-8", delete=False) as out:
        json.dump(entries, out, ensure_ascii=False, indent=2)
    os.replace(out.name, path)
    return inspect(project)
