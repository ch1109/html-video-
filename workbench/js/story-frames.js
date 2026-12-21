// Visual direction and offline illustration for the storyboard and its timed preview.
import './style-motion.js';

export const styleTitle = s => s?.plate?.name || s?.name || s?.title || ({'STYLE-001':'时序脉冲','STYLE-002':'暗房审片台','STYLE-003':'精密光学'}[s?.ref?.split('@')[0]]) || s?.ref || '导演配色';
const amounts = str => [...str.matchAll(/(?:[¥￥$]\s*)?\d[\d,]*(?:\.\d+)?\s*(?:万元|美元|元|%|倍|秒|人|天|年|次)?/g)].map(m=>m[0].trim());
const phrases = str => str.split(/[，。！？、,;；：:\n]/).map(x=>x.trim()).filter(Boolean);
const match = (s,re) => s.match(re)?.[1]?.trim();
const short = s => [...s].slice(0,16).join('');
export function splitScript(text){
  const result=[];
  for(const paragraph of text.trim().split(/\n+/)){
    const parts=paragraph.replace(/([。！？!?；;]+[”」』’]?|\.(?=\s+[A-Z]))/gu,'$1\n').split('\n');
    for(let raw of parts){
      raw=raw.trim(); if(!raw) continue;
      const beats=raw.split(/(?<=，|,)\s*(?=随后|紧接着|这时|镜头|转眼|下一秒|此时|突然|然而|画面|最后|与此同时)/u);
      for(let beat of beats){
        while([...beat].length>52){
          const head=[...beat].slice(0,44).join('');
          const n=Math.max(...['，','、',' ',':',','].map(c=>head.lastIndexOf(c)))+1;
          const cut=n>=14?n:head.length;
          result.push(beat.slice(0,cut).trim());beat=beat.slice(cut).trim();
        }
        if(beat) result.push(beat);
      }
    }
  }
  return result;
}
const catalog={
  bridge:['桥上流向','沿桥跟拍','双端对照','桥两侧的人物建立关系，箭头沿桥面前进'],
  ledger:['收款凭证','资金路径','金额对照','依次露出付款、到账和差额'],
  shop:['门头亮灯','清晨街景','窗内与窗外','从街道移向发光的咖啡店橱窗'],
  roast:['豆粒微距','烘焙机全景','滚筒与落豆','跟随咖啡豆从滚筒落入接豆盘'],
  brew:['水流特写','手冲台全景','注水与萃取','壶嘴绕圈注水，热气向上散开'],
  people:['迎客近景','推门入店','双人对视','门向里打开，来客走近柜台，双方微笑'],
  sky:['天体特写','轨道全景','光影关系','从光源沿轨迹移动到背光面'],
  nature:['山脊近景','远山层次','水中倒影','前后景错位移动，露出远处的地平线'],
  city:['街角近景','城市全貌','楼群切面','沿街道向前移动，窗灯依次亮起'],
  type:['主词放大','层次排版','双栏拆解','依次呈现主词和补充信息']
};
function classify(str){
  if(/桥|bridge/i.test(str))return 'bridge';
  if(/烘焙机|咖啡豆|磨豆|落豆|roast|beans/i.test(str))return 'roast';
  if(/滤杯|手冲|热水|蒸汽|壶嘴|冲泡|brew|pour/i.test(str))return 'brew';
  if(/推门|进门|店主|相视|顾客|微笑|进店|barista/i.test(str))return 'people';
  if(/咖啡店|街角|橱窗|巷口|门头|咖啡馆|café|coffee shop/i.test(str))return 'shop';
  if(/咖啡|茶杯|coffee/i.test(str))return 'brew';
  if(/金额|账|收款|付款|支付|订单|元|手续费|退款|\$|¥/.test(str))return 'ledger';
  if(/月食|地球|太阳系|行星|星空|星球|天体/.test(str))return 'sky';
  if(/山|河流|湖|海浪|自然|日出|夕阳/.test(str))return 'nature';
  if(/城市|街道|大楼|建筑|都市/.test(str))return 'city';
  return 'type';
}
export function direction(shot,shots,index){
  const text=shot.text,note=(shot.note||'').replace(/(?:去掉|不要|删掉|移除|取消)[^，,。；]*?(?=改成|换成|替换为|[，,。；]|$)/g,'');
  const mode=classify(note),original=classify(text);
  const kind=mode!=='type'?mode:original;
  const phrasesHere=phrases(text),numbers=amounts(note),scriptValues=amounts(text);
  const prefix=shots.slice(Math.max(0,index-4),index+1).filter(x=>classify(x.text)==='ledger').flatMap(x=>amounts(x.text));
  const pair=numbers.length>=2?numbers:scriptValues.length>=2?scriptValues:prefix;
  const quoted=match(note,/[「“‘《](.{1,30}?)[”」’》]/);
  const focus=shot.focus?.trim()||quoted||match(note,/(?:突出|强调|放大|重点是|聚焦)(?:少了|差额)?\s*([^，。！？,；]{1,16})/)||numbers.at(-1)||scriptValues[0]||short(phrasesHere[0]||text);
  const compare=/对比|对照|并排|左右|差额|少[了掉]|左[侧边].+右[侧边]/.test(note||text);
  let layout=compare?2:/特写|放大|强调|突出|拉近/.test(note)?0:/全景|拉远|环境/.test(note)?1:({bridge:1,shop:1,people:2,roast:0,brew:1,ledger:pair.length===2?1:0,sky:1,nature:1,city:1,type:index===0?0:phrasesHere.length>1?2:1})[kind];
  const a=pair[0]||'',b=pair[1]||'';
  const unit=v=>v.replace(/[\d.,\s]/g,'');
  const value=v=>Number(v.replace(/[^0-9.]/g,''));
  const gap=a&&b&&unit(a)===unit(b)&&/元|¥|￥|\$/.test(a)&&/差额|少|相差|差价|实际|到账|对比|对照/.test(text+note)?Math.abs(value(a)-value(b)):0;
  const diff=(pair.length>=3 && /相差|少|差额|差价/.test(text+note)?pair[2]:'')||(gap?(/^[¥￥$]/.test(a)?a[0]+Number(gap.toFixed(2)):Number(gap.toFixed(2))+(unit(a)||'元')):'');
  const left=match(note+'，'+text,/左[侧边面]?(?:是|为|放|写|站着)?\s*([^，,。；\s]{1,8})/)||'客户';
  const right=match(note+'，'+text,/右[侧边面]?(?:是|为|放|写|站着)?\s*([^，,。；\s]{1,8})/)||'商家';
  const titles=catalog[kind];
  const detail=kind==='bridge'?left+' → '+right:kind==='ledger'&&b?a+' → '+b+(diff?' · 相差 '+diff:''):focus;
  return {kind,layout,titles,focus,a,b,diff,left,right,detail,action:kind==='ledger'&&!b?'放大凭证上的关键金额，停留一拍':titles[3],note,text,phrasesHere};
}

const tones={
  paper:['#f0e5cf','#1c3436','#b43c28','#edb55b','#4a7473'],
  dusk:['#112738','#fff1d3','#f16443','#ffc371','#397171'],
  ink:['#e3e4d9','#182e2c','#ad3025','#d3b679','#79988d'],
  cafe:['#362436','#ffefd2','#ee7351','#ffc275','#437775'],
  clean:['#f5f4ef','#182633','#d4422d','#e8bf63','#35776e']
};
export function renderFrame(canvas,scene,variant,style,aspect,progress=.78,quality=1){
  const [rw,rh]=(aspect||'9:16').split(':').map(Number),w=720,h=w*rh/rw;
  const target=Math.round(w*quality);
  if(canvas.width!==target||canvas.height!==Math.round(h*quality)){canvas.width=target;canvas.height=Math.round(h*quality);}
  const ctx=canvas.getContext('2d');ctx.setTransform(quality,0,0,quality,0,0);
  const {kind,text,note,a,b,diff,focus,left,right,phrasesHere}=scene;
  const p=progress,z=variant===0?1.18:variant===1?.88:1;
  const title=styleTitle(style),coffee=['shop','roast','brew','people'].includes(kind);
  const palette=/水墨|山水|国潮/.test(title)?tones.ink:/极简|瑞士|简约/.test(title)?tones.clean:/暗房|光学|科技|夜|赛博/.test(title)?tones.dusk:coffee?tones.cafe:tones.paper;
  let [bg,ink,red,gold,teal]=palette;
  const color=x=>typeof x==='string' && /^#[0-9a-f]{6}$/i.test(x);
  const lum=x=>[.299,.587,.114].reduce((s,f,i)=>s+f*parseInt(x.slice(1+i*2,3+i*2),16),0);
  if(style?.palette){const pal=style.palette;const vals=Object.values(pal).filter(color);const ground=pal.ground||pal.obsidian;if(color(ground))bg=ground;
    ink=vals.find(c=>Math.abs(lum(c)-lum(bg))>135)||(lum(bg)>139?'#172525':'#fff6e5');
    red=vals.find(c=>Math.abs(lum(c)-lum(bg))>63 && Math.abs(lum(c)-lum(ink))>49)||red;
  }
  if(/红色|朱红/.test(note))red='#dd3426';if(/蓝色/.test(note))red='#266cc4';
  const dark=lum(bg)<135, night='#142437',cream='#fff0cf',rust='#be5436',brown='#4a2621';
  const rect=(x,y,w,h,c,r=0)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=c;ctx.fill()};
  const oval=(x,y,rx,ry,c,angle=0)=>{ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,0,Math.PI*2);ctx.fillStyle=c;ctx.fill()};
  const dot=(x,y,r,c)=>oval(x,y,r,r,c);
  const path=(d,c,stroke=0)=>{const line=new Path2D(d);if(stroke){ctx.lineWidth=stroke;ctx.strokeStyle=c;ctx.stroke(line)}else{ctx.fillStyle=c;ctx.fill(line)}};
  const line=(x,y,X,Y,c,n=2)=>path('M'+x+' '+y+'L'+X+' '+Y,c,n);
  const label=(s,x,y,size,c=ink,width=620,weight=700,align='center')=>{ctx.fillStyle=c;ctx.font=weight+' '+size+'px '+(/水墨|复古|杂志/.test(title)?'serif':'sans-serif');ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(s||'',x,y,width)};
  const gradient=(top,bottom,y1,y2)=>{const g=ctx.createLinearGradient(0,y1,0,y2);g.addColorStop(0,top);g.addColorStop(1,bottom);return g;};
  const group=(x,y,scale,angle,fn)=>{ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.rotate(angle);fn();ctx.restore()};
  const fade=(alpha,fn)=>{ctx.save();ctx.globalAlpha*=alpha;fn();ctx.restore()};
  const glow=(x,y,r,c)=>{const g=ctx.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,c);g.addColorStop(1,c+'00');dot(x,y,r,g)};
  ctx.lineCap='round';ctx.lineJoin='round';rect(0,0,w,h,bg);
  const tall=h>850,wide=h<600;
  if(style?.plate && kind==='type'){
    const info=style.plate;
    if(!canvas.art||canvas.art.ref!==style.ref||canvas.art.width!==target){const layer=document.createElement('canvas');layer.width=target;layer.height=canvas.height;canvas.art={ref:style.ref,width:target,layer,draw:createStylePlate(layer,info.index,style.palette)}}
    const art=canvas.art;art.draw(Math.min(.96,.26+p*.61),{value:focus.slice(0,10),title:focus,kicker:info.english?.toUpperCase()||'',headline:short(text),tag:info.group,badge:'✦'},!tall);
    ctx.save();ctx.translate(360,h/2);ctx.scale(z,z);ctx.drawImage(art.layer,-360,-h/2,w,h);ctx.restore();
    if(variant!==2)return;
  }
  const scale=Math.min(1,h/660);
  ctx.save();ctx.translate(360,h*.5);ctx.scale(scale,scale);
  const margin=360/scale,edge=h/scale/2;
  function person(x,y,size,side,apron=false){
    group(x,y,size,0,()=>{ctx.scale(side,1);const skin='#e5a372';
      if(!apron){oval(-35,-43,40,54,night);dot(-56,-83,18,night)}
      path('M-54 100Q-63 12 -23 7L16 6Q42 16 51 100Z',apron?cream:rust);rect(-13,-12,26,32,skin,7);
      if(apron){rect(-29,28,57,70,teal,7);line(-25,10,-21,44,teal,8);line(24,10,19,44,teal,8);rect(-16,51,30,21,'#295052',3)}
      oval(0,-38,39,45,skin);dot(36,-36,6,skin);dot(-29,-33,9,skin);
      path('M-38 -30Q-58 -93 -6 -94Q34 -100 43 -61Q12 -52 -4 -68L-24 -39Z',night);
      if(apron){path('M-43 -72Q-41 -113 0 -112Q37 -112 40 -73Z',teal);rect(-45,-80,89,14,'#245152',6)}
      path('M10 -43 Q16 -50 21 -43',night,4);path('M14 -21 Q22 -14 29 -24',brown,3);oval(6,-29,7,4,'#d68664');
    });
  }
  function bean(x,y,k,angle){group(x,y,k,angle,()=>{oval(0,0,14,21,'#321d20');oval(-1,-2,12,19,'#8f482e');path('M-2 -19 C11 -6 -11 4 2 17',brown,4);path('M-7 -13Q-14 -4 -8 5','#d98747',2)})}
  function lamp(x,y,k){group(x,y,k,0,()=>{line(0,-180,0,-25,night,4);glow(0,20,96,gold);dot(0,7,15,cream);path('M-43 0 L-19 -32L19 -32L43 0Z',teal);rect(-44,-4,88,6,night,3)})}
  function store(x,y,k){group(x,y,k,0,()=>{rect(-230,-155,460,340,'#73362d');rect(-219,-126,438,300,'#213536');rect(-193,-54,222,183,gradient('#cb672e',gold,-55,142));rect(57,-56,134,228,brown);rect(69,-44,110,154,gold);
    for(let j=0;j<3;j++){line(-192+j*72,-49,-192+j*72,128,brown,7);line(-221,-46,-200,139,'#304443',7)}
    rect(-209,79,252,13,'#502e28');rect(-237,-139,474,77,'#183538',5);label('C A F É',0,-101,41,cream,300);rect(-240,-66,480,14,rust);for(let j=0;j<12;j++){const a=-240+40*j;rect(a,-56,40,24,j%2?cream:rust,6)}
    for(let j=0;j<5;j++){rect(-178+j*37,61-(j%2)*7,23,19+(j%2)*7,teal,4)}dot(158,131,5,gold);rect(-244,169,487,10,'#30252b');
    glow(-100,19,115,'#ffbc54');dot(-100,12,13,cream);path('M-129 7L-111 -12L-89 -12L-71 7Z',teal);
  })}
  function receipt(x,y,k,angle,amount,tag){group(x,y,k,angle,()=>{rect(-127,-159,275,349,'#121b2825',9);rect(-139,-177,278,353,'#fff8e7',6);for(let j=-127;j<133;j+=23)dot(j,175,6,bg);label(tag,0,-130,23,'#415051',195);line(-108,-91,108,-91,'#a29b8a');label(amount,0,-23,67,night,238,850);ctx.setLineDash([6,8]);line(-112,35,112,35,'#928772');ctx.setLineDash([]);for(let i=0;i<22;i++)rect(-101+i*9,77,2+i%4,45,night);label('P A I D',0,144,15,teal,131)})}
  const pan=(p-.5)*32;
  if(kind==='shop'){
    rect(-margin,-edge,2*margin,2*edge,gradient(night,'#ce7862',-edge,160));dot(174,-226,47,gold);
    for(let k=-6;k<=6;k++){const x=113*k;const yy=-147-Math.abs(k*53%165);rect(x+pan*.15,yy,117,529,night);for(let n=0;n<9;n++)rect(x+13+n%3*31,yy+25+Math.floor(n/3)*41,16,22,(n+k)%4===1?gold:'#293648')}
    rect(-margin,144,2*margin,edge,gradient('#403844',night,130,edge));
    for(let i=0;i<32;i++)fade(.34,()=>rect(-214+(i*47)%385,164+i*7,40+(i*19)%80,3,gold));
    store(variant===2?-150:pan,variant===0?55:6,(variant===2?.78:z*1.12)+p*.052);if(variant===2)person(192,120,1.55,-1);glow(-126,40,50+p*112,'#fdac4855'.slice(0,7));
  }else if(kind==='roast'){
    rect(-margin,-edge,2*margin,edge*2,gradient('#182933','#623227',-edge,220));
    group(variant===2?-112:0,variant===0?-72:0,z,0,()=>{rect(-205,-253,410,295,'#703b2a',28);for(const r of [167,145,126,113])dot(0,-126,r,({167:'#1c2227',145:'#ac6438',126:'#e0a757',113:'#2c1b1b'})[r]);
      for(let i=0;i<28;i++)bean(Math.sin(i*7+p*4)*82,-106+(i*37%70),.65,i+p*4);
      for(let i=0;i<8;i++){const t=i*Math.PI/4;dot(Math.cos(t)*137,-126+Math.sin(t)*137,6,cream)}
      path('M-100 -49H100L69 47H-69Z',teal);rect(-67,34,134,21,night);oval(0,201,235,54,'#c67947');oval(0,192,223,47,night);
      for(let j=0;j<50;j++)bean((j*67%386)-192,176+(j*27%31),.7,j);
      for(let j=0;j<15;j++){const f=(j*.381+p*2.1)%1;bean((j*33%91)-46+Math.sin(j)*42*f,52+133*f*f,.78+j%3*.11,p*7+j)}
    });if(variant===2)bean(191,21,5.7,p-.8);
  }else if(kind==='brew'){
    rect(-margin,-edge,margin*2,edge*2,gradient('#15353a','#306264',-edge,255));
    rect(-margin,180,2*margin,edge,'#9d5539');oval(0,203,250,35,'#582f29');
    group(variant===2?-90:0,variant===0?50:0,z,0,()=>{
      path('M-81 30 L-114 164 Q-120 190 -84 191 H84 Q120 190 114 164 L81 30 Z',cream,7);path('M-99 110Q-18 96 99 110L110 172H-110Z',brown);path('M99 68 C183 45 179 154 112 140',cream,12);
      rect(-130,19,260,15,gold,6);path('M-137 -106 H137L45 20H-45Z','#f8e2b9');for(let i=-4;i<=4;i++)line(i*30,-99,i*10,10,'#cc8253',3);oval(0,-106,135,27,'#ffedc9');oval(0,-104,108,17,brown);
      for(let j=0;j<3;j++)fade(.36,()=>path('M'+(-48+j*46)+' -123 q-38 -30 '+Math.round(9+22*Math.sin(p*6+j))+' -69 t-8 -68',cream,5));
      const stream=32*Math.sin(p*6);path('M'+stream+' -204 Q'+stream+' -166 9 -106',cream,5);group(stream,-214,.92,.25,()=>{path('M0 14 Q68 12 103 -68L153 -54',gold,16);rect(102,-133,163,126,'#15262a',32);rect(123,-148,124,17,gold,6);path('M243 -121C323 -180 333 -15 251 -23',gold,12)});
      dot(0,40+(p*240)%62,6,'#71391f');
    });if(variant===2){oval(217,56,81,40,cream);rect(136,-18,162,76,cream);oval(217,-18,81,22,'#472824')}
  }else if(kind==='people'){
    rect(-margin,-edge,margin*2,edge*2,gradient('#543430','#d18454',-edge,180));rect(-310,-254,288,460,night,8);rect(-297,-238,260,430,'#9aaba5');rect(-291,-238,185-140*p,434,teal);rect(-283,-225,169-140*p,265,'#ffd585');
    for(let i=0;i<6;i++)rect(41+46*i,-130,34,58,i%2?cream:teal,5);rect(27,-73,318,15,brown);lamp(112,-190,.85);person(-211+p*78,63,z*(variant===2?1.6:1.2),1);person(170,41,z*1.47,-1,true);rect(10,139,margin,117,brown);rect(-4,120,margin+10,24,gold);rect(37,85,66,35,cream,9);oval(70,86,34,7,'#673327');
  }else if(kind==='bridge'){
    const flip=/从右到左|向左|左箭头/.test(note)?-1:1;
    dot(0,-136,106,gold);for(let i=0;i<7;i++)fade(.38,()=>path('M-520 '+(130+i*24)+' q55 -14 112 0 t112 0 t112 0 t112 0 t112 0 t112 0 t112 0 t112 0 t112 0',teal,6));
    group(0,0,variant===0?1.07:variant===1?.94:1,0,()=>{path('M-332 165V43H332V165H281 Q0 -25 -281 165Z',ink);for(const x of [-141,141]){rect(x-7,-137,14,195,teal);dot(x,-139,10,teal)}
      path('M-320 41Q-180 8 -141 -136Q0 65 141 -136Q195 5 320 41',teal,5);for(let n=-4;n<=4;n++)line(n*30,-34-n*n*4.6,n*30,40,teal,3);
      person(-246,-44,.88,1);person(246,-44,.88,-1,true);label(left,-239,-172,32,ink,195);label(right,239,-172,32,ink,195);
      const end=flip*(Math.min(1,.38+p)*290-145),yy=variant===2?-68:-9;
      line(-flip*145,yy,end,yy,'#e02e23',12);line(end,yy,end-26*flip,yy-21,'#e02e23',12);line(end,yy,end-26*flip,yy+21,'#e02e23',12);
    });
  }else if(kind==='ledger'){
    fade(.13,()=>{for(let y=-edge;y<=edge;y+=38)line(-margin,y,margin,y,ink,1);for(let x=-margin;x<=margin;x+=38)line(x,-edge,x,edge,ink,1)});
    if(variant===0){receipt(0,10,1.32+.16*p,-.058+p*.035,focus,'交易凭证');}
    if(variant===1){
      const stages=[a||focus,b,diff].filter(Boolean);line(-218,-160,-218,152,teal,6);
      stages.forEach((v,i)=>{if(p<i*.25)return;const y=-158+i*151;dot(-218,y,17,i===2?red:teal);label(['付款','到账','差额'][i],-122,y,31,ink,111);label(v,99,y,61,i===2?red:ink,290)});
      if(stages.length===1)receipt(40,98,.75,.08,focus,'交易凭证');
    }
    if(variant===2){receipt(-163,-47,.99,-.06,a||focus,'付款');if(p>.22)receipt(163,-47,.99,.06,b||'待核对','到账');
      if(p>.46)path('M-162 150V176H162V150',red,5);if(p>.46)dot(0,175,9,red);if(p>.46)label(diff?'相差 '+diff:'核对金额',0,239,64,red,564,850);
    }
  }else if(kind==='sky'){
    rect(-margin,-edge,2*margin,2*edge,night);for(let i=1;i<119;i++)dot(Math.sin(i*33)*margin,Math.cos(i*41)*edge,i%3*.6,cream);
    glow(-244,0,214,gold);dot(-244,0,80,gold);dot(31,0,80,teal);dot(53,0,64,'#142437b3');dot(220,(p-.5)*120,31,cream);
  }else if(kind==='nature'||kind==='city'){
    dot(137,-135,85,red);
    for(let j=0;j<3;j++)fade(.36+.24*j,()=>{for(let i=-6;i<=6;i++){const x=i*96+pan*j;const y=-60+85*j+Math.sin(i*72+j)*94;if(kind==='city'){rect(x,y,98,420,teal);for(let k=0;k<6;k++)rect(x+17+(k%2)*42,y+18+34*Math.floor(k/2),22,15,gold)}else path('M'+(x-215)+' 286L'+x+' '+y+'L'+(x+210)+' 286Z',teal)}});
  }else{
    rect(-margin,-edge,2*margin,2*edge,bg);fade(.13,()=>dot(120,-62,241,red));
    if(variant===2){line(0,-166,0,166,red,5);label(phrasesHere[0]||focus,-170,0,51,ink,281);label(phrasesHere[1]||focus,170,0,56,ink,280)}
    else{label(focus,0,-55,variant===0?111:72,ink,635,850);rect(-85,29,170,7,red);label(phrasesHere[1]||short(text),0,104,34,ink,585,450)}
  }
  ctx.restore();
  if(tall){
    const onDark=['shop','roast','brew','people','sky'].includes(kind)||dark;
    const fg=onDark?cream:ink;
    label(kind==='bridge'?'资金流向':kind==='ledger'&&b?'资金核对':short(phrasesHere[0]||text),360,151,44,fg,592);
    line(299,217,421,217,onDark?gold:red,5);
    if(phrasesHere.length>1||kind==='bridge')label(kind==='bridge'?focus:short(phrasesHere.at(-1)||text),360,h-146,42,fg,594);
  }
}
