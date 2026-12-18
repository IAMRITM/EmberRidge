"use strict";
function skyDome(scene,m,id){
 const shader=owned(new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{topCol:{value:new T.Color(m.top)},lowCol:{value:new T.Color(m.horizon)},sunDir:{value:V(...m.sun).normalize()},night:{value:[3,8,9].includes(id)?1:0},eclipse:{value:id===9?1:0}},vertexShader:`
 varying vec3 vDir;
 void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,fragmentShader:`
 varying vec3 vDir;
 uniform vec3 topCol,lowCol,sunDir;
 uniform float night,eclipse;
 float hash(vec2 p){return fract(sin(dot(mod(p,256.),vec2(127.1,311.7)))*43758.545);}
 float noise(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);}
 void main(){
  vec3 d=normalize(vDir);float y=clamp(d.y,0.,1.);float s=distance(d,sunDir);
  vec3 col=mix(lowCol,topCol,pow(smoothstep(-.06,.81,y),.51));
  vec2 x=d.xz/(y+.04)*vec2(2.4,4.2);
  float q=noise(x)*.63+noise(x*2.7)*.25+noise(x*6.)*.12;
  col=mix(col,mix(lowCol,vec3(1.,.85,.68),.3*(1.-night)),smoothstep(.55,.69,q)*.53*smoothstep(.04,.21,y));
  col+=smoothstep(.997,1.,hash(floor(d.xy*650.0)+floor(d.z*350.)))*night*y*.9;
  vec3 sc=mix(vec3(1.,.69,.32),vec3(.6,.81,1.),night*(1.-eclipse));
  col+=sc*(pow(max(dot(d,sunDir),0.),15.)*.57+exp(-abs(s-.084)*36.)*1.1);
  col=mix(col,mix(vec3(1.,.951,.65),vec3(.04,.01,.045),eclipse),1.-smoothstep(.082,.084,s));
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
 }`}));
 const sky=mesh(scene,geom('sky',()=>new T.SphereGeometry(195,40,19)),shader,0,0,0);
 sky.renderOrder=-10;return sky
}
function buildWorld(id){
 const m=MAPS[id],scene=new T.Scene(),sky=skyDome(scene,m,id),land=group(scene),far=group(scene),walls=[],props=[],flags=[],rotors=[],s=group(scene);
 const R=m.r,D=m.d,A=m.accent,B=m.trim,C=m.wall,r=rng(5461+id*1731),rr=(a,b)=>a+r()*(b-a),pick=a=>a[Math.floor(r()*a.length)],dark=0x29303a,steel=0x5b6366,bone=0xd6ccad;
 const urban=[3,8].includes(id),sea=[3,7,8].includes(id),night=[3,6,8,9].includes(id),snow=id===2;
 scene.background=new T.Color(m.fog);scene.fog=new T.FogExp2(m.fog,night?.018:.014);
 const sun=new T.DirectionalLight(m.light,night?1.83:2.08);sun.position.set(...m.sun).normalize().multiplyScalar(68);sun.position.y=Math.max(36,sun.position.y);scene.add(sun);
 sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-45,right:45,bottom:-45,top:45,near:1,far:145});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.032;sun.shadow.bias=-.00023;sun.shadow.autoUpdate=false;sun.shadow.needsUpdate=true;
 scene.add(new T.HemisphereLight(m.sky,m.bounce,night?1.67:1.88));
 const groundMat=owned(new T.MeshLambertMaterial({color:m.soil,map:tileTexture(id)}));
 groundMat.map.repeat.set(R/4,D/4);
 const ground=mesh(scene,quad,groundMat,0,0,0,R*2+1,D*2+1);ground.rotation.x=-HALF;ground.receiveShadow=true;
 function solid(x,z,w,d,h,y=0){walls.push({x,z,x1:x-w/2,x2:x+w/2,z1:z-d/2,z2:z+d/2,lo:y,hi:y+h})}
 function wall(x,z,w,d,h,c=C,y=0){solid(x,z,w,d,h,y);return box(land,c,x,y+h*.5,z,w,h,d)}
 function strip(x,z,w,d,c=A,y=.018){box(land,c,x,y,z,w,.012,d)}
 function light(x,y,z,w,h,d,c=A,glow=0){box(land,c,x,y,z,w,h,d,false);if(glow)halo(s,x,y,z+.08,c,glow)}
 function pole(x,z,h=5){
  cyl(land,B,x,h*.5,z,.086,h);cyl(land,B,x,.45,z,.17,.9);box(land,dark,x,h,z+.55,.18,.2,1.3);
  light(x,h-.12,z+1,.34,.12,.65,0xffdb94,1.7)
 }
 function wire(a,b){
  let l=a;for(let i=1;i<=9;i++){let t=i/9,q=a.map((v,j)=>lerp(v,b[j],t)-(j===1?Math.sin(PI*t)*1.4:0));rod(land,0x211c23,l,q,.029,4);l=q}
 }
 function sign(x,y,z,w,h,word,bg='#24363a',fg='#fff4d4',angle=0){
  const c=canvas2(512,Math.max(64,Math.floor(512*h/w)));c.fillStyle=bg;c.fillRect(0,0,512,c.canvas.height);c.font='900 '+c.canvas.height*.75+'px sans-serif';c.fillStyle=fg;c.textAlign='center';c.textBaseline='middle';c.fillText(word,256,c.canvas.height*.55,460);
  const a=mesh(s,quad,owned(new T.MeshBasicMaterial({map:tex(c.canvas)})),x,y,z,w,h);a.rotation.y=angle;
 }
 function banner(x,y,z,c=A,length=2.2){
  cyl(land,B,x,y*.5,z,.047,y+.22);
  const f=group(scene,x,y,z);
  for(let i=0;i<5;i++){let b=box(f,c,(i+.5)*length/5,-.52,0,length/5+.04,1-i*.035,.035);b.userData.k=i}
  flags.push(f)
 }
 function pine(p,x,z,h,collide=false){
  const rad=h*rr(.157,.234),tone=pick(snow?[0x355468,0x32465b,0x2b4a57]:[0x26433c,0x243b37,0x345149,0x48583a]);
  cyl(p,0x49382f,x,h*.22,z,h*.033,h*.44,.65,6);
  for(let i=0;i<3;i++){let a=rad*(1-i*.205);let k=cyl(p,tone,x,h*(.445+.177*i),z,a,h*(.414-i*.01),.025,7);k.rotation.y=i*1.7;if(snow)cyl(p,0xe5f2ff,x,h*(.51+.18*i),z,a*.77,h*.36,.02,7)}
  if(collide){
    solid(x,z,.49,.49,h*.55);
    for(let i=0;i<6;i++){
      let a=i*TAU/6;
      rod(p,0x44332a,[x,h*.26,z],[x+Math.sin(a)*rad*.74,h*.25,z+Math.cos(a)*rad*.74],.053,5);
    }
  }
 }
 function palm(x,z,h,tree=false){
  cyl(land,0x684636,x,h/2,z,.24,h,.63,7);solid(x,z,.45,.45,h);
  for(let i=0;i<8;i++){let a=i*TAU/8,rad=rr(1.2,1.85);
   const v=mesh(land,tree?stone:diamond,pick([0x3c683e,0x618439,0x829532,0x426c4d]),x+Math.sin(a)*rad,h+rr(-.45,.45),z+Math.cos(a)*rad,tree?1.85:.68,tree?1.1:.23,rad*1.31);v.rotation.order='YXZ';v.rotation.y=a;v.rotation.x=rr(-.3,.45)
  }
 }
 function rock(x,z,w,h,d,c=C){
  let b=mesh(land,stone,c,x,h*.38,z,w*.64,h*.72,d*.64);b.rotation.y=rr(-.41,.4);b.rotation.z=rr(-.24,.24);solid(x,z,w*.93,d*.93,h*.93)
 }
 function crate(x,z,n=1,co=0x92623f,size=1.68,y=0){
  solid(x,z,size,size,n*size,y);
  for(let j=0;j<n;j++){
   let k=y+(j+.5)*size;
   bevel(land,co,x,k,z,size*.955,size*.96,size*.97,.05);
   for(let a of [-1,1]){
    box(land,B,x+a*size*.34,k,z,size*.095,size,size);box(land,B,x,k+a*size*.38,z,size*1.005,size*.096,size);
    box(land,0xe1bb65,x+a*size*.34,k+.15*size,z+size*.51,size*.095,.13,.025)
   }
   box(land,0xcac1a3,x+.13*size,k,z+size*.493,.29*size,.21*size,.022);
   for(let i=0;i<3;i++)box(land,0x4e5053,x+.13*size,k+i*.055,z+size*.505,.24*size,.025,.02);
  }
 }
 function container(x,z,axis,color,n=1){
  const g=group(land,x,0,z);if(axis)g.rotation.y=HALF;solid(x,z,axis?3.2:8,axis?8:3.2,n*3.1);
  for(let l=0;l<n;l++){
   let y=l*3.1;
   box(g,color,0,y+1.55,0,7.99,3.04,3.15);
   for(let a of [-1,1]){
    for(let i=-11;i<12;i++)box(g,color,i*.33,y+1.55,a*1.59,.195,2.79,.059);
    for(let j of [.12,2.98])box(g,0x353c47,0,y+j,a*1.59,8,.21,.103);
    for(let j of [-1,1]){box(g,dark,a*3.94,y+1.55,1.54*j,.2,3.11,.22);box(g,0x96a6a6,a*4.02,y+1.55,.65*j,.08,2.8,.076)}
    box(g,bone,2.6,y+2.03,1.65*a,1.45,.66,.054);box(g,B,2.6,y+2.08,1.69*a,1.1,.14,.01);
   }
  }
 }
 function barricade(x,z,w=4,a=false,col=0x747676){
  let p=group(land,x,0,z);if(a)p.rotation.y=HALF;
  solid(x,z,a?.8:w,a?w:.8,1.06);
  box(p,col,0,.23,0,w,.46,.86);box(p,col,0,.72,0,w,.76,.53);
  for(let i=-1;i<=1;i++)box(p,A,w*.31*i,.79,0,.33,.57,.556).rotation.z=-.42;
 }
 function stairs(x,z,w,h,n=16){ // highest step at z, descent towards the south
  let rise=h/n,tread=.42;
  for(let i=0;i<n;i++){
   let k=h-i*rise;wall(x,z+(i+.5)*tread,w,tread+.008,k,B);
   box(land,i%4===0?A:0x9e9584,x,k-.05,z+(i+1)*tread,w+.03,.097,.06)
  }
 }
 function tower(x,z,height=4.2,roof=true){
  const h=height;
  for(let i of [-1,1])for(let j of [-1,1]){
   wall(x+i*2.13,z+j*2.13,.22,.22,h+(roof?3:.86),B);
   box(land,A,x+i*2.13,h-.65,z+j*2.13,.28,.62,.28)
  }
  for(let i of [-1,1]){
   rod(land,B,[x+2.13*i,0,z-2.13],[x+2.13*i,h,z+2.13],.094);
   rod(land,B,[x+2.13*i,0,z+2.13],[x+2.13*i,h,z-2.13],.094);
   wall(x+i*2.26,z,.16,4.7,.74,C,h);light(x+i*2.26,h+.75,z,.19,.06,4.7,A)
  }
  wall(x,z,4.72,4.72,.23,B,h-.23);wall(x,z-2.27,4.54,.18,.72,C,h);
  stairs(x,z+2.36,2.22,h,Math.ceil(h/.26));
  if(roof){wall(x,z,5.25,5.25,.25,B,h+3);light(x,h+2.87,z+2.43,4.95,.11,.11,0xffbf55);banner(x+2,h+5,z-.8)}
  else banner(x+2,h+2.75,z-1);
  sign(x,h-.28,z+2.4,2.72,.52,'▲   HIGH GROUND','#ff742b','#242328')
 }
 function house(x,z,w=8,d=7,h=3.65,roof=0,tag='01'){
  const t=.32,f=z+d/2;
  for(let i of [-1,1]){
   const half=(w-2.3)*.5;
   wall(x+i*(1.15+half*.5),f,half,t,h,C);
   wall(x+i*(w/2-t/2),z,t,d,1.02,C);
   wall(x+i*(w/2-t/2),z,t,d,h-2.55,C,2.55);
   for(let j of [-1,1])wall(x+i*(w/2-t/2),z+j*(d-2.6)*.25+j*1.3,t,(d-2.6)*.5,1.53,C,1.02);
   box(land,B,x+i*(w/2-t/2),1.02,z,t+.26,.12,3);
   box(land,B,x+i*1.18,1.35,f,.16,2.7,.53);
   box(land,B,x+i*(w/2-.16),h/2,f,h*.092,h,.57);
   box(land,B,x+i*(w/4+.55),.26,f,(w-2.3)*.5,.51,t+.08);
   if(roof===1)for(let k=.7;k<h;k+=.37)box(land,0x784c35,x+i*(w/4+.55),k,f,(w-2.3)*.5,.036,t+.04);
   if(roof===2)box(land,A,x+i*(w/4+.55),h*.62,f,(w-2.3)*.5,.43,t+.048);
  }
  wall(x,f,2.3,t,h-2.7,C,2.7);wall(x,z-d/2,w,t,h,C);wall(x,z,w+.65,d+.7,.27,B,h);
  box(land,B,x,2.74,f,2.6,.18,.55);light(x,h-.18,f+.22,1.45,.15,.25,0xffdf8e,1.3);
  sign(x+w*.32,1.94,f+.215,1.37,1.15,tag,'#22353b');
  strip(x,z,w-.46,d-.36,roof===1?0x735640:0x667074);
  light(x,h-.04,z,1.4,.08,.45,0xffde99);
  if(roof===1){
   for(let i of [-1,1]){
    box(land,snow?0xe1eaeb:B,x+i*w*.25,h+1.04,z,w*.62,.22,d+1.14).rotation.z=-i*.41;
    rod(land,B,[x,h+1.98,f+.5],[x+i*(w*.56),h+.08,f+.5],.15,6)
   }
   for(let i=-10;i<=10;i++){let hh=(10-Math.abs(i))*.18+.1;box(land,C,x+w*i/20,h+.18+hh/2,z,w*.052,hh,d)}
   box(land,0x695143,x+2,h+1.35,z-1,.85,2.7,1);
  }else if(roof===0){
   stairs(x-w/2-1.6,z-d/2+1.4,2.25,h+.27);box(land,B,x-w/2-1.6,h+.15,z-d/2+.24,3.23,.24,2.4);solid(x-w/2-1.6,z-d/2+.24,3.23,2.4,.24,h+.03);
   banner(x+w/2-.7,h+3.45,z+.3);
  }else{
   box(land,A,x,h+.19,z,w+.84,.16,d+.8);box(land,B,x+1,h+.7,z-.7,2.4,.88,2.3);
   for(let j=0;j<4;j++)box(land,steel,x+1,h+.52+j*.15,z+.47,1.97,.062,.1)
  }
 }
 function tent(x,z,col){
  const w=5,d=6;for(let a of [-1,1]){
   wall(x+2.34*a,z,.18,d,2.48,col);
   box(land,col,x+1.27*a,2.91,z,3.12,.15,d+.38).rotation.z=-a*.46;
   for(let i of [-3,0,3]){box(land,B,x+2.47*a,1.23,z+i,.12,2.46,.12);rod(land,B,[x,3.66,z+i],[x+a*2.59,2.42,z+i],.068)}
  }
  wall(x,z-3,w,.14,2.74,col);wall(x,z,w,d,.18,col,2.61);strip(x,z,4.8,6,0x6a6452);
  light(x,2.44,z+3,.54,.12,.13,0xffd284,1);
 }
 function radio(x,z,h=14,p=land){
  for(let a of [-1,1])for(let b of [-1,1]){
   const point=y=>[x+a*(1-y/h*.78),y,z+b*(1-y/h*.78)];
   rod(p,0x453636,point(0),point(h),.086);
   for(let i=0;i<8;i++){let l=point(h*i/8),u=point(h*(i+1)/8);if(a===b)u[0]=2*x-u[0];else u[2]=2*z-u[2];rod(p,i%2?0xa64a35:bone,l,u,.052,5)}
  }
  cyl(p,0x692d2a,x,h+.95,z,.075,2.5);
  for(let a of [-1,1])box(p,bone,x+a*.42,h*.87,z,.34,1.66,.47);
  box(p,0xff4322,x,h+2.18,z,.34,.4,.34,false);halo(s,x,h+2.2,z,0xff3311,2.7);
  if(p===land)solid(x,z,1.8,1.8,h)
 }
 function tank(x,z,size=2,h=6,c=steel){
  solid(x,z,size*1.8,size*1.8,h);cyl(land,c,x,h*.5,z,size,h,1,16);
  for(let y of [.23,h*.68,h-.1])cyl(land,y===.23?B:A,x,y,z,size+.06,.27,1,16);
  cyl(land,B,x,h+.15,z,size,.42,.4,16);
  for(let i=0;i<h/.32;i++)box(land,dark,x,i*.32,z+size,.61,.062,.16)
 }
 function arch(x,z,w,h){
  for(let a of [-1,1]){wall(x+a*w/2,z,1.4,1.55,h);wall(x+a*w/2,z,1.9,1.9,.45,B,h-.72);wall(x+a*w/2,z,1.91,1.91,.54,B)}
  wall(x,z,w+2.34,1.84,.77,C,h);wall(x,z,w+2.66,2,.22,A,h+.77);
  box(land,A,x,h+.26,z,.88,1.03,1.98).rotation.z=PI*.25;
 }
 function drums(x,z){props.push([x,z])}
 // Beyond the playable boundary
 box(far,m.soil,0,-1.23,0,2*R+1,2.4,2*D+1);
 if(sea){
  box(far,id===7?0x20728a:0x253754,0,-3.3,0,285,.25,285);
  for(let i=0;i<570;i++)box(far,id===7?0x70b6cd:0x725686,rr(-90,90),-3.1,rr(-90,90),rr(.25,4),.065,rr(.08,.4));
 }else box(far,m.soil,0,-1,0,210,1.8,210);
 for(let i=0;i<71;i++){
  const a=i/71*TAU,l=rr(52,100),x=Math.sin(a)*l,z=Math.cos(a)*l,h=rr(10,33);
  if(urban){
   let H=h*(id===8?1.26:.73),w=rr(5,12);box(far,pick([0x222944,0x354763,0x33214e]),x,H/2-4,z,w,H+5,w);
   for(let j=0;j<H-1;j+=1.76){
    if(r()<.3)continue;
    let c=pick([0x688aff,0x63c1c4,0xff8a82,0xdb49ae]);box(far,c,x,j,z,w+.14,.29,w+.16,false)
   }
   if(r()<.65){box(far,A,x,H-1.6,z,w+.25,.13,w+.24,false);box(far,B,x,H,z,.11,6,.11)}
  }else if(id===1){
   cyl(far,pick([0x8e3d31,0xc2623d,0xbc7544]),x,h*.37-2,z,rr(6,15),h*.87,.57,7);cyl(far,0xab5335,x,h*.72,z,5,h*.34,.68,7);
  }else{
   const t=id===7?.38:1,co=pick([B,C,0x415169,0x3e4b54]);
   const rockGeo=geom('peak',()=>new T.CylinderGeometry(.048,1,1,7));
   let peak=mesh(far,rockGeo,co,x,h*.45*t-2,z,rr(16,35),h*t,rr(15,35));peak.rotation.z=rr(-.3,.3);
   if(snow){
    let pt=V(0,h*.311,0).applyEuler(peak.rotation).add(peak.position);
    mesh(far,rockGeo,0xe6ecfa,pt.x,pt.y,pt.z,peak.scale.x*.433,h*.405,peak.scale.z*.433).rotation.copy(peak.rotation)
   }
  }
 }
 if(id===0||snow||id===4){
  for(let i=0;i<177;i++){let x=rr(-R-21,R+21),z=rr(-D-21,D+21);if(Math.abs(x)<R+2&&Math.abs(z)<D+2)continue;pine(far,x,z,rr(4,14))}
 }
 const sides=[[-R,0,0],[R,0,0],[0,-D,1],[0,D,1]];
 for(const [x,z,k] of sides){
  let L=k?R:D;
  box(land,B,x,.36,z,k?L*2:.41,.74,k?.41:L*2);
  for(let j=-L;j<=L;j+=4){
   let xx=k?j:x,zz=k?z:j;
   if(sea){
    box(land,B,xx,.67,zz,.12,1.34,.12);
    light(xx,1.31,zz,k?4:.1,.082,k?.1:4,A);
   }else if(id===1||id===4||id===9){
    mesh(far,stone,pick([B,C]),xx*1.12,1.3,zz*1.12,rr(2.5,4.35),rr(2,7),rr(2.7,4.3));
   }else{
    box(land,B,xx,.95,zz,.17,2.2,.17);box(land,B,xx,1.91,zz,k?4:.075,.087,k?.075:4);
    for(let b=0;b<5;b++)box(land,B,xx,.84+b*.2,zz,k?4:.042,.033,k?.042:4)
   }
  }
 }
 function lane(x,z,w,d){
  strip(x,z,w,d,id===0?0x927453:night?0x3f4353:0x636569,.007);
  for(let a of [-1,1])for(let i=-d*.5;i<d*.5-1.4;i+=2.6)strip(x+a*(w*.5-.34),z+i+.75,id===0?.12:.17,1.51,id===0?0x705444:A,.018)
 }
 function rotor(x,z){
  const h=14;cyl(far,bone,x,5,z,.73,19,.4);const g=group(scene,x,h,z);
  for(let i=0;i<3;i++){let a=group(g);a.rotation.z=i*TAU/3;box(a,0xf5edce,0,4,.34,.47,8,.21);box(a,0xd86042,0,7.53,.34,.5,1.01,.22)}
  cyl(g,B,x*0,0,.24,.63,1.5).rotation.x=HALF;rotors.push(g)
 }
 function crane(x,z){
  for(let i of [-1,1])box(far,0xd37f37,x+1.6*i,5,z,.63,17,1.6);
  box(far,0xe17b3d,x-4,13,z,20,1.08,1.4);box(far,0x723843,x+4,15,z,2.7,3,2);
  rod(far,B,[x+3,17,z],[x-14,13.55,z],.086);rod(far,B,[x-9,13,z],[x-9,8,z],.057);
  box(far,0xffc356,x-9,7.7,z,.76,.53,.76)
 }
 function portal(x,z,h,w=3){wall(x,z,w,w,h,B);box(land,C,x,h*.55,z,w*.82,h*.82,w*1.01);light(x,h*.58,z,.21,h*.68,w*1.024,A,0);light(x,h-.16,z,w+.11,.12,w+.1,A)}
 switch(id){
  case 0:
   let road=tileTexture(0);
   road.repeat.set(1,8);
   let path=mesh(scene,quad,owned(new T.MeshLambertMaterial({color:0xad8460,map:road})),0,.006,0,5.6,55);
   path.rotation.x=-HALF;path.receiveShadow=true;
   for(let a of [-1,1])for(let i=0;i<112;i++){
    const z=(i-56)*.49;
    strip(a*2.35,z,.12,.32,0x664635,.012);
    strip(a*1.35,z,.26,.159,0x886345,.011);strip(a*1.68,z,.26,.159,0x886345,.011)
   }
   tower(-12,10,4.25);house(11,4,9,7,3.54,1,'01');house(-13,-12,8,7,3.5,1,'02');
   tent(17,-13,0x5c715a);tent(-20,1,0x757546);tent(20,18,0x5e694f);
   radio(6,-15,14.4);banner(6,5,8);pole(-4,7);pole(-5,-17);wire([-4,5,7],[-5,5,-17]);wire([-4,5,7],[-10,7.3,12]);
   crate(5,13);crate(6.76,13,2);crate(-6,-3,2);crate(-4.3,-3);crate(11,-10);crate(-17,16);barricade(1,3,3.9);barricade(-2,-13,4);barricade(16,-4,4,true);
   drums(4,12.4);drums(-3,-2);drums(14,-11);drums(-16,-7);
   for(const [x,z] of [[-21,19],[15,11],[-20,-18],[11,-21],[-9,-22],[21,-4],[-8,1],[-17,22],[23,11],[2,-10],[18,-21],[-23,9]])pine(land,x,z,rr(5,10),true);
   for(let j=0;j<3;j++)for(let k=0;k<3-j;k++)cyl(land,0x855b36,11+(k-1+j*.5)*.75,.39+j*.68,17,.385,4.34,1,10).rotation.x=HALF;
   solid(11,17,2.25,4.34,1.97);break;
  case 1:
   for(const [x,z,w,h,d] of [[-9,15,7,7,8],[9,9,8,10,7],[-6,-4,7,6,9],[9,-14,8,7,6],[-15,-24,7,10,8],[18,23,4,5,9]]){rock(x,z,w,h,d);rock(x+w*.4,z+d*.33,w*.6,h*.55,d*.6,0xc87945)}
   tower(16,-21,4.3,false);house(-15,-12,7,5,3.5,2,'M');arch(0,3,6,5.3);
   for(let a of [-1,1]){for(let i=-2;i<3;i++){let x=i*9,z=20*a;cyl(land,B,x,3,z,.21,6)}rod(land,0xb38456,[-20,6,a*20],[20,6,a*20],.37)}
   for(let i=0;i<14;i++){let x=(i%2?1:-1)*rr(18,22),z=rr(-30,30);cyl(land,0x456a46,x,1.2,z,.24,2.4);for(let j of [-1,1]){box(land,0x476649,x+.31*j,1.36+j*.21,z,.64,.27,.25);cyl(land,0x546d46,x+.57*j,1.72+j*.21,z,.144,.92)}}
   container(-16,23,false,0x457786);crate(4,17);crate(-9,6);barricade(-1,-14);drums(6,12);drums(-9,3);drums(13,-9);break;
  case 2:
   m.points.forEach(([x,z])=>tower(x,z,5.2,false));house(-11,-15,7,6,3.5,2,'B');house(12,9,8,7,3.6,1,'A');
   for(let a of [-1,1]){let x=a*21; tank(x,-22,4,4,0x8d99a6);mesh(land,sph,0xebedf2,x,4.25,-22,4.48,4.48,4.48);radio(a*26,-24,11)}
   crate(-10,11,2,0x4d6377);crate(-8.3,11);container(-10,-2,true,0xb34332);barricade(1,17,5);barricade(0,2,5);barricade(8,-10,5);barricade(-20,20,4);
   for(let a of [-1,1])for(let i=0;i<7;i++)pine(land,a*rr(23,28),rr(-11,26),rr(5,10),true);
   drums(-7,9);drums(15,-3);break;
  case 3:
   for(let i=-1;i<=1;i++)crane(i*18,-36);
   lane(0,0,9,55);
   for(let [x,z,a,n] of [[-18,15,0,2],[-8,9,1,1],[12,16,0,1],[20,8,1,2],[-19,0,1,1],[8,3,0,1],[-12,-8,0,2],[13,-11,1,1],[-21,-18,0,2],[5,-18,0,2]])container(x,z,a,pick([0xaa3e39,0xde8634,0x247683,0x5267b0]),n);
   tower(22,-12,4.17);house(-11,-19,7,6,3.5,2,'05');
   for(let i of [-1,1]){pole(5*i,-6,6);pole(4.5*i,16,6);barricade(4.5*i,-4,3,true);drums(i*12,6);drums(i*9,-12)}
   sign(5,3.25,-16.29,6,1.37,'DOCK   //   04','#0bb2bd','#fff');break;
  case 4:
   arch(0,13,7,5.8);arch(0,-12,9,6.6);
   for(let a of [-1,1]){
    for(let i=-1;i<=1;i++){
     let x=a*(12+(i===0?1:0)),z=14*i;
     wall(x,z,4,4,1.2,B);wall(x,z,3.15,3.15,2.1,C,1.2);wall(x,z,2.76,2.76,rr(1,3),B,3.3);wall(x,z,2.12,2.12,1.2,C,5);
     box(land,A,x,2.55,z,3.4,.31,3.41);palm(a*rr(21,25),z+4,rr(6,10),true)
    }
    for(let i=0;i<6;i++)palm(a*rr(25,28),rr(-25,25),rr(6,11));
    wall(a*21,-12,7,2.33,2.4);wall(a*17,20,4,2.3,1.28);
    drums(a*9,13)
   }
   tower(-21,-6,3.74,false);rock(6,6,4,2.14,3);rock(-6,-5,4,2.75,4);arch(18,8,5.6,4.1);break;
  case 5:
   house(-12,11,8,7,3.7,0,'61');house(13,10,7,9,4,0,'62');house(0,-3,8,7,3.6,0,'63');house(-16,-16,9,7,3.8,0,'64');house(18,-7,7,6,3.7,0,'65');
   arch(0,13,7,4.5);arch(9,-10,4.6,5.3);arch(-8,-6,4.7,4.65);
   for(let i=-2;i<=2;i++){let x=i*11;box(far,C,x,2,-33,10,8,7);mesh(far,sph,i%2?A:0xe6cb96,x,6,-33,4.6,4.5,4.6);cyl(far,B,x,10,-33,.095,3)}
   for(let a of [-1,1]){palm(a*19,19,7);palm(a*22,2,6);palm(a*22,-20,7);drums(a*7,8);crate(a*7,-16,2)}
   for(let z of [8,12,-13]){wire([-11,6,z],[11,6,z]);for(let i=-9;i<10;i+=1.5){let y=5.56-Math.sin((i+11)*PI/22)*1.4;box(land,pick([0xdc602a,0x11858e,bone]),i,y,z,1.18,.87,.045).rotation.z=i*.026}}
   break;
  case 6:
   lane(0,0,8,57);
   for(let a of [-1,1]){
    for(let i=-1;i<=1;i++){tank(a*11,i*15,2.84,rr(5,9),C);tank(35*a,i*19,2.9,19,steel);drums(a*7,i*15+2)}
    for(let i=0;i<3;i++)rod(land,i===1?A:B,[a*11,5+i*.66,-27],[a*11,5+i*.66,27],.33,12);
    for(let i=0;i<4;i++){let z=-21+i*14;box(land,B,a*25,2.73,z,.68,5.46,1);solid(a*25,z,.68,1,5.46)}
    light(a*25,5.46,0,.46,.43,53,0xff7c28);
    for(let j=0;j<13;j++){light(a*17,.026,-26+j*4,2.1,.04,.68,0xff591b)}
    tower(a*22,a*4-4,4.3,false);crate(a*5,12,2,0x616362)
   }
   arch(0,-10,10,5);container(0,3,0,0x4f616a);barricade(0,-17);break;
  case 7:
   for(let i=-1;i<=1;i++){rotor(i*31,-48);rotor(39,i*25);rotor(-42,i*25)}
   lane(0,0,11,71);
   for(let a of [-1,1]){container(a*13,14,1,C,2);house(a*16,-10,7,7,3.7,2,'H');tank(a*10,-24,3,6,0xbebdbc);pole(a*7,-13);crate(a*9,2,2);drums(a*9,-2);barricade(a*6,-8,4,true);light(a*22,.065,0,.19,.085,70,0xffc33f)}
   tower(-16,22,4.1);radio(21,-26,13);barricade(0,12,5);strip(0,-9,4,.62,bone,.033);for(let a of [-1,1])strip(1.7*a,-9,.61,5,bone,.033);
   for(let i=0;i<32;i++)box(land,A,Math.sin(i*TAU/32)*4.37,.033,-9+Math.cos(i*TAU/32)*4.37,.86,.021,.22).rotation.y=i*TAU/32;
   break;
  case 8:
   for(let a of [-1,1]){
    house(a*14,7,7,7,3.93,0,'0'+(2+a));portal(a*8,-7,7);portal(a*19,-6,5);portal(a*22,18,6);
    barricade(a*13,-16,5);drums(a*8,3);strip(a*5,0,.16,52,A);
    for(let i=0;i<8;i++){let z=i*6-22;light(a*24,.033,z,.24,.06,3.2,0xff33bd)}
   }
   tower(0,-4,3.5,false);radio(-15,-22,9);barricade(0,12);arch(0,-18,8,6);
   sign(0,6.34,-16.94,8,1.18,'S K Y   /   0 9','#b01975');break;
  case 9:
   for(let i=0;i<8;i++){
    let a=i*TAU/8+.39,x=Math.sin(a)*21,z=Math.cos(a)*21;portal(x,z,rr(4,8),3.7);
    for(let j=0;j<8;j++){let l=6+j*1.78;light(l*Math.sin(a),.019,l*Math.cos(a),.2,.03,1.67,A);land.children[land.children.length-1].rotation.y=a}
   }
   for(let a of [-1,1]){
    tower(a*23,10,4,false);barricade(a*8,-7,5);barricade(a*7,10,4);drums(a*10,3);drums(a*17,-7);arch(a*18,-17,5.8,5);
    for(let j=0;j<4;j++)portal(a*(7+j*6.4),-30,15-j*2,3.1)
   }
   for(let i=0;i<3;i++){
    let q=mesh(far,geom('torus'+i,()=>new T.TorusGeometry(11+i*.5,.13,6,64)),i===1?B:0xff9a53,0,11,-35,1,1,1,false);q.rotation.y=i*.38-.38
   }
   break;
 }
 // Ground details and distant markers
 for(let i=0;i<([0,1,2,4,5,9].includes(id)?460:130);i++){
  let x=rr(-R,R),z=rr(-D,D),rad=rr(.027,.21),c=pick([B,m.soil,m.soil,steel]);if(Math.abs(x)<3&&r()<.86)continue;
  mesh(land,stone,c,x,.018,z,rad,rad*.48,rad*.74);
  if((id===0||id===4)&&r()<.67)for(let k=0;k<4;k++)cyl(land,pick([0x858143,0x596331,0xb3984a]),x+k*.095,.14,z,.079,rr(.21,.57),0,3).rotation.z=rr(-.6,.6)
 }
 for(let i=0;i<4;i++){let a=TAU*i/4,l=id===0||snow?15:9;radio(Math.cos(a)*(R+8)+6,Math.sin(a)*(D+10),l,far)}
 batch(land);batch(far,false,false);
 const wCount=id===3?940:410,weatherGeom=new T.BufferGeometry(),pts=new Float32Array(wCount*3);
 for(let j=0;j<wCount;j++){pts[j*3]=rr(-R,R);pts[j*3+1]=rr(.1,16);pts[j*3+2]=rr(-D,D)}
 weatherGeom.setAttribute('position',new T.BufferAttribute(pts,3));weatherGeom.userData.baked=true;
 const fx=new T.Points(weatherGeom,owned(new T.PointsMaterial({color:snow?0xffffff:id===3?0x99ccff:night?0xff7b2c:0xffdb8a,size:snow?.098:.051,opacity:snow||night?.9:.7,transparent:true,depthWrite:false,blending:T.AdditiveBlending})));
 scene.add(fx);
 function tick(dt,t){
  for(let j=0;j<pts.length;j+=3){pts[j]+=dt*(.31+Math.sin(j)*.18);if(pts[j]>R)pts[j]=-R;pts[j+1]+=dt*(id===3?-15:snow?-2.8:.49);if(pts[j+1]<0)pts[j+1]=16;else if(pts[j+1]>16)pts[j+1]=0}
  weatherGeom.attributes.position.needsUpdate=true;
  flags.forEach(f=>f.children.forEach((v,i)=>{v.position.z=Math.sin(t*5-i*1.4)*.078*i;v.rotation.y=Math.cos(t*5-i*1.4)*.23*i}));rotors.forEach(g=>g.rotation.z+=dt*.64);
 }
 return {id,m,scene,sky,sun,walls,props,tick,R,D}
}
