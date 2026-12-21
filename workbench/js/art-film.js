/** 定帧可重现。浏览器选稿、导演预演与本地离线绘制共用，不依赖外部图片。 */
export function drawArt(canvas, shot, frame, fps, route) {
  if(route==="cinema") return globalThis.paintCinema(canvas,shot,frame,fps);
  const g = canvas.getContext("2d"), W = canvas.width, H = canvas.height;
  const scale = Math.min(W,H) / 600, w = W / scale, h = H / scale;
  const wide = w > 770, tall = h > 820;
  const { sin, cos, PI, min, max, abs, pow } = Math, tau = PI * 2;
  const clamp = x => max(0, min(1,x)), ease = x => 1 - (1-clamp(x))**4;
  const p = clamp((frame - shot.startFrame) / max(1,shot.endFrameExclusive - shot.startFrame - 1));
  // 使用绝对帧计算同一物体的连续姿态，任意跳播、逐镜缓存与全片导出得到相同的边界。
  const own = {index:shot.index,start:shot.startFrame,end:shot.endFrameExclusive,...shot.direction};
  const seam = [shot.entry,shot.exit].find(e=>e && frame>=e.cut-e.half && frame<e.cut+e.half);
  const u = seam ? (frame-seam.cut+seam.half)/(2*seam.half-1) : 0;
  const blend = u*u*(3-2*u);
  const mix = (a,b) => a+(b-a)*blend;
  function pose(s,n) {
    const fraction=clamp((n-s.start)/max(1,s.end-s.start-1));
    const travel=.5-.5*cos(PI*fraction), i=s.index-1, sign=i%2?-1:1;
    const dt=max(0,(n-s.landing)/fps), beat=1-Math.exp(-9*dt)*cos(11*dt);
    const offset=sign*(.13*travel+.24*beat);
    let layout=[[0,0,1]];
    if(s.blocking==="pair"){
      const d=105+40*beat;
      layout=[[-d,-35,.51],[d,35,.51]];
    }else if(s.blocking==="join"){
      const d=180-63*beat;
      layout=[[-d,d*.54,.48],[d,d*.54,.48],[0,-d,.48]];
    }
    return {layout,travel,beat,index:i,phase:i*2.4+offset, iris:46+24*travel+56*beat,
      scan:sign*(115-100*travel-78*beat),fold:i*2.4+sign*(travel*.5+beat*.37),
      split:s.blocking==="split"?19*beat:0, pair:s.blocking==="pair"?beat:0,
      join:s.blocking==="join"?1-beat:0, slope:(travel*60+beat*9)*.34*sign,
      paper:s.motif==="paper"?1:0, chain:s.motif==="chain"?1:0, trace:s.motif==="trace"?1:0};
  }
  const a=seam?pose(seam.from,min(frame,seam.cut-1)):pose(own,frame);
  const b=seam?pose(seam.to,max(frame,seam.cut)):a;
  const val=k=>mix(a[k],b[k]);
  const move=val("travel"),turn=val("beat"),idx=val("index"),angle=val("phase");
  const code = String(shot.index).padStart(2,"0");
  const hero = shot.direction.focus, lead = shot.direction.lead;
  const shade = (a,b,stops) => {
    const gr = g.createLinearGradient(...a, ...b);
    stops.forEach((s,i) => gr.addColorStop(i/(stops.length-1),s)); return gr;
  };
  const halo = (x,y,r,stops) => {
    const gr = g.createRadialGradient(x,y,0,x,y,r);
    stops.forEach((s,i)=>gr.addColorStop(i/(stops.length-1),s));return gr;
  };
  const fill = (color,x=0,y=0,b=w,d=h) => {g.fillStyle=color;g.fillRect(x,y,b,d);};
  const disc = (x,y,r,color) => {g.beginPath();g.arc(x,y,r,0,tau);g.fillStyle=color;g.fill();};
  const ring = (r,color,width=1,a=0,b=tau) => {
    g.beginPath();g.arc(0,0,r,a,b);g.strokeStyle=color;g.lineWidth=width;g.stroke();
  };
  const line = (x,y,u,v,color,width=1) => {
    g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
  };
  const poly = (points,color) => {
    g.beginPath();points.forEach(([x,y],i) => i ? g.lineTo(x,y) : g.moveTo(x,y));
    g.closePath(); g.fillStyle=color;g.fill();
  };
  const label = (str,x,y,size,color,font,align="left",limit=w) => {
    g.font = font.replace("@", size+"px"); g.fillStyle=color; g.textAlign=align;
    g.fillText(str,x,y,limit);
  };
  const serif = '700 @ "Songti SC","STSong","Noto Serif CJK SC",serif';
  const sans = '800 @ "PingFang SC",sans-serif', mono = '500 @ Menlo,monospace';
  g.save();g.setTransform(scale,0,0,scale,0,0);
  const cx = wide ? w*.694 : w*.5, cy = tall ? h*.552 : wide ? h*.48 : h*.575;
  const radius = tall ? 254 : wide ? 228 : 167;
  const split=val("split");
  // 同一枚光圈分出第二个视点，或由多件物体合拢到一个焦点。
  function compose(draw) {
    for(let j=0;j<max(a.layout.length,b.layout.length);j++){
      const left=a.layout[j]||[0,0,0],right=b.layout[j]||[0,0,0];
      const [dx,dy,z]=left.map((v,i)=>mix(v,right[i]));
      if(z<.004)continue;
      for(const side of split>.01?[-1,1]:[0]){
        g.save();g.translate(cx,cy);g.scale(radius/250,radius/250);
        if(side) {
          g.beginPath();g.rect(side<0?-350:0,-360,350,720);g.clip();
          g.translate(side*split*.15,side*split);
        }
        g.translate(dx,dy);g.scale(z,z);draw(j);g.restore();
      }
    }
  }
  let ink, accent;
  if (route === "optics") {
    ink="#fff1cd"; accent="#f27b59";
    fill(halo(cx,cy,radius*1.8,["#494330","#142429","#061317","#020c0f"]));
    // 扫描线换成纸面的核对线，纸张与光学件有各自的景深和投影。
    const paper=val("paper"), trace=val("trace"), chain=val("chain");
    if(paper>.001){
      g.save();g.translate(cx,cy);g.scale(radius/250,radius/250);
      g.translate(0,(1-paper)*330);g.rotate(-.12+move*.11);g.globalAlpha=paper;
      for(let j=2;j>=0;j--){
        g.save();g.rotate(j*.084);
        g.shadowColor="#03030499";g.shadowBlur=scale*18;g.shadowOffsetY=scale*14;
        fill(shade([-160,-186],[170,210],["#dbc69a","#fff3ce","#c5ab78"]),-162,-202,324,404);
        g.restore();
      }
      g.strokeStyle="#926a3f";g.lineWidth=.9;g.strokeRect(-148,-188,296,376);
      for(let i=0;i<16;i++){
        const y=-110+i*15;
        line(-121,y,i%4===3?28+i*2:120,y,"#65462999",i%4===0?3:1.5);
      }
      for(let i=0;i<3;i++)line(-58,-157+i*5,58,-157+i*5,"#453727",3);
      g.save();g.translate(83,134);g.rotate(-.17);
      ring(33,"#a53523bc",3);ring(27,"#a53523a1",1);
      for(let i=0;i<10;i++){line(0,12,0,24,"#a5352399",2);g.rotate(tau/10);}
      g.restore();
      line(-124,-12,124,-12,"#e24024",3);
      g.restore();
    }
    if(trace>.001){
      g.save();g.translate(cx,cy);g.scale(radius/250,radius/250);g.globalAlpha=trace;
      for(let i=0;i<3;i++){
        const x=(i-1)*167,y=i===1?-64:53;
        g.save();g.translate(x,y);g.rotate((i-1)*.21);
        g.shadowColor="#000a";g.shadowBlur=10*scale;
        fill(shade([-51,-66],[58,80],["#fff1c9","#bea980"]),-59,-78,118,156);
        g.shadowColor="transparent";
        for(let k=0;k<7;k++)line(-41,-28+k*12,k%3===2?11:40,-28+k*12,"#5f4935",1.5);
        g.restore();
        const grow=clamp(move*3.4+turn*.5-i);
        if(i)line(x-167,i===1?53:-64,x-167+167*grow,(i===1?53:-64)+(i===1?-117:117)*grow,"#eb3516",4);
        disc(x,y,9,"#970f05");disc(x-2,y-3,4,"#ff8350");
      }
      g.restore();
    }
    compose((j)=>{
      const zoom = (1 + .045*move + .026*turn)*(1-.57*paper-.74*trace);
      g.translate(paper*(-76+144*move),paper*22+trace*(169-46*turn));
      g.scale(zoom,zoom);
      const metal = shade([-200,-130],[160,210],["#281a11","#f8ddad","#97633a","#ffecc7","#5d4026","#261f1c","#e9ac62"]);
      g.save();g.globalAlpha=1-chain;disc(0,0,247,"#070e13");g.restore();ring(245,metal,6);ring(234,"#c39d68",1.2);
      g.save(); g.rotate(angle);
      for (let i=0;i<180;i++) {
        line(0,-231,0,i%15===0?-204:i%5===0?-212:-222,i%5?"#b094686f":"#fff0c9",i%15===0?2:1);
        g.rotate(tau/180);
      }
      for(let j=0;j<12;j++) {
        ring(198,j%3 ? "#866339":"#f8deb1",j%3 ? 1.6:4,j*tau/12+.02,(j+1)*tau/12-.02);
      }
      g.restore();
      if(chain>.001){
        ring(214,metal,18);
        ring(185,"#d75421",6);
        g.globalAlpha=1-chain;
      }
      disc(0,0,190,metal);
      g.save();g.beginPath();g.arc(0,0,187,0,tau);g.clip();
      const aperture = val("iris");
      for(let i=0;i<12;i++){
        const a = i*tau/12 + angle;
        g.save();g.rotate(a);
        const points = [[aperture,0],[aperture*cos(tau/12),aperture*sin(tau/12)],[120,206],[234,138]];
        poly(points,shade([60,0],[112,159],["#121414","#475459","#141f26","#8a8675"]));
        line(aperture,0,234,138,"#f3c88d9e",1.5);
        g.restore();
      }
      disc(0,0,aperture,halo(-40,-46,aperture*1.6,["#54737a","#0d242c","#040d12","#843924"]));
      ring(aperture,"#deac69",1.5);
      for(let i=0;i<22;i++)ring(max(2,aperture-i*1.7),"#b0e8ed14",.8,3.55,5);
      g.restore();
      disc(0,0,188,shade([-135,-85],[160,115],["#b5fdff40","#56818b03","#00000044","#ffeda32e"]));
      ring(180,"#fff4ce99",2,3.85,4.6);ring(174,"#ffffff55",1,3.78,4.64);
      const scan = val("scan");
      g.globalCompositeOperation="lighter";
      fill(shade([0,scan-28],[0,scan+28],["#fd310000","#f725115a","#fd310000"]),-286,scan-28,572,56);
      line(-283,scan,283,scan,"#ff4721",3);line(-240,scan,240,scan,"#ffd5be",.9);
      disc(0,scan,56,halo(0,scan,56,["#ffcc7d","#e42a1577","#ee130000"]));
    });
  } else if (route === "ridge") {
    ink="#183029";accent="#a8371c";
    fill(shade([0,0],[0,h],["#e9debf","#f9edd3","#d0c49c"]));
    const sx = wide ? w*.73 : w*(.68+.08*sin(angle)), sy=h*(wide?.32:.39);
    const sun = wide?86:tall?99:66;
    const offset = x => {
      const u=x/w-.56;
      return (u>0?1:-1)*split + cos(4*PI*u)*h*.055*val("pair")+abs(u)*h*.19*val("join");
    };
    disc(sx,sy+18*(1-turn),sun,shade([0,sy-sun],[0,sy+sun],["#b9321f","#f36e37","#de9157"]));
    const hash = x => { const k=sin(x*145.763)*8372.3; return k-Math.floor(k); };
    const noise = x => {const n=Math.floor(x);return hash(n)*(n+1-x)+hash(n+1)*(x-n);};
    const layers=["#c4b997","#a4a88c","#7a9482","#4b786e","#1e534f","#0d3b3b","#082a2c"];
    for (let j=0;j<7;j++){
      const y0 = h*(.53+j*.063);
      const ridge = x => {
        const u = (x+j*j*70 + val("slope")*(j+1)+idx*66)/w;
        const n = 100*j+u;
        const valleys = (noise(n*4)*.45 + noise(n*12)*.29+noise(n*38)*.15+noise(n*103)*.067+noise(n*250)*.038);
        return y0 + offset(x) - h*(.082*cos(u*5.8+j*.68)+.32*(valleys-.35)) + (wide || tall ? h*.19*clamp(1-x/(w*.62)) : 0);
      };
      g.beginPath();g.moveTo(-5,h);
      for (let x=-5;x<w+6;x+=1.5)g.lineTo(x,ridge(x));
      g.lineTo(w+5,h);g.closePath();
      g.shadowBlur=7*scale;g.shadowOffsetY=-3*scale;g.shadowColor="#47351142";
      g.fillStyle=shade([0,y0-h*.12],[0,y0+h*.11],[layers[j], j<5?"#eee3c5":layers[j]]);
      g.fill();g.shadowColor="transparent";
      g.strokeStyle="#fff3d092";g.lineWidth=1.3;g.stroke();
      if (j>=3) for(let k=0;k<210;k++){
        const x=(k/210)*w, y=ridge(x), size=(j-2)*(1+hash(k+j*23)*5);
        poly([[x-2.5,y+2],[x,y-size],[x+2.5,y+2]],layers[j]);
      }
    }
    for(let i=0;i<5;i++){
      const x=sx-sun*1.36-i*18+move*63,y=sy+15+sin(i*4)*14;
      const dy=5*sin(p*11+i);
      line(x-7,y-dy,x,y,"#322925",1.6);line(x,y,x+6,y-dy*.72,"#322925",1.4);
    }
  } else {
    ink="#f6f3eb";accent="#b6faff";
    fill(shade([0,0],[w*.6,h],["#041047","#1030b6","#293cff","#101e83"]));
    compose(()=>{
      const R=250/260, phase=val("fold");
      g.scale(R,R);g.rotate(-.32);
      // 扭转折扇的每一片先投影到相机平面，再按深度从远到近绘制。
      const blades = [];
      for(let i=0;i<100;i++) {
        const a=tau*i/100+phase, twist=1.5*a+phase;
        const project=(b,r,z) => {
          const x=r*cos(b), y=r*sin(b);
          return [x,y*.78-z*.625,y*.625+z*.78];
        };
        const corner=(b,s)=>project(b,166+s*99*cos(1.5*b+phase),s*99*sin(1.5*b+phase));
        const v=[corner(a,-1),corner(a,1),corner(a+.047,1),corner(a+.047,-1)];
        blades.push({v,z:v.reduce((n,x)=>n+x[2],0),light:cos(twist-.6)*.42+.55});
      }
      blades.sort((a,b)=>a.z-b.z);
      for(const {v,light} of blades){
        const lightness = Math.round(52+light*46);
        poly(v,shade(v[0].slice(0,2),v[1].slice(0,2),["#3c56da",`hsl(183 85% ${lightness}%)`,"#fbf5e9"]));
        line(...v[0].slice(0,2),...v[1].slice(0,2),"#fffdf2ab",1);
      }
    });
  }
  // 统一纸面颗粒。复用小块离屏纹理，不在帧间产生闪烁。
  if (!drawArt.paper) {
    const c=document.createElement("canvas");c.width=c.height=192;
    const q=c.getContext("2d"), pixels=q.createImageData(192,192);
    let s=1;
    for(let i=0;i<pixels.data.length;i+=4){
      s=(Math.imul(s,1664525)+1013904223)>>>0;
      pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=s>>>31?255:0;
      pixels.data[i+3]=(s>>>24)%26;
    }
    q.putImageData(pixels,0,0);drawArt.paper=c;
  }
  fill(g.createPattern(drawArt.paper,"repeat"));
  const left = wide ? 52 : 40, block = wide ? w*.38 : w-80;
  const ty = wide ? 248 : tall ? h*.193 : 123;
  const pen=route==="ridge"?serif:sans;
  const titleSize = min(wide ? 86 : tall ? 92 : 55, block / max(1,Array.from(hero).length));
  g.save();
  if(seam) g.globalAlpha=clamp(abs(blend-.5)*3);
  label(code,left,wide?77:66,27,ink,mono);
  line(left+52,wide?68:57,left+100+move*40,wide?68:57,accent,2);
  if (lead) label(lead,left+155,wide?76:65,21,ink,pen,"left",block-155);
  const entrance = 16*(1-ease(p*4));
  if (route==="ridge" && tall && Array.from(hero).length<=6 && !/[a-zA-Z0-9]/.test(hero)) {
    // 短题签改为直排，给右侧的日轮让出留白。
    const chars=Array.from(hero), size=min(70,(h*.32)/chars.length);
    chars.forEach((ch,i)=>label(ch,left+10,ty-36+i*size*1.12+entrance,size,ink,pen));
    fill("#a73621",left+size+22,ty-36-size*.79,12,26);
  } else label(hero,left,ty+entrance,titleSize,ink,pen,"left",block);
  g.restore();
  const spoken = shot.lines.find(l => frame>=l.startFrame && frame<l.endFrameExclusive);
  if (spoken && spoken.text !== hero) {
    fill(shade([0,h-(tall?202:125)],[0,h],["#030d1600","#030d1699","#030d16aa"]),0,h-(tall?202:125),w,tall?202:125);
    const text = Array.from(spoken.text);
    const rows = text.length>22 ? [text.slice(0,Math.ceil(text.length/2)),text.slice(Math.ceil(text.length/2))] : [text];
    rows.forEach((r,i)=>label(r.join(""),w*.5,h-(tall?106:55)-(rows.length-1-i)*34,26,"#fff8e5",sans,"center",w-66));
  }
  g.restore();
}

/** 输出横向三联图。横版镜头改为纵排，避免缩得太小。 */
export function artSheet(draw, shot, frame, fps, size, routes) {
  const [w,h]=size, horizontal=w<=h;
  const sheet=document.createElement("canvas");
  const stage=document.createElement("canvas");
  stage.width=w; stage.height=h;
  sheet.width=horizontal ? 3*w+48 : w+24;
  sheet.height=horizontal ? h+66 : 3*(h+48)+12;
  const g=sheet.getContext("2d");
  g.fillStyle="#101318";g.fillRect(0,0,sheet.width,sheet.height);
  g.fillStyle="#f2eee0";g.font='500 18px "PingFang SC",sans-serif';
  Object.keys(routes).forEach((k,i)=>{
    const x=12+(horizontal?i*(w+12):0), y=12+(horizontal?0:i*(h+48));
    draw(stage,shot,frame,fps,k);
    g.drawImage(stage,x,y);
    g.fillText(routes[k].name,x+4,y+h+26);
    g.textAlign="right";g.fillText((frame/fps).toFixed(2)+" s",x+w-5,y+h+26);g.textAlign="left";
  });
  return sheet;
}
