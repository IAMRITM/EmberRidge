"use strict";
const T=THREE, V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), PI=Math.PI, HALF=PI/2;
const geomStore=new Map(), matStore=new Map();
function geom(k,fn){if(!geomStore.has(k))geomStore.set(k,fn());return geomStore.get(k)}
function mat(c,lit=true){if(c&&c.isMaterial)return c;const key=c+':'+lit;if(!matStore.has(key)){const m=lit?new T.MeshLambertMaterial({color:c}):new T.MeshBasicMaterial({color:c});matStore.set(key,m)}return matStore.get(key)}
function group(p,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);if(p)p.add(g);return g}
function mesh(p,a,c,x,y,z,w=1,h=1,d=1,lit=true){const m=new T.Mesh(a,mat(c,lit));m.position.set(x,y,z);m.scale.set(w,h,d);p.add(m);return m}
const cube=new T.BoxGeometry(), stone=new T.DodecahedronGeometry(1,0),diamond=new T.OctahedronGeometry(1), sph=new T.IcosahedronGeometry(1,1);
function box(p,c,x,y,z,w,h,d,lit=true){return mesh(p,cube,c,x,y,z,w,h,d,lit)}
function cyl(p,c,x,y,z,r,h,t=1,n=10,lit=true){return mesh(p,geom('c'+n+'/'+t,()=>new T.CylinderGeometry(t,1,1,n)),c,x,y,z,r,h,r,lit)}
function rod(p,c,a,b,r,n=6,lit=true){const u=V(...a),v=V(...b),mid=u.clone().lerp(v,.5),m=cyl(p,c,mid.x,mid.y,mid.z,r,u.distanceTo(v),1,n,lit);m.quaternion.setFromUnitVectors(V(0,1,0),v.sub(u).normalize());return m}
function bevel(p,c,x,y,z,w,h,d,cut=.14,lit=true){
 const a=geom('b'+cut,()=>{let s=new T.Shape(),r=.5-cut;s.moveTo(-.5,-r);s.lineTo(-r,-.5);s.lineTo(r,-.5);s.lineTo(.5,-r);s.lineTo(.5,r);s.lineTo(r,.5);s.lineTo(-r,.5);s.lineTo(-.5,r);s.closePath();return new T.ExtrudeGeometry(s,{depth:1,bevelEnabled:false}).translate(0,0,-.5)});
 return mesh(p,a,c,x,y,z,w,h,d,lit);
}
const colMat=new T.MeshLambertMaterial({vertexColors:true}), glowMat=new T.MeshBasicMaterial({vertexColors:true});
// Bake rigid assemblies into two draw calls including each piece's colour and normals.
function batch(g,cast=true,receive=true){
 g.updateWorldMatrix(true,true);
 const inv=g.matrixWorld.clone().invert(),v=V(),ma=new T.Matrix4(),nor=new T.Matrix3(),sub=[[],[]];
 g.traverse(o=>{if(o.isMesh)sub[o.material.isMeshBasicMaterial?1:0].push(o)});
 for(let k=0;k<2;k++){
  const list=sub[k];if(!list.length)continue;
  let vs=0,ix=0;
  for(const o of list){let a=o.geometry;vs+=a.attributes.position.count;ix+=a.index?a.index.count:a.attributes.position.count}
  const pos=new Float32Array(vs*3),norm=new Float32Array(vs*3),rgb=new Float32Array(vs*3),ind=new (vs>65535?Uint32Array:Uint16Array)(ix);
  let u=0,i=0;
  for(const o of list){
   ma.multiplyMatrices(inv,o.matrixWorld);nor.getNormalMatrix(ma);
   const geo=o.geometry,{position,normal,color}=geo.attributes,idx=geo.index,c=o.material.color;
   for(let j=0;j<(idx?idx.count:position.count);j++)ind[i++]=u+(idx?idx.getX(j):j);
   for(let j=0;j<position.count;j++,u++){
    v.fromBufferAttribute(position,j).applyMatrix4(ma).toArray(pos,u*3);
    v.fromBufferAttribute(normal,j).applyNormalMatrix(nor).toArray(norm,u*3);
    if(color)v.fromBufferAttribute(color,j).toArray(rgb,u*3);else c.toArray(rgb,u*3);
   }
   if(geo.userData.baked)geo.dispose();
  }
  const geo=new T.BufferGeometry();
  for(const [a,b] of [['position',pos],['normal',norm],['color',rgb]])geo.setAttribute(a,new T.BufferAttribute(b,3));
  geo.setIndex(new T.BufferAttribute(ind,1));geo.userData.baked=true;
  const m=new T.Mesh(geo,k?glowMat:colMat);m.castShadow=!k&&cast;m.receiveShadow=!k&&receive;
  if(!k)g.userData.b0=m;else g.userData.b1=m;
 }
 g.clear();if(g.userData.b0)g.add(g.userData.b0);if(g.userData.b1)g.add(g.userData.b1);
 return g;
}
function disposeGroup(o){
 if(!o)return;o.removeFromParent();o.traverse(m=>{if(m.geometry?.userData.baked)m.geometry.dispose();if(m.material?.userData.own){if(m.material.map)m.material.map.dispose();m.material.dispose()}if(m.shadow)m.shadow.dispose()});
}
function tex(canvas){const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t}
function canvas2(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')}
function fadeTexture(){
 const ctx=canvas2(128,128),gd=ctx.createRadialGradient(64,64,0,64,64,64);gd.addColorStop(0,'#fff');gd.addColorStop(.33,'#ffffffaa');gd.addColorStop(1,'#ffffff00');ctx.fillStyle=gd;ctx.fillRect(0,0,128,128);return tex(ctx.canvas)
}
const softTex=fadeTexture(),dropShadow=new T.MeshBasicMaterial({map:softTex,color:0x100f20,transparent:true,opacity:.65,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}),quad=new T.PlaneGeometry(1,1);
function shadow(g,x,y,z,w,d){let m=mesh(g,quad,dropShadow,x,y+.027,z,w,d,1);m.rotation.x=-HALF;return m}
const glows=new Map();
function halo(p,x,y,z,color,size){
 if(!glows.has(color))glows.set(color,new T.SpriteMaterial({map:softTex,color,transparent:true,opacity:.57,depthWrite:false,blending:T.AdditiveBlending}));
 const o=new T.Sprite(glows.get(color));o.position.set(x,y,z);o.scale.setScalar(size);p.add(o);return o
}
function owned(m){m.userData.own=true;return m}
function tileTexture(index){
 const ctx=canvas2(512,512),r=rng(731+index),metal=[3,6,7,8].includes(index);
 ctx.fillStyle='#eeeeef';ctx.fillRect(0,0,512,512);
 if(metal){
  for(let i=0;i<512;i+=256)for(let j=0;j<512;j+=128){
   ctx.fillStyle=r()<.5?'#ebeaec':'#dadce0';ctx.fillRect(i,j,256,128);ctx.lineWidth=2;ctx.strokeStyle='#888998';ctx.strokeRect(i,j,256,128);
   for(let k=0;k<4;k++){ctx.fillStyle='#77777c';ctx.fillRect(i+(k%2?247:6),j+(k>1?119:6),3,3)}
   if(r()<.4)for(let k=0;k<9;k++){ctx.fillStyle='#777789';ctx.fillRect(i+15+k*5,j+32,2,63)}
  }
 }else{
  for(let i=0;i<600;i++){
   let x=r()*512,y=r()*512,a=r()*40;ctx.fillStyle='rgba(38,33,50,'+r()*.052+')';
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+a,y+8);ctx.lineTo(x+2*a,y);ctx.lineTo(x+a*.4,y+r()*34);ctx.closePath();ctx.fill();
  }
 }
 for(let i=0;i<9000;i++){const a=r();ctx.fillStyle=a<.5?'#14112712':'#ffffff65';ctx.fillRect(r()*512,r()*512,r()*3,r()*2)}
 const tx=tex(ctx.canvas);tx.wrapS=tx.wrapT=T.RepeatWrapping;return tx;
}
