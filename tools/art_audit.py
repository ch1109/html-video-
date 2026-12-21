"""从已编码重音帧测量亮度、边缘和色彩。指标只辅助查找需要回看的位置。"""
import subprocess


def evaluate(rgb, w, h, target):
    wide = w / h > 1.3
    left, right = (.43, .98) if wide else (.035, .965)
    top, bottom = (.09, .80) if wide else (.25, .79)
    cx, cy = target or ((.70 if wide else .5), .54)
    gray = [(r*54 + g*183 + b*19) >> 8 for r,g,b in zip(rgb[::3],rgb[1::3],rgb[2::3])]
    count = clipped = energy = weighted = colors = 0
    detail, surround = [], []
    inside_light, outside_light = [], []
    radius = min(w,h)*.105
    for y in range(max(1,int(top*h)), int(bottom*h)):
        for x in range(max(1,int(left*w)), int(right*w)):
            i = y*w+x
            value = gray[i]
            edge = (abs(value-gray[i-1])+abs(value-gray[i-w]))/2
            inside = (x-w*cx)**2+(y-h*cy)**2 < radius**2
            (detail if inside else surround).append(edge)
            (inside_light if inside else outside_light).append(value)
            energy += edge
            weighted += edge*x/w
            clipped += value>=249
            colors += rgb[3*i]-rgb[3*i+2]
            count += 1
    mean=lambda values: round(sum(values)/max(1,len(values)),2)
    center = round(weighted/energy,3) if energy else None
    notes=[]
    if target and not (left<=cx<=right and top<=cy<=bottom):
        notes.append("焦点靠近画外或文字区，试着拉远或重新点选主体")
    elif target and mean(detail)<max(2,mean(surround)*.48):
        notes.append("焦点附近纹理偏少，检查是否对准平面或虚化过强")
    if center is not None and abs(center-(left+right)/2)>.18*(right-left):
        notes.append("细节偏向画面一侧，检查是否符合构图意图")
    if clipped/count>.06:
        notes.append("大面积高光接近纯白，检查纸张或金属是否丢失细节")
    return {"focusLuma":mean(inside_light) if inside_light else None, "outsideLuma":mean(outside_light),
            "point":target, "focusDetail":mean(detail) if detail else None, "outsideDetail":mean(surround),
            "edgeCenterX":center,"redMinusBlue":round(colors/count,1),"whitePercent":round(clipped/count*100,2),
            "notes":notes}


def inspect(path,data,points):
    width,height=data["size"]
    w,h=[max(16,round(256*n/max(width,height))) for n in (width,height)]
    samples=[(i,s["direction"]["landing"]) for i,s in enumerate(data["shots"]) if s.get("direction")]
    if not samples:
        return []
    # 按帧号解码，分批限制命令行长度和 RGB 内存。
    rows=[]
    for offset in range(0,len(samples),120):
        batch=samples[offset:offset+120]
        select="+".join(rf"eq(n\,{n})" for _,n in batch)
        cmd=["ffmpeg","-nostdin","-v","error","-xerror","-i",str(path),"-an","-vf",
             f"select={select},scale={w}:{h}:flags=area,format=rgb24","-fps_mode","passthrough",
             "-frames:v",str(len(batch)),"-f","rawvideo","-"]
        raw=subprocess.run(cmd,capture_output=True,check=True,timeout=150).stdout
        size=3*w*h
        if len(raw)!=size*len(batch):
            raise ValueError("无法解码全部重音帧")
        for j,(i,n) in enumerate(batch):
            metrics=evaluate(raw[j*size:(j+1)*size],w,h,points.get(str(i)))
            rows.append({"shot":i,"frame":n,**metrics})
    return rows
