#!/usr/bin/env python3
"""把一支样片拼成能直接打开的网页，不联网。

    python3 预览.py <交付/编号 文件夹> [--long | --short]
"""
import base64
import json
import sys
from pathlib import Path

KIT = Path(__file__).resolve().parent
SIZES = {"横版": (1920, 1080), "竖版": (1080, 1920)}
VENDOR = {"draw": "draw.js", "gl": "gl.js", "three": "three.min.js"}


def main() -> int:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) != 1:
        print(__doc__)
        return 2
    src = Path(args[0]).resolve()
    m = json.loads((src / "manifest.json").read_text("utf-8"))
    params = {}
    for p in m.get("params") or []:
        v = p.get("default", "")
        if p["type"] == "image":
            f = src / p["file"]
            v = f"data:image/{'jpeg' if f.suffix == '.jpg' else f.suffix[1:]};base64,{base64.b64encode(f.read_bytes()).decode()}"
        elif p["type"] == "text" and "--long" in sys.argv:
            v = ("把每一件小事都讲清楚再往前走" * 20)[: p["max"]]
        elif p["type"] == "text" and "--short" in sys.argv:
            v = "好的"
        params[p["key"]] = v
    files = [KIT / VENDOR[v] for v in m.get("vendor") or []] + [KIT / "runtime.js", src / "sample.js"]
    code = "\n".join("<script>" + f.read_text("utf-8").replace("</script", "<\\/script") + "</script>" for f in files)
    out = src.parent.parent / "试作"
    out.mkdir(exist_ok=True)
    for name, (w, h) in SIZES.items():
        cfg = {"id": m["id"], "width": w, "height": h, "fps": 30, "params": params, "duration": None, "assetBase": (src / "assets").as_uri() + "/"}
        page = (KIT / "stage.html").read_text("utf-8")
        for k, v in {"__FONTS__": (KIT / "fonts").as_uri() + "/", "__W__": str(w), "__H__": str(h), "__CONFIG__": json.dumps(cfg, ensure_ascii=False).replace("<", "\\u003c"), "__SCRIPTS__": code}.items():
            page = page.replace(k, v)
        bar = f"""<style>body{{overflow:auto!important;background:#222!important}}#stage{{zoom:{0.5 if w > h else 0.42}}}#bar{{position:fixed;left:0;right:0;bottom:0;padding:12px;background:#111;color:#fff;font:16px sans-serif;display:flex;gap:12px}}#bar input{{flex:1}}</style>
<div id="bar"><button id="go">播放</button><input id="at" type="range" min="0" max="{m['duration']}" step="0.033" value="0"><span id="now">0.00 秒</span></div>
<script>const at=document.getElementById("at"),now=document.getElementById("now"),go=document.getElementById("go");let on=0,from=0;
const show=(t)=>{{at.value=t;now.textContent=Number(t).toFixed(2)+" 秒";window.seekTo&&window.seekTo(Number(t))}};at.oninput=()=>{{on=0;show(at.value)}};
go.onclick=()=>{{on=1;from=performance.now()-(at.value>={m['duration']}-.05?0:at.value*1000);requestAnimationFrame(function f(n){{if(!on)return;const t=(n-from)/1000;show(Math.min(t,{m['duration']}));if(t<{m['duration']})requestAnimationFrame(f);else on=0}})}};</script></body>"""
        f = out / f"预览-{m['id']}-{name}.html"
        f.write_text(page.replace("</body>", bar), "utf-8")
        print(f)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
