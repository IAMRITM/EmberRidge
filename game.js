"use strict";
let mode='menu',world,cam,renderer,view,viewCam,run,P,held,gun,mouseL=false,mouseR=false,keys={},mouseX=0,mouseY=0,simTime=0,lastTick=0,viewSizer=1,visibleGun=true,aimSwitch=false,uiDirty=0;
const levelMult=()=>[.58,1,1.42][cfg.level],dist2=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const targetPos=(e,h=0)=>V(e.x,e.y+h,e.z),eye=()=>V(P.x,P.y+P.eye,P.z),rand=(min,max)=>min+Math.random()*(max-min);
function createRenderer(){
 if(renderer)return true;
 try{
  renderer=new T.WebGLRenderer({canvas:$('game'),antialias:true,alpha:true,powerPreference:'high-performance'});
  renderer.setClearColor(0,0);renderer.autoClear=false;renderer.shadowMap.type=T.PCFSoftShadowMap;
  cam=new T.PerspectiveCamera(73,innerWidth/innerHeight,.055,242);cam.rotation.order='YXZ';
  viewCam=new T.PerspectiveCamera(61,innerWidth/innerHeight,.019,6);view=new T.Scene();
  view.add(new T.HemisphereLight(0xfff6e5,0xaac6ff,1.87));
  const beam=new T.DirectionalLight(0xffebce,2.1);beam.position.set(-2,2,-1);view.add(beam);
  const edge=new T.DirectionalLight(0xbdeaff,1.2);edge.position.set(-2,.1,2.5);view.add(edge);
  resizeAll();return true
 }catch(e){console.error(e);alert('برای اجرای بازی پشتیبانی WebGL لازم است. شتاب گرافیکی مرورگر را فعال کن و دوباره وارد شو.');return false}
}
function resizeAll(){
 let w=innerWidth,h=innerHeight;
 if(renderer){
  const res=Math.min(devicePixelRatio,[.72,1,1.55][cfg.quality],Math.sqrt([940000,1960000,3580000][cfg.quality]/(w*h)));
  renderer.setPixelRatio(res);renderer.setSize(w,h,false);renderer.shadowMap.enabled=cfg.quality>0;
  if(world)world.sun.shadow.needsUpdate=true;
  cam.aspect=viewCam.aspect=w/h;viewCam.fov=cam.aspect<1.38?72:61;viewCam.updateProjectionMatrix();cam.updateProjectionMatrix();
 }
 const el=$('hud');viewSizer=Math.min(1.7,devicePixelRatio);el.width=w*viewSizer;el.height=h*viewSizer;
}
function clearInput(){keys={};mouseL=mouseR=aimSwitch=false;mouseX=mouseY=0}
function unload(){
 if(world){disposeGroup(world.scene);world=null}
 if(held){disposeGroup(held.root);held=null}
 run=null;clearInput();if(renderer)renderer.renderLists.dispose()
}
function beginMap(id,arena=false){
 if(!createRenderer())return false;
 unload();world=buildWorld(id);const {m,D}=world;
 P={x:0,z:D-4,y:0,dx:0,dz:0,dy:0,eye:1.67,yaw:0,pitch:0,hp:100,armor:50,armorWait:0,ground:true,crouch:0,sprint:0,slide:0,slideCD:0,bob:0,feet:0,walk:0,land:0,focus:0,energy:0,
 aim:0,kick:0,kickX:0,kickCam:0,bloom:0,shake:0,flash:0,hit:0,ouch:0,warn:0,charge:0,reload:0,inspect:0,swap:.54,switchTo:-1,index:profile.gun,
 mags:GUNS.map((g,i)=>stats(i).capacity),res:GUNS.map((g,i)=>stats(i).capacity*5),grenades:3,grenadeTime:0,scan:0,scanCD:0,cd:0,breath:4,steady:false};
 run={id,m,arena,lowLevel:cfg.level,enemies:[],stuff:[],shots:[],debris:[],sparks:[],traces:[],pop:[],chips:[],feeds:[],medals:[],toasts:[],chain:[],threats:[],elapsed:0,t:0,nav:navigation(),wave:0,wait:-1,progress:0,kills:0,heads:0,score:0,ammoUsed:0,hits:0,damage:0,slomo:0,ending:false,exit:false,openTime:1.4,nextSpawn:5,zone:false,radio:arena?'گشت‌ها موج‌به‌موج می‌رسند. بین موج‌ها مهمات می‌گیری.':m.radio,radioT:7,bar:0,hint:'',msg:'',msgTime:0,streak:0};
 run.ship=dropship(world.scene);run.ship.fly(0,null,0);
 for(let a of world.props)place('barrel',a[0],a[1]);
 equip(P.index);P.swap=.61;
 if(arena)waveStart();else setupObjective();
 run.nav.sync(P.x,P.z);
 updateCamera(0);animateGun(0);resizeAll();save();return true
}
function equip(i){
 if(held)disposeGroup(held.root);held=weaponModel(i);view.add(held.root);gun=held.w;P.index=i;P.reload=0;P.inspect=0;P.flash=0;P.bloom=0;
}
function changeGun(i){
 if(P.swap>0||P.index===i||P.grenadeTime>0)return;
 P.swap=.48;P.switchTo=i;P.inspect=0;P.reload=0;aimSwitch=false;sound.cue('lock',.59)
}
function recharge(){
 if(P.reload||P.mags[P.index]>=gun.capacity||!P.res[P.index]||P.swap>0||P.grenadeTime>0)return;
 P.reload=gun.load;P.inspect=0;aimSwitch=false;sound.cue('lock')
}
function scan(){
 if(P.scanCD>0)return;P.scan=5.1;P.scanCD=16;sound.cue('scan');say('ردیابی فعال شد',1.25)
}
function focusMode(){
 if(P.focus>0)return;
 if(P.energy<100){say('برای شارژ تمرکز دشمن‌ها را بزن',1.22);return}
 P.focus=4.2;P.energy=0;sound.cue('focus')
}
function grenade(){
 if(P.grenades<1||P.grenadeTime>0||P.swap>0)return;
 P.grenades--;P.grenadeTime=.61;P.reload=P.inspect=0;
 const dir=cam.getWorldDirection(V());dir.y+=.23;dir.normalize();projectile('frag',eye(),dir,20,155,1.48);sound.cue('lock',.7)
}
function place(type,x,z,y=0){
 const model=deviceModel(type),o={...model,type,x,z,y,hp:type==='barrel'?20:type==='jam'?92:1,dead:false,t:Math.random()*5};
 world.scene.add(model.root);model.root.position.set(x,y,z);run.stuff.push(o);return o
}
function spawn(type,x,z,y=0,objective=false){
 const model=enemyModel(type),air=type==='drone',sniper=type==='sniper',boss=type==='boss',heavy=type==='heavy',rush=type==='rush';
 const hp=(boss?1360:heavy?250:sniper?96:rush?66:air?58:88)*(run.arena?1+Math.min(run.wave-1,15)*.086:1);
 if(!air&&!sniper)[x,z]=run.nav.spot(x,z);
 const e={...model,x,y,z,type,air,sniper,boss,heavy,rush,objective,ground:true,dy:0,hp,max:hp,fire:rand(.8,2.1),stun:0,glint:0,wind:0,flash:0,seed:rand(0,6),age:0,phase:0,dead:false,seen:false,visibleFor:0,side:Math.random()<.5?-1:1,strafe:rand(1,2.3),los:0,shield:boss&&run.m.type==='boss'&&!run.arena};
 if(air)e.y=4.5;
 const center=V(x,e.y,z);world.scene.add(e.root);e.root.position.copy(center);e.root.rotation.y=Math.atan2(P.x-x,P.z-z);e.shadow=shadow(world.scene,x,y,z,air?1.63:e.size*1.67,air?1.43:e.size*1.63);
 if(e.shield){const q=owned(new T.MeshBasicMaterial({color:0xff7539,transparent:true,opacity:.37,wireframe:true}));e.bubble=mesh(e.body,sph,q,0,1.04,0,1,1.33,1)}
 run.enemies.push(e);return e
}
function randomEnemy(type){
 let [x,z]=[0,0];for(let j=0;j<20;j++){[x,z]=run.nav.spot(rand(-world.R+2,world.R-2),rand(-world.D+2,world.D-2));if(dist2(P,{x,z})>14&&run.enemies.every(q=>dist2(q,{x,z})>2.8))break}
 return spawn(type||(['guard','guard','rush','drone','guard','heavy'][Math.floor(Math.random()*(run.id>4||run.wave>2?6:5))]),x,z);
}
function setupObjective(){
 const m=run.m;
 if(m.type==='hunt'){
  for(let [t,x,z] of [['guard',-3,10],['guard',7,8],['rush',-16,3],['guard',13,-6],['guard',-10,-9],['drone',-4,-13],['guard',4,-20]])spawn(t,x,z,0,true);
  run.total=m.n;return
 }
 for(let [x,z] of m.points){
  if(m.type==='snipers')spawn('sniper',x,z,5.2,true);
  else if(m.type==='elite')spawn('heavy',x,z,0,true);
  else if(m.type==='drones')spawn('drone',x,z,4.7,true);
  else place(m.type==='boss'?'jam':m.type,x,z);
 }
 run.total=m.n||m.points.length;
 if(m.type==='boss'){run.boss=spawn('boss',0,-16,0,true);run.total++}
 for(let i=0;i<([0,5,4,5,6,6,7,7,5,5][run.id]);i++)randomEnemy(i===1?'rush':i===2?'drone':'guard')
}
function waveStart(){
 run.wave++;run.wait=-1;run.total=Math.min(19,run.wave*2+3);run.progress=0;
 for(let j=0;j<run.total;j++){let e=randomEnemy(j===0&&run.wave%5===0?'boss':null);e.objective=true}
 say('موج '+fa(run.wave),2.2);sound.cue('alarm',.48);
}
function say(s,t=2){run.msg=s;run.msgTime=t}
function award(id){
 if(profile.medals.includes(id))return;
 profile.medals.push(id);const m=MEDALS.find(v=>v[0]===id);run.medals.push(m);run.toasts.push({m,t:2.55});profile.xp+=160;save()
}
function advance(){
 if(run.exit||run.ending)return;
 run.progress++;
 if(run.m.type==='boss'&&!run.arena&&run.progress===2){run.boss.shield=false;run.boss.bubble.visible=false;say('سپر نگهبان فرو ریخت',3);sound.cue('alarm')}
 if(run.progress<run.total)return;
 if(run.arena){
  if(run.wave>=5)award('wave');run.wait=5;refill(60);P.grenades=3;P.armor=50;
  if(!profile.best[run.id]||run.wave>profile.best[run.id])profile.best[run.id]=run.wave;
  run.score+=250;profile.xp+=80;save();return
 }
 run.exit=true;run.slomo=.48;run.evac={at:run.t,x:run.m.exit[0],z:run.m.exit[1]};place('exit',...run.m.exit);run.radio='مسیر امن باز شد. به حلقهٔ فیروزه‌ای برس و E را بزن.';run.radioT=6;
 say('هدف تکمیل شد',2.2);sound.cue('award')
}
function refill(amount=31){
 for(let i=0;i<5;i++){let c=stats(i).capacity;P.res[i]=Math.min(c*6,P.res[i]+Math.ceil(c*1.5))}
 P.hp=Math.min(100,P.hp+amount);P.grenades=Math.min(3,P.grenades+1);sound.cue('pickup')
}
function finish(success){
 if(run.ending)return;run.ending=true;run.success=success;
 if(success){
  award('win');if(run.damage===0)award('clean');if(run.elapsed<60)award('speed');if(run.lowLevel===2)award('hard');
  run.score+=500;profile.xp+=300;
  let last=profile.wins[run.id];profile.wins[run.id]={time:Math.min(run.elapsed,last?.time??Infinity),score:Math.max(run.score,last?.score||0)};
  if(Object.keys(profile.wins).length===10)award('all');
  profile.map=run.id===9?0:run.id+1
 }
 save();sound.cue(success?'win':'loss');showEnd()
}
function objectiveTick(dt){
 if(run.arena){
  if(run.wait>0){run.wait-=dt;if(run.wait<=0)waveStart()}
  if(keys.KeyE&&run.wait>0){keys.KeyE=false;waveStart()}return
 }
 run.zone=false;run.hint='';run.bar=0;
 for(const o of run.stuff){
  if(o.dead)continue;
  const d=dist2(o,P),dy=Math.abs(o.y-P.y);
  if(o.type==='drop'&&d<1.72&&dy<2.1){o.dead=true;refill();say('سلامت و مهمات دریافت شد',1.5)}
  if(o.type==='hold'&&!run.exit&&d<=5.25&&dy<2.25){
   run.zone=true;run.progress+=dt;
   if(run.progress>=run.total){run.progress=run.total-1;advance()}
  }
  if((o.type==='collect'||o.type==='exit')&&d<(o.type==='exit'?3:2.6)&&dy<2.2){
   run.hint=o.type==='exit'?'خروج از منطقه':'برداشتن هسته';
   if(keys.KeyE){keys.KeyE=false;if(o.type==='exit'){finish(true);return}o.dead=true;sound.cue('pickup');advance();run.hint='';break}
  }
 }
 if(!run.exit&&['hold','collect','jam','boss'].includes(run.m.type)){
  run.nextSpawn-=dt;if(run.nextSpawn<=0){run.nextSpawn=run.m.type==='hold'?3.45:8.5;if(run.enemies.length<(run.m.type==='hold'?8:6))randomEnemy()}
 }
}
function line(a,b,c=0xffde81,width=.014,t=.075){
 const len=a.distanceTo(b);if(len<.01)return;
 const m=box(world.scene,c,(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,width,width,len,false);m.lookAt(b);
 run.traces.push({m,t,max:t,width})
}
function burst(pos,color,n=8,power=4,gravity=11){
 for(let k=0;k<n&&run.sparks.length<165;k++){
  const m=mesh(world.scene,k%2?stone:diamond,k%3?color:0xffe6a8,pos.x,pos.y,pos.z,1,1,1,false);
  const a=Math.random()*TAU,v=Math.random()*power,t=rand(.14,.55);
  run.sparks.push({m,v:V(Math.cos(a)*v,rand(.1,power),Math.sin(a)*v),t,max:t,s:rand(.021,.097)*Math.min(1.7,power/4),gravity})
 }
}
function explode(pos,dmg,radius,color=0xff8122,friendly=true){
 sound.cue('boom',clamp(16/pos.distanceTo(eye()),.18,1));
 burst(pos,color,25,9);
 let a=mesh(world.scene,sph,color,pos.x,pos.y,pos.z,.4,.4,.4,false);
 run.sparks.push({m:a,v:V(),t:.22,max:.22,s:radius*.43,gravity:0,blast:true});
 let d=eye().distanceTo(pos);if(d<14)P.shake+=Math.max(0,1-d/14);
 for(let e of run.enemies){
  if(e.dead)continue;let q=targetPos(e,e.air?0:e.size),k=q.distanceTo(pos);
  if(k<radius&&visible(pos,q))damageEnemy(e,dmg*(1-.69*k/radius),false,q,true,color===0x45caff?4:-1)
 }
 for(let o of run.stuff)if(!o.dead&&['barrel','jam'].includes(o.type)){
  let q=targetPos(o,.72);if(q.distanceTo(pos)<radius&&visible(pos,q))damageProp(o,dmg)
 }
 if(d<radius*.74&&visible(pos,eye()))hurt(Math.min(friendly?26:44,dmg*.26)*(1-d/radius),pos)
}
function damageProp(o,n){
 if(o.dead)return;o.hp-=n;P.hit=.135;
 if(o.hp<=0){
  o.dead=true;if(o.type==='jam'){advance();run.score+=120}
  explode(targetPos(o,.84),o.type==='jam'?74:145,o.type==='jam'?3.26:5.76,0xff8425,false)
 }
}
function damageEnemy(e,n,head,pos,blast,index){
 if(e.dead)return;
 if(e.shield){burst(pos,0x55dbff,6);say('ابتدا دو قفل نارنجی را بزن',1.45);return}
 const dmg=n*(head?2.45:1);e.hp-=dmg;e.stun=Math.min(.132,n*.002);e.visibleFor=2.2;e.glint=.079;
 P.hit=.149;P.head=head;P.killHit=e.hp<=0;
 burst(pos,head?0xff5322:0xffb655,4,3);
 run.pop.push({pos:pos.clone().add(V(.15,.16,0)),n:Math.round(dmg),head,t:.67});
 if(e.hp>0){sound.cue('hit',.68);return}
 e.dead=true;run.kills++;profile.kills++;
 if(!P.focus&&P.energy<100){P.energy=Math.min(100,P.energy+(head?50:34));if(P.energy===100){say('تمرکز آماده است   •   Q',2);sound.cue('pickup',.45)}}
 run.chain.push(run.t);run.chain=run.chain.filter(v=>run.t-v<6);
 let score=(e.boss?550:e.heavy?180:100)+(head?50:0)+Math.min(125,(run.chain.length-1)*25);
 run.score+=score;profile.xp+=Math.round(score*.34);run.feeds.unshift({head,score,t:2.8,kind:blast?'انفجار':head?'هدشات':e.air?'پهپاد':e.boss?'نگهبان':'ربات'});run.feeds=run.feeds.slice(0,4);
 if(head){run.heads++;profile.head++;award('head')}
 award('first');if(blast)award('boom');if(run.chain.length>=3)award('streak');if(dist2(P,e)>=35)award('long');if(P.slide>0)award('slide');if(profile.kills>=50)award('fifty');if(e.boss)award('boss');
 if(index>=0&&!profile.used.includes(index))profile.used.push(index);if(profile.used.length===5)award('arsenal');
 if(e.objective)advance();
 if(head&&P.index===3)run.slomo=Math.max(.31,run.slomo);
 burst(targetPos(e,e.air?0:e.size),0xff6327,e.boss?32:13,6);sound.cue(head?'head':'kill');
 e.shadow.removeFromParent();e.root.visible=true;e.root.traverse(o=>{if(o.isMesh&&o.userData.old)o.material=o.userData.old});
 run.debris.push({root:e.root,dy:rand(1.6,3.8),z:e.z,x:e.x,t:1.04,s:e.size,side:Math.random()<.5?1:-1});
 if(run.kills%3===0||e.heavy||e.boss)place('drop',e.x,e.z,surface(e.x,e.z,e.y+.08));
 save()
}
function hurt(n,origin){
 if(run.ending||run.t<1.6)return;
 let v=n*levelMult(),a=Math.min(P.armor,v*.63);P.armor-=a;P.hp=Math.max(0,P.hp-v+a);P.armorWait=4.8;P.ouch=.51;P.shake=Math.min(1,P.shake+.27);
 run.damage+=v;run.threats.push({angle:Math.atan2(origin.x-P.x,P.z-origin.z),t:1.13});
 sound.cue('ouch',.8);if(P.hp<=0)finish(false)
}
function projectile(kind,origin,dir,speed,damage,t=3,source=null){
 const hostile=kind==='enemy',frag=kind==='frag',color=hostile?0xff4539:frag?0xffbc28:0x44e5ff;
 const radius=hostile?.092:frag?.125:.178;
 const m=mesh(world.scene,frag?stone:sph,color,origin.x,origin.y,origin.z,radius,radius,radius,false);
 if(kind==='plasma')m.scale.setScalar(.05);
 halo(m,0,0,0,color,frag?3.5:6.5);
 run.shots.push({m,kind,hostile,frag,vel:dir.clone().multiplyScalar(speed),t,source:source||origin.clone(),damage,color})
}
function bulletHit(o,d,limit=105){
 const inv=inverted(d);
 let dist=Math.min(limit,rayWall(o,inv,limit)),hit=null,head=false,device=null;
 for(const e of run.enemies){
  if(e.dead)continue;
  const {x,y,z,size:s}=e,r=e.air?.7:.412*s;
  const h=rayBox(o,inv,x-r,y-(e.air?.38:0),z-r,x+r,y+(e.air?.36:1.52*s),z+r,dist);
  const g=e.air?Infinity:rayBox(o,inv,x-.269*s,y+1.50*s,z-.27*s,x+.269*s,y+1.985*s,z+.27*s,dist);
  if(Math.min(g,h)<dist){dist=Math.min(g,h);hit=e;head=g<=h}
 }
 for(const a of run.stuff)if(!a.dead&&(a.type==='jam'||a.type==='barrel')){
  const w=a.type==='jam'?.61:.438;
  const h=rayBox(o,inv,a.x-w,a.y,a.z-w,a.x+w,a.y+(a.type==='jam'?2.31:1.23),a.z+w,dist);
  if(h<dist){dist=h;device=a;hit=null;head=false}
 }
 return {dist,hit,device,head,point:o.clone().addScaledVector(d,Math.max(0,dist-.018))}
}
function shoot(){
 if(P.cd>0||P.swap>0||P.reload>0||P.grenadeTime>0||P.inspect>.18||P.sprint>.5)return;
 if(!P.mags[P.index]){if(P.res[P.index]>0)recharge();else say('مهمات تمام شد • سلاح را عوض کن',1);return}
 P.mags[P.index]--;run.ammoUsed++;P.cd=60/gun.rpm;P.flash=.057;
 const org=cam.position.clone(),fwd=cam.getWorldDirection(V()),xi=V(1,0,0).applyQuaternion(cam.quaternion),yi=V(0,1,0).applyQuaternion(cam.quaternion),muzzle=org.clone().addScaledVector(fwd,.91).addScaledVector(xi,.195*(1-P.aim)).addScaledVector(yi,-.153);
 let landed=false;
 for(let j=0;j<(gun.pellets||1);j++){
  let a=Math.random()*TAU,dev=gun.spread*(1+P.bloom*.32+P.walk*.19-P.crouch*.2)*(P.index===2?lerp(1,.74,P.aim):lerp(1,P.index===3?.002:.066,P.aim));
  let r=Math.sqrt(Math.random())*dev;
  if(j===0&&P.cd>=.09&&P.aim>.85)r=0;
  let dir=fwd.clone().addScaledVector(xi,r*Math.cos(a)).addScaledVector(yi,r*Math.sin(a)).normalize();
  if(P.index===4){projectile('plasma',org,dir,40,gun.damage,2.4);break}
  const {dist,hit,device,head,point}=bulletHit(org,dir);
  if(hit){
   landed=true;let damage=gun.damage*clamp(1-Math.max(0,dist-gun.range)/(gun.range*1.35),.27,1);
   damageEnemy(hit,damage,head,point,false,P.index)
  }else if(device){landed=true;damageProp(device,gun.damage);burst(point,0xffd544,4)}
  else if(dist<85&&j<3)burst(point,0xedc192,4,2.4);
  if(j<3)line(muzzle,point,0xffdc81,.009,.051)
 }
 if(landed)run.hits++;
 P.kick=Math.min(2.4,P.kick+.66*gun.recoil);P.kickX+=rand(-.25,.25)*gun.recoil;P.kickCam+=.0125*gun.recoil*(1-P.aim*.48);P.bloom=Math.min(2.6,P.bloom+.53);P.shake+=.091*gun.recoil;
 if(P.index!==4){
  const pos=org.clone().addScaledVector(fwd,.49).addScaledVector(xi,.25).addScaledVector(yi,-.12),m=box(world.scene,0xe2af55,pos.x,pos.y,pos.z,.024,.024,.08);
  run.chips.push({m,v:xi.clone().multiplyScalar(2.8).addScaledVector(yi,2.13).addScaledVector(fwd,-.3),t:1})
 }
 sound.fire(gun,P.index)
}
function shotTick(worldDt,realDt){
 for(let b of run.shots){
  const dt=b.hostile?worldDt:realDt;
  b.t-=dt;
  const p=b.m.position,old=p.clone();if(b.frag)b.vel.y-=18.1*dt;
  let len=b.vel.length()*dt,dir=b.vel.clone().normalize(),iv=inverted(dir),wall=rayWall(p,iv,len);
  if(b.hostile){
   const t=rayBox(p,iv,P.x-.37,P.y,P.z-.37,P.x+.37,P.y+P.eye+.21,P.z+.37,len);
   if(t<wall){hurt(b.damage,b.source);b.t=0;if(run.ending)return}
   if(wall<len){burst(p,0xff8425,4);b.t=0}
   p.addScaledVector(dir,len);if(b.t>0)line(p,p.clone().addScaledVector(dir,-.58),0xff513b,.029,.052)
  }else if(b.frag){
   if(wall<len+.02){
    p.addScaledVector(dir,Math.max(wall-.064,0));if(p.y<.24&&b.vel.y<0){b.vel.y*=-.47;b.vel.x*=.67;b.vel.z*=.67;p.y=Math.max(.135,p.y)}
    else{b.vel.x*=-.34;b.vel.z*=-.34;b.vel.y*=-.42}
   }else p.addScaledVector(dir,len);
   if(b.t<=0)explode(p,b.damage,6.6);
  }else{
   const res=bulletHit(p,dir,len);b.m.scale.setScalar(clamp(eye().distanceTo(p)*.048,.035,.157));
   p.addScaledVector(dir,Math.max(0,res.dist-.008));line(old,p,0x66e0ff,.056,.11);
   if(res.dist<len||b.t<=0){
    if(res.hit||res.device)run.hits++;
    if(res.hit)damageEnemy(res.hit,b.damage*.51,res.head,p,true,4);
    if(res.device)damageProp(res.device,b.damage);
    explode(p,b.damage,4.27,0x45caff);b.t=0
   }
  }
  if(b.t<=0)b.m.removeFromParent()
 }
 run.shots=run.shots.filter(q=>q.t>0)
}
const flashMat=new T.MeshBasicMaterial({color:0xffd2a7});
function enemyTick(dt){
 const eyePos=eye();run.nav.sync(P.x,P.z);
 for(let e of run.enemies){
  if(e.dead)continue;
  e.age+=dt;e.stun-=dt;e.flash-=dt;e.glint-=dt;e.visibleFor-=dt;e.los-=dt;e.strafe-=dt;
  const {root,body,air,size,arms,heavy,boss,sniper,rush}=e;
  if((e.glint>0)!==!!e.shining){e.shining=e.glint>0;e.root.traverse(m=>{
   if(!m.isMesh)return;
   if(e.shining&&m.material===colMat){m.userData.old=m.material;m.material=flashMat}
   else if(!e.shining&&m.userData.old)m.material=m.userData.old
  })}
  const dist=Math.max(.001,dist2(P,e)),u=(P.x-e.x)/dist,v=(P.z-e.z)/dist,hip=air?0:size*1.35;
  let orig=targetPos(e,hip);
  if(e.los<=0){e.seen=visible(orig,eyePos);e.los=.095+Math.random()*.09}
  if(e.strafe<0){e.side*=-1;e.strafe=rand(.86,2.4)}
  let speed=(boss?1.52:heavy?1.55:air?2.45:rush?4.05:2.22)*(cfg.level===0?.85:1);
  let mx=0,mz=0,x0=e.x,z0=e.z;
  if(!sniper&&e.stun<=0&&e.wind<=0&&e.age>.32){
   if(e.seen||air){
    const target=rush?2.8:air?10:boss?8:heavy?6:9;
    let f=clamp((dist-target)*.39,-.74,1),side=e.side*(rush?.23:boss?.19:.54);
    mx=(u*f-v*side)*speed;mz=(v*f+u*side)*speed;
   }else{
    const [tx,tz]=run.nav.step(e.x,e.z);let d=Math.max(.01,Math.hypot(tx-e.x,tz-e.z));
    mx=(tx-e.x)/d*speed;mz=(tz-e.z)/d*speed;
   }
   for(let b of run.enemies)if(b!==e&&air===b.air){
    let d=dist2(e,b);if(d>0&&d<1.6){mx+=(e.x-b.x)*(1.6-d)/d*2.9;mz+=(e.z-b.z)*(1.6-d)/d*2.9}
   }
   if(air){
    e.x=clamp(e.x+mx*dt,-world.R+1,world.R-1);e.z=clamp(e.z+mz*dt,-world.D+1,world.D-1);
    let floor=surface(e.x,e.z,12,.54);e.y=ease(e.y,Math.max(floor+1.5,4.14+Math.sin(run.t*1.48+e.seed)*.98),5,dt);
   }else walk(e,mx*dt,mz*dt,dt,.335,1.88);
  }
  let steps=Math.hypot(x0-e.x,z0-e.z);e.phase+=steps*4.2;
  root.position.set(e.x,e.y,e.z);root.rotation.y=Math.atan2(u,v);e.shadow.position.set(e.x,(air?surface(e.x,e.z,e.y):e.y)+.03,e.z);
  e.legs.forEach((g,j)=>g.rotation.x=ease(g.rotation.x,steps>.0001?Math.sin(e.phase+j*PI)*.57:0,17,dt));
  e.rot.forEach(g=>g.rotation.y+=dt*28);
  body.position.y=air?0:.029*Math.abs(Math.sin(e.phase));
  body.rotation.x=e.stun>0?-.19:air?Math.sin(run.t*2+e.seed)*.11:0;
  arms.position.z=e.flash>0?-.094:0;
  if(e.bubble)e.bubble.rotation.y+=dt*.42;
  e.flare.visible=e.flash>0||e.wind>0;e.flare.scale.setScalar(e.flash>0?1.27:.66+Math.sin(run.t*26)*.28);
  if(e.wind>0){
   e.wind-=dt;
   if(sniper||boss)line(orig,e.focus,sniper?0xff3229:0xff7834,.017,.058);
   if(e.wind<=0&&e.stun<=0){
    const power=sniper?24:boss?17:heavy?15:air?8:rush?8:10;
    const spread=(sniper?.006:rush?.053:boss?.021:.033)/Math.sqrt(levelMult());
    const dir=e.focus.clone().sub(orig).normalize().add(V(rand(-spread,spread),rand(-spread*.8,spread*.8),rand(-spread,spread))).normalize();
    const start=orig.clone().addScaledVector(dir,.38);
    for(let i=boss?-1:0;i<=(boss?1:0);i++)projectile('enemy',start,dir.clone().applyAxisAngle(V(0,1,0),i*.155),sniper?55:boss?23:18+run.id*.6,power,4,orig.clone());
    e.flash=.104;sound.cue('enemy',clamp(7/dist,.11,.73),Math.sin(Math.atan2(e.x-P.x,P.z-e.z)-P.yaw));
    e.fire=rand(1.11,1.91)*(sniper?1.59:boss?.65:heavy?.73:1)/(cfg.level===2?1.16:cfg.level===0?.86:1);
   }
  }else if(e.seen&&dist<(sniper?90:air?28:34)&&run.t>1.3){
   e.fire-=dt;
   if(e.fire<=0&&e.stun<=0){e.wind=sniper?1.13:boss?.61:.345;e.focus=eyePos.clone().add(V(0,-.25,0));if(sniper)sound.cue('alarm',.48)}
  }
 }
}
function playerTick(dt){
 let movingX=(keys.KeyD?1:0)-(keys.KeyA?1:0),movingZ=(keys.KeyW?1:0)-(keys.KeyS?1:0);
 let shift=keys.ShiftLeft||keys.ShiftRight,duck=keys.KeyC||keys.ControlLeft;
 for(let k of ['cd','slideCD','slide','scanCD','scan','flash','ouch','hit','armorWait','inspect','grenadeTime'])P[k]=Math.max(0,P[k]-dt);
 if(P.armorWait<=0){P.armor=Math.min(50,P.armor+dt*9);if(P.hp<42)P.hp=Math.min(42,P.hp+dt*5)}
 if(P.swap>0){P.swap=Math.max(0,P.swap-dt);if(P.swap<=.24&&P.switchTo>=0){equip(P.switchTo);P.switchTo=-1}}
 if(P.reload>0){
  let k=P.reload;P.reload=Math.max(0,P.reload-dt);
  if(k>gun.load*.39&&P.reload<=gun.load*.39)sound.cue('lock');
  if(k>gun.load*.13&&P.reload<=gun.load*.13)sound.cue('lock',.73);
  if(!P.reload){let amount=Math.min(P.res[P.index],gun.capacity-P.mags[P.index]);P.res[P.index]-=amount;P.mags[P.index]+=amount}
 }
 if(mouseL||mouseR||aimSwitch)P.inspect=0;
 const aim=(mouseR||aimSwitch)&&!P.reload&&!P.swap&&!P.grenadeTime;
 P.aim=ease(P.aim,aim?1:0,aim?[19,15,12,10][gun.optic]:18,dt);
 P.steady=aim&&shift&&P.breath>.1&&gun.optic>=2;
 P.breath=clamp(P.breath+dt*(P.steady?-1:shift&&aim?0:.93),0,4);
 if(duck&&!P.slideCD&&P.ground&&P.sprint>.62&&movingZ>0){P.slide=.7;P.slideCD=1.48;P.slideYaw=P.yaw;sound.cue('slide')}
 let low=duck||P.slide>0||!clearAt(P.x,P.z,P.y,.31,1.9);
 P.crouch=ease(P.crouch,low?1:0,14,dt);
 const sprint=shift&&!aim&&!low&&movingZ>0&&!mouseL&&!P.reload&&!P.inspect;
 P.sprint=ease(P.sprint,sprint?1:0,12,dt);
 if(keys.Space&&P.ground&&!low){P.dy=7.85;P.ground=false;keys.Space=false;sound.cue('step',.68)}
 let len=Math.max(1,Math.hypot(movingX,movingZ)),sp=(4.95+P.sprint*3.48)*(1-P.crouch*.48)*(1-.42*P.aim)*(P.index===1?1.1:1);
 let u=Math.sin(P.yaw),v=Math.cos(P.yaw),vx=(movingX*v+movingZ*u)/len*sp,vz=(movingX*u-movingZ*v)/len*sp;
 if(P.slide){vx=Math.sin(P.slideYaw)*(5+P.slide*10);vz=-Math.cos(P.slideYaw)*(5+P.slide*10)}
 P.dx=ease(P.dx,vx,P.ground?17:6,dt);P.dz=ease(P.dz,vz,P.ground?17:6,dt);
 let was=P.ground,fall=P.dy,x=P.x,y=P.y,z=P.z;
 walk(P,P.dx*dt,P.dz*dt,dt,.31,low?1.17:1.9);
 if(was&&P.ground&&P.y>y)P.land+=y-P.y;
 if(P.ground&&!was&&fall<-3){P.land=-.12;P.shake+=.21;sound.cue('step',1.33)}
 let dist=Math.hypot(P.x-x,P.z-z);P.bob+=dist*1.93;P.feet+=dist;
 P.walk=ease(P.walk,P.ground?clamp(dist/dt/4,0,1):0,11,dt);
 if(P.feet>1.72&&P.ground&&!P.slide){P.feet=0;sound.cue('step',.63+.3*P.sprint)}
 P.land=ease(P.land,0,15,dt);P.eye=1.67-P.crouch*.65+P.land+Math.sin(P.bob*2)*.028*P.walk*(1-P.aim);
 P.kick=ease(P.kick,0,10,dt);P.kickX=ease(P.kickX,0,13,dt);P.kickCam=ease(P.kickCam,0,8,dt);P.bloom=ease(P.bloom,0,4,dt);P.shake=ease(P.shake,0,11,dt);
 P.yaw+=((keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0))*dt*2.13/(1+P.aim*(gun.zoom-1));
 P.pitch=clamp(P.pitch+((keys.ArrowUp?1:0)-(keys.ArrowDown?1:0))*dt*1.46/(1+P.aim*(gun.zoom-1)),-1.47,1.47);
 updateCamera(dt);
 if(mouseL||keys.Enter)shoot();
 if(!P.mags[P.index]&&!P.reload&&P.cd<.035&&P.swap<=0)recharge();
 animateGun(dt)
}
function updateCamera(dt){
 const tremor=P.shake*cfg.shake*.019,breath=(P.steady?.0006:.0045)*P.aim*(gun.optic>1?1:.19);
 cam.position.set(P.x,P.eye+P.y,P.z);
 cam.rotation.set(P.pitch+P.kickCam+rand(-tremor,tremor)+breath*Math.sin(run.t*1.74),-P.yaw+breath*Math.sin(run.t*1.24)+rand(-tremor,tremor),P.slide*.107+Math.sin(P.bob)*.006*P.walk+P.kickX*.014,'YXZ');
 cam.fov=lerp(73+P.sprint*8+P.slide*9,2*Math.atan(Math.tan(73*PI/360)/gun.zoom)*180/PI,P.aim);
 cam.updateProjectionMatrix();cam.updateMatrixWorld();world.sky.position.copy(cam.position)
}
function animateGun(dt){
 const {root,mag,slide,hand,flash,oy,gripZ,handY}=held;
 let a=P.aim,b=1-a,t=run.t,k=P.kick,bob=Math.sin(P.bob)*P.walk,ud=Math.sin(2*P.bob)*P.walk;
 const rel=P.reload?1-P.reload/gun.load:0,f=Math.sin(rel*PI),drop=Math.pow(Math.max(0,Math.sin((clamp(rel,.14,.71)-.14)*PI/.57)),1.6);
 let ins=P.inspect?Math.sin(PI*P.inspect/2):0,swap=Math.min(1,P.switchTo>=0?(.48-P.swap)/.24:P.swap/.24),throwing=Math.sin(PI*P.grenadeTime/.61);
 let reloadY=f*.117,roll=f*.97-P.sprint*.43-ins*.67+P.kickX*.1-P.slide*.23;
 mouseX=ease(mouseX,0,11,dt);mouseY=ease(mouseY,0,11,dt);
 let cx=cam.aspect<1.3?.186:.232;
 root.position.set((cx+bob*.014+Math.sin(t*1.45)*.003-mouseX*.024)*b+P.kickX*.009-.088*ins-.024*f,
  lerp(-.228+ud*.009+Math.sin(t*2)*.004+mouseY*.021,-oy,a)-.105*P.sprint-.39*swap+reloadY-.36*throwing+.025*ins+.006*k,
  lerp(-.464,-.42,a)+k*.044-.106*ins-.065*f);
 root.rotation.set((.049-P.sprint*.22+ud*.014+mouseY*.052)*b+.078*k-.47*swap+.27*f-.12*ins,
  (.11+bob*.015+P.sprint*.367+mouseX*.047)*b-.45*f+.87*ins,roll+bob*.017*b,'YXZ');
 mag.position.set(-drop*.083,-.062-drop*.332,-.14+.082*drop);mag.rotation.x=-.44*drop;
 const pump=[2,3].includes(P.index)?Math.sin(PI*clamp((1-P.cd*gun.rpm/60-.27)*2.65,0,1)):k*.4;
 slide.position.z=.116*pump;slide.rotation.z=P.index===3?-.29*pump:0;
 hand.position.set(-.05-.059*f-.139*throwing,handY-.098*f-.31*drop-.18*ins,gripZ+.18*f+.123*(P.index===2?pump:0)+.17*throwing);
 flash.visible=P.flash>0;flash.rotation.z=t*117;flash.scale.setScalar((gun.barrel===2?.23:1)*(.61+P.flash*8));
 visibleGun=!(gun.optic>=2&&a>.69)
}
function effectsTick(dt){
 for(let f of run.traces){f.t-=dt;f.m.scale.x=f.m.scale.y=f.width*Math.max(0,f.t/f.max);if(f.t<=0)f.m.removeFromParent()}
 run.traces=run.traces.filter(f=>f.t>0);
 for(let f of run.sparks){
  f.t-=dt;f.v.y-=dt*f.gravity;f.m.position.addScaledVector(f.v,dt);
  f.m.scale.setScalar(Math.max(0,f.blast?Math.sin(PI*f.t/f.max)*f.s:f.s*f.t/f.max));
  if(f.t<=0)f.m.removeFromParent()
 }
 run.sparks=run.sparks.filter(f=>f.t>0);
 for(let f of run.chips){f.t-=dt;f.m.position.addScaledVector(f.v,dt);f.v.y-=dt*10;f.m.rotation.x+=dt*13;f.m.rotation.z+=dt*9;if(f.t<=0)f.m.removeFromParent()}
 run.chips=run.chips.filter(f=>f.t>0);
 for(let f of run.debris){
  f.t-=dt;f.dy-=dt*14;let a=f.root;a.position.y+=dt*f.dy;a.rotation.x-=dt*3.1;a.rotation.z+=dt*1.5*f.side;a.scale.setScalar(f.s*clamp(f.t*1.9,0,1));if(f.t<=0)disposeGroup(a)
 }
 run.debris=run.debris.filter(f=>f.t>0);
 for(let k of ['pop','threats','feeds']){for(let f of run[k])f.t-=dt;run[k]=run[k].filter(f=>f.t>0)}
 for(let o of run.stuff){
  o.t+=dt;o.float.position.y=(o.type==='jam'||o.type==='hold'?2.36:1.04)+Math.sin(o.t*3)*.125;o.float.rotation.y=o.t*2;
  if(o.type==='drop'){
   o.root.rotation.y+=dt*1.72;o.root.position.y=o.y+.14+.12*Math.sin(o.t*3);
   if(run.arena&&dist2(o,P)<1.72&&Math.abs(o.y-P.y)<2){refill();o.dead=true}
  }
  if(o.dead)disposeGroup(o.root)
 }
 run.stuff=run.stuff.filter(o=>!o.dead);
 if(run.toasts.length){const a=run.toasts[0];if(a.t===2.55)sound.cue('award',.55);a.t-=dt;if(a.t<=0)run.toasts.shift()}
 run.msgTime-=dt;run.radioT-=dt;run.openTime-=dt
}
function simulate(dt){
 if(run.ending)return;
 run.elapsed+=dt;
 if(run.slomo>0){run.slomo-=dt;dt*=.37}
 const worldDt=P.focus>0?dt*.34:dt;
 P.focus=Math.max(0,P.focus-dt);
 run.t+=worldDt;world.tick(worldDt,run.t);run.ship.fly(run.t,run.evac,worldDt);
 playerTick(dt);enemyTick(worldDt);shotTick(worldDt,dt);
 if(run.ending)return;
 run.enemies=run.enemies.filter(e=>!e.dead);
 objectiveTick(dt);if(run.ending)return;
 effectsTick(dt);
}
function renderPlay(){
 renderer.setRenderTarget(null);renderer.clear();renderer.render(world.scene,cam);
 if(visibleGun){renderer.clearDepth();renderer.render(view,viewCam)}
 drawHUD()
}
function frame(t){
 let dt=Math.min(.09,Math.max(0,(t-lastTick)/1000));lastTick=t;
 if(mode==='play'&&dt>0){
  let n=Math.ceil(dt/.025);
  for(let i=0;i<n&&mode==='play';i++)simulate(dt/n);
  if(mode==='play')renderPlay()
 }else if(mode==='armory')renderArmory(t*.001,dt);
 requestAnimationFrame(frame)
}
