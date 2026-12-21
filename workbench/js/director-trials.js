import { api, escapeHtml as esc } from "./api.js";
import { clock } from "./words.js";
import { loadCinema } from "./cinema.js";
import { cinemaDesk } from "./cinema-desk.js";

const labels={hold:"近静止",transition:"快速转场",repeat:"相邻镜头相近",dark:"过暗",jump:"镜内突跳",late:"重音靠后"};
const letters=["A","B","C"];
const action="director_trials";

async function readReport(metrics,revision){
  const response=await fetch(metrics.reportUrl,{cache:"no-store"});
  if(!response.ok)throw new Error("选稿记录不可用，请重新试拍。");
  const bytes=await response.arrayBuffer();
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),
    v=>v.toString(16).padStart(2,"0")).join("");
  if(hash!==metrics.reportSha256)throw new Error("选稿记录校验失败，请重新试拍。");
  const report=JSON.parse(new TextDecoder().decode(bytes));
  if(report.revision!==revision)throw new Error("原分镜已变化，请重新试拍。");
  return report;
}

export function directorTrials(ctx,data,start,back){
  const {revision,projectId:pid}=data;
  ctx.openModal("导演选稿",'<section id="director-trials"></section>');
  const host=document.getElementById("director-trials");
  host.closest(".modal-dialog").classList.add("modal-wide");
  host.innerHTML=`
    <div class="direction-tools">
      <button class="btn btn-sm" id="dt-back">返回预演</button>
      <button class="btn btn-primary btn-sm" id="dt-run" disabled>试拍三版</button>
      <select aria-label="历史轮次" class="select" id="dt-round" hidden></select>
      <span role="status"></span>
    </div>
    <p class="wz-muted">A 原摄影棚　 B 场景叙事　 C 细节特写。三版共用当前分镜和配音。拍完后逐镜比较，复核组合稿。可离开页面，稍后回来查看。</p>
    <div id="dt-results"></div>`;
  const $=q=>host.querySelector(q);
  const run=$("#dt-run"),history=$("#dt-round"),status=$('[role="status"]'),out=$("#dt-results");
  let frame=start,rounds=[],ticket=0;
  const stop=()=>out.querySelector("video")?.pause();
  $("#dt-back").onclick=()=>{stop();back(frame);};

  function present(report,metrics){
    stop();
    const {comparison,versions,names,decisions,initial,attempt,result,fps}=report;
    const sources=[["三版同步",comparison],["导演组合",result],...versions.map((v,j)=>[letters[j]+" "+names[j],v])];
    if(initial.url!==attempt.url)sources.push(["试修前",initial],["试修后",attempt]);
    const changed=decisions.filter(d=>d.change);
    const chosen=decisions.map(()=>-1);
    out.innerHTML=`
      <div class="direction-tools">
        <select class="select" id="dt-source" aria-label="观看版本">${sources.map(([name],i)=>`<option value="${i}">${esc(name)}</option>`).join("")}</select>
        <span>${report.horizontal?"从左到右":"从上到下"} A · B · C</span>
        <a class="wz-link" download href="${esc(comparison.url)}">下载对照</a>
        <a class="wz-link" download href="${esc(result.url)}">下载组合稿</a>
        <a class="wz-link" download href="${esc(metrics.reportUrl)}">选稿记录</a>
      </div>
      <div class="dt-grid">
        <div><video controls playsinline preload="metadata"></video>
          <p>共 ${decisions.length} 镜 · 试修 ${changed.length} 镜 · 采用 ${changed.filter(x=>x.kept).length} 镜</p>
          <p class="wz-muted">本地规则参考分镜线索、画面细节与节奏。停顿和偏心构图可能是有意安排，请结合配音复核。</p>
        </div>
        <div class="dt-list">${decisions.map((d,i)=>`
          <article>
            <button class="wz-tc" data-jump="${i}">${clock(d.frame/fps)} · ${esc(d.title)}</button>
            <p>${esc(d.why)}</p>
            ${d.change?`<p>${esc(d.change)} · ${d.kept?"已采用":esc(d.rollback||"未改善，保留初稿")}</p>`:""}
            <select class="select" aria-label="镜头 ${d.shot+1} 选稿" data-choice="${i}">
              <option value="-1">导演建议 · ${letters[d.lane]}${d.kept?" 试修版":""}</option>
              ${letters.map((l,j)=>`<option value="${j}">${l} · ${esc(names[j])}</option>`).join("")}
            </select>
            <details><summary>查看三版依据</summary>${d.options.map(o=>{
              const notes=[...o.art.notes,...o.art.flags.map(f=>labels[f]||f)];
              if(o.similar)notes.push("与前镜空间、道具和景别相近");
              const space=versions[o.lane].studioTrial.spaces?.[d.shot]||"bare";
              const label=data.art.studio.spaces[space]?.name||"原工作台";
              return `<p>${letters[o.lane]} · ${esc(label)} · ${esc(notes.join("、")||"未触发回看提示")} · 焦区细节 ${o.art.focusDetail??"—"}</p>`;
            }).join("")}</details>
          </article>`).join("")}</div>
      </div>
      <div class="direction-tools">
        <button class="btn btn-primary btn-sm" id="dt-edit">载入摄影棚继续编辑</button>
        <span id="dt-count">当前使用导演建议，未更改项目</span>
      </div>`;
    const v=$("video"),source=$("#dt-source");
    function switchFilm(){
      const t=v.currentTime||0;
      v.pause();v.src=sources[Number(source.value)][1].url;v.currentTime=t;
    }
    switchFilm();source.onchange=switchFilm;
    out.querySelectorAll("[data-jump]").forEach(b=>b.onclick=()=>{
      frame=decisions[Number(b.dataset.jump)].frame;v.pause();v.currentTime=(frame+.25)/fps;
    });
    out.querySelectorAll("[data-choice]").forEach(s=>s.onchange=()=>{
      const i=Number(s.dataset.choice);
      chosen[i]=Number(s.value);frame=decisions[i].frame;
      source.value=chosen[i]===-1?"1":String(2+chosen[i]);
      switchFilm();v.currentTime=(frame+.25)/fps;
      $("#dt-count").textContent="手动指定 "+chosen.filter(x=>x>=0).length+" 镜 · 载入后可重新试拍";
    });
    $("#dt-edit").onclick=async()=>{
      stop();
      const config=structuredClone(result.studioTrial);
      decisions.forEach((d,i)=>{
        if(chosen[i]<0)return;
        const src=versions[chosen[i]].studioTrial;
        for(const key of ["props","scenes","lenses","spaces"]){
          config[key]??={};
          if(src[key]?.[d.shot]!=null)config[key][d.shot]=src[key][d.shot];
          else delete config[key][d.shot];
        }
      });
      try{
        await loadCinema();
        if(host.isConnected)cinemaDesk(ctx,data,frame,back,config);
      }catch(e){status.textContent=e.message;}
    };
  }
  async function openRound(){
    const metrics=rounds[Number(history.value)]?.metrics;
    if(!metrics)return;
    const seq=++ticket;
    stop();out.replaceChildren();
    try{
      const report=await readReport(metrics,revision);
      if(seq===ticket&&host.isConnected)present(report,metrics);
    }catch(e){status.textContent=e.message;}
  }
  history.onchange=openRound;
  async function refresh(startNew=false){
    run.disabled=history.disabled=true;
    try{
      let job;
      if(startNew){
        stop();
        job=(await api.runJob(action,pid,{revision})).job;
      }else{
        const {jobs}=await api.listJobs();
        job=jobs.find(j=>j.action===action&&j.projectId===pid&&j.status==="running");
      }
      while(job?.status==="running"&&host.isConnected){
        status.textContent="正在试拍和复核，可在后台任务中查看进度…";
        await new Promise(resolve=>setTimeout(resolve,1500));
        if(host.isConnected)job=(await api.getJob(job.id)).job;
      }
      if(!host.isConnected)return;
      const {jobs}=await api.listJobs();
      rounds=jobs.filter(j=>j.action===action&&j.projectId===pid&&j.status==="done"&&j.metrics?.revision===revision);
      history.hidden=!rounds.length;
      history.innerHTML=rounds.map((j,i)=>`<option value="${i}">${esc(j.startedAt||j.id)}</option>`).join("");
      status.textContent=job&&job.status!=="done"?(job.failure?.message||"试拍未完成，请查看后台任务。"):
        data.readonly||(!rounds.length?"尚无当前版本的试拍":"");
      await openRound();
    }catch(e){status.textContent=e.message;}
    finally{run.disabled=Boolean(data.readonly);history.disabled=false;}
  }
  run.onclick=()=>refresh(true);
  refresh();
}
