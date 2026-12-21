"""从已登记的实际成片采样，定位值得回放的地方，不作审美打分或验收。"""
import math
import re
import subprocess

from tools import _media, continuity, project_meta, project_timeline, visual_patterns
from tools._fingerprint import file_sha256


def _features(luma, prev, width):
    count = len(luma)
    mean = sum(luma)/count
    contrast = math.sqrt(sum((v-mean)**2 for v in luma)/count)
    change = sum(abs(x-y) for x,y in zip(luma,prev))/count if prev else None
    gradients = [max(abs(v-luma[i-1]), abs(v-luma[i-width])) if i%width and i>=width else 0
                 for i,v in enumerate(luma)]
    edges = sum(g>35 for g in gradients)/count
    bottom = gradients[int(count*.75):]
    return {"light": round(mean,1), "spread": round(contrast,1),
            "edges": round(edges,3), "lowerEdges": round(sum(g>35 for g in bottom)/len(bottom),3),
            "change": round(change,2) if change is not None else None}


def inspect(project, version):
    cfg = project_meta.load_cfg(project)
    rec = next((e for e in cfg.get("exports", []) if e.get("version") == version), None)
    if not rec or not rec.get("sha256") or not re.fullmatch(r"v[0-9]{3,}", version):
        raise ValueError("需要已登记且带校验值的成片")
    src = (project / str(rec.get("path") or "")).resolve()
    if not src.is_relative_to(project) or not src.is_file() or file_sha256(src) != rec["sha256"]:
        raise ValueError("成片与版本记录不符，请核实文件")
    info = _media.probe(src)
    v = _media.video_stream(info)
    if not v:
        raise ValueError("此版本没有可读取的画面")
    fps, frames = _media.fps_of(v), _media.frame_count(info)
    if fps <= 0 or frames <= 0:
        raise ValueError("无法确定帧率或时长")
    stride = max(1,round(fps/2),math.ceil(frames/480))
    ratio = v["width"]/v["height"]
    w,h = (96,max(8,round(96/ratio))) if ratio>1 else (max(8,round(96*ratio)),96)
    p = subprocess.run(["ffmpeg","-nostdin","-v","error","-i",str(src),"-map","0:v:0",
                        "-vf",rf"select=not(mod(n\,{stride})),scale={w}:{h}:flags=area,format=gray",
                        "-fps_mode","passthrough","-frames:v","480","-f","rawvideo","-"],
                       capture_output=True,timeout=120)
    raw = p.stdout
    if p.returncode or p.stderr or not raw or len(raw)%(w*h) or len(raw)//(w*h)!=math.ceil(frames/stride):
        raise ValueError("帧数或解码异常，无法完成画面检查")
    tl = project_timeline.build(project.parent.parent, project.name, version)
    src_tl = tl["snapshot"] or (tl if not tl["snapshotExpected"] and tl["binding"]["state"] == "in-sync" else None)
    if src_tl and (src_tl["fps"] != fps or src_tl.get("totalFrames") != frames):
        src_tl = None
    points, flags, prev = [], [], None
    samples = {}
    for i in range(0,len(raw),w*h):
        data = raw[i:i+w*h]
        frame = len(points)*stride
        points.append({"frame": frame, "sec": round(frame/fps,3), **_features(data,prev,w)})
        if src_tl:
            samples[frame] = visual_patterns.signature(data,w,h)
        prev = data

    def add(code, start, end, title, note, **extra):
        shot = next((s for s in (src_tl or {}).get("shots", [])
                     if s["startFrame"] <= start < s["endFrameExclusive"]), None)
        flags.append({"code": code,"title": title,"note": note,"frame": start,"sec": round(start/fps,3),
                      "endFrameExclusive":min(end,frames), **extra, "endSec": round(min(end,frames)/fps,3),"shot": shot["title"] if shot else ""})

    def runs(test, duration, code, title, advice):
        begin = None
        for pt in [*points,None]:
            if pt and test(pt):
                if begin is None:
                    begin = pt["frame"]
            elif begin is not None:
                end = pt["frame"] if pt else frames
                if end-begin >= duration*fps:
                    add(code,begin,end,title,advice)
                begin = None

    runs(lambda s:s["light"]<13 or s["light"]>246,.4,"exposure","接近全黑或全白","检查淡入淡出是否有意，暗部是否仍能分清主角。")
    runs(lambda s:s["spread"]<12 and 13<=s["light"]<=246,.9,"flat","明暗层次接近","缩小到手机尺寸，确认主体轮廓和文字能从背景中分离。")
    runs(lambda s:s["change"] is not None and s["change"]<1.5,2,"hold","画面变化很小","回听这一段，确认留白有叙事作用。需要变化时让主体发生变化。")
    runs(lambda s:s["edges"]>.24,.9,"busy","细节密集","确认第一眼看哪里，可尝试让次要信息延后出现。")
    runs(lambda s:s["lowerEdges"]>.25,.9,"lower","底部细节密集","检查字幕与底部纹理是否争抢注意力，必要时压暗背景。")
    runs(lambda s:(s["change"] or 0)>38,1,"rush","明暗连续大幅变化","检查是否刚读到关键词就切走，考虑在结论处停一拍。")
    clips = visual_patterns.layers(project, rec, frames, fps) if src_tl else None
    rows = visual_patterns.compare(src_tl or {},clips,samples,fps,add)
    visual_patterns.reading(src_tl or {},clips,fps,add)
    coverage = dict(layers=clips is not None, comparableShots=sum(r['comparable'] for r in rows),
                    sampledShots=sum(r['sampleFrame'] is not None for r in rows),
                    captions=clips is not None or (src_tl or {}).get('sentenceSource') in ('edit','director-captions','timing-captions'))
    for s in (src_tl or {}).get("sentences", []):
        a,b = s["startSec"], s["endSec"]
        n = len(re.sub(r"[\s，。！？；、]", "",s["text"]))
        if n>=6 and b>a and n/(b-a)>8:
            add("speech",round(a*fps),round(b*fps),"台词时间紧",f'「{s["text"]}」约每秒 {n/(b-a):.1f} 字，核对实际字幕是否来得及读完。')
    shots = (src_tl or {}).get("shots", [])
    pairs = [(a,b) for a,b in zip(shots,shots[1:]) if
             a["endFrameExclusive"]==b["startFrame"] and 0<b["startFrame"]<frames]
    windows = [(b["startFrame"], max(1,round(.3*fps))) for a,b in pairs]
    cuts = continuity.audit_video(src,windows,frames,(v["width"],v["height"]))
    for cut,(a,b) in zip(cuts,pairs):
        sec = cut["frame"]/fps
        cut.update(sec=round(sec,3), previous=a.get("title",""), following=b.get("title",""),
                   replay=[round(max(0,sec-1.25),3),round(min(frames/fps,sec+1.25),3)])
    if file_sha256(src)!=rec["sha256"]:
        raise ValueError("检查期间成片已变化，请重新检查")
    flags.sort(key=lambda f:f["sec"])
    return {"version":version, "sha256":rec["sha256"], "fps":fps, "frames":frames, "stride":stride,
            "shots":rows,"coverage":coverage,"cuts":cuts,"hasTimeline":bool(src_tl), "points":points, "flags":flags,
            "limitations":"构图只比较抽样帧上部四分之三的明暗布局。文字按登记时段统计，未识别画面内嵌文字、遮挡及逐字显隐。"}
