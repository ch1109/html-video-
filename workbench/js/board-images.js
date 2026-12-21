import {api, escapeHtml as esc} from './api.js';

function gallery(p) {
  const images=p?.boardImages||[];
  if(!images.length)return '';
  const total=images.filter(item=>!item.sheet).length;
  return `<section class="made-boards" data-produced="${esc(p.projectId)}" aria-label="制作分镜">
    <div class="made-title"><strong>${!total?'分镜总览':'制作分镜 · '+total+' 张'}</strong><small>点图放大</small></div>
    <div class="made-row">${images.map((item,i)=>`<button type="button" data-frame-index="${i}" title="${esc(item.name)}"><img src="${esc(item.url)}" alt="${esc(item.name)}" loading="lazy"><span>${item.sheet?'总览':esc(item.name)}</span></button>`).join('')}</div>
  </section>`;
}
function bind(block,p,ctx){
  const images=p.boardImages;
  block.querySelectorAll('img').forEach(img=>{img.onerror=()=>{if(img.dataset.retried)return;img.dataset.retried='1';setTimeout(()=>{if(img.isConnected)img.src+='&retry=1';},1500);};});
  function show(index){
    const item=images[index];
    ctx.openModal(p.title||p.projectId,`<div class="made-view"><div class="made-title"><strong>${esc(item.name)}</strong><span>${index+1} / ${images.length}</span></div>
      <a href="${esc(item.url)}" target="_blank" rel="noopener"><img src="${esc(item.url)}" alt="${esc(item.name)}"></a>
      <div class="made-title"><button class="btn" type="button" id="made-prev" ${index?'':'disabled'}>上一张</button><a href="${esc(item.url)}" target="_blank" rel="noopener">查看原图</a><button class="btn" type="button" id="made-next" ${index+1<images.length?'':'disabled'}>下一张</button></div></div>`);
    document.getElementById('modal-dialog')?.classList.add('modal-wide');
    const dialog=document.querySelector('.made-view');
    dialog.dataset.project=p.projectId;
    dialog.dataset.frame=item.name;
    dialog.dataset.rev=JSON.stringify(images);
    document.getElementById('made-prev').onclick=()=>show(index-1);
    document.getElementById('made-next').onclick=()=>show(index+1);
  }
  const open=document.querySelector('.made-view');
  if(open?.dataset.project===p.projectId&&open.dataset.rev!==JSON.stringify(images)){
    const next=images.findIndex(img=>img.name===open.dataset.frame);
    if(next>=0)show(next);
  }
  block.onclick=e=>{const b=e.target.closest('[data-frame-index]');if(b){e.preventDefault();e.stopPropagation();show(Number(b.dataset.frameIndex));}};
}
export function renderProduced(host,ctx,projects,tasks=[]){
  const records=new Map(projects.map(p=>[p.projectId,p]));
  const linked=new Map(tasks.map(t=>[t.id,t.projectId]));
  const seen=new Set();
  for(const card of host.querySelectorAll('[data-todo],[data-resume],[data-to-tasks],.task-card[data-task],.vid-tile[data-pid],.stage-strip')){
    const pid=card.classList.contains('stage-strip')?ctx.state.activeProjectId:card.dataset.todo||card.dataset.resume||card.dataset.pid||linked.get(card.dataset.task||card.dataset.toTasks);
    const p=records.get(pid);
    if(!p?.boardImages?.length)continue;
    const after=card.matches('button,.stage-strip');
    const sibling=after?card.nextElementSibling:card.querySelector(':scope > .made-boards');
    let block=sibling?.matches('.made-boards')?sibling:null;
    const rev=JSON.stringify(p.boardImages);
    if(!block||block.dataset.produced!==pid||block._rev!==rev){
      const offset=block?.querySelector('.made-row')?.scrollLeft||0;
      block?.remove();card.insertAdjacentHTML(after?'afterend':'beforeend',gallery(p));
      block=after?card.nextElementSibling:card.lastElementChild;block._rev=rev;
      block.querySelector('.made-row').scrollLeft=offset;bind(block,p,ctx);
    }
    seen.add(block);
  }
  host.querySelectorAll('.made-boards').forEach(node=>{if(!seen.has(node))node.remove();});
}
export function followProduced(el,ctx){
  const seq=ctx.renderSeq;
  const paint=projects=>renderProduced(el,ctx,projects);
  paint(ctx.state.projectsCache);
  ctx.setPoller(async()=>{
    try{const {projects}=await api.listProjects();if(ctx.renderSeq===seq)paint(projects||[]);}catch{/* Next poll retries. */}
  });
}
