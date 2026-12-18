"use strict";
function rayBox(o,iv,a,b,c,d,e,f,limit){
 const x1=(a-o.x)*iv.x,x2=(d-o.x)*iv.x;
 let lo=Math.max(0,Math.min(x1,x2)),hi=Math.min(limit,Math.max(x1,x2));if(hi<lo)return Infinity;
 const z1=(c-o.z)*iv.z,z2=(f-o.z)*iv.z;
 lo=Math.max(lo,Math.min(z1,z2));hi=Math.min(hi,Math.max(z1,z2));if(hi<lo)return Infinity;
 const y1=(b-o.y)*iv.y,y2=(e-o.y)*iv.y;
 lo=Math.max(lo,Math.min(y1,y2));hi=Math.min(hi,Math.max(y1,y2));
 return hi>=lo?lo:Infinity
}
function inverted(d){return V(1/(d.x||1e-10),1/(d.y||1e-10),1/(d.z||1e-10))}
function rayWall(o,iv,max){
 let dist=Infinity;
 for(const b of world.walls){
  const t=rayBox(o,iv,b.x1,b.lo,b.z1,b.x2,b.hi,b.z2,max);
  if(t<dist){dist=t;max=t}
 }
 if(iv.y<0&&-o.y*iv.y<dist&&-o.y*iv.y<=max)dist=-o.y*iv.y;
 return dist
}
function visible(a,b){const dir=b.clone().sub(a),d=dir.length();return rayWall(a,inverted(dir.normalize()),d)>=d-.06}
function surface(x,z,y=99,r=.08){
 let floor=0;for(let b of world.walls)if(b.hi<=y&&x+r>b.x1&&x-r<b.x2&&z+r>b.z1&&z-r<b.z2&&b.hi>floor)floor=b.hi;return floor
}
function clearAt(x,z,y,r,h,step=0){
 if(Math.abs(x)>world.R-r-.21||Math.abs(z)>world.D-r-.21)return false;
 for(const b of world.walls)if(y+step+.001<b.hi&&y+h-.001>b.lo&&x+r>b.x1&&x-r<b.x2&&z+r>b.z1&&z-r<b.z2)return false;
 return true
}
function walk(p,dx,dz,dt,r,h){
 const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/.16));
 for(let k=0;k<n;k++){
  let step=p.ground?.315:0;
  if(clearAt(p.x+dx/n,p.z,p.y,r,h,step)){
   p.x+=dx/n;if(step)p.y=Math.max(p.y,surface(p.x,p.z,p.y+step,r))
  }
  if(clearAt(p.x,p.z+dz/n,p.y,r,h,step)){
   p.z+=dz/n;if(step)p.y=Math.max(p.y,surface(p.x,p.z,p.y+step,r))
  }
 }
 const floor=surface(p.x,p.z,p.y+.002,r);
 p.dy-=(world.id===8?12:23)*dt;
 let ny=p.y+p.dy*dt;
 if(p.dy>0)for(let b of world.walls)if(b.lo>=p.y+h-.001&&b.lo<ny+h&&p.x+r>b.x1&&p.x-r<b.x2&&p.z+r>b.z1&&p.z-r<b.z2){ny=b.lo-h-.002;p.dy=0}
 p.ground=ny<=floor+.001;
 if(p.ground){ny=floor;p.dy=0}
 p.y=ny
}
// Shared navigation field for patrols when sight lines are broken.
function navigation(){
 const {R,D}=world,W=R*2+1,H=D*2+1,N=W*H,open=new Uint8Array(N),dist=new Int16Array(N),queue=new Int16Array(N),off=[-1,1,-W,W];
 const at=(x,z)=>Math.round(x)+R+(Math.round(z)+D)*W,X=i=>i%W-R,Z=i=>Math.floor(i/W)-D;
 for(let i=0;i<N;i++)open[i]=clearAt(X(i),Z(i),0,.44,1.92)?1:0;
 function closest(x,z){
  const i=at(x,z);if(open[i])return i;
  for(let n=1;n<14;n++)for(let l=-n;l<=n;l++)for(let j of [i+n*W+l,i-n*W+l,i+l*W-n,i+l*W+n])if(open[j]&&Math.abs(X(j)-x)<=n+1)return j;
  return at(0,D-4)
 }
 let old=-1;
 function sync(x,z){
  const i=closest(x,z);if(old===i)return;old=i;dist.fill(-1);dist[i]=0;queue[0]=i;let a=0,b=1;
  while(a<b){let q=queue[a++];for(let o of off)if(open[q+o]&&dist[q+o]<0){dist[q+o]=dist[q]+1;queue[b++]=q+o}}
 }
 function step(x,z){
  const i=closest(x,z);let next=i;
  for(let o of off)if(dist[i+o]>=0&&(dist[next]<0||dist[i+o]<dist[next]))next=i+o;
  return [X(next),Z(next)]
 }
 function spot(x,z){
  let n=closest(x,z);if(dist[n]<0){let best=1e6;for(let j=0;j<N;j++)if(dist[j]>=0){let d=(x-X(j))**2+(z-Z(j))**2;if(d<best){n=j;best=d}}}
  return [X(n),Z(n)]
 }
 sync(0,D-4);return {sync,step,spot}
}
