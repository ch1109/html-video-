import { followProduced } from "./board-images.js";
import { api, escapeHtml as esc } from "./api.js";
import { isBench, thumbHtml } from "./ui.js";
import { ver, projectState, styleName } from "./words.js";
import { reuseProject } from "./composer.js";

export function projectPicker(el,ctx) {
  const {route,projectsCache} = ctx.state;
  const works = projectsCache.filter(p => !isBench(p));
  el.innerHTML=`<div class="page-wide"><h2>选择要${route === "review" ? "审阅" : "编辑"}的作品</h2><div class="vid-grid">${works.map(p=>`<button class="vid-tile pick-project" data-choose="${esc(p.projectId)}"><div class="vid-thumb">${thumbHtml({img:p.coverUrl,video:p.latestExport?.url,t:3,label:"尚未生成成片"})}</div><div class="vid-body">${esc(p.title || p.projectId)} · ${esc(projectState(p)[0])}</div></button>`).join("") || "还没有作品，先创建一条视频。"}</div><button class="btn" id="picker-start">开始新视频</button> <button class="btn" id="picker-all">查看归档与样片</button></div>`;
  el.querySelectorAll("[data-choose]").forEach(b=>b.onclick=()=>ctx.navigate(route,b.dataset.choose));
  el.querySelector("#picker-start").onclick=()=>ctx.navigate("inbox");
  el.querySelector("#picker-all").onclick=()=>ctx.navigate("videos");
}

export function mountStages(el,ctx) {
  const {state}=ctx;
  const pid=state.activeProjectId, p=state.projectsCache.find(x=>x.projectId===pid);
  if(!p) return;
  const strip=document.createElement("div");
  strip.className="stage-strip";
  strip.dataset.project=pid;
  const stages={brief:"创作需求",script:"脚本",style:"风格",storyboard:"分镜",watch:"成片",delivery:"交付"};
  const active = state.route==="review" ? "watch" : state.params.step || state.route;
  const encoded=encodeURIComponent(pid);
  const routes={script:'#storyboard/'+encoded+'?step=script',storyboard:'#storyboard/'+encoded+'?step=storyboard',watch:'#watch/'+encoded+'?from=videos',delivery:'#watch/'+encoded+'?from=videos&step=delivery'};
  strip.innerHTML=`<div class="stage-title"><a href="#videos" data-step="videos">← 我的作品</a><strong>${esc(p.title || pid)}</strong><span>${esc([ver(p.latestExport?.version),projectState(p)[0]].filter(Boolean).join(" · "))}</span></div>
    <div class="stage-row">${Object.entries(stages).map(([k,v])=>{
      const tag=routes[k]?"a":"button";
      return `<${tag} ${routes[k]?`href="${routes[k]}"`:""} data-step="${k}" ${active===k?'aria-current="step"':''}>${v}</${tag}>`;
    }).join("")}<button class="reuse-style" data-step="reuse">沿用风格做新视频</button></div>`;
  // 阶段栏只由这里负责，先清掉重画时留下的旧栏。
  el.querySelectorAll(".stage-strip").forEach(x=>x.remove());
  el.prepend(strip);
  if(state.route==="storyboard") followProduced(el,ctx);
  const script = () => {
    const box=el.querySelector("#sb-script-box");
    if(!box) return ctx.toast("当前作品暂未开放脚本编辑");
    for(let n=box.parentElement;n;n=n.parentElement) if(n.tagName==="DETAILS") n.open=true;
    box.scrollIntoView({block:"center"});box.focus({preventScroll:true});
  };
  if(state.route==="storyboard" && active==="script") script();
  strip.onclick=async e=>{
    const step=e.target.closest("[data-step]")?.dataset.step;
    if(!step || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    try {
      if(step==="reuse") return reuseProject(ctx,p);
      if(step==="videos") return ctx.navigate("videos");
      if(step==="brief") {
        const res=await api.listTasks();
        if(!strip.isConnected) return;
        const t=res.tasks.find(t=>t.projectId===pid);
        ctx.openModal("创作需求", `<div class="brief-box">${esc(t?.brief || p.notes || "这部作品未记录创作需求。")}</div><p>${esc(t?.notes || "")}</p>${t?'<button class="btn" id="space-task">查看制作进度</button>':""}`);
        if(t) document.getElementById("space-task").onclick=()=>{ctx.closeModal();ctx.navigate("tasks",null,true,{focus:t.id});};
        return;
      }
      if(step==="style") {
        const {styles}=await api.listStyles();
        if(!strip.isConnected) return;
        ctx.openModal("作品风格", `<p>${esc(styleName(p.styleRef,styles) || "自定风格")}</p><button class="btn" id="reuse-style">沿用风格做新视频</button> <button class="btn" id="visit-styles">浏览风格库</button>`);
        document.getElementById("reuse-style").onclick=()=>{ctx.closeModal();reuseProject(ctx,p);};
        document.getElementById("visit-styles").onclick=()=>{ctx.closeModal();ctx.navigate("assets");};
        return;
      }
      if(step==="script" || step==="storyboard") {
        if(state.route==="storyboard" && (step==="script" ? el.querySelector("#sb-script-box") : el.querySelector(".sd-script"))) {
          strip.querySelector("[aria-current]")?.removeAttribute("aria-current");
          e.target.setAttribute("aria-current","step");
          if(step==="script") script(); else el.scrollTop=0;
          return;
        }
        const video=el.querySelector("#wz-video");
        if(video) state.storyboardIntent={pid,sec:video.currentTime};
        return ctx.navigate("storyboard",pid,true,{step});
      }
      if(step==="delivery" && el.querySelector("#wz-dl")) return el.querySelector("#wz-dl").click();
      if(!p.latestExport) return ctx.toast("还没有成片，请先在分镜页生成视频。");
      if(state.route==="watch") {
        el.querySelector(step==="delivery"?"#wz-decide":"#wz-video")?.scrollIntoView({block:"center"});
        if(step==="delivery") ctx.toast("请先审阅并验收成片，再下载交付文件。");
        return;
      }
      ctx.navigate("watch",pid,true,{from:"videos",...state.playheads?.get(pid),step});
    } catch(err){ctx.toast(err.message,true);}
  };
  if(active==="delivery") {
    if(el.querySelector("#wz-dl")) el.querySelector("#wz-dl").click();
    else ctx.toast("请先审阅并验收成片，再下载交付文件。");
  }
  const observer=new MutationObserver(()=>{
    if(state.activeProjectId!==pid || !["watch","review","storyboard"].includes(state.route) || ctx.renderSeq!==seq){observer.disconnect();return;}
    if(!strip.isConnected)el.prepend(strip);
  });
  const seq=ctx.renderSeq;
  observer.observe(el,{childList:true});
}
