"use strict";
const fieldMusic=(()=>{
  const audio=new Audio(); audio.preload='metadata'; audio.volume=.65;
  const tracks=[]; let current=-1, loop=0, shuffle=false, context, analyser, bins, lastMode='home', opened=false, raf=0;
  const $m=id=>document.getElementById(id);
  const root=document.createElement('section');
  root.id='musicDeck'; root.hidden=true; root.dir='rtl';
  root.innerHTML=`
    <div class="deckCard" role="dialog" aria-modal="true" aria-label="پلیر موسیقی">
      <header class="deckHead"><div><div class="deckBrand">EMBER / AUDIO</div><h2>پلیر موسیقی</h2></div><button id="deckClose" class="deckCmd" title="بستن" aria-label="بستن">✕</button></header>
      <div class="deckScreen">
        <canvas id="deckSpectrum" width="640" height="160" aria-label="نمایش طیف صدا"></canvas>
        <div class="deckTrack"><span id="deckStatus">آمادهٔ پخش</span><strong id="deckTitle">آهنگ خودت رو اضافه کن</strong><small id="deckCount">فایل‌های موسیقی از دستگاه خودت</small></div>
      </div>
      <div class="deckTimeline" dir="ltr"><span id="deckElapsed">0:00</span><input id="deckSeek" type="range" min="0" max="1000" value="0" aria-label="زمان پخش"><span id="deckDuration">0:00</span></div>
      <div class="deckTransport" dir="ltr">
        <button id="deckShuffle" class="deckCmd" title="پخش تصادفی" aria-label="پخش تصادفی" aria-pressed="false">⤨</button>
        <button id="deckPrev" class="deckCmd" title="قبلی" aria-label="آهنگ قبلی">|◀</button>
        <button id="deckPlay" class="deckPlay" title="پخش" aria-label="پخش">▶</button>
        <button id="deckNext" class="deckCmd" title="بعدی" aria-label="آهنگ بعدی">▶|</button>
        <button id="deckLoop" class="deckCmd" title="تکرار خاموش" aria-label="تکرار" aria-pressed="false">↻</button>
      </div>
      <div class="deckVolume" dir="ltr"><span>VOL</span><input id="deckVolume" type="range" min="0" max="100" value="65" aria-label="صدای موسیقی"><span id="deckVolText">65%</span></div>
      <div class="deckListHead"><strong>صف پخش</strong><button id="deckAdd" class="deckAdd">＋ افزودن آهنگ</button><input id="deckFiles" type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac,.opus" multiple hidden></div>
      <div id="deckList" role="list"></div>
      <footer><span>فایل‌ها روی دستگاه باقی می‌مانند.</span><button id="deckReturn" class="deckAdd">بازگشت به بازی <kbd>M</kbd></button></footer>
    </div>`;
  document.body.append(root);
  const chip=document.createElement('div');chip.id='musicChip';chip.hidden=true;
  chip.innerHTML='<span class="deckDot"></span><span id="musicChipTitle">پلیر موسیقی</span><kbd>M</kbd>';
  document.body.append(chip);
  const fmt=t=>Number.isFinite(t)?Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0'):'0:00';
  function sync(){
    const t=tracks[current], playing=!audio.paused&&!!t;
    $m('deckTitle').textContent=t?t.name:'آهنگ خودت رو اضافه کن';
    $m('deckCount').textContent=tracks.length?((current+1)+' / '+tracks.length+' آهنگ'):'MP3 · WAV · OGG · M4A';
    $m('deckStatus').textContent=playing?'NOW PLAYING':t?'PAUSED':'STANDBY';
    $m('deckPlay').textContent=playing?'Ⅱ':'▶';$m('deckPlay').setAttribute('aria-label',playing?'توقف موقت':'پخش');
    $m('deckElapsed').textContent=fmt(audio.currentTime);
    $m('deckDuration').textContent=fmt(audio.duration);
    $m('deckSeek').value=audio.duration?Math.round(audio.currentTime/audio.duration*1000):0;
    $m('deckSeek').disabled=!Number.isFinite(audio.duration);
    $m('musicChipTitle').textContent=playing?t.name:'پلیر موسیقی';
    chip.classList.toggle('on',playing);
    $m('deckList').querySelectorAll('[data-track]').forEach((el,i)=>el.classList.toggle('active',i===current));
    sound.levels();
  }
  function list(){
    const l=$m('deckList');l.replaceChildren();
    if(!tracks.length){const empty=document.createElement('div');empty.className='deckEmpty';empty.textContent='فایل صوتی را اینجا بکش یا روی افزودن آهنگ بزن.';l.append(empty)}
    tracks.forEach((t,i)=>{
      const row=document.createElement('div');row.className='deckItem';row.setAttribute('role','listitem');
      const b=document.createElement('button');b.dataset.track=i;b.className='deckSong';b.textContent=(i+1).toString().padStart(2,'0')+'  '+t.name;b.title=t.name;b.onclick=()=>load(i,true);
      const x=document.createElement('button');x.className='deckRemove';x.textContent='×';x.title='حذف آهنگ';x.setAttribute('aria-label','حذف '+t.name);x.onclick=()=>remove(i);
      row.append(b,x);l.append(row)
    });sync()
  }
  function initAudio(){
    if(!context)try{
      context=new (window.AudioContext||window.webkitAudioContext)();
      const source=context.createMediaElementSource(audio);analyser=context.createAnalyser();
      analyser.fftSize=256;analyser.smoothingTimeConstant=.82;bins=new Uint8Array(analyser.frequencyBinCount);
      source.connect(analyser);analyser.connect(context.destination)
    }catch(e){analyser=null}
    if(context?.state==='suspended')context.resume().catch(()=>{});
  }
  async function play(){if(current<0){if(!tracks.length){$m('deckFiles').click();return}load(0,false)}initAudio();
    try{await audio.play()}catch(e){$m('deckStatus').textContent='پخش این فایل ممکن نیست';return}sync()
  }
  function load(i,autoplay){if(!tracks[i])return;current=i;audio.src=tracks[i].url;audio.load();sync();if(autoplay)play()}
  function remove(i){
    const wasPlaying=!audio.paused,old=tracks[i];tracks.splice(i,1);
    if(i===current){audio.pause();audio.removeAttribute('src');audio.load();current=-1;if(tracks.length)load(Math.min(i,tracks.length-1),wasPlaying)}
    else if(i<current)current--;
    URL.revokeObjectURL(old.url);list()
  }
  function next(delta=1,automatic=false){
    if(!tracks.length)return;
    if(automatic&&loop===1){audio.currentTime=0;play();return}
    if(automatic&&!shuffle&&loop===0&&current===tracks.length-1){sync();return}
    let i=(current+delta+tracks.length)%tracks.length;
    if(shuffle&&tracks.length>1&&delta>0)i=(current+1+Math.floor(Math.random()*(tracks.length-1)))%tracks.length;
    load(i,true)
  }
  async function add(files){
    const valid=[...files].filter(f=>f.type.startsWith('audio/')||/\.(mp3|wav|ogg|m4a|flac|aac|opus|webm|aiff)$/i.test(f.name));
    for(const f of valid)tracks.push({name:f.name.replace(/\.[^.]+$/,''),url:URL.createObjectURL(f)});
    list();if(valid.length&&current<0)load(0,true);
    if(!valid.length)$m('deckStatus').textContent='فایل صوتی معتبر انتخاب کن';
  }
  function draw(){
    if(!opened)return;
    const c=$m('deckSpectrum'),g=c.getContext('2d'),w=c.width,h=c.height;
    g.clearRect(0,0,w,h);if(analyser)analyser.getByteFrequencyData(bins);
    const gradient=g.createLinearGradient(0,h,0,0);gradient.addColorStop(0,'#1db6a2');gradient.addColorStop(.6,'#70f9de');gradient.addColorStop(1,'#ffb26a');g.fillStyle=gradient;
    for(let i=0;i<64;i++){let b=audio.paused||!bins?0:bins[Math.floor(i*1.5)]/255;const bh=3+b*h*.77;g.fillRect(i*w/64+2,h-bh,w/64-4,bh)}
    raf=requestAnimationFrame(draw)
  }
  function open(){
    if(opened||mode==='loading'||mode==='extract')return;
    lastMode=mode;opened=true;clearInput();document.body.classList.add('musicOpen');mode='music';root.hidden=false;
    if(document.pointerLockElement)document.exitPointerLock();sync();draw();$m('deckClose').focus()
  }
  function close(){
    if(!opened)return;opened=false;cancelAnimationFrame(raf);root.hidden=true;document.body.classList.remove('musicOpen');
    mode=lastMode;if(mode==='play')resume();else clearInput();
  }
  function tick(){chip.hidden=mode!=='play';}
  $m('deckClose').onclick=$m('deckReturn').onclick=close;
  $m('deckAdd').onclick=()=>$m('deckFiles').click();
  $m('deckFiles').onchange=e=>{add(e.target.files);e.target.value=''};
  $m('deckPlay').onclick=()=>audio.paused?play():audio.pause();
  $m('deckPrev').onclick=()=>audio.currentTime>3?(audio.currentTime=0):next(-1);
  $m('deckNext').onclick=()=>next();
  $m('deckSeek').oninput=e=>{if(Number.isFinite(audio.duration))audio.currentTime=audio.duration*e.target.value/1000};
  $m('deckVolume').oninput=e=>{audio.volume=e.target.value/100;$m('deckVolText').textContent=e.target.value+'%'};
  $m('deckShuffle').onclick=e=>{shuffle=!shuffle;e.currentTarget.setAttribute('aria-pressed',String(shuffle))};
  $m('deckLoop').onclick=e=>{loop=(loop+1)%3;e.currentTarget.textContent=loop===1?'↻¹':'↻';e.currentTarget.title=['تکرار خاموش','تکرار تک آهنگ','تکرار صف'][loop];e.currentTarget.setAttribute('aria-pressed',String(!!loop))};
  root.addEventListener('dragover',e=>{e.preventDefault();root.classList.add('drag')});
  root.addEventListener('dragleave',e=>{if(!root.contains(e.relatedTarget))root.classList.remove('drag')});
  root.addEventListener('drop',e=>{e.preventDefault();root.classList.remove('drag');add(e.dataTransfer.files)});
  for(const name of ['play','pause','timeupdate','loadedmetadata','ended','emptied'])audio.addEventListener(name,sync);
  audio.addEventListener('ended',()=>next(1,true));audio.addEventListener('error',()=>{$m('deckStatus').textContent='فرمت فایل پشتیبانی نشد';sound.levels()});
  window.addEventListener('pagehide',e=>{if(!e.persisted){audio.pause();tracks.forEach(t=>URL.revokeObjectURL(t.url))}});
  list();return {open,close,tick,active:()=>!!tracks[current]&&!audio.paused, isOpen:()=>opened};
})();
