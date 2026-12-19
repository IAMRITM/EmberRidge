"use strict";

/* ═══════════════════════════════════════════════════════════════════════════════
 *  EMBER RIDGE — DATA LAYER
 *  ────────────────────────────────────────────────────────────────────────────
 *  Comprehensive rewrite. Preserves exact public API.
 *
 *  PUBLIC API (verbatim):
 *    · Utilities  : $, clamp, lerp, ease, TAU, num, fa, rng, clock
 *    · Data       : MAPS (10), GUNS (5), SLOTS (5), MEDALS (15)
 *    · Save       : SAVEKEY, defaults, profile, canSave, cfg, save
 *    · Stats      : stats(i)
 *
 *  NEW (additive — safe):
 *    · Metadata on maps, guns, slots, medals
 *    · Helpers: getMap, getGun, getSlot, getMedal, getKit
 *    · Profile helpers: resetProfile, exportProfile, importProfile,
 *                       validateProfile, migrateProfile
 *    · Rank helpers: rankFor, rankProgress
 *    · Mod effect lookups: slotEffect, slotEffectValue
 *    · Save versioning + migration scaffolding
 *    · Debug: window.__dataDump()
 *
 *  All external dependencies assumed global (unchanged):
 *    document, localStorage, console, JSON, Math
 * ═══════════════════════════════════════════════════════════════════════════════ */

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 1 — CONFIGURATION
// ═════════════════════════════════════════════════════════════════════════════

const DATA_CFG = Object.freeze({
  appName:  "EMBER RIDGE",
  version:  "1.0",

  /* Save system */
  saveKey:      "emberridge.v1",   // keep for backwards compat
  saveVersion:  2,                  // internal schema version
  saveDebounce: 120,                // ms between automatic saves
  saveBackup:   true,               // keep one backup

  /* Rank progression */
  xpPerRank:    1000,               // xp needed per rank tier
  maxRank:      10,

  /* Medal system */
  medalTotal:   15,

  /* Weapon system */
  maxOptic:     3,
  maxBarrel:    3,
  maxGrip:      2,
  maxMag:       2,
  maxPaint:     3,

  /* Combat tuning */
  defaultHeadMult: 2.45,
  defaultFalloff:  0.27,
  defaultPenetration: 0,
});

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 2 — UTILITIES (exact preservation of original semantics)
// ═════════════════════════════════════════════════════════════════════════════

/** DOM shortcut. */
const $ = id => document.getElementById(id);

/** Clamp a number to [min, max]. */
const clamp = (a, b, c) => Math.min(c, Math.max(b, a));

/** Linear interpolation. */
const lerp = (a, b, t) => a + (b - a) * t;

/** Exponential smoothing — frame-rate independent. */
const ease = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-dt * k));

/** Full turn angle. */
const TAU = Math.PI * 2;

/** Zero-pad to 2 digits. */
const num = i => ("0" + i).slice(-2);

/** Convert Western digits to Persian. */
const fa = v => String(v).replace(/\d/g, c => "۰۱۲۳۴۵۶۷۸۹"[+c]);

/**
 * Deterministic PRNG (Linear Congruential Generator).
 * Returns a function that generates numbers in [0, 1).
 * @param {number} s — seed
 */
function rng(s) {
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Format seconds as "M:SS". */
function clock(n) {
  return Math.floor(n / 60) + ":" + num(Math.floor(n) % 60);
}

/** Human-readable number formatting for large counts. */
function prettyCount(n) {
  if (n < 1000) return String(n);
  if (n < 1000000) return (n / 1000).toFixed(1) + "K";
  return (n / 1000000).toFixed(2) + "M";
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 3 — RANK SYSTEM
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Rank tiers. Each entry defines the XP threshold to reach that rank.
 * `rankFor(xp)` returns the highest rank whose threshold is ≤ xp.
 */
const RANKS = [
  { n: 1, en: "TRAINEE",     fa: "کارآموز",    xp: 0 },
  { n: 2, en: "RANGER",      fa: "رنجر",       xp: 1000 },
  { n: 3, en: "VETERAN",     fa: "کهنه‌کار",   xp: 2500 },
  { n: 4, en: "SPECIALIST",  fa: "متخصص",      xp: 5000 },
  { n: 5, en: "ELITE",       fa: "نخبه",       xp: 9000 },
  { n: 6, en: "ACE",         fa: "آس",         xp: 14000 },
  { n: 7, en: "MASTER",      fa: "استاد",      xp: 20000 },
  { n: 8, en: "LEGEND",      fa: "افسانه",     xp: 28000 },
  { n: 9, en: "MYTHIC",      fa: "اسطوره‌ای",  xp: 38000 },
  { n: 10, en: "PHANTOM",    fa: "فانتوم",     xp: 50000 },
];

/**
 * Return the rank object for the given total XP.
 * @param {number} xp
 */
function rankFor(xp) {
  var r = RANKS[0];
  for (var i = 0; i < RANKS.length; i++) {
    if (xp >= RANKS[i].xp) r = RANKS[i];
    else break;
  }
  return r;
}

/**
 * Return rank progress info.
 * @param {number} xp
 * @returns {{rank, current, next, pct, xpInRank, xpNeeded}}
 */
function rankProgress(xp) {
  var rank = rankFor(xp);
  var next = RANKS[rank.n] || rank; // next tier (or self if max)
  var xpInRank = xp - rank.xp;
  var xpNeeded = next.xp - rank.xp;
  var pct = xpNeeded > 0 ? (xpInRank / xpNeeded) * 100 : 100;
  return {
    rank:     rank,
    current:  rank.n,
    next:     next.n,
    pct:      pct,
    xpInRank: xpInRank,
    xpNeeded: xpNeeded,
  };
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 4 — DIFFICULTY
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Difficulty tiers. Index matches `cfg.level` (0, 1, 2).
 * `mult` is the incoming-damage multiplier (matches `levelMult()` in game.js).
 */
const DIFFICULTY = [
  { key: 0, en: "EASY",   fa: "آسان",   mult: 0.58, xpMult: 0.8, parMult: 1.3 },
  { key: 1, en: "NORMAL", fa: "معمولی", mult: 1.00, xpMult: 1.0, parMult: 1.0 },
  { key: 2, en: "HARD",   fa: "سخت",    mult: 1.42, xpMult: 1.4, parMult: 0.8 },
];

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 5 — ENEMY REFERENCE
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Enemy metadata registry. Pure reference data — not used by game logic.
 * Mirrors the values in game.js (`ENEMY_HP`, `ENEMY_SPEEDS`).
 */
const ENEMY_REF = {
  guard:  { en: "GUARD",  fa: "ربات گشت",     hp: 88,   score: 100, tier: 1, threat: "medium" },
  rush:   { en: "RUSH",   fa: "هجوم‌آور",     hp: 66,   score: 100, tier: 1, threat: "high" },
  drone:  { en: "DRONE",  fa: "پهپاد",         hp: 58,   score: 100, tier: 2, threat: "low" },
  sniper: { en: "SNIPER", fa: "تک‌تیرانداز",  hp: 96,   score: 100, tier: 2, threat: "high" },
  heavy:  { en: "HEAVY",  fa: "زرهی",          hp: 250,  score: 180, tier: 3, threat: "severe" },
  boss:   { en: "GUARDIAN", fa: "نگهبان",      hp: 1360, score: 550, tier: 4, threat: "extreme" },
};

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 6 — MAPS (10 sectors)
// ═════════════════════════════════════════════════════════════════════════════
//
//  Original fields (preserved):
//    title, en, area, type, n?, task, story, radio,
//    r, d, top, horizon, fog, soil, wall, trim, accent,
//    light, sky, bounce, sun, exit, points, view
//
//  New fields (additive — ignored by current game logic but useful for UI/AI):
//    ambient   — ambient sound theme (string)
//    music     — music theme (string)
//    weather   — weather type
//    danger    — 1..10 difficulty indicator
//    parTime   — target completion time (seconds)
//    exposure  — HDR exposure multiplier (0.8–1.2)
//    vignette  — vignette intensity (0..1)
//    grain     — film grain intensity (0..1)
//    lore      — extended narrative text (longer than `story`)
//    hints     — array of tactical tips
//    hazards   — array of environment hazards
//    enemies   — recommended enemy pool for spawn weighting

const MAPS = [
  // ── 0: PINEFALL ────────────────────────────────────────────────────────────
  {
    title:   "کمپ کاج",
    en:      "PINEFALL",
    area:    "جنگل کوهستانی",
    type:    "hunt",
    n:       7,
    task:    "گشت‌های رباتیک را نابود کن",
    story:   "از شب گذشته صدای هیچ‌کس از اردوگاه نرسیده. برج دیده‌بانی هنوز روشن است. گشت‌ها را از کار بینداز تا بتوانیم رد سیگنال را بگیریم.",
    radio:   "از پله‌های برج بالا برو. از آنجا به محوطه دید داری.",
    r:       27,
    d:       28,
    top:     0x274663,
    horizon: 0xffae6c,
    fog:     0xe79562,
    soil:    0x7d6953,
    wall:    0xab6946,
    trim:    0x323d40,
    accent:  0xfe692a,
    light:   0xffda9b,
    sky:     0xffe6d8,
    bounce:  0x889bbe,
    sun:     [0.46, 0.22, -0.85],
    exit:    [3, -22],
    points:  [],
    view:    [-1, 5.4, 22, 0, 2, -8],

    // ── Metadata ──────────────────────────────────────────────────────────
    ambient: "forest",
    music:   "pinefall",
    weather: "clear",
    danger:  2,
    parTime: 75,
    exposure: 1.0,
    vignette: 0.15,
    grain:   0.10,
    lore:    "اردوگاه آموزشی سابق، اکنون پایگاه موقت گروه گشت. آتش‌سوزی جنگل در سال قبل نیمی از سازه‌ها را نابود کرد. برج اصلی هنوز برق دارد — منبع آن مشخص نیست.",
    hints: [
      "برج دیدبانی زاویهٔ دید خوبی روی محوطه دارد.",
      "گشت‌ها به‌صورت پاتوقی حرکت می‌کنند — از پشت بزن.",
      "بشکه‌های قرمز در مسیر حرکت به‌کار می‌آیند.",
    ],
    hazards: ["dense_trees", "low_visibility"],
    enemies: ["guard", "rush"],
  },

  // ── 1: RED GORGE ──────────────────────────────────────────────────────────
  {
    title:   "درهٔ سرخ",
    en:      "RED GORGE",
    area:    "معدن متروکه",
    type:    "jam",
    task:    "پارازیت‌اندازها را با شلیک منهدم کن",
    story:   "خروجی برج ما را به یک معدن رهاشده رساند. سه فرستنده، ارتباط گروه نجات را قطع کرده‌اند. چراغ‌های نارنجی را پیدا کن و بزن.",
    radio:   "به فرستنده‌های نارنجی شلیک کن. از پشت صخره‌ها جلو برو.",
    r:       24,
    d:       34,
    top:     0x3288b6,
    horizon: 0xffe2b4,
    fog:     0xf8c697,
    soil:    0xd08b53,
    wall:    0xbd5937,
    trim:    0x50443d,
    accent:  0x1dabb5,
    light:   0xffe5b3,
    sky:     0xfff8ea,
    bounce:  0xb8a5a1,
    sun:     [-0.7, 0.68, -0.46],
    exit:    [-4, -28],
    points:  [[-15, 6], [15, -4], [4, -23]],
    view:    [9, 7, 28, -6, 3, -12],

    ambient: "wind",
    music:   "gorge",
    weather: "sand",
    danger:  3,
    parTime: 90,
    exposure: 1.05,
    vignette: 0.20,
    grain:   0.12,
    lore:    "معدن مس در دههٔ گذشته تعطیل شد. سه پایگاه مخابراتی نظامی در آن نصب شده — دقیقاً همان‌هایی که می‌خواهیم خاموش شوند. شن‌های روان بخش شرقی را پوشانده‌اند.",
    hints: [
      "فرستنده‌ها شکننده‌اند — یک گلولهٔ دقیق کافی است.",
      "از پشت صخره‌ها پیشروی کن تا خط دیدت را کم کنی.",
      "برج‌های فلزی می‌توانند سرپناه باشند.",
    ],
    hazards: ["open_exposure", "sniper_nest"],
    enemies: ["guard", "rush", "drone"],
  },

  // ── 2: WHITEOUT ───────────────────────────────────────────────────────────
  {
    title:   "برف خاموش",
    en:      "WHITEOUT",
    area:    "رصدخانهٔ یخی",
    type:    "snipers",
    task:    "تک‌تیراندازهای روی برج‌ها را بزن",
    story:   "آنتن‌های رصدخانه مسیر سیگنال را می‌دانند. سه دیده‌بان لیزری برف‌گیر را زیر نظر دارند. با عقاب دوربین‌دار از بینشان ببر.",
    radio:   "کلید ۴ برای عقاب. موقع نشانه‌گیری Shift را نگه دار.",
    r:       30,
    d:       32,
    top:     0x637faf,
    horizon: 0xeffbff,
    fog:     0xc2dcf1,
    soil:    0xc8dbe5,
    wall:    0x54677d,
    trim:    0x324359,
    accent:  0xfa5427,
    light:   0xfff5dc,
    sky:     0xe4f6ff,
    bounce:  0x96a3d8,
    sun:     [0.38, 0.47, -0.85],
    exit:    [-6, -26],
    points:  [[-19, 1], [0, -19], [19, -7]],
    view:    [10, 5.7, 23, 2, 4, -8],

    ambient: "blizzard",
    music:   "whiteout",
    weather: "snow",
    danger:  5,
    parTime: 100,
    exposure: 0.95,
    vignette: 0.25,
    grain:   0.08,
    lore:    "رصدخانه‌ای که زمانی برای مطالعهٔ شفق قطبی ساخته شده بود، اکنون ایستگاه ردیابی شبکه شده. سه دیده‌بان مسلح به دوربین‌های لیزری روی برج‌ها مستقر شده‌اند.",
    hints: [
      "با عقاب (کلید ۴) می‌توانی از فاصلهٔ دور آن‌ها را بزنی.",
      "Shift هنگام نشانه‌گیری نفس را حبس می‌کند.",
      "برف شدید دید را کم می‌کند — از پشت مانع حرکت کن.",
    ],
    hazards: ["sniper_nest", "low_visibility", "cold_damage"],
    enemies: ["sniper", "guard", "drone"],
  },

  // ── 3: NIGHTSHIFT ─────────────────────────────────────────────────────────
  {
    title:   "بارانداز مه",
    en:      "NIGHTSHIFT",
    area:    "بندر بارانی",
    type:    "hold",
    n:       25,
    task:    "کنار پایانه بمان تا پیوند برقرار شود",
    story:   "رد سیگنال در دفتر باربری بندر گم می‌شود. در محدودهٔ سبز بمان تا فهرست محموله‌ها را بگیریم. ترک محدوده انتقال را متوقف می‌کند.",
    radio:   "محدوده را نگه دار. روی نقشه دایرهٔ سبز را پیدا کن.",
    r:       29,
    d:       28,
    top:     0x0b1638,
    horizon: 0x8e699d,
    fog:     0x605582,
    soil:    0x445473,
    wall:    0x2d6786,
    trim:    0x263249,
    accent:  0x0de9f2,
    light:   0xb9cafa,
    sky:     0xc1ccff,
    bounce:  0x917d9f,
    sun:     [-0.5, 0.7, -0.42],
    exit:    [21, -22],
    points:  [[0, -5]],
    view:    [-11, 6.7, 22, 3, 3, -8],

    ambient: "rain",
    music:   "nightshift",
    weather: "rain",
    danger:  6,
    parTime: 120,
    exposure: 1.0,
    vignette: 0.30,
    grain:   0.15,
    lore:    "بندر بین‌المللی که در سال‌های اخیر به‌دلیل تحریم‌ها نیمه‌فعال شده. نیروهای شبکه از آن به‌عنوان مسیر انتقال محموله‌ها استفاده می‌کنند. باران فصلی دید را پایین می‌آورد.",
    hints: [
      "در دایرهٔ سبز بمان تا نوار پیشرفت پر شود.",
      "ترک محدوده پیشرفت را متوقف می‌کند.",
      "هر ۳.۵ ثانیه یک دشمن تازه می‌رسد — اولویت‌بندی کن.",
    ],
    hazards: ["wet_surface", "low_visibility", "reinforcements"],
    enemies: ["guard", "heavy", "drone", "rush"],
  },

  // ── 4: OVERGROWTH ─────────────────────────────────────────────────────────
  {
    title:   "معبد پوشیده",
    en:      "OVERGROWTH",
    area:    "ویرانه‌های جنگلی",
    type:    "collect",
    task:    "سه هستهٔ حافظه را با E بردار",
    story:   "محموله‌ها به شهری سنگی در دل جنگل رسیده‌اند. حافظه‌های پراکنده را پیدا کن. یکی از آن‌ها آخرین پیام نگهبان کمپ را دارد.",
    radio:   "تا دو متری هسته‌ها برو و E را بزن.",
    r:       30,
    d:       29,
    top:     0x358a91,
    horizon: 0xffefb8,
    fog:     0xb1cdaa,
    soil:    0x78844b,
    wall:    0xa29972,
    trim:    0x4c6347,
    accent:  0xd29241,
    light:   0xffedb5,
    sky:     0xfeffed,
    bounce:  0x91ae98,
    sun:     [0.4, 0.51, -0.82],
    exit:    [0, -25],
    points:  [[-19, 7], [20, -2], [-8, -19]],
    view:    [-9, 6.8, 24, 1, 3, -8],

    ambient: "forest",
    music:   "overgrowth",
    weather: "clear",
    danger:  4,
    parTime: 85,
    exposure: 1.05,
    vignette: 0.18,
    grain:   0.10,
    lore:    "شهری سنگی که قرن‌ها پیش ساخته شد و جنگل آن را بلعید. هسته‌های حافظه در سه نقطهٔ حیاتی پنهان شده‌اند — معبد اصلی، برج خورشید، و چاه آب.",
    hints: [
      "به هسته‌ها تا ۲.۶ متری نزدیک شو و E را بزن.",
      "پس از برداشتن هر هسته، مسیر خروج باز می‌شود.",
      "درختان مسیر دید را می‌بندند — از مزیت استفاده کن.",
    ],
    hazards: ["dense_foliage", "ambush_points"],
    enemies: ["guard", "rush", "drone", "sniper"],
  },

  // ── 5: SUN QUARTER ────────────────────────────────────────────────────────
  {
    title:   "پشت‌بام‌های آفتاب",
    en:      "SUN QUARTER",
    area:    "محلهٔ خشتی",
    type:    "elite",
    task:    "فرماندهان زرهی را از پا درآور",
    story:   "پیام رمزگشایی شد. دو فرماندهٔ زرهی کلید ورود به کارخانه را حمل می‌کنند. در کوچه‌های محله ردشان را بگیر.",
    radio:   "نارنجک با G و شلیک مستقیم به سر زرهی‌ها مؤثر است.",
    r:       26,
    d:       30,
    top:     0x2a88c4,
    horizon: 0xffdd9d,
    fog:     0xffd697,
    soil:    0xcaab7b,
    wall:    0xe6b476,
    trim:    0x76513b,
    accent:  0x108e99,
    light:   0xffe5b0,
    sky:     0xfff4e3,
    bounce:  0xa2aecc,
    sun:     [-0.5, 0.8, 0.42],
    exit:    [11, -24],
    points:  [[-15, 0], [12, -18]],
    view:    [6, 5.6, 22, -4, 3, -9],

    ambient: "urban",
    music:   "sunquarter",
    weather: "clear",
    danger:  6,
    parTime: 110,
    exposure: 1.10,
    vignette: 0.12,
    grain:   0.08,
    lore:    "محله‌ای خشتی که از قرن‌ها پیش پابرجاست. اکنون شبکه دو فرماندهٔ زرهی را برای محافظت از کارخانهٔ مذاب مستقر کرده. کوچه‌ها باریک و پیچ‌درپیچ هستند.",
    hints: [
      "زرهی‌ها در برابر هدشات آسیب‌پذیرند.",
      "نارنجک (G) در فضای بسته کشنده است.",
      "از لبهٔ پشت‌بام‌ها برای دید بهتر استفاده کن.",
    ],
    hazards: ["narrow_corridors", "heavy_armor"],
    enemies: ["heavy", "guard", "rush"],
  },

  // ── 6: FOUNDRY ────────────────────────────────────────────────────────────
  {
    title:   "کارخانهٔ مذاب",
    en:      "FOUNDRY",
    area:    "ذوب‌آهن",
    type:    "jam",
    task:    "چهار خنک‌کننده را با شلیک از کار بینداز",
    story:   "خط تولید هنوز روشن است. چهار خنک‌کننده را منفجر کن تا ساخت ربات‌ها متوقف شود. مراقب بشکه‌های قرمز باش.",
    radio:   "بشکه‌های قرمز منفجر می‌شوند. از فاصلهٔ امن به آن‌ها شلیک کن.",
    r:       31,
    d:       29,
    top:     0x322341,
    horizon: 0xfa6027,
    fog:     0xb0513d,
    soil:    0x4f4a51,
    wall:    0x843d2d,
    trim:    0x383344,
    accent:  0xffa51b,
    light:   0xffb172,
    sky:     0xffddcc,
    bounce:  0xb0707e,
    sun:     [0.66, 0.35, -0.64],
    exit:    [-8, -24],
    points:  [[-20, 12], [18, 8], [-15, -16], [17, -19]],
    view:    [-8, 6, 23, 9, 3, -10],

    ambient: "industrial",
    music:   "foundry",
    weather: "ash",
    danger:  7,
    parTime: 130,
    exposure: 1.15,
    vignette: 0.35,
    grain:   0.18,
    lore:    "کارخانهٔ فولاد که هنوز در آن ربات‌های شبکه ساخته می‌شوند. چهار سیستم خنک‌کننده باید غیرفعال شوند تا خط تولید متوقف شود. بوی فلز مذاب در همه‌جا حس می‌شود.",
    hints: [
      "چهار خنک‌کننده در گوشه‌های کارخانه هستند.",
      "بشکه‌های قرمز می‌توانند زنجیره‌ای منفجر شوند.",
      "گرمای کارخانه بر دقت شلیک اثر می‌گذارد.",
    ],
    hazards: ["high_heat", "explosive_barrels", "smoke"],
    enemies: ["guard", "heavy", "drone", "rush"],
  },

  // ── 7: BREAKWATER ─────────────────────────────────────────────────────────
  {
    title:   "سکوی باد",
    en:      "BREAKWATER",
    area:    "سکوی دریایی",
    type:    "hold",
    n:       35,
    task:    "از پایانهٔ سکوی فرود محافظت کن",
    story:   "کارخانه خاموش است اما ربات‌ها هنوز فرمان می‌گیرند. در مرکز سکوی فرود بمان تا مختصات فرستندهٔ اصلی را از ماهواره بگیریم.",
    radio:   "با F از پشت موانع موقعیت دشمن را ردیابی کن.",
    r:       25,
    d:       36,
    top:     0x187599,
    horizon: 0xfff0c9,
    fog:     0xaad6df,
    soil:    0x78848c,
    wall:    0xc8d8d8,
    trim:    0x304255,
    accent:  0xfdb224,
    light:   0xffefd2,
    sky:     0xc4edff,
    bounce:  0xaccdcd,
    sun:     [-0.31, 0.5, -0.83],
    exit:    [-10, -30],
    points:  [[0, -9]],
    view:    [9, 7, 27, -4, 3, -9],

    ambient: "ocean",
    music:   "breakwater",
    weather: "wind",
    danger:  7,
    parTime: 140,
    exposure: 1.05,
    vignette: 0.20,
    grain:   0.12,
    lore:    "سکوی نفتی سابق در دل اقیانوس. اکنون به پایگاه ماهواره‌ای شبکه تبدیل شده. بادهای شدید دریایی حرکت را دشوار می‌کند. ماهوارهٔ مخابراتی در مدار پایین قرار دارد.",
    hints: [
      "۳۵ ثانیه در محدوده بمان تا پیوند کامل شود.",
      "با اسکن (F) موقعیت دشمنان را ببین.",
      "سکوی فرود نقطهٔ آسیب‌پذیر است — از آن محافظت کن.",
    ],
    hazards: ["strong_wind", "open_platform", "reinforcements"],
    enemies: ["guard", "heavy", "drone", "rush"],
  },

  // ── 8: SKYLINE ────────────────────────────────────────────────────────────
  {
    title:   "شهر معلق",
    en:      "SKYLINE",
    area:    "بام‌های نئونی",
    type:    "drones",
    task:    "پهپادهای رله را شکار کن",
    story:   "بام شهر آخرین رلهٔ مخابراتی شبکه است. جاذبهٔ ضعیف این ارتفاع به تو فرصت پرش‌های بلند می‌دهد. پهپادها را شکار کن.",
    radio:   "بالا را نگاه کن. در این ارتفاع جهش بلندتری داری.",
    r:       27,
    d:       27,
    top:     0x120f38,
    horizon: 0xf263a7,
    fog:     0x864087,
    soil:    0x393e60,
    wall:    0x354968,
    trim:    0x272943,
    accent:  0x19fbfe,
    light:   0xdccbff,
    sky:     0xa1d2ff,
    bounce:  0x9b85c5,
    sun:     [0.3, 0.22, -0.8],
    exit:    [16, -20],
    points:  [[0, 2], [13, -13], [-15, 0], [0, -18], [-18, -14]],
    view:    [-8, 6, 22, 2, 4, -10],

    ambient: "city_night",
    music:   "skyline",
    weather: "neon",
    danger:  8,
    parTime: 150,
    exposure: 1.20,
    vignette: 0.40,
    grain:   0.20,
    lore:    "بام‌های شهر مدرن که با نئون و چراغ‌های تبلیغاتی روشن مانده‌اند. پنج پهپاد رله در ارتفاع‌های مختلف پرواز می‌کنند. جاذبهٔ ضعیف‌تر از سطح زمین است.",
    hints: [
      "پهپادها در ارتفاع ۴.۵ متری حرکت می‌کنند.",
      "برای شکار پهپاد از سلاح با برد بالا استفاده کن.",
      "پرش در این ارتفاع بلندتر است — از آن استفاده کن.",
    ],
    hazards: ["high_altitude", "neon_glare", "weak_gravity"],
    enemies: ["drone", "guard", "sniper"],
  },

  // ── 9: ECLIPSE ────────────────────────────────────────────────────────────
  {
    title:   "قلب خاکستر",
    en:      "ECLIPSE",
    area:    "دهانهٔ آتشفشان",
    type:    "boss",
    task:    "قفل‌ها را بشکن و نگهبان را نابود کن",
    story:   "مرکز فرماندهی در دهانهٔ آتشفشان است. دو قفل انرژی را با شلیک از بین ببر تا سپر نگهبان فروریزد. بعد از نابودی او خودت را به نقطهٔ خروج برسان.",
    radio:   "تا وقتی دو قفل فعال‌اند، نگهبان آسیب نمی‌بیند.",
    r:       32,
    d:       32,
    top:     0x150f28,
    horizon: 0xff643f,
    fog:     0xac4649,
    soil:    0x4a3e48,
    wall:    0x544255,
    trim:    0x26263b,
    accent:  0xff512b,
    light:   0xffb089,
    sky:     0xffd1ba,
    bounce:  0x966b94,
    sun:     [0.23, 0.29, -0.92],
    exit:    [0, -27],
    points:  [[-21, -4], [21, -4]],
    view:    [7, 7, 27, 0, 4, -6],

    ambient: "volcano",
    music:   "eclipse",
    weather: "ash",
    danger:  10,
    parTime: 180,
    exposure: 1.25,
    vignette: 0.50,
    grain:   0.25,
    lore:    "دهانهٔ آتشفشان خاموش که به‌عنوان مرکز فرماندهی شبکه انتخاب شده. نگهبان — یک ربات غول‌پیکر — با سپر انرژی محافظت می‌شود. دو قفل در دو سوی دهانه انرژی سپر را تأمین می‌کنند.",
    hints: [
      "ابتدا دو قفل نارنجی را بشکن تا سپر نگهبان فرو بریزد.",
      "نگهبان شلیک سه‌گانه دارد — از پشت مانع شلیک کن.",
      "پس از نابودی نگهبان، به حلقهٔ فیروزه‌ای E بزن.",
    ],
    hazards: ["lava", "ash_cloud", "boss_shield", "final_battle"],
    enemies: ["boss", "guard", "heavy", "drone", "rush"],
  },
];

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 7 — GUNS (5 weapons)
// ═════════════════════════════════════════════════════════════════════════════
//
//  Original fields (preserved):
//    en, fa, class, damage, rpm, capacity, load, recoil, spread,
//    range, accent, sound, (pellets — optional)
//
//  New fields (additive):
//    fireMode     — "auto" | "semi" | "pump" | "bolt" | "burst" | "charge"
//    burst        — {count, delay} | null
//    headMult     — headshot multiplier (default 2.45)
//    falloffStart — 0..1 fraction of range where damage starts falling
//    falloffEnd   — 0..1 fraction of range where damage reaches minimum
//    falloffMin   — minimum damage multiplier (0..1)
//    penetration  — number of enemies a bullet can pass through
//    tracerColor  — tracer line color (hex)
//    impactColor  — impact particle color (hex)
//    shellColor   — ejected shell color (hex)
//    shellSize    — [w, h, d] of ejected shell
//    scopeOverlay — "none" | "dot" | "cross" | "mil"
//    shakePower   — camera shake multiplier (default 1)
//    audioPitch   — fire sound pitch (0.9..1.1)

const GUNS = [
  // ── 0: RX-7 (Carbine) ─────────────────────────────────────────────────────
  {
    en:       "RX-7",
    fa:       "کارابین",
    class:    "ASSAULT",
    damage:   31,
    rpm:      660,
    capacity: 30,
    load:     1.75,
    recoil:   0.97,
    spread:   0.017,
    range:    39,
    accent:   0xff682a,
    sound:    92,

    fireMode:     "auto",
    burst:        null,
    headMult:     2.45,
    falloffStart: 0.55,
    falloffEnd:   1.00,
    falloffMin:   0.30,
    penetration:  0,
    tracerColor:  0xffdc81,
    impactColor:  0xedc192,
    shellColor:   0xe2af55,
    shellSize:    [0.024, 0.024, 0.08],
    scopeOverlay: "cross",
    shakePower:   1.0,
    audioPitch:   1.0,
  },

  // ── 1: WASP (SMG) ─────────────────────────────────────────────────────────
  {
    en:       "WASP",
    fa:       "مسلسل سبک",
    class:    "SMG",
    damage:   21,
    rpm:      960,
    capacity: 40,
    load:     1.38,
    recoil:   0.72,
    spread:   0.025,
    range:    26,
    accent:   0x25d1ca,
    sound:    146,

    fireMode:     "auto",
    burst:        null,
    headMult:     2.45,
    falloffStart: 0.45,
    falloffEnd:   0.95,
    falloffMin:   0.25,
    penetration:  0,
    tracerColor:  0x7ff9f1,
    impactColor:  0xc7fff6,
    shellColor:   0xcdb472,
    shellSize:    [0.022, 0.022, 0.07],
    scopeOverlay: "dot",
    shakePower:   0.85,
    audioPitch:   1.08,
  },

  // ── 2: BREACH (Shotgun) ───────────────────────────────────────────────────
  {
    en:       "BREACH",
    fa:       "شاتگان",
    class:    "PUMP",
    damage:   19,
    pellets:  9,
    rpm:      86,
    capacity: 7,
    load:     2.02,
    recoil:   2.15,
    spread:   0.072,
    range:    12,
    accent:   0xffb02c,
    sound:    59,

    fireMode:     "pump",
    burst:        null,
    headMult:     2.45,
    falloffStart: 0.20,
    falloffEnd:   0.85,
    falloffMin:   0.15,
    penetration:  0,
    tracerColor:  0xffc850,
    impactColor:  0xffd27f,
    shellColor:   0xc25f3b,
    shellSize:    [0.030, 0.030, 0.10],
    scopeOverlay: "none",
    shakePower:   1.6,
    audioPitch:   0.92,
  },

  // ── 3: FALCON (Sniper) ────────────────────────────────────────────────────
  {
    en:       "FALCON",
    fa:       "عقاب",
    class:    "SNIPER",
    damage:   145,
    rpm:      54,
    capacity: 5,
    load:     2.35,
    recoil:   2.5,
    spread:   0.035,
    range:    120,
    accent:   0x9cdb75,
    sound:    67,

    fireMode:     "bolt",
    burst:        null,
    headMult:     2.45,
    falloffStart: 0.85,
    falloffEnd:   1.00,
    falloffMin:   0.70,
    penetration:  2,
    tracerColor:  0xc9ff8a,
    impactColor:  0xe7ffc1,
    shellColor:   0x9c7a4b,
    shellSize:    [0.036, 0.036, 0.14],
    scopeOverlay: "mil",
    shakePower:   2.2,
    audioPitch:   0.88,
  },

  // ── 4: NOVA (Plasma) ──────────────────────────────────────────────────────
  {
    en:       "NOVA",
    fa:       "توپ پلاسما",
    class:    "PLASMA",
    damage:   106,
    rpm:      95,
    capacity: 6,
    load:     2.55,
    recoil:   1.68,
    spread:   0.012,
    range:    100,
    accent:   0x46caff,
    sound:    180,

    fireMode:     "charge",
    burst:        null,
    headMult:     2.45,
    falloffStart: 0.70,
    falloffEnd:   1.00,
    falloffMin:   0.55,
    penetration:  1,
    tracerColor:  0x66e0ff,
    impactColor:  0x45caff,
    shellColor:   0x5db6d6,
    shellSize:    [0.040, 0.040, 0.12],
    scopeOverlay: "dot",
    shakePower:   1.4,
    audioPitch:   0.80,
  },
];

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 8 — MODIFICATION SLOTS
// ═════════════════════════════════════════════════════════════════════════════
//
//  Each slot: [displayName, key, items, descs, effects]
//
//    items   — array of option names
//    descs   — array of option descriptions (used by menu.js)
//    effects — array of effect objects (NEW — additive, ignored by menu.js)
//
//  Effect keys mirror the exact calculations in `stats()`:
//    optic  → zoom
//    barrel → range, damage, recoil, noise
//    grip   → spread, recoil
//    mag    → capacity, load
//    paint  → (visual only)

const SLOTS = [
  // ── Slot 0: Optic ─────────────────────────────────────────────────────────
  [
    "دوربین",
    "optic",
    ["مگسک", "رد دات", "تاکتیکال ۴×", "دوربین ۸×"],
    [
      "به‌سرعت نشانه بگیر",
      "نقطهٔ نورانی با زوم ملایم",
      "دید تلسکوپی برای فاصلهٔ متوسط",
      "بیشترین بزرگ‌نمایی، نشانه‌گیری کندتر",
    ],
    [
      { zoom: 1.26, hipSpread: 1.00 },
      { zoom: 1.52, hipSpread: 0.95 },
      { zoom: 4.00, hipSpread: 0.85 },
      { zoom: 8.00, hipSpread: 0.70 },
    ],
  ],

  // ── Slot 1: Barrel ────────────────────────────────────────────────────────
  [
    "دهانه",
    "barrel",
    ["استاندارد", "ترمز دهانه", "صداخفه‌کن", "لولهٔ بلند"],
    [
      "بدون تغییر",
      "۳۰٪ لگد کمتر",
      "صدای کمتر و شعلهٔ کوچک‌تر، ۸٪ آسیب کمتر",
      "۴۰٪ برد بیشتر و ۸٪ آسیب بیشتر",
    ],
    [
      { range: 1.00, damage: 1.00, recoil: 1.00, noise: 1.00 },
      { range: 1.00, damage: 1.00, recoil: 0.70, noise: 1.00 },
      { range: 1.00, damage: 0.92, recoil: 1.00, noise: 0.50 },
      { range: 1.40, damage: 1.08, recoil: 1.00, noise: 1.00 },
    ],
  ],

  // ── Slot 2: Under-barrel ──────────────────────────────────────────────────
  [
    "زیر لوله",
    "grip",
    ["استاندارد", "دستهٔ عمودی", "لیزر"],
    [
      "بدون تغییر",
      "۲۰٪ لگد و ۱۵٪ پراکندگی کمتر",
      "۴۸٪ دقت بیشتر هنگام شلیک از کمر",
    ],
    [
      { spread: 1.00, recoil: 1.00 },
      { spread: 0.85, recoil: 0.80 },
      { spread: 0.52, recoil: 1.00 },
    ],
  ],

  // ── Slot 3: Magazine ──────────────────────────────────────────────────────
  [
    "خشاب",
    "mag",
    ["استاندارد", "ظرفیت بالا", "تعویض سریع"],
    [
      "بدون تغییر",
      "۵۰٪ ظرفیت بیشتر، ۱۸٪ تعویض کندتر",
      "۳۰٪ تعویض سریع‌تر، ۱۷٪ ظرفیت کمتر",
    ],
    [
      { capacity: 1.00, load: 1.00 },
      { capacity: 1.50, load: 1.18 },
      { capacity: 0.83, load: 0.70 },
    ],
  ],

  // ── Slot 4: Paint ─────────────────────────────────────────────────────────
  [
    "رنگ بدنه",
    "paint",
    ["استخوانی", "شبگرد", "آتش", "یخ"],
    [
      "پوشش صحرایی",
      "آلیاژ مشکی",
      "با اولین پیروزی باز می‌شود",
      "با کسب ۶ مدال باز می‌شود",
    ],
    [
      { palette: 0, color: 0xd9d3bc },
      { palette: 1, color: 0x444e61 },
      { palette: 2, color: 0xaf4221 },
      { palette: 3, color: 0x90d3db },
    ],
  ],
];

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 9 — MEDALS (15 achievements)
// ═════════════════════════════════════════════════════════════════════════════
//
//  Each medal: [id, name, tip, icon, rarity, xp, hidden, category]
//
//    id       — unique string (used by `award()` in game.js)
//    name     — display name (Persian)
//    tip      — unlock description
//    icon     — icon key (from menu.js `lines`)
//
//    rarity   — "common" | "uncommon" | "rare" | "epic" | "legendary"  (NEW)
//    xp       — XP reward on unlock (NEW)
//    hidden   — hide from UI until unlocked (NEW)
//    category — "combat" | "precision" | "survival" | "progression" | "mastery"  (NEW)

const MEDALS = [
  // ── Combat ────────────────────────────────────────────────────────────────
  ["first",   "جرقه",     "اولین ربات را بزن",                 "bolt",    "common",   100, false, "combat"],
  ["head",    "یک تیر",   "با هدشات یک ربات را نابود کن",       "target",  "uncommon", 150, false, "precision"],
  ["streak",  "طوفان",    "۳ شکار در ۶ ثانیه",                 "bolt",    "rare",     250, false, "combat"],
  ["long",    "چشم عقاب", "از فاصلهٔ ۳۵ متری شکار کن",          "scope",   "uncommon", 150, false, "precision"],

  // ── Exploration / traversal ───────────────────────────────────────────────
  ["boom",    "آتش‌بازی",  "با انفجار، رباتی را از پا درآور",     "blast",   "uncommon", 150, false, "combat"],
  ["slide",   "روی لبه",  "هنگام سر خوردن شکار کن",            "wing",    "rare",     250, false, "mastery"],

  // ── Mission completions ───────────────────────────────────────────────────
  ["win",     "بازمانده", "از یک مأموریت سالم برگرد",           "flag",    "common",   100, false, "survival"],
  ["clean",   "سایه",     "یک مأموریت را بدون آسیب تمام کن",     "shield",  "epic",     400, false, "survival"],
  ["all",     "فاتح خط‌الرأس", "هر ۱۰ مأموریت را تمام کن",       "mount",   "legendary", 1000, false, "progression"],
  ["speed",   "برق‌آسا",   "در کمتر از ۶۰ ثانیه پیروز شو",       "bolt",    "rare",     300, false, "mastery"],
  ["hard",    "فولاد",    "در درجهٔ سخت پیروز شو",              "shield",  "epic",     500, false, "mastery"],

  // ── Weapon mastery ────────────────────────────────────────────────────────
  ["arsenal", "استاد سلاح", "با هر ۵ سلاح شکار کن",             "gun",     "rare",     300, false, "mastery"],
  ["fifty",   "درخشش",    "۵۰ ربات را نابود کن",                "star",    "uncommon", 200, false, "progression"],

  // ── Arena ─────────────────────────────────────────────────────────────────
  ["wave",    "آخرین سنگر", "موج پنجم بقا را پاک‌سازی کن",       "wing",    "rare",     250, false, "survival"],

  // ── Boss ──────────────────────────────────────────────────────────────────
  ["boss",    "کسوف",     "نگهبان را نابود کن",                 "blast",   "legendary", 800, false, "progression"],
];

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 10 — SAVE SYSTEM
// ═════════════════════════════════════════════════════════════════════════════

const SAVEKEY = DATA_CFG.saveKey;
const SAVE_VERSION = DATA_CFG.saveVersion;

/**
 * Default profile shape. All fields must exist for merge to work.
 * Any new field added here is automatically backfilled for old saves.
 */
const defaults = {
  // ── Progress ──────────────────────────────────────────────────────────────
  kills:     0,
  head:      0,
  xp:        0,
  medals:    [],
  wins:      {},
  best:      {},
  used:      [],
  gun:       0,
  map:       0,

  // ── Session ───────────────────────────────────────────────────────────────
  playTime:  0,
  sessions:  0,
  lastPlayed: 0,
  version:   SAVE_VERSION,

  // ── Settings ──────────────────────────────────────────────────────────────
  settings: {
    quality: 1,
    volume:  0.58,
    music:   0.26,
    sens:    1,
    level:   1,
    shake:   0.7,
    aim:     false,
  },

  // ── Loadout kits ──────────────────────────────────────────────────────────
  // Each entry is [optic, barrel, grip, mag, paint]
  kit: GUNS.map((g, i) => [i === 3 ? 3 : i === 2 ? 0 : 1, 0, 0, 0, 0]),
};

/**
 * Active profile. Reassigned during boot based on localStorage content.
 * All other files read from this global via `profile.xxx` / `cfg.xxx`.
 */
let profile = defaults;

/**
 * True if localStorage is usable. False if save failed at any point.
 * Menu displays "SESSION ONLY" when false.
 */
let canSave = true;

// ── Boot: load saved profile if available ────────────────────────────────────
try {
  const raw = localStorage.getItem(SAVEKEY);
  if (raw) {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      // Deep-merge settings, shallow-merge everything else.
      profile = {
        ...defaults,
        ...parsed,
        settings: {
          ...defaults.settings,
          ...(parsed.settings || {}),
        },
      };
      // Ensure version is up-to-date.
      if (!profile.version || profile.version < SAVE_VERSION) {
        profile.version = SAVE_VERSION;
      }
    }
  }
} catch (e) {
  canSave = false;
  console.warn("[data.js] save load failed:", e);
}

/**
 * Settings reference (alias to `profile.settings` for ergonomic access).
 * Because `profile` is assigned above, this `cfg` points at the final
 * merged settings object and remains stable.
 */
const cfg = profile.settings;

/**
 * Persist the current profile to localStorage.
 * Safe to call frequently — errors are caught and mark `canSave = false`.
 */
function save() {
  try {
    // Update session stats.
    profile.sessions = (profile.sessions || 0) + 1;
    profile.lastPlayed = Date.now();
    profile.version = SAVE_VERSION;

    // Serialize and store.
    const json = JSON.stringify(profile);
    localStorage.setItem(SAVEKEY, json);

    // Optional backup.
    if (DATA_CFG.saveBackup) {
      try {
        localStorage.setItem(SAVEKEY + ".backup", json);
      } catch (e) {
        // Backup failure is non-fatal.
      }
    }
  } catch (e) {
    canSave = false;
    console.warn("[data.js] save write failed:", e);
  }
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 11 — STATS COMPUTATION
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Compute effective weapon stats for weapon `i` given the current kit.
 *
 * Returns an object with all fields of `GUNS[i]` plus:
 *   · optic, barrel, grip, mag, paint (kit slot values)
 *   · range, capacity, damage, spread, recoil, load, zoom (computed)
 *
 * The computed values implement the effects described in `SLOTS`:
 *
 *   range   = base × (barrel === 3 ? 1.4 : 1)
 *   damage  = round(base × [1, 1, 0.92, 1.08][barrel])
 *   spread  = base × [1, 0.85, 0.52][grip]
 *   recoil  = base × (grip === 1 ? 0.8 : 1) × (barrel === 1 ? 0.7 : 1)
 *   capacity= round(base × [1, 1.5, 0.83][mag])
 *   load    = base × [1, 1.18, 0.7][mag]
 *   zoom    = [1.26, 1.52, 4, 8][optic]
 *
 * @param {number} i — weapon index (0-4)
 * @returns {object}
 */
function stats(i) {
  const g = GUNS[i];
  const kit = profile.kit[i] || defaults.kit[i] || [0, 0, 0, 0, 0];
  const optic  = kit[0] || 0;
  const barrel = kit[1] || 0;
  const grip   = kit[2] || 0;
  const mag    = kit[3] || 0;
  const paint  = kit[4] || 0;

  return {
    // Base fields (spread from GUNS[i])
    ...g,

    // Kit selection (raw indices)
    optic:  optic,
    barrel: barrel,
    grip:   grip,
    mag:    mag,
    paint:  paint,

    // ── Computed values ─────────────────────────────────────────────────────

    // Range: long barrel gives +40%
    range: g.range * (barrel === 3 ? 1.4 : 1),

    // Capacity: extended mag ×1.5, quick mag ×0.83
    capacity: Math.round(g.capacity * [1, 1.5, 0.83][mag]),

    // Damage: suppressor ×0.92, long barrel ×1.08
    damage: Math.round(g.damage * [1, 1, 0.92, 1.08][barrel]),

    // Spread: vertical grip ×0.85, laser ×0.52
    spread: g.spread * [1, 0.85, 0.52][grip],

    // Recoil: vertical grip ×0.8, muzzle brake ×0.7
    recoil: g.recoil * (grip === 1 ? 0.8 : 1) * (barrel === 1 ? 0.7 : 1),

    // Reload time: extended mag ×1.18, quick mag ×0.7
    load: g.load * [1, 1.18, 0.7][mag],

    // Zoom: [1.26, 1.52, 4, 8] by optic level
    zoom: [1.26, 1.52, 4, 8][optic],
  };
}

/**
 * Pure version of `stats()` — takes an explicit kit array.
 * Useful for previewing stat changes without mutating `profile.kit`.
 * @param {number} i
 * @param {number[]} kit
 */
function statsFor(i, kit) {
  const g = GUNS[i];
  const [optic = 0, barrel = 0, grip = 0, mag = 0, paint = 0] = kit || [];
  return {
    ...g,
    optic, barrel, grip, mag, paint,
    range:    g.range * (barrel === 3 ? 1.4 : 1),
    capacity: Math.round(g.capacity * [1, 1.5, 0.83][mag]),
    damage:   Math.round(g.damage * [1, 1, 0.92, 1.08][barrel]),
    spread:   g.spread * [1, 0.85, 0.52][grip],
    recoil:   g.recoil * (grip === 1 ? 0.8 : 1) * (barrel === 1 ? 0.7 : 1),
    load:     g.load * [1, 1.18, 0.7][mag],
    zoom:     [1.26, 1.52, 4, 8][optic],
  };
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 12 — SAFE DATA ACCESSORS
// ═════════════════════════════════════════════════════════════════════════════

/** Get a map by id with safe fallback. */
function getMap(id) {
  return MAPS[id] || MAPS[0];
}

/** Get a gun by index with safe fallback. */
function getGun(i) {
  return GUNS[i] || GUNS[0];
}

/** Get a slot by index. */
function getSlot(j) {
  return SLOTS[j] || SLOTS[0];
}

/** Get a medal by id. */
function getMedal(id) {
  for (let i = 0; i < MEDALS.length; i++) {
    if (MEDALS[i][0] === id) return MEDALS[i];
  }
  return null;
}

/** Get a copy of a weapon kit. */
function getKit(i) {
  return (profile.kit[i] || defaults.kit[i] || [0, 0, 0, 0, 0]).slice();
}

/**
 * Get the effect descriptor for a slot option.
 * @param {number} slot  — 0..4 (optic, barrel, grip, mag, paint)
 * @param {number} option — option index within the slot
 */
function slotEffect(slot, option) {
  const s = SLOTS[slot];
  if (!s || !s[4]) return null;
  return s[4][option] || null;
}

/**
 * Get a specific effect value from a slot option.
 * @param {number} slot
 * @param {number} option
 * @param {string} key — e.g. "zoom", "damage", "capacity"
 */
function slotEffectValue(slot, option, key) {
  const e = slotEffect(slot, option);
  return e ? e[key] : undefined;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 13 — PROFILE HELPERS
// ═════════════════════════════════════════════════════════════════════════════

/** Reset the profile to defaults. Persists. */
function resetProfile() {
  profile = JSON.parse(JSON.stringify(defaults));
  save();
}

/** Export the profile as a JSON string. */
function exportProfile() {
  return JSON.stringify(profile, null, 2);
}

/**
 * Import a profile from a JSON string.
 * @param {string} json
 * @returns {boolean} — true on success
 */
function importProfile(json) {
  try {
    const parsed = JSON.parse(json);
    if (!validateProfile(parsed)) return false;
    profile = {
      ...defaults,
      ...parsed,
      settings: { ...defaults.settings, ...parsed.settings },
    };
    save();
    return true;
  } catch (e) {
    console.warn("[data.js] import failed:", e);
    return false;
  }
}

/**
 * Validate that a parsed profile has the right shape.
 * @param {object} p
 * @returns {boolean}
 */
function validateProfile(p) {
  if (!p || typeof p !== "object") return false;
  if (typeof p.xp !== "number") return false;
  if (!Array.isArray(p.medals)) return false;
  if (!p.wins || typeof p.wins !== "object") return false;
  if (!Array.isArray(p.kit)) return false;
  if (p.kit.length !== GUNS.length) return false;
  if (!p.settings || typeof p.settings !== "object") return false;
  return true;
}

/**
 * Migrate a profile from an older version.
 * Currently a no-op — but the hook is here for future schema changes.
 * @param {object} p — loaded profile
 * @param {number} fromVersion
 */
function migrateProfile(p, fromVersion) {
  let out = { ...p };
  if (fromVersion < 2) {
    // v1 → v2: nothing changed structurally; defaults handle backfill.
    out.version = 2;
  }
  return out;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 14 — DEBUG
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Dump a summary of all data for inspection in the console.
 * Usage: `__dataDump()` in DevTools.
 */
window.__dataDump = function () {
  return {
    version:      DATA_CFG.version,
    saveVersion:  SAVE_VERSION,
    maps:         MAPS.map(m => ({ en: m.en, type: m.type, danger: m.danger })),
    guns:         GUNS.map(g => ({ en: g.en, fireMode: g.fireMode })),
    slots:        SLOTS.map(s => s[0]),
    medals:       MEDALS.map(m => ({ id: m[0], rarity: m[4], xp: m[5] })),
    profile: {
      xp:        profile.xp,
      rank:      rankFor(profile.xp),
      kills:     profile.kills,
      head:      profile.head,
      medals:    profile.medals.length,
      wins:      Object.keys(profile.wins).length,
      gun:       profile.gun,
      map:       profile.map,
      canSave:   canSave,
    },
  };
};

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 15 — INTROSPECTION HELPERS (optional, for UI)
// ═════════════════════════════════════════════════════════════════════════════

/** Enumerate all maps with metadata. */
function allMaps() {
  return MAPS.map((m, i) => ({
    id: i,
    title: m.title,
    en: m.en,
    area: m.area,
    type: m.type,
    danger: m.danger,
    parTime: m.parTime,
    completed: !!profile.wins[i],
    best: profile.wins[i] || null,
  }));
}

/** Enumerate all guns with current stats. */
function allGuns() {
  return GUNS.map((g, i) => ({
    id: i,
    stats: stats(i),
    equipped: i === profile.gun,
  }));
}

/** Enumerate all medals with progress. */
function allMedals() {
  return MEDALS.map(m => ({
    id: m[0],
    name: m[1],
    tip: m[2],
    icon: m[3],
    rarity: m[4],
    xp: m[5],
    hidden: m[6],
    category: m[7],
    earned: profile.medals.indexOf(m[0]) >= 0,
  }));
}

/** Compute total XP reward from all earned medals. */
function totalMedalXp() {
  let total = 0;
  for (let i = 0; i < MEDALS.length; i++) {
    if (profile.medals.indexOf(MEDALS[i][0]) >= 0) {
      total += MEDALS[i][5] || 0;
    }
  }
  return total;
}