"""跨镜动作与回看区间。只把相邻镜头的几何参数带入缓存依赖。"""
from __future__ import annotations

MODES = {"cut": "硬切", "match": "快速衔接", "glide": "舒展衔接"}


def pose(shot):
    d = shot["direction"]
    state = {"index": shot["index"], "start": shot["startFrame"], "end": shot["endFrameExclusive"],
             "blocking": d["blocking"], "landing": d["landing"], "motif": d.get("motif", "")}
    if d.get("route") == "cinema":
        state["studio"] = {k: shot["studio"][k] for k in ("prop", "values", "marks", "contract", "records")}
        if "space" in shot["studio"]:
            state["studio"]["space"]=shot["studio"]["space"]
        if "lens" in shot["studio"]:
            state["studio"]["lens"]=shot["studio"]["lens"]
        if "scene" in shot["studio"]:
            state["studio"]["scene"]=shot["studio"]["scene"]
    return state


def motif(title):
    if any(word in title for word in ("合同", "凭证", "发票", "文书", "档案", "账单")):
        return "paper"
    if any(word in title for word in ("证据链", "串联", "连接", "闭环")):
        return "chain"
    if any(word in title for word in ("记录", "留痕", "轨迹", "路径")):
        return "trace"
    return ""


def bind(shots, fps, choices):
    """窗口两侧最多各用该镜的 1/3。空档、太短的镜头不自动拼接。"""
    joins = []
    for shot in shots:
        shot.pop("entry", None)
        shot.pop("exit", None)
    for i, (a, b) in enumerate(zip(shots, shots[1:])):
        cut = b["startFrame"]
        if not a.get("direction") or not b.get("direction") or cut != a["endFrameExclusive"]:
            continue
        limit = min(cut-a["startFrame"], b["endFrameExclusive"]-cut)//3
        if limit < 2:
            continue
        short = min(limit, max(2, round(.22*fps)))
        long = min(limit, max(3, round(.45*fps)))
        widths = {"cut": 0, "match": short}
        if long > short:
            widths["glide"] = long
        mode = choices.get(str(cut), "cut")
        if not isinstance(mode, str) or mode not in widths:
            raise ValueError("选定的衔接时长不适用于当前镜头")
        n = widths[mode]
        if n:
            item = {"cut": cut, "half": n, "from": pose(a), "to": pose(b)}
            a["exit"] = item
            b["entry"] = item
        joins.append({"frame": cut, "index": i, "mode": mode, "widths": widths,
                      "from": a["title"], "to": b["title"]})
    return joins


def validate(art, links):
    valid = {str(j["frame"]): j["widths"] for j in art["joins"]}
    if not isinstance(links, dict) or any(k not in valid or not isinstance(v, str) or v not in valid[k]
                                          for k, v in links.items()):
        raise ValueError("衔接点或模式无效，请重新读取分镜")
    return {k: v for k, v in links.items() if v != "cut"}


def audit_video(path, windows, frames, size):
    """逐帧检查指定区间。按实际帧号取样，保留切点与区间峰值，按批限内存。"""
    import subprocess
    width, height = size
    w, h = (64, max(8, round(64*height/width))) if width>=height else (max(8, round(64*width/height)),64)
    n = w*h
    reports = []
    for ix in range(0, len(windows), 60):
        batch = windows[ix:ix+60]
        spans = [(max(0,c-half-1),min(frames-1,c+half)) for c,half in batch]
        select = "+".join(rf"between(n\,{a}\,{b})" for a,b in spans)
        indices = sorted({k for a,b in spans for k in range(a,b+1)})
        args = ["ffmpeg","-v","error","-nostdin","-i",str(path),"-map","0:v:0",
                "-vf",f"select={select},scale={w}:{h}:flags=area,format=gray",
                "-fps_mode","passthrough","-frames:v",str(len(indices)),"-f","rawvideo","-"]
        p = subprocess.run(args,capture_output=True,timeout=120)
        if p.returncode or p.stderr or len(p.stdout)!=len(indices)*n:
            raise ValueError("镜头交界帧无法完整解码")
        cells = {frame: p.stdout[j*n:(j+1)*n] for j,frame in enumerate(indices)}
        for (cut,half),(a,b) in zip(batch,spans):
            diffs = [(sum(abs(x-y) for x,y in zip(cells[k-1],cells[k]))/n, k) for k in range(a+1,b+1)]
            peak,pos = max(diffs)
            delta = next(v for v,k in diffs if k==cut)
            nearby = sorted(v for v,k in diffs if k!=cut) or [0]
            typical = nearby[len(nearby)//2]
            reports.append({"frame":cut,"atCut":round(delta,2),"peak":round(peak,2),"peakOffset":pos-cut,
                            "nearby":round(typical,2),"abrupt":delta>max(8,typical*3)})
    return reports
