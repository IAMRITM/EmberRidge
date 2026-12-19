"use strict";

/* ══════════════════════════════════════════════════════════════════════════════
 *  EMBER RIDGE — GAME ENGINE CORE
 *  ══════════════════════════════════════════════════════════════════════════════
 *
 *  This module owns the entire runtime: renderer setup, world loading,
 *  player controls, enemy AI, weapons, projectiles, effects and the main loop.
 *
 *  ─── PUBLIC API (preserved verbatim) ────────────────────────────────────────
 *
 *  Globals:
 *    mode, world, cam, renderer, view, viewCam, run, P, held, gun,
 *    mouseL, mouseR, keys, mouseX, mouseY, simTime, lastTick, viewSizer,
 *    visibleGun, aimSwitch, uiDirty, flashMat
 *
 *  Functions:
 *    createRenderer, resizeAll, clearInput, unload, beginMap,
 *    equip, changeGun, recharge, scan, focusMode, grenade,
 *    place, spawn, randomEnemy, setupObjective, waveStart,
 *    say, award, advance, refill, finish, objectiveTick,
 *    line, burst, explode, damageProp, damageEnemy, hurt,
 *    projectile, bulletHit, shoot, shotTick,
 *    enemyTick, playerTick, updateCamera, animateGun,
 *    effectsTick, simulate, renderPlay, frame
 *
 *  ─── EXTERNAL DEPENDENCIES (assumed global, untouched) ─────────────────────
 *
 *  Three.js & math:
 *    T, V, PI, TAU, HALF, clamp, lerp, ease, rng
 *
 *  Game data:
 *    cfg, profile, GUNS, MAPS, MEDALS, stats
 *
 *  World helpers (from world.js / shared):
 *    buildWorld, weaponModel, enemyModel, deviceModel, dropship,
 *    disposeGroup, group, mesh, box, cyl, sph, stone, diamond, quad,
 *    geom, owned, halo, shadow, visible, clearAt, walk, surface,
 *    navigation, inverted, rayWall, rayBox, colMat
 *
 *  Audio & UI:
 *    sound (with .fire(gun, i) and .cue(name, vol, pan)),
 *    showEnd, save, canSave, $, fa, num, clock
 *
 *  ══════════════════════════════════════════════════════════════════════════════ */

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 1 — GLOBAL STATE
// ═════════════════════════════════════════════════════════════════════════════

/** Current game mode. Values: 'menu', 'play', 'pause', 'armory', 'end', etc. */
let mode = "menu";

/** Current world instance (from buildWorld). */
let world = null;

/** Main camera — first-person view. */
let cam = null;

/** Three.js renderer. */
let renderer = null;

/** View-model scene (holds the weapon in the player's hands). */
let view = null;

/** View-model camera (renders the weapon separately from the world). */
let viewCam = null;

/** Current run state. null when not in a mission. */
let run = null;

/** Player state object. Created in beginMap. */
let P = null;

/** Currently held weapon model (from weaponModel). */
let held = null;

/** Current weapon stats object (gun = held.w). */
let gun = null;

/** Left mouse button state. */
let mouseL = false;

/** Right mouse button state. */
let mouseR = false;

/** Keyboard state map (e.code → boolean). */
let keys = {};

/** Horizontal aim delta (decays each frame for weapon sway). */
let mouseX = 0;

/** Vertical aim delta (decays each frame for weapon sway). */
let mouseY = 0;

/** Simulation time accumulator. */
let simTime = 0;

/** Last RAF timestamp (ms). */
let lastTick = 0;

/** HUD canvas device-pixel scale factor. */
let viewSizer = 1;

/** Whether the held weapon is currently rendered. */
let visibleGun = true;

/** Toggle-aim switch state (for "click to aim" mode). */
let aimSwitch = false;

/** Dirty flag for HUD updates. */
let uiDirty = 0;

/**
 * Shared flash material — swapped onto enemy meshes during their
 * hit-glint animation. Declared at module level so enemyTick can
 * access it without repeated allocation.
 */
const flashMat = new T.MeshBasicMaterial({ color: 0xffd2a7 });

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 2 — SMALL HELPERS & CONSTANTS
// ═════════════════════════════════════════════════════════════════════════════

/** Difficulty multiplier applied to all incoming player damage. */
const levelMult = () => [0.58, 1, 1.42][cfg.level];

/** 2D Euclidean distance (x/z plane only). */
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Build a Vector3 at entity position + optional height offset. */
const targetPos = (e, h = 0) => V(e.x, e.y + h, e.z);

/** The player's eye position (camera anchor). */
const eye = () => V(P.x, P.y + P.eye, P.z);

/** Uniform random in [min, max). */
const rand = (min, max) => min + Math.random() * (max - min);

/**
 * Aim transition speed per optic level. Higher optic = slower aim.
 * Indexed by gun.optic (0..3).
 */
const AIM_SPEEDS = [19, 15, 12, 10];

/**
 * Player timer fields that decrement each frame in playerTick.
 * Centralized so we can't forget to tick one.
 */
const P_TIMERS = [
  "cd", "slideCD", "slide", "scanCD", "scan", "flash",
  "ouch", "hit", "armorWait", "inspect", "grenadeTime",
];

/**
 * Enemy base speeds by type. Scaled by difficulty.
 */
const ENEMY_SPEEDS = {
  boss:  1.52,
  heavy: 1.55,
  air:   2.45,
  rush:  4.05,
  guard: 2.22,
};

/**
 * Enemy preferred combat distance by type.
 */
const ENEMY_TARGETS = {
  rush:  2.8,
  air:   10,
  boss:  8,
  heavy: 6,
  guard: 9,
};

/**
 * Enemy HP by type (scaled by arena wave in spawn).
 */
const ENEMY_HP = {
  boss:   1360,
  heavy:  250,
  sniper: 96,
  rush:   66,
  air:    58,
  guard:  88,
};

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 3 — RENDERER SETUP
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Lazily create the Three.js renderer, cameras, and view scene.
 * Idempotent — safe to call multiple times.
 * @returns {boolean} true on success, false if WebGL is unavailable
 */
function createRenderer() {
  if (renderer) return true;
  try {
    renderer = new T.WebGLRenderer({
      canvas: $("game"),
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setClearColor(0, 0);
    renderer.autoClear = false;
    renderer.shadowMap.type = T.PCFSoftShadowMap;

    // World camera
    cam = new T.PerspectiveCamera(73, innerWidth / innerHeight, 0.055, 242);
    cam.rotation.order = "YXZ";

    // View-model camera + scene (rendered on top of the world)
    viewCam = new T.PerspectiveCamera(61, innerWidth / innerHeight, 0.019, 6);
    view = new T.Scene();
    view.add(new T.HemisphereLight(0xfff6e5, 0xaac6ff, 1.87));

    const beam = new T.DirectionalLight(0xffebce, 2.1);
    beam.position.set(-2, 2, -1);
    view.add(beam);
    view.userData.beam=beam;

    const edge = new T.DirectionalLight(0xbdeaff, 1.2);
    edge.position.set(-2, 0.1, 2.5);
    view.add(edge);
    view.userData.edge=edge;

    resizeAll();
    return true;
  } catch (e) {
    console.error(e);
    alert(
      "برای اجرای بازی پشتیبانی WebGL لازم است. " +
      "شتاب گرافیکی مرورگر را فعال کن و دوباره وارد شو."
    );
    return false;
  }
}

/**
 * Recompute all size-dependent settings: device pixel ratio,
 * renderer size, shadow map toggle, camera aspect, and HUD canvas size.
 */
function resizeAll() {
  const w = innerWidth;
  const h = innerHeight;

  if (renderer) {
    // Adaptive DPR: clamp to quality tier and to a per-tier pixel budget.
    const res = Math.min(
      devicePixelRatio,
      [0.72, 1, 1.55][cfg.quality],
      Math.sqrt([940000, 1960000, 3580000][cfg.quality] / (w * h))
    );
    renderer.setPixelRatio(res);
    renderer.setSize(w, h, false);
    renderer.shadowMap.enabled = cfg.quality > 0;

    if (world) world.sun.shadow.needsUpdate = true;

    cam.aspect = viewCam.aspect = w / h;
    viewCam.fov = cam.aspect < 1.38 ? 72 : 61;
    viewCam.updateProjectionMatrix();
    cam.updateProjectionMatrix();
  }

  // HUD canvas resolution.
  const el = $("hud");
  viewSizer = Math.min(1.7, devicePixelRatio);
  el.width = w * viewSizer;
  el.height = h * viewSizer;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 4 — INPUT MANAGEMENT
// ═════════════════════════════════════════════════════════════════════════════

/** Reset all input state to a clean idle condition. */
function clearInput() {
  keys = {};
  mouseL = mouseR = aimSwitch = false;
  mouseX = mouseY = 0;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 5 — LIFECYCLE
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Dispose the current world and any held weapon. Resets `run`.
 * Safe to call at any time.
 */
function unload() {
  if (world) {
    disposeGroup(world.scene);
    world = null;
  }
  if (held) {
    disposeGroup(held.root);
    held = null;
  }
  run = null;
  clearInput();
  if (renderer) renderer.renderLists.dispose();
}

/**
 * Start a new mission on the given map id.
 * @param {number} id       — MAPS index
 * @param {boolean} [arena] — if true, start survival/arena mode
 * @returns {boolean} true if the mission started
 */
function beginMap(id, arena = false) {
  if (!createRenderer()) return false;
  unload();

  world = buildWorld(id);
  // Match the existing view-model lights to this sector without moving the camera.
  view.userData.beam.color.set(0xffebce).lerp(world.sun.color,.67);
  view.userData.edge.color.set(0xbdeaff).lerp(new T.Color(world.m.accent),.36);
  view.userData.beam.intensity=NIGHT_LEVELS.has(id)?1.46:2.1;
  const { m, D } = world;

  // ── Player state ──────────────────────────────────────────────────────────
  P = {
    // Position & velocity
    x: 0, z: D - 4, y: 0,
    dx: 0, dz: 0, dy: 0,

    // Camera
    eye: 1.67, yaw: 0, pitch: 0,

    // Health
    hp: 100, armor: 50, armorWait: 0,

    // Movement
    ground: true, crouch: 0, sprint: 0, slide: 0, slideCD: 0,
    bob: 0, feet: 0, walk: 0, land: 0,

    // Abilities
    focus: 0, energy: 0,

    // Weapon
    aim: 0, kick: 0, kickX: 0, kickCam: 0, bloom: 0,
    shake: 0, flash: 0, hit: 0, ouch: 0,
    warn: 0, charge: 0, reload: 0, inspect: 0,
    swap: 0.54, switchTo: -1, index: profile.gun,

    // Ammo
    mags: GUNS.map((g, i) => stats(i).capacity),
    res:  GUNS.map((g, i) => stats(i).capacity * 5),
    grenades: 3, grenadeTime: 0,

    // Tools
    scan: 0, scanCD: 0, cd: 0, breath: 4, steady: false,
  };

  // ── Run state ─────────────────────────────────────────────────────────────
  run = {
    id, m, arena, lowLevel: cfg.level,
    enemies: [], stuff: [], shots: [], debris: [], sparks: [],
    traces: [], pop: [], chips: [], feeds: [], medals: [],
    toasts: [], chain: [], threats: [],

    elapsed: 0, t: 0,
    nav: navigation(),
    wave: 0, wait: -1, progress: 0,
    kills: 0, heads: 0, score: 0, ammoUsed: 0, hits: 0, damage: 0,
    slomo: 0, ending: false, exit: false,
    openTime: 1.4, nextSpawn: 5, zone: false,

    radio: arena
      ? "گشت‌ها موج‌به‌موج می‌رسند. بین موج‌ها مهمات می‌گیری."
      : m.radio,
    radioT: 7,
    bar: 0, hint: "", msg: "", msgTime: 0, streak: 0,
  };

  // Dropship for extraction / intro flyby.
  run.ship = dropship(world.scene);
  run.ship.fly(0, null, 0);

  // Pre-placed props (barrels, etc.) from the world builder.
  for (const a of world.props) place("barrel", a[0], a[1]);

  // Equip starting weapon.
  equip(P.index);
  P.swap = 0.61;

  // Objectives.
  if (arena) waveStart();
  else setupObjective();

  run.nav.sync(P.x, P.z);
  updateCamera(0);
  animateGun(0);
  resizeAll();
  save();
  return true;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 6 — WEAPON MANAGEMENT
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Equip weapon at index `i`. Replaces the held model, resets transient
 * weapon animation state (reload / inspect / flash / bloom).
 * @param {number} i — index into GUNS
 */
function equip(i) {
  if (held) disposeGroup(held.root);
  held = weaponModel(i);
  view.add(held.root);
  gun = held.w;
  P.index = i;
  P.reload = 0;
  P.inspect = 0;
  P.flash = 0;
  P.bloom = 0;
}

/**
 * Begin a weapon swap animation. Deferred equip happens when
 * P.swap crosses 0.24 (mid-animation).
 * @param {number} i — target weapon index
 */
function changeGun(i) {
  if (P.swap > 0 || P.index === i || P.grenadeTime > 0) return;
  P.swap = 0.48;
  P.switchTo = i;
  P.inspect = 0;
  P.reload = 0;
  aimSwitch = false;
  sound.cue("lock", 0.59);
}

/**
 * Start a reload if the mag isn't full, reserve ammo exists,
 * and no other animation is blocking.
 */
function recharge() {
  if (
    P.reload ||
    P.mags[P.index] >= gun.capacity ||
    !P.res[P.index] ||
    P.swap > 0 ||
    P.grenadeTime > 0
  ) return;
  P.reload = gun.load;
  P.inspect = 0;
  aimSwitch = false;
  sound.cue("lock");
}

/**
 * Activate the enemy scan (reveals enemies through walls briefly).
 */
function scan() {
  if (P.scanCD > 0) return;
  P.scan = 5.1;
  P.scanCD = 16;
  sound.cue("scan");
  say("ردیابی فعال شد", 1.25);
}

/**
 * Activate focus / bullet-time mode. Requires a full energy bar.
 */
function focusMode() {
  if (P.focus > 0) return;
  if (P.energy < 100) {
    say("برای شارژ تمرکز دشمن‌ها را بزن", 1.22);
    return;
  }
  P.focus = 4.2;
  P.energy = 0;
  sound.cue("focus");
}

/**
 * Throw a frag grenade. Consumes one grenade and plays the throw animation.
 */
function grenade() {
  if (P.grenades < 1 || P.grenadeTime > 0 || P.swap > 0) return;
  P.grenades--;
  P.grenadeTime = 0.61;
  P.reload = P.inspect = 0;

  const dir = cam.getWorldDirection(V());
  dir.y += 0.23;       // arc upward
  dir.normalize();
  projectile("frag", eye(), dir, 20, 155, 1.48);
  sound.cue("lock", 0.7);
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 7 — WORLD PLACEMENT
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Place an interactive device (barrel, jammer, drop, hold zone, exit, etc.).
 * @param {string} type
 * @param {number} x
 * @param {number} z
 * @param {number} [y=0]
 * @returns {object} the stuff object (also pushed to run.stuff)
 */
function place(type, x, z, y = 0) {
  const model = deviceModel(type);
  const o = {
    ...model,
    type, x, z, y,
    hp: type === "barrel" ? 20 : type === "jam" ? 92 : 1,
    dead: false,
    t: Math.random() * 5,
  };
  world.scene.add(model.root);
  model.root.position.set(x, y, z);
  run.stuff.push(o);
  return o;
}

/**
 * Spawn an enemy of the given type at (x, z).
 * @param {string} type
 * @param {number} x
 * @param {number} z
 * @param {number} [y=0]
 * @param {boolean} [objective=false] — counts toward objective progress
 * @returns {object} the enemy object (also pushed to run.enemies)
 */
function spawn(type, x, z, y = 0, objective = false) {
  const model = enemyModel(type);

  // Convenience flags for the AI.
  const air    = type === "drone";
  const sniper = type === "sniper";
  const boss   = type === "boss";
  const heavy  = type === "heavy";
  const rush   = type === "rush";

  // HP scales with arena wave.
  const baseHp = ENEMY_HP[type] || ENEMY_HP.guard;
  const hp = baseHp *
    (run.arena ? 1 + Math.min(run.wave - 1, 15) * 0.086 : 1);

  // For ground enemies, snap to a valid nav spot.
  if (!air && !sniper) [x, z] = run.nav.spot(x, z);

  const e = {
    ...model,
    x, y, z, type,
    air, sniper, boss, heavy, rush, objective,
    ground: true, dy: 0,
    hp, max: hp,
    fire: rand(0.8, 2.1),
    stun: 0, glint: 0, wind: 0, flash: 0,
    seed: rand(0, 6), age: 0, phase: 0,
    dead: false, seen: false, visibleFor: 0,
    side: Math.random() < 0.5 ? -1 : 1,
    strafe: rand(1, 2.3),
    los: 0,
    // Boss shield only in story mode.
    shield: boss && run.m.type === "boss" && !run.arena,
  };

  if (air) e.y = 4.5;

  const center = V(x, e.y, z);
  world.scene.add(e.root);
  e.root.position.copy(center);
  e.root.rotation.y = Math.atan2(P.x - x, P.z - z);

  // Ground shadow blob.
  e.shadow = shadow(
    world.scene, x, y, z,
    air ? 1.63 : e.size * 1.67,
    air ? 1.43 : e.size * 1.63
  );

  // Boss shield bubble.
  if (e.shield) {
    const q = owned(new T.MeshBasicMaterial({
      color: 0xff7539, transparent: true, opacity: 0.37, wireframe: true,
    }));
    e.bubble = mesh(e.body, sph, q, 0, 1.04, 0, 1, 1.33, 1);
  }

  run.enemies.push(e);
  return e;
}

/**
 * Spawn an enemy at a random valid position, avoiding the player
 * and other enemies. Used for wave fills and patrols.
 * @param {string} [type] — if provided, override the random type selection
 */
function randomEnemy(type) {
  let x = 0, z = 0;

  // 20 attempts to find a clear spot.
  for (let j = 0; j < 20; j++) {
    [x, z] = run.nav.spot(
      rand(-world.R + 2, world.R - 2),
      rand(-world.D + 2, world.D - 2)
    );
    if (
      dist2(P, { x, z }) > 14 &&
      run.enemies.every(q => dist2(q, { x, z }) > 2.8)
    ) break;
  }

  // Pick type if not overridden.
  const pool = ["guard", "guard", "rush", "drone", "guard", "heavy"];
  const range = run.id > 4 || run.wave > 2 ? 6 : 5;
  const defaultType = pool[Math.floor(Math.random() * range)];

  return spawn(type || defaultType, x, z);
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 8 — OBJECTIVES & WAVES
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Build mission-specific objectives based on `run.m.type`.
 */
function setupObjective() {
  const m = run.m;

  // ── Hunt: fixed enemy list ────────────────────────────────────────────────
  if (m.type === "hunt") {
    for (const [t, x, z] of [
      ["guard", -3, 10], ["guard", 7, 8], ["rush", -16, 3],
      ["guard", 13, -6], ["guard", -10, -9], ["drone", -4, -13],
      ["guard", 4, -20],
    ]) spawn(t, x, z, 0, true);
    run.total = m.n;
    return;
  }

  // ── Per-point objectives (snipers, elite, drones, boss, etc.) ─────────────
  for (const [x, z] of m.points) {
    if (m.type === "snipers")     spawn("sniper", x, z, 5.2, true);
    else if (m.type === "elite")  spawn("heavy",  x, z, 0,   true);
    else if (m.type === "drones") spawn("drone",  x, z, 4.7, true);
    else place(m.type === "boss" ? "jam" : m.type, x, z);
  }
  run.total = m.n || m.points.length;

  // Boss spawns separately (tower-guarded jammer is the other objective).
  if (m.type === "boss") {
    run.boss = spawn("boss", 0, -16, 0, true);
    run.total++;
  }

  // Ambient guard count per mission.
  const guardCount = [0, 5, 4, 5, 6, 6, 7, 7, 5, 5][run.id];
  for (let i = 0; i < guardCount; i++) {
    randomEnemy(i === 1 ? "rush" : i === 2 ? "drone" : "guard");
  }
}

/**
 * Begin the next arena wave. Spawns N enemies, with a boss on
 * every 5th wave (as the first enemy).
 */
function waveStart() {
  run.wave++;
  run.wait = -1;
  run.total = Math.min(19, run.wave * 2 + 3);
  run.progress = 0;

  for (let j = 0; j < run.total; j++) {
    const type = (j === 0 && run.wave % 5 === 0) ? "boss" : null;
    const e = randomEnemy(type);
    e.objective = true;
  }

  say("موج " + fa(run.wave), 2.2);
  sound.cue("alarm", 0.48);
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 9 — MESSAGING & PROGRESSION
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Show a transient HUD message.
 * @param {string} s — message text
 * @param {number} [t=2] — duration in seconds
 */
function say(s, t = 2) {
  run.msg = s;
  run.msgTime = t;
}

/**
 * Grant a medal by id. Idempotent — grants only once.
 * Adds 160 XP and schedules a HUD toast.
 * @param {string} id
 */
function award(id) {
  if (profile.medals.includes(id)) return;
  profile.medals.push(id);
  const m = MEDALS.find(v => v[0] === id);
  run.medals.push(m);
  run.toasts.push({ m, t: 2.55 });
  profile.xp += 160;
  save();
}

/**
 * Advance the objective progress counter. Handles arena wave completion,
 * boss shield break, and exit-opening in story mode.
 */
function advance() {
  if (run.exit || run.ending) return;
  run.progress++;

  // Boss shield drops after the first jammer objective completes.
  if (
    run.m.type === "boss" &&
    !run.arena &&
    run.progress === 2
  ) {
    run.boss.shield = false;
    run.boss.bubble.visible = false;
    say("سپر نگهبان فرو ریخت", 3);
    sound.cue("alarm");
  }

  if (run.progress < run.total) return;

  // ── Arena: wave complete ──────────────────────────────────────────────────
  if (run.arena) {
    if (run.wave >= 5) award("wave");
    run.wait = 5;
    refill(60);
    P.grenades = 3;
    P.armor = 50;

    if (!profile.best[run.id] || run.wave > profile.best[run.id]) {
      profile.best[run.id] = run.wave;
    }
    run.score += 250;
    profile.xp += 80;
    save();
    return;
  }

  // ── Story: extraction phase ───────────────────────────────────────────────
  run.exit = true;
  run.slomo = 0.48;
  const site=chooseExtractionSite();
  run.evac = { at: run.t, ...site };
  place("exit",site.x,site.z);
  run.radio = "مسیر امن باز شد. به حلقهٔ فیروزه‌ای برس و E را بزن.";
  run.radioT = 6;
  say("هدف تکمیل شد", 2.2);
  sound.cue("award");
}

/**
 * Restore ammo and health between waves (or on drop pickup).
 * @param {number} [amount=31] — health restored
 */
function refill(amount = 31) {
  for (let i = 0; i < 5; i++) {
    const c = stats(i).capacity;
    P.res[i] = Math.min(c * 6, P.res[i] + Math.ceil(c * 1.5));
  }
  P.hp = Math.min(100, P.hp + amount);
  P.grenades = Math.min(3, P.grenades + 1);
  sound.cue("pickup");
}

/**
 * End the current mission. Grants medals, updates profile,
 * and triggers the end screen.
 * @param {boolean} success
 */
function finish(success) {
  if (run.ending) return;
  run.ending = true;
  run.success = success;

  if (success) {
    // ── Medal awards ────────────────────────────────────────────────────────
    award("win");
    if (run.damage === 0)        award("clean");
    if (run.elapsed < 60)        award("speed");
    if (run.lowLevel === 2)      award("hard");

    run.score += 500;
    profile.xp += 300;

    // ── Update per-map record ───────────────────────────────────────────────
    const last = profile.wins[run.id];
    profile.wins[run.id] = {
      time:  Math.min(run.elapsed, last?.time ?? Infinity),
      score: Math.max(run.score, last?.score || 0),
    };

    if (Object.keys(profile.wins).length === 10) award("all");
    profile.map = run.id === 9 ? 0 : run.id + 1;
  }

  save();
  sound.cue(success ? "win" : "loss");
  showEnd();
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 10 — OBJECTIVE TICK
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Per-frame objective update:
 *   · Arena wave timing + skip with E
 *   · Drop pickup
 *   · Hold-zone capture
 *   · Collect / exit interaction
 *   · Periodic reinforcement spawns
 * @param {number} dt
 */
function objectiveTick(dt) {
  // ── Arena ─────────────────────────────────────────────────────────────────
  if (run.arena) {
    if (run.wait > 0) {
      run.wait -= dt;
      if (run.wait <= 0) waveStart();
    }
    if (keys.KeyE && run.wait > 0) {
      keys.KeyE = false;
      waveStart();
    }
    return;
  }

  // ── Story: reset per-frame flags ──────────────────────────────────────────
  run.zone = false;
  run.hint = "";
  run.bar = 0;

  for (const o of run.stuff) {
    if (o.dead) continue;
    const d  = dist2(o, P);
    const dy = Math.abs(o.y - P.y);

    // Drop pickup (health + ammo)
    if (o.type === "drop" && d < 1.72 && dy < 2.1) {
      o.dead = true;
      refill();
      say("سلامت و مهمات دریافت شد", 1.5);
    }

    // Hold zone — stand inside to progress
    if (o.type === "hold" && !run.exit && d <= 5.25 && dy < 2.25) {
      run.zone = true;
      run.progress += dt;
      if (run.progress >= run.total) {
        run.progress = run.total - 1;
        advance();
      }
    }

    // Collect / exit — press E
    if (
      (o.type === "collect" || o.type === "exit") &&
      d < (o.type === "exit" ? 3 : 2.6) &&
      dy < 2.2
    ) {
      run.hint = o.type === "exit" ? "خروج از منطقه" : "برداشتن هسته";
      if (keys.KeyE) {
        keys.KeyE = false;
        if (o.type === "exit") { startExtraction(o); return; }
        o.dead = true;
        sound.cue("pickup");
        advance();
        run.hint = "";
        break;
      }
    }
  }

  // Periodic reinforcements during sustained objectives.
  if (
    !run.exit &&
    ["hold", "collect", "jam", "boss"].includes(run.m.type)
  ) {
    run.nextSpawn -= dt;
    if (run.nextSpawn <= 0) {
      run.nextSpawn = run.m.type === "hold" ? 3.45 : 8.5;
      const cap = run.m.type === "hold" ? 8 : 6;
      if (run.enemies.length < cap) randomEnemy();
    }
  }
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 11 — VISUAL EFFECT PRIMITIVES
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Draw a tracer line between two points. Fades out over `t` seconds.
 * @param {THREE.Vector3} a
 * @param {THREE.Vector3} b
 * @param {number} [c=0xffde81] — color
 * @param {number} [width=0.014]
 * @param {number} [t=0.075] — lifetime
 */
function line(a, b, c = 0xffde81, width = 0.014, t = 0.075) {
  const len = a.distanceTo(b);
  if (len < 0.01) return;
  const m = box(
    world.scene, c,
    (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2,
    width, width, len, false
  );
  m.lookAt(b);
  run.traces.push({ m, t, max: t, width });
}

/**
 * Spawn a particle burst at a position.
 * @param {THREE.Vector3} pos
 * @param {number} color
 * @param {number} [n=8] — particle count
 * @param {number} [power=4] — velocity magnitude
 * @param {number} [gravity=11]
 */
function burst(pos, color, n = 8, power = 4, gravity = 11) {
  for (
    let k = 0;
    k < n && run.sparks.length < 165;
    k++
  ) {
    const m = mesh(
      world.scene,
      k % 2 ? stone : diamond,
      k % 3 ? color : 0xffe6a8,
      pos.x, pos.y, pos.z,
      1, 1, 1, false
    );
    const a = Math.random() * TAU;
    const v = Math.random() * power;
    const t = rand(0.14, 0.55);
    run.sparks.push({
      m,
      v: V(Math.cos(a) * v, rand(0.1, power), Math.sin(a) * v),
      t, max: t,
      s: rand(0.021, 0.097) * Math.min(1.7, power / 4),
      gravity,
    });
  }
}

/**
 * Spawn an explosion: particle burst + blast sphere + radial damage.
 * @param {THREE.Vector3} pos
 * @param {number} dmg
 * @param {number} radius
 * @param {number} [color=0xff8122]
 * @param {boolean} [friendly=true] — whether the player is also damaged
 */
function explode(pos, dmg, radius, color = 0xff8122, friendly = true) {
  sound.cue("boom", clamp(16 / pos.distanceTo(eye()), 0.18, 1));
  burst(pos, color, 25, 9);

  // Blast sphere visual.
  const a = mesh(
    world.scene, sph, color,
    pos.x, pos.y, pos.z,
    0.4, 0.4, 0.4, false
  );
  run.sparks.push({
    m: a, v: V(), t: 0.22, max: 0.22,
    s: radius * 0.43, gravity: 0, blast: true,
  });

  // Camera shake proportional to distance.
  const d = eye().distanceTo(pos);
  if (d < 14) P.shake += Math.max(0, 1 - d / 14);

  // Damage enemies in radius (with LOS).
  for (const e of run.enemies) {
    if (e.dead) continue;
    const q = targetPos(e, e.air ? 0 : e.size);
    const k = q.distanceTo(pos);
    if (k < radius && visible(pos, q)) {
      damageEnemy(
        e,
        dmg * (1 - 0.69 * k / radius),
        false, q, true,
        color === 0x45caff ? 4 : -1
      );
    }
  }

  // Chain-explode barrels / jammers.
  for (const o of run.stuff) {
    if (!o.dead && ["barrel", "jam"].includes(o.type)) {
      const q = targetPos(o, 0.72);
      if (q.distanceTo(pos) < radius && visible(pos, q)) {
        damageProp(o, dmg);
      }
    }
  }

  // Player damage if close and not friendly.
  if (d < radius * 0.74 && visible(pos, eye())) {
    hurt(
      Math.min(friendly ? 26 : 44, dmg * 0.26) * (1 - d / radius),
      pos
    );
  }
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 12 — DAMAGE
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Damage a device (barrel or jammer). Barrels explode when destroyed;
 * jammers advance the objective.
 * @param {object} o
 * @param {number} n
 */
function damageProp(o, n) {
  if (o.dead) return;
  o.hp -= n;
  P.hit = 0.135;

  if (o.hp <= 0) {
    o.dead = true;
    if (o.type === "jam") {
      advance();
      run.score += 120;
    }
    explode(
      targetPos(o, 0.84),
      o.type === "jam" ? 74 : 145,
      o.type === "jam" ? 3.26 : 5.76,
      0xff8425,
      false
    );
  }
}

/**
 * Damage an enemy. Handles shield, headshots, kill rewards, streaks,
 * and drop spawns.
 * @param {object} e
 * @param {number} n — base damage
 * @param {boolean} head — headshot?
 * @param {THREE.Vector3} pos — hit point (for effects)
 * @param {boolean} blast — damage from explosion (affects medal text)
 * @param {number} index — weapon index (-1 = no weapon attribution)
 */
function damageEnemy(e, n, head, pos, blast, index) {
  if (e.dead) return;

  // Boss shield blocks all damage until broken.
  if (e.shield) {
    burst(pos, 0x55dbff, 6);
    say("ابتدا دو قفل نارنجی را بزن", 1.45);
    return;
  }

  // Apply damage (headshot multiplier).
  const dmg = n * (head ? 2.45 : 1);
  e.hp -= dmg;
  e.stun = Math.min(0.132, n * 0.002);
  e.visibleFor = 2.2;
  e.glint = 0.079;

  // Global hit feedback.
  P.hit = 0.149;
  P.head = head;
  P.killHit = e.hp <= 0;

  burst(pos, head ? 0xff5322 : 0xffb655, 4, 3);
  run.pop.push({
    pos: pos.clone().add(V(0.15, 0.16, 0)),
    n: Math.round(dmg),
    head, t: 0.67,
  });

  if (e.hp > 0) {
    sound.cue("hit", 0.68);
    return;
  }

  // ── Kill ──────────────────────────────────────────────────────────────────
  e.dead = true;
  run.kills++;
  profile.kills++;

  // Focus-energy gain (only if not currently focusing).
  if (!P.focus && P.energy < 100) {
    P.energy = Math.min(100, P.energy + (head ? 50 : 34));
    if (P.energy === 100) {
      say("تمرکز آماده است   •   Q", 2);
      sound.cue("pickup", 0.45);
    }
  }

  // Streak tracking (6-second window).
  run.chain.push(run.t);
  run.chain = run.chain.filter(v => run.t - v < 6);

  // Score calculation.
  const baseScore = e.boss ? 550 : e.heavy ? 180 : 100;
  const headBonus = head ? 50 : 0;
  const chainBonus = Math.min(125, (run.chain.length - 1) * 25);
  const score = baseScore + headBonus + chainBonus;

  run.score += score;
  profile.xp += Math.round(score * 0.34);

  // Feed entry.
  run.feeds.unshift({
    head, score, t: 2.8,
    kind: blast ? "انفجار" : head ? "هدشات" : e.air ? "پهپاد"
          : e.boss ? "نگهبان" : "ربات",
  });
  run.feeds = run.feeds.slice(0, 4);

  // Headshot counter.
  if (head) {
    run.heads++;
    profile.head++;
    award("head");
  }

  // ── Medal checks ──────────────────────────────────────────────────────────
  award("first");
  if (blast)                     award("boom");
  if (run.chain.length >= 3)     award("streak");
  if (dist2(P, e) >= 35)         award("long");
  if (P.slide > 0)               award("slide");
  if (profile.kills >= 50)       award("fifty");
  if (e.boss)                    award("boss");

  if (index >= 0 && !profile.used.includes(index)) {
    profile.used.push(index);
  }
  if (profile.used.length === 5) award("arsenal");

  if (e.objective) advance();

  // Headshot with the designated headshot rifle (index 3) slows time.
  if (head && P.index === 3) {
    run.slomo = Math.max(0.31, run.slomo);
  }

  // Death FX.
  burst(
    targetPos(e, e.air ? 0 : e.size),
    0xff6327,
    e.boss ? 32 : 13,
    6
  );
  sound.cue(head ? "head" : "kill");

  // Remove shadow, reset materials, push to debris.
  e.shadow.removeFromParent();
  e.root.visible = true;
  e.root.traverse(o => {
    if (o.isMesh && o.userData.old) o.material = o.userData.old;
  });

  run.debris.push({
    root: e.root,
    dy: rand(1.6, 3.8),
    z: e.z, x: e.x,
    t: 1.04, s: e.size,
    side: Math.random() < 0.5 ? 1 : -1,
  });

  // Drop chance: every 3rd kill, or always on heavy/boss.
  if (run.kills % 3 === 0 || e.heavy || e.boss) {
    place("drop", e.x, e.z, surface(e.x, e.z, e.y + 0.08));
  }

  save();
}

/**
 * Damage the player. Armor absorbs 63% of incoming damage before HP.
 * @param {number} n — raw damage
 * @param {THREE.Vector3} origin — damage source (for threat indicator)
 */
function hurt(n, origin) {
  if (run.ending || run.t < 1.6) return;

  const v = n * levelMult();
  const a = Math.min(P.armor, v * 0.63);

  P.armor -= a;
  P.hp = Math.max(0, P.hp - v + a);
  P.armorWait = 4.8;
  P.ouch = 0.51;
  P.shake = Math.min(1, P.shake + 0.27);

  run.damage += v;
  run.threats.push({
    angle: Math.atan2(origin.x - P.x, P.z - origin.z),
    t: 1.13,
  });

  sound.cue("ouch", 0.8);
  if (P.hp <= 0) finish(false);
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 13 — PROJECTILES
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Spawn a projectile.
 * @param {string} kind — "enemy" | "frag" | "plasma"
 * @param {THREE.Vector3} origin
 * @param {THREE.Vector3} dir — normalized direction
 * @param {number} speed
 * @param {number} damage
 * @param {number} [t=3] — lifetime
 * @param {THREE.Vector3} [source] — origin for threat indicator
 */
function projectile(kind, origin, dir, speed, damage, t = 3, source = null) {
  const hostile = kind === "enemy";
  const frag    = kind === "frag";
  const color   = hostile ? 0xff4539 : frag ? 0xffbc28 : 0x44e5ff;
  const radius  = hostile ? 0.092 : frag ? 0.125 : 0.178;

  const m = mesh(
    world.scene,
    frag ? stone : sph,
    color,
    origin.x, origin.y, origin.z,
    radius, radius, radius,
    false
  );

  if (kind === "plasma") m.scale.setScalar(0.05);

  halo(m, 0, 0, 0, color, frag ? 3.5 : 6.5);

  run.shots.push({
    m, kind, hostile, frag,
    vel: dir.clone().multiplyScalar(speed),
    t,
    source: source || origin.clone(),
    damage, color,
  });
}

/**
 * Trace a bullet ray against walls, enemies and devices.
 * @param {THREE.Vector3} o — origin
 * @param {THREE.Vector3} d — normalized direction
 * @param {number} [limit=105]
 * @returns {{dist, hit, device, head, point}}
 */
function bulletHit(o, d, limit = 105) {
  const inv = inverted(d);
  let dist = Math.min(limit, rayWall(o, inv, limit));
  let hit = null, head = false, device = null;

  // Enemy hit tests.
  for (const e of run.enemies) {
    if (e.dead) continue;
    const { x, y, z, size: s } = e;
    const r = e.air ? 0.7 : 0.412 * s;

    // Body box.
    const h = rayBox(
      o, inv,
      x - r, y - (e.air ? 0.38 : 0), z - r,
      x + r, y + (e.air ? 0.36 : 1.52 * s), z + r,
      dist
    );

    // Head box (ground enemies only).
    const g = e.air ? Infinity : rayBox(
      o, inv,
      x - 0.269 * s, y + 1.50 * s, z - 0.27 * s,
      x + 0.269 * s, y + 1.985 * s, z + 0.27 * s,
      dist
    );

    if (Math.min(g, h) < dist) {
      dist = Math.min(g, h);
      hit = e;
      head = g <= h;
    }
  }

  // Device hit tests (barrels / jammers).
  for (const a of run.stuff) {
    if (!a.dead && (a.type === "jam" || a.type === "barrel")) {
      const w = a.type === "jam" ? 0.61 : 0.438;
      const h = rayBox(
        o, inv,
        a.x - w, a.y, a.z - w,
        a.x + w, a.y + (a.type === "jam" ? 2.31 : 1.23), a.z + w,
        dist
      );
      if (h < dist) {
        dist = h;
        device = a;
        hit = null;
        head = false;
      }
    }
  }

  return {
    dist, hit, device, head,
    point: o.clone().addScaledVector(d, Math.max(0, dist - 0.018)),
  };
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 14 — SHOOTING
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Fire the current weapon. Handles cooldown, ammo, spread, pellets,
 * projectile vs. hitscan paths, recoil, and effects.
 */
function shoot() {
  // Blocking states.
  if (
    P.cd > 0 || P.swap > 0 || P.reload > 0 ||
    P.grenadeTime > 0 || P.inspect > 0.18 || P.sprint > 0.5
  ) return;

  // Ammo check.
  if (!P.mags[P.index]) {
    if (P.res[P.index] > 0) recharge();
    else say("مهمات تمام شد • سلاح را عوض کن", 1);
    return;
  }

  // Consume ammo + set cooldown.
  P.mags[P.index]--;
  run.ammoUsed++;
  P.cd = 60 / gun.rpm;
  P.flash = 0.057;

  // ── Compute ray frame ─────────────────────────────────────────────────────
  const org = cam.position.clone();
  const fwd = cam.getWorldDirection(V());
  const xi  = V(1, 0, 0).applyQuaternion(cam.quaternion);
  const yi  = V(0, 1, 0).applyQuaternion(cam.quaternion);
  const muzzle = org.clone()
    .addScaledVector(fwd, 0.91)
    .addScaledVector(xi, 0.195 * (1 - P.aim))
    .addScaledVector(yi, -0.153);

  let landed = false;
  const pellets = gun.pellets || 1;

  // Aim-dependent spread factor.
  const aimSpread = P.index === 2
    ? lerp(1, 0.74, P.aim)
    : lerp(1, P.index === 3 ? 0.002 : 0.066, P.aim);

  for (let j = 0; j < pellets; j++) {
    // Spread cone.
    const a = Math.random() * TAU;
    const dev = gun.spread *
      (1 + P.bloom * 0.32 + P.walk * 0.19 - P.crouch * 0.2) *
      aimSpread;
    let r = Math.sqrt(Math.random()) * dev;

    // First-pellet accuracy when aiming with a slow-firing weapon.
    if (j === 0 && P.cd >= 0.09 && P.aim > 0.85) r = 0;

    const dir = fwd.clone()
      .addScaledVector(xi, r * Math.cos(a))
      .addScaledVector(yi, r * Math.sin(a))
      .normalize();

    // ── Plasma weapon: launches a projectile ────────────────────────────────
    if (P.index === 4) {
      projectile("plasma", org, dir, 40, gun.damage, 2.4);
      break;
    }

    // ── Hitscan ────────────────────────────────────────────────────────────
    const { dist, hit, device, head, point } = bulletHit(org, dir);

    if (hit) {
      landed = true;
      const falloff = clamp(
        1 - Math.max(0, dist - gun.range) / (gun.range * 1.35),
        0.27, 1
      );
      damageEnemy(hit, gun.damage * falloff, head, point, false, P.index);
    } else if (device) {
      landed = true;
      damageProp(device, gun.damage);
      burst(point, 0xffd544, 4);
    } else if (dist < 85 && j < 3) {
      // Distant wall hit — small dust puff.
      burst(point, 0xedc192, 4, 2.4);
    }

    // Tracer.
    if (j < 3) line(muzzle, point, 0xffdc81, 0.009, 0.051);
  }

  if (landed) run.hits++;

  // ── Recoil & feedback ────────────────────────────────────────────────────
  P.kick     = Math.min(2.4, P.kick + 0.66 * gun.recoil);
  P.kickX   += rand(-0.25, 0.25) * gun.recoil;
  P.kickCam += 0.0125 * gun.recoil * (1 - P.aim * 0.48);
  P.bloom    = Math.min(2.6, P.bloom + 0.53);
  P.shake   += 0.091 * gun.recoil;

  // ── Ejected shell ────────────────────────────────────────────────────────
  if (P.index !== 4) {
    const pos = org.clone()
      .addScaledVector(fwd, 0.49)
      .addScaledVector(xi, 0.25)
      .addScaledVector(yi, -0.12);
    const m = box(
      world.scene, 0xe2af55,
      pos.x, pos.y, pos.z,
      0.024, 0.024, 0.08
    );
    run.chips.push({
      m,
      v: xi.clone().multiplyScalar(2.8)
        .addScaledVector(yi, 2.13)
        .addScaledVector(fwd, -0.3),
      t: 1,
    });
  }

  sound.fire(gun, P.index);
}

/**
 * Update all projectiles each simulation step.
 * @param {number} worldDt — simulation delta (affected by slomo / focus)
 * @param {number} realDt  — real-time delta
 */
function shotTick(worldDt, realDt) {
  for (const b of run.shots) {
    const dt = b.hostile ? worldDt : realDt;
    b.t -= dt;

    const p   = b.m.position;
    const old = p.clone();

    // Grenade gravity.
    if (b.frag) b.vel.y -= 18.1 * dt;

    const len = b.vel.length() * dt;
    const dir = b.vel.clone().normalize();
    const iv  = inverted(dir);
    const wall = rayWall(p, iv, len);

    if (b.hostile) {
      // ── Enemy projectile: player hitbox test ───────────────────────────
      const t = rayBox(
        p, iv,
        P.x - 0.37, P.y, P.z - 0.37,
        P.x + 0.37, P.y + P.eye + 0.21, P.z + 0.37,
        len
      );
      if (t < wall) {
        hurt(b.damage, b.source);
        b.t = 0;
        if (run.ending) return;
      }
      if (wall < len) {
        burst(p, 0xff8425, 4);
        b.t = 0;
      }
      p.addScaledVector(dir, len);
      if (b.t > 0) {
        line(p, p.clone().addScaledVector(dir, -0.58), 0xff513b, 0.029, 0.052);
      }
    } else if (b.frag) {
      // ── Frag grenade: bounce off walls, explode on timer ──────────────
      if (wall < len + 0.02) {
        p.addScaledVector(dir, Math.max(wall - 0.064, 0));
        if (p.y < 0.24 && b.vel.y < 0) {
          // Floor bounce
          b.vel.y *= -0.47;
          b.vel.x *= 0.67;
          b.vel.z *= 0.67;
          p.y = Math.max(0.135, p.y);
        } else {
          // Wall bounce
          b.vel.x *= -0.34;
          b.vel.z *= -0.34;
          b.vel.y *= -0.42;
        }
      } else {
        p.addScaledVector(dir, len);
      }
      if (b.t <= 0) explode(p, b.damage, 6.6);
    } else {
      // ── Plasma projectile ─────────────────────────────────────────────
      const res = bulletHit(p, dir, len);
      b.m.scale.setScalar(
        clamp(eye().distanceTo(p) * 0.048, 0.035, 0.157)
      );
      p.addScaledVector(dir, Math.max(0, res.dist - 0.008));
      line(old, p, 0x66e0ff, 0.056, 0.11);

      if (res.dist < len || b.t <= 0) {
        if (res.hit || res.device) run.hits++;
        if (res.hit)    damageEnemy(res.hit, b.damage * 0.51, res.head, p, true, 4);
        if (res.device) damageProp(res.device, b.damage);
        explode(p, b.damage, 4.27, 0x45caff);
        b.t = 0;
      }
    }

    if (b.t <= 0) b.m.removeFromParent();
  }

  run.shots = run.shots.filter(q => q.t > 0);
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 15 — ENEMY AI
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Per-frame enemy update. Handles:
 *   · Timer decay
 *   · Hit-glint material swap
 *   · Line-of-sight polling
 *   · Strafe direction flips
 *   · Pathfinding (nav step when not seen)
 *   · Movement speed & preferred distance
 *   · Air hover logic
 *   · Firing behavior (sniper / boss / heavy / guard / rush / drone)
 * @param {number} dt
 */
function enemyTick(dt) {
  const eyePos = eye();
  run.nav.sync(P.x, P.z);

  for (const e of run.enemies) {
    if (e.dead) continue;

    // ── Timer decay ────────────────────────────────────────────────────────
    e.age += dt;
    e.stun -= dt;
    e.flash -= dt;
    e.glint -= dt;
    e.visibleFor -= dt;
    e.los -= dt;
    e.strafe -= dt;

    const { root, body, air, size, arms, heavy, boss, sniper, rush } = e;

    // ── Hit-glint material swap ────────────────────────────────────────────
    if ((e.glint > 0) !== !!e.shining) {
      e.shining = e.glint > 0;
      e.root.traverse(m => {
        if (!m.isMesh) return;
        if (e.shining && (m.material === colMat || m.material === ridgePaint)) {
          m.userData.old = m.material;
          m.material = flashMat;
        } else if (!e.shining && m.userData.old) {
          m.material = m.userData.old;
        }
      });
    }

    // ── Geometry helpers ──────────────────────────────────────────────────
    const dist = Math.max(0.001, dist2(P, e));
    const u = (P.x - e.x) / dist;
    const v = (P.z - e.z) / dist;
    const hip = air ? 0 : size * 1.35;
    const orig = targetPos(e, hip);

    // LOS poll (throttled to ~5-10 Hz).
    if (e.los <= 0) {
      e.seen = visible(orig, eyePos);
      e.los = 0.095 + Math.random() * 0.09;
    }

    // Strafe direction flip.
    if (e.strafe < 0) {
      e.side *= -1;
      e.strafe = rand(0.86, 2.4);
    }

    // ── Speed ─────────────────────────────────────────────────────────────
    const baseSpeed = boss ? ENEMY_SPEEDS.boss
      : heavy ? ENEMY_SPEEDS.heavy
      : air   ? ENEMY_SPEEDS.air
      : rush  ? ENEMY_SPEEDS.rush
      : ENEMY_SPEEDS.guard;
    const speed = baseSpeed * (cfg.level === 0 ? 0.85 : 1);

    // ── Movement ──────────────────────────────────────────────────────────
    let mx = 0, mz = 0;
    const x0 = e.x, z0 = e.z;

    if (!sniper && e.stun <= 0 && e.wind <= 0 && e.age > 0.32) {
      if (e.seen || air) {
        // Chase with preferred range + strafe.
        const target = rush ? ENEMY_TARGETS.rush
          : air  ? ENEMY_TARGETS.air
          : boss ? ENEMY_TARGETS.boss
          : heavy ? ENEMY_TARGETS.heavy
          : ENEMY_TARGETS.guard;

        const f = clamp((dist - target) * 0.39, -0.74, 1);
        const sideScale = rush ? 0.23 : boss ? 0.19 : 0.54;
        const side = e.side * sideScale;

        mx = (u * f - v * side) * speed;
        mz = (v * f + u * side) * speed;
      } else {
        // Navigate toward the player.
        const [tx, tz] = run.nav.step(e.x, e.z);
        const d = Math.max(0.01, Math.hypot(tx - e.x, tz - e.z));
        mx = (tx - e.x) / d * speed;
        mz = (tz - e.z) / d * speed;
      }

      // Separation force to avoid stacking.
      for (const b of run.enemies) {
        if (b !== e && air === b.air) {
          const d = dist2(e, b);
          if (d > 0 && d < 1.6) {
            mx += (e.x - b.x) * (1.6 - d) / d * 2.9;
            mz += (e.z - b.z) * (1.6 - d) / d * 2.9;
          }
        }
      }

      // Apply movement.
      if (air) {
        e.x = clamp(e.x + mx * dt, -world.R + 1, world.R - 1);
        e.z = clamp(e.z + mz * dt, -world.D + 1, world.D - 1);
        const floor = surface(e.x, e.z, 12, 0.54);
        e.y = ease(
          e.y,
          Math.max(floor + 1.5, 4.14 + Math.sin(run.t * 1.48 + e.seed) * 0.98),
          5, dt
        );
      } else {
        walk(e, mx * dt, mz * dt, dt, 0.335, 1.88);
      }
    }

    // ── Animation ─────────────────────────────────────────────────────────
    const steps = Math.hypot(x0 - e.x, z0 - e.z);
    e.phase += steps * 4.2;

    root.position.set(e.x, e.y, e.z);
    root.rotation.y = Math.atan2(u, v);
    e.shadow.position.set(
      e.x,
      (air ? surface(e.x, e.z, e.y) : e.y) + 0.03,
      e.z
    );

    posePatrol(e,e.x-x0,e.z-z0,dt,run.t,u,v);

    if (e.bubble) e.bubble.rotation.y += dt * 0.42;

    e.flare.visible = e.flash > 0 || e.wind > 0;
    e.flare.scale.setScalar(
      e.flash > 0 ? 1.27 : 0.66 + Math.sin(run.t * 26) * 0.28
    );

    // ── Firing ────────────────────────────────────────────────────────────
    if (e.wind > 0) {
      // Wind-up: draw aim line.
      e.wind -= dt;
      if (sniper || boss) {
        line(
          orig, e.focus,
          sniper ? 0xff3229 : 0xff7834,
          0.017, 0.058
        );
      }
      if (e.wind <= 0 && e.stun <= 0) {
        // Fire!
        const power = sniper ? 24
          : boss  ? 17
          : heavy ? 15
          : air   ? 8
          : rush  ? 8
          : 10;

        const spread = (sniper ? 0.006
          : rush  ? 0.053
          : boss  ? 0.021
          : 0.033) / Math.sqrt(levelMult());

        const dir = e.focus.clone().sub(orig).normalize()
          .add(V(
            rand(-spread, spread),
            rand(-spread * 0.8, spread * 0.8),
            rand(-spread, spread)
          ))
          .normalize();

        const start = orig.clone().addScaledVector(dir, 0.38);

        // Boss fires a 3-way spread.
        const shots = boss ? [-1, 0, 1] : [0];
        for (const i of shots) {
          projectile(
            "enemy",
            start,
            dir.clone().applyAxisAngle(V(0, 1, 0), i * 0.155),
            sniper ? 55 : boss ? 23 : 18 + run.id * 0.6,
            power, 4,
            orig.clone()
          );
        }

        e.flash = 0.104;
        sound.cue(
          "enemy",
          clamp(7 / dist, 0.11, 0.73),
          Math.sin(Math.atan2(e.x - P.x, P.z - e.z) - P.yaw)
        );

        // Re-arm the next shot.
        e.fire = rand(1.11, 1.91) *
          (sniper ? 1.59 : boss ? 0.65 : heavy ? 0.73 : 1) /
          (cfg.level === 2 ? 1.16 : cfg.level === 0 ? 0.86 : 1);
      }
    } else if (e.seen && dist < (sniper ? 90 : air ? 28 : 34) && run.t > 1.3) {
      // Ready to fire — count down.
      e.fire -= dt;
      if (e.fire <= 0 && e.stun <= 0) {
        e.wind = sniper ? 1.13 : boss ? 0.61 : 0.345;
        e.focus = eyePos.clone().add(V(0, -0.25, 0));
        if (sniper) sound.cue("alarm", 0.48);
      }
    }
  }
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 16 — PLAYER UPDATE
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Per-frame player update. Handles input, movement, aim, recoil,
 * camera sync, shooting and gun animation.
 * @param {number} dt
 */
function playerTick(dt) {
  // ── Input extraction ──────────────────────────────────────────────────────
  const movingX = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  const movingZ = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  const shift   = keys.ShiftLeft || keys.ShiftRight;
  const duck    = keys.KeyC || keys.ControlLeft;

  // ── Timer decay ───────────────────────────────────────────────────────────
  for (const k of P_TIMERS) {
    P[k] = Math.max(0, P[k] - dt);
  }

  // ── Armor & HP regen (after armorWait expires) ────────────────────────────
  if (P.armorWait <= 0) {
    P.armor = Math.min(50, P.armor + dt * 9);
    if (P.hp < 42) P.hp = Math.min(42, P.hp + dt * 5);
  }

  // ── Weapon swap mid-animation ─────────────────────────────────────────────
  if (P.swap > 0) {
    P.swap = Math.max(0, P.swap - dt);
    if (P.swap <= 0.24 && P.switchTo >= 0) {
      equip(P.switchTo);
      P.switchTo = -1;
    }
  }

  // ── Reload ────────────────────────────────────────────────────────────────
  if (P.reload > 0) {
    const k = P.reload;
    P.reload = Math.max(0, P.reload - dt);
    if (k > gun.load * 0.39 && P.reload <= gun.load * 0.39) {
      sound.cue("lock");
    }
    if (k > gun.load * 0.13 && P.reload <= gun.load * 0.13) {
      sound.cue("lock", 0.73);
    }
    if (!P.reload) {
      const amount = Math.min(P.res[P.index], gun.capacity - P.mags[P.index]);
      P.res[P.index] -= amount;
      P.mags[P.index] += amount;
    }
  }

  // ── Cancel inspect if the player is actively aiming or firing ────────────
  if (mouseL || mouseR || aimSwitch) P.inspect = 0;

  // ── Aim ───────────────────────────────────────────────────────────────────
  const aim = (mouseR || aimSwitch) && !P.reload && !P.swap && !P.grenadeTime;
  P.aim = ease(P.aim, aim ? 1 : 0, aim ? AIM_SPEEDS[gun.optic] : 18, dt);

  // Steady: aiming + holding shift + breath available + optic level 2+.
  P.steady = aim && shift && P.breath > 0.1 && gun.optic >= 2;

  // Breath drains while steady; recovers otherwise (unless holding shift while aiming).
  P.breath = clamp(
    P.breath + dt * (P.steady ? -1 : (shift && aim ? 0 : 0.93)),
    0, 4
  );

  // ── Slide ─────────────────────────────────────────────────────────────────
  if (duck && !P.slideCD && P.ground && P.sprint > 0.62 && movingZ > 0) {
    P.slide = 0.7;
    P.slideCD = 1.48;
    P.slideYaw = P.yaw;
    sound.cue("slide");
  }

  // ── Crouch (manual or forced by low ceiling) ──────────────────────────────
  const low = duck || P.slide > 0 || !clearAt(P.x, P.z, P.y, 0.31, 1.9);
  P.crouch = ease(P.crouch, low ? 1 : 0, 14, dt);

  // ── Sprint ────────────────────────────────────────────────────────────────
  const sprint = shift && !aim && !low && movingZ > 0 &&
                 !mouseL && !P.reload && !P.inspect;
  P.sprint = ease(P.sprint, sprint ? 1 : 0, 12, dt);

  // ── Jump ──────────────────────────────────────────────────────────────────
  if (keys.Space && P.ground && !low) {
    P.dy = 7.85;
    P.ground = false;
    keys.Space = false;
    sound.cue("step", 0.68);
  }

  // ── Movement vector ──────────────────────────────────────────────────────
  const len = Math.max(1, Math.hypot(movingX, movingZ));
  const sp = (4.95 + P.sprint * 3.48) *
             (1 - P.crouch * 0.48) *
             (1 - 0.42 * P.aim) *
             (P.index === 1 ? 1.1 : 1);

  const u = Math.sin(P.yaw), v = Math.cos(P.yaw);
  let vx = (movingX * v + movingZ * u) / len * sp;
  let vz = (movingX * u - movingZ * v) / len * sp;

  // Slide overrides movement.
  if (P.slide) {
    vx = Math.sin(P.slideYaw) * (5 + P.slide * 10);
    vz = -Math.cos(P.slideYaw) * (5 + P.slide * 10);
  }

  // Velocity easing (snappier on ground).
  P.dx = ease(P.dx, vx, P.ground ? 17 : 6, dt);
  P.dz = ease(P.dz, vz, P.ground ? 17 : 6, dt);

  // ── Integrate position ────────────────────────────────────────────────────
  const was = P.ground;
  const fall = P.dy;
  const x = P.x, y = P.y, z = P.z;

  walk(P, P.dx * dt, P.dz * dt, dt, 0.31, low ? 1.17 : 1.9);

  // Landing detection.
  if (was && P.ground && P.y > y) P.land += y - P.y;
  if (P.ground && !was && fall < -3) {
    P.land = -0.12;
    P.shake += 0.21;
    sound.cue("step", 1.33);
  }

  // ── Walk / footstep tracking ──────────────────────────────────────────────
  const dist = Math.hypot(P.x - x, P.z - z);
  P.bob += dist * 1.93;
  P.feet += dist;

  P.walk = ease(P.walk, P.ground ? clamp(dist / dt / 4, 0, 1) : 0, 11, dt);

  if (P.feet > 1.72 && P.ground && !P.slide) {
    P.feet = 0;
    sound.cue("step", 0.63 + 0.3 * P.sprint);
  }

  // ── Smooth returns ────────────────────────────────────────────────────────
  P.land = ease(P.land, 0, 15, dt);
  P.eye = 1.67 - P.crouch * 0.65 + P.land +
          Math.sin(P.bob * 2) * 0.028 * P.walk * (1 - P.aim);

  P.kick    = ease(P.kick,    0, 10, dt);
  P.kickX   = ease(P.kickX,   0, 13, dt);
  P.kickCam = ease(P.kickCam, 0, 8,  dt);
  P.bloom   = ease(P.bloom,   0, 4,  dt);
  P.shake   = ease(P.shake,   0, 11, dt);

  // ── Keyboard look ────────────────────────────────────────────────────────
  P.yaw += ((keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0)) *
           dt * 2.13 / (1 + P.aim * (gun.zoom - 1));

  P.pitch = clamp(
    P.pitch + ((keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0)) *
    dt * 1.46 / (1 + P.aim * (gun.zoom - 1)),
    -1.47, 1.47
  );

  // ── Camera + effects + gun ───────────────────────────────────────────────
  updateCamera(dt);
  if (mouseL || keys.Enter) shoot();
  if (!P.mags[P.index] && !P.reload && P.cd < 0.035 && P.swap <= 0) recharge();
  animateGun(dt);
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 17 — CAMERA
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Sync the camera to the player state, adding shake, breath sway,
 * recoil, slide roll and FOV changes.
 * @param {number} dt
 */
function updateCamera(dt) {
  const tremor = P.shake * cfg.shake * 0.019;
  const breath = (P.steady ? 0.0006 : 0.0045) *
                 P.aim * (gun.optic > 1 ? 1 : 0.19);

  cam.position.set(P.x, P.eye + P.y, P.z);

  cam.rotation.set(
    P.pitch + P.kickCam +
      rand(-tremor, tremor) +
      breath * Math.sin(run.t * 1.74),

    -P.yaw +
      breath * Math.sin(run.t * 1.24) +
      rand(-tremor, tremor),

    P.slide * 0.107 +
      Math.sin(P.bob) * 0.006 * P.walk +
      P.kickX * 0.014,

    "YXZ"
  );

  cam.fov = lerp(
    73 + P.sprint * 8 + P.slide * 9,
    2 * Math.atan(Math.tan(73 * PI / 360) / gun.zoom) * 180 / PI,
    P.aim
  );

  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  world.sky.position.copy(cam.position);
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 18 — GUN ANIMATION
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Procedurally animate the held weapon based on player state:
 *   · Aim / hip-fire blend
 *   · Sprint sway
 *   · Reload (drop + roll)
 *   · Inspect (tilt + pull)
 *   · Swap (drop out + swap in)
 *   · Grenade throw
 *   · Recoil kick
 *   · Slide roll
 *   · Bob
 *   · Slide / mag / hand / muzzle flash
 * @param {number} dt
 */
function animateGun(dt) {
  const { root, mag, slide, hand, flash, oy, gripZ, handY } = held;

  const a = P.aim;
  const b = 1 - a;
  const t = run.t;
  const k = P.kick;
  const bob = Math.sin(P.bob) * P.walk;
  const ud  = Math.sin(2 * P.bob) * P.walk;

  // Reload / inspect / swap / throw phases.
  const rel = P.reload ? 1 - P.reload / gun.load : 0;
  const f   = Math.sin(rel * PI);
  const drop = Math.pow(
    Math.max(0, Math.sin((clamp(rel, 0.14, 0.71) - 0.14) * PI / 0.57)),
    1.6
  );

  const ins = P.inspect ? Math.sin(PI * P.inspect / 2) : 0;
  const swap = Math.min(
    1,
    P.switchTo >= 0 ? (0.48 - P.swap) / 0.24 : P.swap / 0.24
  );
  const throwing = Math.sin(PI * P.grenadeTime / 0.61);

  // Position modifiers.
  const reloadY = f * 0.117;
  const roll = f * 0.97 -
               P.sprint * 0.43 -
               ins * 0.67 +
               P.kickX * 0.1 -
               P.slide * 0.23;

  // Decay mouse deltas (sway).
  mouseX = ease(mouseX, 0, 11, dt);
  mouseY = ease(mouseY, 0, 11, dt);

  // Hip-fire anchor x (aspect-dependent).
  const cx = cam.aspect < 1.3 ? 0.186 : 0.232;

  // ── Position ──────────────────────────────────────────────────────────────
  root.position.set(
    (cx + bob * 0.014 + Math.sin(t * 1.45) * 0.003 - mouseX * 0.024) * b +
      P.kickX * 0.009 - 0.088 * ins - 0.024 * f,

    lerp(
      -0.228 + ud * 0.009 + Math.sin(t * 2) * 0.004 + mouseY * 0.021,
      -oy, a
    ) - 0.105 * P.sprint - 0.39 * swap + reloadY - 0.36 * throwing +
      0.025 * ins + 0.006 * k,

    lerp(-0.464, -0.42, a) + k * 0.044 - 0.106 * ins - 0.065 * f
  );

  // ── Rotation ──────────────────────────────────────────────────────────────
  root.rotation.set(
    (0.049 - P.sprint * 0.22 + ud * 0.014 + mouseY * 0.052) * b +
      0.078 * k - 0.47 * swap + 0.27 * f - 0.12 * ins,

    (0.11 + bob * 0.015 + P.sprint * 0.367 + mouseX * 0.047) * b -
      0.45 * f + 0.87 * ins,

    roll + bob * 0.017 * b,

    "YXZ"
  );

  // ── Mag drop (during reload) ──────────────────────────────────────────────
  mag.position.set(-drop * 0.083, -0.062 - drop * 0.332, -0.14 + 0.082 * drop);
  mag.rotation.x = -0.44 * drop;

  // ── Slide (pump action on weapons 2 & 3) ──────────────────────────────────
  const pump = [2, 3].includes(P.index)
    ? Math.sin(PI * clamp((1 - P.cd * gun.rpm / 60 - 0.27) * 2.65, 0, 1))
    : k * 0.4;
  slide.position.z = 0.116 * pump;
  slide.rotation.z = P.index === 3 ? -0.29 * pump : 0;

  // ── Hand (supports reload + inspect + pump + throw) ──────────────────────
  hand.position.set(
    -0.05 - 0.059 * f - 0.139 * throwing,
    handY - 0.098 * f - 0.31 * drop - 0.18 * ins,
    gripZ + 0.18 * f + 0.123 * (P.index === 2 ? pump : 0) + 0.17 * throwing
  );

  // Visual inertia is integrated on the held model only. Camera, crosshair,
  // shot ray, fire rate, swap timing and player movement remain independent.
  const spring=root.userData.carry||(root.userData.carry={y:0,vy:0,x:0,vx:0});
  const vertical=clamp(P.dy*.0017+P.land*.24,-.042,.022);
  const lateral=(P.dx*Math.cos(P.yaw)+P.dz*Math.sin(P.yaw))*.0021;
  spring.vy+=((vertical-spring.y)*320-24*spring.vy)*dt;
  spring.vx+=((lateral-spring.x)*225-21*spring.vx)*dt;
  spring.y+=spring.vy*dt; spring.x+=spring.vx*dt;
  root.position.y-=spring.y*b;
  root.position.x-=spring.x*b;
  root.rotation.z+=(-spring.x*2.6+Math.sin(P.bob-.54)*P.walk*.008)*b;
  root.rotation.x-=spring.y*1.28*b;
  const latch=Math.sin(PI*clamp((rel-.61)/.12,0,1));
  mag.position.y+=.013*latch;
  hand.rotation.set(-.21*f+.108*drop,.24*f,-.39*drop-.17*throwing);
  hand.position.z+=.039*drop;
  hand.position.y+=.013*latch;

  // ── Muzzle flash ──────────────────────────────────────────────────────────
  flash.visible = P.flash > 0;
  flash.rotation.z = t * 117;
  flash.scale.setScalar(
    (gun.barrel === 2 ? 0.23 : 1) * (0.61 + P.flash * 8)
  );

  // ── Visibility ────────────────────────────────────────────────────────────
  // Hide the held weapon when a high-zoom optic is active.
  visibleGun = !(gun.optic >= 2 && a > 0.69);
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 19 — EFFECTS
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Update all transient effects: tracers, sparks, chips, debris,
 * HUD popups, feed entries, threat indicators, objectives, toasts,
 * and message timers.
 * @param {number} dt
 */
function effectsTick(dt) {
  // ── Tracers ───────────────────────────────────────────────────────────────
  for (const f of run.traces) {
    f.t -= dt;
    f.m.scale.x = f.m.scale.y = f.width * Math.max(0, f.t / f.max);
    if (f.t <= 0) f.m.removeFromParent();
  }
  run.traces = run.traces.filter(f => f.t > 0);

  // ── Sparks ────────────────────────────────────────────────────────────────
  for (const f of run.sparks) {
    f.t -= dt;
    f.v.y -= dt * f.gravity;
    f.m.position.addScaledVector(f.v, dt);
    f.m.scale.setScalar(
      Math.max(0, f.blast
        ? Math.sin(PI * f.t / f.max) * f.s
        : f.s * f.t / f.max)
    );
    if (f.t <= 0) f.m.removeFromParent();
  }
  run.sparks = run.sparks.filter(f => f.t > 0);

  // ── Shell casings ─────────────────────────────────────────────────────────
  for (const f of run.chips) {
    f.t -= dt;
    f.m.position.addScaledVector(f.v, dt);
    f.v.y -= dt * 10;
    f.m.rotation.x += dt * 13;
    f.m.rotation.z += dt * 9;
    if (f.t <= 0) f.m.removeFromParent();
  }
  run.chips = run.chips.filter(f => f.t > 0);

  // ── Debris (enemy corpse ragdolls) ────────────────────────────────────────
  for (const f of run.debris) {
    f.t -= dt;
    f.dy -= dt * 14;
    const a = f.root;
    a.position.y += dt * f.dy;
    a.rotation.x -= dt * 3.1;
    a.rotation.z += dt * 1.5 * f.side;
    a.scale.setScalar(f.s * clamp(f.t * 1.9, 0, 1));
    if (f.t <= 0) disposeGroup(a);
  }
  run.debris = run.debris.filter(f => f.t > 0);

  // ── Popup, threat, feed timers ────────────────────────────────────────────
  for (const k of ["pop", "threats", "feeds"]) {
    for (const f of run[k]) f.t -= dt;
    run[k] = run[k].filter(f => f.t > 0);
  }

  // ── Stuff (objectives / pickups) ──────────────────────────────────────────
  for (const o of run.stuff) {
    o.t += dt;
    o.float.position.y =
      (o.type === "jam" || o.type === "hold" ? 2.36 : 1.04) +
      Math.sin(o.t * 3) * 0.125;
    o.float.rotation.y = o.t * 2;

    if (o.type === "drop") {
      o.root.rotation.y += dt * 1.72;
      o.root.position.y = o.y + 0.14 + 0.12 * Math.sin(o.t * 3);
      // Arena auto-pickup.
      if (run.arena && dist2(o, P) < 1.72 && Math.abs(o.y - P.y) < 2) {
        refill();
        o.dead = true;
      }
    }

    if (o.dead) disposeGroup(o.root);
  }
  run.stuff = run.stuff.filter(o => !o.dead);

  // ── Toast sound ───────────────────────────────────────────────────────────
  if (run.toasts.length) {
    const a = run.toasts[0];
    if (a.t === 2.55) sound.cue("award", 0.55);
    a.t -= dt;
    if (a.t <= 0) run.toasts.shift();
  }

  // ── Message timers ────────────────────────────────────────────────────────
  run.msgTime -= dt;
  run.radioT -= dt;
  run.openTime -= dt;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 20 — SIMULATION LOOP
// ═════════════════════════════════════════════════════════════════════════════

/**
 * One simulation step. Handles slomo, focus time-scale,
 * player/enemy/projectile updates, objective processing,
 * and effect decay.
 * @param {number} dt
 */
function simulate(dt) {
  if (run.ending) return;

  run.elapsed += dt;

  // Slomo (headshot with designated rifle, extraction moment).
  if (run.slomo > 0) {
    run.slomo -= dt;
    dt *= 0.37;
  }

  // Focus mode slows the world but not the player.
  const worldDt = P.focus > 0 ? dt * 0.34 : dt;
  P.focus = Math.max(0, P.focus - dt);

  run.t += worldDt;
  world.tick(worldDt, run.t);
  run.ship.fly(run.t, run.evac, worldDt);

  playerTick(dt);
  enemyTick(worldDt);
  shotTick(worldDt, dt);

  if (run.ending) return;
  run.enemies = run.enemies.filter(e => !e.dead);

  objectiveTick(dt);
  if (run.ending || run.extraction) return;

  effectsTick(dt);
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 21 — RENDERING
// ═════════════════════════════════════════════════════════════════════════════

/** Render one frame: world, held weapon (if visible), HUD. */
function renderPlay() {
  renderer.setRenderTarget(null);
  renderer.clear();
  renderer.render(world.scene, cam);

  if (visibleGun) {
    renderer.clearDepth();
    renderer.render(view, viewCam);
  }

  drawHUD();
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 22 — MAIN LOOP
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Main RAF loop. Handles:
 *   · Mode-dependent updates (play, armory, ...)
 *   · Fixed sub-stepping for smooth physics
 *   · Rendering
 * @param {number} t — current timestamp (ms)
 */
function frame(t) {
  const dt = Math.min(0.09, Math.max(0, (t - lastTick) / 1000));
  lastTick = t;

  if (mode === "play" && dt > 0) {
    // Fixed-step integration for stability.
    const n = Math.ceil(dt / 0.025);
    for (let i = 0; i < n && mode === "play"; i++) {
      simulate(dt / n);
    }
    if (mode === "play") renderPlay();
  } else if (mode === "extract") {
    updateExtraction(dt);
    if(mode === "extract")renderExtraction();
  } else if (mode === "armory") {
    renderArmory(t * 0.001, dt);
  }

  fieldMusic.tick();
  requestAnimationFrame(frame);
}