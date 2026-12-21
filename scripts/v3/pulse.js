// Kinetic print study, 120 beats per minute.
const crimson='#f53720',milk='#eee7d9',ink='#141516';
function arc(x,y,r,a,b,col,width){c.beginPath();c.arc(x,y,r,a,b);c.strokeStyle=col;c.lineWidth=width;c.stroke()}
function paint(j,t,d,q,T){
 let beat=t*2,phase=beat%1,kick=exp(-phase*6),u=t/d,a=(j===2||j===4)?milk:ink,b=a===ink?milk:ink;
 fill(a);c.save();c.translate(960,540);
 if(j===0){
  let count=19;for(let i=0;i<count;i++){let dt=t-i*.048;if(dt<0)continue;let v=ease(dt*1.9);let r=674-i*33+kick*30;arc(0,0,r,i*.135+beat*.53,beat*.53+i*.135+v*(5.9-1.7*cos(t+i*.057)**2),i%7?b:crimson,5+12*v*abs(sin(t*3+i*.22)))}
  disc(0,0,56+49*kick,crimson);
 } else if(j===1){
  c.rotate(-.35);for(let n=-14;n<=14;n++){let x=n*82;let h=220+360*abs(sin(n*.48+beat*1.57))**3+100*kick;c.fillStyle=n%5===0?milk:crimson;c.fillRect(x-30,-h,59,2*h)}
  c.rotate(.35);text('响',0,16,514,ink,'center',900)
 } else if(j===2){
  let n0=roundBeat(beat);for(let n=-2;n<=2;n++){
   c.save();c.translate(0,n*252);let w=2100*(n%2===0?-1:1);let x=w*(1-ease(t*2-abs(n)*.17));text(q.word,x+32*sin(beat*1.54+n),0,310,n===0?crimson:ink,'center',900,'Helvetica Neue');c.restore()}
  c.rotate(-.7);fill(crimson,-1300,-12,2600,24);disc(-850+1700*(u%1),0,66,ink)
 } else if(j===3){
  let r=rng(879);for(let i=0;i<160;i++){let phi=i*2.39996+u*.6;let depth=(r()+.36*t)%1;let radius=40+depth**2*1140;c.save();c.rotate(phi);c.translate(radius,0);fill(i%7?milk:crimson,0,-4,9+depth*depth*165,3+12*kick);c.restore()}
  disc(0,0,111+100*kick,crimson);disc(0,0,73+60*kick,ink)
 } else if(j===4){
  c.rotate(-.42+.13*sin(beat));for(let i=0;i<96;i++){let w=i*24-1180;c.beginPath();for(let k=0;k<76;k++){let z=k*26-1000,x=w+180*sin(z*.006+beat+w*.005)*exp(-abs(z)/620)*(1+kick);if(k)c.lineTo(x,z);else c.moveTo(x,z)}c.lineWidth=i%9===0?19:9;c.strokeStyle=i%9===0?crimson:ink;c.stroke()}
 } else {
  for(let i=0;i<11;i++){let r=60+130*i;arc(0,0,r,u+i*.9,u+i*.9+TAU*(1-ease(u*1.7-.18)),i%2?milk:crimson,7)}
  text('PULSE',0,0,348,milk,'center',900,'Helvetica Neue');disc(627,-108,43+6*kick,crimson);text('一 拍 之 间',0,243,55,milk,'center',700)
 }
 c.restore();c.globalCompositeOperation='multiply';fill(paper);c.globalCompositeOperation='source-over';
}
function roundBeat(t){return Math.floor(t)}
