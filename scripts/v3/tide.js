// The distance to the horizon controls the scale of each crest and the motion of the boat.
const horizon=474, sunX=1100;
function boat(x,y,s,t,mirror){
 c.save();c.translate(x,y);c.scale(s,mirror?-s*.54:s);c.rotate(.036*sin(t*2.2)+.012*cos(4.9*t));
 if(mirror)c.globalAlpha=.26;
 poly([[-151,-58],[-4,-7],[106,-67],[75,-12],[-92,0]],'#a03d28');
 poly([[-95,-25],[-5,-128],[56,-26]],grad(0,-108,-37,-14,'#fffbd4','#f5be7a'));
 poly([[-5,-128],[90,-19],[33,-8]],grad(2,-110,53,-18,'#ffeba9','#cf7243'));
 poly([[-151,-58],[-15,-17],[151,-72],[82,0],[-76,0]],grad(0,-66,0,0,'#fff5c0','#ff9454','#d84430'));
 poly([[-151,-58],[-15,-17],[-76,0]],'#b83927');poly([[-76,0],[-15,-17],[27,-1]],'#ef7040');
 poly([[150,-72],[83,0],[61,-2]],'#e9612d');poly([[-15,-17],[151,-72],[141,-65]],'#fffdd3');
 c.restore();
}
function frame(t){
 const p=t/18,r=rng(1610),sy=507-181*ease((t+.8)/17),m=ease((t-1)/13);
 fill(grad(0,0,0,492,'#344a64','#907084','#ed927a','#ffe4aa'),0,0,W,489);
 glow(sunX,sy,660,'#ffbc66b0');glow(sunX,sy,262,'#ffe69bda');disc(sunX,sy,79,'#fff7c4');
 for(let i=0;i<130;i++){
  let x=r()*2470-400+t*(.6+r()*1.4),y=r()*r()*396;c.globalAlpha=.024+r()*.08;c.beginPath();c.ellipse(x,y,50+210*r(),.7+r()*6,-.02,0,TAU);c.fillStyle=i%3?'#ffeab0':'#654363';c.fill()
 }c.globalAlpha=1;
 for(let j=0;j<5;j++){
   let pts=[[-4,480]],offset=t*(j+1)*.82;
   for(let x=-4;x<=W+4;x+=3){let u=x+offset,h=cos(u*.007+j*44)*32+sin(u*.026+j*8)*7+sin(u*.041+j*7)*3+sin(u*.1)*1.4+r()*3;
     let a=exp(-((u-(j%2?1850:76))**2)/(2*(670-j*95)**2));let height=(128+j*32+h)*a;
     pts.push([x,478-height+14*j+sin(u*.003+j*42)*24]);}
   pts.push([W+4,489]);poly(pts,['#c28078','#a46166','#85515c','#513f54','#292f43'][j]);
 }
 fill(grad(0,474,0,H,'#eda97d','#a36f71','#544658','#1c2c40','#101a29'),0,474,W,H-474);
 c.globalAlpha=.84;glow(sunX,670,312,'#ff995b51');c.globalAlpha=1;
 for(let i=0;i<7300;i++){
   let a=r(),y=a*a*620,x=r()*2120-100,l=r(),seed=r()*TAU,f=sin(x*.008+y*.11+t*2.1+seed*.3),g=cos(x*.021-y*.23+t*1.42+seed);
   x+=a*14*sin(t*1.7+seed);y+=a*a*9*f;
   let spec=exp(-((x-sunX+28*g)**2)/(2*(30+132*a*a)**2))*m;
   let hit=cl(.64*g+.4*f+.44);
   c.globalAlpha=.12+.42*hit;
   c.fillStyle=(x<460*(1-a*.58)||x>1780+60*f||g<-.33)?'#17263b':(i%2?'#f2a679':'#ffbb8a');
   c.beginPath();c.ellipse(x,horizon+y,1+(5+54*l)*a,.3+2.8*a*a,.017*g,0,TAU);c.fill();
   if(spec>.01){c.globalAlpha=cl((.18+1.8*hit)*spec);c.fillStyle=hit>.71?'#ffffd2':'#ffb74e';c.fillRect(x,horizon+y,4+46*l*a,.85+a*a*3.2)}
 }c.globalAlpha=1;
 for(let i=0;i<7;i++){
  let x=1960-123*t+77*i,y=206+i*17+42*sin(i+t*.33),w=9+(i%3)*4,beat=sin(t*4.6+i*19)*.56;
  c.strokeStyle='#392f43';c.lineWidth=2.6;c.beginPath();c.moveTo(x-w,y-w*beat);c.quadraticCurveTo(x-w*.42,y-6,x,y);c.quadraticCurveTo(x+w*.43,y-8,x+w,y-w*beat);c.stroke()
 }
 let u=ease(p*.93+.015),x=230+1230*u+22*sin(t*.74),y=578+263*u+5*sin(t*2.12),s=.39+u*.88;
 for(let i=0;i<9;i++){
  let a=(i+t*1.1)%9/9;c.globalAlpha=(1-a)*.59;c.strokeStyle='#ffd69c';c.lineWidth=1.7;c.beginPath();c.ellipse(x-s*(80+230*a),y+2,146*s*(a+.36),s*(4+17*a),0,.48,5.8);c.stroke()
 }c.globalAlpha=1;boat(x,y,s,t,true);boat(x,y,s,t,false);
 for(let i=0;i<180;i++){const a=r()*2-1;c.globalAlpha=r()*.58;fill(i%4?'#282b41':'#ffac73',x+(a*153-22)*s,y+s*(r()**2*68+sin(18*a+t*3)*3),s*r()*32,1+r()*2)}
 c.globalAlpha=1;c.globalCompositeOperation='soft-light';fill(paper);c.globalCompositeOperation='source-over';
}