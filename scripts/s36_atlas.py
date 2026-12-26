#!/usr/bin/env python3
"""从文章原词表生成图片风格领域的词条底稿（S36）。只用一次：生成以后以 library/atlas/ 为准，不再覆盖。

用法：.venv/bin/python scripts/s36_atlas.py <原词表.json>
原词表是一个字符串数组，按页面顺序放大类、小类和词。
"""
from __future__ import annotations

import csv
import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "library/atlas"
# 小类 → 没考据前先按哪个维度算。同小类里明显不同的写在 ODD
AXIS = {**dict.fromkeys(["A01", "A02", "A03", "A04", "A05"], "school"), **dict.fromkeys(["B01", "B02", "B03", "B04", "B05", "E01", "E04", "G02", "H02", "L01"], "medium"),
        **dict.fromkeys(["C01", "C02", "C03", "C04", "C05", "D01", "D02", "D03", "E03", "F02", "G01"], "form"), **dict.fromkeys(["E02", "F01"], "craft"),
        **dict.fromkeys(["F03", "G03", "H01", "H03", "K02", "K03"], "tech"), **dict.fromkeys(["I01", "I02", "I03"], "culture"), "J01": "era", "J02": "mood", "J03": "mood", "K01": "shape"}
ODD = {
    "craft": "单线描绘 连续线描 交叉排线 点描 白描 水彩晕染 湿画法 干画法 工笔画 写意画 小写意 大写意 没骨画 破墨 泼墨 泼彩 半调网点漫画 清线风格 摄影蒙太奇 长曝光 多重曝光 漏光胶片 交叉冲洗 胶片直闪 数字直闪",
    "form": "速写 建筑线稿 工业设计手稿 微缩景观 微缩模型 沙画",
    "culture": "青绿山水 浅绛山水 金碧山水 界画 文人画 宫廷绘画",
    "shape": "扁平商业插画 几何商业插画 等距插画 2.5D 插画 Q 版动漫 等距三维 等距像素艺术",
    "era": "复古昭和动漫 80 年代日漫 90 年代日漫 美式黄金时代漫画 美式白银时代漫画",
    "tech": "传统赛璐璐动画 现代数字赛璐璐 矢量插画 低多边形 体素艺术 白模渲染",
}
odd = {n: a for a, names in ODD.items() for n in re.findall(r"2\.5D 插画|\d+ 年代日漫|Q 版动漫|\S+", names)}


def build(words: list[str]) -> tuple[dict, list[list[str]]]:
    groups, subs, terms, rows, by = [], [], [], [], {}
    for w in words:
        if m := re.fullmatch(r"([A-L])\. (.+)", w):
            groups.append({"id": m[1], "name": m[2]})
            continue
        if m := re.fullmatch(r"([A-L]\d\d) (.+)", w):
            subs.append({"id": m[1], "name": m[2]})
            continue
        if groups[-1]["id"] == "L" and subs[-1]["id"] != "L01":  # 这一大类原文没有再分小类
            subs.append({"id": "L01", "name": "材料与手工"})
        m = re.fullmatch(r"(.+?)（(.+)）", w)
        name, en, sub = (m[1], m[2], subs[-1]["id"]) if m else (w, "", subs[-1]["id"])
        if name in by:  # 字面一样的只留一条，后来的小类记成引用
            by[name].setdefault("also", []).append(sub)
        else:
            t = {"id": f"W{len(terms) + 1:04}", "name": name, **({"en": en} if en else {}), "sub": sub, "axis": odd.get(name, AXIS[sub]), "state": "raw"}
            by[name] = t
            terms.append(t)
        rows.append([w, sub, by[name]["id"]])
    if miss := set(odd) - set(by):
        raise SystemExit(f"例外表里有对不上的词：{miss}")
    return {"v": 1, "field": "01", "source": "https://chatgpt.com/s/t_6b2f3da6a11c819192448048cad04bc8", "groups": groups, "subs": subs, "terms": terms}, rows


if __name__ == "__main__":
    if (OUT / "01.json").exists():
        raise SystemExit("library/atlas/01.json 已经有了，不覆盖。改词条直接改它")
    d, rows = build(json.loads(Path(sys.argv[1]).read_text("utf-8")))
    OUT.mkdir(parents=True, exist_ok=True)
    head = {k: v for k, v in d.items() if k != "terms"}
    (OUT / "01.json").write_text(json.dumps(head, ensure_ascii=False, indent=1)[:-2] + ',\n "terms": [\n' + ",\n".join("  " + json.dumps(t, ensure_ascii=False) for t in d["terms"]) + "\n ]\n}\n", "utf-8")
    with open(OUT / "source-01.csv", "w", encoding="utf-8", newline="") as fh:
        csv.writer(fh, lineterminator="\n").writerows([["原词", "小类", "词条"], *rows])
    print(len(rows), "个原词，", len(d["terms"]), "个词条，", len(d["groups"]), "大类，", len(d["subs"]), "小类")
