"""编号风格集锦。明确选用时绑定到具体版本，并把绘制代码快照留在新项目里。"""
from __future__ import annotations

import html
import json
import re
from pathlib import Path

RUNTIME = Path(__file__).resolve().parents[1] / "workbench/js/style-motion.js"


def params(text: str) -> dict[str, str]:
    """短标题可直接试字，长句留在说明行，避免截断数值。"""
    clauses = [c.strip() for c in re.split(r"[，。！？、；：!?;\n]|(?<!\d)[,:]|[,:](?!\d)", text) if c.strip()]
    focus = next((s for s in clauses if len(s) <= 8), "")
    if not focus:
        number = re.search(r"[-+]?\d[\d,]*(?:\.\d+)?%?", text)
        focus = number[0] if number else ""
    if not focus or len(focus) > 8:
        focus = "✦"
    result = {"value": focus}
    if clauses and focus != clauses[0]:
        result["title"] = clauses[0] if len(clauses[0]) <= 18 else clauses[0][:17] + "…"
    rest = [s for s in clauses if s not in result.values()]
    if rest and len(rest[0]) <= 18:
        result["headline"] = rest[0]
    return result


def metadata(folder: Path) -> dict | None:
    path = folder / "plate.json"
    if not path.is_file():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (ValueError, OSError):
        return None
    if (isinstance(data, dict) and type(data.get("index")) is int and 1 <= data["index"] <= 30
            and all(isinstance(data.get(k), str) for k in ("name", "group", "english", "use"))):
        return data
    return None


def resolve(root: Path, ref: str) -> tuple[str, Path] | None:
    """只在明确的风格字段中解析别名。正式版暗房审片台与集锦的票据变体分别定位。"""
    ref = ref.strip()
    if "@" in ref:
        if not re.fullmatch(r"STYLE-\d{3}@\d+\.\d+\.\d+", ref):
            return None
        sid, version = ref.split("@")
        for stage in ("versions", "candidates"):
            folder = root / "styles" / sid / stage / version
            if (folder / "tokens.json").is_file() and metadata(folder):
                return ref, folder
        return None
    number = re.fullmatch(r"(?:风格)?(?:集锦)?\s*第?\s*(\d{1,2})\s*号?", ref)
    for stage in ("versions", "candidates"):
        for file in sorted(root.glob(f"styles/STYLE-*/{stage}/*/plate.json")):
            folder = file.parent
            item = metadata(folder)
            if not item or not (folder / "tokens.json").is_file():
                continue
            sid = folder.parents[1].name
            name = item["name"] + ("（票据）" if item["index"] == 30 else "")
            if ((number and int(number[1]) == item["index"])
                    or ref in (sid, name, f'{item["index"]:02} {item["name"]}')):
                return f"{sid}@{folder.name}", folder
    return None


def attach(project: Path, folder: Path, title: str) -> None:
    """本地预览和可复用画面组件。不修改项目的剪辑时间线或成片。"""
    meta = metadata(folder)
    if not meta:
        return
    tokens = json.loads((folder / "tokens.json").read_text(encoding="utf-8"))
    palette = tokens["color"]["palette"]
    config = json.dumps([meta["index"], palette], ensure_ascii=True)
    directory = project / "style"
    directory.mkdir(exist_ok=True)
    js = RUNTIME.read_text(encoding="utf-8") + """
// 每个画布持有独立状态。progress 是当前镜头的归一化时间。
globalThis.drawPlate = (() => {
  const cache = new WeakMap();
  return (canvas, progress, data) => {
    if (!cache.has(canvas)) cache.set(canvas, createStylePlate(canvas, ...""" + config + """));
    cache.get(canvas)(progress, data);
  };
})();
"""
    (directory / "plate.js").write_text(js, encoding="utf-8")
    (directory / "design.md").write_text((folder / "design.md").read_text(encoding="utf-8"), encoding="utf-8")
    preview = """<!doctype html><html lang="zh"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>动效试样</title><style>
body{margin:0;background:#171719;color:white;font:15px system-ui;display:grid;justify-items:center;gap:14px}
canvas{height:min(81vh,166vw);margin-top:2vh}input,button{font:inherit;border-radius:5px;padding:6px}
</style><canvas width="1080" height="1920"></canvas>
<label>主词 <input maxlength="8" size="10" value="VALUE"> <button>暂停</button></label>
<script src="plate.js"></script><script>
const c=document.querySelector('canvas'),input=document.querySelector('input'),btn=document.querySelector('button');
let active=true, progress=0;
function paint(){drawPlate(c,progress,{title:TITLE, value:input.value});}
function tick(t){if(active){progress=(t%2400)/2400;paint();requestAnimationFrame(tick)}}
btn.onclick=()=>{active=!active;btn.textContent=active?'暂停':'播放';if(active)requestAnimationFrame(tick)};
input.oninput=paint;requestAnimationFrame(tick);
</script></html>"""
    # JS 字符串和 HTML 属性各自转义，片名不能关闭 script。
    encoded = json.dumps(title, ensure_ascii=True).replace("<", r"\u003c")
    preview = preview.replace('value="VALUE"', f'value="{html.escape(title[:4])}"').replace("title:TITLE", "title:" + encoded)
    (directory / "preview.html").write_text(preview, encoding="utf-8")

