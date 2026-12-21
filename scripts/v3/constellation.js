function frame(t){
 fill('#060d21');glow(1090,535,825,'#1a536996','#0c152400');const r=rng(),phase=ease((t-1.4)/3.3),a=t*.71;
 c.globalCompositeOperation='lighter';for(let i=0;i<3400;i++){
  let s=i/3400,b=TAU*s*15,d=110+r()*260,az=r()*TAU,ox=d*cos(az)*2,oy=d*sin(az),u=TAU*s*3;
  let X=(265+111*cos(u*3))*cos(u*2),Z=(265+111*cos(u*3))*sin(u*2),Y=185*sin(u*3),x=X*cos(a)-Z*sin(a),z=X*sin(a)+Z*cos(a),y=Y*cos(.71)-z*sin(.71),f=1170/(1080+z*cos(.71)+Y*sin(.71));let k=ease((phase-.28*r())/.72);
  x=960+lerp(ox+cos(b+t*2)*90,f*x,k);y=540+lerp(oy+sin(b+t*2)*90,f*y,k);c.globalAlpha=.3+.7*r();disc(x,y,.5+f*2.1*r(),i%13?'#39dee5':'#ff7540');if(i%13===0)glow(x,y,24*f,'#df5b1840')
 }c.globalAlpha=1;c.globalCompositeOperation='source-over';text('聚    散',130,130,45,'#eddfb9','left',500,'Songti SC');text('粒子习作     /     01',1790,969,24,'#c0cabe','right')
}