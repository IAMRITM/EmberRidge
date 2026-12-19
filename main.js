"use strict";
let lockWasOn=false,lockRequested=false,fallbackLook=false,lockStart=-1000;
function lock(){
 const el=$('game');if(document.pointerLockElement===el||lockRequested)return;
 lockRequested=true;
 const failed=()=>{lockRequested=false;fallbackLook=true;if(run&&mode==='play'){run.radio='قفل ماوس ممکن نیست. با کلیدهای جهت‌نما هم می‌توانی بچرخی.';run.radioT=5}};
 try{if(!el.requestPointerLock)return failed();let promise=el.requestPointerLock();if(promise&&promise.catch)promise.catch(failed)}catch(e){failed()}
}
document.addEventListener('pointerlockchange',()=>{
 let active=document.pointerLockElement===$('game');lockRequested=false;
 if(active){lockStart=performance.now();fallbackLook=false;if(!['play','loading'].includes(mode))document.exitPointerLock()}
 else if(lockWasOn&&mode==='play')pause();
 lockWasOn=active
});
document.addEventListener('pointerlockerror',()=>{fallbackLook=true;lockRequested=false});
function launch(id,arena){
 if(!createRenderer())return;
 destroyShowcase();choice=id;survival=arena;
 profile.map=id;save();
 $('loading').hidden=false;$('loadingTitle').textContent=MAPS[id].title;
 screen('play','');mode='loading';lock();
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  try{
   beginMap(id,arena);renderPlay();mode='play';lastTick=performance.now();
   if(!document.hasFocus()&&document.hidden)pause();
  }catch(err){
   console.error(err);home();alert('بارگذاری مرحله ناموفق بود. فایل‌های بسته و پشتیبانی WebGL را بررسی کن.')
  }finally{$('loading').hidden=true}
 }))
}
function resume(){
 clearInput();screen('play','');lock();lastTick=performance.now();renderPlay()
}
function full(){
 try{const p=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();if(p?.catch)p.catch(()=>alert('تمام‌صفحه را با F11 فعال کن.'))}catch(e){alert('تمام‌صفحه را با F11 فعال کن.')}
}
function back(){
 if(mode==='overlay'){returnTo==='pause'?pause():home()}
 else if(mode==='armory'){destroyShowcase();armoryBack==='maps'?mapMenu():home()}
 else if(mode==='play')pause();
 else if(mode==='pause')resume();
 else if(mode!=='loading'&&mode!=='home')home()
}
function action(cmd,btn){
 const n=+(btn?.dataset.n||0);
 switch(cmd){
  case 'start':launch(profile.map,false);break;
  case 'deploy':launch(choice,survival);break;
  case 'resume':resume();break;
  case 'music':fieldMusic.open();break;
  case 'retry':launch(run.id,run.arena);break;
  case 'next':launch((run.id+1)%10,false);break;
  case 'home':home();break;
  case 'endmaps':choice=run.id;survival=run.arena;unload();mapMenu();break;
  case 'sector':choice=n;mapMenu();break;
  case 'level':cfg.level=n;if(run&&mode==='overlay')run.lowLevel=Math.min(run.lowLevel??n,n);save();mode==='maps'?mapMenu():options();break;
  case 'quality':cfg.quality=n;resizeAll();save();if(run)renderPlay();options();break;
  case 'toggleaim':cfg.aim=!!n;save();options();break;
  case 'maps':case 'story':survival=false;mapMenu();break;
  case 'arena':survival=true;mapMenu();break;
  case 'armory':armoryBack=mode;spin=-.13;tilt=0;selectedMod=0;armory();break;
  case 'gun':profile.gun=n;save();armory();break;
  case 'resetgun':profile.kit[profile.gun]=[profile.gun===3?3:profile.gun===2?0:1,0,0,0,0];save();armory();break;
  case 'mod':{
   const j=+btn.dataset.slot;selectedMod=j;
   if(j===4&&paintLocked(n)){$('modDesc').textContent=SLOTS[j][3][n];break}
   profile.kit[profile.gun][j]=n;save();sound.cue('lock',.67);armory();break
  }
  case 'armback':case 'return':back();break;
  case 'help':returnTo=mode;controls();break;
  case 'medals':medals();break;
  case 'settings':returnTo=mode;options();break;
  case 'full':full();break;
  case 'audio':if(cfg.volume){prevVol=cfg.volume;cfg.volume=0}else cfg.volume=prevVol;
    sound.levels();btn.innerHTML=ico(cfg.volume?'sound':'mute');save();break
 }
}
ui.addEventListener('click',e=>{
 let btn=e.target.closest('button[data-do]');if(!btn)return;
 sound.prime();sound.cue('ui');action(btn.dataset.do,btn)
});
ui.addEventListener('pointerover',e=>{
 let b=e.target.closest('button');if(!b||b.contains(e.relatedTarget))return;
 sound.cue('hover');
 if(b.dataset.do==='mod')$('modDesc').textContent=SLOTS[+b.dataset.slot][3][+b.dataset.n]
});
ui.addEventListener('input',e=>{
 const k=e.target.dataset.set;if(!k)return;
 cfg[k]=+e.target.value/100;$(k+'Val').textContent=e.target.value+'%';sound.levels();save()
});
window.addEventListener('keydown',e=>{
 const key=e.code;
 if(fieldMusic.isOpen()){if(key==='Escape'||key==='KeyM'){e.preventDefault();if(!e.repeat)fieldMusic.close()}return}
 if(key==='KeyM'&&!e.repeat&&mode!=='extract'){e.preventDefault();fieldMusic.open();return}
 if(mode==='extract')return;
 if(key==='Escape'&&!e.repeat){
  if(mode==='play'&&document.pointerLockElement)return;
  back();return
 }
 if(mode==='home'&&key==='Enter'&&!e.repeat&&!e.target.closest('button')){sound.prime();action('start');return}
 if(mode==='pause'&&key==='KeyP'&&!e.repeat){resume();return}
 if(mode!=='play')return;
 if(['Space','ControlLeft','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter'].includes(key))e.preventDefault();
 keys[key]=true;if(e.repeat)return;
 if(/^Digit[1-5]$/.test(key))changeGun(+key.slice(-1)-1);
 else switch(key){
  case 'KeyR':recharge();break;
  case 'KeyV':if(!P.swap&&!P.reload&&!P.grenadeTime)P.inspect=P.inspect?0:2;break;
  case 'KeyF':scan();break;
  case 'KeyG':grenade();break;
  case 'KeyQ':focusMode();break;
  case 'KeyP':pause();break;
  case 'KeyZ':aimSwitch=!aimSwitch;break;
 }
});
window.addEventListener('keyup',e=>keys[e.code]=false);
window.addEventListener('blur',()=>{if(mode==='play')pause();clearInput()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='play')pause()});
window.addEventListener('resize',()=>{resizeAll();if(run&&['pause','overlay','end','music','extract'].includes(mode)){if(run.extraction)renderExtraction();else renderPlay()}});
document.addEventListener('contextmenu',e=>{if(mode==='play')e.preventDefault()});
document.addEventListener('mousedown',e=>{
 if(mode!=='play')return;e.preventDefault();sound.prime();
 if(!document.pointerLockElement)lock();
 if(e.button===0)mouseL=true;
 if(e.button===2){if(cfg.aim)aimSwitch=!aimSwitch;else mouseR=true}
 if(e.button===1)scan()
});
document.addEventListener('mouseup',e=>{if(e.button===0)mouseL=false;if(e.button===2)mouseR=false});
document.addEventListener('mousemove',e=>{
 if(mode!=='play'||(!document.pointerLockElement&&!fallbackLook))return;
 // Some pointer-lock implementations send a synthetic full-window warp on focus.
 if(document.pointerLockElement&&Math.abs(e.movementX+e.clientX)<1.1&&Math.abs(e.movementY+e.clientY)<1.1&&Math.abs(e.movementX)+Math.abs(e.movementY)>55)return;
 if(Math.abs(e.movementX)>=innerWidth*.76||Math.abs(e.movementY)>=innerHeight*.76)return;
 if(performance.now()-lockStart<160&&Math.hypot(e.movementX,e.movementY)>100)return;
 const speed=cfg.sens*.0021/(1+P.aim*(gun.zoom-1));
 P.yaw+=e.movementX*speed;P.pitch=clamp(P.pitch-e.movementY*speed,-1.47,1.47);
 mouseX=clamp(mouseX+e.movementX*.006,-1,1);mouseY=clamp(mouseY+e.movementY*.006,-1,1)
});
document.addEventListener('wheel',e=>{
 if(mode==='play'){e.preventDefault();changeGun((P.index+(e.deltaY>0?1:4))%5)}
},{passive:false});
for(let i=0;i<38;i++){
 let dust=document.createElement('i');dust.style.cssText='left:'+rand(-7,100)+'%;top:'+rand(38,118)+'%;width:'+rand(1.5,7)+'px;height:'+rand(.76,2.1)+'px;animation-duration:'+rand(4.3,13)+'s;animation-delay:-'+rand(.18,13)+'s';$('particles').append(dust)
}
resizeAll();home();requestAnimationFrame(frame);

