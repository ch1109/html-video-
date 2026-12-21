// 浏览器与离线导出都调用这个工厂。所有姿态只依赖绝对帧，跳播无需先播放前一镜。
let pending;
export async function loadCinema() {
  if (!globalThis.paintCinema) {
    pending ??= import("/assets/three/three.module.js").then(T => globalThis.paintCinema = createCinema(T))
      .catch(e => { pending = null; throw new Error("三维摄影棚需要 WebGL 2 和本地 Three.js。" + e.message); });
    await pending;
  }
}

// 离线审片与前端使用相同的投影。转场内有两个主体，单点构图测量跳过该窗口。
export function cameraSetup(T,camera,w,h,view,a,b,u,n){
  const {PI,min,max}=Math,aspect=w/h,wide=aspect>1.3;
  const smooth=x=>(x=min(1,max(0,x)),x*x*(3-2*x));
  function lensAt(s,n){
    const l=s.studio.lens;
    if(!l)return {point:new T.Vector3(0,0,.65),aperture:0,grade:0,zoom:1};
    const t=n>=s.landing?1:smooth((n-s.start)/max(1,s.landing-s.start));
    const point=new T.Vector3(...l.start).lerp(new T.Vector3(...l.end),t);
    return {...l,point};
  }
    const push=s=>{
      const t=smooth((n-s.start)/(s.end-s.start));
      return s.studio.prop==="chain"?1.4*(1-t):t;
    };
    const motion=view==="sweep"?push(a)*(1-u)+(b?push(b)*u:0):.55;
    const dist=(11.68-1.17*motion)*(aspect>=.76&&!wide?1.34:1);
    camera.position.set(view==="top"?0:1.7-2.3*motion,view==="top"?0:-3.45,dist);
    camera.lookAt(0,0,.54);
    const first=lensAt(a,n),last=b?lensAt(b,n):first;
    const mix=k=>(first[k]??0)*(1-u)+(last[k]??0)*u;
    camera.zoom=mix("zoom");
    camera.fov=2*Math.atan(.33/min(1,aspect))*180/PI;
    camera.setViewOffset(w,h,wide?-.205*w:0,-(wide?0:.042)*h,w,h);
    camera.updateMatrixWorld();
    const point=first.point.lerp(last.point,u);
    const focus=-point.clone().applyMatrix4(camera.matrixWorldInverse).z;
    const ndc=point.clone().project(camera);
    return {focus,mix,point,screen:[(1+ndc.x)/2,(1-ndc.y)/2]};
}

export function createCinema(T) {
  const {PI, sin, cos, min, max, abs} = Math, tau = 2*PI;
  const smooth = x => (x = min(1,max(0,x)), x*x*(3-2*x));
  const renderer = new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(37,1,.1,60);
  // 全景反射棚，两条窄灯和一个大柔光箱，在金属曲面形成可移动的高光。
  const hdr = new Float32Array(256*128*4);
  for (let i=0;i<256*128;i++) {
    const x=i%256,y=i>>8;
    const a=(x>26&&x<68&&y>54&&y<102)?5:(x>166&&x<178&&y>38&&y<114)?9:.06;
    const b=(x>97&&x<127&&y>48&&y<87)?4:y>90?.5:.05;
    hdr.set([a+b*.56,a*.82+b*.78,a*.58+b,1],4*i);
  }
  const env = new T.DataTexture(hdr,256,128,T.RGBAFormat,T.FloatType);
  env.mapping=T.EquirectangularReflectionMapping; env.needsUpdate=true;
  scene.environment=env; scene.environmentIntensity=.64;
  const key=new T.DirectionalLight(), rim=new T.DirectionalLight();
  const spot=new T.SpotLight(0xffe6ba,0,0,.48,.82,2);
  spot.visible=false;spot.castShadow=true;
  spot.shadow.mapSize.set(1024,1024);spot.shadow.normalBias=.013;spot.shadow.bias=-.00025;spot.shadow.radius=3;
  scene.add(spot,spot.target);
  scene.add(key,rim); key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.5,far:30});
  key.shadow.mapSize.set(1024,1024); key.shadow.normalBias=.014; key.shadow.bias=-.00025; key.shadow.radius=4;
  const lights={
    amber:[0xffdfb4,3.1,-6,5,0x9adaff,1.6],
    moon:[0x95caff,2.1,6,4,0xffba7b,2.5],
    window:[0xfff4dc,4.2,-3,8,0xe4f5ff,1.1],
  };
  function texture(w,h,draw) {
    const c=document.createElement("canvas"); c.width=w;c.height=h;
    draw(c.getContext("2d"),w,h);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
    return t;
  }
  function fibers(g,w,h,n) {
    let seed=51;
    const rand=()=> (seed=seed*16807%2147483647)/2147483647;
    for(let i=0;i<n;i++) {
      g.fillStyle=i%2?"#fff2cd17":"#120d0c25";
      g.fillRect(rand()*w,rand()*h,rand()*6,rand()*2);
    }
  }
  const deskMap=texture(1024,1024,(g,w,h)=>{
    g.fillStyle="#14383c"; g.fillRect(0,0,w,h); fibers(g,w,h,140000);
    g.strokeStyle="#c1a6794d";g.lineWidth=1;
    for(let i=0;i<w;i+=64)g.strokeRect(i,0,64,h);
    for(let i=0;i<h;i+=64)g.strokeRect(0,i,w,64);
    for(let i=0;i<180;i++) {
      g.save();g.translate(512,512);g.rotate(i*tau/180);
      g.fillStyle="#e6c58089";g.fillRect(438,0,i%5?6:19,1.6);g.restore();
    }
    for(const r of [418,431,465,468]) { g.beginPath();g.arc(512,512,r,0,tau);g.stroke(); }
  });
  deskMap.wrapS=deskMap.wrapT=T.RepeatWrapping;deskMap.repeat.set(4,4);deskMap.offset.set(.5,.5);
  const mat=(color,metalness=0,roughness=.6,extra={})=>new T.MeshStandardMaterial({color,metalness,roughness,...extra});
  const gold=mat(0xf0b459,.89,.23),bronze=mat(0x996335,.8,.33),silver=mat(0xdce8ed,.94,.21),
    red=mat(0xb32a16,.21,.29),ink=mat(0x103535,.2,.36),ivory=mat(0xf5e2b9),leather=mat(0x75301b,.13,.48);
  const place=(p,o,x=0,y=0,z=0)=>{p.add(o);o.position.set(x,y,z);return o;};
  const group=(p,...xyz)=>place(p,new T.Group(),...xyz);
  function mesh(p,geo,m,...xyz) {
    const o=place(p,new T.Mesh(geo,m),...xyz);
    o.castShadow=!m.transparent;o.receiveShadow=true; return o;
  }
  const box=(p,m,w,h,d,...xyz)=>mesh(p,new T.BoxGeometry(w,h,d),m,...xyz);
  function disc(p,m,r,d,...xyz) {
    const o=mesh(p,new T.CylinderGeometry(r,r,d,64),m,...xyz); o.rotation.x=PI/2;return o;
  }
  const ring=(p,m,r,d,...xyz)=>mesh(p,new T.TorusGeometry(r,d,12,80),m,...xyz);
  function ball(p,m,r,...xyz) {return mesh(p,new T.SphereGeometry(r,40,24),m,...xyz);}
  function rod(p,m,r,a,b) {
    const start=new T.Vector3(...a),end=new T.Vector3(...b);
    const o=mesh(p,new T.CylinderGeometry(r,r,start.distanceTo(end),16),m,...start.lerp(end,.5).toArray());
    o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(new T.Vector3(...a)).normalize()); return o;
  }
  const floor=mesh(scene,new T.PlaneGeometry(34,34),mat(0xffffff,.12,.86,{map:deskMap,bumpMap:deskMap,bumpScale:.035}));
  floor.castShadow=false;
  // 纹理固定在桌面世界坐标中，镜头推进时，远山与星轨随透视变化。
  function landscape(g,w,h){
    const wash=g.createLinearGradient(0,0,0,h);
    ["#d9c69e","#f3e6c6","#d1cdaf","#698581"].forEach((c,i)=>wash.addColorStop(i/3,c));
    g.fillStyle=wash;g.fillRect(0,0,w,h);
    g.fillStyle="#b93920";g.beginPath();g.arc(.637*w,.206*h,.037*w,0,tau);g.fill();
    let seed=193;
    for(let j=0;j<7;j++){
      const y=h*(.34+j*.073);
      const mist=g.createLinearGradient(0,y-h*.09,0,y+h*.14);
      mist.addColorStop(0,j<3?"#4a635f90":"#143337dd");
      mist.addColorStop(1,j<4?"#e7dec300":"#133f4100");
      g.fillStyle=mist;
      g.beginPath();g.moveTo(0,h);
      for(let x=0;x<=w;x++){
        const t=x/w, a=t*17+j*5;
        const relief=sin(a)+.42*sin(a*3.1)+.2*sin(a*7.1)+.08*sin(a*19)+.04*sin(a*51);
        const valley=Math.exp(-((t-.5)**2)*66);
        g.lineTo(x,y+h*(valley*.12+relief*.046+(seed=seed*16807%2147483647)/2147483647*.005));
      }
      g.lineTo(w,h);g.fill();
    }
    fibers(g,w,h,190000);
  }
  function atlas(g,w,h){
    const glow=g.createRadialGradient(w*.5,h*.5,0,w*.5,h*.5,w*.39);
    glow.addColorStop(0,"#17496e");glow.addColorStop(.57,"#10244c");glow.addColorStop(1,"#060c27");
    g.fillStyle=glow;g.fillRect(0,0,w,h);
    let seed=87;
    const rand=()=> (seed=seed*16807%2147483647)/2147483647;
    for(let i=0;i<7600;i++){
      const x=rand()*w,y=rand()*h,r=.35+rand()**8*2;
      g.fillStyle=i%5?"#b2e8ff87":"#ffd49fce";
      g.beginPath();g.arc(x,y,r,0,tau);g.fill();
      if(r>2.28){g.fillRect(x-10,y-.6,20,1.2);g.fillRect(x-.6,y-10,1.2,20);}
    }
    g.translate(w/2,h/2);g.strokeStyle="#8ac9ff66";g.lineWidth=1.4;
    for(let i=0;i<8;i++){
      g.rotate(.36);g.beginPath();g.ellipse(0,0,w*(.22+.018*i),w*.143,0,0,tau);g.stroke();
    }
    g.strokeStyle="#ffe3a38c";
    for(const r of [.232,.24,.398]){g.beginPath();g.arc(0,0,w*r,0,tau);g.stroke();}
  }
  const finishes=[gold,bronze,silver,red,ink,ivory,leather];
  const worlds={
    archive:{map:deskMap,values:finishes.map(m=>[m.color.getHex(),m.metalness,m.roughness])},
    scroll:{draw:landscape,values:[[0xab782d,.5,.48],[0x73341c,.38,.5],[0x437472,.28,.46],
      [0xb21a09,.08,.38],[0x132225,.06,.64],[0xf3dfad,0,.81],[0x41221a,.12,.53]]},
    atlas:{draw:atlas,values:[[0xa1edff,.65,.21],[0x486fb1,.57,.28],[0xd3dcff,.74,.19],
      [0xff590e,.24,.2],[0x101731,.22,.32],[0xd5efff,0,.47],[0x322954,.24,.38]]}
  };
  let currentWorld="archive";
  function setWorld(id="archive"){
    if(id===currentWorld)return;
    const style=worlds[id];
    if(!style.map){
      style.map=texture(1536,1536,style.draw);
      style.map.repeat.set(2,2);style.map.offset.set(-.5,-.5);
    }
    floor.material.map=floor.material.bumpMap=style.map;
    floor.material.metalness=id==="scroll"?0:.12;
    finishes.forEach((m,i)=>{
      const [color,metalness,roughness]=style.values[i];
      m.color.setHex(color);m.metalness=metalness;m.roughness=roughness;
    });
    currentWorld=id;
  }
  function print(text,kind="file",color="#9f2517") {
    const map=texture(512,640,(g,w,h)=>{
      const sky=currentWorld==="atlas";
      g.fillStyle=sky?"#e5f4ff":"#faeaca";g.fillRect(0,0,w,h);
      if(currentWorld==="scroll"){
        g.strokeStyle="#463524";g.lineWidth=23;g.strokeRect(0,0,w,h);
      }
      fibers(g,w,h,33000);g.strokeStyle=sky?"#527397":"#ac8a5b";g.lineWidth=2;
      g.strokeRect(22,23,468,594);g.strokeRect(29,30,454,580);
      g.textAlign="center";g.fillStyle=sky?({"#0c5053":"#154b87","#846035":"#455673"}[color]||"#9d301b"):color;
      if(kind==="calendar") {
        g.fillRect(0,0,512,145);g.font='bold 155px "Songti SC",serif';
        if(text)g.fillText(text,256,421,440);
        else for(let i=0;i<28;i++)g.fillRect(64+i%7*58,257+Math.floor(i/7)*67,36,35);
        g.fillRect(167,523,178,4);
      } else {
        g.font='bold 85px "Songti SC",serif';g.fillText(text,256,162,400);
        g.fillRect(57,198,398,5);
        for(let i=0;i<9;i++) {
          g.fillStyle=kind==="check"&&i===3?"#ba331a":"#5c574c";
          g.fillRect(63,249+i*35, i%3===2?228:382,i===3?10:5);
        }
      }
    });
    return mat(0xffffff,0,.78,{map,bumpMap:map,bumpScale:.003,side:T.DoubleSide});
  }
  function sheet(p,m,w,h,x,y,z,angle=0) {
    const o=group(p,x,y,z);o.rotation.z=angle;
    box(o,ivory,w,h,.033);mesh(o,new T.PlaneGeometry(w,h),m,0,0,.019);return o;
  }
  function book(p) {
    box(p,leather,3.72,4.44,.16,0,0,.12);
    for(let i=0;i<4;i++)box(p,ivory,3.4,4.13,.042,.07,0,.225+i*.046).rotation.z=(i-2)*.019;
    box(p,bronze,.11,4.4,.15,-1.74,0,.18);
  }
  const builders={
    loupe(p) {
      book(p);p.rotation.z=.18;
      sheet(p,print("甲","check"),2.78,3.61,-.64,.2,.45,.12);
      sheet(p,print("乙","check"),2.78,3.61,.53,-.13,.54,-.25);
      const lens=group(p);
      ring(lens,bronze,1,.087,0,0,-.12);ring(lens,gold,1,.085);ring(lens,gold,.905,.022);
      const glass=new T.MeshPhysicalMaterial({color:0xd9efff,roughness:.05,transmission:.96,thickness:.59,ior:1.48});
      const optic=ball(lens,glass,.949);optic.scale.z=.26;optic.castShadow=false;
      rod(lens,gold,.111,[.7,-.7,0],[1.39,-1.39,0]);
      rod(lens,ink,.17,[1.04,-1.04,0],[2.07,-2.07,0]);
      for(const a of [1.05,1.11,2.07])rod(lens,gold,.185,[a,-a,0],[a+.05,-a-.05,0]);
      return ({hit,t})=>{lens.position.set(-1.17+1.52*hit,.58-.83*hit,1.03+.12*cos(t*4));lens.rotation.y=.13*cos(4*t);};
    },
    folio(p,s) {
      book(p);p.rotation.z=-.18;
      const page=sheet(p,print(s.contract?"合同":""),3.28,4.05,.07,.04,.43);
      box(p,bronze,1.46,.36,.13,0,2,.53);box(p,gold,1.5,.09,.14,0,1.86,.54);
      const seal=group(p,.82,-1.12,0);
      for(const d of [-1,1])box(seal,red,.27,1,.032,d*.22,-.54,.03).rotation.z=d*.42;
      disc(seal,red,.52,.14,0,0,.12);ring(seal,red,.47,.071,0,0,.2);
      ring(seal,gold,.36,.019,0,0,.195);
      for(let i=0;i<6;i++)ring(seal,gold,.13,.02,.128*cos(i*PI/3),.128*sin(i*PI/3),.203);
      return ({hit,t})=>{page.rotation.z=(1-smooth(t*4))*.21;seal.position.z=.45+1.13*(1-hit);seal.rotation.z=.53*(1-hit);};
    },
    scale(p) {
      // 天平立在一块基座上，吊点随横梁转动，秤盘在重力方向上保持水平。
      const base=group(p,0,-.13,.82);base.rotation.x=.21;
      box(base,ink,2.57,.32,1.02,0,-1.85,0);
      box(base,gold,2.61,.07,1.06,0,-1.7,0);
      for(const [r,y,h] of [[.62,-1.57,.18],[.45,-1.43,.16],[.16,-.05,2.74],[.24,1.34,.18]])
        mesh(base,new T.CylinderGeometry(r*.85,r,h,40),gold,0,y,0);
      const beam=group(base,0,1.28,.18);
      rod(beam,gold,.09,[-1.81,0,0],[1.81,0,0]);
      for(const k of [-1,1]) {
        rod(beam,bronze,.037,[0,.27,0],[k*1.78,0,0]);ball(beam,gold,.13,k*1.81,0,0);
      }
      disc(base,bronze,.34,.27,0,1.28,.34);ring(base,gold,.31,.035,0,1.28,.5);
      ball(base,red,.175,0,1.28,.49);
      const pans=[-1,1].map(k=>{
        const o=group(base);ring(o,gold,.77,.053,0,-1.65,0).rotation.x=PI/2;
        mesh(o,new T.CylinderGeometry(.77,.38,.22,48),gold,0,-1.77,0);
        for(let i=0;i<3;i++)rod(o,gold,.021,[0,0,0],[.75*cos(i*tau/3),-1.65,.75*sin(i*tau/3)]);
        return o;
      });
      return ({hit,dt})=>{
        const a=.31*(1-hit)-.1*sin(dt*7)*Math.exp(-dt*2.4);beam.rotation.z=a;
        pans.forEach((o,i)=>{const d=(i*2-1)*1.81;o.position.set(d*cos(a),1.28+d*sin(a),.18);});
      };
    },
    thread(p,s) {
      const pins=[[-1.53,.81],[1.04,1.28],[-.31,-1.61]];
      const cords=[];
      pins.forEach(([x,y],i)=>{
        const z=.04+i*.025;
        const card=sheet(p,print(s.records?["邮件","交付物","验收"][i]:""),2.11,2.27,x+(i===2?.88:0),y+(i===2?.59:.13),z,[.24,-.21,-.12][i]);
        if(!i)for(const k of [-1,1])rod(card,bronze,.012,[k*.94,.21,.04],[0,-.43,.04]);
        rod(p,bronze,.055,[x,y,z],[x,y,.65]);disc(p,gold,.133,.18,x,y,.67);ball(p,red,.106,x,y,.756);
        if(i) {
          const [a,b]=pins[i-1],path=group(p,a,b,.595);
          path.rotation.z=Math.atan2(y-b,x-a);const len=Math.hypot(y-b,x-a);
          rod(path,red,.047,[0,0,0],[len,0,0]);cords.push(path);
        }
      });
      return ({cue})=>cords.forEach((o,i)=>o.scale.x=max(.0001,cue(i+1)));
    },
    dates(p,s) {
      const pages=[-1,1].map((k,i)=>{
        const o=group(p,k*1.36,k*-.49,.47);o.rotation.z=k*-.1;
        box(o,ink,2.5,3,.24);box(o,ivory,2.32,2.77,.18,0,0,.19);
        sheet(o,print(s.values[i],"calendar",i?"#a32614":"#0c5053"),2.32,2.77,0,0,.31);
        const hinge=group(o,0,1.34,.35);
        sheet(hinge,print("","calendar","#846035"),2.32,2.67,0,-1.335,0);
        for(let j=-2;j<=2;j++)ring(o,gold,.235,.048,j*.413,1.32,.28).rotation.y=PI/2;
        return hinge;
      });
      return ({cue,hit})=>pages.forEach((o,i)=>{
        const q=i?cue(-1):hit;
        o.rotation.x=-PI*q;
        o.scale.y=max(.0001,1-smooth(2*q-1));o.visible=q<.999;
      });
    },
    chain(p) {
      p.rotation.z=.62;
      const links=[];
      for(let i=-2;i<=2;i++){
        const o=group(p,i*1.77,0,1.01);
        const pts=[];
        for(const k of [-1,1])for(let j=0;j<=24;j++) {
          const a=j*PI/24;pts.push(new T.Vector3(k*(.55+.62*sin(a)),-k*.62*cos(a),0));
        }
        mesh(o,new T.TubeGeometry(new T.CatmullRomCurve3(pts,true),120,.16,16,true),i?silver:gold);
        links.push(o);
      }
      return ({hit,t})=>links.forEach((o,j)=>{
        o.rotation.x=(j%2?1.13:-.44)+.17*sin(4*t);
        o.position.x=(j-2)*(1.55+.45*hit);
      });
    },
    compass(p) {
      disc(p,bronze,2.25,.42,0,0,.29);disc(p,ink,2.12,.2,0,0,.57);
      for(const r of [2.16,1.68,.96])ring(p,gold,r,r>2?.11:.024,0,0,.69);
      for(let i=0;i<60;i++) {
        const a=i*tau/60;
        box(p,ivory,i%5?.02:.056,i%5?.13:.29,.035,-1.86*sin(a),1.86*cos(a),.695).rotation.z=a;
      }
      const needle=group(p,0,0,.85);
      for(const k of [-1,1]) {
        const o=mesh(needle,new T.ConeGeometry(.28,1.65,4),k===1?red:silver,0,.825*k,0);
        o.rotation.z=k<0?PI:0;
      }
      ball(p,gold,.19,0,0,1);
      return ({hit,dt})=>needle.rotation.z=1.4-2*hit-.36*sin(dt*10)*Math.exp(-dt*3);
    },
    orbit(p) {
      p.rotation.z=.56;p.position.z=1.45;
      ball(p,gold,.8);
      const planets=[1.29,1.85,2.53].map((r,i)=>{
        const o=group(p);o.rotation.x=.48-i*.39;
        ring(o,gold,r,.021);return ball(o,[ivory,red,silver][i],.17+i*.08);
      });
      return ({t,hit})=>planets.forEach((o,i)=>{
        const a=i*2.2+(t+hit*.5)*3/(i+1),r=[1.29,1.85,2.53][i];o.position.set(r*cos(a),r*sin(a),0);
      });
    },
  };
  // 空间和主道具共用世界坐标、光源、景深与转场位移。周边结构避开中间读图区。
  function buildSpace(root,space){
    if(!space||space==="bare")return;
    const p=group(root), sides=[-1,1];
    if(space==="harbor"){
      const water=texture(768,1024,(g,w,h)=>{
        const bg=g.createLinearGradient(0,0,0,h);
        bg.addColorStop(0,"#101d29");bg.addColorStop(.38,"#21505e");bg.addColorStop(1,"#071622");
        g.fillStyle=bg;g.fillRect(0,0,w,h);
        let seed=74;
        const random=()=> (seed=seed*16807%2147483647)/2147483647;
        for(let i=0;i<7500;i++){
          const x=random()*w,y=random()*h;
          const light=Math.abs(Math.abs(x-w/2)-w*.32)<w*(.03+random()*.08);
          g.fillStyle=light&&random()<.42?"#ffc37365":i%2?"#76dce828":"#04142f66";
          g.fillRect(x,y,random()*38+1,random()*3+.3);
        }
      });
      const pool=mesh(p,new T.PlaneGeometry(6.34,8.85),mat(0xffffff,.23,.48,{map:water,bumpMap:water,bumpScale:.12}),0,0,.012);
      pool.castShadow=false;
      for(const k of sides){
        box(p,bronze,.25,8.91,.15,k*3.18,0,.09);
        for(let i=0;i<7;i++){
          const y=-3.96+i*1.31;
          disc(p,ink,.14,.45,k*3.07,y,.23);
          disc(p,gold,.14,.04,k*3.07,y,.47);
        }
      }
      return ({t})=>{water.offset.y=-.035*t;};
    }
    if(space==="files"){
      const drawers=[];
      for(const k of sides){
        box(p,leather,1.42,7.32,.18,3.59*k,0,.095);
        for(let i=-3;i<=3;i++){
          const d=group(p,3.59*k,i*1.02,.2);
          box(d,bronze,1.33,.93,.2);
          box(d,ink,1.24,.81,.19,0,0,.04);
          box(d,gold,.77,.26,.05,0,.13,.15);
          box(d,ivory,.69,.18,.025,0,.13,.18);
          rod(d,gold,.051,[-.27,-.16,.24],[.27,-.16,.24]);
          for(const x of [-.25,.25])rod(d,bronze,.045,[x,-.16,.12],[x,-.16,.26]);
          if(i===k){
            box(d,leather,1.26,.87,.62,0,0,-.39);
            drawers.push(d);
          }
        }
      }
      return ({hit})=>drawers.forEach(d=>{d.position.z=.2+.52*hit;});
    }
    if(space==="hall"){
      for(const k of sides){
        const x=k*3.04;
        mesh(p,new T.CylinderGeometry(.23,.32,4.52,16),bronze,x,-.22,.35);
        for(let i=-2;i<=2;i++)rod(p,gold,.021,[x+i*.105,-2.37,.62-.019*i*i],[x+i*.08,1.92,.56-.016*i*i]);
        for(const y of [-2.54,2.11]){
          box(p,gold,.86,.14,.78,x,y,.4);
          box(p,bronze,.72,.23,.66,x,y+.16,.34);
        }
      }
      for(const r of [2.91,3.03,3.24]){
        const arch=mesh(p,new T.TorusGeometry(r,r===3.03?.13:.035,10,70,PI),r===3.03?bronze:gold,0,2.17,.3);
        arch.scale.y=.58;
      }
      for(let i=0;i<3;i++){
        box(p,ink,6.5+i*.32,.25,.52-i*.14,0,-2.73-i*.26,.27-i*.07);
        box(p,gold,6.5+i*.32,.035,.035,0,-2.82-i*.26,.54-i*.14);
      }
      disc(p,gold,.18,.09,0,3.93,.51);
    }
    if(space==="dial"||space==="vault"){
      const vault=space==="vault";
      for(const [r,d,m] of [[3.48,.18,bronze],[3.68,.03,gold],[3.26,.04,gold],[3.02,.021,bronze]])
        if(vault)ring(p,m,r,d,0,0,.12);
        else mesh(p,new T.TorusGeometry(r,d,12,64,PI*.84),m,0,0,.12).rotation.z=PI*.08;
      const wheel=group(p);
      for(let i=0;i<60;i++){
        if(!vault&&i>12&&i<48)continue;
        const a=tau*i/60;
        const mark=box(wheel,i%5?bronze:gold,i%5?.032:.092,i%5?.13:.31,.06,3.11*sin(a),3.11*cos(a),.105);
        mark.rotation.z=-a;
        if(!(i%5))disc(p,vault?silver:gold,.071,.07,3.48*sin(a),3.48*cos(a),.315);
      }
      if(!vault){
        const hand=group(p);
        box(hand,red,.067,.63,.058,0,3.03,.225);
        disc(hand,red,.11,.092,0,3.28,.233);
        const bob=group(p,0,-1.28,.076);
        box(bob,bronze,.067,1.48,.063,0,-.74,0);
        disc(bob,gold,.36,.11,0,-1.48,0);
        disc(bob,bronze,.29,.12,0,-1.48,0);
        return ({span,t})=>{
          hand.rotation.z=1.15-1.86*span();
          bob.rotation.z=.54*cos(t*tau*2);
        };
      }
      const bolts=[];
      for(let i=0;i<4;i++){
        const rail=group(p);rail.rotation.z=PI/4+i*PI/2;
        const bolt=group(rail);
        rod(bolt,silver,.145,[0,0,.23],[0,1.24,.23]);
        box(bolt,gold,.47,.14,.47,0,.09,.25);
        box(rail,ink,.61,.57,.6,0,3.47,.31);
        box(rail,bronze,.66,.39,.64,0,3.47,.33);
        bolts.push(bolt);
      }
      return ({hit})=>{
        wheel.rotation.z=.53*(1-hit);
        bolts.forEach(o=>{o.position.y=3.07-.68*hit;});
      };
    }
  }
  // 转场的两件道具同时存在于摄影棚，分别参与投影和透视。只保留最近使用的模型。
  const cache=new Map(), shared=new Set([gold,bronze,silver,red,ink,ivory,leather]);
  function show(s,n,fps,offset,slot,wide) {
    const state=s.studio;
    const id=JSON.stringify([currentWorld,slot,state.space,state.prop,state.values,state.contract,state.records,state.scene]);
    let model=cache.get(id);
    if (!model) {
      const root=group(scene);
      const spaceMotion=buildSpace(root,state.space);
      const main=state.scene?.solo?null:builders[state.prop](group(root),state);
      const moving=[];
      for(const part of state.scene?.parts||[]){
        const {shape,finish,size:[w,h,d],at}=part;
        const material={gold,silver,bronze,ink,red,ivory}[finish];
        let obj;
        if(shape==="box")obj=box(root,material,w,h,d,...at);
        if(shape==="ball"){obj=ball(root,material,1,...at);obj.scale.set(w,h,d);}
        if(shape==="ring"){obj=ring(root,material,1,d,...at);obj.scale.set(w,h,1);}
        if(shape==="pipe"){
          const curve=new T.CatmullRomCurve3(part.path.map(v=>new T.Vector3(...v)));
          obj=mesh(root,new T.TubeGeometry(curve,Math.max(2,part.path.length*4),w,12,false),material,...at);
        }
        if(part.turn)obj.rotation.set(...part.turn);
        if(part.from)moving.push({obj,part});
      }
      model={root,animate:beat=>{
        spaceMotion?.(beat);
        main?.(beat);
        for(const {obj,part} of moving){
          const q=part.span?beat.span(part.cue):part.cue==null?beat.hit:beat.cue(part.cue);
          obj.position.set(...part.at.map((v,i)=>part.from[i]+(v-part.from[i])*q));
        }
      }};
    }
    cache.delete(id);cache.set(id,model);
    model.root.visible=true;model.root.position.set(wide?0:offset,wide?offset:0,0);
    const t=min(1,max(0,(n-s.start)/max(1,s.end-s.start-1)));
    const rise=frame=>smooth(1+(n-frame)/max(1,min(.68*fps,frame-s.start)));
    const hit=rise(s.landing);
    model.animate({t,hit,span:i=>smooth((n-s.start)/max(1,(state.marks[i]??s.landing)-s.start)),dt:max(0,(n-s.landing)/fps),cue:i=>rise(i<0?(state.marks.find(f=>f>s.landing)??min(s.end-1,s.landing+Math.round(.85*fps))):
      state.marks[i]??(s.start+(s.landing-s.start)*(i+1)/3))});
  }
  function overlay(canvas,shot,n) {
    const g=canvas.getContext("2d"), W=canvas.width,H=canvas.height,unit=min(W,H)/600,w=W/unit,h=H/unit;
    g.drawImage(renderer.domElement,0,0,W,H);
    g.save();g.scale(unit,unit);
    const wide=w>780;
    const paper=currentWorld==="scroll",sky=currentWorld==="atlas";
    const v=g.createRadialGradient(w*.54,h*.5,165,w*.54,h*.5,max(w,h)*.61);
    v.addColorStop(0,"#020e1200");v.addColorStop(1,paper?"#6c482732":"#01090bef");
    g.fillStyle=v;g.fillRect(0,0,w,h);
    const shade=wide?g.createLinearGradient(0,0,w*.51,0):g.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,paper?"#f7ebcfff":"#061319cf");shade.addColorStop(.34,paper?"#f7ebcf00":"#06131900");
    if(!wide){shade.addColorStop(.68,"#06131900");shade.addColorStop(1,"#061319ea");}
    g.fillStyle=shade;g.fillRect(0,0,w,h);
    const d=shot.direction, x=47, y=wide?h*.4:h*.117;
    g.fillStyle="#de562e";g.fillRect(x,y-16,38,5);
    g.fillStyle=paper?"#85321b":sky?"#83e4ff":"#efc384";g.font='600 22px "PingFang SC",sans-serif';
    g.fillText(String(shot.index).padStart(2,"0")+"   "+d.lead,x+53,y-5,w*.42);
    g.fillStyle=paper?"#142b29":sky?"#edfaff":"#fff2d5";g.font='bold '+(h<810&&!wide?46:69)+'px "Songti SC","Noto Serif CJK SC",serif';
    if(sky)g.font='bold '+(h<810&&!wide?46:66)+'px "PingFang SC",sans-serif';
    g.shadowColor=paper?"#ffefc6":"#06101388";g.shadowBlur=8*unit;
    g.fillText(d.focus,x,y+(h<810&&!wide?52:80),wide?w*.39:w-2*x);
    const line=shot.lines.find(l=>n>=l.startFrame&&n<l.endFrameExclusive)?.text;
    if(line){
      const chars=Array.from(line), split=chars.length>17?Math.ceil(chars.length/2):chars.length;
      const lines=[chars.slice(0,split).join(""),chars.slice(split).join("")].filter(Boolean);
      g.font='500 31px "PingFang SC",sans-serif';g.textAlign="center";g.fillStyle="#fff9ea";
      g.shadowColor="#000";g.shadowBlur=6*unit;
      lines.forEach((l,i)=>g.fillText(l,w/2,h*.902+(i-lines.length+1)*40,w*.87));
    }
    g.restore();
  }
  // 每镜焦点为世界坐标。保留原稿直绘路径，只有选用镜头参数才分配离屏缓冲。
  let optics;
  function lensPass(w,h,focus,aperture,grade,contact){
    if(!optics){
      if(!renderer.extensions.has("EXT_color_buffer_float"))throw new Error("景深需要浮点颜色缓冲，请关闭镜头效果或更换浏览器");
      const target=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(w,h)});
      const uniforms={image:{value:target.texture},zBuffer:{value:target.depthTexture},
        pixel:{value:new T.Vector2()},focus:{value:0},opening:{value:0},grade:{value:0},contact:{value:0}};
      const shader=new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
        vertexShader:`varying vec2 st;
          void main(){ st=uv;gl_Position=vec4(position.xy,0.,1.); }`,
        fragmentShader:`
          varying vec2 st;
          uniform sampler2D image,zBuffer;
          uniform float focus,opening,grade,contact;
          uniform vec2 pixel;
          float distanceAt(vec2 uv){
            float z=texture2D(zBuffer,uv).x;
            return 6.0/(60.-z*59.9);
          }
          void main(){
            float d=distanceAt(st);
            float radius=min(12.,opening*abs(1.-focus/d));
            vec3 col=texture2D(image,st).rgb;
            if(radius>.48){
              float weight=1.;
              vec2 disk=vec2(.707,.707);
              for(int j=0;j<18;j++){
                disk=mat2(-.737369,.67549,-.67549,-.737369)*disk;
                vec2 uv=st+disk*pixel*radius*sqrt((float(j)+.5)/18.);
                float tap=distanceAt(uv);
                // 背景虚化不把近处清晰轮廓抹进背景。
                float w=smoothstep(-.36,-.02,tap-d);
                col+=texture2D(image,uv).rgb*w;weight+=w;
              }
              col/=weight;
            }
            // 深度邻域的对向采样对消斜面的深度梯度。远处物体不在轮廓上制造黑边。
            if(contact>0.){
              float cover=0.;
              vec2 axis=vec2(1.,0.);
              float reach=.026/max(pixel.x,pixel.y);
              for(int j=0;j<8;j++){
                axis=mat2(.382683,.923880,-.923880,.382683)*axis;
                vec2 delta=axis*pixel*reach*(.28+.09*float(j));
                float a=d-distanceAt(st+delta);
                float b=d-distanceAt(st-delta);
                float nearZ=max(a,b);
                cover+=smoothstep(.015,.14,a+b)*(1.-smoothstep(.23,.86,nearZ));
              }
              col*=exp(-.17*contact*cover);
            }
            float l=dot(col,vec3(.2126,.7152,.0722));
            vec3 warm=mix(vec3(.77,.94,1.13),vec3(1.18,1.02,.83),smoothstep(.04,.6,l));
            vec3 cool=mix(vec3(.66,.87,1.29),vec3(.97,1.05,1.1),smoothstep(.04,.7,l));
            col*=mix(vec3(1.),grade<0.?cool:warm,abs(grade));
            gl_FragColor=vec4(col,1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`});
      const quad=new T.Mesh(new T.PlaneGeometry(2,2),shader);
      quad.frustumCulled=false;
      optics={target,uniforms,quad,flat:new T.OrthographicCamera(-1,1,1,-1,0,1)};
    }
    const {target,uniforms,quad,flat}=optics;
    target.setSize(w,h);
    uniforms.pixel.value.set(1/w,1/h);
    uniforms.focus.value=focus;
    uniforms.opening.value=aperture*min(w,h)*.065;
    uniforms.grade.value=grade;
    uniforms.contact.value=contact;
    renderer.setRenderTarget(target);
    try{renderer.render(scene,camera);}finally{renderer.setRenderTarget(null);}
    renderer.render(quad,flat);
  }
  return function paint(canvas,shot,n,fps) {
    if(renderer.getContext().isContextLost())throw new Error("三维图形上下文已中断，请刷新重试");
    const w=canvas.width,h=canvas.height,aspect=w/h,wide=aspect>1.3;
    if(renderer.domElement.width!==w||renderer.domElement.height!==h)renderer.setSize(w,h,false);
    setWorld(shot.studio.world);
    const {view,light}=shot.studio;
    const [color,power,x,y,edge,strength]=lights[light];
    key.color.setHex(color);key.intensity=power;key.position.set(x,y,7);
    rim.color.setHex(edge);rim.intensity=strength;rim.position.set(-x,-y,4);
    const own={start:shot.startFrame,end:shot.endFrameExclusive,landing:shot.direction.landing,studio:shot.studio};
    const seam=[shot.entry,shot.exit].find(e=>e?.from.studio&&n>=e.cut-e.half&&n<e.cut+e.half);
    const u=seam?smooth((n-seam.cut+seam.half)/(2*seam.half-1)):0;
    for(const {root} of cache.values())root.visible=false;
    // 长链、投影及镜柄需要额外的出画空间。只在外围加速，避免接缝中点空场。
    const staged=seam&&[seam.from,seam.to].some(s=>s.studio.space&&s.studio.space!=="bare");
    const travel=t=>t*(staged?(wide?9.2:8.8):wide?7.4:6.25)+smooth((t-.65)/.35)*4.5;
    const a=seam?.from??own,b=seam?.to;
    show(a,n,fps,-travel(u),a.start%2,wide);
    if(b)show(b,n,fps,travel(1-u),b.start%2===a.start%2?2:b.start%2,wide);
    while(cache.size>5) {
      const [id,{root}]=cache.entries().next().value;
      root.traverse(o=>{
        if(!o.isMesh)return;
        o.geometry.dispose();
        if(!shared.has(o.material)){o.material.map?.dispose();o.material.dispose();}
      });
      scene.remove(root);cache.delete(id);
    }
    const {focus,mix,screen,point}=cameraSetup(T,camera,w,h,view,a,b,u,n);
    // 实际三维锥光随起焦点移动至重音，照亮材质；相应降低环境补光。
    const level=mix("spot");
    spot.visible=level>0;
    spot.color.setHex(color);
    spot.position.set(x*.94,y*.78,7.6);
    spot.target.position.copy(point);
    spot.intensity=level*spot.position.distanceToSquared(point)*5.8;
    key.intensity*=1-.82*level;
    rim.intensity*=1-.38*level;
    scene.environmentIntensity=.64*(1-.61*level);
    canvas.focusScreen=screen;
    const active=a.studio.lens||b?.studio.lens;
    const unsupported=active&&!renderer.extensions.has("EXT_color_buffer_float");
    if(active&&(!unsupported||!canvas.isConnected))lensPass(w,h,focus,mix("aperture"),mix("grade"),mix("contact"));
    else renderer.render(scene,camera);
    canvas.pickFocus=(x,y)=>{
      const ray=new T.Raycaster();
      ray.setFromCamera(new T.Vector2(x*2-1,1-y*2),camera);
      const objects=[];
      scene.traverseVisible(o=>{if(o.isMesh)objects.push(o);});
      const hit=ray.intersectObjects(objects,false)[0];
      if(!hit||hit.point.toArray().some(v=>abs(v)>5))return null;
      return hit.point.toArray().map(v=>Number(v.toFixed(3)));
    };
    overlay(canvas,shot,n);
    if(unsupported){
      const g=canvas.getContext("2d");
      g.save();g.fillStyle="#171717";g.fillRect(0,0,w,34);
      g.fillStyle="#fff";g.font="14px sans-serif";
      g.fillText("浏览器不支持浮点缓冲，未预览景深、色调和接触阴影",10,22,w-20);g.restore();
    }
  };
}
