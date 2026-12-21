"""同一分镜的导演试拍。候选、复核和剪辑决定均保留为副本。"""
from copy import deepcopy
import json
import os
from pathlib import Path
import tempfile

from tools import animatic, cinema
from tools._fingerprint import file_sha256

NAMES = ["原摄影棚", "场景叙事", "细节特写"]
FIELDS = ("props", "scenes", "lenses", "spaces")


def setting(prop):
    """景物与主体共用空间。保留台历、卡片上的原文，避免新增事实性标签。"""
    from math import cos, sin, tau
    parts=[]
    def add(shape,finish,at,size,angle=0,**extra):
        parts.append(dict(shape=shape,finish=finish,at=at,size=size,turn=[0,0,angle],**extra))
    if prop=="dates":
        for radius in (2.95,3.09):
            add("ring","gold",[0,0,.09],[radius,radius,.016])
        for i in range(60):
            a=i*tau/60
            add("box","gold" if i%5 else "ivory",[2.77*sin(a),2.77*cos(a),.08],
                [.045,.12 if i%5 else .34,.04],-a)
        add("box","red",[.43,1.27,.13],[.06,2.71,.06],-.33)
        add("box","gold",[-.89,-.79,.15],[.08,2.4,.06],-.85)
    elif prop=="thread":
        add("ring","gold",[-1.67,-1.03,.54],[.71,.71,.07],**{"from":[-2.4,-2,.54],"span":True})
        add("box","bronze",[-2.39,-1.84,.54],[.155,.92,.18],-.73,
            **{"from":[-3.12,-2.81,.54],"span":True})
        for x,y in ((-1.85,2.6),(1.58,-2.49)):
            add("ring","gold",[x,y,.09],[.18,.18,.04])
    elif prop=="scale":
        for k in (-1,1):
            for x in (1.25,1.96):
                add("box","bronze",[k*x,0,.11],[.28,3.65,.16])
                for y in (-1.86,1.86):
                    add("box","gold",[k*x,y,.15],[.53,.15,.18])
            add("box","gold",[k*1.28,2.34,.17],[2.74,.11,.15],-k*.31)
        for y in (-2.17,2.02):
            add("box","bronze",[0,y,.13],[5,.17,.19])
    else:
        return None
    return {"solo":False,"parts":parts}


def proposals(data):
    studio = data["art"]["studio"]
    base = studio["settings"]
    stage, close = deepcopy(base), deepcopy(base)
    for config in (stage, close):
        for field in FIELDS:
            config.setdefault(field, {})
    for i, shot in enumerate(data["shots"]):
        if not shot.get("studio"):
            continue
        k = str(i)
        d = shot["studio"]
        prop = d["suggested"]
        design = studio["designs"].get(k)
        readable = prop in ("dates", "thread")
        stage["props"][k] = prop
        if suggestion := studio.get("spacePlan",{}).get(k):
            stage["spaces"].setdefault(k,suggestion["space"])
        if design:
            stage["scenes"][k] = design["scene"]
        elif k not in stage["spaces"] and k not in stage["scenes"] and (decor := setting(prop)):
            stage["scenes"][k]=decor
        scene = stage["scenes"].get(k, {})
        moving = next((p for p in scene.get("parts",[]) if p.get("from") and p["shape"]=="ball"),None)
        start,end = ([0,1,.45],[0,0,.85])
        if moving:
            start,end = moving["from"],moving["at"]
        elif prop=="folio":
            end = [.8,-1.1,.68]
        elif prop=="scale":
            end = [0,1.2,1.6]
        elif prop=="chain":
            end = [0,-.7,1.15]
        lighting=cinema.light_plan(prop,stage["spaces"].get(k))
        stage["lenses"][k] = cinema.lens({"spot":lighting["spot"],"contact":lighting["contact"],"start":start,"end":end,"zoom":.92 if stage["spaces"].get(k)=="files" else .96 if scene else 1.03,
            "grade":-.65 if moving else .35, "aperture":.19 if readable else .6})
        close["scenes"].pop(k,None)
        close["props"][k] = prop
        focal = {"folio":[.8,-1.1,.68],"loupe":[.2,-.1,1.1],"scale":[0,1.2,1.6],
                 "thread":[1,1.2,.2],"dates":[0,0,.83],"chain":[0,0,1.1]}.get(prop,[0,0,1])
        close["lenses"][k] = cinema.lens({"start":[-1.1,-1,.1],"end":focal,
            "zoom":1.11 if readable or prop in ("scale","loupe") else 1.22,"grade":.85,"aperture":.23 if readable else .86})
    return [deepcopy(base),stage,close]


def render(project,data,config):
    return animatic.export_board(project,revision=data["revision"],trial_route="cinema",studio=config)


def candidates(project,data):
    for name,config in zip(NAMES,proposals(data)):
        print("正在试拍"+name,flush=True)
        yield render(project,data,config)


def copy_shot(dest, source, k):
    for field in FIELDS:
        values=dest.setdefault(field,{})
        if k in source.get(field,{}):
            values[k]=deepcopy(source[field][k])
        else:
            values.pop(k,None)


def observations(video):
    audit=video["sceneAudit"]
    rows={row["shot"]:{**row,"flags":[]} for row in audit["art"]}
    for issue in audit["issues"]:
        if issue["kind"]!="composition":
            rows[issue["shot"]]["flags"].append(issue["kind"])
    return rows


def risk(row):
    flags=row["flags"]
    return (int("dark" in flags),len(row["notes"]),int("jump" in flags),
            int("repeat" in flags),int("hold" in flags))


def choose(data,videos):
    """先排查成像风险，再按本镜任务和前镜取舍。低纹理和静止也可能是有意安排。"""
    configs=[v["studioTrial"] for v in videos]
    measures=list(map(observations,videos))
    mixed=deepcopy(configs[0])
    previous=None
    decisions=[]
    for i,s in enumerate(data["shots"]):
        if not s.get("studio"):
            previous=None
            continue
        k=str(i)
        prop=s["studio"]["suggested"]
        if k in data["art"]["studio"]["designs"]:
            order=[1,0,2]
            intent="有对应场景，优先用动作讲清事件"
        elif prop in ("dates","thread"):
            order=[0,1,2]
            intent="保留时间或记录的阅读空间"
        elif prop in ("scale","loupe","compass","chain"):
            order=[2,0,1]
            intent="强调物件细节与重音动作"
        else:
            order=[0,1,2]
            intent="题材依据有限，优先保留原构图"
        options=[]
        for j,(cfg,rows) in enumerate(zip(configs,measures)):
            row=rows[i]
            lens=cfg.get("lenses",{}).get(k,{})
            obj=cfg.get("props",{}).get(k,prop)
            scene=cfg.get("scenes",{}).get(k)
            signature=(obj,scene,cfg.get("spaces",{}).get(k,"bare"),round(lens.get("zoom",1),1))
            repeated=signature==previous
            options.append({"lane":j,"prop":obj,"similar":repeated,"art":row,
                            "signature":signature})
        def priority(option):
            j=option["lane"]
            r=risk(option["art"])
            # 阅读镜头容许有意停留，不能因慢推镜就换掉一份能读清的记录。
            return (*r[:4],option["similar"],0 if prop in ("thread","dates") else r[4],order.index(j))
        winner=min(options,key=priority)
        j=winner["lane"]
        previous=winner["signature"]
        copy_shot(mixed,configs[j],k)
        for option in options:
            option.pop("signature")
        why=intent
        if j!=order[0]:
            preferred=options[order[0]]
            # 记录真正改变排序的第一项依据，避免把近静止误说成失焦。
            reasons=("近黑","构图或焦点提示","镜内突跳","相邻画面重复","与前镜空间、道具及景别相似","主体长时间近静止")
            difference=next(n for n,(a,b) in enumerate(zip(priority(preferred),priority(winner))) if a!=b)
            why+=f"。{NAMES[order[0]]}出现{reasons[difference]}，改选{NAMES[j]}"
        if prop in ("thread","dates") and "hold" in winner["art"]["flags"]:
            why+="。此镜保留停顿，请听配音确认阅读时间"
        decisions.append({"shot":i,"frame":s["direction"]["landing"],"title":s["title"],"lane":j,
                          "why":why,"options":options})
    return mixed,decisions


def adjust(config,decisions):
    revised=deepcopy(config)
    for item in decisions:
        k=str(item["shot"])
        row=item["before"]
        lighting=revised.get("lenses",{}).get(k,{})
        if ((row.get("whitePercent",0)>6 and lighting.get("spot"))
                or ("dark" in row["flags"] and (lighting.get("spot") or lighting.get("contact")))):
            # 用原来的机位、焦点和色调复核光影本身，避免把构图变化误判为曝光改善。
            lighting.update(spot=0,contact=0)
            item["change"]="关闭追光和接触阴影，保留原构图复查明暗"
        elif row["notes"] or "dark" in row["flags"]:
            lens=revised["lenses"].get(k,cinema.lens({}))
            revised["lenses"][k]={**lens,"zoom":max(.8,round(lens["zoom"]*.88,3)),
                                  "aperture":.12,"grade":0,"end":[0,0,.75]}
            item["change"]="拉远、收小虚化并恢复中性色调，复查主体"
        elif "hold" in row["flags"] and item["options"][item["lane"]]["prop"] not in ("thread","dates"):
            parts=revised["scenes"].get(k,{}).get("parts",[])
            movers=[p for p in parts if "from" in p and not p.get("span")]
            if movers:
                for p in movers:
                    p["span"]=True
                item["change"]="将部件运动提前到开镜，保留原动作落点"
    return revised


def resolve(project,data,videos):
    mixed,decisions=choose(data,videos)
    # 换镜后重新检查相邻镜头与过渡，以组合稿的实际画面作为试修基线。
    initial=render(project,data,mixed)
    before=observations(initial)
    for item in decisions:
        item["before"]=before[item["shot"]]
    revised=adjust(mixed,decisions)
    attempt=render(project,data,revised) if revised!=mixed else initial
    after=observations(attempt)
    final=deepcopy(revised)
    for item in decisions:
        i=item["shot"]
        item["tested"]=after[i]
        if not item.get("change"):
            continue
        item["kept"]=risk(after[i])<risk(before[i])
        if not item["kept"]:
            copy_shot(final,mixed,str(i))
    result=render(project,data,final) if final!=revised and final!=mixed else (initial if final==mixed else attempt)
    checked=observations(result)
    if any(risk(checked[i])>risk(before[i]) for i in checked):
        result=initial
        for item in decisions:
            if item.get("kept"):
                item.update(kept=False,rollback="组合后出现新风险，恢复组合初稿")
    return decisions,initial,attempt,result


def compare(project,data,videos):
    base=animatic._dir(project,"director")
    w,h=data["size"]
    horizontal=w<=h
    size=[3*w,h] if horizontal else [w,3*h]
    decisions,initial,attempt,result=resolve(project,data,videos)
    with tempfile.TemporaryDirectory(dir=base) as td:
        temp=Path(td)/"compare.mp4"
        args=["ffmpeg","-nostdin","-v","error","-xerror"]
        for v in videos:
            path=project.parent.parent/v["url"].removeprefix("/files/")
            if path.resolve()!=path or not path.is_relative_to(project) or file_sha256(path)!=v["sha256"]:
                raise ValueError("试拍文件已变化，请重新试拍")
            args+=["-i",str(path)]
        stack="hstack" if horizontal else "vstack"
        animatic._run(args+["-filter_complex",f"[0:v][1:v][2:v]{stack}=inputs=3[v]",
                            "-map","[v]","-map","0:a?","-c:v","libx264","-preset","veryfast","-crf","16",
                            "-c:a","copy","-movflags","+faststart",str(temp)])
        if animatic.plan(project)["revision"]!=data["revision"]:
            raise ValueError("脚本或选稿已变，请重新试拍")
        dest=base/(file_sha256(temp)[:24]+".mp4")
        comparison=animatic._publish(project,temp,dest,size,data["totalFrames"],bool(data["audio"]))
        report={"revision":data["revision"],"fps":data["fps"],"horizontal":horizontal,"names":NAMES,
                "decisions":decisions,"versions":videos,"initial":initial,"attempt":attempt,"result":result,
                "comparison":comparison}
        draft=Path(td)/"report.json"
        draft.write_text(json.dumps(report,ensure_ascii=False,indent=2))
        digest=file_sha256(draft)
        log=base/(digest[:24]+".json")
        os.replace(draft,log)
    return {**comparison,"revision":data["revision"],"reportUrl":comparison["url"].rsplit("/",1)[0]+"/"+log.name,
            "reportSha256":digest,"suggestionUrl":result["url"],"shots":len(decisions),
            "selection":[{"shot":d["shot"],"lane":d["lane"],"why":d["why"],"kept":d.get("kept")} for d in decisions]}


def run(project,revision):
    data=animatic.plan(project)
    if data["revision"]!=revision:
        raise ValueError("预演内容已变化，请重新打开导演选稿")
    if not data["art"]["cards"]:
        raise ValueError("需要至少一个有效镜头")
    return compare(project,data,list(candidates(project,data)))
