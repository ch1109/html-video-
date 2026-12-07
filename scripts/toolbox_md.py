"""由 system/toolbox/catalog.json 生成 TOOLBOX.md（可读版）。用法：.venv/bin/python scripts/toolbox_md.py"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIR = ROOT / "system" / "toolbox"
CATS = {"engine": "引擎", "motion": "动效", "edit": "剪辑、音频与素材处理", "style": "风格学习", "font": "字体",
        "skill": "Agent skill", "index": "索引"}
ORDER = ["adopt", "trial", "watch", "reject"]


def render(cat: dict) -> str:
    items = cat["items"]
    out = ["# 开源工具箱目录（S7-I）", "",
           f"数据来源：`gh api`（{cat['checkedAt']}）。评级为 **Claude 初评或实测结论**；trial → adopt 需按 `evals/` 评估单的实测结论"
           "报用户决定后才接入（「建议」列为评估后的建议，不等于已接入）。",
           "本文件由 `scripts/toolbox_md.py` 从 `catalog.json` 生成，请勿手改。", "",
           "评估流程：隔离环境安装（scratchpad 独立 venv / node 目录）→ 断网沙箱运行与遥测核查 → 在固定样本上与现有方案对照"
           "（质量、耗时、体积）→ 结论。", ""]
    for key, name in CATS.items():
        rows = sorted((i for i in items if i["category"] == key), key=lambda x: ORDER.index(x["rating"]))
        if not rows:
            continue
        out += [f"## {name}", "", "| 项目 | ★ | 许可 | 最近更新 | 评级 | 建议 | 用途 | 重叠 | 隐私 | 理由 / 结论 | 评估单 |",
                "|---|---|---|---|---|---|---|---|---|---|---|"]
        for i in rows:
            ev = f"[{Path(i['evaluation']).name}](evals/{Path(i['evaluation']).name})" if i.get("evaluation") else "—"
            out.append(f"| [{i['repo']}](https://github.com/{i['repo']}) | {i['stars'] / 1000:.1f}k | {i['license']} | {i['pushedAt']} "
                       f"| **{i['rating']}** | {i.get('recommendation') or '—'} | {i['purpose']} | {i['overlap']} | {i['privacyRisk']} "
                       f"| {i['reason']} | {ev} |")
        out.append("")
    return "\n".join(out)


if __name__ == "__main__":
    (DIR / "TOOLBOX.md").write_text(render(json.loads((DIR / "catalog.json").read_text(encoding="utf-8"))), encoding="utf-8")
