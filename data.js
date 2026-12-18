"use strict";
// Sector dossiers. Coordinates are in metres, north is -Z.
const MAPS=[
{title:'کمپ کاج',en:'PINEFALL',area:'جنگل کوهستانی',type:'hunt',n:7,task:'گشت‌های رباتیک را نابود کن',story:'از شب گذشته صدای هیچ‌کس از اردوگاه نرسیده. برج دیده‌بانی هنوز روشن است. گشت‌ها را از کار بینداز تا بتوانیم رد سیگنال را بگیریم.',radio:'از پله‌های برج بالا برو. از آنجا به محوطه دید داری.',r:27,d:28,top:0x274663,horizon:0xffae6c,fog:0xe79562,soil:0x7d6953,wall:0xab6946,trim:0x323d40,accent:0xfe692a,light:0xffda9b,sky:0xffe6d8,bounce:0x889bbe,sun:[.46,.22,-.85],exit:[3,-22],points:[],view:[-1,5.4,22,0,2,-8]},
{title:'درهٔ سرخ',en:'RED GORGE',area:'معدن متروکه',type:'jam',task:'پارازیت‌اندازها را با شلیک منهدم کن',story:'خروجی برج ما را به یک معدن رهاشده رساند. سه فرستنده، ارتباط گروه نجات را قطع کرده‌اند. چراغ‌های نارنجی را پیدا کن و بزن.',radio:'به فرستنده‌های نارنجی شلیک کن. از پشت صخره‌ها جلو برو.',r:24,d:34,top:0x3288b6,horizon:0xffe2b4,fog:0xf8c697,soil:0xd08b53,wall:0xbd5937,trim:0x50443d,accent:0x1dabb5,light:0xffe5b3,sky:0xfff8ea,bounce:0xb8a5a1,sun:[-.7,.68,-.46],exit:[-4,-28],points:[[-15,6],[15,-4],[4,-23]],view:[9,7,28,-6,3,-12]},
{title:'برف خاموش',en:'WHITEOUT',area:'رصدخانهٔ یخی',type:'snipers',task:'تک‌تیراندازهای روی برج‌ها را بزن',story:'آنتن‌های رصدخانه مسیر سیگنال را می‌دانند. سه دیده‌بان لیزری برف‌گیر را زیر نظر دارند. با عقاب دوربین‌دار از بینشان ببر.',radio:'کلید ۴ برای عقاب. موقع نشانه‌گیری Shift را نگه دار.',r:30,d:32,top:0x637faf,horizon:0xeffbff,fog:0xc2dcf1,soil:0xc8dbe5,wall:0x54677d,trim:0x324359,accent:0xfa5427,light:0xfff5dc,sky:0xe4f6ff,bounce:0x96a3d8,sun:[.38,.47,-.85],exit:[-6,-26],points:[[-19,1],[0,-19],[19,-7]],view:[10,5.7,23,2,4,-8]},
{title:'بارانداز مه',en:'NIGHTSHIFT',area:'بندر بارانی',type:'hold',n:25,task:'کنار پایانه بمان تا پیوند برقرار شود',story:'رد سیگنال در دفتر باربری بندر گم می‌شود. در محدودهٔ سبز بمان تا فهرست محموله‌ها را بگیریم. ترک محدوده انتقال را متوقف می‌کند.',radio:'محدوده را نگه دار. روی نقشه دایرهٔ سبز را پیدا کن.',r:29,d:28,top:0x0b1638,horizon:0x8e699d,fog:0x605582,soil:0x445473,wall:0x2d6786,trim:0x263249,accent:0x0de9f2,light:0xb9cafa,sky:0xc1ccff,bounce:0x917d9f,sun:[-.5,.7,-.42],exit:[21,-22],points:[[0,-5]],view:[-11,6.7,22,3,3,-8]},
{title:'معبد پوشیده',en:'OVERGROWTH',area:'ویرانه‌های جنگلی',type:'collect',task:'سه هستهٔ حافظه را با E بردار',story:'محموله‌ها به شهری سنگی در دل جنگل رسیده‌اند. حافظه‌های پراکنده را پیدا کن. یکی از آن‌ها آخرین پیام نگهبان کمپ را دارد.',radio:'تا دو متری هسته‌ها برو و E را بزن.',r:30,d:29,top:0x358a91,horizon:0xffefb8,fog:0xb1cdaa,soil:0x78844b,wall:0xa29972,trim:0x4c6347,accent:0xd29241,light:0xffedb5,sky:0xfeffed,bounce:0x91ae98,sun:[.4,.51,-.82],exit:[0,-25],points:[[-19,7],[20,-2],[-8,-19]],view:[-9,6.8,24,1,3,-8]},
{title:'پشت‌بام‌های آفتاب',en:'SUN QUARTER',area:'محلهٔ خشتی',type:'elite',task:'فرماندهان زرهی را از پا درآور',story:'پیام رمزگشایی شد. دو فرماندهٔ زرهی کلید ورود به کارخانه را حمل می‌کنند. در کوچه‌های محله ردشان را بگیر.',radio:'نارنجک با G و شلیک مستقیم به سر زرهی‌ها مؤثر است.',r:26,d:30,top:0x2a88c4,horizon:0xffdd9d,fog:0xffd697,soil:0xcaab7b,wall:0xe6b476,trim:0x76513b,accent:0x108e99,light:0xffe5b0,sky:0xfff4e3,bounce:0xa2aecc,sun:[-.5,.8,.42],exit:[11,-24],points:[[-15,0],[12,-18]],view:[6,5.6,22,-4,3,-9]},
{title:'کارخانهٔ مذاب',en:'FOUNDRY',area:'ذوب‌آهن',type:'jam',task:'چهار خنک‌کننده را با شلیک از کار بینداز',story:'خط تولید هنوز روشن است. چهار خنک‌کننده را منفجر کن تا ساخت ربات‌ها متوقف شود. مراقب بشکه‌های قرمز باش.',radio:'بشکه‌های قرمز منفجر می‌شوند. از فاصلهٔ امن به آن‌ها شلیک کن.',r:31,d:29,top:0x322341,horizon:0xfa6027,fog:0xb0513d,soil:0x4f4a51,wall:0x843d2d,trim:0x383344,accent:0xffa51b,light:0xffb172,sky:0xffddcc,bounce:0xb0707e,sun:[.66,.35,-.64],exit:[-8,-24],points:[[-20,12],[18,8],[-15,-16],[17,-19]],view:[-8,6,23,9,3,-10]},
{title:'سکوی باد',en:'BREAKWATER',area:'سکوی دریایی',type:'hold',n:35,task:'از پایانهٔ سکوی فرود محافظت کن',story:'کارخانه خاموش است اما ربات‌ها هنوز فرمان می‌گیرند. در مرکز سکوی فرود بمان تا مختصات فرستندهٔ اصلی را از ماهواره بگیریم.',radio:'با F از پشت موانع موقعیت دشمن را ردیابی کن.',r:25,d:36,top:0x187599,horizon:0xfff0c9,fog:0xaad6df,soil:0x78848c,wall:0xc8d8d8,trim:0x304255,accent:0xfdb224,light:0xffefd2,sky:0xc4edff,bounce:0xaccdcd,sun:[-.31,.5,-.83],exit:[-10,-30],points:[[0,-9]],view:[9,7,27,-4,3,-9]},
{title:'شهر معلق',en:'SKYLINE',area:'بام‌های نئونی',type:'drones',task:'پهپادهای رله را شکار کن',story:'بام شهر آخرین رلهٔ مخابراتی شبکه است. جاذبهٔ ضعیف این ارتفاع به تو فرصت پرش‌های بلند می‌دهد. پهپادها را شکار کن.',radio:'بالا را نگاه کن. در این ارتفاع جهش بلندتری داری.',r:27,d:27,top:0x120f38,horizon:0xf263a7,fog:0x864087,soil:0x393e60,wall:0x354968,trim:0x272943,accent:0x19fbfe,light:0xdccbff,sky:0xa1d2ff,bounce:0x9b85c5,sun:[.3,.22,-.8],exit:[16,-20],points:[[0,2],[13,-13],[-15,0],[0,-18],[-18,-14]],view:[-8,6,22,2,4,-10]},
{title:'قلب خاکستر',en:'ECLIPSE',area:'دهانهٔ آتشفشان',type:'boss',task:'قفل‌ها را بشکن و نگهبان را نابود کن',story:'مرکز فرماندهی در دهانهٔ آتشفشان است. دو قفل انرژی را با شلیک از بین ببر تا سپر نگهبان فروریزد. بعد از نابودی او خودت را به نقطهٔ خروج برسان.',radio:'تا وقتی دو قفل فعال‌اند، نگهبان آسیب نمی‌بیند.',r:32,d:32,top:0x150f28,horizon:0xff643f,fog:0xac4649,soil:0x4a3e48,wall:0x544255,trim:0x26263b,accent:0xff512b,light:0xffb089,sky:0xffd1ba,bounce:0x966b94,sun:[.23,.29,-.92],exit:[0,-27],points:[[-21,-4],[21,-4]],view:[7,7,27,0,4,-6]}
];
const GUNS=[
{en:'RX-7',fa:'کارابین',class:'ASSAULT',damage:31,rpm:660,capacity:30,load:1.75,recoil:.97,spread:.017,range:39,accent:0xff682a,sound:92},
{en:'WASP',fa:'مسلسل سبک',class:'SMG',damage:21,rpm:960,capacity:40,load:1.38,recoil:.72,spread:.025,range:26,accent:0x25d1ca,sound:146},
{en:'BREACH',fa:'شاتگان',class:'PUMP',damage:19,pellets:9,rpm:86,capacity:7,load:2.02,recoil:2.15,spread:.072,range:12,accent:0xffb02c,sound:59},
{en:'FALCON',fa:'عقاب',class:'SNIPER',damage:145,rpm:54,capacity:5,load:2.35,recoil:2.5,spread:.035,range:120,accent:0x9cdb75,sound:67},
{en:'NOVA',fa:'توپ پلاسما',class:'PLASMA',damage:106,rpm:95,capacity:6,load:2.55,recoil:1.68,spread:.012,range:100,accent:0x46caff,sound:180}
];
const SLOTS=[
['دوربین','optic',['مگسک','رد دات','تاکتیکال ۴×','دوربین ۸×'],['به‌سرعت نشانه بگیر','نقطهٔ نورانی با زوم ملایم','دید تلسکوپی برای فاصلهٔ متوسط','بیشترین بزرگ‌نمایی، نشانه‌گیری کندتر']],
['دهانه','barrel',['استاندارد','ترمز دهانه','صداخفه‌کن','لولهٔ بلند'],['بدون تغییر','۳۰٪ لگد کمتر','صدای کمتر و شعلهٔ کوچک‌تر، ۸٪ آسیب کمتر','۴۰٪ برد بیشتر و ۸٪ آسیب بیشتر']],
['زیر لوله','grip',['استاندارد','دستهٔ عمودی','لیزر'],['بدون تغییر','۲۰٪ لگد و ۱۵٪ پراکندگی کمتر','۴۸٪ دقت بیشتر هنگام شلیک از کمر']],
['خشاب','mag',['استاندارد','ظرفیت بالا','تعویض سریع'],['بدون تغییر','۵۰٪ ظرفیت بیشتر، ۱۸٪ تعویض کندتر','۳۰٪ تعویض سریع‌تر، ۱۷٪ ظرفیت کمتر']],
['رنگ بدنه','paint',['استخوانی','شبگرد','آتش','یخ'],['پوشش صحرایی','آلیاژ مشکی','با اولین پیروزی باز می‌شود','با کسب ۶ مدال باز می‌شود']]
];
const MEDALS=[
['first','جرقه','اولین ربات را بزن','bolt'],['head','یک تیر','با هدشات یک ربات را نابود کن','target'],['streak','طوفان','۳ شکار در ۶ ثانیه','bolt'],['long','چشم عقاب','از فاصلهٔ ۳۵ متری شکار کن','scope'],
['boom','آتش‌بازی','با انفجار، رباتی را از پا درآور','blast'],['slide','روی لبه','هنگام سر خوردن شکار کن','wing'],['win','بازمانده','از یک مأموریت سالم برگرد','flag'],['clean','سایه','یک مأموریت را بدون آسیب تمام کن','shield'],
['arsenal','استاد سلاح','با هر ۵ سلاح شکار کن','gun'],['fifty','درخشش','۵۰ ربات را نابود کن','star'],['wave','آخرین سنگر','موج پنجم بقا را پاک‌سازی کن','wing'],['boss','کسوف','نگهبان را نابود کن','blast'],
['all','فاتح خط‌الرأس','هر ۱۰ مأموریت را تمام کن','mount'],['speed','برق‌آسا','در کمتر از ۶۰ ثانیه پیروز شو','bolt'],['hard','فولاد','در درجهٔ سخت پیروز شو','shield']
];
const $=id=>document.getElementById(id), clamp=(a,b,c)=>Math.min(c,Math.max(b,a)),lerp=(a,b,t)=>a+(b-a)*t, ease=(a,b,k,dt)=>lerp(a,b,1-Math.exp(-dt*k)), TAU=Math.PI*2;
const num=i=>('0'+i).slice(-2), fa=v=>String(v).replace(/\d/g,c=>'۰۱۲۳۴۵۶۷۸۹'[+c]);
function rng(s){return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)}
function clock(n){return Math.floor(n/60)+':'+num(Math.floor(n)%60)}
const SAVEKEY='emberridge.v1', defaults={kills:0,head:0,xp:0,medals:[],wins:{},best:{},used:[],gun:0,map:0,settings:{quality:1,volume:.58,music:.26,sens:1,level:1,shake:.7,aim:false},kit:GUNS.map((g,i)=>[i===3?3:i===2?0:1,0,0,0,0])};
let profile=defaults,canSave=true;
try{const p=JSON.parse(localStorage.getItem(SAVEKEY)); if(p)profile={...defaults,...p,settings:{...defaults.settings,...p.settings}}}catch(e){canSave=false}
const cfg=profile.settings;
function save(){try{localStorage.setItem(SAVEKEY,JSON.stringify(profile))}catch(e){canSave=false}}
function stats(i){
 const g=GUNS[i], [optic,barrel,grip,mag,paint]=profile.kit[i];
 return {...g,optic,barrel,grip,mag,paint,range:g.range*(barrel===3?1.4:1),capacity:Math.round(g.capacity*[1,1.5,.83][mag]),damage:Math.round(g.damage*[1,1,.92,1.08][barrel]),spread:g.spread*[1,.85,.52][grip],recoil:g.recoil*(grip===1?.8:1)*(barrel===1?.7:1),load:g.load*[1,1.18,.7][mag],zoom:[1.26,1.52,4,8][optic]};
}
