"use strict";
function drawHUD(){
 const c=$('hud').getContext('2d'),W=innerWidth,H=innerHeight,X=W/2,Y=H/2,s=clamp(Math.min(W/1270,H/720),.71,1.66),u=W/s,h=H/s;
 const ivory='#fff9e9',orange='#ff8b38',mint='#61ffe0',red='#ff5445',dim='rgba(8,21,30,.78)',blue='#65ceff',ink='#091721';
 c.setTransform(viewSizer,0,0,viewSizer,0,0);c.clearRect(0,0,W,H);c.textBaseline='middle';
 function rect(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
 function line(x,y,a,b,color,width=1){c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.strokeStyle=color;c.lineWidth=width;c.stroke()}
 function arc(x,y,r,col,stroke=0,a=0,b=TAU){
  c.beginPath();c.arc(x,y,r,a,b);
  if(stroke){c.lineWidth=stroke;c.strokeStyle=col;c.stroke()}else{c.fillStyle=col;c.fill()}
 }
 function txt(str,x,y,size,color=ivory,align='center',en=false,sh=false){
  c.direction=en?'ltr':'rtl';c.textAlign=align;c.font=(en?'normal ':'800 ')+size+'px '+(en?'Barlow, sans-serif':'Vazir, Tahoma, sans-serif');
  if(sh){c.shadowColor='#080c11';c.shadowBlur=4;c.shadowOffsetY=1}c.fillStyle=color;c.fillText(str,x,y);if(sh){c.shadowBlur=c.shadowOffsetY=0}
 }
 function poly(coords,col){c.fillStyle=col;c.beginPath();for(let i=0;i<coords.length;i+=2)c.lineTo(coords[i],coords[i+1]);c.closePath();c.fill()}
 function plate(x,y,w,h,col=dim){poly([x,y,x+w,y,x+w,y+h-8,x+w-8,y+h,x,y+h],col)}
 function marker(x,y,col,q=7){
  c.save();c.translate(x,y);c.rotate(PI/4);rect(-q,-q,q*2,q*2,dim);c.strokeStyle=col;c.lineWidth=1.6;c.strokeRect(-q,-q,q*2,q*2);rect(-2,-2,4,4,col);c.restore()
 }
 function project(pos){
  const pt=pos.clone().project(cam);
  if(pt.z>1||pt.z<0||Math.abs(pt.x)>1.2||Math.abs(pt.y)>1.2)return null;
  return [(1+pt.x)*X,(1-pt.y)*Y]
 }
 function markAt(p,y,col,showDist=true){
  const pt=project(targetPos(p,y));if(!pt)return;
  marker(pt[0],pt[1],col,6*s);
  if(showDist)txt(Math.round(dist2(P,p))+' m',pt[0],pt[1]-19*s,15*s,col,'center',true,true)
 }
 const shade=c.createRadialGradient(X,Y,H*.22,X,Y,W*.62);
 shade.addColorStop(0,'#00000000');shade.addColorStop(1,'#05132479');rect(0,0,W,H,shade);
 if(P.ouch>0||P.hp<36){
  let g=c.createRadialGradient(X,Y,H*.26,X,Y,W*.56);
  g.addColorStop(0,'#bd020000');g.addColorStop(1,'rgba(200,20,5,'+Math.min(.95,P.ouch*1.65+(P.hp<36?.22+Math.sin(run.t*6)*.084:0))+')');rect(0,0,W,H,g)
 }
 const scope=!visibleGun;
 if(P.focus>0){
  const g=c.createRadialGradient(X,Y,H*.22,X,Y,W*.6);
  g.addColorStop(0,'#31dfe600');g.addColorStop(1,'#0dc5de85');rect(0,0,W,H,g);
  c.save();c.translate(X,Y);
  for(let n=0;n<56;n++){let a=n*2.39,t=H*(.49+((P.focus*1.6+n*.719)%1)*.43);
   line(Math.cos(a)*t,Math.sin(a)*t,Math.cos(a)*(t+37),Math.sin(a)*(t+37),'#b2ffff4d',1.45)}
  c.restore()
 }
 if(P.scan>4.18)arc(X,Y,Math.max(0,5.1-P.scan)*W,mint,2);
 for(let e of run.enemies){
  if(e.dead)continue;
  const ht=e.air?.7:2.08*e.size,pt=project(targetPos(e,ht));
  if(!pt)continue;
  let [x,y]=pt;
  if(e.seen&&e.visibleFor>0&&!e.boss){rect(x-19*s,y-5*s,38*s,4*s,ink);rect(x-18*s,y-4*s,36*s*e.hp/e.max,2*s,red)}
  if(P.scan>0||e.sniper||e.boss||e.objective&&!run.arena&&run.m.type!=='hunt'){
   if(!scope||dist2(P,e)>12)markAt(e,ht+.35,red,P.scan>0)
  }else if(e.seen&&dist2(e,P)<36){
   poly([x-4*s,y-13*s,x,y-8*s,x+4*s,y-13*s],red)
  }
 }
 for(let o of run.stuff)if(o.type!=='barrel'&&!(o.type==='hold'&&run.exit))markAt(o,o.type==='jam'||o.type==='hold'?3.26:o.type==='exit'?2.15:o.type==='drop'?1:1.93,o.type==='jam'?orange:mint,o.type!=='drop');
 for(let p of run.pop){
  const xy=project(p.pos);if(!xy)continue;c.globalAlpha=clamp(p.t*3,0,1);
  txt(p.n,xy[0]+s*(15+35*(.67-p.t)),xy[1]-s*(12+53*(.67-p.t)),(p.head?24:19)*s,p.head?orange:ivory,'center',true,true);c.globalAlpha=1
 }
 if(scope){
  const r=Math.min(W*.431,H*.456);
  c.beginPath();c.rect(0,0,W,H);c.arc(X,Y,r,0,TAU,true);c.fillStyle='rgba(1,6,9,.974)';c.fill('evenodd');
  const g=c.createRadialGradient(X,Y,r*.69,X,Y,r);g.addColorStop(0,'#061b2700');g.addColorStop(1,'#061b2799');arc(X,Y,r,g);
  arc(X,Y,r,ink,10);arc(X,Y,r+6,'#5e6158',1);arc(X,Y,r*.91,'#bcdde44f',1);
  for(let i of [-1,1]){
   line(X+4*i,Y,X+r*i,Y,'#0e141b',1.3);line(X,Y+4*i,X,Y+r*i,'#0e141b',1.3);
   line(X+i*r*.53,Y,X+i*r,Y,'#080d13',4);line(X,Y+i*r*.63,X,Y+i*r,'#080d13',4);
   for(let j=1;j<=7;j++){
    let t=j*r*.071*i,l=(j%2?3:6)*s;
    line(X+t,Y-l,X+t,Y+l,ink,1.5);line(X-l,Y+t,X+l,Y+t,ink,1.5)
   }
  }
  arc(X,Y,2*s,'#fe431b');txt('ZOOM   '+gun.zoom+'×',X+r*.43,Y+r*.28,17*s,ivory,'center',true,true);
  txt(P.steady?'نفس حبس شد':'حبس نفس   Shift',X,Y+r*.76,13*s,ivory,'center',false,true);
  rect(X-48*s,Y+r*.81,96*s,3*s,ink);rect(X-48*s,Y+r*.81,24*P.breath*s,3*s,mint)
 }else if(P.aim<.75&&P.sprint<.6&&!P.reload&&!P.inspect&&!P.swap&&!P.grenadeTime){
  const g=(7+P.bloom*4+P.walk*3+(P.index===2?10:0))*(1-P.aim)*s;
  for(let a=0;a<4;a++){
   let x=Math.cos(a*HALF),y=Math.sin(a*HALF);
   for(let i of [0,1])line(X+x*g,Y+y*g,X+x*(g+7*s),Y+y*(g+7*s),i?ivory:'#121c26a6',(i?1.8:3.75)*s)
  }
  arc(X,Y,1.6*s,ivory)
 }else if(P.aim>.75)arc(X,Y,2*s,'#ff401e');
 if(gun.grip===2&&!P.reload&&!P.inspect&&!scope&&P.aim<.4){line(X+W*.064,Y+H*.154,X,Y,'#f329224a',1.55);arc(X,Y,3*s,red)}
 if(P.hit>0)for(let i=0;i<4;i++){let x=i%2?1:-1,y=i>1?1:-1;line(X+x*5*s,Y+y*5*s,X+x*14*s,Y+y*14*s,P.killHit?red:P.head?orange:ivory,2.38*s)}
 for(const a of run.threats){c.globalAlpha=Math.min(1,a.t*2);let angle=a.angle-P.yaw-HALF;arc(X,Y,H*.24,'#ff2a25',5*s,angle-.27,angle+.27);c.globalAlpha=1}
 c.save();c.scale(s,s);
 let cx=u/2,cy=h/2;
 // Navigation and mission
 if(!scope){
  c.save();c.translate(103,103);arc(0,0,78,'rgba(6,20,27,.77)');arc(0,0,78,'#e3f6eb7a',1);arc(0,0,52,'#d7eff323',1);arc(0,0,26,'#d7eff323',1);
  c.save();c.beginPath();c.arc(0,0,76,0,TAU);c.clip();c.rotate(-P.yaw);let sc=2.58;
  for(let b of world.walls)if(b.lo<1.6)rect((b.x1-P.x)*sc,(b.z1-P.z)*sc,(b.x2-b.x1)*sc+.51,(b.z2-b.z1)*sc+.51,'#a4bbc567');
  for(let o of [...run.stuff,...run.enemies]){
   if(o.dead||o.type==='barrel'||(o.type==='hold'&&run.exit))continue;
   let dx=(o.x-P.x)*sc,dz=(o.z-P.z)*sc,mul=Math.min(1,70/Math.hypot(dx,dz));dx*=mul;dz*=mul;
   if(o.legs){arc(dx,dz,o.boss?5.2:3.3,o.objective?'#ff6045':'#e83730');if(o.objective)arc(dx,dz,5.35,'#ffd7a999',1)}
   else marker(dx,dz,o.type==='jam'?orange:mint,o.type==='drop'?2:4.7)
  }
  c.restore();poly([0,2,-32,-65,32,-65],'#ffffff13');poly([0,-9,6.5,6,0,3,-6.5,6],ivory);txt('N',-68*Math.sin(P.yaw),-68*Math.cos(P.yaw),13,ivory,'center',true,true);c.restore();
  let yaw=(P.yaw*180/PI%360+360)%360;
  for(let j=Math.floor(yaw/5)-9;j<=Math.floor(yaw/5)+9;j++){
   let x=cx+(j*5-yaw)*4.08,alpha=1-Math.abs(x-cx)/215;
   c.globalAlpha=alpha;rect(x,26,1.5,j%3?5:10,ivory);if(j%3===0)txt(j%9===0?['N','NE','E','SE','S','SW','W','NW'][((j/9)%8+8)%8]:(j*5+360)%360,x,48,14,ivory,'center',true,true)
  }
  c.globalAlpha=1;poly([cx-5,15,cx,22,cx+5,15],orange);
  for(let [i,f] of run.feeds.entries()){c.globalAlpha=clamp(f.t*2,0,1);txt(f.kind+'   +'+fa(f.score),u-36,141+28*i,16,f.head?orange:ivory,'right',false,true)}
  c.globalAlpha=1
 }
 const task=run.exit?'به نقطهٔ خروج برس و E را بزن':run.arena?(run.wait>0?'موج بعدی تا '+fa(Math.ceil(run.wait))+' ثانیه':'موج '+fa(run.wave)+' را پاک‌سازی کن'):run.m.type==='boss'&&run.progress===2?'نگهبان را نابود کن':run.m.task;
 let px=u-26;
 plate(px-333,25,333,91);rect(px-3,25,3,83,run.exit?mint:orange);
 txt((run.arena?'بقا':'عملیات '+fa(num(run.id+1)))+'   /   '+run.m.title,px-17,47,15,run.exit?mint:orange,'right');
 txt(task,px-17,76,15,ivory,'right');txt(clock(run.elapsed),px-313,47,18,'#c8d0d4','left',true);
 let q=run.progress/run.total;
 rect(px-310,99,235,4,'#58636b');rect(px-310,99,235*clamp(q,0,1),4,run.zone||run.exit?mint:orange);
 txt((run.m.type==='hold'&&!run.arena?Math.floor(q*100)+'%':Math.floor(run.progress)+' / '+run.total),px-17,101,17,ivory,'right',true);
 if(run.boss&&!run.boss.dead){
  let b=run.boss;rect(cx-159,83,318,7,dim);rect(cx-158,84,316*b.hp/b.max,5,b.shield?blue:red);
  txt(b.shield?'سپر نگهبان فعال است':'نگهبان',cx,71,13,ivory,'center',false,true)
 }
 if(run.toasts.length&&!scope){
  const {m,t}=run.toasts[0];c.save();c.globalAlpha=clamp(Math.min(t*3,(2.55-t)*6),0,1);c.translate(cx,run.boss?145:116);
  poly([-122,-20,122,-20,106,23,-106,23],dim);marker(-90,1,'#ffce60',11);txt('مدال   '+m[1],9,2,17,'#ffce60');c.restore()
 }
 // Health, inventory, abilities
 plate(26,h-101,249,75);rect(26,h-101,4,75,P.hp<36?red:mint);txt(Math.ceil(P.hp),64,h-61,40,P.hp<36?red:ivory,'center',true);
 rect(103,h-61,152,12,'#444a4a');rect(103,h-61,152*P.hp/100,12,P.hp<36?red:'#f5f4e3');
 for(let i=1;i<10;i++)rect(103+i*15.2,h-61,1.4,12,dim);
 rect(103,h-77,152,7,'#3b5059');rect(103,h-77,152*P.armor/50,7,blue);
 if(!scope){
  if(P.focus>0||P.energy===100){
   const ratio=P.focus>0?P.focus/4.2:1;
   plate(26,h-140,194,30);
   txt(P.focus>0?'تمرکز':'تمرکز آماده',207,h-125,13,mint,'right');
   txt('Q',44,h-125,17,ivory,'center',true);rect(60,h-127,64,4,'#33444d');rect(60,h-127,64*ratio,4,mint)
  }else if(P.energy>0)rect(26,h-107,249*P.energy/100,3,mint);
  txt('G',306,h-74,17,ivory,'center',true,true);txt('F',366,h-74,17,ivory,'center',true,true);
  for(let [x,v,co,top] of [[306,P.grenades,orange,P.grenades/3],[366,P.scanCD>0?Math.ceil(P.scanCD):'◉',P.scanCD?ivory:mint,1-P.scanCD/16]]){
   arc(x,h-44,17.4,dim);arc(x,h-44,17.4,co,2.24,-HALF,-HALF+TAU*top);txt(v,x,h-44,19,co,'center',true)
  }
 }
 let ammo=P.mags[P.index],low=ammo<=gun.capacity*.25;
 plate(u-282,h-112,256,86);rect(u-29,h-112,3,78,orange);
 txt(gun.en,u-260,h-78,26,ivory,'left',true);txt(gun.class,u-260,h-53,15,orange,'left',true);
 txt(num(ammo),u-131,h-76,48,low?red:ivory,'center',true);txt('/  '+P.res[P.index],u-51,h-69,21,'#c0c6c6','right',true);
 for(let i=0;i<gun.capacity;i++)rect(u-258+i*(207/gun.capacity),h-41,Math.max(1,207/gun.capacity-1.42),5,i<ammo?low?red:orange:'#566068');
 if(P.reload){arc(cx,cy+48,13,'#0006',3);arc(cx,cy+48,13,ivory,3,-HALF,-HALF+TAU*(1-P.reload/gun.load));txt('تعویض خشاب',cx,cy+81,13,ivory,'center',false,true)}
 else if(low&&!scope)txt(ammo||P.res[P.index]?'R   تعویض خشاب':'سلاح را عوض کن',cx,cy+73,14,orange,'center',false,true);
 if(run.hint){plate(cx-107,cy+93,214,44);txt('E',cx-82,cy+116,24,mint,'center',true);txt(run.hint,cx+15,cy+116,16)}
 if(run.msgTime>0&&!scope)txt(run.msg,cx,cy-99,21,ivory,'center',false,true);
 if(run.radioT>0&&!scope&&!run.hint&&u>1040){
  c.globalAlpha=clamp(run.radioT*2,0,1);plate(cx-214,h-91,428,49);rect(cx+210,h-91,4,41,mint);txt(run.radio,cx,h-66,14,ivory);c.globalAlpha=1
 }
 if(run.openTime>0&&!scope&&!run.arena){c.globalAlpha=clamp(run.openTime*2,0,1);txt(run.m.en,cx,cy-119,35,ivory,'center',true,true);c.globalAlpha=1}
 c.restore()
}
