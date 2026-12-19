"use strict";

/* ═══════════════════════════════════════════════════════════════════════════════
 *  EMBER RIDGE — 3D MODELS
 *  ────────────────────────────────────────────────────────────────────────────
 *  Enhanced procedural art edition (v3.0). Preserves the original public API:
 *
 *    · weaponModel(i, arms = true)  → weapon + hands
 *         returns { root, mag, slide, hand, right, flash, oy, muzzle,
 *                   gripZ, handY, w }
 *    · enemyModel(type)             → 6 enemy archetypes
 *         returns { root, body, legs, arms, rot, size, flare }
 *    · deviceModel(type)            → 6 interactive devices
 *         returns { root, float }
 *    · dropship(scene)              → extraction aircraft
 *         returns { root, fly }
 *
 *  Optional diagnostics/configuration: __modelsConfigure, __modelsInspect,
 *  __modelsDump. Quality applies to subsequently created models only.
 *
 *  All external dependencies assumed global (unchanged):
 *    T, V, PI, TAU, HALF, clamp, lerp, rng,
 *    stats(i), group(parent?, x?, y?, z?),
 *    box(g, color, x, y, z, w, h, d, lit?),
 *    bevel(g, color, x, y, z, w, h, d, radius?, lit?),
 *    cyl(g, color, x, y, z, r, h, hSeg?, radSeg?, lit?),
 *    rod(g, color, a, b, r, seg?),
 *    mesh(g, geoMarker, color, x, y, z, w, h, d, lit?),
 *    halo(g, x, y, z, color, scale),
 *    batch(g, recalc?, ...),
 *    diamond, sph, stone  (geometry markers)
 *
 *  Notes on `cyl` argument order (verified against original usage):
 *      cyl(group, color, x, y, z, radius, height, hSeg = 1, radSeg = 16, lit = true)
 *
 *  Notes on `pipe` helper signature (mirrors original):
 *      pipe(group, color, y, z, radius, height, lit = true, x = 0)
 *      → creates a Z-oriented cylinder (rotated by HALF around X).
 * ═══════════════════════════════════════════════════════════════════════════════ */

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 1 — CONFIG / PALETTES
// ═════════════════════════════════════════════════════════════════════════════

const __MODELS_CFG = {
  gun: {
    black:    0x141d29,
    gray:     0x384353,
    mid:      0x586579,
    edge:     0xc4d1d1,
    glove:    0x202935,
    sleeve:   0x333e4b,
    joint:    0x465062,
    leather:  0x584b42,
    leatherL: 0x9d7c55,
    dark:     0x353639,
    barrel:   0x050a10,
    bolt:     0x8bf6ea,
    heater:   0xff3820,
    paleSet:  [0xd9d3bc, 0x444e61, 0xaf4221, 0x90d3db],
    plasma:   0x2daeff,
    flash:    0xff8726,
    flashHot: 0xffffbd,
    flashMid: 0xffab29,
    flashAim: 0xffeca3,
    lengths:  [0.46, 0.32, 0.54, 0.67, 0.5],
  },

  enemy: {
    boss:     0xfb482c,
    sniper:   0xe4ebe2,
    heavy:    0xe88b32,
    rush:     0xd55346,
    guard:    0xbfc4c4,
    black:    0x1b202c,
    metal:    0x424858,
    hot:      0xff2918,
    droneEye: 0x62ffd8,
    eye:      0xffdb9c,
    flare:    0xff6123,
  },

  device: {
    barrelRed:   0xb73228,
    barrelBand:  0x29303c,
    barrelGlow:  0xff7225,
    dropBody:    0x143540,
    dropTrim:    0x42ffdb,
    jamBody:     0x273b47,
    jamTower:    0x394251,
    jamBand:     0x1c2432,
    jamGlow:     0xff8226,
    exitGlow:    0x42ffdb,
    collectGlow: 0xffd166,
    holdGlow:    0xff6b8a,
  },

  ship: {
    body:  0x293540,
    trim:  0x4b5553,
    rim:   0xe35927,
    glass: 0x0d2330,
    left:  0x49ffda,
    right: 0xff4631,
    lamp:  0xffd697,
    lampG: 0xffbb75,
  },
};

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 2 — PRIMITIVE HELPERS
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Z-oriented cylinder at (x, y, z). Mirrors the original `pipe`.
 * @param {object} g   — parent group
 * @param {number} c   — color (hex)
 * @param {number} y   — y position
 * @param {number} z   — z position
 * @param {number} r   — radius
 * @param {number} h   — length (along Z)
 * @param {boolean} [lit=true]
 * @param {number} [x=0]
 */
function _pipe(g, c, y, z, r, h, lit, x) {
  if (lit === undefined) lit = true;
  if (x === undefined) x = 0;
  var b = _modelCylinder(g, c, x, y, z, r, h, 1, 16, lit);
  b.rotation.x = HALF;
  return b;
}

/**
 * Small rivet-style bolt. Vertical cylinder + tiny indicator box.
 * @param {object} g
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} [r=0.008]
 */
function _bolt(g, x, y, z, r) {
  if (r === undefined) r = 0.008;
  var b = _modelCylinder(g, __MODELS_CFG.gun.mid, x, y, z, r, 0.008, 1, 8);
  b.rotation.z = HALF;
  var a = box(
    g, __MODELS_CFG.gun.black,
    x + Math.sign(x) * 0.0042, y, z,
    0.002, 0.003, 0.012
  );
  a.rotation.x = z * 25;
  return b;
}

/**
 * Tiny surface screw. Flat box with optional rotation.
 */
function _screw(g, color, x, y, z, size, ry) {
  if (size === undefined) size = 0.006;
  if (ry === undefined) ry = 0;
  var s = box(g, color, x, y, z, size, size * 0.24, size);
  s.rotation.y = ry;
  return s;
}

/**
 * Horizontal rib row: n identical boxes at given pitch.
 */
function _ribs(g, color, x, y, z, w, h, d, count, pitch, rx) {
  if (rx === undefined) rx = 0;
  var out = [];
  for (var i = 0; i < count; i++) {
    var b = box(g, color, x, y, z + i * pitch, w, h, d);
    b.rotation.x = rx;
    out.push(b);
  }
  return out;
}

/**
 * Vent slots: darker thin boxes on a panel.
 */
function _vents(g, color, x, y, z, w, h, d, count, pitch) {
  var out = [];
  for (var i = 0; i < count; i++) {
    out.push(box(g, color, x, y, z + i * pitch, w, h, d));
  }
  return out;
}

/**
 * Thin panel groove: shallow darker box on a surface.
 */
function _groove(g, color, x, y, z, w, h, d) {
  return box(g, color, x, y, z, w, h, d);
}

/**
 * Small wire loop between two points (curved rod segments).
 */
function _wire(g, color, a, b, r, segs) {
  if (r === undefined) r = 0.005;
  if (segs === undefined) segs = 4;
  segs = Math.max(1, Math.floor(segs));
  var prev = a;
  for (var i = 1; i <= segs; i++) {
    var t = i / segs;
    var sag = Math.sin(PI * t) * 0.05;
    var q = [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - sag,
      a[2] + (b[2] - a[2]) * t,
    ];
    _modelRod(g, color, prev, q, r, 6);
    prev = q;
  }
}

/**
 * Curved hose using multiple short rods between points.
 */
function _hose(g, color, points, r, segs) {
  if (r === undefined) r = 0.011;
  if (segs === undefined) segs = 4;
  for (var i = 0; i < points.length - 1; i++) {
    _modelRod(g, color, points[i], points[i + 1], r, segs);
  }
}

/**
 * Small cylindrical coil spring.
 */
function _spring(g, color, x, y, z, r, h, coils) {
  coils = Math.max(1, Math.floor(coils || 1));
  var step = h / (coils * 2);
  for (var i = 0; i < coils * 2; i++) {
    var c = _modelCylinder(g, color, x, y, z + i * step, r, step * 0.65, 1, 6);
    c.rotation.x = HALF;
  }
}

/**
 * Small handle/knob on a pivot.
 */
function _knob(g, color, edge, x, y, z, r, h, vertical) {
  if (vertical === undefined) vertical = true;
  var k = _modelCylinder(g, color, x, y, z, r, h, 1, 12);
  if (!vertical) k.rotation.x = HALF;
  var capY = vertical ? y + h * 0.575 : y;
  var cap = _modelCylinder(g, edge, x, capY, z, r * 0.7, h * 0.15, 1, 10);
  if (!vertical) {
    cap.rotation.x = HALF;
    cap.position.z += h * 0.575;
  }
  return k;
}

/**
 * Small housing box with visible seam at mid-height.
 */
function _seamed(g, c1, c2, x, y, z, w, h, d, seamD) {
  if (seamD === undefined) seamD = 0.006;
  seamD = Math.max(h * 0.001, Math.min(seamD, h * 0.5));
  var half = (h - seamD) * 0.5;
  var offset = (h + seamD) * 0.25;
  box(g, c1, x, y + offset, z, w, half, d);
  box(g, c2, x, y - offset, z, w, half, d);
  return box(g, c1, x, y, z, w + 0.002, seamD, d + 0.002);
}

/**
 * Small glowing accent strip on a surface.
 */
function _accentStrip(g, color, x, y, z, w, h, d) {
  return box(g, color, x, y, z, w, h, d, false);
}

/**
 * Small screen/display with a dark frame + glowing face.
 */
function _display(g, frameColor, faceColor, x, y, z, w, h, d) {
  box(g, frameColor, x, y, z, w, h, d);
  return box(g, faceColor, x, y, z + d * 0.54, w * 0.78, h * 0.72, d * 0.12, false);
}

/**
 * Rail segment: repeated small teeth along a top bar.
 */
function _railSegment(g, railColor, toothColor, x, y, z, w, len, pitch) {
  if (pitch === undefined) pitch = 0.019;
  box(g, railColor, x, y, z, w, 0.022, len);
  var teeth = Math.floor(len / pitch);
  for (var i = 0; i < teeth; i++) {
    box(g, toothColor, x, y + 0.015, z - len / 2 + i * pitch + pitch * 0.5,
        w + 0.016, 0.012, 0.012);
  }
}

/**
 * Hexagonal bolt head.
 */
function _hexBolt(g, color, x, y, z, r, axis) {
  if (r === undefined) r = 0.008;
  if (axis === undefined) axis = "x";
  var b = _modelCylinder(g, color, x, y, z, r, r * 0.6, 1, 6);
  if (axis === "x") b.rotation.z = HALF;
  if (axis === "z") b.rotation.x = HALF;
  return b;
}

/**
 * Small sight blade (front iron sight).
 */
function _sightBlade(g, color, x, y, z, h, w) {
  if (h === undefined) h = 0.042;
  if (w === undefined) w = 0.009;
  return box(g, color, x, y, z, w, h, w * 0.55);
}

/**
 * Small sight notch (rear iron sight, V shape via two blades).
 */
function _sightNotch(g, color, x, y, z, h) {
  if (h === undefined) h = 0.032;
  box(g, color, x - 0.011, y, z, 0.011, h, 0.008);
  box(g, color, x + 0.011, y, z, 0.011, h, 0.008);
  box(g, color, x, y - h * 0.35, z, 0.033, h * 0.3, 0.008);
}

/**
 * Small lens (dark disc with glowing rim).
 */
function _lens(g, rimColor, glassColor, x, y, z, r) {
  if (r === undefined) r = 0.018;
  var rim = _modelCylinder(g, rimColor, x, y, z, r, 0.006, 1, 12);
  rim.rotation.x = HALF;
  var glass = _modelCylinder(g, glassColor, x, y, z + 0.004, r * 0.72, 0.004, 1, 12, false);
  glass.rotation.x = HALF;
  return rim;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 3 — WEAPON SHARED PARTS
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Build the receiver (central body) of a weapon.
 * @param {object} p     — parent group
 * @param {number} wide  — receiver width
 * @param {number} len   — weapon length
 * @param {number} black
 * @param {number} pale
 * @param {number} A     — accent
 * @param {number} gray
 * @param {number} edge
 */
function _wpReceiver(p, wide, len, black, pale, A, gray, edge) {
  // Main receiver housing.
  bevel(p, black, 0, -0.02, -0.029, wide, 0.147, 0.366, 0.16);

  // Contrast panel on top.
  bevel(p, pale, 0, 0.013, -0.009, wide + 0.003, 0.088, 0.318);

  // Rear section (charging area).
  bevel(p, gray, 0, 0.018, 0.137, wide + 0.006, 0.12, 0.057);

  // Thin dark top cover.
  bevel(p, black, 0, 0.021, 0.167, wide * 0.82, 0.092, 0.014);

  // Small accent strip on the top rear.
  bevel(p, A, 0, 0.029, 0.177, wide * 0.52, 0.012, 0.007, 0.13, false);

  // Exposed edges of the coating and latch screws on the rear housing.
  for(const side of [-1,1]){
    box(p,_modelTint(pale,gray,.45),side*wide*.51,.046,-.016,.002,.003,.218);
    box(p,edge,side*wide*.506,.046,-.033,.0022,.0033,.038);
    for(let j=0;j<2;j++){
      _pipe(p,black,.012-j*.028,.166,.006,.005,true,side*.039);
      _pipe(p,gray,.012-j*.028,.169,.0034,.002,true,side*.039);
    }
  }
  // Trigger guard (angled box).
  var tg = box(p, gray, 0, -0.148, 0.058, 0.068, 0.186, 0.084);
  tg.rotation.x = -0.29;
  for (var j = 0; j < 5; j++) {
    var g = box(p, black, 0, -0.105 - j * 0.027, 0.049 + j * 0.008,
                0.073, 0.011, 0.086);
    g.rotation.x = -0.29;
  }

  // Charging handle & bolt-release.
  box(p, black, 0, -0.132, -0.026, 0.03, 0.013, 0.123);
  box(p, black, 0, -0.102, -0.072, 0.026, 0.066, 0.016);
  var release = box(p, edge, 0, -0.102, -0.012, 0.013, 0.048, 0.01);
  release.rotation.x = -0.31;

  // Small rivets on the receiver sides.
  for (var a = -1; a <= 1; a += 2) {
    _screw(p, edge, a * (wide * 0.5 + 0.002), -0.04, 0.05, 0.005, a * 0.4);
    _screw(p, edge, a * (wide * 0.5 + 0.002), -0.04, -0.09, 0.005, a * 0.4);
    _screw(p, edge, a * (wide * 0.5 + 0.002), 0.02, -0.03, 0.005, a * 0.4);
  }
}

/**
 * Build the stock and rear assembly.
 */
function _wpStock(p, black, gray, pale, edge) {
  // Stock base.
  bevel(p, black, 0, -0.017, 0.19, 0.082, 0.102, 0.28);

  // Stock cheek rest.
  bevel(p, gray, 0, -0.045, 0.346, 0.105, 0.17, 0.141);

  // Butt pad.
  bevel(p, black, 0, -0.046, 0.428, 0.12, 0.194, 0.036);

  // Sling point detail.
  bevel(p, pale, 0, 0.026, 0.26, 0.092, 0.057, 0.22);

  // Ribbed grip section.
  for (var j = 0; j < 5; j++) {
    var r = box(p, black, 0, -0.061, 0.304 + j * 0.021, 0.108, 0.073, 0.012);
    r.rotation.x = 0.26;
  }

  // Rear sling loop.
  box(p, edge, 0, -0.09, 0.44, 0.04, 0.02, 0.012);
  box(p, edge, 0, -0.09, 0.45, 0.04, 0.02, 0.012);
}

/**
 * Build the fore-end / handguard.
 */
function _wpFore(p, wide, len, fy, black, gray, pale, A, edge) {
  var l = len - 0.149;

  // Rear collar.
  bevel(p, gray, 0, fy, -0.16 - l * 0.5, wide * 0.95, 0.098, l + 0.043);

  // Main fore-end.
  bevel(p, pale, 0, fy + 0.01, -0.16 - l * 0.5, wide * 1.04, 0.086, l);

  // Front cap.
  bevel(p, black, 0, fy, -len - 0.008, wide * 1.08, 0.12, 0.047);

  // Accent ring.
  bevel(p, A, 0, fy, -len + 0.027, wide * 1.074, 0.12, 0.02);

  // Vent slots.
  var ventCount = Math.floor(l / 0.035 - 1);
  for (var j = 0; j < ventCount; j++) {
    var v = box(p, black, 0, fy + 0.02, -0.18 - j * 0.035,
                wide * 1.05, 0.023, 0.023);
    v.rotation.x = -0.27;
    box(p, gray, 0, fy - 0.038, -0.18 - j * 0.035,
        wide * 0.99, 0.044, 0.019);
  }

  // Side ventilation slots (right and left).
  for (var a = -1; a <= 1; a += 2) {
    var sx = a * (wide / 2 + 0.004);
    for (var k = 0; k < 4; k++) {
      _groove(p, black, sx, fy + 0.01, -0.2 - k * 0.03, 0.007, 0.03, 0.05);
    }
  }

  // Hand stop (smaller).
  for (var s = -1; s <= 1; s += 2) {
    _screw(p, edge, s * (wide * 0.5), fy - 0.03, -len + 0.04, 0.006, s * 0.5);
  }
}

/**
 * Build the side details (ejection port, bolt handle, decorative plates).
 */
function _wpSideDetails(p, slide, wide, A, mid, edge, black) {
  for (var a = -1; a <= 1; a += 2) {
    var x = a * (wide / 2 + 0.004);

    // Ejection port panel.
    box(p, black, x, 0.014, 0.006, 0.007, 0.043, 0.15);

    // Bolt carrier track.
    box(slide, mid, x + 0.002 * a, 0.013, 0.023, 0.01, 0.028, 0.096);

    // Accent strip.
    box(p, A, x, -0.016, -0.124, 0.011, 0.059, 0.069);

    // Bolt handle cuts.
    for (var j = 0; j < 3; j++) {
      var c = box(p, black, x + 0.007 * a, -0.017,
                  -0.142 + j * 0.017, 0.003, 0.036, 0.009);
      c.rotation.x = 0.38;
    }

    // Rivets.
    _bolt(p, x, -0.032, 0.096);
    _bolt(p, x, 0.032, 0.109);
    _bolt(p, x, -0.046, -0.057);

    // Micro-screws along the lower edge.
    for (var k = 0; k < 5; k++) {
      box(p, edge, x + 0.003 * a, -0.048,
          -0.034 + k * 0.01, 0.002, 0.01, 0.004);
    }
  }
}

/**
 * Build the top rail.
 */
function _wpRail(p, rail, len, black, gray) {
  var rl = rail;
  box(p, black, 0, 0.061, 0.126 - rl / 2, 0.055, 0.022, rl);
  var teeth = Math.floor(rl / 0.019);
  for (var j = 0; j < teeth; j++) {
    box(p, gray, 0, 0.076, 0.122 - j * 0.019, 0.071, 0.012, 0.012);
  }
}

/**
 * Build the magazine group. Returns the outer `mag` group and the
 * inner `magBlock` (for positioning the actual box).
 */
function _wpMagazine(root, i, w, black, gray, pale, A, edge) {
  var mag = group(root);
  mag.position.set(0, -0.062, -0.14);
  var magBlock = group(mag);

  var ml = [0.206, 0.238, 0.14, 0.12, 0.179][i];
  if (w.mag === 1) ml *= 1.26;
  else if (w.mag === 2) ml *= 0.85;

  if (i === 4) {
    // Plasma weapon has a cylindrical energy cell.
    _modelCylinder(magBlock, black, 0, -0.09, 0, 0.091, 0.18);
    for (var j = 0; j < 4; j++) {
      _modelCylinder(magBlock, A, 0, -0.04 - j * 0.039, 0,
          0.094, 0.012, 1, 16, false);
    }
    // Energy indicator ring.
    _modelCylinder(magBlock, __MODELS_CFG.gun.plasma, 0, -0.01, 0, 0.093, 0.014, 1, 16, false);
  } else {
    var mw = i === 1 ? 0.06 : 0.077;
    bevel(magBlock, gray, 0, -ml * 0.45, 0, mw, ml, 0.106, 0.08);
    bevel(magBlock, w.mag === 2 ? edge : A, 0, -ml * 0.94, 0,
          mw + 0.012, 0.033, 0.116);
    for (var k = 0; k < 3; k++) {
      box(magBlock, black, 0, -ml * 0.51, -0.029 + k * 0.029,
          mw + 0.002, ml * 0.53, 0.013);
    }
    // Witness holes.
    for (var e = 0; e < 5; e++) {
      _modelCylinder(magBlock, edge, mw * 0.5 + 0.001, -ml * (0.15 + e * 0.15), 0.0,
          0.006, 0.004, 1, 6, false).rotation.z = HALF;
    }
  }
  magBlock.rotation.x = i === 1 ? 0.07 : 0.19;

  return mag;
}

/**
 * Build the optic assembly. `optic` = 0, 1, 2, or 3.
 * Returns `oy` (the optic-y offset, used for aiming).
 */
function _wpOptic(p, i, w, len, black, gray, mid, A, edge) {
  var optic = w.optic;
  var oy = [0.108, 0.147, 0.155, 0.163][optic];

  if (optic > 1) {
    // Scope (2 = red-dot/holo, 3 = long scope).
    var rr = optic === 3 ? 0.061 : 0.051;

    // Mount rings.
    for (var a = -1; a <= 1; a += 2) {
      bevel(p, black, 0, 0.104, a * 0.093, 0.071, 0.064, 0.043);
    }

    // Main tube + front + rear bell.
    _pipe(p, black, oy, -0.062, rr * 0.7, 0.372);
    _pipe(p, gray, oy, -0.232, rr, 0.142);
    _pipe(p, black, oy, 0.103, rr, 0.131);

    // Adjustment rings.
    for (var j = 0; j < 4; j++) {
      _pipe(p, j === 2 ? A : mid, oy, 0.127 - j * 0.012, rr + 0.002, 0.006);
    }

    // Elevation turret.
    _modelCylinder(p, gray, 0, oy + 0.047, -0.045, 0.031, 0.04);
    _modelCylinder(p, A, 0, oy + 0.067, -0.045, 0.032, 0.006);

    // Lenses.
    _pipe(p, 0x103044, oy, 0.169, rr * 0.79, 0.008);
    _pipe(p, 0x275360, oy, -0.307, rr * 0.84, 0.01);
    _pipe(p, 0x62adad, oy + 0.019, 0.175, 0.012, 0.003, false, -0.013);

  } else if (optic === 1) {
    // Reflex / red-dot.
    bevel(p, black, 0, 0.095, 0.037, 0.099, 0.046, 0.112);
    bevel(p, mid, 0, 0.112, 0.046, 0.093, 0.017, 0.077);

    for (var a2 = -1; a2 <= 1; a2 += 2) {
      var s = box(p, gray, a2 * 0.047, 0.15, 0.042, 0.012, 0.078, 0.038);
      s.rotation.z = a2 * 0.053;
      box(p, black, 0.047 * a2, 0.148, 0.056, 0.013, 0.062, 0.015);
      box(p, __MODELS_CFG.gun.bolt, 0.036 * a2, 0.11, 0.099,
          0.009, 0.006, 0.004, false);
      var wr = box(p, gray, a2 * 0.04, 0.193, 0.042, 0.014, 0.028, 0.037);
      wr.rotation.z = a2 * 0.72;
    }

    box(p, gray, 0, 0.2, 0.042, 0.067, 0.013, 0.038);
    box(p, black, 0, 0.2, 0.055, 0.067, 0.014, 0.014);
    _pipe(p, __MODELS_CFG.gun.heater, oy, 0.048, 0.002, 0.01, false);
    bevel(p, black, 0, 0.092, 0.097, 0.075, 0.025, 0.017);
    box(p, A, 0, 0.095, 0.108, 0.028, 0.005, 0.006, false);

  } else {
    // Iron sights.
    for (var a3 = -1; a3 <= 1; a3 += 2) {
      box(p, black, a3 * 0.022, 0.095, 0.116, 0.015, 0.047, 0.03);
      box(p, 0xf5ebbd, a3 * 0.022, 0.109, 0.132,
          0.007, 0.007, 0.005, false);
    }
    box(p, black, 0, 0.079, -len, 0.012, 0.068, 0.02);
    box(p, A, 0, 0.108, -len + 0.011, 0.008, 0.01, 0.005, false);
  }

  return oy;
}

/**
 * Build the barrel and muzzle brake.
 * Returns the updated muzzle z-position.
 */
function _wpBarrel(p, i, w, len, end, black, gray, mid, A, edge) {
  var muzzle = end;

  if (i === 4) {
    // Plasma weapon barrel: vented heat-sink + side rails.
    _pipe(p, black, 0, -0.439, 0.092, 0.42);
    for (var k = 0; k < 8; k++) {
      _pipe(p, k % 2 ? A : gray, 0, -0.43 - k * 0.027, 0.097, 0.015,
            !Boolean(k % 2));
    }
    for (var a = -1; a <= 1; a += 2) {
      bevel(p, __MODELS_CFG.gun.paleSet[w.paint], 0.103 * a, 0, -0.473,
            0.042, 0.148, 0.34);
    }
    _pipe(p, gray, 0, -0.644, 0.101, 0.058);

  } else {
    // Standard barrel.
    _pipe(p, black, 0, -len - 0.081, 0.024, 0.179);
    _pipe(p, gray, 0, -len - 0.067, 0.028, 0.053);
  }

  // Barrel attachments.
  if (w.barrel === 2) {
    // Extended barrel with cooling sleeve.
    muzzle -= 0.214;
    _pipe(p, black, 0, end - 0.097, 0.045, 0.243);
    for (var j = 0; j < 4; j++) {
      _pipe(p, gray, 0, end - 0.037 - j * 0.035, 0.046, 0.006);
    }
  } else if (w.barrel === 1) {
    // Short / compact barrel.
    muzzle -= 0.089;
    bevel(p, black, 0, 0, end - 0.04, 0.087, 0.07, 0.111);
    for (var k2 = 0; k2 < 3; k2++) {
      box(p, mid, 0, 0, end - 0.014 - k2 * 0.03, 0.09, 0.04, 0.015);
    }
  } else if (w.barrel === 3) {
    // Suppressed barrel.
    muzzle -= 0.22;
    _pipe(p, mid, 0, end - 0.105, 0.027, 0.24);
    _pipe(p, A, 0, muzzle + 0.047, 0.032, 0.018);
    _pipe(p, black, 0, muzzle, 0.036, 0.071);
  } else {
    // Standard muzzle brake.
    muzzle -= 0.034;
    _pipe(p, black, 0, end, 0.032, 0.073);
    _pipe(p, A, 0, end + 0.027, 0.033, 0.008);
  }

  // Muzzle opening (dark plug).
  _pipe(p, __MODELS_CFG.gun.barrel, 0, muzzle - 0.006, 0.017, 0.007);

  return muzzle;
}

/**
 * Build the grip and trigger.
 */
function _wpGrip(p, w, i, len, black, gray, A) {
  var gripZ = i === 1 ? -0.243 : -0.317;

  if (w.grip === 1) {
    // Raised / reinforced grip.
    bevel(p, black, 0, -0.123, gripZ, 0.075, 0.171, 0.075);
    bevel(p, A, 0, -0.199, gripZ, 0.08, 0.019, 0.083);
  } else if (w.grip === 2) {
    // Angled / forward grip.
    bevel(p, black, -0.061, -0.023, -len + 0.097, 0.06, 0.055, 0.132);
    _pipe(p, 0xff172d, -0.023, -len + 0.023, 0.012, 0.012, false, -0.066);
  }

  return gripZ;
}

/**
 * Build the sleeve / arm / glove assembly for one hand.
 * @param {object} g — parent group (hand or right)
 * @param {number} a — side (-1 for left hand, +1 for right hand)
 */
function _wpSleeve(g, a) {
  var black = __MODELS_CFG.gun.black;
  var glove = __MODELS_CFG.gun.glove;
  var sleeve = __MODELS_CFG.gun.sleeve;
  var joint = __MODELS_CFG.gun.joint;
  var leather = __MODELS_CFG.gun.leather;
  var leatherL = __MODELS_CFG.gun.leatherL;
  var dark = __MODELS_CFG.gun.dark;
  var A = __MODELS_CFG.gun.paleSet[2]; // uses red accent for sleeve detail

  // Glove body (padded grip).
  bevel(g, glove, 0, -0.008, 0, 0.116, 0.113, 0.148, 0.29);

  // Fingers wrapping the grip.
  for (var j = 0; j < 4; j++) {
    var f = bevel(g, j === 1 ? leatherL : leather,
                  0.033 * a, 0.025, -0.066 + j * 0.038,
                  0.099, 0.077, 0.034, 0.23);
    f.rotation.z = a * 0.49;
    bevel(g, dark, 0.074 * a, 0.038, -0.067 + j * 0.038,
          0.021, 0.049, 0.032);
  }

  // Curved edge of each leather knuckle and its inset seam.
  for(let j=0;j<4;j++){
    const z=-.066+j*.038;
    const pad=bevel(g,glove,.064*a,.049,z,.049,.048,.03,.24);
    pad.rotation.z=a*(.44-j*.058);
    box(g,leatherL,.076*a,.064,z,.014,.006,.018);
  }
  // Thumb wrap.
  var thumb = bevel(g, leatherL, 0.055 * a, -0.037, 0.013,
                    0.039, 0.043, 0.128);
  thumb.rotation.x = 0.42;

  // Wrist joint.
  _modelRod(g, black, [0, -0.034, 0.022], [a * 0.045, -0.078, 0.119], 0.068, 9);
  _modelRod(g, sleeve, [a * 0.029, -0.076, 0.09],
                  [a * 0.198, -0.181, 0.42], 0.087, 9);

  // Rolled-up sleeve cuff.
  _modelRod(g, A, [a * 0.038, -0.076, 0.105],
           [a * 0.052, -0.09, 0.135], 0.09, 10);
  _modelRod(g, black, [a * 0.061, -0.09, 0.14],
                 [a * 0.077, -0.113, 0.17], 0.094, 10);

  // Elbow section.
  _modelRod(g, joint, [a * 0.079, -0.113, 0.174],
                 [a * 0.162, -0.176, 0.352], 0.097, 9);
}

/**
 * Build the muzzle flash group.
 */
function _wpFlash(root, muzzle, i) {
  var flash = group(root, 0, 0, muzzle - 0.023);

  // Radial spikes.
  for (var j = 0; j < 6; j++) {
    var f = group(flash);
    f.rotation.z = j * PI / 3;
    mesh(f, diamond, i === 4 ? (j % 2 ? 0x68dfff : 0xe7fbff) :
         (j % 2 ? __MODELS_CFG.gun.flashMid : __MODELS_CFG.gun.flashHot),
         0, 0.069, -0.064, 0.023, 0.098, 0.067, false);
  }

  // Central core.
  mesh(flash, diamond, i === 4 ? 0xd5f9ff : __MODELS_CFG.gun.flashAim,
       0, 0, -0.1, 0.07, 0.07, 0.26, false);

  // Halo.
  halo(flash, 0, 0, 0,
       i === 4 ? __MODELS_CFG.gun.plasma : __MODELS_CFG.gun.flash, 0.85);

  flash.visible = false;
  return flash;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 4 — WEAPON DISPATCH (main entry)
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Build a full weapon model + hands.
 * @param {number} i — weapon index (0-4)
 * @param {boolean} [arms=true] — whether to include hands
 * @returns {{root, mag, slide, hand, right, flash, oy, muzzle, gripZ, handY, w}}
 */
function weaponModel(i, arms) {
  if (arms === undefined) arms = true;

  i = _modelWeaponIndex(i);
  var w = _modelWeaponStats(stats(i));
  var black = __MODELS_CFG.gun.black;
  var gray = __MODELS_CFG.gun.gray;
  var mid = __MODELS_CFG.gun.mid;
  var pale = __MODELS_CFG.gun.paleSet[w.paint];
  var A = w.accent;
  var edge = __MODELS_CFG.gun.edge;
  var root = group();
  var p = group(root);
  var slide = group(root);
  var hand = group(root);
  var right = group(root);

  var len = __MODELS_CFG.gun.lengths[i];
  var end = -len - 0.16;
  var wide = i === 4 ? 0.135 : 0.097;
  var fy = i === 4 ? -0.027 : 0;

  // ── Receiver ──────────────────────────────────────────────────────────────
  _wpReceiver(p, wide, len, black, pale, A, gray, edge);

  // ── Stock ─────────────────────────────────────────────────────────────────
  _wpStock(p, black, gray, pale, edge);

  // ── Magazine ──────────────────────────────────────────────────────────────
  var mag = _wpMagazine(root, i, w, black, gray, pale, A, edge);

  // ── Fore-end ──────────────────────────────────────────────────────────────
  _wpFore(p, wide, len, fy, black, gray, pale, A, edge);

  // ── Side details ──────────────────────────────────────────────────────────
  _wpSideDetails(p, slide, wide, A, mid, edge, black);

  // ── Slide block (for bolt-action) ─────────────────────────────────────────
  box(slide, black, 0.074, 0.025, 0.054, 0.084, 0.026, 0.031);
  bevel(slide, A, 0.115, 0.025, 0.054, 0.029, 0.036, 0.046);

  if (i === 3) {
    // Bolt handle for the sniper rifle.
    _bolt(slide, 0.128, 0.024, 0.054, 0.023);
    _pipe(p, black, -0.072, -0.53, 0.031, 0.27);
  }

  if (i === 2) {
    // Pump / drum detail for the shotgun / LMG.
    _pipe(p, gray, -0.081, -0.42, 0.037, 0.5);
    bevel(slide, black, 0, -0.065, -0.354, 0.13, 0.099, 0.206);
    for (var k = 0; k < 9; k++) {
      bevel(slide, A, 0, -0.064, -0.435 + k * 0.021,
            0.134, 0.101, 0.01);
    }
  }

  // ── Barrel ────────────────────────────────────────────────────────────────
  var muzzle = _wpBarrel(p, i, w, len, end, black, gray, mid, A, edge);

  // ── Rail ──────────────────────────────────────────────────────────────────
  var rail = i === 4 ? 0.36 : len + 0.089;
  _wpRail(p, rail, rail, black, gray);
  _artWeapon(p, i, w, wide, len, fy);

  // ── Optic ─────────────────────────────────────────────────────────────────
  var oy = _wpOptic(p, i, w, len, black, gray, mid, A, edge);

  // ── Grip ──────────────────────────────────────────────────────────────────
  var gripZ = _wpGrip(p, w, i, len, black, gray, A);

  // ── Arms ──────────────────────────────────────────────────────────────────
  if (arms) {
    _wpSleeve(hand, -1);
    _wpSleeve(right, 1);
    _artGlove(hand, -1);
    _artGlove(right, 1);
    right.position.set(0.03, -0.148, 0.063);
    hand.position.set(-0.05, w.grip === 1 ? -0.136 : -0.084, gripZ);

    hand.userData.finish=right.userData.finish=ridgeFinish.fabric;
    batch(hand, false, false);
    batch(right, false, false);
  }

  p.userData.finish=mag.userData.finish=slide.userData.finish=ridgeFinish.alloy;
  batch(p, false, false);
  batch(mag, false, false);
  batch(slide, false, false);

  // ── Muzzle flash ──────────────────────────────────────────────────────────
  var flash = _wpFlash(root, muzzle, i);
  _modelTag(root, "weapon", String(i));
  _modelName(p, "weapon.shell");
  _modelName(mag, "weapon.mag");
  _modelName(slide, "weapon.slide");
  _modelName(hand, "weapon.hand");
  _modelName(right, "weapon.right");
  _modelName(flash, "weapon.flash");

  return {
    root: root,
    mag: mag,
    slide: slide,
    hand: hand,
    right: right,
    flash: flash,
    oy: oy,
    muzzle: muzzle,
    gripZ: gripZ,
    handY: hand.position.y,
    w: w,
  };
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 5 — ENEMY SHARED PARTS
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Build the humanoid torso (used by all non-drone enemies).
 */
function _enTorso(core, skin, black, metal, hot, heavy, boss, sniper) {
  // Main chest.
  bevel(core, black, 0, 1.08, 0, 0.526, 0.67, 0.39, 0.2);

  // Outer armor plate.
  bevel(core, skin, 0, 1.254, 0.041, 0.645, 0.398, 0.427, 0.25);

  // Chest plate insert.
  bevel(core, metal, 0, 1.198, 0.219, 0.463, 0.29, 0.132, 0.16);

  // Hot eye bar.
  bevel(core, hot, 0, 1.24, 0.293, 0.177, 0.054, 0.03, 0.13, false);

  // Waist.
  bevel(core, black, 0, 0.875, 0, 0.61, 0.143, 0.43);

  // Side plates & hose.
  for (var a = -1; a <= 1; a += 2) {
    box(core, metal, a * 0.232, 0.911, 0.207, 0.129, 0.15, 0.077);

    // Backpack / power unit.
    bevel(core, black, a * 0.122, 1.28, -0.228, 0.22, 0.517, 0.268);
    box(core, hot, a * 0.122, 1.31, -0.367, 0.044, 0.27, 0.021, false);

    // Small tubing detail on the sides.
    _screw(core, metal, a * 0.258, 1.05, 0.11, 0.014, 0);
    _screw(core, metal, a * 0.258, 0.92, 0.11, 0.014, 0);
    _screw(core, metal, a * 0.258, 0.92, -0.11, 0.014, 0);
  }

  // Neck joint.
  _modelCylinder(core, black, 0, 1.471, 0, 0.14, 0.221);

  // Head.
  bevel(core, black, 0, 1.688, 0, 0.454, 0.433, 0.428, 0.26);
  bevel(core, skin, 0, 1.81, -0.014, 0.476, 0.248, 0.456, 0.26);

  // Visor.
  bevel(core, black, 0, 1.7, 0.203, 0.47, 0.151, 0.093, 0.24);
  bevel(core, hot, 0, 1.706, 0.253, 0.414, 0.068, 0.018, 0.2, false);
  box(core, __MODELS_CFG.enemy.eye, 0, 1.708, 0.266, 0.25, 0.022, 0.014, false);

  // Recessed mask, paired respirator vents and cheek guards.
  bevel(core,metal,0,1.56,.199,.208,.124,.091,.18);
  for(const side of [-1,1]){
    bevel(core,skin,side*.164,1.59,.195,.089,.129,.072,.15).rotation.z=side*.19;
    box(core,hot,side*.176,1.722,.269,.032,.01,.006,false);
    for(let n=0;n<3;n++)box(core,black,side*.048,1.531+.03*n,.247,.073,.012,.014);
  }
  // Sniper scope wire (antenna).
  if (sniper) {
    _modelCylinder(core, black, -0.256, 1.86, 0, 0.016, 0.63);
  }

  // Boss extra plating.
  if (boss) {
    for (var b = -1; b <= 1; b += 2) {
      box(core, metal, b * 0.34, 1.69, -0.137, 0.212, 0.48, 0.41);
      box(core, hot, b * 0.34, 1.755, 0.077, 0.124, 0.18, 0.031, false);
    }
  }

  // Heavy extra shoulder pads.
  if (heavy && !boss) {
    for (var c = -1; c <= 1; c += 2) {
      box(core, metal, c * 0.28, 1.55, 0.02, 0.19, 0.11, 0.35);
    }
  }
}

/**
 * Build one leg (as a group) at the given side.
 */
function _enLeg(root, side, skin, black, metal) {
  var leg = group(root, 0.166 * side, 0.839, 0);

  // Thigh.
  bevel(leg, metal, 0, -0.205, 0, 0.219, 0.421, 0.249);

  // Shin.
  bevel(leg, black, 0, -0.553, -0.034, 0.201, 0.45, 0.232);

  // Knee armor.
  bevel(leg, skin, 0, -0.482, 0.076, 0.217, 0.27, 0.174, 0.26);

  // Foot.
  bevel(leg, black, 0, -0.747, 0.045, 0.244, 0.16, 0.39);

  // Small bolts along the shin.
  for (var j = 0; j < 3; j++) {
    _screw(leg, metal, side * 0.09, -0.6 - j * 0.06, -0.06,
           0.011, side * 0.4);
  }

  _artLeg(leg, side, skin);
  _modelName(leg, side < 0 ? "enemy.leg.left" : "enemy.leg.right");
  // Rigid knee caps and toe plates move with the corresponding bones.
  _modelRod(leg,black,[-.115,-.396,0],[.115,-.396,0],.088,8);
  _modelRod(leg,skin,[side*.113,-.396,0],[side*.129,-.396,0],.059,8);
  bevel(leg,black,0,-.806,.045,.243,.047,.398,.14);
  return leg;
}

/**
 * Build one arm (as part of the shared arms group).
 */
function _enArm(arms, side, skin, black, metal, heavy, sniper) {
  var x = side * 0.371;

  // Upper arm.
  bevel(arms, heavy ? skin : metal, x, 1.288, 0,
        heavy ? 0.36 : 0.212,
        heavy ? 0.37 : 0.265,
        heavy ? 0.469 : 0.31,
        0.25);
  if (heavy) box(arms, black, x, 1.51, 0, 0.323, 0.079, 0.35);

  // Elbow joint.
  _modelRod(arms, metal, [x, 1.252, 0], [x, 1.045, 0.139], 0.115);

  // Forearm.
  _modelRod(arms, black, [x, 1.06, 0.139],
                   [-0.09, 1.248, 0.433 + 0.19 * side], 0.101);

  // Extra detail: small panel on upper arm.
  _screw(arms, metal, x, 1.34, 0.12, 0.014, side * 0.3);
  _screw(arms, metal, x, 1.24, 0.12, 0.014, side * 0.3);
}

/**
 * Build the shared weapon arm (the "gun arm" that holds the primary weapon).
 */
function _enWeaponArm(arms, skin, black, metal, hot, heavy, sniper) {
  // Main gun housing.
  bevel(arms, black, -0.12, 1.299, 0.46, 0.197, 0.232, 0.66);

  // Gun body.
  bevel(arms, skin, -0.12, 1.325, 0.617, 0.204, 0.165, 0.369);

  // Barrel.
  var l = sniper ? 0.76 : 0.27;
  _modelRod(arms, metal, [-0.12, 1.354, 0.747],
                   [-0.12, 1.354, 0.75 + l], heavy ? 0.124 : 0.058);
  _modelRod(arms, hot, [-0.12, 1.354, 0.74 + l],
                 [-0.12, 1.354, 0.76 + l], heavy ? 0.094 : 0.039, 8, false);

  // Sniper scope.
  if (sniper) {
    _modelRod(arms, black, [-0.12, 1.482, 0.28],
                     [-0.12, 1.482, 0.716], 0.074);
  }
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 6 — ENEMY TYPES
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Build a drone (flying enemy).
 */
function _enDrone(root, body, core, rot, hot, black, metal, skin) {
  // Main chassis.
  bevel(core, black, 0, 0, 0, 0.74, 0.46, 0.54, 0.24);

  // Top shell.
  bevel(core, skin, 0, 0.113, 0, 0.81, 0.266, 0.55, 0.31);

  // Central eye.
  mesh(core, sph, hot, 0, 0, 0.245, 0.164, 0.155, 0.132, false);
  halo(body, 0, 0, 0.362, hot, 0.68);

  // Side pods + rotor rings.
  for (var a = -1; a <= 1; a += 2) {
    // Wing arm.
    box(core, metal, 0.5 * a, 0, 0, 0.4, 0.12, 0.19);

    // Rotor ring.
    _modelCylinder(core, black, 0.7 * a, 0.06, 0, 0.29, 0.12, 1, 10);
    _modelCylinder(core, hot, 0.7 * a, 0.02, 0, 0.304, 0.033, 1, 10, false);

    // Rotor blade (animated by game.js).
    var rotor = box(body, metal, 0.7 * a, 0.153, 0, 0.72, 0.041, 0.086);
    _modelName(rotor, a < 0 ? "drone.rotor.left" : "drone.rotor.right");
    rot.push(rotor);
  }

  // Additional hull detail: vent slits on the underside.
  for (var j = 0; j < 3; j++) {
    box(core, metal, 0, -0.21, 0.15 - j * 0.08, 0.45, 0.03, 0.05);
  }

  // Small antenna.
  _modelCylinder(core, metal, -0.2, 0.26, -0.1, 0.012, 0.14);
}

/**
 * Build a humanoid enemy (guard, rush, sniper, heavy, boss).
 */
function _enHumanoid(root, body, core, arms, legs, skin, black, metal, hot,
                     heavy, boss, sniper) {
  _enTorso(core, skin, black, metal, hot, heavy, boss, sniper);

  // Legs (one group each).
  _enRig(root,legs,skin,black,metal);

  // Arms.
  _enArm(arms, -1, skin, black, metal, heavy, sniper);
  _enArm(arms, 1, skin, black, metal, heavy, sniper);

  // Shared weapon arm.
  _enWeaponArm(arms, skin, black, metal, hot, heavy, sniper);

  // Additional detail: knee bolts and backpack vents.
  for (var a = -1; a <= 1; a += 2) {
    _screw(core, metal, a * 0.24, 1.5, 0.09, 0.011, 0);
    _screw(core, metal, a * 0.24, 1.35, 0.09, 0.011, 0);
  }
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 7 — ENEMY MODEL DISPATCH
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Build an enemy model by type.
 * @param {string} type — "guard" | "rush" | "drone" | "sniper" | "heavy" | "boss"
 * @returns {{root, body, legs, arms, rot, size, flare}}
 */
function enemyModel(type) {
  var root = group();
  var body = group(root);
  var core = group(body);
  var arms = group(body);
  var legs = [];
  var rot = [];

  var drone = type === "drone";
  var boss = type === "boss";
  var heavy = boss || type === "heavy";
  var sniper = type === "sniper";

  // ── Palette selection ─────────────────────────────────────────────────────
  var skin = boss   ? __MODELS_CFG.enemy.boss
           : sniper ? __MODELS_CFG.enemy.sniper
           : heavy  ? __MODELS_CFG.enemy.heavy
           : type === "rush" ? __MODELS_CFG.enemy.rush
           : __MODELS_CFG.enemy.guard;

  var black = __MODELS_CFG.enemy.black;
  var metal = __MODELS_CFG.enemy.metal;
  var hot   = __MODELS_CFG.enemy.hot;
  var kind = _modelEnemyKind(type);
  core.userData.finish=arms.userData.finish=ridgeFinish.alloy;

  // ── Size scale ────────────────────────────────────────────────────────────
  var size = boss ? 2.12 : heavy ? 1.26 : sniper ? 1.07 : 1;

  // ── Dispatch ──────────────────────────────────────────────────────────────
  if (drone) {
    _enDrone(root, body, core, rot, hot, black, metal, skin);
    _artDrone(core, skin);
  } else {
    _enHumanoid(root, body, core, arms, legs, skin, black, metal, hot,
                heavy, boss, sniper);
    _artHumanoid(core, arms, kind, skin);
    batch(arms, false, true);
  }

  batch(core, false, true);

  root.scale.setScalar(size);

  // ── Flare (muzzle-light ghost, toggled by game.js) ────────────────────────
  var flare = halo(
    body,
    drone ? 0 : -0.12,
    drone ? 0 : 1.35,
    drone ? 0.34 : sniper ? 1.52 : 1.04,
    __MODELS_CFG.enemy.flare,
    1.5
  );
  flare.visible = false;
  _modelTag(root, "enemy", kind);
  _modelName(body, "enemy.body");
  _modelName(core, "enemy.core");
  _modelName(arms, "enemy.arms");
  _modelName(flare, "enemy.flare");

  return {
    root: root,
    body: body,
    legs: legs,
    arms: arms,
    rot: rot,
    size: size,
    flare: flare,
  };
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 8 — DEVICE TYPES
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Build a barrel (explosive prop).
 */
function _devBarrel(root, b) {
  _modelCylinder(b, __MODELS_CFG.device.barrelRed, 0, 0.61, 0, 0.43, 1.22, 1, 14);

  // Bands.
  var bands = [0.07, 0.365, 0.861, 1.19];
  for (var i = 0; i < bands.length; i++) {
    _modelCylinder(b, __MODELS_CFG.device.barrelBand, 0, bands[i], 0, 0.456, 0.061, 1, 14);
  }

  // Hot glow stripe.
  _modelCylinder(b, __MODELS_CFG.device.barrelGlow, 0, 0.62, 0, 0.44, 0.177, 1, 14, false);

  // Small hazard label (dark patch).
  box(b, __MODELS_CFG.device.barrelBand, 0, 0.75, 0.435, 0.3, 0.28, 0.015);
  box(b, 0xffb020, 0, 0.75, 0.443, 0.19, 0.06, 0.008, false);

  // Cap detail.
  _modelCylinder(b, __MODELS_CFG.device.barrelBand, 0, 1.26, 0, 0.24, 0.08, 1, 12);
}

/**
 * Build a pickup drop.
 */
function _devDrop(root, b) {
  bevel(b, __MODELS_CFG.device.dropBody, 0, 0.24, 0, 0.74, 0.45, 0.52);
  box(b, __MODELS_CFG.device.dropTrim, 0, 0.24, 0, 0.126, 0.31, 0.535, false);
  box(b, __MODELS_CFG.device.dropTrim, 0, 0.24, 0, 0.36, 0.115, 0.536, false);

  // Extra inner glow panel.
  box(b, 0x9bf7e7, 0, 0.24, 0.24, 0.44, 0.03, 0.008, false);
  box(b, 0x9bf7e7, 0, 0.24, -0.24, 0.44, 0.03, 0.008, false);
}

/**
 * Build a jammer / hold / collect / exit tower.
 */
function _devTower(root, b, float, k, hold, exit, hold_radius, color) {
  color = color === undefined ? (k ? __MODELS_CFG.device.jamGlow : __MODELS_CFG.device.exitGlow) : color;
  // Base plinth.
  _modelCylinder(b, __MODELS_CFG.device.jamBody, 0, 0.18, 0, 0.74, 0.36, 1, 8);
  _modelCylinder(b, color,
      0, 0.342, 0, 0.76, 0.062, 1, 8, false);

  // Tower body.
  bevel(b, __MODELS_CFG.device.jamTower, 0, 1.036, 0, 1.07, 1.454, 0.79);

  // Tower poles (left & right).
  for (var a = -1; a <= 1; a += 2) {
    _modelCylinder(b, __MODELS_CFG.device.jamBand, 0.396 * a, 1.74, 0, 0.049, 1.33);
    _modelCylinder(b, color,
        0.396 * a, 2.4, 0, 0.069, 0.154, 1, 6, false);
  }

  // Horizontal bands.
  for (var j = 0; j < 4; j++) {
    box(b, color,
        0, 0.684 + j * 0.233, 0, 0.71, 0.084, 0.815, false);
  }

  // Ring on the ground.
  if (exit || hold) {
    var radius = exit ? 2.85 : hold_radius;
    var count = _modelQuality().ringSegments;
    for (var r = 0; r < count; r++) {
      var angle = TAU * r / count;
      var ring = box(
        b, color,
        Math.sin(angle) * radius, 0.065, Math.cos(angle) * radius,
        radius * 0.116 * 42 / count, 0.1, 0.132, false
      );
      ring.rotation.y = angle;
    }
  }

  // Floating diamond (collected/held objective marker).
  mesh(float, diamond,
       color,
       0, 0, 0, 0.338, 0.49, 0.338, false);

  // Halo.
  halo(root, 0, k ? 2.21 : 1.21, 0,
       color, 1.5);
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 9 — DEVICE MODEL DISPATCH
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Build an interactive device by type.
 * @param {string} type — "barrel" | "jam" | "drop" | "hold" | "collect" | "exit"
 * @returns {{root, float}}
 */
function deviceModel(type) {
  var root = group();
  var b = group(root);
  var float = group(root);
  var k = type === "jam";
  var kind = _modelDeviceKind(type);
  var c = _modelDeviceColor(kind);

  if (type === "barrel") {
    _devBarrel(root, b);
    _artBarrel(b);
  } else if (type === "drop") {
    _devDrop(root, b);
    _artDrop(b);
  } else {
    _devTower(root, b, float, k, type === "hold", type === "exit", 5.25, c);
    _artTower(b, float, kind, c);
  }

  b.userData.finish=ridgeFinish.steel;
  batch(b, false);
  _modelTag(root, "device", kind);
  _modelName(b, "device.shell");
  _modelName(float, "device.float");
  return { root: root, float: float };
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 10 — DROPSHIP
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Build the extraction dropship.
 * @param {THREE.Scene} scene
 * @returns {{root, fly}}
 */
function dropship(scene) {
  var root = group(scene);
  var hull = group(root);
  var fans = [];

  var rim   = __MODELS_CFG.ship.rim;
  var body  = __MODELS_CFG.ship.body;
  var trim  = __MODELS_CFG.ship.trim;
  var glass = __MODELS_CFG.ship.glass;

  // ── Fuselage ──────────────────────────────────────────────────────────────
  bevel(hull, body, 0, -.62, 0, 2.1, .34, 5.25, .2);
  bevel(hull, body, 0, .66, 0, 2.1, .29, 5.25, .2);
  bevel(hull, body, 0, 0, -1.72, 2.1, 1.38, 1.82, .2);
  bevel(hull, body, 0, 0, 2.21, 2.1, 1.38, .82, .2);
  bevel(hull, body, -.92, 0, .23, .26, 1.38, 3.25, .2);
  bevel(hull, body, .92, 0, -.62, .26, 1.38, 1.44, .12);
  box(hull, 0x18272b, -.62, -.17, 1.08, .11, .75, 1.25);
  box(hull, 0x7affd9, 0, .43, 1.12, .72, .045, .12,false);
  box(hull, rim, 1.22, -.53, 1.12, .44, .09, 1.32);
  var hatch=group(root,1.10,0,1.12);
  bevel(hatch, body, 0,0,0,.17,1.28,1.48,.13);
  box(hatch,glass,.095,.22,0,.035,.43,.70);
  box(hatch,rim,.11,-.23,0,.04,.10,.55);
  batch(hatch,false,false);
  bevel(hull, trim, 0, 0.24, -2.62, 1.93, 1.11, 1.34, 0.31);
  bevel(hull, glass, 0, 0.22, -3.15, 1.82, 0.81, 1.38, 0.25);
  bevel(hull, trim, 0, -0.254, -3.19, 1.85, 0.54, 1.59, 0.23);

  // Tail fin.
  var fin = bevel(hull, body, 0, 0.69, 3.54, 0.67, 0.68, 3.9, 0.26);
  fin.rotation.x = -0.26;
  var finTip = bevel(hull, rim, 0, 1.36, 5.04, 0.23, 1.84, 0.93, 0.12);
  finTip.rotation.x = -0.3;
  box(hull, body, 0, 1.4, 5.33, 3.3, 0.16, 1.02);

  // Wings.
  box(hull, trim, 0, 0.42, -0.33, 8.48, 0.29, 1.74);
  box(hull, rim,  0, 0.36, -1.14, 8.2, 0.23, 0.17);

  // ── Side nacelles & rotors ────────────────────────────────────────────────
  for (var a = -1; a <= 1; a += 2) {
    var x = a * 3.97;

    // Nacelle housing.
    bevel(hull, body, x, 0.44, -0.38, 1.29, 1.18, 3.21, 0.39);
    bevel(hull, rim,  x, 0.44, -1.34, 1.33, 1.21, 0.29, 0.39);

    // Rotor mast.
    _modelCylinder(hull, trim, x, 1.24, -0.41, 0.4, 0.79);
    _modelCylinder(hull, body, x, 1.65, -0.41, 0.51, 0.19);

    // Rotor blade.
    var blade = group(root, x, 1.78, -0.41);
    for (var i = 0; i < 3; i++) {
      var b = group(blade);
      b.rotation.y = TAU * i / 3;
      box(b, body, 1.59, 0, 0, 3.25, 0.062, 0.27);
      box(b, rim,  3.05, 0, 0, 0.28, 0.066, 0.288);
    }
    _modelName(blade, a < 0 ? "ship.rotor.left" : "ship.rotor.right");
    batch(blade, false, false);
    fans.push(blade);

    // Struts.
    if(a<0)box(hull, trim, 1.03 * a, 0.026, 0.13, 0.14, 1.21, 2.31);
    for (var j = 0; j < (a>0?1:2); j++) {
      box(hull, glass, 1.115 * a, 0.21, -0.37 + j * 0.94,
          0.04, 0.48, 0.777);
    }
    if(a<0)box(hull, rim, 1.119 * a, -0.27, 0.13, 0.05, 0.22, 1.91);

    // Landing skids.
    for (var s = -1; s <= (a>0?-1:1); s += 2) {
      _modelRod(hull, body, [0.72 * a, -0.38, s * 1.52],
                       [1.15 * a, -1.01, s * 1.52], 0.108);
    }
    _modelRod(hull, body, [1.15 * a, -1.01, -2.15],
                     [1.15 * a, -1.01, a>0?0.35:2.15], 0.089);

    // Antenna.
    _modelRod(hull, body, [0.25 * a, 0.64, -3.75],
                     [0.56 * a, -0.19, -3.85], 0.042);

    // Navigation lights.
    var color = a === 1 ? __MODELS_CFG.ship.left : __MODELS_CFG.ship.right;
    box(hull, color, a * 4.63, 0.43, -0.44, 0.144, 0.235, 0.36, false);
    halo(root, a * 4.69, 0.43, -0.44, color, 1.95);
  }

  // Belly lamp.
  box(hull, __MODELS_CFG.ship.lamp, 0, -0.53, -3.39, 0.74, 0.12, 0.43, false);
  halo(root, 0, -0.65, -3.52, __MODELS_CFG.ship.lampG, 2.2);

  _artShip(hull);
  hull.userData.finish=ridgeFinish.steel;
  batch(hull, false, false);
  _modelTag(root, "ship", "dropship");
  _modelName(hull, "ship.hull");

  // ── Flight animation ──────────────────────────────────────────────────────
  function fly(t, evac, dt) {
    // Absolute-time sampling keeps animation independent of FPS and seek order.
    if (!Number.isFinite(t)) return;
    t = Math.max(0, t);
    for (var f = 0; f < fans.length; f++) {
      fans[f].rotation.y = (t % (TAU / 36)) * (f ? 36 : -36);
    }

    var pose = _modelFlightPose(t);
    var validEvac = evac && Number.isFinite(evac.at) &&
      Number.isFinite(evac.x) && Number.isFinite(evac.z);
    var blend = validEvac ? _modelSmooth((t - evac.at) * 0.28) : 0;

    if (blend > 0) {
      // Anchor the unwrapped heading to the start of extraction, preventing
      // repeated full turns when blending after several orbital revolutions.
      var anchor = _modelFlightYaw(Math.max(0, evac.at));
      var targetYaw = 0.63 + Math.round((anchor - 0.63) / TAU) * TAU;
      pose.x = _modelMix(pose.x, evac.x, blend);
      pose.y = _modelMix(pose.y, (evac.height||8.7) + Math.sin(t * 2) * 0.24, blend);
      pose.z = _modelMix(pose.z, evac.z, blend);
      pose.pitch *= 1 - blend;
      pose.yaw = _modelMix(pose.yaw, targetYaw, blend);
      pose.roll = _modelMix(pose.roll, 0.04 * Math.sin(t), blend);
    }

    root.position.set(pose.x, pose.y, pose.z);
    root.rotation.set(pose.pitch, pose.yaw, pose.roll, "YXZ");
  }

  return { root: root, fly: fly, hatch: hatch };
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 11 — QUALITY, INPUT VALIDATION AND SCENE METADATA
// ═════════════════════════════════════════════════════════════════════════════

// A build-time quality policy, not distance-based LOD. Existing models are
// never rebuilt or mutated automatically. Low keeps the original silhouette.
const __MODELS_QUALITY = Object.freeze({
  low:    Object.freeze({ detail: 0, ringSegments: 24, radialCap: 8, radialBoost: 0 }),
  medium: Object.freeze({ detail: 1, ringSegments: 32, radialCap: 12, radialBoost: 0 }),
  high:   Object.freeze({ detail: 2, ringSegments: 42, radialCap: Infinity, radialBoost: 0 }),
  ultra:  Object.freeze({ detail: 3, ringSegments: 64, radialCap: Infinity, radialBoost: 4 }),
});
const __MODELS_RUNTIME = { quality: "high" };
const __MODELS_ENEMIES = Object.freeze(["guard", "rush", "drone", "sniper", "heavy", "boss"]);
const __MODELS_DEVICES = Object.freeze(["barrel", "jam", "drop", "hold", "collect", "exit"]);

/** Set quality for future builds. Calling without arguments reads settings. */
function __modelsConfigure(options) {
  if (options !== undefined) {
    if (!options || typeof options !== "object" || Array.isArray(options)) {
      throw new TypeError("models: expected a configuration object");
    }
    if (options.quality !== undefined) {
      if (typeof options.quality !== "string" ||
          !Object.prototype.hasOwnProperty.call(__MODELS_QUALITY, options.quality)) {
        throw new RangeError("models: quality must be low, medium, high or ultra");
      }
      __MODELS_RUNTIME.quality = options.quality;
    }
  }
  return { quality: __MODELS_RUNTIME.quality };
}

function _modelQuality() {
  return __MODELS_QUALITY[__MODELS_RUNTIME.quality];
}

// Preserve deliberately polygonal meshes (hexagonal bolts, octagonal bases),
// while reducing curved-surface tessellation on constrained devices. Forward
// the existing helpers unchanged; no global helper monkey-patching.
function _modelRadial(segments) {
  var q = _modelQuality();
  if (segments <= 8) return segments;
  return Math.min(q.radialCap, segments + (segments >= 12 ? q.radialBoost : 0));
}

function _modelCylinder(g, c, x, y, z, r, h, hSeg, radSeg, lit) {
  if (__MODELS_RUNTIME.quality === "high") {
    if (arguments.length === 7) return cyl(g, c, x, y, z, r, h);
    if (arguments.length === 8) return cyl(g, c, x, y, z, r, h, hSeg);
    if (arguments.length === 9) return cyl(g, c, x, y, z, r, h, hSeg, radSeg);
    return cyl(g, c, x, y, z, r, h, hSeg, radSeg, lit);
  }
  var segments = _modelRadial(radSeg === undefined ? 16 : radSeg);
  return cyl(g, c, x, y, z, r, h, hSeg === undefined ? 1 : hSeg, segments, lit);
}

function _modelRod(g, c, a, b, r, seg, lit) {
  // Avoid assuming the external rod default when no segment count was given.
  if (seg === undefined) return rod(g, c, a, b, r);
  if (lit === undefined) return rod(g, c, a, b, r, _modelRadial(seg));
  return rod(g, c, a, b, r, _modelRadial(seg), lit);
}

function _modelDetail(level) {
  return _modelQuality().detail >= level;
}

function _modelWeaponIndex(i) {
  if (!Number.isInteger(i) || i < 0 || i >= __MODELS_CFG.gun.lengths.length) {
    throw new RangeError("weaponModel: index must be an integer from 0 to 4");
  }
  return i;
}

// Do not mutate stats() or replace a valid object: the game may share it.
function _modelWeaponStats(w) {
  if (!w || typeof w !== "object") {
    throw new TypeError("weaponModel: stats(index) must return an object");
  }
  var limits = { paint: 3, mag: 2, optic: 3, barrel: 3, grip: 2 };
  var result = w;
  Object.keys(limits).forEach(function (key) {
    var value = w[key];
    if (!Number.isInteger(value) || value < 0 || value > limits[key]) {
      if (result === w) result = Object.assign({}, w);
      result[key] = 0;
    }
  });
  if (!Number.isInteger(w.accent) || w.accent < 0 || w.accent > 0xffffff) {
    if (result === w) result = Object.assign({}, w);
    result.accent = __MODELS_CFG.gun.bolt;
  }
  return result;
}

function _modelEnemyKind(type) {
  return __MODELS_ENEMIES.indexOf(type) < 0 ? "guard" : type;
}

// The original used a generic teal tower for unknown types; preserve that
// visual fallback rather than silently creating a new gameplay category.
function _modelDeviceKind(type) {
  return __MODELS_DEVICES.indexOf(type) < 0 ? "generic" : type;
}

function _modelDeviceColor(kind) {
  var p = __MODELS_CFG.device;
  switch (kind) {
    case "jam": return p.jamGlow;
    case "hold": return p.holdGlow;
    case "collect": return p.collectGlow;
    case "barrel": return p.barrelGlow;
    case "drop": return p.dropTrim;
    default: return p.exitGlow;
  }
}

function _modelName(node, name) {
  if (node && !node.name) node.name = name;
  return node;
}

function _modelTag(root, family, kind) {
  _modelName(root, family + "." + kind);
  if (!root.userData) root.userData = {};
  root.userData.emberModel = {
    version: 3,
    family: family,
    kind: kind,
    quality: __MODELS_RUNTIME.quality,
  };
}

/** Mix RGB channels in display space for consistent painted trim. */
function _modelTint(a, b, amount) {
  amount = Math.max(0, Math.min(1, amount));
  var r = Math.round(((a >> 16) & 255) * (1 - amount) + ((b >> 16) & 255) * amount);
  var g = Math.round(((a >> 8) & 255) * (1 - amount) + ((b >> 8) & 255) * amount);
  var c = Math.round((a & 255) * (1 - amount) + (b & 255) * amount);
  return (r << 16) | (g << 8) | c;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 12 — PROCEDURAL ART / OPTIONAL STATIC DETAILS
// ═════════════════════════════════════════════════════════════════════════════
// These additions are decorative game meshes only. Keep them inside the
// original batching groups and away from animated transforms and aim anchors.

/** Flat inset face with a restrained illuminated status bar. */
function _artBadge(g, x, y, z, width, height, face, accent) {
  box(g, face, x, y, z, width, height, 0.012);
  box(g, accent, x, y + height * 0.23, z + 0.008,
      width * 0.7, height * 0.12, 0.006, false);
}

/** Repeated painted bars; no textures or external assets required. */
function _artMark(g, color, x, y, z, width, height, count, spacing) {
  for (var n = 0; n < count; n++) {
    box(g, color, x + (n - (count - 1) * 0.5) * spacing,
        y, z, width, height, 0.008);
  }
}

/** Decorative side-face armor panel. */
function _artSidePanel(g, x, y, z, height, length, face, trim, accent) {
  var side = x < 0 ? -1 : 1;
  bevel(g, trim, x, y, z, 0.018, height, length, 0.10);
  box(g, face, x + side * 0.011, y, z, 0.008, height * 0.72, length * 0.82);
  box(g, accent, x + side * 0.016, y + height * 0.22, z,
      0.006, height * 0.10, length * 0.55, false);
}

/** Small painted squares with deliberate spacing and no coplanar faces. */
function _artStatus(g, x, y, z, count, color, step, size) {
  for (var n = 0; n < count; n++) {
    box(g, n === count - 1 ? _modelTint(color, 0x101827, 0.55) : color,
        x + (n - (count - 1) * 0.5) * step, y, z, size, size, 0.008, false);
  }
}

// Five fictional equipment silhouettes retain their original game dimensions.
// This pass adds painted insets, stylized identification colors and small
// surface markings, not functional internal geometry.
function _artWeapon(p, index, w, wide, len, fy) {
  if (!_modelDetail(1)) return;
  var pal = __MODELS_CFG.gun;
  var paint = pal.paleSet[w.paint];
  var shade = _modelTint(paint, pal.black, 0.45);
  var highlight = _modelTint(paint, 0xf0f6ff, 0.30);
  var identity = [0x62d4bf, 0xffc777, 0xe9aa6a, 0x92b5ff, 0x51d7ff][index];

  // Readable panels near the back, outside the sight picture.
  for (var side = -1; side <= 1; side += 2) {
    var sx = side * (wide * 0.5 + 0.007);
    _artSidePanel(p, sx, -0.003, 0.132, 0.041, 0.052,
                  shade, pal.gray, identity);
    box(p, highlight, side * 0.058, -0.04, 0.35, 0.006, 0.038, 0.066);
    if (_modelDetail(2)) {
      for (var n = 0; n <= index; n++) {
        box(p, identity, side * 0.061, -0.037, 0.327 + n * 0.011,
            0.006, 0.013, 0.006, false);
      }
      var patchZ = -0.165 - (len - 0.149) * 0.5;
      box(p, shade, side * (wide * 0.52 + 0.005), fy - 0.012,
          patchZ, 0.008, 0.020, 0.075);
    }
    if (_modelDetail(3)) {
      for (var d = 0; d < 3; d++) {
        box(p, highlight, side * 0.061, -0.098, 0.34 + d * 0.019,
            0.004, 0.006, 0.012);
      }
    }
  }
  if (index === 4 && _modelDetail(2)) {
    // Stylized energy glyph on the rear exterior shell.
    box(p, 0x4fd8ff, 0, -0.013, 0.19, 0.024, 0.011, 0.009, false);
  }
}

function _artGlove(g, side) {
  if (!_modelDetail(1)) return;
  var p = __MODELS_CFG.gun;
  bevel(g, p.joint, -side * 0.028, 0.041, 0.012, 0.060, 0.032, 0.084, 0.2);
  box(g, p.mid, -side * 0.03, 0.058, 0.014, 0.034, 0.007, 0.043);
  if (_modelDetail(2)) {
    for (var n = 0; n < 3; n++) {
      box(g, p.black, -side * 0.03, 0.063, -0.003 + n * 0.017,
          0.029, 0.005, 0.005);
    }
    var tab = box(g, p.leatherL, side * 0.10, -0.017, 0.19,
                  0.052, 0.013, 0.054);
    tab.rotation.z = side * -0.33;
  }
  if (_modelDetail(3)) {
    for (var s = 0; s < 4; s++) {
      box(g, p.leatherL, -side * 0.049, 0.042, -0.045 + s * 0.024,
          0.005, 0.005, 0.009);
    }
  }
}

function _artLeg(leg, side, skin) {
  if (!_modelDetail(1)) return;
  var p = __MODELS_CFG.enemy;
  bevel(leg, p.metal, 0, -0.65, 0.088, 0.16, 0.18, 0.045, 0.12);
  box(leg, _modelTint(skin, 0xffffff, 0.18), 0, -0.64, 0.114,
      0.088, 0.028, 0.008);
  bevel(leg, p.metal, 0, -0.722, 0.20, 0.195, 0.057, 0.098, 0.12);
  if (_modelDetail(2)) {
    for (var n = 0; n < 3; n++) {
      box(leg, p.black, 0, -0.698, 0.17 + n * 0.022,
          0.16, 0.013, 0.008);
    }
    _hexBolt(leg, p.metal, side * 0.117, -0.42, 0.05, 0.023, "x");
  }
  if (_modelDetail(3)) {
    box(leg, p.black, -side * 0.105, -0.23, 0.05, 0.025, 0.19, 0.14);
    _artMark(leg, skin, 0, -0.56, 0.166, 0.018, 0.018, 3, 0.037);
  }
}

// Per-class art identity: distinct shapes and accents readable at a distance.
const __MODELS_ENEMY_ART = Object.freeze({
  guard:  Object.freeze({ signal: 0xaedce5, mark: 2, back: 0x52667c }),
  rush:   Object.freeze({ signal: 0xff9a65, mark: 3, back: 0x713c36 }),
  sniper: Object.freeze({ signal: 0x9dc8ff, mark: 1, back: 0x637b87 }),
  heavy:  Object.freeze({ signal: 0xffc05c, mark: 4, back: 0x78613c }),
  boss:   Object.freeze({ signal: 0xff593f, mark: 5, back: 0x732f29 }),
});

function _artHumanoid(core, arms, kind, skin) {
  if (!_modelDetail(1)) return;
  var p = __MODELS_CFG.enemy;
  var a = __MODELS_ENEMY_ART[kind] || __MODELS_ENEMY_ART.guard;
  var shade = _modelTint(skin, p.black, 0.46);

  _artBadge(core, 0, 1.09, 0.293, 0.20, 0.08, p.black, a.signal);
  _artStatus(core, 0, 1.07, 0.309, a.mark, a.signal, 0.025, 0.012);
  for (var side = -1; side <= 1; side += 2) {
    bevel(core, shade, side * 0.28, 1.25, 0.21,
          0.08, 0.22, 0.09, 0.17);
    box(core, a.back, side * 0.124, 1.24, -0.374,
        0.15, 0.14, 0.023);
    if (_modelDetail(2)) {
      _artSidePanel(core, side * 0.239, 1.69, -0.005,
                    0.14, 0.15, p.black, p.metal, a.signal);
      box(core, p.metal, side * 0.202, 1.02, -0.231,
          0.09, 0.19, 0.061);
      for (var n = 0; n < 3; n++) {
        box(core, p.black, side * 0.124, 1.19 + n * 0.045, -0.39,
            0.12, 0.014, 0.009);
      }
    }
    if (_modelDetail(3)) {
      _hexBolt(core, p.metal, side * 0.31, 1.30, 0.12, 0.021, "x");
      box(core, a.signal, side * 0.31, 1.31, 0.17, 0.011, 0.039, 0.017, false);
    }
  }

  switch (kind) {
    case "rush":
      // Chevron-like contrasting plates on the animated shoulders.
      for (var r = -1; r <= 1; r += 2) {
        var shoulder = box(arms, shade, r * 0.38, 1.42, 0.02, 0.22, 0.08, 0.23);
        shoulder.rotation.z = r * 0.23;
        box(arms, a.signal, r * 0.38, 1.43, 0.145, 0.08, 0.025, 0.012, false);
      }
      break;
    case "sniper":
      // A contrasting helmet stripe and rear sensor cap.
      box(core, shade, 0, 1.938, -0.035, 0.094, 0.022, 0.29);
      box(core, a.signal, -0.256, 2.178, 0, 0.032, 0.034, 0.034, false);
      break;
    case "heavy":
    case "boss":
      for (var h = -1; h <= 1; h += 2) {
        bevel(arms, shade, h * 0.39, 1.39, 0.17, 0.29, 0.16, 0.17, 0.18);
        box(arms, a.signal, h * 0.39, 1.39, 0.264, 0.16, 0.034, 0.014, false);
      }
      if (kind === "boss") {
        bevel(core, p.black, 0, 1.96, -0.05, 0.29, 0.10, 0.26, 0.15);
        box(core, a.signal, 0, 1.965, 0.089, 0.15, 0.025, 0.012, false);
      }
      break;
    default:
      box(core, a.signal, 0, 1.94, -0.035, 0.13, 0.018, 0.07, false);
  }
}

function _artDrone(core, skin) {
  if (!_modelDetail(1)) return;
  var p = __MODELS_CFG.enemy;
  bevel(core, p.metal, 0, 0.248, -0.08, 0.40, 0.052, 0.28, 0.18);
  box(core, p.droneEye, 0, 0.28, -0.08, 0.18, 0.008, 0.045, false);
  for (var side = -1; side <= 1; side += 2) {
    bevel(core, _modelTint(skin, p.black, 0.25), side * 0.31, -0.05, 0.21,
          0.13, 0.16, 0.16, 0.18);
    _lens(core, p.metal, p.droneEye, side * 0.28, -0.03, 0.298, 0.029);
    box(core, p.metal, side * 0.49, -0.07, 0, 0.22, 0.035, 0.17);
    if (_modelDetail(2)) {
      for (var n = 0; n < 3; n++) {
        box(core, p.black, side * 0.19, -0.15, -0.08 + n * 0.06,
            0.14, 0.04, 0.025);
      }
      box(core, p.droneEye, side * 0.26, 0.07, -0.282,
          0.14, 0.034, 0.012, false);
    }
  }
  if (_modelDetail(3)) {
    _artBadge(core, 0, -0.06, 0.294, 0.15, 0.04, p.black, p.droneEye);
  }
}

function _artBarrel(b) {
  if (!_modelDetail(1)) return;
  var p = __MODELS_CFG.device;
  var trim = _modelTint(p.barrelBand, 0xffffff, 0.23);
  // Purely decorative exterior bands and abstract warning graphics.
  _modelCylinder(b, trim, 0, 1.218, 0, 0.39, 0.019, 1, 14);
  for (var side = -1; side <= 1; side += 2) {
    box(b, trim, 0.25 * side, 0.98, 0.36, 0.065, 0.15, 0.012);
  }
  _artMark(b, 0xffc36e, 0, 0.817, 0.452, 0.022, 0.028, 5, 0.036);
  if (_modelDetail(2)) {
    for (var n = 0; n < 6; n++) {
      var a = n * TAU / 6;
      var patch = box(b, trim, Math.sin(a) * 0.435, 0.24, Math.cos(a) * 0.435,
                      0.10, 0.06, 0.013);
      patch.rotation.y = a;
    }
  }
  if (_modelDetail(3)) {
    _artBadge(b, 0, 0.99, 0.436, 0.19, 0.075, p.barrelBand, p.barrelGlow);
  }
}

function _artDrop(b) {
  if (!_modelDetail(1)) return;
  var p = __MODELS_CFG.device;
  var trim = 0x344c55;
  for (var side = -1; side <= 1; side += 2) {
    bevel(b, trim, side * 0.30, 0.25, 0, 0.12, 0.39, 0.51, 0.14);
    _artSidePanel(b, side * 0.377, 0.24, 0, 0.14, 0.31,
                  p.dropBody, trim, p.dropTrim);
    if (_modelDetail(2)) {
      for (var n = -1; n <= 1; n += 2) {
        bevel(b, trim, side * 0.29, 0.055, n * 0.19,
              0.13, 0.08, 0.12, 0.10);
      }
    }
  }
  _artBadge(b, 0, 0.35, 0.272, 0.20, 0.07, p.dropBody, p.dropTrim);
  if (_modelDetail(3)) _artStatus(b, 0, 0.32, 0.289, 4, p.dropTrim, 0.029, 0.012);
}

function _artTower(b, floating, kind, color) {
  if (!_modelDetail(1)) return;
  var p = __MODELS_CFG.device;
  var trim = _modelTint(p.jamTower, 0x9bb7c8, 0.28);
  for (var side = -1; side <= 1; side += 2) {
    bevel(b, trim, side * 0.48, 0.95, 0.35, 0.12, 0.95, 0.14, 0.12);
    box(b, color, side * 0.48, 1.15, 0.43, 0.046, 0.34, 0.017, false);
    if (_modelDetail(2)) {
      _artSidePanel(b, side * 0.549, 1.15, 0, 0.55, 0.41,
                    p.jamBand, trim, color);
      for (var n = 0; n < 3; n++) {
        box(b, p.jamBand, side * 0.30, 0.51 + n * 0.059, -0.41,
            0.19, 0.024, 0.029);
      }
    }
  }
  _display(b, p.jamBand, color, 0, 1.48, 0.416, 0.43, 0.20, 0.09);
  _artStatus(b, 0, 1.31, 0.425, 5, color, 0.061, 0.027);

  // Shape language in addition to hue (useful for color-vision differences).
  switch (kind) {
    case "jam":
      for (var j = -1; j <= 1; j += 2) {
        var bar = box(b, color, 0, 1.97, 0.02, 0.08, 0.44, 0.06, false);
        bar.rotation.z = j * 0.78;
      }
      break;
    case "hold":
      box(b, color, 0, 1.98, 0, 0.35, 0.055, 0.08, false);
      for (var h = -1; h <= 1; h += 2) {
        box(b, color, h * 0.16, 2.10, 0, 0.05, 0.28, 0.08, false);
      }
      break;
    case "collect":
      mesh(b, diamond, color, 0, 2.06, 0, 0.24, 0.32, 0.24, false);
      break;
    case "exit":
      for (var e = -1; e <= 1; e += 2) {
        var arrow = box(b, color, e * 0.102, 2.06, 0, 0.07, 0.30, 0.08, false);
        arrow.rotation.z = e * 0.78;
      }
      break;
  }
  if (_modelDetail(3)) {
    // Remains attached to the original floating animation group.
    mesh(floating, diamond, _modelTint(color, 0xffffff, 0.52),
         0, 0.34, 0, 0.095, 0.11, 0.095, false);
    mesh(floating, diamond, color, 0, -0.34, 0, 0.075, 0.10, 0.075, false);
  }
}

function _artShip(hull) {
  if (!_modelDetail(1)) return;
  var p = __MODELS_CFG.ship;
  var metal = _modelTint(p.trim, 0xc3d3d8, 0.26);
  var shade = _modelTint(p.body, 0x09131f, 0.48);
  // Canopy framing and painted hull trim.
  box(hull, metal, 0, 0.48, -3.84, 0.068, 0.44, 0.035);
  for (var side = -1; side <= 1; side += 2) {
    bevel(hull, shade, side * 0.86, 0.58, -2.63, 0.18, 0.17, 1.15, 0.14);
    if(side<0){
      box(hull, metal, side * 1.057, 0.29, 1.46, 0.075, 0.56, 1.12);
      _artSidePanel(hull, side * 1.10, 0.29, 1.46, 0.41, 0.87,shade,p.trim,p.rim);
    }
    box(hull, p.rim, side * 2.31, 0.585, 0.16, 1.13, 0.018, 0.18);
    box(hull, metal, side * 2.31, 0.59, 0.43, 1.13, 0.022, 0.055);
    if (_modelDetail(2)) {
      // Side window separators and nacelle exterior paneling.
      for (var n = 0; n < (side>0?1:2); n++) {
        box(hull, metal, side * 1.14, 0.21, -0.37 + n * 0.94,
            0.026, 0.48, 0.047);
      }
      _artSidePanel(hull, side * 4.65, 0.43, 0.42,
                    0.50, 0.80, shade, p.trim, p.rim);
      for (var v = 0; v < 5; v++) {
        box(hull, shade, side * 3.97, 1.045, -0.90 + v * 0.23,
            0.70, 0.045, 0.10);
      }
      bevel(hull, metal, side * 1.15, -1.02, 0, 0.18, 0.09, 0.80, 0.12);
    }
    if (_modelDetail(3)) {
      for (var m = 0; m < (side>0?0:5); m++) {
        box(hull, metal, side * 1.147, -0.34, 0.83 + m * 0.19,
            0.018, 0.043, 0.04);
      }
      for (var k = 0; k < 4; k++) {
        box(hull, p.body, side * (1.55 + k * 0.37), 0.588, -0.65,
            0.14, 0.028, 0.32);
      }
    }
  }
  if (_modelDetail(2)) {
    bevel(hull, shade, 0, 0.82, 0.53, 0.71, 0.12, 1.75, 0.14);
    for (var v2 = 0; v2 < 5; v2++) {
      box(hull, metal, 0, 0.90, -0.08 + v2 * 0.28, 0.56, 0.04, 0.09);
    }
    box(hull, p.lamp, 0, 1.62, 5.34, 0.10, 0.085, 0.12, false);
  }
  if (_modelDetail(3)) {
    _artBadge(hull, 0, -0.20, 2.65, 0.53, 0.24, shade, p.rim);
    _artStatus(hull, 0, -0.24, 2.67, 5, p.rim, 0.068, 0.026);
  }
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 13 — DETERMINISTIC FLIGHT SAMPLING
// ═════════════════════════════════════════════════════════════════════════════
function _modelMix(a, b, t) {
  if (t <= 0) return a;
  if (t >= 1) return b;
  return a + (b - a) * t;
}

function _modelSmooth(t) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

function _modelFlightYaw(t) {
  var a = (t - 6.3) * 0.286;
  return _modelMix(-0.904, -PI - a, _modelSmooth((t - 5.5) / 2.3));
}

function _modelFlightPose(t) {
  var a = (t - 6.3) * 0.286;
  // Crossfade the extrapolated paths over 1.6 seconds. Smoothstep gives
  // matching derivatives at the transition endpoints (no velocity snap).
  var k = _modelSmooth((t - 5.5) / 1.6);
  if (k === 1) {
    return { x: 33.716 * Math.cos(a), z: -32.053 + Math.sin(a) * 31,
             y: 20.66 + Math.sin(a * 2) * 2.65, pitch: 0.03,
             yaw: _modelFlightYaw(t), roll: 0.2 };
  }
  return {
    x: _modelMix(-25 + 9.32 * t, 33.716 * Math.cos(a), k),
    z: _modelMix(14 - 7.31 * t, -32.053 + Math.sin(a) * 31, k),
    y: _modelMix(8.12 + t * 1.99, 20.66 + Math.sin(a * 2) * 2.65, k),
    pitch: _modelMix(-0.08, 0.03, k),
    yaw: _modelFlightYaw(t),
    roll: _modelMix(-0.18, 0.2, k),
  };
}

/** Inspect actual scene objects without creating or disposing geometry. */
function __modelsInspect(model) {
  var root = model && model.root ? model.root : model;
  if (!root || !Array.isArray(root.children)) {
    throw new TypeError("models: expected a model or scene node");
  }
  var stack = [{ node: root, depth: 0 }];
  var seen = new Set();
  var geometries = new Set();
  var materials = new Set();
  var out = { nodes: 0, meshes: 0, hiddenNodes: 0, maxDepth: 0,
              geometries: 0, materials: 0, instancedMeshes: 0 };
  while (stack.length) {
    var entry = stack.pop();
    var node = entry.node;
    if (!node || seen.has(node)) continue;
    seen.add(node);
    out.nodes++;
    out.maxDepth = Math.max(out.maxDepth, entry.depth);
    if (node.visible === false) out.hiddenNodes++;
    if (node.isMesh) out.meshes++;
    if (node.isInstancedMesh) out.instancedMeshes++;
    if (node.geometry) geometries.add(node.geometry);
    if (Array.isArray(node.material)) {
      node.material.forEach(function (m) { if (m) materials.add(m); });
    } else if (node.material) materials.add(node.material);
    if (Array.isArray(node.children)) {
      node.children.forEach(function (child) {
        stack.push({ node: child, depth: entry.depth + 1 });
      });
    }
  }
  out.geometries = geometries.size;
  out.materials = materials.size;
  if (root.userData && root.userData.emberModel) {
    out.model = Object.assign({}, root.userData.emberModel);
  }
  return out;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 14 — DEBUG / INTROSPECTION
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Build a debug summary of a model instance (useful in console).
 * @param {object} model
 * @returns {object}
 */
function __modelDebug(model) {
  var out = {
    hasRoot: !!model.root,
    children: model.root ? model.root.children.length : 0,
  };
  if (model.muzzle !== undefined) out.muzzle = model.muzzle;
  if (model.oy !== undefined) out.oy = model.oy;
  if (model.size !== undefined) out.size = model.size;
  if (model.flare) out.hasFlare = true;
  if (model.mag) out.hasMag = true;
  if (model.slide) out.hasSlide = true;
  if (model.hand) out.hasHand = true;
  if (model.right) out.hasRight = true;
  if (model.float) out.hasFloat = true;
  if (model.legs) out.legCount = model.legs.length;
  if (model.rot) out.rotCount = model.rot.length;
  return out;
}

/**
 * Dump the model registry for all weapon indices. Handy in the console.
 */
function __modelsDump() {
  var weapons = [];
  for (var i = 0; i < 5; i++) {
    try {
      weapons.push({ i: i, info: __modelDebug(weaponModel(i, false)) });
    } catch (e) {
      weapons.push({ i: i, error: String(e) });
    }
  }
  var enemies = {};
  var types = ["guard", "rush", "drone", "sniper", "heavy", "boss"];
  for (var t = 0; t < types.length; t++) {
    try {
      enemies[types[t]] = __modelDebug(enemyModel(types[t]));
    } catch (e) {
      enemies[types[t]] = { error: String(e) };
    }
  }
  var devices = {};
  var dtypes = ["barrel", "jam", "drop", "hold", "collect", "exit"];
  for (var d = 0; d < dtypes.length; d++) {
    try {
      devices[dtypes[d]] = __modelDebug(deviceModel(dtypes[d]));
    } catch (e) {
      devices[dtypes[d]] = { error: String(e) };
    }
  }
  return { weapons: weapons, enemies: enemies, devices: devices };
}

// Explicit browser hooks also work when bundled in a function scope.
if (typeof window !== "undefined") {
  window.__modelsDump = __modelsDump;
  window.__modelsConfigure = __modelsConfigure;
  window.__modelsInspect = __modelsInspect;
}

// One draw for both legs. Armor plates stay rigid, while hips, knees and ankles
// have independent pivots. These bones are outside navigation and hit tests.
function _enRig(root,legs,skin,black,metal){
  const pair=group(), bones=[], parts=[];
  for(const side of [-1,1]){
    const leg=_enLeg(pair,side,skin,black,metal);
    const hip=new T.Bone(),knee=new T.Bone(),ankle=new T.Bone();
    hip.name=leg.name;
    hip.position.copy(leg.position);
    knee.position.y=-.396; ankle.position.y=-.374;
    hip.add(knee);knee.add(ankle);legs.push(hip);
    // Each original rigid component is assigned to one joint before merging.
    leg.traverse(o=>{
      if(!o.isMesh)return;
      const j=o.position.y<-.69?2:o.position.y<-.32?1:0;
      parts.push([o.geometry.attributes.position.count,bones.length+j]);
    });
    bones.push(hip,knee,ankle);
  }
  pair.userData.finish=ridgeFinish.alloy;
  batch(pair,false,true);
  const baked=pair.userData.b0, geo=baked.geometry;
  const n=geo.attributes.position.count, idx=new Uint16Array(n*4), w=new Uint8Array(n*4);
  let cursor=0;
  for(const [count,j] of parts)for(let k=0;k<count;k++){
    idx[cursor]=j;w[cursor]=255;cursor+=4;
  }
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(idx,4));
  geo.setAttribute('skinWeight',new T.Uint8BufferAttribute(w,4,true));
  const limb=new T.SkinnedMesh(geo,baked.material);
  limb.name='enemy.gait';limb.receiveShadow=true;
  limb.add(...legs);
  limb.bind(new T.Skeleton(bones));
  limb.boundingSphere=new T.Sphere(V(0,.47,0),1.16);
  root.add(limb);
}

// Solve an ankle target in the model's local frame. Footfall is driven by actual
// horizontal travel, including strafing, with a damped return to a braced stance.
function posePatrol(e,dx,dz,dt,t,u,v){
  const pose=e.body.userData;
  const speed=1/Math.max(.0001,dt);
  const front=(dx*u+dz*v)*speed, side=(dx*v-dz*u)*speed;
  pose.vz=ease(pose.vz||0,clamp(front/2,-1,1),13,dt);
  pose.vx=ease(pose.vx||0,clamp(side/2,-1,1),13,dt);
  const moving=clamp(Math.hypot(pose.vx,pose.vz),0,1);
  const wave=t*2.35+e.seed, tilt=e.stun>0?-.15:0;
  e.body.rotation.x=ease(e.body.rotation.x,tilt+(e.air?.12:.046)*pose.vz,18,dt);
  e.body.rotation.z=ease(e.body.rotation.z,-pose.vx*(e.air?.27:.048),11,dt);
  e.arms.position.z=ease(e.arms.position.z,e.flash>.062?-.094:0,32,dt);
  e.arms.rotation.x=-.044*Math.max(0,e.flash/.104)+Math.sin(wave)*.004;
  if(e.air){
    e.body.rotation.x+=.006*Math.sin(wave)*Math.min(1,dt*38);
    for(let i=0;i<e.rot.length;i++)e.rot[i].rotation.y=(i?1:-1)*t*31;
    return;
  }
  const stride=e.phase/Math.sqrt(e.size);
  const drop=(.018+.046*Math.cos(stride)**2)*moving;
  const breath=.005*Math.sin(wave)*(1-moving);
  e.body.position.y=breath-drop;
  e.body.position.x=.022*Math.sin(stride)*moving;
  e.body.rotation.y=.059*Math.sin(stride)*moving;
  e.arms.rotation.y=-e.body.rotation.y*.82;
  for(let j=0;j<2;j++){
    const hip=e.legs[j],knee=hip.children[0],ankle=knee.children[0];
    const phase=stride+j*PI;
    const swing=Math.max(0,Math.sin(phase));
    const h=.839-drop;
    hip.position.y=h;
    const reach=-(.243*Math.cos(phase));
    const fwd=reach*pose.vz, across=reach*pose.vx*.69;
    const lift=swing*swing*.154*moving;
    const down=h-.082-lift;
    const vertical=Math.hypot(down,across);
    const distance=clamp(Math.hypot(vertical,fwd),.16,.7698);
    const thigh=.396, shin=.374;
    const cosK=(distance*distance-thigh*thigh-shin*shin)/(2*thigh*shin);
    const bend=Math.acos(clamp(cosK,-1,1));
    const pitch=-Math.atan2(fwd,vertical)-Math.atan2(shin*Math.sin(bend),thigh+shin*Math.cos(bend));
    const roll=Math.atan2(across,down);
    hip.rotation.set(pitch,0,roll,'ZXY');
    knee.rotation.x=bend;
    ankle.rotation.set(-pitch-bend+.14*swing*moving,0,-roll,'XYZ');
  }
}
