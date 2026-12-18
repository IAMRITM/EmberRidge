"use strict";
const lines={
 arrow:'M20 12H4 M10 5 3 12l7 7',play:'m8 5-6 7 6 7M17 5l-6 7 6 7',target:'M3 12h5m8 0h5M12 3v5m0 8v5 M12 4a8 8 0 1 1-.01 0M12 11v2',
 scope:'M12 3a9 9 0 1 1-.01 0M1 12h8m6 0h8M12 1v8m0 6v8M12 12h.01',
 map:'M2 5l6-3 8 3 6-3v17l-6 3-8-3-6 3z M8 2v17M16 5v17',
 shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6Z M8 11l4-4 4 4m-8 4 4-4 4 4',
 gun:'M2 8h4V6h9v2h7v4h-9l2 5-3 1-3-6H7l-2 6H2l2-8H2V8ZM9 6V4h5v2m3 2v4',
 medal:'M6 2l6 8 6-8M2 2l6 8M22 2l-6 8M12 9a6.5 6.5 0 1 1-.1 0m-2.9 6.5 2 2 4-4',
 settings:'M9 4l1-2h4l1 2 3 2 2 0 2 4-2 2 2 2-2 4h-2l-3 2-1 2h-4l-1-2-3-2H4l-2-4 2-2-2-2 2-4h2zM12 8a4 4 0 1 1-.01 0',
 sound:'M3 9h4l5-4v14l-5-4H3z M15 8q4 4 0 8m3-11q7 7 0 14',
 mute:'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
 full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 keyboard:'M2 5h20v14H2zM5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M8 15h8',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',check:'m4 12 5 5L20 6',
 bolt:'m14 1-11 13h8l-1 9L21 9h-8z',wing:'M12 21 9 12 1 5l8 2 3-4 3 4 8-2-8 7zM3 12l5 4m13-4-5 4',
 blast:'M11 1l3 7 8-3-5 7 6 5-9-1-3 7-1-8-8 4 5-8-5-6 7 3z',
 flag:'M5 22V2m1 1q4-2 8 0t7 0v10q-4 2-7 0t-8 0',
 star:'m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',mount:'M1 20 9 4l5 9 3-6 6 13H1ZM6 10l3 2 3-2',
 optic:'M2 8h6l7-1 6-2v14l-6-2-7-1H2zM8 8v8m7-9v10',
 barrel:'M2 9h6V6h14v12H8v-3H2zM12 9v6m4-6v6',
 grip:'M3 3h18v5H3zM8 8l-1 13h7l2-13m-8 4h5m-5 4h4',
 mag:'M5 4l10-2q0 9 5 16l-10 4Q5 15 5 4Zm4 3 3 10m-7-9 10-2',
 paint:'M12 2 5 12a8 8 0 1 0 14 0L12 2ZM8 15q0 3 4 4',
 restart:'M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6',exit:'M10 3H3v18h7M8 12h13m-5-6 6 6-6 6',
};
function ico(name,cls=''){return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${lines[name]||lines.star}"/></svg>`}
function badge(icon){return `<div class="badge"><svg viewBox="0 0 54 54" fill="none" stroke="currentColor"><path d="M27 1 50 14v26L27 53 4 40V14Z" stroke-width="2"/><path d="M27 5 46.5 16v22L27 49 7.5 38V16Z" opacity=".55"/><path transform="translate(13 13) scale(1.16)" stroke-width="1.8" d="${lines[icon]}"/></svg></div>`}
function logo(){
 const path={
 E:'M0 0H55V19H22V37H49V56H22V77H55V96H0Z',
 M:'M0 0H26L37 40 48 0H74V96H53V40L42 77H32L21 40V96H0Z',
 B:'M0 0H47L60 13V39L52 47 61 56V83L48 96H0Z M22 18V38H35L39 34V22L35 18Z M22 55V78H35L39 74V59L35 55Z',
 R:'M0 0H47L61 14V47L49 59 64 96H40L27 62H22V96H0Z M22 19V43H35L39 39V23L35 19Z',
 I:'M0 0H22V96H0Z',
 D:'M0 0H44L61 17V79L44 96H0Z M22 20V76H34L39 71V25L34 20Z',
 G:'M13 0H47L60 13V30H38V22L35 19H26L22 23V74L25 77H36L39 74V58H30V40H60V83L47 96H13L0 83V13Z'
 };
 let x=0,monogram='',distress='',r=rng(584);
 for(let [i,k] of [...'EMBERRIDGE'].entries()){
  if(i===5)x+=10;
  monogram+=`<path fill-rule="evenodd" transform="translate(${x},0)" d="${path[k]}" fill="${i<5?'#fff9e7':'#ff752e'}"/>`;
  x+=({E:55,M:74,B:61,R:62,I:22,D:61,G:60}[k]+6)
 }
 for(let i=0;i<1180;i++){let px=(r()*x)|0,py=(r()*95)|0;distress+='M'+px+' '+py+'l'+(1+r()*2).toFixed(1)+' -0.5 -1 1.4Z'}
 return `<div class="logo"><svg viewBox="0 0 ${x+12} 96" role="img" aria-label="EMBER RIDGE"><g transform="translate(16 0) skewX(-9)"><mask id="distressed"><rect fill="white" width="100%" height="100%"/><path d="${distress}" fill="#757575"/></mask><g mask="url(#distressed)">${monogram}</g></g></svg></div>`
}
const brand=logo(),ui=$('ui'), thumbs=Array.from({length:10},(_,i)=>'assets/sector'+i+'.jpg');
let choice=profile.map,survival=false,currentPane='home',returnTo='home',prevVol=.58,selectedMod=0;
function screen(name,markup){
 currentPane=name;document.body.className=name+(name==='overlay'&&run?' inGame':'');mode=name;ui.innerHTML=markup;ui.scrollTop=0;ui.scrollLeft=0;
}
function iconButton(name,title,cmd=name){return `<button type="button" class="ico" data-do="${cmd}" title="${title}" aria-label="${title}">${ico(name)}</button>`}
function command(icon,label,meta,doThis,style=''){return `<button class="action ${style}" data-do="${doThis}">${ico(icon)}${label}<span class="meta en">${meta}</span></button>`}
function headline(english,title,action='home'){
 return `<div class="panelHeader"><div class="title"><i></i><div><div class="eyebrow">${english}</div><h1>${title}</h1></div></div><button class="back" data-do="${action}">${ico('arrow')}بازگشت</button></div>`
}
function home(){
 if(document.pointerLockElement)document.exitPointerLock();
 destroyShowcase();unload();choice=profile.map;survival=false;returnTo='home';
 let xp=profile.xp;
 screen('home',`<main class="lobby">
 <div class="top">
  <div class="rank">${badge('wing')}<div><div class="ranklabel en"><b>RANGER &nbsp; ${num(Math.floor(xp/1000)+1)}</b><span>${xp%1000} / 1000 XP</span></div><div class="xp"><i style="width:${xp%1000/10}%"></i></div></div></div>
  <div class="tools">${iconButton(cfg.volume?'sound':'mute','قطع یا وصل صدا','audio')}${iconButton('full','تمام‌صفحه') }${iconButton('settings','تنظیمات')}</div>
 </div>
 <div class="lobbyMain">
  ${brand}<div class="byline"><span class="slashes"></span><span class="en">OPERATION &nbsp; / &nbsp; AFTERGLOW</span><i></i></div>
  <nav class="commands" aria-label="منوی بازی">
   ${command('target',Object.keys(profile.wins).length?'ادامهٔ عملیات':'شروع عملیات',ico('play'),'start','start')}
   ${command('map','انتخاب نقشه','10','maps')}
   ${command('shield','حالت بقا','∞','arena')}
   ${command('gun','اسلحه‌خانه',GUNS[profile.gun].en,'armory')}
   ${command('medal','مدال‌ها',num(profile.medals.length)+' / 15','medals')}
  </nav>
 </div>
 <footer><div class="status en"><i></i>OFFLINE <span>/</span> V 1.0 ${canSave?'':' · SESSION ONLY'}</div><button data-do="help">${ico('keyboard')} راهنمای کنترل‌ها</button></footer>
 </main>`)
}
function switcher(kind,labels,sel){
 return `<div class="switch">${labels.map((v,i)=>`<button data-do="${kind}" data-n="${i}" class="${sel===i?'on':''}">${v}</button>`).join('')}</div>`
}
function mapMenu(){
 const top=ui.scrollTop;destroyShowcase();let m=MAPS[choice],rec=profile.wins[choice];
 screen('maps',`<main class="panel">${headline('Field operations &nbsp; / &nbsp; 10 sectors','انتخاب منطقه')}
 <div class="spread tabrow"><div class="tabs"><button class="${!survival?'on':''}" data-do="story">${ico('flag')} عملیات داستانی</button><button class="${survival?'on':''}" data-do="arena">${ico('shield')} بقا</button></div>
 <span class="muted">${survival?'رکورد این منطقه &nbsp; '+fa(profile.best[choice]||0)+' موج':'مأموریت‌های انجام‌شده &nbsp; '+fa(Object.keys(profile.wins).length)+' از ۱۰'}</span></div>
 <div class="sectors">${MAPS.map((a,i)=>`<button data-do="sector" data-n="${i}" class="sector ${i===choice?'active':''}"><img src="${thumbs[i]}" alt=""><span class="number">${num(i+1)}</span>${profile.wins[i]?ico('check'):''}<div><div class="loc">${a.title}</div><div class="tag">${a.en}</div></div></button>`).join('')}</div>
 <section class="brief"><div class="info"><h2><em>${fa(num(choice+1))}</em> &nbsp; ${m.title} <small class="muted"> / ${m.area}</small></h2>
 <p>${survival?'در برابر موج‌های پیاپی دوام بیاور. هر پنج موج یک نگهبان می‌رسد. بین موج‌ها زره و نارنجک‌ها بازیابی می‌شوند.':m.story}</p>
 <div class="sub">${!survival&&rec?'بهترین زمان &nbsp; '+clock(rec.time)+' &nbsp; • &nbsp; امتیاز '+fa(rec.score)+' &nbsp; | &nbsp; ':''}${survival?'با E بین موج‌ها انتظار را رد کن.':m.task}</div></div>
 <div class="ordered">${switcher('level',['آسان','معمولی','سخت'],cfg.level)}<div class="flex"><button data-do="armory" class="secondary">${ico('gun')}${GUNS[profile.gun].en}</button><button class="primary" data-do="deploy">${survival?'شروع بقا':'ورود به عملیات'}${ico('play')}</button></div></div></section></main>`);
 ui.scrollTop=top
}
function medals(){
 const count=Object.keys(profile.wins).length;
 screen('medals',`<main class="panel">${headline('Service record &nbsp; / &nbsp; '+num(profile.medals.length)+' of 15','ویترین مدال‌ها')}
 <div class="recordRow">${[[profile.kills,'شکار'],[profile.head,'هدشات'],[count,'منطقهٔ پاک‌سازی‌شده'],[profile.xp,'امتیاز تجربه']].map(([n,s])=>`<div><strong>${fa(n)}</strong>${s}</div>`).join('')}</div>
 <div class="medals">${MEDALS.map(([id,n,t,i])=>{let done=profile.medals.includes(id);return `<div class="medal cut ${done?'won':''}">${ico(done?'check':'lock','lock')}${badge(i)}<b>${n}</b><small>${t}</small></div>`}).join('')}</div></main>`)
}

let showroom,showCam,spin=0,tilt=0,drag=null,menuFrame=0,armoryBack='home';
function destroyShowcase(){if(showroom){disposeGroup(showroom);showroom=null;drag=null;renderer.setViewport(0,0,innerWidth,innerHeight)}}
function paintLocked(i){return (i===2&&!Object.keys(profile.wins).length)||(i===3&&profile.medals.length<6)}
function armory(allow=true){
 if(!createRenderer())return;
 destroyShowcase();showroom=new T.Scene();showCam=new T.PerspectiveCamera(28,1,.031,30);showCam.position.set(-2.87,.74,.19);showCam.lookAt(0,0,0);
 const model=weaponModel(profile.gun,false),mount=group(showroom);mount.add(model.root);model.root.position.z=-.5*(model.muzzle+.43);showroom.userData.rig=mount;
 showroom.add(new T.HemisphereLight(0xfff8ec,0xb6d8ff,1.67));
 for(let [x,y,z,c] of [[-2,4,0,0xffe6ca],[3,.7,1,0x68eaff],[-1,0,-3,0xffb678]]){let a=new T.DirectionalLight(c,1.8);a.position.set(x,y,z);showroom.add(a)}
 const w=model.w,kit=profile.kit[profile.gun],scroll=ui.scrollTop;
 screen('armory',`<main class="panel">${headline('Loadout &nbsp; / &nbsp; 0'+(profile.gun+1),'اسلحه‌خانه','armback')}
 <div class="weaponTabs">${GUNS.map((a,i)=>`<button data-do="gun" data-n="${i}" class="${i===profile.gun?'on':''}"><span class="en">${a.en}</span><small>${a.fa}</small></button>`).join('')}</div>
 <div class="workarea">
 <div class="mods">${SLOTS.map(([s,k,items,desc],j)=>`<div class="part" data-slot="${j}"><div class="spread"><b class="flex">${ico(k)} ${s}</b><span class="tag">${k.toUpperCase()}</span></div><div class="switch">${items.map((n,i)=>`<button data-do="mod" data-n="${i}" data-slot="${j}" title="${desc[i]}" class="${i===kit[j]?'on':''}">${j===4&&paintLocked(i)?ico('lock'):''}${n}</button>`).join('')}</div></div>`).join('')}
 <div class="modDesc" id="modDesc">${SLOTS[selectedMod][3][kit[selectedMod]]}</div></div>
 <div class="rotateArea"><div class="spread"><div><div class="eyebrow">${w.class}</div><div class="en name">${w.en}</div></div><span class="muted" dir="rtl">سلاح شروع بازی &nbsp; <b class="mint" style="display:inline-block;vertical-align:middle">${ico('check')}</b></span></div>
 <div class="rotate" id="rotate">برای چرخاندن سلاح، ماوس را بکش</div>
 <div class="readouts">${[['آسیب',w.damage*(w.pellets||1),180],['خشاب',w.capacity,60],['تعویض',w.load.toFixed(2)+'s',3.3],['برد',Math.round(w.range)+'m',120]].map(([label,n,max])=>`<div><div class="spread">${label}<b class="en">${n}</b></div><div class="xp"><i style="width:${Math.min(100,100*parseFloat(n)/max)}%"></i></div></div>`).join('')}</div>
 </div></div>
 <div class="spread"><button class="secondary" data-do="resetgun">بازنشانی سلاح</button><button class="primary" data-do="armback">تأیید چیدمان ${ico('check')}</button></div></main>`);
 ui.scrollTop=scroll;
 const rot=$('rotate');
 rot.onpointerdown=e=>{drag=[e.clientX,e.clientY];rot.setPointerCapture(e.pointerId)};
 rot.onpointermove=e=>{if(!drag)return;spin+=(e.clientX-drag[0])*.012;tilt=clamp(tilt+(e.clientY-drag[1])*.012,-1.23,1.23);drag=[e.clientX,e.clientY]};
 rot.onlostpointercapture=rot.onpointerup=()=>drag=null;
 renderArmory(performance.now()/1000,0)
}
function renderArmory(t,dt){
 if(!showroom||!$('rotate'))return;
 const b=$('rotate').getBoundingClientRect(),width=b.width,height=b.height,ref=showroom.userData.rig;
 if(!width||!height)return;
 ref.rotation.y=spin+Math.sin(t*.56)*.104;ref.rotation.z=tilt;ref.position.y=Math.sin(t*1.63)*.018;
 showCam.aspect=width/height;
 showCam.fov=2*Math.atan(Math.max(.346,(.77+(profile.gun===3?.116:0))/showCam.aspect)/2.95)*180/PI;
 showCam.updateProjectionMatrix();renderer.setViewport(b.left,innerHeight-b.bottom,width,height);renderer.clear();renderer.render(showroom,showCam);
}
function options(){
 const slider=(k,l,min,max)=>`<div class="field"><label for="${k}">${l}</label><div class="value"><input id="${k}" data-set="${k}" type="range" min="${min}" max="${max}" value="${Math.round(100*cfg[k])}"><span class="en" id="${k}Val">${Math.round(100*cfg[k])}%</span></div></div>`;
 screen('overlay',`<div class="dialog"><div class="paper">${headline('System &nbsp; / &nbsp; preferences','تنظیمات','return')}
 ${slider('sens','حساسیت ماوس',20,240)}${slider('volume','صدای اصلی',0,100)}${slider('music','موسیقی',0,100)}${slider('shake','لرزش دوربین',0,100)}
 <div class="field"><b>کیفیت تصویر</b>${switcher('quality',['سبک','متعادل','بالا'],cfg.quality)}</div>
 <div class="field"><b>نشانه‌گیری</b>${switcher('toggleaim',['نگه‌داشتن','کلیکی'],+cfg.aim)}</div>
 <div class="field"><b>درجهٔ سختی</b>${switcher('level',['آسان','معمولی','سخت'],cfg.level)}</div>
 <p class="note">${canSave?'تنظیمات و پیشرفت در همین مرورگر ذخیره می‌شوند.':'ذخیرهٔ محلی این مرورگر در دسترس نیست. پیشرفت تا بستن بازی می‌ماند.'}</p>
 </div></div>`)
}
function controls(){
 let rows=[['W A S D','حرکت'],['Mouse','چرخش و نگاه'],['LMB','شلیک'],['RMB','نشانه‌گیری'],['1 2 3 4 5','انتخاب سلاح'],['R','تعویض خشاب'],['Shift','دویدن / حبس نفس'],['Space','پرش'],['C','نشستن / سر خوردن در دو'],['G','پرتاب نارنجک'],['F','اسکن دشمن‌ها'],['V','بررسی سلاح'],['E','برداشتن هسته / خروج'],['Esc P','توقف بازی'],['↑ ← ↓ →','چرخش با صفحه‌کلید'],['Enter','شلیک با صفحه‌کلید'],['Q','تمرکز و کند کردن زمان'],['Z','تغییر وضعیت زوم']];
 screen('overlay',`<div class="dialog"><div class="paper">${headline('Field manual &nbsp; / &nbsp; keyboard and mouse','کنترل‌ها','return')}
 <div class="keylist">${rows.map(([key,label])=>`<div class="keyrow"><span>${label}</span><div>${key.split(' ').map(k=>`<kbd>${k}</kbd>`).join('')}</div></div>`).join('')}</div>
 <p class="note">کلیک چپ برای شلیک و کلیک راست برای زوم است. با چرخ ماوس هم می‌توانی سلاح عوض کنی. بسته‌های سبز سلامت و مهمات می‌دهند. بعد از انجام هدف، داخل حلقهٔ فیروزه‌ای E را بزن.</p></div></div>`)
}
function pause(){
 if(!run||run.ending)return;
 clearInput();returnTo='pause';
 screen('pause',`<div class="dialog"><div class="paper pauseBox"><div class="eyebrow">Mission &nbsp; / &nbsp; Paused</div><h1>توقف بازی</h1><p class="muted">${run.m.title} &nbsp; | &nbsp; ${run.arena?'موج '+fa(run.wave):run.exit?'به نقطهٔ خروج برس':run.m.task}</p>
 <div class="ordered"><button class="primary" data-do="resume">بازگشت به بازی ${ico('play')}</button><button class="secondary" data-do="retry">شروع دوباره ${ico('restart')}</button>
 <div class="spread"><button class="secondary" style="flex:1" data-do="settings">تنظیمات</button><button class="secondary" style="flex:1" data-do="help">کنترل‌ها</button></div>
 <button class="secondary" data-do="home">منوی اصلی ${ico('exit')}</button></div></div></div>`);
 if(document.pointerLockElement)document.exitPointerLock()
}
function showEnd(){
 const win=run.success,finalMission=run.id===9,complete=Object.keys(profile.wins).length===10;
 const comment=win?(finalMission?'شبکه خاموش شد. این بار از رادیوی کمپ صدای نجات‌یافته‌ها می‌آید.':'منطقه امن شد. گروه شناسایی مسیر بعدی را فرستاد.'):run.arena?'موج‌های کامل‌شده &nbsp; '+fa(run.wave-1)+' &nbsp; | &nbsp; رکورد &nbsp; '+fa(profile.best[run.id]||0):'از پوشش استفاده کن. چند ثانیه دور از آتش، زرهت را برمی‌گرداند.';
 clearInput();screen('end',`<div class="dialog"><section class="paper result"><div class="eyebrow">${run.m.en} &nbsp; / &nbsp; ${win?'Extracted':'Signal lost'}</div>
 <h1>${win?complete?'هر ده منطقه آزاد شدند':'مأموریت با موفقیت تمام شد':run.arena?'پایان مقاومت':'ارتباط با تیم قطع شد'}</h1>
 <p class="muted">${comment}</p><div class="readouts">${[['شکار',run.kills],['هدشات',run.heads],['زمان',clock(run.elapsed)],['امتیاز',run.score]].map(([label,n])=>`<div>${label}<div class="en mint"><strong>${n}</strong></div></div>`).join('')}</div>
 <div class="awards">${run.medals.map(m=>`<span>${ico(m[3])}${m[1]}</span>`).join('')}</div>
 <div class="row">${win&&!finalMission?' <button class="primary" data-do="next">عملیات بعدی '+ico('play')+'</button>':''}<button class="${win?'secondary':'primary'}" data-do="retry">تلاش دوباره ${ico('restart')}</button><button class="secondary" data-do="endmaps">نقشه‌ها</button><button class="secondary" data-do="home">منوی اصلی</button></div>
 </section></div>`);if(document.pointerLockElement)document.exitPointerLock()
}

