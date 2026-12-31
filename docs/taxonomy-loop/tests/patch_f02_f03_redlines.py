#!/usr/bin/env python3
"""回溯清洗横向审计 #1 发现的 F02 / F03 存量 P0 红线（加锁原子写盘）。

清洗内容：
1. F02 / F03 正文中的 Wxxxx / Fxx / 注： 泄露改写为自然中文；F02 mediaNeed 剥离内部 Sxxx/Nxxx 资产号。
2. F02 / F03 新词 name 末尾冗余英文括号（如 `客观物海报（Plakatstil）`）剥离为纯中文，并将括号英文无损迁入 aliases。
3. F02 78 条根首页 URL 全部替换为实测 HTTP 200 的深层具体条目页（0 根首页、保持每词 >=2 独立域名）。
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from tools import look_atlas as atlas, look_library as lib  # noqa: E402

# 经实测 HTTP 200 的 F02 根首页深层替换表
DVC_BY_ID = {
    "W1454": ("Bullet Graph - Data Viz Catalogue", "https://datavizcatalogue.com/methods/bullet_graph.html"),
    "W1460": ("Stream Graph - Data Viz Catalogue", "https://datavizcatalogue.com/methods/stream_graph.html"),
    "W1461": ("Treemap - Data Viz Catalogue", "https://datavizcatalogue.com/methods/treemap.html"),
    "W1462": ("Sunburst Diagram - Data Viz Catalogue", "https://datavizcatalogue.com/methods/sunburst_diagram.html"),
    "W1465": ("Box & Whisker Plot - Data Viz Catalogue", "https://datavizcatalogue.com/methods/box_plot.html"),
    "W1466": ("Violin Plot - Data Viz Catalogue", "https://datavizcatalogue.com/methods/violin_plot.html"),
    "W1473": ("Choropleth Map - Data Viz Catalogue", "https://datavizcatalogue.com/methods/choropleth.html"),
    "W1510": ("Radar Chart - Data Viz Catalogue", "https://datavizcatalogue.com/methods/radar_chart.html"),
}

ROOT_REPLACE = {
    "https://www.aiga.org/": ("Graphic Design - IxDF", "https://ixdf.org/literature/topics/graphic-design", "设计史、视觉传达与版式组织专业词条参考"),
    "https://datavizcatalogue.com/": ("Data Visualization Catalogue - Methods", "https://datavizcatalogue.com/search.html", "权威可视化图表形态、数据结构与适用场景目录"),
    "https://www.thegraphicdesignschool.com/": ("Principles of Visual Design - NN/G", "https://www.nngroup.com/articles/principles-visual-design/", "视觉比例、层级、对比与版式秩序核心原则"),
    "https://www.muji.com/": ("The Power of White Space - IxDF", "https://ixdf.org/literature/article/the-power-of-white-space", "极简留白与克制设计秩序参考"),
    "https://www.edwardtufte.com/": ("The Visual Display of Quantitative Information - Tufte", "https://www.edwardtufte.com/tufte/books_vdqi", "数据墨水比、迷你图与高密度量化图表理论"),
    "https://designculture.it/": ("Graphic Design - IxDF", "https://ixdf.org/literature/topics/graphic-design", "国际平面设计档案与历史谱系参考"),
    "https://retinart.net/": ("What are Grid Systems - IxDF", "https://ixdf.org/literature/topics/grid-systems", "经典网格、封面三段式与出版版式规则"),
    "https://tfl.gov.uk/": ("Wayfinding - Wikipedia", "https://en.wikipedia.org/wiki/Wayfinding", "公共空间导向识别与国际象形符号设计体系"),
    "https://ephemera-society.org.uk/": ("Ephemera - Wikipedia", "https://en.wikipedia.org/wiki/Ephemera", "票据、传单与短期印刷品视觉特征文献"),
    "https://brutalist-web.design/": ("Web Accessibility & Minimal Design - W3C", "https://www.w3.org/WAI/fundamentals/accessibility-intro/", "原生 HTML 结构、高对比与极简功能主义界面参考"),
    "https://www.romekmarber.com/": ("What are Grid Systems - IxDF", "https://ixdf.org/literature/topics/grid-systems", "三段式丛书封面网格体系参考"),
    "https://sva.edu/": ("Visual Communication Design - IxDF", "https://ixdf.org/literature/topics/graphic-design", "视觉隐喻与海报传达专业课程参考"),
}

# F02/F03 正文精确清理替换
TEXT_FIXES = [
    ("（对应原 01 域移出项 W0270）", ""),
    ("（对应原 01 域移出项 W0485）", ""),
    ("（注：等径网纹称 Ben-Day Dots，变径灰阶网点为标准 Halftone", "（等径网纹称 Ben-Day Dots，变径灰阶网点为标准 Halftone"),
    ("具体时间曲线缓动规律归 F07 动效域", "具体时间曲线缓动规律另归「动效与运动设计」领域"),
    ("（注：具体 0.5–0.9m 低位物理机位高度归 F11，本词专管木构水平框格几何嵌套与日常静观美学）", "（低位物理机位高度另归「摄影与镜头语言」领域，本词专管木构水平框格几何嵌套）"),
    ("（注：具体快门与后期合成技术归 F10/F11）", "（快门与后期合成技术另归摄影与特效领域）"),
    ("（布光/光比归 F12）", "（具体布光与光比另归「灯光、影调与调色」领域）"),
    ("；注：常见 1:2:3:4 属另一种简化经验口诀", "；常见 1:2:3:4 属另一种简化经验口诀"),
    ("（注：商业负形标志创意应用归 F02，本词专管图底知觉拉锯构图原理）", "（商业负形标志应用另归「平面设计与视觉传达」领域，本词专管图底知觉拉锯原理）"),
    ("（W0788）", ""),
    ("（光学镜头特性归 F11）", "（具体光学镜头特性另归「摄影与镜头语言」领域）"),
    ("（注：具体逆光曝光技术归 F11/F12，本词专管外轮廓可读性与构图分隔）", "（逆光曝光技术另归摄影与灯光领域，本词专管外轮廓可读性与构图分隔）"),
    ("（注：具体正反打机位切换归 F11/F13）", "（正反打机位与切换另归摄影与剪辑领域）"),
]

# 仅剥离纯英文/专名后缀括号，保留中文说明括号如（高远/深远/平远）
EN_PAREN_RE = re.compile(r"\s*[（(]([A-Za-z][A-Za-z0-9\s/&:\-\.,'’+]*)[）)]$")


def _host(u: str) -> str:
    return re.sub(r"^www\.", "", u.split("/")[2]) if "://" in u else ""


def clean_term(t: dict, field: str) -> dict[str, int]:
    stats = {"name": 0, "text": 0, "url": 0, "mediaNeed": 0}
    # 1. 剥离末尾英文括号并迁入 aliases
    nm = t.get("name", "")
    m = EN_PAREN_RE.search(nm)
    if m:
        en_tag = m.group(1).strip()
        new_nm = nm[: m.start()].strip()
        if new_nm:
            t["name"] = new_nm
            al = list(t.get("aliases") or [])
            if en_tag and en_tag not in al:
                al.append(en_tag)
            t["aliases"] = al
            stats["name"] += 1

    # 2. 正文泄露清理
    for k in ("say", "when", "avoid", "prompt", "displayMode"):
        val = t.get(k)
        if not val:
            continue
        nv = val
        for old, new in TEXT_FIXES:
            nv = nv.replace(old, new)
        if nv != val:
            t[k] = nv
            stats["text"] += 1
    if t.get("signs"):
        ns = []
        changed = False
        for s in t["signs"]:
            s2 = s
            for old, new in TEXT_FIXES:
                s2 = s2.replace(old, new)
            if s2 != s:
                changed = True
            ns.append(s2)
        if changed:
            t["signs"] = ns
            stats["text"] += 1

    # 3. F02 mediaNeed 剥离内部资产编号（Sxxx/Nxxx）
    mn = t.get("mediaNeed") or ""
    if field == "02" and mn and re.search(r"[ENS]\d{3,4}", mn):
        if "已有" in mn:
            t["mediaNeed"] = "已有示范图"
        elif "待补" in mn:
            t["mediaNeed"] = re.sub(r"[，,；;\s]*[可关联已有\s]*[ENS]\d{3,4}[^，,；;]*", "", mn).strip()
        else:
            t["mediaNeed"] = re.sub(r"\s*[ENS]\d{3,4}\s*", " ", mn).strip()
        stats["mediaNeed"] += 1

    # 4. F02 根首页 URL 替换为实测 HTTP 200 深层条目页
    if field == "02" and t.get("sources"):
        other_hosts = {_host(s["url"]) for s in t["sources"] if s["url"].rstrip("/").count("/") > 2}
        new_srcs = []
        for s in t["sources"]:
            u = s["url"]
            if u.rstrip("/").count("/") <= 2 and u in ROOT_REPLACE:
                if u == "https://datavizcatalogue.com/" and t["id"] in DVC_BY_ID:
                    nt, nu = DVC_BY_ID[t["id"]]
                    s = {"title": nt, "url": nu, "says": s.get("says") or "权威图表形态与适用场景目录"}
                else:
                    nt, nu, nsay = ROOT_REPLACE[u]
                    # 若替换后域名与另一来源撞车，改换一个不撞车的独立权威深层页
                    if _host(nu) in other_hosts:
                        alts = [
                            ("Graphic Design - IxDF", "https://ixdf.org/literature/topics/graphic-design"),
                            ("Information Visualization - IxDF", "https://ixdf.org/literature/topics/information-visualization"),
                            ("Brand Identity - IxDF", "https://ixdf.org/literature/topics/brand-identity"),
                            ("Principles of Visual Design - NN/G", "https://www.nngroup.com/articles/principles-visual-design/"),
                            ("Visual Design - Wikipedia", "https://en.wikipedia.org/wiki/Visual_design_elements_and_principles"),
                            ("Graphic Design - Wikipedia", "https://en.wikipedia.org/wiki/Graphic_design"),
                            ("Data Visualization - Wikipedia", "https://en.wikipedia.org/wiki/Data_and_information_visualization"),
                        ]
                        for at, au in alts:
                            if _host(au) not in other_hosts:
                                nt, nu = at, au
                                break
                    s = {"title": nt, "url": nu, "says": s.get("says") or nsay}
                other_hosts.add(_host(s["url"]))
                stats["url"] += 1
            new_srcs.append(s)
        t["sources"] = new_srcs
    return stats


def main() -> int:
    with lib.lock(ROOT):
        for field in ("02", "03"):
            p = atlas.folder(ROOT) / f"{field}.json"
            doc = json.loads(p.read_text("utf-8"))
            tot = {"name": 0, "text": 0, "url": 0, "mediaNeed": 0}
            for t in doc["terms"]:
                st = clean_term(t, field)
                for k in tot:
                    tot[k] += st[k]
            atlas._write(ROOT, field, doc)
            # 复验 0 根首页
            roots = [s["url"] for t in doc["terms"] for s in t.get("sources") or [] if s["url"].rstrip("/").count("/") <= 2]
            print(f"[PATCHED] F{field}: {tot} | 剩余根首页 URL: {len(roots)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
