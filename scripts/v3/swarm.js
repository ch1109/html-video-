// A cloud transforms into a trefoil, a wing, a spiral and an expanding shell.
function shape(k,u,v,w){
 let a=TAU*u,phi=TAU*v;
 if(k===0){let h=2*v-1,r=450*w**.333;return [1.65*r*sqrt(1-h*h)*cos(a),r*h,r*sqrt(1-h*h)*sin(a)]}
 if(k===1){let R=292+111*cos(a*3)+15*sin(phi);return [R*cos(2*a),176*sin(3*a)+14*cos(phi),R*sin(2*a)]}
 if(k===2){let r=exp(cos(a))-2*cos(4*a)+sin(a/12)**5;return [sin(a)*r*(126+v*60),-cos(a)*r*(126+v*32),86*sin(a*4)*v+12*(w-.5)]}
 if(k===3){let r=50+u*469;return [r*cos(a*5+phi*.19),r*.65*sin(a*5+phi*.19),(u-.5)*571+65*sin(phi)]}
 if(k===4){let h=2*v-1,r=289+42*sin(13*a+h*7);return [r*sqrt(1-h*h)*cos(a),r*h,r*sqrt(1-h*h)*sin(a)]}
 return [cos(a)*u*1550,(v-.5)*1700,(w-.5)*1390]
}
function paint(j,t,d,q,T){
 fill(grad(0,0,0,H,'#020510','#081528','#030918'));glow(920,575,860,'#103341aa','#142b3600');let fog=rng(824);for(let i=0;i<750;i++)disc(fog()*W,fog()*H,.2+fog()*.87,'#8faed156');
 const r=rng(762),a=T*.31,delta=t/d,k=ease((delta-.08)*1.22);c.globalCompositeOperation='lighter';
 for(let i=0;i<3600;i++){
   const u=i/3600,v=r(),w=r(),p=shape(j,u,v,w),o=shape(j+1,u,v,w),lag=r()*.18,fr=ease((k-lag)/(1-lag));
   let x=lerp(p[0],o[0],fr),y=lerp(p[1],o[1],fr),z=lerp(p[2],o[2],fr),b=.34*sin(T*.5);let X=x*cos(a)-z*sin(a),Z=x*sin(a)+z*cos(a),Y=y*cos(b)-Z*sin(b);let f=1220/(1440+Z*cos(b)+y*sin(b));
   let wob=sin(u*140+T*4)*11*max(0,1-abs(fr-.5)*2),sx=960+(X+wob)*f,sy=540+(Y+wob)*f;
   let warm=i%17<2,glint=cl(.4+.6*cos(T*3+40*u));c.globalAlpha=.27+r()*.6;
   disc(sx,sy,(1.15+1.55*r()+glint*.31)*f,warm?'#ff8841':q.color);
   if(warm && i%2===0)glow(sx,sy,13*f+glint*8,'#e2691f51');
 }
 c.globalAlpha=1;c.globalCompositeOperation='source-over';if(j===0||j===4){c.globalAlpha=j===0?1-ease((t-1.5)*.6):ease((t-3)*.6);text(j===0?'万 物 成 形':'万 物 归 尘',960,930,39,'#f6ead0','center',400,'Songti SC');c.globalAlpha=1}
}