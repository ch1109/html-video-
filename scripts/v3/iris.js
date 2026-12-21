// Study of a fictional aperture ring. All machined surfaces are built from concentric profiles.
function metal(r,colors,rot=0){const m=c.createConicGradient(rot,0,0);colors.forEach((v,i)=>m.addColorStop(i/(colors.length-1),v));disc(0,0,r,m)}
function lens(z,t,aperture,zoom){c.save();c.scale(zoom,zoom);let cold=['#0d1115','#87857b','#f2eadd','#44494d','#171c1e','#54534b','#b2a08e','#5c5750','#0d1115'];let dark=['#050708','#14171b','#464d51','#161a1e','#050707','#393b39','#23211f','#060809','#050708'];
 metal(374,cold,z);metal(371,dark,z+.02);metal(358,cold,z);metal(356,dark,z);
 c.save();c.rotate(.11*t);for(let i=0;i<300;i++){c.rotate(TAU/300);let a=abs(cos(i*TAU/300-z+.6+.11*t));c.fillStyle='rgba(232,227,207,'+(.02+.38*a**7)+')';c.fillRect(-1.05,-356,2.1,23);fill('#040608b0',1.1,-356,1.2,23)}c.restore();
 metal(332,cold,z);disc(0,0,329,'#111418');metal(324,dark,z-.07);disc(0,0,304,'#06090c');
 c.save();c.rotate(-.26*t);for(let i=0;i<60;i++){c.rotate(TAU/60);fill(i===0?'#ef692b':'#dad8ce',-1,-319,i===0?5:1.5,i%5?5:12);if(i%5===0)text(String(5+i),0,-287,16,'#d2d2cb','center',500,'Helvetica Neue')}c.restore();
 metal(264,cold,z);metal(261,dark,z+.04);disc(0,0,250,'#02060a');c.save();c.beginPath();c.arc(0,0,244,0,TAU);c.clip();c.rotate(aperture*.005);
 for(let i=0;i<11;i++){c.rotate(TAU/11);let r=aperture;let g=grad(-50,-270,50,-r,'#747b7d','#20252b','#0d131a','#343f46');c.beginPath();c.moveTo(0,-r);c.bezierCurveTo(61,-r-5,187,-r-62,253,-261);c.lineTo(-109,-298);c.bezierCurveTo(-96,-150,-70,-r,0,-r);c.fillStyle=g;c.fill();c.strokeStyle='#777d80';c.lineWidth=.65;c.stroke()}
 c.restore();disc(0,0,aperture,'#040910');glow(1,-3,aperture,'#1e4b55','#04102200');glow(-80,-120,151,'#7b93cf66','#376cd200');glow(95,83,192,'#ce882b30','#99663300');glow(44,-59,40,'#7edfca6a','#83c8a000');disc(-110,-101,19,'#d5f5ff28');
 c.strokeStyle='#b7dae0b3';c.lineWidth=1.45;c.beginPath();c.arc(0,0,239,3.24,4.45);c.stroke();c.strokeStyle='#c49a6c78';c.beginPath();c.arc(0,0,228,.37,1.37);c.stroke();c.restore()}
function paint(j,t,d,q,T){let u=t/d,z=1.1+.9*sin(T*.58),r=64+108*ease(.5-.5*cos(T*1.047));fill(grad(0,0,1750,910,'#07090b','#1c2125','#0a0b10'));glow(1160+360*sin(.27*T),429,890,'#5662726e','#23263400');
 c.save();if(j===0){c.translate(1210-200*u,1090-153*u);lens(z,T,r,2.73-.53*ease(u))}
 if(j===1){c.translate(1020+160*cos(PI*u),552);c.rotate(-.27);c.scale(.71+.29*ease(u),1);lens(z,T,r,1.48-.23*u)}
 if(j===2){c.translate(801+260*u,527);lens(z,T,r,2.4-.56*ease(u))}
 if(j===3){c.translate(1340-95*ease(u),540);c.shadowBlur=82;c.shadowColor='#000b';disc(0,8,367,'#06090d');c.shadowBlur=0;lens(z,T,r,1.06-.07*u)}c.restore();
 if(j===0){text('I R I S    /    0 1',116,110,36,'#e9e2d5','left',400,'Helvetica Neue')}
 if(j===3){c.globalAlpha=ease(u*3);text('IRIS',137,433,191,'#efede4','left',300,'Helvetica Neue');fill('#d7844f',147,567,94+126*ease(u),3);text(q.line,147,651,44,'#d4d1c7','left',400,'Songti SC');text('虚构镜头设计     /     01',147,902,26,'#a5a9ad','left');c.globalAlpha=1}
 c.globalCompositeOperation='soft-light';fill(paper)
}