"use strict";

/* ═══════════════════════════════════════════════════════════════════════════════
 *  EMBER RIDGE — MENU SYSTEM  (fixed / load-safe)
 *  ────────────────────────────────────────────────────────────────────────────
 *  Public API (preserved verbatim):
 *    · Constants  : lines, brand, ui, thumbs
 *    · Helpers    : ico, badge, logo, iconButton, command, headline, switcher
 *    · Screens    : screen, home, mapMenu, medals, armory, options, controls,
 *                   pause, showEnd
 *    · Armory     : renderArmory, destroyShowcase, paintLocked,
 *                   showroom, showCam, spin, tilt, drag, menuFrame, armoryBack
 *    · State      : choice, survival, currentPane, returnTo, prevVol, selectedMod
 *
 *  NOTE — no top-level helper names that collide with common utilities
 *  (lerp, esc, el, on, empty, uid, debounce, throttle, raf, clamp01, mapRange).
 *  All such helpers live inside the functions that need them.
 * ═══════════════════════════════════════════════════════════════════════════════ */

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 1 — CONFIGURATION
// ═════════════════════════════════════════════════════════════════════════════

const UI_CFG = Object.freeze({
  appName:       "EMBER RIDGE",
  subtitle:      "OPERATION / AFTERGLOW",
  version:       "1.0",
  sectorCount:   10,
  medalTotal:    15,
  xpPerRank:     1000,
  paintUnlockMin: 6,
  armory: Object.freeze({
    modelOffset:   -0.5,
    zoomBase:      0.77,
    zoomPerGun:    0.116,
    fovDivisor:    2.95,
    minSide:       0.346,
    spinSens:      0.012,
    tiltLimit:     1.23,
    spinIdleAmp:   0.104,
    spinIdleFreq:  0.56,
    bobAmp:        0.018,
    bobFreq:       1.63,
  }),
});

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 2 — SVG ICON LIBRARY  (extends the original set)
// ═════════════════════════════════════════════════════════════════════════════

const lines = {
  /* ── Navigation ─────────────────────────────────────────────────────────── */
  arrow:        'M20 12H4 M10 5 3 12l7 7',
  chevronRight: 'm9 6 6 6-6 6',
  chevronLeft:  'm15 6-6 6 6 6',
  chevronUp:    'm6 15 6-6 6 6',
  chevronDown:  'm6 9 6 6 6-6',
  home:         'M3 12 12 3l9 9M5 10v11h5v-6h4v6h5V10',
  exit:         'M10 3H3v18h7M8 12h13m-5-6 6 6-6 6',
  restart:      'M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6',
  reset:        'M3 12a9 9 0 1 1 3 7M3 3v6h6',

  /* ── Actions ────────────────────────────────────────────────────────────── */
  play:         'm8 5-6 7 6 7M17 5l-6 7 6 7',
  close:        'M6 6l12 12M18 6 6 18',
  check:        'm4 12 5 5L20 6',
  plus:         'M12 5v14M5 12h14',
  minus:        'M5 12h14',
  search:       'M11 4a7 7 0 1 1-.01 0M21 21l-5.5-5.5',
  filter:       'M3 5h18l-7 9v6l-4-2v-4L3 5Z',
  sort:         'M7 4v16m0 0-3-3m3 3 3-3M17 20V4m0 0-3 3m3-3 3 3',

  /* ── Mission ────────────────────────────────────────────────────────────── */
  target:       'M3 12h5m8 0h5M12 3v5m0 8v5 M12 4a8 8 0 1 1-.01 0M12 11v2',
  scope:        'M12 3a9 9 0 1 1-.01 0M1 12h8m6 0h8M12 1v8m0 6v8M12 12h.01',
  map:          'M2 5l6-3 8 3 6-3v17l-6 3-8-3-6 3z M8 2v17M16 5v17',
  shield:       'M12 2 3 6v5q0 7 9 11 9-4 9-11V6Z M8 11l4-4 4 4m-8 4 4-4 4 4',
  flag:         'M5 22V2m1 1q4-2 8 0t7 0v10q-4 2-7 0t-8 0',
  mount:        'M1 20 9 4l5 9 3-6 6 13H1ZM6 10l3 2 3-2',

  /* ── Weapons ────────────────────────────────────────────────────────────── */
  gun:          'M2 8h4V6h9v2h7v4h-9l2 5-3 1-3-6H7l-2 6H2l2-8H2V8ZM9 6V4h5v2m3 2v4',
  optic:        'M2 8h6l7-1 6-2v14l-6-2-7-1H2zM8 8v8m7-9v10',
  barrel:       'M2 9h6V6h14v12H8v-3H2zM12 9v6m4-6v6',
  grip:         'M3 3h18v5H3zM8 8l-1 13h7l2-13m-8 4h5m-5 4h4',
  mag:          'M5 4l10-2q0 9 5 16l-10 4Q5 15 5 4Zm4 3 3 10m-7-9 10-2',
  paint:        'M12 2 5 12a8 8 0 1 0 14 0L12 2ZM8 15q0 3 4 4',

  /* ── Progression ────────────────────────────────────────────────────────── */
  medal:        'M6 2l6 8 6-8M2 2l6 8M22 2l-6 8M12 9a6.5 6.5 0 1 1-.1 0m-2.9 6.5 2 2 4-4',
  trophy:       'M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4v3a3 3 0 0 0 3 3M17 6h3v3a3 3 0 0 1-3 3M9 16h6M12 16v4M8 20h8',
  star:         'm12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  bolt:         'm14 1-11 13h8l-1 9L21 9h-8z',
  wing:         'M12 21 9 12 1 5l8 2 3-4 3 4 8-2-8 7zM3 12l5 4m13-4-5 4',
  blast:        'M11 1l3 7 8-3-5 7 6 5-9-1-3 7-1-8-8 4 5-8-5-6 7 3z',
  heart:        'M12 21s-8-5-8-11a5 5 0 0 1 8-4 5 5 0 0 1 8 4c0 6-8 11-8 11Z',

  /* ── System ─────────────────────────────────────────────────────────────── */
  settings:     'M9 4l1-2h4l1 2 3 2 2 0 2 4-2 2 2 2-2 4h-2l-3 2-1 2h-4l-1-2-3-2H4l-2-4 2-2-2-2 2-4h2zM12 8a4 4 0 1 1-.01 0',
  sound:        'M3 9h4l5-4v14l-5-4H3z M15 8q4 4 0 8m3-11q7 7 0 14',
  mute:         'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
  full:         'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  keyboard:     'M2 5h20v14H2zM5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M8 15h8',
  lock:         'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
  info:         'M12 2a10 10 0 1 1-.01 0M12 11v6M12 7v.01',
  warning:      'M12 2 1 21h22L12 2ZM12 9v6M12 18v.01',
  clock:        'M12 2a10 10 0 1 1-.01 0M12 6v6l4 2',
  eye:          'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM12 9a3 3 0 1 1-.01 0',
  eyeOff:       'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM3 3l18 18M12 9a3 3 0 0 1 3 3',
  bell:         'M6 8a6 6 0 1 1 12 0v5l2 3H4l2-3V8ZM10 19a2 2 0 0 0 4 0',
  bellOff:      'M6 8a6 6 0 0 1 9-5M6 8v5l-2 3h13M10 19a2 2 0 0 0 4 0M3 3l18 18',
  wifi:         'M2 8a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8 16a5 5 0 0 1 8 0M12 20v.01',
  wifiOff:      'M2 8a15 15 0 0 1 9-4M22 8a15 15 0 0 0-9-4M5 12a10 10 0 0 1 5-3M19 12a10 10 0 0 0-5-3M8 16a5 5 0 0 1 8 0M12 20v.01M3 3l18 18',
  battery:      'M2 7h16v10H2zM20 10v4M6 10v4M10 10v4M14 10v4',
  users:        'M9 11a4 4 0 1 1-.01 0M17 11a3 3 0 1 1-.01 0M3 20v-1a6 6 0 0 1 12 0v1M15 20v-1a4 4 0 0 1 6 0v1',
  user:         'M12 12a4 4 0 1 1-.01 0M4 21v-1a8 8 0 0 1 16 0v1',
  calendar:     'M4 5h16v16H4zM4 9h16M8 3v4M16 3v4',
  list:         'M4 6h16M4 12h16M4 18h16',
  grid:         'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  sun:          'M12 4V2M12 22v-2M4 12H2M22 12h-2M6 6 4.5 4.5M19.5 19.5 18 18M6 18l-1.5 1.5M19.5 4.5 18 6M12 8a4 4 0 1 1-.01 0',
  moon:         'M20 15A8 8 0 0 1 9 4a8 8 0 1 0 11 11Z',
  save:         'M4 3h13l4 4v14H3V3ZM8 3v6h8V3M7 21v-7h10v7',
  folder:       'M3 6a1 1 0 0 1 1-1h5l2 2h8a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6Z',
  file:         'M6 2h9l5 5v15H6V2ZM14 2v6h6',
  copy:         'M9 9h11v11H9zM5 15V4h11',
  edit:         'M4 20h4l11-11-4-4L4 16v4ZM14 5l4 4',
  trash:        'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  link:         'M10 14a4 4 0 0 0 5 0l4-4a4 4 0 0 0-5-5l-1 1M14 10a4 4 0 0 0-5 0l-4 4a4 4 0 0 0 5 5l1-1',
  share:        'M6 12a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM18 6a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM18 14a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM8 13l8-5M8 15l8 4',
  download:     'M12 3v13m0 0-5-5m5 5 5-5M4 21h16',
  upload:       'M12 21V8m0 0-5 5m5-5 5 5M4 3h16',
};

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 3 — MODULE STATE
// ═════════════════════════════════════════════════════════════════════════════

/** Cached brand logo HTML (computed once at module load). */
const brand  = logo();

/** Root UI container. */
const ui     = $("ui");

/** Sector thumbnails. */
const thumbs = Array.from({ length: UI_CFG.sectorCount },
                          (_, i) => "assets/sector" + i + ".jpg");

/** Current selection + navigation state. */
let choice      = profile.map;
let survival    = false;
let currentPane = "home";
let returnTo    = "home";
let prevVol     = 0.58;
let selectedMod = 0;

/** Armory / 3D showcase state. */
let showroom  = null;
let showCam   = null;
let spin      = 0;
let tilt      = 0;
let drag      = null;
let menuFrame = 0;
let armoryBack = "home";

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 4 — SVG HELPERS
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Render an icon as SVG markup.
 * @param {string} name — key in `lines`
 * @param {string} [cls=""] — additional class
 */
function ico(name, cls) {
  if (cls === undefined) cls = "";
  var path = lines[name] || lines.star;
  return '<svg class="' + cls + '" viewBox="0 0 24 24" fill="none" ' +
         'stroke="currentColor" stroke-width="1.85" ' +
         'stroke-linecap="round" stroke-linejoin="round" ' +
         'aria-hidden="true"><path d="' + path + '"/></svg>';
}

/**
 * Render a hexagonal rank badge containing an icon.
 * @param {string} icon — key in `lines`
 */
function badge(icon) {
  var path = lines[icon] || lines.star;
  return '<div class="badge">' +
    '<svg viewBox="0 0 54 54" fill="none" stroke="currentColor">' +
      '<path d="M27 1 50 14v26L27 53 4 40V14Z" stroke-width="2"/>' +
      '<path d="M27 5 46.5 16v22L27 49 7.5 38V16Z" opacity=".55"/>' +
      '<path transform="translate(13 13) scale(1.16)" stroke-width="1.8" ' +
        'd="' + path + '"/>' +
    '</svg></div>';
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 5 — BRAND LOGO
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Generate the distressed "EMBER RIDGE" wordmark as inline SVG.
 * Deterministic — seeded with rng(584) so the distress pattern is stable.
 */
function logo() {
  var glyphs = {
    E: "M0 0H55V19H22V37H49V56H22V77H55V96H0Z",
    M: "M0 0H26L37 40 48 0H74V96H53V40L42 77H32L21 40V96H0Z",
    B: "M0 0H47L60 13V39L52 47 61 56V83L48 96H0Z M22 18V38H35L39 34V22L35 18Z M22 55V78H35L39 74V59L35 55Z",
    R: "M0 0H47L61 14V47L49 59 64 96H40L27 62H22V96H0Z M22 19V43H35L39 39V23L35 19Z",
    I: "M0 0H22V96H0Z",
    D: "M0 0H44L61 17V79L44 96H0Z M22 20V76H34L39 71V25L34 20Z",
    G: "M13 0H47L60 13V30H38V22L35 19H26L22 23V74L25 77H36L39 74V58H30V40H60V83L47 96H13L0 83V13Z",
  };
  var widths = { E: 55, M: 74, B: 61, R: 62, I: 22, D: 61, G: 60 };

  var r = rng(584);
  var x = 0, monogram = "", distress = "";
  var letters = "EMBERRIDGE";

  for (var i = 0; i < letters.length; i++) {
    var k = letters[i];
    if (i === 5) x += 10;
    monogram += '<path fill-rule="evenodd" transform="translate(' + x + ',0)" ' +
                'd="' + glyphs[k] + '" fill="' + (i < 5 ? "#fff9e7" : "#ff752e") + '"/>';
    x += widths[k] + 6;
  }

  for (var j = 0; j < 1180; j++) {
    var px = (r() * x) | 0, py = (r() * 95) | 0;
    distress += "M" + px + " " + py + "l" +
                (1 + r() * 2).toFixed(1) + " -0.5 -1 1.4Z";
  }

  return '<div class="logo"><svg viewBox="0 0 ' + (x + 12) + ' 96" role="img" ' +
    'aria-label="EMBER RIDGE"><g transform="translate(16 0) skewX(-9)">' +
      '<mask id="distressed"><rect fill="white" width="100%" height="100%"/>' +
        '<path d="' + distress + '" fill="#757575"/></mask>' +
      '<g mask="url(#distressed)">' + monogram + '</g>' +
    '</g></svg></div>';
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 6 — SCREEN MANAGER
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Switch the active screen. Matches the original behavior exactly.
 * @param {string} name    — screen identifier (sets body.className & mode)
 * @param {string} markup  — HTML to inject into #ui
 */
function screen(name, markup) {
  currentPane = name;
  if(typeof fieldMusic!=='undefined')queueMicrotask(()=>fieldMusic.tick());
  document.body.className =
    name + (name === "overlay" && run ? " inGame" : "");
  mode = name;
  ui.innerHTML = markup;
  ui.scrollTop = 0;
  ui.scrollLeft = 0;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 7 — REUSABLE UI COMPONENTS
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Icon-only toolbar button.
 * @param {string} name   — icon name
 * @param {string} title  — tooltip / aria-label
 * @param {string} [cmd]  — data-do value (defaults to icon name)
 */
function iconButton(name, title, cmd) {
  if (cmd === undefined) cmd = name;
  return '<button type="button" class="ico" data-do="' + cmd + '" ' +
         'title="' + title + '" aria-label="' + title + '">' +
         ico(name) + '</button>';
}

/**
 * Primary command button for the home menu.
 * @param {string} icon    — icon name
 * @param {string} label   — main label (Persian)
 * @param {string} meta    — right-aligned meta text
 * @param {string} doThis  — data-do value
 * @param {string} [style] — extra classes (e.g. "start")
 */
function command(icon, label, meta, doThis, style) {
  if (style === undefined) style = "";
  return '<button class="action ' + style + '" data-do="' + doThis + '">' +
         ico(icon) + label +
         '<span class="meta en">' + meta + '</span></button>';
}

/**
 * Standard panel header with back button.
 * @param {string} english — eyebrow text
 * @param {string} title   — h1 text
 * @param {string} [action="home"] — data-do for back button
 */
function headline(english, title, action) {
  if (action === undefined) action = "home";
  return '<div class="panelHeader">' +
    '<div class="title"><i></i><div>' +
      '<div class="eyebrow">' + english + '</div>' +
      '<h1>' + title + '</h1>' +
    '</div></div>' +
    '<button class="back" data-do="' + action + '">' + ico("arrow") + 'بازگشت</button>' +
  '</div>';
}

/**
 * Segmented toggle switch.
 * @param {string} kind   — data-do value for each segment
 * @param {string[]} labels
 * @param {number} sel    — selected index
 */
function switcher(kind, labels, sel) {
  var out = '<div class="switch">';
  for (var i = 0; i < labels.length; i++) {
    out += '<button data-do="' + kind + '" data-n="' + i + '" ' +
           'class="' + (sel === i ? "on" : "") + '">' + labels[i] + '</button>';
  }
  out += '</div>';
  return out;
}

/**
 * Slider row used in the options screen.
 * @param {string} key — settings key
 * @param {string} label
 * @param {number} min
 * @param {number} max
 */
function sliderRow(key, label, min, max) {
  var val = Math.round(100 * cfg[key]);
  return '<div class="field">' +
    '<label for="' + key + '">' + label + '</label>' +
    '<div class="value">' +
      '<input id="' + key + '" data-set="' + key + '" type="range" ' +
        'min="' + min + '" max="' + max + '" value="' + val + '">' +
      '<span class="en" id="' + key + 'Val">' + val + '%</span>' +
    '</div>' +
  '</div>';
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 8 — SCREEN: HOME
// ═════════════════════════════════════════════════════════════════════════════

function home() {
  if (document.pointerLockElement) document.exitPointerLock();
  destroyShowcase();
  unload();

  choice    = profile.map;
  survival  = false;
  returnTo  = "home";

  var xp       = profile.xp;
  var wins     = Object.keys(profile.wins).length;
  var rank     = Math.floor(xp / UI_CFG.xpPerRank) + 1;
  var xpInRank = xp % UI_CFG.xpPerRank;
  var xpPct    = (xpInRank / UI_CFG.xpPerRank) * 100;
  var startLbl = wins ? "ادامهٔ عملیات" : "شروع عملیات";
  var audioIco = cfg.volume ? "sound" : "mute";
  var saveFlag = canSave ? "" : " · SESSION ONLY";

  screen("home", '<main class="lobby">' +
    '<div class="top">' +
      '<div class="rank">' +
        badge("wing") +
        '<div>' +
          '<div class="ranklabel en">' +
            '<b>RANGER &nbsp; ' + num(rank) + '</b>' +
            '<span>' + xpInRank + ' / ' + UI_CFG.xpPerRank + ' XP</span>' +
          '</div>' +
          '<div class="xp"><i style="width:' + xpPct + '%"></i></div>' +
        '</div>' +
      '</div>' +
      '<div class="tools">' +
        iconButton(audioIco, "قطع یا وصل صدا", "audio") +
        iconButton("full", "تمام‌صفحه") +
        iconButton("settings", "تنظیمات") +
      '</div>' +
    '</div>' +

    '<div class="lobbyMain">' +
      brand +
      '<div class="byline">' +
        '<span class="slashes"></span>' +
        '<span class="en">' + UI_CFG.subtitle + '</span>' +
        '<i></i>' +
      '</div>' +

      '<nav class="commands" aria-label="منوی بازی">' +
        command("target", startLbl, ico("play"), "start", "start") +
        command("map",    "انتخاب نقشه",  String(UI_CFG.sectorCount), "maps") +
        command("shield", "حالت بقا",      "∞", "arena") +
        command("gun",    "اسلحه‌خانه",    GUNS[profile.gun].en, "armory") +
        command("medal",  "مدال‌ها",
                num(profile.medals.length) + " / " + UI_CFG.medalTotal,
                "medals") +
      '</nav>' +
    '</div>' +

    '<footer>' +
      '<div class="status en">' +
        '<i></i>OFFLINE <span>/</span> V ' + UI_CFG.version + saveFlag +
      '</div>' +
      '<button data-do="help">' + ico("keyboard") + ' راهنمای کنترل‌ها</button>' +
    '</footer>' +
  '</main>');
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 9 — SCREEN: MAP SELECTION
// ═════════════════════════════════════════════════════════════════════════════

function mapMenu() {
  var scrollTop = ui.scrollTop;
  destroyShowcase();

  var m       = MAPS[choice];
  var record  = profile.wins[choice];
  var winsAll = Object.keys(profile.wins).length;

  var bestText = survival
    ? "رکورد این منطقه &nbsp; " + fa(profile.best[choice] || 0) + " موج"
    : "مأموریت‌های انجام‌شده &nbsp; " + fa(winsAll) + " از " + fa(UI_CFG.sectorCount);

  var briefText = survival
    ? "در برابر موج‌های پیاپی دوام بیاور. هر پنج موج یک نگهبان می‌رسد. " +
      "بین موج‌ها زره و نارنجک‌ها بازیابی می‌شوند."
    : m.story;

  var recordText = !survival && record
    ? "بهترین زمان &nbsp; " + clock(record.time) + " &nbsp; • &nbsp; " +
      "امتیاز " + fa(record.score) + " &nbsp; | &nbsp; "
    : "";

  var taskText = survival
    ? "با E بین موج‌ها انتظار را رد کن."
    : m.task;

  var sectorsHTML = "";
  for (var i = 0; i < MAPS.length; i++) {
    var a = MAPS[i];
    sectorsHTML +=
      '<button data-do="sector" data-n="' + i + '" ' +
        'class="sector ' + (i === choice ? "active" : "") + '" ' +
        'aria-pressed="' + (i === choice) + '">' +
        '<img src="' + thumbs[i] + '" alt="" loading="lazy">' +
        '<span class="number">' + num(i + 1) + '</span>' +
        (profile.wins[i] ? ico("check") : "") +
        '<div>' +
          '<div class="loc">' + a.title + '</div>' +
          '<div class="tag">' + a.en + '</div>' +
        '</div>' +
      '</button>';
  }

  screen("maps", '<main class="panel">' +
    headline("Field operations &nbsp; / &nbsp; " + UI_CFG.sectorCount + " sectors",
             "انتخاب منطقه") +

    '<div class="spread tabrow">' +
      '<div class="tabs">' +
        '<button class="' + (!survival ? "on" : "") + '" data-do="story">' +
          ico("flag") + ' عملیات داستانی' +
        '</button>' +
        '<button class="' + (survival ? "on" : "") + '" data-do="arena">' +
          ico("shield") + ' بقا' +
        '</button>' +
      '</div>' +
      '<span class="muted">' + bestText + '</span>' +
    '</div>' +

    '<div class="sectors">' + sectorsHTML + '</div>' +

    '<section class="brief">' +
      '<div class="info">' +
        '<h2>' +
          '<em>' + fa(num(choice + 1)) + '</em> &nbsp; ' + m.title +
          ' <small class="muted"> / ' + m.area + '</small>' +
        '</h2>' +
        '<p>' + briefText + '</p>' +
        '<div class="sub">' + recordText + taskText + '</div>' +
      '</div>' +
      '<div class="ordered">' +
        switcher("level", ["آسان", "معمولی", "سخت"], cfg.level) +
        '<div class="flex">' +
          '<button data-do="armory" class="secondary">' +
            ico("gun") + GUNS[profile.gun].en +
          '</button>' +
          '<button class="primary" data-do="deploy">' +
            (survival ? "شروع بقا" : "ورود به عملیات") + ico("play") +
          '</button>' +
        '</div>' +
      '</div>' +
    '</section>' +
  '</main>');

  ui.scrollTop = scrollTop;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 10 — SCREEN: MEDALS
// ═════════════════════════════════════════════════════════════════════════════

function medals() {
  var wins = Object.keys(profile.wins).length;

  var stats = [
    [profile.kills, "شکار"],
    [profile.head,  "هدشات"],
    [wins,          "منطقهٔ پاک‌سازی‌شده"],
    [profile.xp,    "امتیاز تجربه"],
  ];

  var statsHTML = "";
  for (var i = 0; i < stats.length; i++) {
    statsHTML += '<div><strong>' + fa(stats[i][0]) + '</strong>' + stats[i][1] + '</div>';
  }

  var medalsHTML = "";
  for (var j = 0; j < MEDALS.length; j++) {
    var med = MEDALS[j];
    var id = med[0], name = med[1], tip = med[2], icon = med[3];
    var done = profile.medals.indexOf(id) >= 0;
    medalsHTML +=
      '<div class="medal cut ' + (done ? "won" : "") + '">' +
        ico(done ? "check" : "lock", "lock") +
        badge(icon) +
        '<b>' + name + '</b><small>' + tip + '</small>' +
      '</div>';
  }

  screen("medals", '<main class="panel">' +
    headline("Service record &nbsp; / &nbsp; " +
             num(profile.medals.length) + " of " + UI_CFG.medalTotal,
             "ویترین مدال‌ها") +
    '<div class="recordRow">' + statsHTML + '</div>' +
    '<div class="medals">' + medalsHTML + '</div>' +
  '</main>');
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 11 — ARMORY / 3D WEAPON SHOWCASE
// ═════════════════════════════════════════════════════════════════════════════

/** Tear down the 3D showcase scene (safe to call when none exists). */
function destroyShowcase() {
  if (!showroom) return;
  disposeGroup(showroom);
  showroom = null;
  drag = null;
  if (typeof renderer !== "undefined" && renderer) {
    renderer.setViewport(0, 0, innerWidth, innerHeight);
  }
}

/** Check whether a paint slot is currently locked. */
function paintLocked(i) {
  return (i === 2 && !Object.keys(profile.wins).length) ||
         (i === 3 && profile.medals.length < UI_CFG.paintUnlockMin);
}

/**
 * Render the armory screen and (re)build the 3D showcase.
 * @param {boolean} [allow=true]
 */
function armory(allow) {
  if (allow === undefined) allow = true;
  if (!createRenderer()) return;
  destroyShowcase();

  showroom = new T.Scene();
  showCam  = new T.PerspectiveCamera(28, 1, 0.031, 30);
  showCam.position.set(-2.87, 0.74, 0.19);
  showCam.lookAt(0, 0, 0);

  var model = weaponModel(profile.gun, false);
  var mount = group(showroom);
  mount.add(model.root);
  model.root.position.z = UI_CFG.armory.modelOffset * (model.muzzle + 0.43);
  showroom.userData.rig = mount;

  showroom.add(new T.HemisphereLight(0xfff8ec, 0xb6d8ff, 1.67));
  var lights = [
    [-2, 4, 0,    0xffe6ca],
    [ 3, 0.7, 1,  0x68eaff],
    [-1, 0, -3,   0xffb678],
  ];
  for (var li = 0; li < lights.length; li++) {
    var L = lights[li];
    var dl = new T.DirectionalLight(L[3], 1.8);
    dl.position.set(L[0], L[1], L[2]);
    showroom.add(dl);
  }

  var w         = model.w;
  var kit       = profile.kit[profile.gun];
  var scrollTop = ui.scrollTop;

  // ── Weapon tabs ───────────────────────────────────────────────────────────
  var tabsHTML = "";
  for (var ti = 0; ti < GUNS.length; ti++) {
    var g = GUNS[ti];
    tabsHTML +=
      '<button data-do="gun" data-n="' + ti + '" ' +
        'class="' + (ti === profile.gun ? "on" : "") + '" ' +
        'aria-pressed="' + (ti === profile.gun) + '">' +
        '<span class="en">' + g.en + '</span><small>' + g.fa + '</small>' +
      '</button>';
  }

  // ── Mods ──────────────────────────────────────────────────────────────────
  var modsHTML = "";
  for (var ji = 0; ji < SLOTS.length; ji++) {
    var slot = SLOTS[ji];
    var slotName = slot[0], key = slot[1], items = slot[2], descs = slot[3];
    var sw = "";
    for (var ii = 0; ii < items.length; ii++) {
      sw +=
        '<button data-do="mod" data-n="' + ii + '" data-slot="' + ji + '" ' +
          'title="' + descs[ii] + '" ' +
          'class="' + (ii === kit[ji] ? "on" : "") + '" ' +
          'aria-pressed="' + (ii === kit[ji]) + '">' +
          (ji === 4 && paintLocked(ii) ? ico("lock") : "") + items[ii] +
        '</button>';
    }
    modsHTML +=
      '<div class="part" data-slot="' + ji + '">' +
        '<div class="spread">' +
          '<b class="flex">' + ico(key) + ' ' + slotName + '</b>' +
          '<span class="tag">' + key.toUpperCase() + '</span>' +
        '</div>' +
        '<div class="switch">' + sw + '</div>' +
      '</div>';
  }

  // ── Stat readouts ─────────────────────────────────────────────────────────
  var readouts = "";
  var specs = [
    ["آسیب",  w.damage * (w.pellets || 1), 180],
    ["خشاب",  w.capacity,                  60],
    ["تعویض", w.load.toFixed(2) + "s",     3.3],
    ["برد",   Math.round(w.range) + "m",  120],
  ];
  for (var ri = 0; ri < specs.length; ri++) {
    var sp = specs[ri];
    var pct = Math.min(100, 100 * parseFloat(sp[1]) / sp[2]);
    readouts +=
      '<div>' +
        '<div class="spread">' + sp[0] + '<b class="en">' + sp[1] + '</b></div>' +
        '<div class="xp"><i style="width:' + pct + '%"></i></div>' +
      '</div>';
  }

  screen("armory", '<main class="panel">' +
    headline("Loadout &nbsp; / &nbsp; 0" + (profile.gun + 1),
             "اسلحه‌خانه", "armback") +

    '<div class="weaponTabs">' + tabsHTML + '</div>' +

    '<div class="workarea">' +
      '<div class="mods">' +
        modsHTML +
        '<div class="modDesc" id="modDesc">' +
          SLOTS[selectedMod][3][kit[selectedMod]] +
        '</div>' +
      '</div>' +

      '<div class="rotateArea">' +
        '<div class="spread">' +
          '<div>' +
            '<div class="eyebrow">' + w.class + '</div>' +
            '<div class="en name">' + w.en + '</div>' +
          '</div>' +
          '<span class="muted" dir="rtl">' +
            'سلاح شروع بازی &nbsp; ' +
            '<b class="mint" style="display:inline-block;vertical-align:middle">' +
              ico("check") +
            '</b>' +
          '</span>' +
        '</div>' +

        '<div class="rotate" id="rotate" role="application" ' +
          'aria-label="برای چرخاندن سلاح، ماوس را بکش">' +
          'برای چرخاندن سلاح، ماوس را بکش</div>' +

        '<div class="readouts">' + readouts + '</div>' +
      '</div>' +
    '</div>' +

    '<div class="spread">' +
      '<button class="secondary" data-do="resetgun">بازنشانی سلاح</button>' +
      '<button class="primary" data-do="armback">تأیید چیدمان ' + ico("check") + '</button>' +
    '</div>' +
  '</main>');

  ui.scrollTop = scrollTop;

  // Pointer-driven rotation of the weapon showcase.
  var rot = document.getElementById("rotate");
  if (rot) {
    rot.onpointerdown = function (e) {
      drag = [e.clientX, e.clientY];
      try { rot.setPointerCapture(e.pointerId); } catch (_) {}
    };
    rot.onpointermove = function (e) {
      if (!drag) return;
      var sens = UI_CFG.armory.spinSens;
      spin += (e.clientX - drag[0]) * sens;
      tilt  = clamp(
        tilt + (e.clientY - drag[1]) * sens,
        -UI_CFG.armory.tiltLimit,
         UI_CFG.armory.tiltLimit
      );
      drag = [e.clientX, e.clientY];
    };
    rot.onlostpointercapture = rot.onpointerup = function () { drag = null; };
  }

  renderArmory(performance.now() / 1000, 0);
}

/**
 * Per-frame render of the 3D weapon showcase.
 * @param {number} t  — elapsed seconds
 * @param {number} dt — delta seconds
 */
function renderArmory(t, dt) {
  if (!showroom) return;
  var rotEl = document.getElementById("rotate");
  if (!rotEl) return;

  var b      = rotEl.getBoundingClientRect();
  var width  = b.width;
  var height = b.height;
  if (!width || !height) return;

  var rig = showroom.userData.rig;
  var A   = UI_CFG.armory;

  rig.rotation.y = spin + Math.sin(t * A.spinIdleFreq) * A.spinIdleAmp;
  rig.rotation.z = tilt;
  rig.position.y = Math.sin(t * A.bobFreq) * A.bobAmp;

  var aspect = width / height;
  var zoom   = A.zoomBase + (profile.gun === 3 ? A.zoomPerGun : 0);
  var half   = Math.max(A.minSide, zoom / aspect);
  showCam.aspect = aspect;
  showCam.fov    = 2 * Math.atan(half / A.fovDivisor) * 180 / Math.PI;
  showCam.updateProjectionMatrix();

  renderer.setViewport(b.left, innerHeight - b.bottom, width, height);
  renderer.clear();
  renderer.render(showroom, showCam);
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 12 — SCREEN: OPTIONS
// ═════════════════════════════════════════════════════════════════════════════

function options() {
  var note = canSave
    ? "تنظیمات و پیشرفت در همین مرورگر ذخیره می‌شوند."
    : "ذخیرهٔ محلی این مرورگر در دسترس نیست. پیشرفت تا بستن بازی می‌ماند.";

  screen("overlay", '<div class="dialog"><div class="paper">' +
    headline("System &nbsp; / &nbsp; preferences", "تنظیمات", "return") +

    sliderRow("sens",   "حساسیت ماوس",   20, 240) +
    sliderRow("volume", "صدای اصلی",      0, 100) +
    sliderRow("music",  "موسیقی",          0, 100) +
    sliderRow("shake",  "لرزش دوربین",     0, 100) +

    '<div class="field">' +
      '<b>کیفیت تصویر</b>' +
      switcher("quality", ["سبک", "متعادل", "بالا"], cfg.quality) +
    '</div>' +

    '<div class="field">' +
      '<b>نشانه‌گیری</b>' +
      switcher("toggleaim", ["نگه‌داشتن", "کلیکی"], +cfg.aim) +
    '</div>' +

    '<div class="field">' +
      '<b>درجهٔ سختی</b>' +
      switcher("level", ["آسان", "معمولی", "سخت"], cfg.level) +
    '</div>' +

    '<p class="note">' + note + '</p>' +
  '</div></div>');
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 13 — SCREEN: CONTROLS
// ═════════════════════════════════════════════════════════════════════════════

function controls() {
  var rows = [
    ["W A S D",         "حرکت"],
    ["Mouse",           "چرخش و نگاه"],
    ["LMB",             "شلیک"],
    ["RMB",             "نشانه‌گیری"],
    ["1 2 3 4 5",       "انتخاب سلاح"],
    ["R",               "تعویض خشاب"],
    ["Shift",           "دویدن / حبس نفس"],
    ["Space",           "پرش"],
    ["C",               "نشستن / سر خوردن در دو"],
    ["G",               "پرتاب نارنجک"],
    ["F",               "اسکن دشمن‌ها"],
    ["V",               "بررسی سلاح"],
    ["E",               "برداشتن هسته / خروج"],
    ["Esc P",           "توقف بازی"],
    ["↑ ← ↓ →",         "چرخش با صفحه‌کلید"],
    ["Enter",           "شلیک با صفحه‌کلید"],
    ["M",               "پلیر موسیقی شخصی"],
    ["Q",               "تمرکز و کند کردن زمان"],
    ["Z",               "تغییر وضعیت زوم"],
  ];

  var rowsHTML = "";
  for (var i = 0; i < rows.length; i++) {
    var keys = rows[i][0], label = rows[i][1];
    var parts = keys.split(" ");
    var kbds = "";
    for (var j = 0; j < parts.length; j++) {
      kbds += '<kbd>' + parts[j] + '</kbd>';
    }
    rowsHTML += '<div class="keyrow"><span>' + label + '</span><div>' + kbds + '</div></div>';
  }

  screen("overlay", '<div class="dialog"><div class="paper">' +
    headline("Field manual &nbsp; / &nbsp; keyboard and mouse",
             "کنترل‌ها", "return") +
    '<div class="keylist">' + rowsHTML + '</div>' +
    '<p class="note">' +
      'کلیک چپ برای شلیک و کلیک راست برای زوم است. با چرخ ماوس هم می‌توانی ' +
      'سلاح عوض کنی. بسته‌های سبز سلامت و مهمات می‌دهند. بعد از انجام هدف، ' +
      'داخل حلقهٔ فیروزه‌ای E را بزن.' +
    '</p>' +
  '</div></div>');
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 14 — SCREEN: PAUSE
// ═════════════════════════════════════════════════════════════════════════════

function pause() {
  if (!run || run.ending) return;
  clearInput();
  returnTo = "pause";

  var status = run.arena
    ? "موج " + fa(run.wave)
    : run.exit
      ? "به نقطهٔ خروج برس"
      : run.m.task;

  screen("pause", '<div class="dialog"><div class="paper pauseBox">' +
    '<div class="eyebrow">Mission &nbsp; / &nbsp; Paused</div>' +
    '<h1>توقف بازی</h1>' +
    '<p class="muted">' + run.m.title + ' &nbsp; | &nbsp; ' + status + '</p>' +

    '<div class="ordered">' +
      '<button class="primary" data-do="resume">بازگشت به بازی ' + ico("play") + '</button>' +
      '<button class="secondary" data-do="music">پلیر موسیقی &nbsp; ♫</button>' +
      '<button class="secondary" data-do="retry">شروع دوباره ' + ico("restart") + '</button>' +
      '<div class="spread">' +
        '<button class="secondary" style="flex:1" data-do="settings">تنظیمات</button>' +
        '<button class="secondary" style="flex:1" data-do="help">کنترل‌ها</button>' +
      '</div>' +
      '<button class="secondary" data-do="home">منوی اصلی ' + ico("exit") + '</button>' +
    '</div>' +
  '</div></div>');

  if (document.pointerLockElement) document.exitPointerLock();
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 15 — SCREEN: MISSION END
// ═════════════════════════════════════════════════════════════════════════════

function showEnd() {
  var win          = run.success;
  var finalMission = run.id === 9;
  var allComplete  = Object.keys(profile.wins).length === UI_CFG.sectorCount;

  var comment = win
    ? finalMission
      ? "شبکه خاموش شد. این بار از رادیوی کمپ صدای نجات‌یافته‌ها می‌آید."
      : "منطقه امن شد. گروه شناسایی مسیر بعدی را فرستاد."
    : run.arena
      ? "موج‌های کامل‌شده &nbsp; " + fa(run.wave - 1) + " &nbsp; | &nbsp; " +
        "رکورد &nbsp; " + fa(profile.best[run.id] || 0)
      : "از پوشش استفاده کن. چند ثانیه دور از آتش، زرهت را برمی‌گرداند.";

  var heading = win
    ? (allComplete ? "هر ده منطقه آزاد شدند" : "مأموریت با موفقیت تمام شد")
    : run.arena
      ? "پایان مقاومت"
      : "ارتباط با تیم قطع شد";

  var rows = [
    ["شکار",  run.kills],
    ["هدشات", run.heads],
    ["زمان",  clock(run.elapsed)],
    ["امتیاز", run.score],
  ];
  var readouts = "";
  for (var i = 0; i < rows.length; i++) {
    readouts +=
      '<div>' + rows[i][0] +
        '<div class="en mint"><strong>' + rows[i][1] + '</strong></div>' +
      '</div>';
  }

  var awardsHTML = "";
  for (var j = 0; j < run.medals.length; j++) {
    var md = run.medals[j];
    awardsHTML += '<span>' + ico(md[3]) + md[1] + '</span>';
  }

  var nextBtn = win && !finalMission
    ? '<button class="primary" data-do="next">عملیات بعدی ' + ico("play") + '</button>'
    : "";

  var retryCls = win ? "secondary" : "primary";

  screen("end", '<div class="dialog"><section class="paper result">' +
    '<div class="eyebrow">' +
      run.m.en + ' &nbsp; / &nbsp; ' + (win ? "Extracted" : "Signal lost") +
    '</div>' +
    '<h1>' + heading + '</h1>' +
    '<p class="muted">' + comment + '</p>' +

    '<div class="readouts">' + readouts + '</div>' +
    '<div class="awards">' + awardsHTML + '</div>' +

    '<div class="row">' +
      nextBtn +
      '<button class="' + retryCls + '" data-do="retry">' +
        'تلاش دوباره ' + ico("restart") +
      '</button>' +
      '<button class="secondary" data-do="endmaps">نقشه‌ها</button>' +
      '<button class="secondary" data-do="home">منوی اصلی</button>' +
    '</div>' +
  '</section></div>');

  if (document.pointerLockElement) document.exitPointerLock();
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 16 — BOOT
// ═════════════════════════════════════════════════════════════════════════════

// Lightweight introspection helper (safe: namespaced under window).
window.__menuDebug = function () {
  return {
    pane: currentPane,
    choice: choice,
    survival: survival,
    returnTo: returnTo,
    selectedMod: selectedMod,
    armoryActive: !!showroom,
  };
};