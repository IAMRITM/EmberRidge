"use strict";
function weaponModel(i,arms=true){
 const w=stats(i),root=group(),p=group(root),mag=group(root),slide=group(root),hand=group(root),right=group(root);
 const black=0x141d29,gray=0x384353,mid=0x586579,pale=[0xd9d3bc,0x444e61,0xaf4221,0x90d3db][w.paint],A=w.accent,edge=0xc4d1d1,glove=0x202935;
 const len=[.46,.32,.54,.67,.5][i],end=-len-.16,wide=i===4?.135:.097,fy=i===4?-.027:0;
 const pipe=(g,c,y,z,r,h,lit=true,x=0)=>{let b=cyl(g,c,x,y,z,r,h,1,16,lit);b.rotation.x=HALF;return b};
 function bolt(g,x,y,z,r=.008){
  let b=cyl(g,mid,x,y,z,r,.008,1,8);b.rotation.z=HALF;let a=box(g,black,x+Math.sign(x)*.0042,y,z,.002,.003,.012);a.rotation.x=z*25
 }
 // Stock and receiver
 bevel(p,black,0,-.017,.19,.082,.102,.28);bevel(p,gray,0,-.045,.346,.105,.17,.141);
 bevel(p,black,0,-.046,.428,.12,.194,.036);bevel(p,pale,0,.026,.26,.092,.057,.22);
 for(let j=0;j<5;j++)box(p,black,0,-.061,.304+j*.021,.108,.073,.012).rotation.x=.26;
 bevel(p,black,0,-.02,-.029,wide,.147,.366,.16);
 bevel(p,pale,0,.013,-.009,wide+.003,.088,.318);
 bevel(p,gray,0,.018,.137,wide+.006,.12,.057);
 bevel(p,black,0,.021,.167,wide*.82,.092,.014);
 bevel(p,A,0,.029,.177,wide*.52,.012,.007,.13,false);
 box(p,gray,0,-.148,.058,.068,.186,.084).rotation.x=-.29;
 for(let j=0;j<5;j++)box(p,black,0,-.105-j*.027,.049+j*.008,.073,.011,.086).rotation.x=-.29;
 box(p,black,0,-.132,-.026,.03,.013,.123);box(p,black,0,-.102,-.072,.026,.066,.016);box(p,edge,0,-.102,-.012,.013,.048,.01).rotation.x=-.31;
 const ml=[.206,.238,.14,.12,.179][i]*(w.mag===1?1.26:w.mag===2?.85:1);
 mag.position.set(0,-.062,-.14);const magBlock=group(mag);
 if(i===4){
  cyl(magBlock,black,0,-.09,0,.091,.18);for(let j=0;j<4;j++)cyl(magBlock,A,0,-.04-j*.039,0,.094,.012,1,16,false)
 }else{
  const mw=i===1?.06:.077;
  bevel(magBlock,gray,0,-ml*.45,0,mw,ml,.106,.08);bevel(magBlock,w.mag===2?edge:A,0,-ml*.94,0,mw+.012,.033,.116);
  for(let j=0;j<3;j++)box(magBlock,black,0,-ml*.51,-.029+j*.029,mw+.002,ml*.53,.013)
 }
 magBlock.rotation.x=i===1?.07:.19;
 // Vented fore-end and working bolt
 const l=len-.149;
 bevel(p,gray,0,fy,-.16-l*.5,wide*.95,.098,l+.043);
 bevel(p,pale,0,fy+.01,-.16-l*.5,wide*1.04,.086,l);
 bevel(p,black,0,fy,-len-.008,wide*1.08,.12,.047);
 bevel(p,A,0,fy,-len+.027,wide*1.074,.12,.02);
 for(let j=0;j<l/.035-1;j++){
  box(p,black,0,fy+.02,-.18-j*.035,wide*1.05,.023,.023).rotation.x=-.27;
  box(p,gray,0,fy-.038,-.18-j*.035,wide*.99,.044,.019)
 }
 const rail=i===4?.36:len+.089;
 box(p,black,0,.061,.126-rail/2,.055,.022,rail);
 for(let j=0;j<rail/.019;j++)box(p,gray,0,.076,.122-j*.019,.071,.012,.012);
 for(let a of [-1,1]){
  let x=a*(wide/2+.004);
  box(p,black,x,.014,.006,.007,.043,.15);box(slide,mid,x+.002*a,.013,.023,.01,.028,.096);
  box(p,A,x,-.016,-.124,.011,.059,.069);
  for(let j=0;j<3;j++)box(p,black,x+.007*a,-.017,-.142+j*.017,.003,.036,.009).rotation.x=.38;
  bolt(p,x,-.032,.096);bolt(p,x,.032,.109);bolt(p,x,-.046,-.057);
  for(let j=0;j<5;j++)box(p,edge,x+.003*a,-.048,-.034+j*.01,.002,.01,.004)
 }
 box(slide,black,.074,.025,.054,.084,.026,.031);bevel(slide,A,.115,.025,.054,.029,.036,.046);
 if(i===3){bolt(slide,.128,.024,.054,.023);pipe(p,black,-.072,-.53,.031,.27)}
 if(i===2){pipe(p,gray,-.081,-.42,.037,.5);bevel(slide,black,0,-.065,-.354,.13,.099,.206);for(let j=0;j<9;j++)bevel(slide,A,0,-.064,-.435+j*.021,.134,.101,.01)}
 let muzzle=end;
 if(i===4){
  pipe(p,black,0,-.439,.092,.42);for(let k=0;k<8;k++)pipe(p,k%2?A:gray,0,-.43-k*.027,.097,.015,!Boolean(k%2));
  for(let a of [-1,1])bevel(p,pale,.103*a,0,-.473,.042,.148,.34);
  pipe(p,gray,0,-.644,.101,.058)
 }else{
  pipe(p,black,0,-len-.081,.024,.179);pipe(p,gray,0,-len-.067,.028,.053)
 }
 if(w.barrel===2){muzzle-=.214;pipe(p,black,0,end-.097,.045,.243);for(let j=0;j<4;j++)pipe(p,gray,0,end-.037-j*.035,.046,.006)}
 else if(w.barrel===1){muzzle-=.089;bevel(p,black,0,0,end-.04,.087,.07,.111);for(let j=0;j<3;j++)box(p,mid,0,0,end-.014-j*.03,.09,.04,.015)}
 else if(w.barrel===3){muzzle-=.22;pipe(p,mid,0,end-.105,.027,.24);pipe(p,A,0,muzzle+.047,.032,.018);pipe(p,black,0,muzzle,.036,.071)}
 else{muzzle-=.034;pipe(p,black,0,end,.032,.073);pipe(p,A,0,end+.027,.033,.008)}
 pipe(p,0x050a10,0,muzzle-.006,.017,.007);
 const optic=w.optic,oy=[.108,.147,.155,.163][optic];
 if(optic>1){
  const rr=optic===3?.061:.051;
  for(let a of [-1,1])bevel(p,black,0,.104,a*.093,.071,.064,.043);
  pipe(p,black,oy,-.062,rr*.7,.372);pipe(p,gray,oy,-.232,rr,.142);pipe(p,black,oy,.103,rr,.131);
  for(let j=0;j<4;j++)pipe(p,j===2?A:mid,oy,.127-j*.012,rr+.002,.006);
  cyl(p,gray,0,oy+.047,-.045,.031,.04);cyl(p,A,0,oy+.067,-.045,.032,.006);
  pipe(p,0x103044,oy,.169,rr*.79,.008);pipe(p,0x275360,oy,-.307,rr*.84,.01);
  pipe(p,0x62adad,oy+.019,.175,.012,.003,false,-.013)
 }else if(optic===1){
  bevel(p,black,0,.095,.037,.099,.046,.112);
  bevel(p,mid,0,.112,.046,.093,.017,.077);
  for(let a of [-1,1]){
   box(p,gray,a*.047,.15,.042,.012,.078,.038).rotation.z=a*.053;
   box(p,black,.047*a,.148,.056,.013,.062,.015);
   box(p,0x8bf6ea,.036*a,.11,.099,.009,.006,.004,false);
   box(p,gray,a*.04,.193,.042,.014,.028,.037).rotation.z=a*.72
  }
  box(p,gray,0,.2,.042,.067,.013,.038);box(p,black,0,.2,.055,.067,.014,.014);
  pipe(p,0xff3820,oy,.048,.002,.01,false);
  bevel(p,black,0,.092,.097,.075,.025,.017);box(p,A,0,.095,.108,.028,.005,.006,false)
 }else{
  for(let a of [-1,1]){box(p,black,a*.022,.095,.116,.015,.047,.03);box(p,0xf5ebbd,a*.022,.109,.132,.007,.007,.005,false)}
  box(p,black,0,.079,-len,.012,.068,.02);box(p,A,0,.108,-len+.011,.008,.01,.005,false)
 }
 const gripZ=i===1?-.243:-.317;
 if(w.grip===1){bevel(p,black,0,-.123,gripZ,.075,.171,.075);bevel(p,A,0,-.199,gripZ,.08,.019,.083)}
 if(w.grip===2){bevel(p,black,-.061,-.023,-len+.097,.06,.055,.132);pipe(p,0xff172d,-.023,-len+.023,.012,.012,false,-.066)}
 if(arms){
  const sleeve=(g,a)=>{
   const gloveColor=0x584b42;
   bevel(g,glove,0,-.008,0,.116,.113,.148,.29);
   for(let j=0;j<4;j++){
    let f=bevel(g,j===1?0x9d7c55:gloveColor,.033*a,.025,-.066+j*.038,.099,.077,.034,.23);f.rotation.z=a*.49;
    bevel(g,0x353639,.074*a,.038,-.067+j*.038,.021,.049,.032)
   }
   bevel(g,gloveColor,.055*a,-.037,.013,.039,.043,.128).rotation.x=.42;
   rod(g,black,[0,-.034,.022],[a*.045,-.078,.119],.068,9);
   rod(g,0x333e4b,[a*.029,-.076,.09],[a*.198,-.181,.42],.087,9);
   rod(g,A,[a*.038,-.076,.105],[a*.052,-.09,.135],.09,10);
   rod(g,black,[a*.061,-.09,.14],[a*.077,-.113,.17],.094,10);
   rod(g,0x465062,[a*.079,-.113,.174],[a*.162,-.176,.352],.097,9);
  };
  sleeve(hand,-1);sleeve(right,1);right.position.set(.03,-.148,.063);hand.position.set(-.05,w.grip===1?-.136:-.084,gripZ);
  batch(hand,false,false);batch(right,false,false)
 }
 batch(p,false,false);batch(mag,false,false);batch(slide,false,false);
 const flash=group(root,0,0,muzzle-.023);
 for(let j=0;j<6;j++){let f=group(flash);f.rotation.z=j*PI/3;mesh(f,diamond,j%2?0xffab29:0xffffbd,0,.069,-.064,.023,.098,.067,false)}
 mesh(flash,diamond,0xffeca3,0,0,-.1,.07,.07,.26,false);
 halo(flash,0,0,0,i===4?0x2daeff:0xff8726,.85);flash.visible=false;
 return {root,mag,slide,hand,right,flash,oy,muzzle,gripZ,handY:hand.position.y,w}
}
function enemyModel(type){
 const root=group(),body=group(root),core=group(body),arms=group(body),legs=[],rot=[],drone=type==='drone',boss=type==='boss',heavy=boss||type==='heavy',sniper=type==='sniper';
 const skin=boss?0xfb482c:sniper?0xe4ebe2:heavy?0xe88b32:type==='rush'?0xd55346:0xbfc4c4,black=0x1b202c,metal=0x424858,hot=0xff2918;
 const size=boss?2.12:heavy?1.26:sniper?1.07:1;
 if(drone){
  bevel(core,black,0,0,0,.74,.46,.54,.24);bevel(core,skin,0,.113,0,.81,.266,.55,.31);
  mesh(core,sph,hot,0,0,.245,.164,.155,.132,false);halo(body,0,0,.362,hot,.68);
  for(let a of [-1,1]){
   box(core,metal,.5*a,0,0,.4,.12,.19);
   cyl(core,black,.7*a,.06,0,.29,.12,1,10);cyl(core,hot,.7*a,.02,0,.304,.033,1,10,false);
   rot.push(box(body,metal,.7*a,.153,0,.72,.041,.086))
  }
 }else{
  bevel(core,black,0,1.08,0,.526,.67,.39,.2);
  bevel(core,skin,0,1.254,.041,.645,.398,.427,.25);
  bevel(core,metal,0,1.198,.219,.463,.29,.132,.16);
  bevel(core,hot,0,1.24,.293,.177,.054,.03,.13,false);
  bevel(core,black,0,.875,0,.61,.143,.43);
  for(let a of [-1,1]){
   box(core,metal,a*.232,.911,.207,.129,.15,.077);
   bevel(core,black,a*.122,1.28,-.228,.22,.517,.268);
   box(core,hot,a*.122,1.31,-.367,.044,.27,.021,false)
  }
  cyl(core,black,0,1.471,0,.14,.221);
  bevel(core,black,0,1.688,0,.454,.433,.428,.26);
  bevel(core,skin,0,1.81,-.014,.476,.248,.456,.26);
  bevel(core,black,0,1.7,.203,.47,.151,.093,.24);
  bevel(core,hot,0,1.706,.253,.414,.068,.018,.2,false);box(core,0xffdb9c,0,1.708,.266,.25,.022,.014,false);
  halo(body,0,1.71,.292,hot,.62);
  for(let a of [-1,1]){
   let leg=group(root,.166*a,.839,0);legs.push(leg);
   bevel(leg,metal,0,-.205,0,.219,.421,.249);
   bevel(leg,black,0,-.553,-.034,.201,.45,.232);
   bevel(leg,skin,0,-.482,.076,.217,.27,.174,.26);
   bevel(leg,black,0,-.747,.045,.244,.16,.39);
   batch(leg,false,true);
   const x=a*.371;
   bevel(arms,heavy?skin:metal,x,1.288,0,heavy?.36:.212,heavy?.37:.265,heavy?.469:.31,.25);
   if(heavy)box(arms,black,x,1.51,0,.323,.079,.35);
   rod(arms,metal,[x,1.252,0],[x,1.045,.139],.115);
   rod(arms,black,[x,1.06,.139],[-.09,1.248,.433+.19*a],.101);
  }
  bevel(arms,black,-.12,1.299,.46,.197,.232,.66);
  bevel(arms,skin,-.12,1.325,.617,.204,.165,.369);
  const l=sniper?.76:.27;
  rod(arms,metal,[-.12,1.354,.747],[-.12,1.354,.75+l],heavy?.124:.058);
  rod(arms,hot,[-.12,1.354,.74+l],[-.12,1.354,.76+l],heavy?.094:.039,8,false);
  if(sniper){rod(arms,black,[-.12,1.482,.28],[-.12,1.482,.716],.074);cyl(core,black,-.256,1.86,0,.016,.63)}
  if(boss)for(let a of [-1,1]){box(core,metal,a*.34,1.69,-.137,.212,.48,.41);box(core,hot,a*.34,1.755,.077,.124,.18,.031,false)}
  batch(arms,false,true)
 }
 batch(core,false,true);root.scale.setScalar(size);
 const flare=halo(body,drone?0:-.12,drone?0:1.35,drone?.34:sniper?1.52:1.04,0xff6123,1.5);flare.visible=false;
 return {root,body,legs,arms,rot,size,flare}
}
function deviceModel(type){
 const root=group(),b=group(root),float=group(root),k=type==='jam',c=k?0xff8226:0x42ffdb;
 if(type==='barrel'){
  cyl(b,0xb73228,0,.61,0,.43,1.22,1,14);
  for(let y of [.07,.365,.861,1.19])cyl(b,0x29303c,0,y,0,.456,.061,1,14);
  cyl(b,0xff7225,0,.62,0,.44,.177,1,14,false)
 }else if(type==='drop'){
  bevel(b,0x143540,0,.24,0,.74,.45,.52);box(b,c,0,.24,0,.126,.31,.535,false);box(b,c,0,.24,0,.36,.115,.536,false);
 }else{
  cyl(b,0x273b47,0,.18,0,.74,.36,1,8);cyl(b,c,0,.342,0,.76,.062,1,8,false);
  if(k||type==='hold'){
   bevel(b,0x394251,0,1.036,0,1.07,1.454,.79);
   for(let a of [-1,1]){cyl(b,0x1c2432,.396*a,1.74,0,.049,1.33);cyl(b,c,.396*a,2.4,0,.069,.154,1,6,false)}
   for(let j=0;j<4;j++)box(b,c,0,.684+j*.233,0,.71,.084,.815,false);
  }
  if(type==='exit'||type==='hold'){
   let radius=type==='exit'?2.85:5.25;
   for(let j=0;j<42;j++){let a=TAU*j/42;box(b,c,Math.sin(a)*radius,.065,Math.cos(a)*radius,radius*.116,.1,.132,false).rotation.y=a}
  }
  mesh(float,diamond,c,0,0,0,.338,.49,.338,false);
  halo(root,0,k?2.21:1.21,0,c,1.5);
 }
 batch(b,false);return {root,float}
}

// Cold-start flyover, search orbit and extraction approach.
function dropship(scene){
 const root=group(scene),hull=group(root),fans=[],rim=0xe35927,body=0x293540,trim=0x4b5553,glass=0x0d2330;
 bevel(hull,body,0,0,0,2.1,1.58,5.25,.25);
 bevel(hull,trim,0,.24,-2.62,1.93,1.11,1.34,.31);
 bevel(hull,glass,0,.22,-3.15,1.82,.81,1.38,.25);
 bevel(hull,trim,0,-.254,-3.19,1.85,.54,1.59,.23);
 bevel(hull,body,0,.69,3.54,.67,.68,3.9,.26).rotation.x=-.26;
 bevel(hull,rim,0,1.36,5.04,.23,1.84,.93,.12).rotation.x=-.3;
 box(hull,body,0,1.4,5.33,3.3,.16,1.02);
 box(hull,trim,0,.42,-.33,8.48,.29,1.74);box(hull,rim,0,.36,-1.14,8.2,.23,.17);
 for(let a of [-1,1]){
  const x=a*3.97;
  bevel(hull,body,x,.44,-.38,1.29,1.18,3.21,.39);
  bevel(hull,rim,x,.44,-1.34,1.33,1.21,.29,.39);
  cyl(hull,trim,x,1.24,-.41,.4,.79);
  cyl(hull,body,x,1.65,-.41,.51,.19);
  const blade=group(root,x,1.78,-.41);
  for(let i=0;i<3;i++){let b=group(blade);b.rotation.y=TAU*i/3;box(b,body,1.59,0,0,3.25,.062,.27);box(b,rim,3.05,0,0,.28,.066,.288)}
  batch(blade,false,false);fans.push(blade);
  box(hull,trim,1.03*a,.026,.13,.14,1.21,2.31);
  for(let j=0;j<2;j++)box(hull,glass,1.115*a,.21,-.37+j*.94,.04,.48,.777);
  box(hull,rim,1.119*a,-.27,.13,.05,.22,1.91);
  for(let j of [-1,1])rod(hull,body,[.72*a,-.38,j*1.52],[1.15*a,-1.01,j*1.52],.108);
  rod(hull,body,[1.15*a,-1.01,-2.15],[1.15*a,-1.01,2.15],.089);
  rod(hull,body,[.25*a,.64,-3.75],[.56*a,-.19,-3.85],.042);
  const color=a===1?0x49ffda:0xff4631;
  box(hull,color,a*4.63,.43,-.44,.144,.235,.36,false);halo(root,a*4.69,.43,-.44,color,1.95)
 }
 box(hull,0xffd697,0,-.53,-3.39,.74,.12,.43,false);halo(root,0,-.65,-3.52,0xffbb75,2.2);
 batch(hull,false,false);
 function fly(t,evac,dt){
  fans.forEach((v,i)=>v.rotation.y=t*(i?36:-36));
  const a=(t-6.3)*.286,first=t<6.3;
  const x=first?-25+9.32*t:33.716*Math.cos(a),z=first?14-7.31*t:-32.053+Math.sin(a)*31;
  let y=first?8.12+t*1.99:20.66+Math.sin(a*2)*2.65;
  const k=evac?clamp((t-evac.at)*.28,0,1):0,blend=k*k*(3-2*k);
  root.position.set(lerp(x,evac?evac.x:0,blend),lerp(y,evac?8.7+Math.sin(t*2)*.24:9,blend),lerp(z,evac?evac.z:0,blend));
  root.rotation.set((first?-.08:.03)* (1-blend),lerp(first?-.904:lerp(-.904,-PI-a,clamp((t-6.3)*.65,0,1)),.63-(Math.round((a+PI+.63)/TAU)*TAU),blend),lerp(first?-.18:.2,.04*Math.sin(t),blend),'YXZ')
 }
 return {root,fly}
}
