import { api, escapeHtml as esc } from "./api.js";
import { clock } from "./words.js";
import { drawArt } from "./art-film.js";

// 与 tools/continuity.py 共用后端给出的窗口宽度，保持离线和手动拖动时的姿态一致。
function linkedPair(pair, cut, half) {
  const [a,b] = structuredClone(pair);
  delete a.exit;
  delete b.entry;
  if (half) {
    const pose = s => ({studio:s.studio,index:s.index,start:s.startFrame,end:s.endFrameExclusive,
      blocking:s.direction.blocking,landing:s.direction.landing,motif:s.direction.motif});
    a.exit = b.entry = {cut,half,from:pose(a),to:pose(b)};
  }
  return [a,b];
}

export function cutRoom(ctx,data,start,back) {
  const {art,fps,shots,projectId:pid,revision}=data;
  const {joins,modes}=art;
  const routes=art.route==="cinema"?{...art.routes,cinema:{name:"三维摄影棚"}}:art.routes;
  let current=joins.reduce((best,j)=>Math.abs(j.frame-start)<Math.abs(best.frame-start)?j:best);
  const suggested=art.cards.find(c=>c.index===current.index)?.suggestion;
  let route=routes[art.route]?art.route:suggested||"optics";
  let links={...art.links}, frame=current.frame, raf=0, playing=false, anchor=0;
  let pair, lo, hi, variants, selected, busy=false;
  ctx.openModal("转场试修",'<section id="cut-room"></section>');
  const host=document.getElementById("cut-room");
  host.closest(".modal-dialog").classList.add("modal-wide");
  const $=s=>host.querySelector(s);
  const options=(obj,fn)=>Object.entries(obj).map(([k,v])=>`<option value="${esc(k)}">${esc(fn(v))}</option>`).join("");
  const cell=key=>`<figure><canvas data-view="${key}" width="${data.size[0]}" height="${data.size[1]}"></canvas><figcaption></figcaption></figure>`;
  host.innerHTML=`
    <div class="direction-tools">
      <button type="button" id="cut-back" class="btn btn-sm">返回预演</button>
      <select class="select" id="cut-route" aria-label="美术方向">${options(routes,v=>v.name)}</select>
      <span>原画幅 · ${joins.length} 处可比较</span>
    </div>
    <div class="cut-grid">
      <div>
        <div class="cut-views ${data.size[0]>data.size[1]?"is-wide":""}">${cell("cut")}${cell("edit")}</div>
        <div class="wz-controls"><button type="button" class="btn btn-sm" id="cut-play">循环播放</button>
          <input type="range" aria-label="转场位置" step="1"><time></time>
        </div>
        <div class="cut-step"><button type="button" data-step="-1">上一帧</button><button type="button" data-step="0">回切点</button><button type="button" data-step="1">下一帧</button></div>
      </div>
      <div class="cut-side">
        <div class="board-list">${joins.map(j=>`<button type="button" data-cut="${j.frame}"><time>${clock(j.frame/fps)}</time><span>${esc(j.from)} → ${esc(j.to)}<small></small></span></button>`).join("")}</div>
        <p id="cut-idea"></p>
        <label>这处衔接 <select class="select" id="cut-mode"></select></label>
        <div class="cut-picks"><button class="btn btn-sm" type="button" id="cut-keep">采用到这一处</button>
          <button type="button" class="wz-link" id="cut-all">同样用于全片</button></div>
        <p class="wz-muted">两幅画面同步静音播放。先试选，保存后用于整片预演。</p>
      </div>
    </div>
    <div class="cut-actions">
      <button type="button" id="cut-render" class="btn btn-sm">生成本段对照</button>
      <button type="button" id="cut-repair" class="btn btn-sm">全片自动试修</button>
      <button type="button" class="btn btn-primary" id="cut-save">保存并预演</button>
    </div>
    <div id="cut-state" role="status"></div>
    <div id="cut-report"></div>
    <p class="wz-muted">${esc(data.readonly || "自动试修从已保存的工程另做一份预演，逐处比较并复核全片。不会替你保存选择或修改原片。")}</p>`;
  const slider=$("input"),mode=$("#cut-mode"),pick=$("#cut-route"),out=$("#cut-report"),status=$("#cut-state");
  pick.value=route;
  const summary=()=> {
    for (const b of host.querySelectorAll("[data-cut]")) {
      b.setAttribute("aria-current",String(+b.dataset.cut===current.frame));
      b.querySelector("small").textContent=modes[links[b.dataset.cut]||"cut"];
    }
    $("#cut-save").textContent="保存并预演 · "+Object.keys(links).length+" 处衔接";
  };
  function paint(n){
    frame=Math.max(lo,Math.min(hi,Math.round(n)));
    slider.value=frame;
    $("time").textContent=clock(frame/fps);
    const index=frame<current.frame?0:1;
    drawArt($('[data-view="cut"]'),pair[index],frame,fps,route);
    drawArt($('[data-view="edit"]'),variants[index],frame,fps,route);
    const delta=frame-current.frame;
    const captions=host.querySelectorAll("figcaption");
    captions[0].textContent="硬切 · "+(delta===0?"切点":(delta>0?"+":"")+delta+" 帧");
    captions[1].textContent=modes[selected]+" · "+current.widths[selected]*2+" 帧";
  }
  function stop(){
    playing=false;cancelAnimationFrame(raf);$("#cut-play").textContent="循环播放";
  }
  function tick(t){
    if(!playing || !host.isConnected)return;
    const next=lo+Math.floor(Math.max(0,t-anchor)*fps/1000)%(hi-lo+1);
    if (next!==frame)paint(next);
    raf=requestAnimationFrame(tick);
  }
  function play(){
    stop();
    playing=true;anchor=performance.now();
    $("#cut-play").textContent="暂停";
    raf=requestAnimationFrame(tick);
  }
  function compare(){
    selected=mode.value;
    variants=linkedPair(pair,current.frame,current.widths[selected]);
    paint(frame);
  }
  function choose(j){
    stop();current=j;
    if(out.dataset.cut && +out.dataset.cut!==j.frame){
      out.querySelector("video")?.pause();out.replaceChildren();delete out.dataset.cut;
      if(!busy)status.textContent="";
    }
    pair=linkedPair(shots.slice(j.index,j.index+2),j.frame,0);
    lo=Math.max(pair[0].startFrame,j.frame-Math.round(fps*1.25));
    hi=Math.min(pair[1].endFrameExclusive-1,j.frame+Math.round(fps*1.25)-1);
    frame=j.frame;
    slider.min=lo;slider.max=hi;
    mode.innerHTML=Object.keys(j.widths).map(k=>`<option value="${k}">${modes[k]}${k==="cut"?"":" · "+(j.widths[k]*2/fps).toFixed(2)+" 秒"}</option>`).join("");
    mode.value=links[j.frame] || (j.widths.glide?"glide":"match");
    $("#cut-idea").textContent=art.cards.find(c=>c.index===j.index)?.bridge||"";
    summary();compare();
  }
  function keep(j,k){
    if(k==="cut")delete links[j.frame];
    else links[j.frame]=k;
  }
  mode.onchange=()=>{compare();play();};
  pick.onchange=()=>{route=pick.value;out.querySelector("video")?.pause();out.replaceChildren();status.textContent="";paint(frame);recent();};
  $("#cut-keep").onclick=()=>{keep(current,selected);summary();status.textContent="已加入试选，保存后生效。";};
  $("#cut-all").onclick=()=>{
    for(const j of joins)keep(j,selected in j.widths?selected:"match");
    summary();status.textContent="已更新全部试选，过短的窗口会缩短。";
  };
  $("#cut-play").onclick=()=>playing?stop():play();
  slider.oninput=()=>{stop();paint(Number(slider.value));};
  host.querySelectorAll("[data-step]").forEach(b=>b.onclick=()=>{stop();paint(+b.dataset.step?frame+Number(b.dataset.step):current.frame);});
  host.querySelectorAll("[data-cut]").forEach(b=>b.onclick=()=>{choose(joins.find(j=>j.frame===+b.dataset.cut));play();});
  function leave(n){
    stop();out.querySelector("video")?.pause();back(n);
  }
  $("#cut-back").onclick=()=>leave(frame);
  function lock(value){
    busy=value;
    for(const b of host.querySelectorAll(".cut-actions button")) b.disabled=busy||Boolean(data.readonly);
    pick.disabled=busy;
  }
  $("#cut-save").onclick=async()=>{
    stop();lock(true);
    try{
      await api.chooseArt(pid,{revision,route,note:art.note,overrides:art.overrides,links});
      if(host.isConnected)leave(lo);
    }catch(e){status.textContent=e.message;}
    finally{lock(false);}
  };
  function report(r) {
    if(r.revision!==revision || r.route!==route)return;
    const full=Array.isArray(r.cuts);
    if(!full && r.frame!==current.frame)choose(joins.find(j=>j.frame===r.frame));
    status.textContent=full?`试修副本已完成，调整 ${r.changed} / ${r.cuts.length} 处。请回看原方案与试修效果。`:
      `${clock(r.frame/fps)} 的对照已完成。${r.suggestion?"可先看「"+modes[r.suggestion]+"」。":"兼顾原动作点后没有明显改善，建议保留原剪辑。"}`;
    out.dataset.cut=full?"":String(r.frame);
    out.innerHTML=`<div class="cut-links">
      <a href="${esc(r.url)}" download>下载${full?"试修副本":"本段对照"}</a>
      ${full?`<a href="${esc(r.beforeUrl)}" download>下载原方案</a>`:`<a href="${esc(r.sheet)}" download>下载前后帧</a>`}
      ${full||r.suggestion?'<button class="btn btn-sm" id="cut-take" type="button">加入试选</button>':""}
    </div><video src="${esc(r.url)}" aria-label="试修对照回放" playsinline loop controls preload="metadata"></video>
    <table><thead><tr>${full?"<th>切点</th><th>试修方案</th><th>峰值变化</th><th>回看</th>":"<th>方案</th><th>切点变化</th><th>区间峰值</th><th>峰值位置</th>"}</tr></thead>
    <tbody>${full?r.cuts.map(c=>`<tr><td>${clock(c.frame/fps)}</td><td>${esc(modes[c.mode])}${c.rolledBack?" · 已回退":""}${c.protectedFrames?.length?" · 保护动作点":""}</td><td>${c.before.peak} → ${c.after.peak}</td><td><a download href="${esc(c.compare)}">对照</a></td></tr>`).join(""):r.modes.map(c=>`<tr><td>${modes[c.mode]}${c.overlap?.length?" · 与动作点重叠":""}</td><td>${c.atCut}</td><td>${c.peak}</td><td>${c.peakOffset>0?"+":""}${c.peakOffset} 帧</td></tr>`).join("")}</tbody></table>
      <small>${esc(r.note)}</small>`;
    if($("#cut-take"))$("#cut-take").onclick=()=>{
      if(full)links={...r.links};else links[r.frame]=r.suggestion;
      choose(full?current:joins.find(j=>j.frame===r.frame));
      status.textContent="已加入试选。点「保存并预演」后才会更新项目。";
    };
  }
  async function run(single){
    stop();lock(true);out.replaceChildren();
    status.textContent="本机试渲染中，稍后可回到这里查看。";
    try{
      let {job}=await api.runJob("repair_preview",pid,{revision,route,...(single?{frame:current.frame}:{})});
      while(job.status==="running"&&host.isConnected){
        await new Promise(resolve=>setTimeout(resolve,800));
        ({job}=await api.getJob(job.id));
      }
      if(!host.isConnected)return;
      if(job.status!=="done"||!job.metrics)throw new Error(job.failure?.message||"试修未完成，请检查后台任务。");
      report(job.metrics);
      out.scrollIntoView({block:"nearest"});
    }catch(e){status.textContent=e.message;}
    finally{lock(false);}
  }
  $("#cut-render").onclick=()=>run(true);
  $("#cut-repair").onclick=()=>run(false);
  choose(current);lock(false);
  async function recent(){
    if(!host.isConnected||busy||out.childElementCount||status.textContent)return;
    try{
      const {jobs}=await api.listJobs();
      if(!host.isConnected||busy||status.textContent)return;
      const trials=jobs.filter(j=>j.action==="repair_preview"&&j.projectId===pid);
      if(trials.some(j=>j.status==="running")){setTimeout(recent,1600);return;}
      const done=trials.find(j=>j.status==="done"&&j.metrics?.revision===revision&&j.metrics.route===route);
      if(done)report(done.metrics);
    }catch{ /* 旧记录不可用时仍然可以新建试修。 */ }
  }
  recent();
}
