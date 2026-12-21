const dark='#2b201c',red='#bd4020',tan='#f3e5c9';
function cup(x,y,r,co,angle){c.save();c.translate(x,y);c.rotate(angle);let shade=c.createRadialGradient(.31*r,.34*r,r*.25,.32*r,.35*r,r*1.36);shade.addColorStop(0,'#30130190');shade.addColorStop(1,'#35110000');disc(.32*r,.35*r,1.36*r,shade);c.beginPath();c.ellipse(1.04*r,0,.29*r,.24*r,0,0,TAU);c.strokeStyle='#fff5e6';c.lineWidth=.18*r;c.stroke();disc(0,0,r,grad(-r,-r,r,r,'#fffff4','#f7f0df','#cdac8e'));disc(0,0,r*.88,co);if(r>32){disc(0,0,r*.82,grad(-.2*r,-r,r*.15,r,'#562b15','#ab5723','#ed9c46'));for(let k=0;k<5;k++){c.beginPath();c.ellipse(0,(k-2)*.145*r,(.46-k*.066)*r,.173*r,.02,0,PI);c.lineWidth=r*.064;c.strokeStyle='#ffe3b1';c.stroke()}c.beginPath();c.moveTo(0,-r*.33);c.quadraticCurveTo(-.04*r,0,0,r*.47);c.stroke()};c.restore()}
function paint(j,t,d,q,T){let u=ease(t/.72),v=cl(t/d);fill(grad(0,0,W,H,'#fcf3df','#f7edd9','#eedfc2'));let left=j===0||j===1||j===2||j===8;
 text('一百杯之后',133,83,37,dark,'left',800);text('虚构小店   /   一日简账',1778,83,27,dark,'right',500);fill(dark,133,136,1646,2);
 if(left){let R=278+18*sin(t*.56);c.save();c.translate(511,511);c.rotate(.18*sin(T*.25));disc(4,11,R+47,'#d2bc9a');disc(0,0,R+48,grad(-300,-300,330,310,'#fffdf0','#dfceb6'));disc(0,0,R+10,'#e2cfb2');cup(0,0,R*.84,dark,-.52+u*.44);c.restore();if(j===2){for(let i=0;i<12;i++){let x=540+366*cos(i*.44+t*.09),y=513+344*sin(i*.44+t*.09);c.save();c.translate(x,y);c.rotate(i*2.2);c.scale(1,.61);disc(0,0,20,dark);fill('#b0714a',-17,-1,34,2);c.restore()}}}
 else{let r=rng(27);for(let i=0;i<100;i++){
   let x=154+75*(i%10),y=211+69*Math.floor(i/10),k=ease((t-.009*i)*3.1);let tone=(j===10||j===11)?(i>=75?red:dark):(i<60?'#c26537':i<90&&j>=6?'#b59672':dark);
   if(j===6){const material=cl((v-.21)/.32),fixed=cl((v-.57)/.29),taken=i<60?i<60*material:i<90&&i-60<30*fixed;
    tone=taken?(i<60?'#c26537':'#b59672'):dark;
    const distance=abs(i-(i<60?material*60:60+fixed*30));
    if(taken&&i<90&&distance<6)y-=12*sin(PI*distance/6);
   }
   cup(x,y,25*k+.01,tone,r()*2.1-.8);if((j===10||j===11)&&i>=75&&k>.97){c.beginPath();c.arc(x,y,30,-PI*.5,TAU*ease(t-1.1)-PI*.5);c.strokeStyle=red;c.lineWidth=2;c.stroke()}}
 }
 const x0=1030;let digit=q.metric,unit=j===10?'杯':'元',caption=q.title;
 if(j===6){let n1=Math.ceil(60*cl((v-.21)/.32)),n2=Math.ceil(30*cl((v-.57)/.29));digit=n1?String(1000-10*n1-10*n2):'1,000';caption=v<.21?'收款':v<.57?'扣掉材料':v<.86?'扣掉固定开销':'当天结余';}
 text(caption,x0,298,52,dark,'left',750);let font=digit.length>4?183:227;
 c.save();c.globalAlpha=.16+.84*u;text(digit,x0-10,541+50*(1-u),font,red,'left',800,'Helvetica Neue');let size=c.measureText(digit).width;text(unit,Math.min(1740,x0+size+36),584,52,dark,'left',500);c.restore();fill('#362114',x0,707,740,3);text(j===6&&v<.57?(v<.21?'100 杯  ×  10 元':'1,000  −  600'):q.formula,x0,788,40,dark,'left',600);
 for(let i=0;i<12;i++){fill(i===j?red:'#cbb697',133+i*138,886,i===j?57+v*65:45,4)}
 text(q.sub,960,977,44,dark,'center',600);c.globalCompositeOperation='multiply';fill(paper)
}