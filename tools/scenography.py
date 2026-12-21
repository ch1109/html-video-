"""只接收有限数值的布景描述，不执行工程提供的代码。"""
import math
import re

SHAPES = ("box", "ball", "ring", "pipe")
FINISHES = ("gold", "silver", "ink", "red", "ivory", "bronze")


def vector(v, limit=5):
    return (isinstance(v,list) and len(v)==3 and
            all(type(x) in (int,float) and -limit<=x<=limit and math.isfinite(x) for x in v))


def validate(scenes, shots):
    if not isinstance(scenes,dict):
        raise ValueError("请按镜头下标提供布景")
    for key, scene in scenes.items():
        if (not isinstance(key,str) or not re.fullmatch(r"0|[1-9]\d{0,5}",key)
                or int(key)>=len(shots) or shots[int(key)].get("gap")):
            raise ValueError("布景镜头不存在")
        if (not isinstance(scene,dict) or set(scene)-{"parts","solo"} or type(scene.get("solo",False))!=bool
                or not isinstance(scene.get("parts"),list) or not 1<=len(scene["parts"])<=96):
            raise ValueError("每镜需要 1 至 96 个部件")
        for p in scene["parts"]:
            if (not isinstance(p,dict) or set(p)-{"shape","finish","at","size","turn","from","path","cue","span"}
                    or p.get("shape") not in SHAPES or p.get("finish") not in FINISHES
                    or not vector(p.get("size"),6) or min(p["size"])<.005
                    or not vector(p.get("at")) or not vector(p.get("turn",[0,0,0]),7)
                    or type(p.get("span",False))!=bool
                    or ("from" in p and not vector(p["from"]))
                    or ("cue" in p and (type(p["cue"])!=int or not 0<=p["cue"]<len(shots[int(key)]["studio"]["marks"])))):
                raise ValueError("请核对布景形体、材质、位置与动作点")
            if p["shape"]=="pipe":
                path=p.get("path")
                if (not isinstance(path,list) or not 2<=len(path)<=32 or not all(vector(v) for v in path)
                        or any(a==b for a,b in zip(path,path[1:]))):
                    raise ValueError("管线需要 2 至 32 个有效坐标")
            elif "path" in p:
                raise ValueError("只有管线可以指定路径")
    return scenes


def design(row):
    text=row["title"]+"".join(l["text"] for l in row["lines"])
    parts=[]
    def add(shape,finish,x,y,z,w,h,d,**extra):
        parts.append(dict(shape=shape,finish=finish,at=[x,y,z],size=[w,h,d],**extra))
    def pipe(color,r,path):
        add("pipe",color,0,0,0,r,1,1,path=path)
    solo=False
    if re.search("跨境|两岸|大桥|桥梁|过河|跨海",text):
        solo=True
        name="两岸通行"
        for k in (-1,1):
            add("box","ink",2.33*k,-.32,.32,1.45,2.99,.62)
            add("box","gold",2.33*k,-.32,.64,1.47,3,.045)
            for i,h in enumerate([1.74,2.49,1.18]):
                x=k*(1.82+i*.47)
                add("box","ink",x,h/2+.22,.99,.42,h,.68)
                add("box","bronze",x,h+.23,1,.44,.08,.71)
                for j in range(int(h/.32)):
                    add("box","ivory",x,.44+j*.32,1.345,.25,.08,.02)
            add("box","red",k*1.32,.21,1,.19,2.5,.55)
            add("box","gold",k*1.32,1.49,1,.27,.13,.61)
            pipe("gold",.036,[[k*1.32,1.45,1.28],[k*1.85,.57,1.28],[k*2.66,-.16,1.28]])
        pipe("gold",.045,[[i*.22,.5+.93*(i/6)**2,1.28] for i in range(-6,7)])
        for i in range(-5,6):
            h=.5+.93*(i/6)**2
            add("box","gold",i*.22,(h-.25)/2,1.2,.03,h+.25,.03)
        add("box","ink",0,-.48,1.39,5.6,.53,.21)
        for y in (-.73,-.23):
            add("box","gold",0,y,1.5,5.62,.05,.05)
        for j in range(4):
            pipe("silver",.022,[[i*.31,-1.36-j*.3+.073*math.sin(i*1.54+j),.22] for i in range(-5,6)])
        blocked=bool(re.search("对不上|受阻|卡住|停滞",text))
        if blocked:
            name="受阻的跨境通道"
            add("box","red",.41,-.48,1.77,.09,.62,.5,**{"from":[.41,-.48,.92]})
        add("ball","gold",0 if blocked else 2.09,-.47,1.8,.29,.29,.29,span=True,**{"from":[-2.09,-.47,1.8]})
    elif "合同" in row["title"]:
        name="签署现场"
        for y,h,r,m in [(.34,2.67,.106,"ink"),(1.66,.09,.116,"gold"),(-1.04,.16,.116,"gold"),(-1.34,.4,.056,"bronze")]:
            pipe(m,r,
                 [[2.25+.19*t,t,.28] for t in (y-h/2,y+h/2)])
        pipe("gold",.025,[[2.45,1.63,.37],[2.37,1.56,.43],[2.24,.76,.43]])
    elif re.search("证据链|安全锁|上锁|解锁",row["title"]):
        name="扣合的锁"
        solo=True
        for k in (-1,1):
            for i in range(3):
                add("ring","gold" if i!=1 else "silver",k*(.85+i*.97),.96,.98,.73,.44,.145,
                    turn=[-.88 if i==1 else .39,0,0])
        add("box","bronze",0,-.69,.45,3.42,2.34,.84)
        add("box","gold",0,-.69,.92,3.31,2.2,.12)
        add("box","ink",0,-.69,1,3.01,1.93,.08)
        for x in (-1.32,1.32):
            for y in (-1.46,.07):
                add("ball","gold",x,y,1.05,.077,.077,.045)
        path=[[-1,.19,0]]+[[round(-math.cos(i*math.pi/12),4),round(1.28+math.sin(i*math.pi/12),4),0] for i in range(13)]+[[1,.19,0]]
        add("pipe","silver",0,0,.43,.215,1,1,path=path,**{"from":[0,.72,.43]})
        add("ring","gold",0,-.69,1.07,.79,.79,.054)
        add("ball","gold",0,-.49,1.08,.266,.266,.09)
        add("box","gold",0,-.88,1.09,.19,.61,.07)
    else:
        return None
    return {"name":name,"scene":{"parts":parts,"solo":solo}}


# 空间作为可单独撤下的布景层。相邻镜头重叠的口播只在句子开始时参与推断。
SPACES = {
    "bare": ("原工作台", "保留主体周围的留白。"),
    "harbor": ("两岸河港", "沿两岸留出水道，让过桥动作成为焦点。"),
    "files": ("卷宗柜", "打开侧边抽屉，给中间的凭证留出阅读区。"),
    "hall": ("拱顶柱廊", "用对称柱列框住横梁，强调两端的平衡。"),
    "dial": ("机械时轮", "让指针转向重音，衬托时长对比。刻度仅作示意。"),
    "vault": ("金库舱门", "四面锁栓在重音前合拢，呼应链环扣合。"),
}
SPACE_RULES = (
    ("harbor",r"跨境|两岸|大桥|桥梁|过河|跨海|港口|水道|码头"),
    ("vault",r"证据链|金库|上锁|锁定|闭环"),
    ("hall",r"权衡|天平|平衡|取舍|看实质|公平"),
    ("dial",r"耗时|时长|工期|倒计时|时间差|[一二三四五六七八九十两半零〇0-9]+个?(?:小时|星期|秒钟|分钟|工作日|月|天|周)"),
    ("files",r"合同|凭证|档案|留痕|交付物|账单|发票|卷宗"),
)


def space_plan(rows):
    plan={}
    previous=None
    for i,row in enumerate(rows):
        if row.get("gap"):
            previous=None
            continue
        lines="".join(x["text"] for x in row["lines"]
                      if x.get("startFrame",0)>=row.get("startFrame",0))
        for source,text in (("画面意图",row.get("intent") or ""),("镜名",row["title"]),("台词",lines)):
            found=next(((key,m.group()) for key,pattern in SPACE_RULES if (m:=re.search(pattern,text))),None)
            if not found:
                continue
            key,word=found
            reason=f"{source}中的「{word}」"
            if key==previous:
                reason+="，延续上一镜的空间"
            plan[str(i)]={"space":key,"reason":reason}
            break
        previous=plan.get(str(i),{}).get("space")
    return plan
