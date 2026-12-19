"use strict";
// Pick a reachable, clear ground site from the real collision geometry.
// Cryptographic randomness keeps mission/AI random streams independent.
const lastLanding = new Map();
function chooseExtractionSite(){
  const R=world.R,D=world.D,W=2*R+1,H=2*D+1,valid=new Uint8Array(W*H),seen=new Uint8Array(W*H);
  const xOf=i=>i%W-R,zOf=i=>Math.floor(i/W)-D,idx=(x,z)=>(z+D)*W+x+R;
  for(let i=0;i<valid.length;i++)valid[i]=clearAt(xOf(i),zOf(i),0,.46,1.92)?1:0;
  let start=idx(0,D-4),q=[start];seen[start]=1;
  for(let k=0;k<q.length;k++){
    const i=q[k],x=xOf(i),z=zOf(i);
    for(const [a,b] of [[x-1,z],[x+1,z],[x,z-1],[x,z+1]])if(Math.abs(a)<=R&&Math.abs(b)<=D){
      const j=idx(a,b);if(valid[j]&&!seen[j]&&clearAt((x+a)/2,(z+b)/2,0,.46,1.92)){seen[j]=1;q.push(j)}
    }
  }
  const prev=lastLanding.get(run.id),pools=[[],[],[]];
  for(const i of q){
    const x=xOf(i),z=zOf(i);
    if(Math.abs(x)>R-5||Math.abs(z)>D-5||Math.hypot(x-P.x,z-P.z)<7)continue;
    if(prev&&Math.hypot(x-prev.x,z-prev.z)<9)continue;
    if(world.props.some(([a,b])=>Math.hypot(a-x,b-z)<4))continue;
    // Keep a clear rope column across the ring, and lift the aircraft above
    // nearby rooftops and obstacles in its rotor envelope.
    let height=9.8,clear=true;
    for(const b of world.walls){
      const dx=Math.max(b.x1-x,0,x-b.x2),dz=Math.max(b.z1-z,0,z-b.z2),r=Math.hypot(dx,dz);
      if(r<3.1){clear=false;break}
      if(r<12)height=Math.max(height,b.hi+3.1)
    }
    if(!clear||height>21)continue;
    const distance=Math.hypot(x-P.x,z-P.z);
    const tier=distance>13&&distance<43?0:1;
    pools[tier].push({x,z,height});
  }
  const list=pools[0].length?pools[0]:pools[1];
  if(!list.length){
    // Try the same site search without the separation from the previous site.
    if(prev){lastLanding.delete(run.id);return chooseExtractionSite()}
    throw Error('No clear extraction site in sector '+run.id)
  }
  const rand32=crypto.getRandomValues(new Uint32Array(1))[0],site=list[rand32%list.length];
  lastLanding.set(run.id,site);return site
}
function extractionOperator(){
  const root=group(),torso=group(root),dark=0x202c34,armor=0x60736e,edge=0x37484e,cloth=0x3e4c4a,strap=0xc6a271;
  bevel(torso,cloth,0,1.16,0,.53,.52,.33,.23);
  bevel(torso,armor,0,1.23,.155,.48,.42,.18,.2);
  bevel(torso,dark,0,.91,0,.45,.21,.31,.18);
  bevel(torso,edge,0,1.24,-.23,.44,.49,.25,.19);
  for(const side of [-1,1]){
    bevel(torso,armor,side*.26,1.37,0,.2,.24,.3,.2);
    box(torso,strap,side*.16,1.23,.26,.055,.37,.025);
    bevel(torso,dark,side*.15,1.02,.245,.18,.17,.1,.15);
  }
  box(torso,strap,0,.89,.17,.44,.06,.10);box(torso,0x68dfce,0,1.30,-.374,.2,.04,.025,false);
  bevel(torso,0x424e4d,0,1.61,0,.32,.37,.33,.29);
  bevel(torso,armor,0,1.72,.015,.39,.27,.39,.3);
  bevel(torso,0x162d36,0,1.62,.17,.31,.125,.095,.15);
  box(torso,0x70e2d4,0,1.65,.22,.21,.015,.013,false);
  batch(torso,false,true);
  function limb(color,w,len,d){
    const g=group(root);bevel(g,color,0,-len/2,0,w,len,d,.2);batch(g,false,true);return g
  }
  const arms=[],legs=[];
  for(const sign of [-1,1]){
    const upper=limb(cloth,.17,.31,.19),lower=limb(armor,.149,.30,.15),hand=group(root);
    bevel(hand,dark,0,-.045,0,.14,.15,.13,.23);box(hand,strap,0,-.015,.071,.11,.04,.02);batch(hand,false,true);
    arms.push({sign,upper,lower,hand});
    const thigh=limb(cloth,.22,.38,.24),shin=limb(armor,.19,.38,.22),foot=group(root);
    bevel(foot,dark,0,.065,.065,.22,.16,.34,.2);bevel(foot,edge,0,.008,.075,.23,.05,.35,.17);batch(foot,false,true);
    legs.push({sign,thigh,shin,foot})
  }
  const aim=(obj,a,b)=>{obj.position.copy(a);obj.quaternion.setFromUnitVectors(V(0,-1,0),b.clone().sub(a).normalize())};
  function solve(a,b,l1,l2,plane){
    const delta=b.clone().sub(a),d=clamp(delta.length(),.02,l1+l2-.001),dir=delta.normalize();
    const along=(l1*l1-l2*l2+d*d)/(2*d),bend=Math.sqrt(Math.max(0,l1*l1-along*along));
    const axis=plane.clone().addScaledVector(dir,-plane.dot(dir)).normalize();
    return a.clone().addScaledVector(dir,along).addScaledVector(axis,bend)
  }
  function pose(t,climbing,grab){
    torso.rotation.z=climbing*.035*Math.sin(t*5);
    for(const a of arms){
      const shoulder=V(a.sign*.27,1.38,0),phase=t*5.7+(a.sign>0?PI:0);
      const hand=V(a.sign*.10,1.68+Math.sin(phase)*.22,.28);
      hand.lerp(V(a.sign*.30,.97,.10+Math.sin(phase)*.15),1-grab);
      const elbow=solve(shoulder,hand,.31,.30,V(a.sign,.0,-.45));
      aim(a.upper,shoulder,elbow);aim(a.lower,elbow,hand);a.hand.position.copy(hand);a.hand.quaternion.copy(a.lower.quaternion)
    }
    for(const l of legs){
      const hip=V(l.sign*.13,.845,0),phase=t*5.7+(l.sign>0?PI:0),lift=(.14+.15*Math.max(0,Math.sin(phase)))*climbing;
      const foot=V(l.sign*.145,.10+lift,.08+climbing*(.14+.055*Math.cos(phase)));
      const knee=solve(hip,foot,.38,.38,V(l.sign*.22,0,1));
      aim(l.thigh,hip,knee);aim(l.shin,knee,foot);l.foot.position.copy(foot);l.foot.position.y-=.10;
      l.foot.rotation.x=climbing*.12*Math.sin(phase)
    }
  }
  return {root,pose}
}
function startExtraction(o){
  if(run.extraction||run.arena||!run.exit)return;
  clearInput();
  const ship=run.ship,root=ship.root,actor=extractionOperator(),initial=root.position.clone();
  // Align the rope to the actual position where E was pressed.
  const yaw=.63,anchorOffset=V(1.47,.38,1.12).applyAxisAngle(V(0,1,0),yaw);
  const bottom=V(P.x,P.y,P.z);
  const hover=V(P.x-anchorOffset.x,run.evac.height,P.z-anchorOffset.z);
  const rope=new T.Mesh(new T.CylinderGeometry(.034,.04,1,10),owned(new T.MeshLambertMaterial({color:0xc9a879})));
  rope.geometry.userData.baked=true;rope.visible=false;world.scene.add(rope);
  world.scene.add(actor.root);actor.root.position.copy(bottom);
  const heading=yaw-Math.PI/2; // character faces inward, toward cabin
  actor.root.rotation.y=heading;actor.pose(0,0,0);
  const ring=o.root;ring.visible=false;
  run.extraction={t:0,actor,rope,bottom,hover,initial,initialYaw:root.rotation.y,yaw,anchorOffset,heading,cinCam:cam.position.clone(),lastPhase:-1};
  screen('extract','');if(document.pointerLockElement)document.exitPointerLock();
  sound.cue('lock',.8);updateExtraction(0);renderExtraction()
}
const exSmooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
function updateExtraction(dt){
  const e=run.extraction;if(!e||run.ending)return;
  e.t=Math.min(11.9,e.t+dt);const t=e.t,ship=run.ship,actor=e.actor;
  const arrive=exSmooth(t/2.0),deploy=exSmooth((t-1.6)/1.6),climb=exSmooth((t-3.15)/5.65),board=exSmooth((t-8.8)/1.25),depart=exSmooth((t-10.05)/1.85);
  const height=e.hover.y;
  world.tick(dt,run.t+t);ship.fly(run.t+t,run.evac,dt);
  ship.root.position.copy(e.initial).lerp(e.hover,arrive);
  ship.root.position.y+=depart*8;
  ship.root.position.addScaledVector(V(-Math.sin(e.yaw),0,-Math.cos(e.yaw)),depart*14);
  const turn=Math.atan2(Math.sin(e.yaw-e.initialYaw),Math.cos(e.yaw-e.initialYaw));
  ship.root.rotation.set(0,e.initialYaw+turn*arrive,.025*Math.sin(t*2)*(1-arrive),'YXZ');
  if(ship.hatch)ship.hatch.position.z=1.12+exSmooth((t-1)/1.2)*(1-exSmooth((t-10.05)/.55))*1.56;
  ship.root.updateMatrixWorld(true);
  const anchor=ship.root.localToWorld(V(1.47,.38,1.12));
  const ropeEnd=anchor.clone().lerp(e.bottom,deploy);
  if(t>8.85)ropeEnd.copy(anchor).lerp(e.bottom,1-exSmooth((t-8.85)/1.15));
  e.rope.visible=deploy>0&&t<10;
  e.rope.position.copy(anchor).lerp(ropeEnd,.5);
  const length=anchor.distanceTo(ropeEnd);
  e.rope.scale.y=Math.max(.001,length);
  if(length>.001)e.rope.quaternion.setFromUnitVectors(V(0,1,0),anchor.clone().sub(ropeEnd).normalize());
  // Alternating grips and bent knees ride the taut rope. At the hatch,
  // the body steps sideways through the opening, then disappears inside.
  const gripY=anchor.y-1.78;
  actor.root.position.copy(e.bottom);
  actor.root.position.y=lerp(e.bottom.y,gripY,climb)+board*.73;
  const outward=V(Math.cos(e.yaw),0,-Math.sin(e.yaw));
  actor.root.position.addScaledVector(outward,.27*(1-board)-board*1.52);
  actor.root.rotation.y=e.heading;
  actor.root.scale.y=1-.33*board;
  actor.pose(t,Math.sin(PI*climb)**.45,exSmooth((t-2.6)/.6)*(1-board));
  actor.root.visible=t<10.02;
  const phase=t<2?'نزدیک شدن هواپیما':t<3.15?'آزاد شدن طناب':t<8.8?'بالا رفتن از طناب':t<10.05?'ورود به کابین':'خروج از میدان';
  if(e.lastPhase!==phase){e.lastPhase=phase;if(t>0)sound.cue(t<3.15?'lock':t<10.05?'pickup':'award',.7)}
  // Orbit on the open side, raycast inward to keep the camera out of walls.
  const target=actor.root.position.clone().add(V(0,1.05,0));
  target.lerp(anchor,exSmooth((t-1.6)/1.6)*.46);
  if(depart>0)target.copy(ship.root.position);
  const angle=-e.yaw+.75+t*.035;
  const wide=exSmooth((t-.8)/2.25),close=exSmooth((t-6.1)/2.7);
  const radius=lerp(4.2,Math.max(10.5,(height-e.bottom.y)*.87),wide)*(1-close)+6.8*close+depart*10;
  const cameraGoal=target.clone().add(V(Math.cos(angle)*radius,1.9+wide*1.7-close*1.8+depart*4,Math.sin(angle)*radius));
  const direction=cameraGoal.clone().sub(target),dist=direction.length();
  direction.normalize();
  const hit=rayWall(target,inverted(direction),dist);
  if(Number.isFinite(hit)&&hit<dist)cameraGoal.copy(target).addScaledVector(direction,Math.max(1.1,hit-.4));
  cameraGoal.y=Math.max(cameraGoal.y,.8);
  e.cinCam.lerp(cameraGoal,dt?1-Math.exp(-dt*5):0.7);
  cam.position.copy(e.cinCam);cam.lookAt(target);cam.fov=lerp(66,53,climb);cam.updateProjectionMatrix();cam.updateMatrixWorld();world.sky.position.copy(cam.position);
  if(t>=11.9){actor.root.visible=false;finish(true)}
}
function renderExtraction(){
  if(!world||!run?.extraction)return;
  renderer.setRenderTarget(null);renderer.clear();renderer.render(world.scene,cam);
  const c=$('hud').getContext('2d'),w=innerWidth,h=innerHeight,t=run.extraction.t;
  c.setTransform(viewSizer,0,0,viewSizer,0,0);c.clearRect(0,0,w,h);
  const bar=Math.min(h*.10,75)*exSmooth(t/.7);
  c.fillStyle='#061017';c.fillRect(0,0,w,bar);c.fillRect(0,h-bar,w,bar);
  c.textAlign='center';c.textBaseline='middle';c.fillStyle='#80ffe1';c.font='800 '+Math.min(17,h*.033)+'px Vazir,Tahoma,sans-serif';
  c.fillText('استخراج • '+run.extraction.lastPhase,w/2,h-bar/2-5);
  c.fillStyle='#35464b';c.fillRect(w*.35,h-bar*.24,w*.30,3);c.fillStyle='#80ffe1';c.fillRect(w*.35,h-bar*.24,w*.30*clamp(t/11.9,0,1),3);
}
