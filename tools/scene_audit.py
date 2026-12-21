"""离线解码试拍副本。仅提供回看线索，保留用户的剪辑决定。"""
import subprocess


def inspect(path, data):
    w,h=data["size"]
    width,height=(72,48) if w>h else (48,72)
    # 避开标题和字幕，横屏主体在画面右侧。
    crop="crop=36:30:34:8" if w>h else "crop=44:38:2:20"
    size=36*30 if w>h else 44*38
    cmd=["ffmpeg","-nostdin","-v","error","-xerror","-i",str(path),"-an","-vf",
         f"scale={width}:{height}:flags=area,format=gray,{crop}","-fps_mode","passthrough","-f","rawvideo","-"]
    with subprocess.Popen(cmd,stdout=subprocess.PIPE) as process:
        try:
            result=measure(process.stdout,data,size)
            if process.stdout.read(1) or process.wait(timeout=15):
                raise ValueError("试拍审片解码异常")
        finally:
            if process.poll() is None:
                process.kill()
    return result


def measure(stream,data,size):
    fps=data["fps"]
    issues=[]
    count=0
    previous=None
    prior_anchor=None
    def diff(a,b):
        return sum(abs(x-y) for x,y in zip(a,b))/size

    for index,shot in enumerate(data["shots"]):
        if shot["startFrame"]!=count:
            raise ValueError("预演分镜不连续")
        d=shot.get("direction")
        anchor=None
        peak=0
        transition=False
        dark=still=0
        longest=black=(0,0)
        def flag(kind,n,detail):
            issues.append({"shot":index,"frame":n,"kind":kind,"detail":detail})
        for n in range(count,shot["endFrameExclusive"]):
            frame=stream.read(size)
            if len(frame)!=size:
                raise ValueError("审片缺帧")
            count+=1
            if d:
                if n==d["landing"]:
                    anchor=frame
                dark=dark+1 if max(frame)<22 else 0
                black=max(black,(dark,n))
                if previous is not None and n>shot["startFrame"]:
                    delta=diff(frame,previous)
                    still=still+1 if delta<.35 else 0
                    longest=max(longest,(still,n))
                    if delta>peak:
                        peak,at=delta,n
                        transition=any(e and abs(n-e["cut"])<=e["half"] for e in (shot.get("entry"),shot.get("exit")))
            previous=frame
        if anchor is not None:
            if black[0]>=max(2,.2*fps):
                flag("dark",black[1]-black[0]+1,"主体区域接近全黑，请核对布光或留黑意图")
            elif longest[0]>=1.35*fps:
                flag("hold",longest[1]-longest[0],f"主体近静止 {longest[0]/fps:.1f} 秒，请核对是否需要停留")
            if prior_anchor is not None and diff(anchor,prior_anchor)<5:
                flag("repeat",d["landing"],"与上一镜重音画面相近，试换景别或布景")
            if peak>23:
                if transition:
                    flag("transition",at,"转场移动较快，请确认主体走向与重音是否清楚")
                else:
                    flag("jump",at,f"镜内相邻帧亮度平均变化 {peak:.1f}，检查物体突跳")
            if shot["endFrameExclusive"]-d["landing"]<fps*.5:
                flag("late",d["landing"],"重音后不足半秒，检查观众能否看清")
        prior_anchor=anchor
    if count!=data["totalFrames"]:
        raise ValueError("审片帧数不符")
    return {"frames":count,"fps":fps,"total":len(issues),"issues":issues[:60]}
