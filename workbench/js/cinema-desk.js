import { api, escapeHtml as esc } from "./api.js";
import { clock } from "./words.js";
import { drawArt } from "./art-film.js";

// 编辑仅留在本地副本。用与预演相同的镜头及衔接姿态，避免保存前后跳帧。
export function cinemaDesk(ctx,data,start,back,trial) {
  const {shots,art,fps}=structuredClone(data);
  const {sets,lights,views,worlds,advice,spaces,spacePlan}=art.studio;
  const settings=trial?structuredClone(trial):art.studio.settings;
  const options=dict=>Object.entries(dict).map(([k,v])=>`<option value="${esc(k)}">${esc(v.name||v)}</option>`).join("");
  ctx.openModal("三维摄影棚",'<section id="cinema-desk"></section>');
  const host=document.getElementById("cinema-desk");
  host.closest(".modal-dialog").classList.add("modal-wide");
  const $=q=>host.querySelector(q);
  host.innerHTML=`
    <div class="direction-tools">
      <button type="button" id="studio-back" class="btn btn-sm">返回预演</button>
      <select class="select" id="studio-shot" aria-label="试拍镜头">${art.cards.map(({index:i})=>
        `<option value="${i}">${clock(shots[i].startFrame/fps)}　${esc(shots[i].title)}</option>`).join("")}</select>
      <button type="button" id="studio-frame" class="btn btn-sm">下载定帧</button>
    </div>
    <div class="board-grid">
      <div>
        <div class="board-stage"><canvas aria-label="道具与布光试拍"></canvas></div>
        <div class="wz-controls">
          <button class="btn btn-primary btn-sm" id="studio-play">播放本镜</button>
          <input type="range" aria-label="试拍时间" step="1"><time class="wz-time"></time>
        </div>
      </div>
      <div class="board-side">
        <div class="studio-controls">
          <label>本镜道具<select class="select" id="studio-prop">${options(sets)}</select></label>
          <label>本镜空间<select class="select" id="studio-space">${options(spaces)}</select></label>
          <label>全片布光<select class="select" id="studio-light">${options(lights)}</select></label>
          <label>全片机位<select class="select" id="studio-view">${options(views)}</select></label>
          <label>全片美术<select class="select" id="studio-world">${options(worlds)}</select></label>
        </div>
        <div class="direction-tools">
          <button class="btn btn-sm" id="space-use">试用本镜建议</button>
          <button class="btn btn-sm" id="space-all">补齐未选空间</button>
          <button class="btn btn-sm" id="space-fit">拉开景别</button>
        </div>
        <p class="wz-muted" id="space-hint"></p>
        <div class="direction-tools">
          <button class="btn btn-sm" id="world-compare">同帧比美术</button>
          <span id="world-note" class="wz-muted"></span>
        </div>
        <p class="wz-muted">${advice.world?"建议试拍「"+esc(worlds[advice.world].name)+"」。":""}${esc(advice.reason)}</p>
        <div id="world-strip"></div>
        <details id="lens-panel">
          <summary>本镜摄影 · 追光、景深与转焦</summary>
          <div class="direction-tools">
            <button class="btn btn-sm" id="lens-auto">建议转焦</button>
            <button class="btn btn-sm" id="lens-original" aria-pressed="false">同帧看原图</button>
            <button class="btn btn-sm" id="lens-reset">恢复原镜头</button>
          </div>
          <div class="direction-tools">
            <button class="btn btn-sm" id="lens-start">点选起焦</button>
            <button class="btn btn-sm" id="lens-end">点选重音焦点</button>
          </div>
          <div class="direction-tools">
            <button class="btn btn-sm" id="light-auto">试用建议光影</button>
            <button class="btn btn-sm" id="light-off" aria-pressed="false">同帧关光影</button>
          </div>
          <p class="wz-muted" id="light-hint"></p>
          <div class="wz-muted" id="lens-hint" aria-live="polite"></div>
          ${[["aperture","虚化",0,1],["zoom","景别",.8,1.45],["grade","冷暖",-1,1],["spot","追光",0,1],["contact","接触阴影",0,1]].map(([k,name,lo,hi])=>
            `<label>${name}<input type="range" step=".01" min="${lo}" max="${hi}" id="lens-${k}"><output></output></label>`).join("")}
        </details>
        <div class="direction-tools">
          <button class="btn btn-sm" id="scene-apply">采用本镜布景</button>
          <button class="btn btn-sm" id="scene-all">全片试用建议布景</button>
          <button class="btn btn-sm" id="scene-add">添加部件</button>
          <button class="btn btn-sm" id="scene-clear">撤下本镜布景</button>
        </div>
        <details id="scene-edit"><summary>调整部件</summary>
          <label>部件 <select class="select" id="scene-part"></select></label>
          <label>独立布景 <input type="checkbox" id="scene-solo"></label>
          <label>形体 <select class="select" id="scene-shape">${options({box:"方体",ball:"球体",ring:"圆环",pipe:"管线"})}</select></label>
          <label>材质 <select class="select" id="scene-finish">${options({gold:"黄铜",red:"朱红",ink:"墨绿",ivory:"象牙白",silver:"银",bronze:"古铜"})}</select></label>
          ${["左右","上下","高度"].map((v,k)=>`<label>${v} <input type="range" data-axis="${k}" min="-5" max="5" step=".01"></label>`).join("")}
          <label>大小 <input type="range" id="scene-size" min=".05" max="2.5" step=".01"></label>
          <label>动作 <select class="select" id="scene-motion"><option value="still">固定</option><option value="hit">重音前入画</option><option value="span">从镜头开始移动</option></select></label>
          <button class="btn btn-sm" id="scene-origin">记当前位置为起点</button>
          <button class="btn btn-sm" id="scene-delete">删除部件</button>
        </details>
        <div id="studio-plan"></div>
        <div class="board-cues"></div>
        <div class="direction-tools">
          <button class="btn btn-sm" id="studio-reset">本镜用建议道具</button>
          <button class="btn btn-sm" id="studio-land">跳至重音</button>
        </div>
        <p class="wz-muted">道具为示意。保存后全片采用摄影棚，保留已选主词、重音与转场。可在导演预演中听配音。</p>
        ${art.stale?'<p class="warn-note">脚本或分镜已变，保存将替换旧选稿。</p>':""}
        ${data.readonly?`<p class="warn-note">${esc(data.readonly)}</p>`:""}
        ${trial?'<p class="wz-muted">已载入试拍副本，项目选择尚未改变。</p>':""}
        <button class="btn" id="studio-trial" ${data.readonly?"disabled":""}>仅试拍 MP4</button>
        <button class="btn btn-primary" id="studio-save" ${data.readonly?"disabled":""}>保存并预演全片</button>
        <p role="status"></p>
      </div>
    </div>`;
  const canvas=$("canvas"),slider=$(".wz-controls input"),play=$("#studio-play"),select=$("#studio-shot");
  [canvas.width,canvas.height]=data.size;
  let i=(art.cards.find(c=>shots[c.index].endFrameExclusive>start)||art.cards[0]).index;
  let frame,raf=0;
  $("#studio-view").value=settings.view;
  $("#studio-light").value=settings.light;

  const original=$("#lens-original");
  function paint(n,compare=false) {
    $("#world-strip").replaceChildren();
    frame=n;slider.value=n;
    $("time").textContent=clock(n/fps)+" · "+n+" 帧";
    const shot=compare?structuredClone(shots[i]):shots[i];
    const off=compare==="light";
    $("#light-off").textContent=off?"恢复光影":"同帧关光影";
    $("#light-off").setAttribute("aria-pressed",String(off));
    if(off){
      for(const s of [shot,shot.entry?.from,shot.entry?.to,shot.exit?.from,shot.exit?.to]){
        if(s?.studio?.lens)Object.assign(s.studio.lens,{spot:0,contact:0});
      }
    }else if(compare){
      delete shot.studio.lens;
      for(const seam of [shot.entry,shot.exit]){
        if(!seam)continue;
        delete seam.from.studio.lens;
        delete seam.to.studio.lens;
      }
    }
    original.textContent=compare===true?"回到调镜效果":"同帧看原图";
    original.setAttribute("aria-pressed",String(compare===true));
    drawArt(canvas,shot,n,fps,"cinema");
  }
  function pause(){
    cancelAnimationFrame(raf);raf=0;play.textContent="播放本镜";
  }
  function refresh(n){
    pause();
    for(const [j,s] of shots.entries()){
      if(!s.studio)continue;
      s.studio.space=settings.spaces?.[j]||"bare";
      s.studio.scene=settings.scenes?.[j];
      s.studio.lens=settings.lenses?.[j];
      Object.assign(s.studio,{world:settings.world||"archive",light:settings.light,view:settings.view,prop:settings.props[j]||s.studio.suggested});
      for(const seam of [s.entry,s.exit]){
        if(!seam)continue;
        for(const side of [seam.from,seam.to])side.studio=shots[side.index-1].studio;
      }
    }
    const s=shots[i],d=s.studio;
    slider.min=s.startFrame;slider.max=s.endFrameExclusive-1;
    const suggestion=spacePlan[i];
    $("#studio-space").value=d.space;
    $("#space-use").hidden=!suggestion||suggestion.space===d.space;
    $("#space-all").hidden=!Object.keys(spacePlan).some(k=>!settings.spaces?.[k]);
    $("#space-fit").hidden=d.space==="bare"||(d.lens?.zoom??1)<=.93;
    $("#space-hint").textContent=spaces[d.space].action+(suggestion?
      " 导演建议「"+spaces[suggestion.space].name+"」，依据是"+suggestion.reason+"。":" 缺少明确的空间线索。");
    $("#studio-world").value=d.world;
    $("#world-note").textContent=worlds[d.world].note;
    select.value=i;$("#studio-prop").value=d.prop;
    focusMode=null;
    canvas.style.cursor="";
    original.disabled=!d.lens;
    const lens=d.lens||neutral();
    const light=lighting(d);
    $("#light-hint").textContent=light.reason+"。追光沿起焦点移向重音焦点。";
    $("#light-off").disabled=!lens.spot&&!lens.contact;
    for(const key of ["zoom","aperture","grade","spot","contact"]){
      const slider=$("#lens-"+key);
      slider.value=lens[key]??0;slider.nextElementSibling.textContent=(lens[key]??0).toFixed(2);
    }
    $("#lens-hint").textContent=d.lens?"开镜起焦，在第 "+s.direction.landing+" 帧对准重音。":"原镜头 · 可先试建议转焦";
    const design=art.studio.designs[i];
    $("#scene-apply").hidden=!design;
    $("#scene-apply").textContent="试用「"+(design?.name||"")+"」";
    $("#scene-all").hidden=!Object.keys(art.studio.designs).length;
    $("#scene-add").disabled=d.scene?.parts.length>=96;
    $("#scene-clear").hidden=$("#scene-edit").hidden=!d.scene;
    $("#studio-prop").disabled=!!d.scene?.solo;
    $("#studio-reset").hidden=!!d.scene?.solo;
    if(d.scene){
      const names={box:"方体",ball:"球体",ring:"圆环",pipe:"管线"};
      $("#scene-part").innerHTML=d.scene.parts.map((p,k)=>`<option value="${k}">${k+1} · ${names[p.shape]}</option>`).join("");
      syncPart();
    }
    const warnings=[];
    if(d.prop==="dates"&&!d.values.length)warnings.push("原文没有明确的两段时长，台历只显示刻度。");
    if(shots[i-1]?.studio?.prop===d.prop)warnings.push("与上一镜道具相同，请核对是否要保留连续动作。");
    if(d.prop==="thread"&&!d.records)warnings.push("未找到完整的邮件、交付物和验收记录，使用无字卡片。");
    const alternate=d.alternatives.map(k=>sets[k].name).join("、");
    $("#studio-plan").innerHTML=`<strong>${esc(sets[d.prop].name)}</strong>
      <p>${esc(sets[d.prop].action)}</p>
      <p class="wz-muted">导演建议用${esc(sets[d.suggested].name)} · ${esc(d.reason)}。${alternate?"也可试试"+esc(alternate)+"。":""}</p>
      ${warnings.map(w=>`<p class="warn-note">${w}</p>`).join("")}`;
    if(d.scene){
      const hint=document.createElement("p");
      hint.textContent="本镜已布置 "+d.scene.parts.length+" 个部件"+(d.scene.solo?"，已隐藏原道具":"，与主道具合拍");
      if(d.scene.solo)$("#studio-plan").replaceChildren();
      $("#studio-plan").prepend(hint);
    }
    $(".board-cues").innerHTML=s.cues.filter(c=>c.frame>=s.startFrame&&c.frame<s.endFrameExclusive).map(c=>
      `<button class="wz-tc" data-frame="${c.frame}">${clock(c.frame/fps)} ${esc(c.anchorText||c.label||c.name||"动作")}</button>`).join("");
    paint(n??s.direction.landing);
  }
  let focusMode=null;
  const neutral=()=>({start:[0,0,.7],end:[0,0,.7],aperture:0,zoom:1,grade:0});
  function setLens(changes,n=frame){
    settings.lenses??={};
    settings.lenses[i]={...neutral(),...settings.lenses[i],...changes};
    refresh(n);
  }
  function lighting(d){
    return art.studio.spaceLights[d.space]||art.studio.lightPlans[d.prop];
  }
  $("#light-auto").onclick=()=>{
    const {spot,contact}=lighting(shots[i].studio);
    setLens({spot,contact});
  };
  $("#light-off").onclick=e=>{
    pause();focusMode=null;canvas.style.cursor="";
    paint(frame,e.currentTarget.getAttribute("aria-pressed")==="true"?false:"light");
  };
  for(const key of ["aperture","zoom","grade","spot","contact"]){
    $("#lens-"+key).oninput=e=>setLens({[key]:Number(e.target.value)});
  }
  original.onclick=()=>{
    pause();focusMode=null;canvas.style.cursor="";
    paint(frame,original.getAttribute("aria-pressed")!=="true");
  };
  $("#lens-reset").onclick=()=>{if(settings.lenses)delete settings.lenses[i];refresh(frame);};
  $("#lens-auto").onclick=()=>{
    const {studio:s,direction}=shots[i];
    const moving=s.scene?.parts.find(p=>p.from&&p.shape==="ball");
    const paper=["dates","thread"].includes(s.prop);
    const [start,end]=moving?[moving.from,moving.at]:
      s.scene?.solo?[[0,1.7,.5],[0,-.7,1.15]]:
      s.prop==="folio"?[[0,1.1,.5],[.8,-1.1,.68]]:
      s.prop==="scale"?[[0,-1.8,.2],[0,1.2,1.6]]:
      [[-1,1,.35],[0,0,.85]];
    setLens({start,end,aperture:paper ? .2 : .72,zoom:s.prop==="folio"?1.19:1,grade:moving?-.7:.54},direction.landing);
  };
  for(const key of ["start","end"]){
    $("#lens-"+key).onclick=()=>{
      pause();
      const s=shots[i];
      if(focusMode===key){refresh(frame);return;}
      focusMode=key;
      paint(key==="start"?s.startFrame+(s.entry?.half||0):s.direction.landing);
      canvas.style.cursor="crosshair";
      $("#lens-hint").textContent="在左侧画面点选物体，再点按钮可取消。";
    };
  }
  canvas.onclick=e=>{
    if(!focusMode)return;
    const rect=canvas.getBoundingClientRect();
    const k=Math.min(rect.width/canvas.width,rect.height/canvas.height);
    const x=.5+(e.clientX-rect.left-rect.width/2)/(k*canvas.width);
    const y=.5+(e.clientY-rect.top-rect.height/2)/(k*canvas.height);
    if(x<0||x>1||y<0||y>1)return;
    paint(frame);
    const hit=canvas.pickFocus(x,y);
    if(!hit){$("#lens-hint").textContent="请点选更靠近主体的位置。";return;}
    setLens({[focusMode]:hit,aperture:settings.lenses?.[i]?.aperture||.65});
    $("#lens-hint").textContent="已对焦 · "+hit.join(" / ");
  };
  const part=()=>settings.scenes[i].parts[Number($("#scene-part").value)];
  function syncPart(){
    $("#scene-motion").value=part().from?(part().span?"span":"hit"):"still";
    $("#scene-solo").checked=!!settings.scenes[i].solo;
    $("#scene-shape").value=part().shape;
    $("#scene-size").value=part().size[0];
    $("#scene-finish").value=part().finish;
    host.querySelectorAll("[data-axis]").forEach(el=>el.value=part().at[el.dataset.axis]);
  }
  function selectPart(k){
    refresh(frame);$("#scene-edit").open=true;
    $("#scene-part").value=k;syncPart();
  }
  $("#scene-add").onclick=()=>{
    settings.scenes??={};settings.scenes[i]??={parts:[]};
    const items=settings.scenes[i].parts;
    items.push({shape:"ball",at:[0,0,1.8],size:[.25,.25,.25],finish:"gold"});
    selectPart(items.length-1);
  };
  $("#scene-delete").onclick=()=>{
    const items=settings.scenes[i].parts;
    items.splice(Number($("#scene-part").value),1);
    if(!items.length)delete settings.scenes[i];
    refresh(frame);
  };
  $("#scene-solo").onchange=e=>{settings.scenes[i].solo=e.target.checked;selectPart($("#scene-part").value);};
  $("#scene-shape").onchange=e=>{
    const p=part();p.shape=e.target.value;delete p.path;
    if(p.shape==="pipe"){p.path=[[-1,0,0],[1,0,0]];p.size=[.06,1,1];}
    else if(p.shape==="ring")p.size=[.55,.55,.12];
    else p.size=[.35,.35,.35];
    selectPart($("#scene-part").value);
  };
  $("#scene-size").oninput=e=>{
    pause();const p=part(),r=Number(e.target.value);
    p.size=p.size.map((x,j)=>j&&p.shape==="pipe"?x:Math.max(.005,Math.min(6,x*r/p.size[0])));
    paint(frame);
  };
  $("#scene-origin").onclick=()=>{
    const p=part();p.from=[...p.at];p.span=true;syncPart();pause();paint(shots[i].direction.landing);
  };
  $("#scene-motion").onchange=e=>{
    const p=part();
    if(e.target.value==="still"){delete p.from;delete p.span;delete p.cue;}
    else {p.from??=[-4,p.at[1],p.at[2]];p.span=e.target.value==="span";}
    pause();paint(frame);
  };
  $("#scene-part").onchange=syncPart;
  $("#scene-finish").onchange=e=>{pause();part().finish=e.target.value;paint(frame);};
  host.querySelectorAll("[data-axis]").forEach(el=>el.oninput=()=>{
    pause();part().at[el.dataset.axis]=Number(el.value);paint(frame);
  });
  function applyScene(j){
    settings.scenes??={};
    settings.scenes[j]=structuredClone(art.studio.designs[j].scene);
  }
  $("#scene-apply").onclick=()=>{applyScene(i);refresh();};
  $("#scene-all").onclick=()=>{
    for(const j of Object.keys(art.studio.designs))if(!settings.scenes?.[j])applyScene(j);
    refresh();
  };
  $("#scene-clear").onclick=()=>{delete settings.scenes[i];refresh();};
  select.onchange=()=>{i=Number(select.value);refresh();};
  slider.oninput=()=>{pause();paint(Number(slider.value));};
  function useSpace(space){
    settings.spaces??={};
    settings.spaces[i]=space;
    refresh(frame);
  }
  $("#studio-space").onchange=e=>useSpace(e.target.value);
  $("#space-use").onclick=()=>useSpace(spacePlan[i].space);
  $("#space-fit").onclick=()=>setLens({zoom:.93});
  $("#space-all").onclick=()=>{
    settings.spaces??={};
    for(const [key,item] of Object.entries(spacePlan))settings.spaces[key]??=item.space;
    refresh(frame);
  };
  $("#studio-prop").onchange=e=>{settings.props[i]=e.target.value;refresh(frame);};
  $("#world-compare").onclick=()=>{
    pause();
    paint(frame);
    const strip=$("#world-strip");
    for(const [world,style] of Object.entries(worlds)){
      const button=document.createElement("button"),thumb=document.createElement("canvas");
      const scale=384/Math.max(...data.size);
      thumb.width=Math.round(canvas.width*scale);
      thumb.height=Math.round(canvas.height*scale);
      const s=shots[i];
      drawArt(thumb,{...s,studio:{...s.studio,world}},frame,fps,"cinema");
      button.type="button";
      button.dataset.world=world;
      button.setAttribute("aria-pressed",String(s.studio.world===world));
      button.append(thumb,style.name);
      button.onclick=()=>{settings.world=world;refresh(frame);};
      strip.append(button);
    }
  };
  for(const k of ["light","view","world"])$("#studio-"+k).onchange=e=>{settings[k]=e.target.value;refresh(frame);};
  $("#studio-reset").onclick=()=>{delete settings.props[i];refresh(frame);};
  $("#studio-land").onclick=()=>{pause();paint(shots[i].direction.landing);};
  $(".board-cues").onclick=e=>{if(e.target.dataset.frame){pause();paint(Number(e.target.dataset.frame));}};
  play.onclick=()=>{
    if(raf)return pause();
    play.textContent="暂停";
    const origin=performance.now();
    function tick(){
      if(!host.isConnected)return pause();
      const n=shots[i].startFrame+Math.floor((performance.now()-origin)*fps/1000);
      if(n>=shots[i].endFrameExclusive){paint(shots[i].endFrameExclusive-1);return pause();}
      if(frame!==n)paint(n);
      raf=requestAnimationFrame(tick);
    }
    tick();
  };
  $("#studio-frame").onclick=()=>{
    pause();
    const link=document.createElement("a");
    link.download="studio-"+frame+".png";link.href=canvas.toDataURL();link.click();
  };
  $("#studio-back").onclick=()=>{pause();back(frame);};
  $("#studio-trial").onclick=async e=>{
    pause();const button=e.currentTarget;button.disabled=true;
    try {
      await api.runJob("export_animatic",data.projectId,{revision:data.revision,route:"cinema",studio:settings});
      if(host.isConnected)back(frame);
    }catch(err){button.disabled=false;$('[role="status"]').textContent=err.message;}
  };
  $("#studio-save").onclick=async e=>{
    pause();const button=e.currentTarget;button.disabled=true;
    try {
      await api.chooseArt(data.projectId,{revision:data.revision,route:"cinema",studio:settings,
        note:art.note,overrides:art.overrides,links:art.links});
      if(host.isConnected)back(frame);
    }catch(err){button.disabled=false;$('[role="status"]').textContent=err.message;}
  };
  refresh();
}
