function frame(t){
 const k=ease((t-cut+.1)*2.8);fill('#f4e7cf');fill('#261b20',130,124,1660,3);text('一百杯咖啡的账',130,78,34,'#24191a','left',700);text('01   /   每杯十元',1790,78,28,'#774b3e','right');
 for(let j=0;j<100;j++){const x=170+75*(j%10),y=206+70*(j/10|0);let r=ease((t-.35-j*.014)*4);c.save();c.translate(x,y);c.scale(r,r);disc(0,4,29,'#dfcab0');disc(20,0,10,'#fff9ee');disc(0,0,27,'#fff9ee');disc(0,0,21,j<60&&t>cut+j*.014?'#da5223':'#412318');c.beginPath();c.ellipse(2,-4,14,8,-.5,0,TAU);c.fillStyle='#fff0c448';c.fill();c.restore()}
 text(t<cut?'营业收入':'原料和包装',1030,330,52,'#5b3429','left',600);text(t<cut?'1,000':'−600',1018,563,204,t<cut?'#281920':'#ce4621','left',800,'Helvetica Neue');text('元',1710,601,53,'#271918');fill('#38221a',1030,748,722,4);fill('#db5029',1030,744,434*k,12);text(t<cut?'100 杯  ×  10 元':'100 杯  ×  6 元',1030,824,48,'#38221a','left',600);
 text(t<.42?'':t<cut?'卖出一百杯，收了一千元。':'每杯六元的成本，先扣六百。',960,990,42,'#40201b');c.globalCompositeOperation='multiply';fill(paper)
}