import { api, escapeHtml as esc } from "./api.js";
import { clock, ver } from "./words.js";
import { drawArt, artSheet } from "./art-film.js";

export function artDesk(ctx, data, start, back) {
  const {art, shots, fps} = data;
  const cards = art.cards;
  const keys = Object.keys(art.routes);
  let current = cards.find(c => shots[c.index].endFrameExclusive > start) || cards[0];
  const first = shots[current.index];
  let route = art.route, playing = false, mark = 0, anim = 0;
  let progress = start > first.startFrame ? Math.min(1,(start-first.startFrame)/Math.max(1,first.endFrameExclusive-first.startFrame-1)) : .58;
  const edits = structuredClone(art.overrides);
  ctx.openModal("美术选稿", '<div id="art-desk"></div>');
  const host = document.getElementById("art-desk");
  host.closest(".modal-dialog").classList.add("modal-wide");
  host.innerHTML = `
    <div class="direction-tools">
      <button type="button" class="btn btn-sm" id="ad-back">返回预演</button>
      <select class="select" aria-label="选稿镜头">${cards.map(({index})=>`<option value="${index}">${clock(shots[index].startFrame/fps)}　${esc(shots[index].title)}</option>`).join("")}</select>
      <button type="button" id="ad-play" class="btn btn-sm">同步播放</button>
      <input aria-label="比较同一时刻" type="range" min="0" max="1000" value="580">
      <time></time>
      <button class="btn btn-sm" id="ad-sheet" type="button">下载对比图</button>
    </div>
    <div class="ad-gallery">${keys.map(k=>`
      <button type="button" data-look="${k}" aria-pressed="false">
        <canvas width="${data.size[0]}" height="${data.size[1]}"></canvas>
        <strong>${art.routes[k].name}</strong><span>${art.routes[k].motion}</span>
      </button>`).join("")}</div>
    <div class="ad-controls">
      <label>本镜主词 <input class="input" id="ad-focus" maxlength="12" placeholder="沿用镜头标题"></label>
      <label>构图动作 <select class="select" id="ad-block">${Object.entries(art.blocking).map(([k,t])=>`<option value="${k}">${esc(t)}</option>`).join("")}</select></label>
      <label>动作落点 <select class="select" id="ad-beat"></select></label>
      <button type="button" id="ad-mark" class="btn btn-sm">用当前帧</button>
      <button type="button" id="ad-reset" class="btn btn-sm">重置本镜</button>
    </div>
    <div id="ad-notes"></div>
    ${art.memory ? `<details class="ad-memory"><summary>贯穿全片的视觉线索</summary>${esc(art.memory)}</details>` : ""}
    ${art.stale ? `<p class="warn-note">旧稿已停用。原方向为${esc(art.routes[art.saved.route]?.name || (art.saved.route==="cinema"?"三维摄影棚":"节奏示意"))}，原备注为${esc(art.saved.note || "空")}。重新保存将替换旧稿。</p>` : ""}
    <textarea id="ad-note" class="textarea" rows="2" maxlength="400" aria-label="给导演的美术说明" placeholder="写给 AI 导演，例如只保留红色扫描线，下一镜让它变成合同下划线。"></textarea>
    <div class="ad-actions"><button type="button" class="wz-link" data-look="board">用节奏示意</button>
      <span id="ad-status" role="status"></span>
      <button type="button" class="btn btn-primary" id="ad-save" ${data.readonly?"disabled":""}>保存并预演全片</button>
    </div>
    <small class="wz-muted">${esc(data.readonly || "选择用于本项目的预演和 AI 简报。正式成片、共享风格和验收状态保持不变。")}</small>`;
  const $ = s => host.querySelector(s);
  const range = $('input[type="range"]'), beat = $("#ad-beat"), focus = $("#ad-focus");
  const shot = () => shots[current.index];
  const duration = () => shot().endFrameExclusive - shot().startFrame;
  const frame = () => shot().startFrame + Math.round(progress*(duration()-1));
  const custom = () => edits[current.index] ||= {};
  const content = () => ({...shot(),direction:{...shot().direction, ...shot().direction.defaults, ...edits[current.index]}});
  function paint(){
    const s = content();
    for(const k of keys) drawArt($(`[data-look="${k}"] canvas`),s,frame(),fps,k);
    $("time").textContent=clock(frame()/fps);
    range.value=Math.round(progress*1000);
  }
  function info(){
    host.querySelectorAll("[data-look]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.look===route)));
    const best = art.routes[current.suggestion];
    $("#ad-status").textContent = "全片 · " + (art.routes[route]?.name || (route==="cinema"?"三维摄影棚":"节奏示意"));
    const live = content().direction;
    const checks = current.checks.filter(c=>!c.startsWith("主词") && !c.startsWith("动作后"));
    if (live.focus.replace(/\s/g,"").length>8) checks.push("主词偏长，可以把完整句留给口播。");
    if (shot().endFrameExclusive - live.landing < fps*.55) checks.push("动作后停留不足 0.55 秒，核对是否读得完。");
    $("#ad-notes").innerHTML=`
      <div><strong>${best ? "可试"+esc(best.name) : "选稿提示"}</strong>　${esc(current.why)}
      ${art.routes[route] ? "　"+esc(art.routes[route].risk)+"。" : ""}</div>
      <div>${esc(shot().intent || current.bridge.replace(shot().direction.focus,()=>live.focus))}</div>
      ${checks.map(c=>`<div class="warn-note">${esc(c)}</div>`).join("")}`;
  }
  function show(){
    const s=content();
    $("select").value=current.index;
    focus.value=s.direction.focus;
    $("#ad-block").value=s.direction.blocking;
    const times = new Map(s.cues.map(c=>[c.frame,c.label || c.anchorText || "动作"]));
    if(!times.has(s.direction.landing)) times.set(s.direction.landing,"当前落点");
    beat.innerHTML=Array.from(times,([n,t])=>`<option value="${n}">${clock(n/fps)} · ${esc(t)}</option>`).join("");
    beat.value=s.direction.landing;
    info();paint();
  }
  function pause(){
    playing=false;cancelAnimationFrame(anim);$("#ad-play").textContent="同步播放";
  }
  function tick(t){
    if(!host.isConnected || !playing) return;
    progress=((t-mark)*fps/(1000*duration())+1)%1;
    paint();anim=requestAnimationFrame(tick);
  }
  $("#ad-note").value=art.note;
  $("#ad-play").onclick=()=>{
    if(playing) return pause();
    playing=true;mark=performance.now()-progress*duration()*1000/fps;
    $("#ad-play").textContent="暂停";anim=requestAnimationFrame(tick);
  };
  $("select").onchange=e=>{pause();current=cards.find(c=>c.index===Number(e.target.value));show();};
  range.oninput=()=>{pause();progress=Number(range.value)/1000;paint();};
  focus.oninput=()=>{
    const value=focus.value.trim();
    if(value) custom().focus=value; else delete custom().focus;
    info();paint();
  };
  $("#ad-block").onchange=e=>{custom().blocking=e.target.value;paint();};
  beat.onchange=()=>{pause();custom().landing=Number(beat.value);progress=(Number(beat.value)-shot().startFrame)/Math.max(1,duration()-1);info();paint();};
  $("#ad-mark").onclick=()=>{pause();custom().landing=frame();show();};
  $("#ad-reset").onclick=()=>{delete edits[current.index];show();};
  host.querySelectorAll("[data-look]").forEach(b=>{b.onclick=()=>{route=b.dataset.look;info();};});
  $("#ad-sheet").onclick = () => {
    pause();
    const sheet=artSheet(drawArt,content(),frame(),fps,data.size,art.routes);
    const a=document.createElement("a");
    a.download="美术选稿-"+frame()+".png";
    a.href=sheet.toDataURL("image/png");
    a.click();
  };
  $("#ad-back").onclick=()=>{pause();back(frame());};
  $("#ad-save").onclick=async ()=>{
    pause();
    host.inert=true;
    try {
      await api.chooseArt(data.projectId,{route,revision:data.revision,note:$("#ad-note").value,overrides:edits});
      if(host.isConnected) back(frame());
    }catch(err){$("#ad-status").textContent=err.message;}
    finally{host.inert=false;}
  };
  show();
}

export async function visualReview(ctx, pid, exp, video) {
  video.pause();
  ctx.openModal("画面检查 · "+ver(exp.version),'<section id="visual-review" role="status">正在从本机成片抽取画面…</section>');
  const host=document.getElementById("visual-review");
  try {
    const report=await api.visualReview(pid,exp.version);
    if(!host.isConnected) return;
    if(report.sha256!==exp.sha256) throw new Error("版本记录已变化，请刷新后重新看片。");
    const {points,flags,fps,stride}=report;
    host.innerHTML=`
      <p>抽看 ${points.length} 帧，间隔约 ${(stride/fps).toFixed(2)} 秒。点时间轴回看原片。</p>
      <div class="vr-plot" aria-label="相邻样本的亮度变化">${points.map(p=>`<button type="button" data-time="${p.sec}" title="${clock(p.sec)} · 平均亮度 ${p.light} · 变化量 ${p.change ?? "—"}" aria-label="回看 ${clock(p.sec)}"><i style="height:${Math.min(100,4+(p.change||0)*1.45)}%"></i></button>`).join("")}</div>
      <div class="vr-legend"><span>0:00</span><span>柱越高，画面明暗变化越大</span><span>${clock(report.frames/fps)}</span></div>
      ${report.cuts?.length ? `<details class="vr-cuts"><summary>逐帧核对 ${report.cuts.length} 处转场 · ${report.cuts.filter(c=>c.abrupt).length} 处变化明显</summary>
      <p class="wz-muted">比较切点两帧与前后约 0.3 秒的亮度变化。硬切可以是有意设计。点击从切点前开始回看。</p>
      ${report.cuts.map(c=>`<button class="vr-flag" type="button" data-time="${c.replay[0]}">
        <time>${clock(c.sec)}</time><span>${esc(c.previous)} → ${esc(c.following)}
        <small>${c.abrupt ? "变化明显 · " : ""}切点 ${c.atCut}　附近中位数 ${c.nearby}　区间峰值 ${c.peak}</small></span></button>`).join("")}</details>` : ""}
      ${report.shots.length ? `<details class="vr-cuts vr-shots"><summary>镜头与动效 · ${report.shots.length} 个镜头，${report.coverage.sampledShots} 个有画面样本，${report.coverage.comparableShots} 个可比较构图</summary>
        ${report.shots.map((s,i)=>`<button type="button" class="vr-flag" data-time="${s.sec}">
          <time>${clock(s.sec)}</time><span>${esc(s.title || `第 ${i+1} 镜`)} · ${s.endFrameExclusive-s.frame} 帧
          <small>${s.motion.map(m=>`${esc(m.name)} · 第 ${m.frame} 帧`).join("，") || "没有记录动效落点"}</small></span></button>`).join("")}</details>` : ""}
      ${report.coverage.layers ? "" : '<p class="wz-muted">缺少可核验的剪辑清单，未检查完整图层堆叠。</p>'}
      ${report.coverage.captions ? "" : '<p class="wz-muted">缺少可核验的字幕时段，未检查字幕密度。</p>'}
      <h3>${flags.length ? flags.length+" 段值得回看" : "抽样未触发提醒"}</h3>
      <p class="wz-muted">${esc(report.limitations)}${report.hasTimeline ? "" : " 缺少可靠的对应分镜，已跳过台词检查。"}</p>
      ${flags.map(f=>`<button type="button" class="vr-flag" data-time="${(f.frame+.25)/fps}">
        <time>${clock(f.sec)} – ${clock(f.endSec)}</time>
        <span><b>${esc(f.title)}</b>　${esc(f.shot)}<small>${esc(f.note)}</small></span></button>
        ${f.referenceFrame!=null ? `<button class="btn btn-sm" type="button" data-time="${(f.referenceFrame+.25)/fps}">对照第 ${f.referenceFrame} 帧</button>` : ""}`).join("")}
      <p class="wz-muted">有意留白或切黑可以保留。请完整观看后判断构图、节奏与可读性。</p>`;
    host.onclick=e=>{
      const b=e.target.closest("[data-time]");
      if(!b || !video.isConnected) return;
      ctx.closeModal();video.currentTime=Number(b.dataset.time);video.scrollIntoView({block:"center"});
    };
  }catch(err){host.textContent=err.message;}
}
