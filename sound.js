"use strict";
// Synthesised audio. No audio files, streaming or browser autoplay required.
const sound=(()=>{
 let ac,out,fx,music,noise,timer,step=0;
 function prime(){
  try{
   if(!ac){
    ac=new (window.AudioContext||window.webkitAudioContext)();
    const limiter=ac.createDynamicsCompressor();limiter.threshold.value=-16;limiter.ratio.value=5;limiter.connect(ac.destination);
    out=ac.createGain();out.connect(limiter);fx=ac.createGain();fx.connect(out);music=ac.createGain();music.connect(out);
    noise=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);let q=noise.getChannelData(0);for(let i=0;i<q.length;i++)q[i]=Math.random()*2-1;
    levels();timer=setInterval(score,225)
   }
   if(ac.state==='suspended')ac.resume().catch(()=>{});
  }catch(e){ac=null}
 }
 function levels(){if(out){out.gain.value=cfg.volume*.92;music.gain.value=cfg.music*.84*(typeof fieldMusic!=='undefined'&&fieldMusic.active()?0:1)}}
 function hit(freq,end,duration,amp,wave='sine',delay=0,mus=false,pan=0){
  if(!ac||!cfg.volume||ac.state!=='running')return;
  let t=ac.currentTime+delay,s=wave==='noise'?ac.createBufferSource():ac.createOscillator(),v=ac.createGain(),node=s;
  if(wave==='noise'){s.buffer=noise;let f=ac.createBiquadFilter();f.type='lowpass';f.frequency.setValueAtTime(freq,t);f.frequency.exponentialRampToValueAtTime(end,t+duration);s.connect(f);node=f}
  else{s.type=wave;s.frequency.setValueAtTime(freq,t);s.frequency.exponentialRampToValueAtTime(end,t+duration)}
  node.connect(v);v.gain.setValueAtTime(.0001,t);v.gain.exponentialRampToValueAtTime(amp,t+Math.min(.007,duration*.12));v.gain.exponentialRampToValueAtTime(.0001,t+duration);
  if(pan&&ac.createStereoPanner){let p=ac.createStereoPanner();p.pan.value=clamp(pan,-1,1);v.connect(p);v=p}
  v.connect(mus?music:fx);s.start(t);s.stop(t+duration+.01)
 }
 function score(){
  if(!ac||document.hidden||!cfg.music||mode==='pause'||mode==='music'||(typeof fieldMusic!=='undefined'&&fieldMusic.active()))return;
  let beat=step%16,base=[55,46.25,41.2,51.91][Math.floor(step/16)%4],combat=mode==='play';step++;
  if(!beat){hit(base,base*.994,3.54,.48,'triangle',0,true);hit(base*3,base*2.99,3.1,.063,'triangle',.04,true);hit(740,152,1.98,.09,'noise',0,true)}
  if(beat%4===0||(combat&&[3,7,10,14].includes(beat))){hit(134,35,.28,.45,'sine',0,true);hit(490,88,.25,.25,'noise',0,true)}
  if(beat%4===2||beat===9){let note=base*[4,6,8,9,8,6,8,4][Math.floor(beat/2)];hit(note,note,1.38,.114,'sine',0,true);hit(note*2,note*2,1.1,.032,'sine',.195,true)}
  if(combat&&beat%2)hit(6500,4100,.12,.038,'noise',0,true)
 }
 function fire(w,i){
  let a=w.barrel===2?.32:1,b=w.sound*(.95+Math.random()*.1);
  if(i===4){hit(720,54,.43,.34,'sawtooth');hit(91,26,.36,.78);hit(4200,260,.4,.32,'noise');return}
  let l=i===2||i===3?.65:.305;
  hit(w.barrel===2?2050:8200,340,l*.57,.76*a,'noise');hit(b*1.72,b*.39,l*.81,.82*a,'triangle');hit(133,29,l,.73*a);
  hit(1470,180,l,.35*a,'noise',.069);hit(6000,2200,.05,.18,'noise',.046);
  if(i===3||i===2){hit(5800,560,.18,.23,'noise',.31);hit(740,125,.09,.2,'square',.49)}
 }
 function cue(k,v=1,pan=0){
  const n=(f,g,l,a,dt=0)=>hit(f,g,l,a*v,'noise',dt,false,pan),t=(f,g,l,a,dt=0,type='sine')=>hit(f,g,l,a*v,type,dt,false,pan);
  switch(k){
   case 'hover':t(470,770,.065,.044);break;
   case 'ui':t(540,839,.105,.15);n(3000,350,.092,.095);break;
   case 'hit':t(1230,670,.079,.17);n(2900,470,.091,.2);break;
   case 'kill':t(1480,430,.16,.19);t(2331,1111,.16,.084,.038);n(4600,150,.22,.33);break;
   case 'head':t(1890,1660,.32,.24);t(2440,2380,.27,.12,.064);n(5300,1470,.163,.23);break;
   case 'enemy':n(3100,380,.21,.38);t(340,76,.18,.25,0,'triangle');break;
   case 'boom':n(3600,110,1.23,.99);t(111,22,1.03,.82);n(680,121,.92,.72,.126);break;
   case 'ouch':n(920,110,.53,.56);t(140,46,.26,.45);break;
   case 'step':n(890,111,.19,.28);t(79,35,.105,.16);break;
   case 'slide':n(1700,86,.75,.45);break;
   case 'lock':n(6300,670,.16,.26);t(780,217,.092,.09,0,'square');n(4700,530,.12,.34,.086);break;
   case 'pickup':t(471,785,.18,.25);t(742,966,.24,.21,.108);break;
   case 'focus':t(1180,63,.69,.19);t(81,42,1.25,.5);n(4050,53,.71,.22);break;
   case 'scan':t(390,2180,.446,.14);t(820,120,.72,.138,.18);break;
   case 'alarm':t(941,941,.178,.14);t(1150,1150,.18,.12,.14);break;
   case 'award':case 'win':(k==='win'?[294,371,440,588,880]:[622,932,1244]).forEach((a,i)=>t(a,a,.72,.21,i*.105,'triangle'));break;
   case 'loss':[294,220,147,98].forEach((a,i)=>t(a,a*.96,.86,.27,i*.149,'triangle'));break
  }
 }
 return {prime,cue,fire,levels}
})();
