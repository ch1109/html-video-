"""只渲染接缝前后，比较不同动作长度的解码帧。试稿不改变用户的美术选择。"""
from __future__ import annotations

import copy
import json
import os
import subprocess
import tempfile
from pathlib import Path

from tools import _cache, animatic, art_direction, continuity
from tools._fingerprint import file_sha256


def measurements(path, cell, horizontal, band, count, frames, cut, half):
    """去除对比条后逐帧读灰度，测原切点与动作窗口的最大变化，避免只优化一帧。"""
    w, h = cell
    sw, sh = (64, max(8, round(h*64/w))) if w >= h else (max(8, round(w*64/h)), 64)
    n = sw * sh
    output = []
    for i in range(count):
        x, y = (i*w,0) if horizontal else (0,i*(h+band))
        args = ["ffmpeg", "-nostdin", "-v", "error", "-i", str(path), "-an",
                "-vf", f"crop={w}:{h}:{x}:{y},scale={sw}:{sh}:flags=area,format=gray",
                "-f", "rawvideo", "-"]
        raw = subprocess.run(args, capture_output=True, check=True, timeout=45).stdout
        if len(raw) != n*frames:
            raise ValueError("对照样片帧数不完整，无法复核")
        diffs = []
        for j in range(max(1,cut-half), min(frames,cut+half+1)):
            a, b = raw[(j-1)*n:j*n], raw[j*n:(j+1)*n]
            diffs.append((sum(abs(c-d) for c,d in zip(a,b))/n,j))
        peak, pos = max(diffs)
        output.append({"atCut": round(next(v for v,j in diffs if j==cut),2),
                       "peak": round(peak,2), "peakOffset":pos-cut})
    return output


def protect_beats(results, shots, cut):
    """试修不得盖住已有动作点，仍允许导演看完候选后主动采用。"""
    beats = {s["direction"]["landing"] for s in shots}
    beats.update(c["frame"] for s in shots for c in s["cues"])
    for item in results:
        half = item["frames"]//2
        item["overlap"] = sorted(n for n in beats if cut-half <= n < cut+half)


def suggest(lanes):
    base = lanes[0]
    # 仅在切点和整段峰值都有实质下降时给出优先回看的候选。
    choices = [v for v in lanes[1:] if not v.get("overlap") and base["peak"]>=2 and v["peak"] < base["peak"]*.87
               and v["atCut"] < base["atCut"]*.9]
    if not choices:
        return None
    best = min(v["peak"] for v in choices)
    return next(v["mode"] for v in choices if v["peak"] <= best*1.1)


def run(project: Path, frame: int, revision: str, route: str):
    if project.resolve() != project or type(frame) is not int or not isinstance(route, str) or route not in art_direction.RENDER_ROUTES:
        raise ValueError("请选择美术方向和镜头分界")
    data = animatic.plan(project)
    if data["readonly"]:
        raise PermissionError(data["readonly"])
    if revision != data["revision"]:
        raise FileExistsError("工程或选稿已变化，请重新打开预演")
    art = data["art"]
    join = next((j for j in art["joins"] if j["frame"] == frame), None)
    if not join:
        raise ValueError("分界不存在，或相邻镜头太短、存在空档")
    fps = data["fps"]
    i = join["index"]
    if route=="cinema":
        for shot in data["shots"]:
            if shot.get("direction"):
                shot["direction"]["route"]=route
        continuity.bind(data["shots"],fps,art["links"])
    shots = data["shots"][i:i+2]
    span = max(max(join["widths"].values())+1,round(1.25*fps))
    start = max(frame-span,shots[0]["startFrame"])
    end = min(frame+span,shots[1]["endFrameExclusive"])
    cell = data["size"]
    horizontal = cell[0] <= cell[1]
    band = 36
    lanes = []
    for mode, width in join["widths"].items():
        pair = copy.deepcopy(shots)
        continuity.bind(pair, fps, {str(frame):mode})
        # 回看区间可能包含前后另两处分界的动作，保持其原状。
        if "entry" in shots[0]:
            pair[0]["entry"] = shots[0]["entry"]
        if "exit" in shots[1]:
            pair[1]["exit"] = shots[1]["exit"]
        label = continuity.MODES[mode] + (f"   {width*2} 帧" if width else "")
        lanes.append({"pair":pair,"label":label})
    count = len(lanes)
    size = [cell[0]*count,cell[1]+band] if horizontal else [cell[0],(cell[1]+band)*count]
    payload = {"fps":fps,"size":size,"shots":[{"startFrame":start,"endFrameExclusive":end}],
               "trial":{"lanes":lanes,"route":route,"cell":cell,"band":band,"horizontal":horizontal}}
    base = animatic._dir(project, "cuts")
    renderer = animatic.ROOT/"tools/render_animatic.mjs"
    engine = [file_sha256(renderer),file_sha256(animatic.ROOT/"workbench/js/art-film.js")]
    if route=="cinema":
        engine.extend(animatic.cinema_engine())
    key = _cache.hash_payload([data["revision"],frame,route,engine]).split(":")[1][:20]
    video = base/f"compare-{key}.mp4"
    sheet = base/f"compare-{key}.jpg"
    with tempfile.TemporaryDirectory(dir=base) as td:
        tmp = Path(td)
        spec = tmp/"spec.json"
        spec.write_text(json.dumps(payload, ensure_ascii=False),encoding="utf-8")
        animatic._run(["node",str(renderer),str(spec)])
        out = tmp/"trial.mp4"
        args = ["ffmpeg","-nostdin","-v","error","-i",str(tmp/"picture.mp4")]
        audio = data["audio"]
        offset = (audio["offsetFrames"]-start)/fps if audio else 0
        sound = bool(audio and offset < (end-start)/fps and -offset < audio["durationSec"])
        if sound:
            args += ["-i",str(project/audio["path"]),"-map","0:v:0","-map","1:a:0",
                     "-af",f"atrim=start={max(0,-offset)},asetpts=PTS-STARTPTS,adelay={max(0,round(offset*1000))}:all=1,apad",
                     "-c:a","aac","-t",str((end-start)/fps)]
        animatic._run(args+["-c:v","copy","-movflags","+faststart",str(out)])
        half = max(join["widths"].values())
        stats = measurements(out,cell,horizontal,band,count,end-start,frame-start,half)
        results = [{"mode":mode,"frames":width*2,**stats[k]} for k,(mode,width) in enumerate(join["widths"].items())]
        protect_beats(results,shots,frame)
        sample = [frame-start-half//2,frame-start,frame-start+half//2]
        select = "+".join(rf"eq(n\,{f})" for f in sample)
        stack = "scale=840:-2,tile=1x3" if horizontal else "scale=500:-2,tile=3x1"
        animatic._run(["ffmpeg","-nostdin","-v","error","-i",str(out),"-vf",f"select={select},{stack}",
                       "-frames:v","1","-q:v","2",str(tmp/"frames.jpg")])
        if animatic.plan(project)["revision"] != revision:
            raise FileExistsError("试渲染期间工程已变化，请刷新后再试")
        result = animatic._publish(project,out,video,size,end-start,sound)
        os.replace(tmp/"frames.jpg",sheet)
        return {**result,"sheet":"/files/projects/"+project.name+"/"+sheet.relative_to(project).as_posix(),
                "revision":revision,"route":route,"frame":frame,"startFrame":start,"endFrameExclusive":end,
                "fps":fps,"hasAudio":sound,"horizontal":horizontal,"modes":results,"suggestion":suggest(results),
                "sampleFrames":[start+n for n in sample],"halfWindow":half,
                "note":"数值为相邻帧各位置亮度之差的绝对值均值。优先保护原动作点，变化小并不代表更好。"}


def repair(project, revision, route):
    """先渲染原预演，再逐处比较，复测整片。仅保留实际降低了峰值的动作调整。"""
    data = animatic.plan(project)
    if not revision or revision!=data["revision"] or route not in art_direction.RENDER_ROUTES:
        raise ValueError("请核对工程版本和美术方向")
    joins = data["art"]["joins"]
    if not joins:
        raise ValueError("没有可比较的相邻镜头")
    links = data["art"]["links"].copy()
    windows = [(j["frame"],max(j["widths"].values())) for j in joins]

    def render_and_check():
        result = animatic.export_board(project,revision=revision,trial_route=route,trial_links=links)
        path = project.parent.parent/result["url"].removeprefix("/files/")
        metrics = continuity.audit_video(path,windows,result["frames"],result["size"])
        if file_sha256(path) != result["sha256"]:
            raise ValueError("预演文件与试修记录不符")
        return result, metrics

    before, baseline = render_and_check()
    trials = []
    for join, original in zip(joins, baseline):
        key = str(join["frame"])
        print(f'正在试修第 {join["index"]+1} 镜与下一镜的衔接', flush=True)
        current = join["mode"]
        sample = run(project,join["frame"],revision,route)
        candidate = sample["suggestion"]
        if candidate:
            scores = {x["mode"]:x for x in sample["modes"]}
            if scores[candidate]["peak"] < scores[current]["peak"]*.87:
                links[key] = candidate
        overlap = sorted({n for m in sample["modes"] for n in m["overlap"]})
        trials.append({"frame":join["frame"],"protectedFrames":overlap,"original":current,"before":original,
                       "compare":sample["url"],"sheet":sample["sheet"],"proposed":links.get(key,"cut")})
    result, after = render_and_check() if links != data["art"]["links"] else (before,baseline)
    # 多处同时修改后再检查。若窗口峰值没有实质降低，回到原方案，复用其余缓存。
    rollback = False
    for trial, checked in zip(trials,after):
        if trial["original"] == trial["proposed"]:
            continue
        if checked["peak"] >= trial["before"]["peak"]*.9 or checked["atCut"] >= trial["before"]["atCut"]:
            k = str(trial["frame"])
            if trial["original"]=="cut":
                links.pop(k,None)
            else:
                links[k] = trial["original"]
            trial["rolledBack"] = True
            rollback = True
    if rollback:
        result, after = render_and_check()
    for t,m in zip(trials,after):
        t.update(after=m,mode=links.get(str(t["frame"]),"cut"))
    if animatic.plan(project)["revision"] != revision:
        raise FileExistsError("试修期间工程已变化，请刷新后再试")
    return {**result,"route":route,"beforeUrl":before["url"],"links":links,"cuts":trials,
            "changed":sum(t["original"]!=t["mode"] for t in trials),
            "note":"数字反映预演逐帧的亮度变化，改善与否仍需连续观看。未修改已选方案或成片。"}
