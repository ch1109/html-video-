import { api, escapeHtml as esc } from './api.js';
import { direction, renderFrame, splitScript, styleTitle } from './story-frames.js';

// Keep working images small enough to reopen alongside the draft. The image only
// leaves the browser for the local task after the user confirms the task sheet.
const drawings=new Map();
function loadDrawing(src){
  if(!drawings.has(src)){
    const image=new Image();image.src=src;drawings.set(src,image);
  }
  return drawings.get(src);
}
export function planFiles(d){
  return (d.board?.shots||[]).flatMap((s,i)=>{
    if(!s.art?.startsWith('data:image/jpeg;base64,'))return [];
    const bytes=Uint8Array.from(atob(s.art.split(',')[1]),x=>x.charCodeAt(0));
    return [new File([bytes],'shot-'+number(i)+'-reference.jpg',{type:'image/jpeg'})];
  });
}
async function processDrawing(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('请选择 JPG、PNG 或 WebP 图片');
  const bitmap=await createImageBitmap(file);
  const scale=Math.min(1,1280/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  const src=canvas.toDataURL('image/jpeg',.84);await loadDrawing(src).decode();return src;
}
const number=i=>String(i+1).padStart(2,'0');
const styleId=d=>d.styleRef||d.source||'';
const fingerprint=d=>JSON.stringify([d.brief?.trim(),styleId(d),d.aspect||'',d.targetSec||'']);
const sample="一笔订单，客户付了 1000 元。\n为什么实际只到账 900 元？\n我们把账单摊开，找出少掉的 100 元。";
const coffee="天还没亮，巷口的咖啡店亮起第一盏灯。\n咖啡豆从烘焙机滚落。\n热水绕圈注入滤杯，蒸汽慢慢升起。\n女孩推门进来，和店主相视一笑。";
const signature=s=>s.replace(/[\s，。！？、,.!?；;：:]/gu,'');
function similarity(x,y){
  const a=[...signature(x)],b=[...signature(y)];
  if(!a.length||!b.length)return 0;
  const row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=0;i<a.length;i++){
    let prev=row[0];row[0]=i+1;
    for(let j=0;j<b.length;j++){
      const old=row[j+1];row[j+1]=Math.min(old+1,row[j]+1,prev+Number(a[i]!==b[j]));prev=old;
    }
  }
  return 1-row[b.length]/Math.max(a.length,b.length);
}
function reconcile(previous,lines){
  const free=new Set(previous.map((_,i)=>i)), matched=[];
  // Match exact lines first. Insertions should never steal a later shot with an exact match.
  lines.forEach((text,i)=>{
    const j=[...free].find(j=>previous[j].text===text);
    if(j!==undefined){matched[i]=j;free.delete(j);}
  });
  const pairs=[];
  lines.forEach((text,i)=>{
    if(matched[i]!==undefined)return;
    for(const j of free){
      const score=similarity(text,previous[j].text);
      if(score>=.66)pairs.push({i,j,score});
    }
  });
  for(const {i,j} of pairs.sort((a,b)=>b.score-a.score||Math.abs(a.i-a.j)-Math.abs(b.i-b.j))){
    if(matched[i]===undefined&&free.has(j)){matched[i]=j;free.delete(j);}
  }
  const shots=lines.map((text,i)=>{
    const prev=previous[matched[i]];
    if(!prev)return {text};
    return {...prev,text,changed:prev.changed||prev.text!==text};
  });
  return {shots,removed:[...free].map(j=>previous[j]).filter(s=>s.chosen||s.note||s.locked||s.focus||s.art)};
}
function timing(d){
  const weights=d.board.shots.map(s=>Math.max(1.8,[...s.text].length/4.5));
  const sum=weights.reduce((a,b)=>a+b,0),total=Number(d.targetSec)>0?Number(d.targetSec):sum;
  let end=0;
  return weights.map(w=>{const start=end;end+=w*total/sum;return {start,end,label:start.toFixed(1)+'–'+end.toFixed(1)+' 秒'};});
}
function brief(s,shots,i){
  const pick=s.locked&&s.frame?s.frame:direction(s,shots,i);
  if(s.art)return {...pick,kind:'drawing',layout:0,titles:['完整原图','铺满画幅','重点推近'],detail:'使用本镜的参考画稿',action:['保留画稿全部内容','居中裁切到目标画幅','镜头缓慢推近画稿中心'][s.chosen?s.layout:0],variant:s.chosen?s.layout:0};
  return {...pick,variant:s.chosen?s.layout:pick.layout};
}
export function planNotes(d){
  if(!d.board||d.board.key!==fingerprint(d))return '';
  const {shots}=d.board,times=timing(d);
  return ['分镜编排 · '+(d.styleLabel||d.source||'导演配色')+' · 按配音调整时间，保留已锁画面',...shots.map((s,i)=>{
    const v=brief(s,shots,i);
    return ['镜头 '+number(i)+' · '+times[i].label+' · '+s.text,
      (s.locked?'已锁定':s.chosen?'已选':'建议')+'：'+v.titles[v.variant]+' · '+v.detail+'。'+v.action,
      s.art&&'参考画稿：shot-'+number(i)+'-reference.jpg',s.locked&&s.lookName&&'锁定风格：'+s.lookName,s.focus&&'画面重点：'+s.focus,s.note&&'用户意见：'+s.note].filter(Boolean).join('\n');
  })].join('\n\n');
}
export function mountPlan(host,ctx,d,save){
  const $=sel=>host.querySelector(sel),root=$('#shot-plan'),idea=$('#idea'),select=$('#fast-style'),generate=$('#make-shots');
  let styles=[],undo=[],loaded=false;
  const style=s=>styles.find(x=>x.ref===(s.locked?s.look:d.styleRef));
  const paint=(canvas,s,v,k,p=.79,q=.7)=>{
    if(!s.art)return renderFrame(canvas,v,k,style(s),d.aspect,p,q);
    const img=loadDrawing(s.art);
    if(!img.naturalWidth){img.addEventListener('load',()=>{if(canvas.isConnected&&s.art===img.src)paint(canvas,s,v,k,p,q);},{once:true});return;}
    const [rw,rh]=(d.aspect||'9:16').split(':').map(Number);
    const w=Math.round(720*q),h=Math.round(w*rh/rw);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    const ctx=canvas.getContext('2d');ctx.resetTransform();ctx.fillStyle='#14191c';ctx.fillRect(0,0,w,h);
    const fit=(k===0?Math.min:Math.max)(w/img.naturalWidth,h/img.naturalHeight)*(k===2?1+.27*p:1);
    const dw=img.naturalWidth*fit,dh=img.naturalHeight*fit;ctx.drawImage(img,(w-dw)/2,(h-dh)/2,dw,dh);
  };
  function refresh(){
    const stale=!!d.board&&d.board.key!==fingerprint(d);
    generate.textContent=!d.board?'生成分镜图':stale?'更新分镜图':'查看分镜图';
    const banner=root.querySelector('.plan-stale');if(banner)banner.hidden=!stale;
    root.querySelectorAll('[data-shot],#finish-plan,#play-plan').forEach(b=>b.disabled=stale);
    generate.hidden=!idea.value.trim();
    for(const button of host.querySelectorAll('[data-demo],#plan-example'))button.hidden=!!idea.value.trim();
    return stale;
  }
  function snapshot(){
    undo.push(structuredClone({board:d.board,brief:d.board?JSON.parse(d.board.key)[0]:d.brief,aspect:d.aspect,targetSec:d.targetSec,styleRef:d.styleRef,styleLabel:d.styleLabel,source:d.source}));
    if(undo.length>20)undo.shift();
    const btn=$('#undo-plan');if(btn)btn.disabled=false;
  }
  function redrawCard(i){
    const shots=d.board.shots,s=shots[i],v=brief(s,shots,i),btn=root.querySelector('[data-shot="'+i+'"]');
    if(!btn)return;
    paint(btn.querySelector('canvas'),s,v,v.variant);
    btn.querySelector('small').textContent=[s.locked?'已锁定':s.chosen?'已选':'',v.titles[v.variant],s.note?'有意见':'',s.changed?'台词已更新':''].filter(Boolean).join(' · ');
    btn.querySelector('.frame-caption').textContent=v.action;
  }
  function draw(){
    if(!d.board?.shots?.length){root.innerHTML='';refresh();return;}
    const {shots}=d.board,times=timing(d);
    root.innerHTML=`<div class="plan-header"><div><h2>分镜预演 · ${shots.length} 镜</h2><small>${esc(d.styleLabel||d.source||'导演配色')} · ${esc(d.aspect||'9:16')} · 约 ${times.at(-1).end.toFixed(1)} 秒</small></div><div class="studio-actions"><button class="btn btn-sm" id="undo-plan" ${undo.length?'':'disabled'}>撤回</button><button class="btn btn-primary" id="play-plan">▶ 连续预演</button><button class="btn" id="finish-plan">带分镜整理需求 →</button></div></div>
    <p class="plan-stale" hidden>脚本或规格有变化，请更新分镜。相近的台词会沿用意见和选稿。</p>
    <div class="plan-grid">${shots.map((s,i)=>`<button type="button" data-shot="${i}" class="plan-card"><canvas></canvas><span><strong>${number(i)} · ${times[i].label}</strong><small></small><span>${esc(s.text)}</span><span class="frame-caption"></span></span></button>`).join('')}</div>
    <p class="plan-foot">点击画面比较方案、提意见或锁定。预演为本机绘制的无声草图，时间按台词估算。</p>`;
    $('#finish-plan').onclick=()=>$('#creation-form').requestSubmit();
    $('#play-plan').onclick=()=>preview(0);
    $('#undo-plan').onclick=()=>{
      if(!undo.length)return;
      const prev=undo.pop();Object.assign(d,prev);idea.value=d.brief||'';
      const form=$('#creation-form');form.elements.aspect.value=d.aspect||'';form.elements.targetSec.value=d.targetSec||'';
      $('#pick-style').textContent=d.styleLabel||'选择风格';select.value=d.styleRef||'';
      save();draw();
    };
    root.querySelectorAll('[data-shot]').forEach((b,i)=>{b.onclick=()=>edit(i);redrawCard(i);});refresh();
  }
  function preview(start){
    const shots=d.board.shots,times=timing(d),duration=times.at(-1).end;
    ctx.openModal('连续预演 · 无声草图',`<div class="plan-player"><div class="frame-screen"><canvas></canvas></div><div class="player-readout"><strong></strong><span></span></div><input type="range" id="plan-seek" aria-label="预演时间" step="0.01" min="0" max="${duration}"><div class="studio-actions"><button class="btn btn-primary" id="plan-pause">暂停</button><button class="btn" id="plan-edit-at">修改这一镜</button><span id="plan-time"></span></div><div class="plan-rail">${shots.map((s,i)=>`<button type="button" data-jump="${i}" title="${esc(s.text)}">${number(i)}</button>`).join('')}</div></div>`);
    const box=document.querySelector('.plan-player'),seek=box.querySelector('#plan-seek'),toggle=box.querySelector('#plan-pause');
    let elapsed=times[start].start,current=start,last=performance.now(),playing=true;
    const scenes=shots.map((s,i)=>brief(s,shots,i));
    function show(){
      current=times.findIndex(x=>x.end>elapsed);if(current<0)current=shots.length-1;
      const t=times[current],v=scenes[current];
      paint(box.querySelector('canvas'),shots[current],v,v.variant,(elapsed-t.start)/(t.end-t.start),1);
      box.querySelector('strong').textContent=number(current)+' · '+v.titles[v.variant];
      box.querySelector('.player-readout span').textContent=shots[current].text;
      box.querySelector('#plan-time').textContent=elapsed.toFixed(1)+' / '+duration.toFixed(1)+' 秒';seek.value=elapsed;
      box.querySelectorAll('[data-jump]').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===current)));
    }
    function tick(now){
      if(!box.isConnected)return;
      if(playing && now-last>40){elapsed=Math.min(duration,elapsed+(now-last)/1000);last=now;show();if(elapsed>=duration){playing=false;toggle.textContent='重播';}}
      requestAnimationFrame(tick);
    }
    seek.oninput=()=>{elapsed=+seek.value;last=performance.now();show();};
    toggle.onclick=()=>{playing=!playing;if(playing&&elapsed>=duration)elapsed=0;last=performance.now();toggle.textContent=playing?'暂停':'继续';};
    box.querySelectorAll('[data-jump]').forEach((b,i)=>b.onclick=()=>{elapsed=times[i].start;last=performance.now();show();});
    box.querySelector('#plan-edit-at').onclick=()=>edit(current);show();requestAnimationFrame(tick);
  }
  function edit(i){
    const {shots}=d.board,s=shots[i],times=timing(d);
    const initial=structuredClone(s);let modified=false;
    const change=()=>{if(!modified){snapshot();modified=true;}};
    ctx.openModal('第 '+number(i)+' 镜 · '+times[i].label,`<div class="plan-edit">
      <div class="plan-header"><strong>${esc(s.text)}</strong><button class="btn btn-sm" id="shot-lock"></button></div>
      <div class="plan-inputs"><label>这镜想怎么改？<textarea id="shot-note" class="textarea" rows="2" placeholder="例如，改成一座桥，左边是客户，右边是商家，中间加红色箭头。">${esc(s.note||'')}</textarea></label>
      <label>画面重点<input id="shot-focus" class="input" maxlength="32" placeholder="提取脚本重点" value="${esc(s.focus||'')}"></label></div>
      <div class="studio-actions drawing-controls"><button class="btn btn-sm" id="add-drawing" type="button">导入本镜画稿</button><input id="drawing-file" type="file" accept="image/jpeg,image/png,image/webp" hidden><button class="btn btn-sm" id="remove-drawing" type="button" hidden>恢复自动草图</button><small>可用自己的图片预演，确认建单后随任务附上预览图。</small></div>
      <div class="plan-choices">${[0,1,2].map(k=>`<button type="button" class="plan-card" data-layout="${k}"><canvas></canvas><span><strong></strong><small></small></span></button>`).join('')}</div>
      <p id="shot-recommend" role="status"></p>
      <div class="plan-header"><button class="btn btn-sm" id="prev-shot" ${i?'':'disabled'}>上一镜</button><button class="btn btn-sm" id="restore-shot">还原本次修改</button><button class="btn btn-sm" id="preview-here">从这里播放</button><button class="btn btn-primary" id="adopt-shot">采用并返回</button><button class="btn btn-sm" id="next-shot" ${i+1<shots.length?'':'disabled'}>下一镜</button></div></div>`);
    document.getElementById('modal-dialog')?.classList.add('modal-wide');
    const box=document.querySelector('.plan-edit'),field=box.querySelector('#shot-note'),focus=box.querySelector('#shot-focus'),lock=box.querySelector('#shot-lock');
    const vButtons=box.querySelectorAll('[data-layout]');
    function update(){
      const v=brief(s,shots,i);
      box.querySelector('#add-drawing').disabled=!!s.locked;
      box.querySelector('#add-drawing').textContent=s.art?'替换本镜画稿':'导入本镜画稿';
      box.querySelector('#remove-drawing').hidden=!s.art||s.locked;
      field.disabled=focus.disabled=!!s.locked;lock.textContent=s.locked?'已锁定 · 解锁':'锁定这一镜';
      vButtons.forEach((b,k)=>{
        b.disabled=!!s.locked;b.setAttribute('aria-pressed',String(v.variant===k));
        paint(b.querySelector('canvas'),s,v,k);
        b.querySelector('strong').textContent=(v.variant===k?'✓ ':'')+v.titles[k];
        b.querySelector('small').textContent=s.art?['完整保留','边缘可能被裁掉','向画面中心靠近'][k]:k===v.layout?'建议 · '+v.detail:['突出主体','交代环境和动线','展现两侧关系'][k];
      });
      const status=box.querySelector('#shot-recommend');
      status.textContent=s.locked?'画面、选稿和风格已锁定。':v.kind==='type'?'当前用文字排版预演。场景描述会原样交给制作端。':v.action+'。预览仅表达可识别的场景和构图，完整意见已保存。';
      redrawCard(i);
    }
    function choose(k){if(s.locked)return;change();s.layout=k;s.chosen=true;s.changed=false;save();update();}
    vButtons.forEach((b,k)=>b.onclick=()=>choose(k));
    const input=box.querySelector('#drawing-file');
    box.querySelector('#add-drawing').onclick=()=>input.click();
    input.onchange=async()=>{
      const file=input.files[0];if(!file)return;input.value='';
      try{
        const art=await processDrawing(file);
        if(!box.isConnected||s.locked)return;
        change();const prior={...s};s.art=art;s.chosen=true;s.layout=0;
        if(save()===false){Object.keys(s).forEach(k=>delete s[k]);Object.assign(s,prior);save();throw Error('本机草稿空间不足，请换一张较小的画稿。');}
        update();
      }catch(err){ctx.toast(err.message||'画稿读取失败，请换一张图片',true);}
    };
    box.querySelector('#remove-drawing').onclick=()=>{change();delete s.art;s.chosen=false;save();update();};
    box.oninput=()=>{if(s.locked)return;change();s.note=field.value;s.focus=focus.value;save();update();};
    lock.onclick=()=>{
      change();if(s.locked){delete s.locked;delete s.frame;delete s.look;delete s.lookName;}
      else{const v=brief(s,shots,i);s.layout=v.variant;s.chosen=true;s.frame=v;s.look=d.styleRef||'';s.lookName=d.styleLabel||'导演配色';s.locked=true;}
      save();update();
    };
    box.querySelector('#restore-shot').onclick=()=>{Object.keys(s).forEach(k=>delete s[k]);Object.assign(s,structuredClone(initial));field.value=s.note||'';focus.value=s.focus||'';save();update();};
    box.querySelector('#prev-shot').onclick=()=>edit(i-1);box.querySelector('#next-shot').onclick=()=>edit(i+1);
    box.querySelector('#preview-here').onclick=()=>preview(i);
    box.querySelector('#adopt-shot').onclick=()=>{choose(brief(s,shots,i).variant);ctx.closeModal();root.querySelector('[data-shot="'+i+'"]').focus({preventScroll:true});};
    update();
  }
  function generateShots(){
    if(!idea.value.trim()){idea.focus();ctx.toast('先写一段脚本，或试试示例');return;}
    if(d.board&&d.board.key===fingerprint(d)){root.scrollIntoView({block:'start'});return;}
    const {shots,removed}=reconcile(d.board?.shots||[],splitScript(idea.value));
    if(!shots.length)return;
    const commit=()=>{
      if(d.board)snapshot();d.board={key:fingerprint(d),shots};save();draw();root.scrollIntoView({block:'start'});
    };
    if(removed.length){
      ctx.openModal('有 '+removed.length+' 镜无法匹配新台词',`<p>以下镜头有意见或选稿。请选择新台词来保留，或跳过。更新后可以撤回。</p><div class="plan-relink">${removed.map((s,i)=>`<label>${esc(s.text)}<select class="select" data-relink="${i}"><option value="">跳过这一镜</option>${shots.map((x,n)=>x.locked||x.chosen||x.note||x.art?'':`<option value="${n}">${number(n)} · ${esc(x.text)}</option>`).join('')}</select></label>`).join('')}</div><button class="btn btn-primary" id="commit-shots">更新分镜</button>`);
      document.getElementById('commit-shots').onclick=()=>{
        const targets=[...document.querySelectorAll('[data-relink]')].filter(e=>e.value!=='');
        if(new Set(targets.map(e=>e.value)).size!==targets.length)return ctx.toast('每条新台词只能接收一镜',true);
        targets.forEach(e=>{shots[e.value]={...removed[e.dataset.relink],text:shots[e.value].text,changed:true};});ctx.closeModal();commit();
      };return;
    }
    commit();
  }
  generate.onclick=generateShots;
  const other=document.createElement('button');other.type='button';other.dataset.demo='coffee';other.textContent='咖啡店示例';$('#plan-example').after(other);
  function demo(text){if(idea.value.trim())return;idea.value=text;idea.dispatchEvent(new Event('input',{bubbles:true}));generateShots();}
  $('#plan-example').textContent='账单示例';$('#plan-example').onclick=()=>demo(sample);other.onclick=()=>demo(coffee);
  $('#creation-form').addEventListener('input',refresh);
  select.onchange=()=>{
    const next=styles.find(s=>s.ref===select.value),synced=d.board?.key===fingerprint(d);
    d.styleRef=next?.ref||'';d.styleLabel=next?styleTitle(next):'';d.source='';
    if(synced)d.board.key=fingerprint(d);
    $('#pick-style').textContent=d.styleLabel||'选择风格';host.querySelector('[data-unset]')?.remove();save();draw();
  };
  refresh();
  api.listStyles().then(data=>{
    if(!root.isConnected)return;
    styles=data.styles||[];
    select.innerHTML='<option value="">导演配色</option>'+styles.map((s,i)=>`<option value="${esc(s.ref)}">${esc(/^STYLE-/i.test(styleTitle(s)) ? `配色方案 ${i+1}` : styleTitle(s))}${!s.plate?' · '+esc(s.version||''):''}</option>`).join('');
    select.value=d.styleRef||'';loaded=true;draw();
  }).catch(err=>{if(root.isConnected&&!loaded){select.disabled=true;select.innerHTML='<option>暂用导演配色</option>';draw();}else if(loaded)throw err;});
  return refresh;
}
