"use strict";

/* ═══════════════════════════════════════════════════════════════════════════════
 *  EMBER RIDGE — GEOMETRY & MATERIALS
 *  ────────────────────────────────────────────────────────────────────────────
 *  Comprehensive rewrite of geometry.js. Exact public-API preservation:
 *
 *  PRESERVED (verbatim behavior):
 *    · T, V, PI, HALF
 *    · geomStore, matStore, glows
 *    · geom, mat, group, mesh
 *    · cube, stone, diamond, sph, quad
 *    · box, cyl, rod, bevel
 *    · colMat, glowMat
 *    · batch, disposeGroup
 *    · tex, canvas2, fadeTexture, softTex, dropShadow
 *    · shadow, halo, owned
 *    · tileTexture
 *
 *  ADDED (additive — safe, no name conflicts with other files):
 *    · Primitives  : plate, bar, wedge, cone, capsule, torus, ring, disc,
 *                    sphere, pillar, spike, stair, truss, frame, panel,
 *                    bow, helix, chain, pipeBend, spikeField, trussFrame,
 *                    pyramid, trussBox
 *    · Materials   : emissive, alpha, glass
 *    · Batch       : batchOpts
 *    · Textures    : noiseTexture, grainTexture, gradientTexture,
 *                    radialTexture, crackTexture, woodTexture,
 *                    metalPanelTexture, fabricTexture
 *    · Math        : toRad, toDeg, facingY
 *    · Measure     : boundsOf, centerOf
 *    · Debug       : __geomStats, __geomClearCaches
 *
 *  External dependencies (unchanged globals):
 *    THREE, rng (from data.js)
 * ═══════════════════════════════════════════════════════════════════════════════ */

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 1 — CONFIGURATION
// ═════════════════════════════════════════════════════════════════════════════

const GEOM_CFG = Object.freeze({
  /* Default segment counts */
  seg: Object.freeze({
    low:  6,
    mid:  10,
    high: 16,
  }),

  /* Material defaults */
  mat: Object.freeze({
    anisotropy: 4,
    colorSpace: "srgb",
  }),

  /* Batch defaults */
  batch: Object.freeze({
    castShadow:    true,
    receiveShadow: true,
  }),

  /* Texture defaults */
  tex: Object.freeze({
    size:  512,
    aniso: 4,
  }),

  /* Glow sprite defaults */
  glow: Object.freeze({
    opacity: 0.57,
    depthWrite: false,
    blending: "additive",
  }),

  /* Drop shadow defaults */
  shadow: Object.freeze({
    opacity: 0.65,
    offset:  0.027,
    color:   0x100f20,
  }),
});

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 2 — CORE CONSTANTS
// ═════════════════════════════════════════════════════════════════════════════

/** Three.js namespace. */
const T = THREE;

/** Vector3 shorthand. */
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

/** π. */
const PI = Math.PI;

/** π/2. */
const HALF = PI / 2;

/** π/180 — degrees to radians. */
const DEG = PI / 180;

/** 2π — internal full-turn constant. */
const TAU_LOCAL = PI * 2;

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 3 — CACHES
// ═════════════════════════════════════════════════════════════════════════════

/** Shared geometry cache (key → BufferGeometry). */
const geomStore = new Map();

/** Shared material cache (key → Material). */
const matStore = new Map();

/** Shared glow sprite material cache (color → SpriteMaterial). */
const glows = new Map();

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 4 — CACHE ACCESSORS
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Get or create a cached geometry.
 * @param {string} k     — cache key
 * @param {Function} fn  — factory (called once per key)
 * @returns {T.BufferGeometry}
 */
function geom(k, fn) {
  if (!geomStore.has(k)) geomStore.set(k, fn());
  return geomStore.get(k);
}

/**
 * Get or create a cached material.
 * If the input is already a material instance, it is returned as-is.
 * @param {number|T.Material} c — color (hex) or material
 * @param {boolean} [lit=true] — Lambert (lit) vs Basic (unlit)
 * @returns {T.Material}
 */
function mat(c, lit = true) {
  if (c && c.isMaterial) return c;
  const key = c + ":" + lit;
  if (!matStore.has(key)) {
    const m = lit
      ? new T.MeshLambertMaterial({ color: c })
      : new T.MeshBasicMaterial({ color: c });
    matStore.set(key, m);
  }
  return matStore.get(key);
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 5 — GROUP & MESH
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Create a Group, optionally parented and positioned.
 * @param {T.Object3D|null} p
 * @param {number} [x=0]
 * @param {number} [y=0]
 * @param {number} [z=0]
 * @returns {T.Group}
 */
function group(p, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  if (p) p.add(g);
  return g;
}

/**
 * Create a Mesh with material and transform applied.
 * @param {T.Object3D} p   — parent
 * @param {T.BufferGeometry} a — geometry
 * @param {number|T.Material} c — color or material
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} [w=1]   — scale X
 * @param {number} [h=1]   — scale Y
 * @param {number} [d=1]   — scale Z
 * @param {boolean} [lit=true]
 * @returns {T.Mesh}
 */
function mesh(p, a, c, x, y, z, w = 1, h = 1, d = 1, lit = true) {
  const m = new T.Mesh(a, mat(c, lit));
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  p.add(m);
  return m;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 6 — GEOMETRY SINGLETONS
// ═════════════════════════════════════════════════════════════════════════════

/** Unit cube. */
const cube = new T.BoxGeometry();

/** Icosahedron (rock/boulder base). */
const stone = new T.DodecahedronGeometry(1, 0);

/** Octahedron (crystal/diamond base). */
const diamond = new T.OctahedronGeometry(1);

/** Icosahedron with subdivision (sphere-like). */
const sph = new T.IcosahedronGeometry(1, 1);

/** Unit plane (quad). */
const quad = new T.PlaneGeometry(1, 1);

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 7 — CORE PRIMITIVES (preserved)
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Box — axis-aligned cube scaled to (w, h, d).
 * @param {T.Object3D} p
 * @param {number} c
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} w
 * @param {number} h
 * @param {number} d
 * @param {boolean} [lit=true]
 */
function box(p, c, x, y, z, w, h, d, lit = true) {
  return mesh(p, cube, c, x, y, z, w, h, d, lit);
}

/**
 * Cylinder / cone frustum.
 * @param {T.Object3D} p
 * @param {number} c
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} r — bottom radius
 * @param {number} h — height
 * @param {number} [t=1] — top radius ratio (1 = cylinder, 0 = cone)
 * @param {number} [n=10] — radial segments
 * @param {boolean} [lit=true]
 */
function cyl(p, c, x, y, z, r, h, t = 1, n = 10, lit = true) {
  return mesh(
    p,
    geom("c" + n + "/" + t, () => new T.CylinderGeometry(t, 1, 1, n)),
    c, x, y, z, r, h, r, lit
  );
}

/**
 * Rod between two points (a → b) with given radius.
 * @param {T.Object3D} p
 * @param {number} c
 * @param {number[]} a — [x, y, z]
 * @param {number[]} b — [x, y, z]
 * @param {number} r
 * @param {number} [n=6] — radial segments
 * @param {boolean} [lit=true]
 */
function rod(p, c, a, b, r, n = 6, lit = true) {
  const u = V(...a);
  const v = V(...b);
  const mid = u.clone().lerp(v, 0.5);
  const m = cyl(p, c, mid.x, mid.y, mid.z, r, u.distanceTo(v), 1, n, lit);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), v.sub(u).normalize());
  return m;
}

/**
 * Beveled box — corners cut at `cut` (0..0.5).
 * @param {T.Object3D} p
 * @param {number} c
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} w
 * @param {number} h
 * @param {number} d
 * @param {number} [cut=0.14]
 * @param {boolean} [lit=true]
 */
function bevel(p, c, x, y, z, w, h, d, cut = 0.14, lit = true) {
  const a = geom("b" + cut, () => {
    const s = new T.Shape();
    const r = 0.5 - cut;
    s.moveTo(-0.5, -r);
    s.lineTo(-r, -0.5);
    s.lineTo(r, -0.5);
    s.lineTo(0.5, -r);
    s.lineTo(0.5, r);
    s.lineTo(r, 0.5);
    s.lineTo(-r, 0.5);
    s.lineTo(-0.5, r);
    s.closePath();
    return new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false })
      .translate(0, 0, -0.5);
  });
  return mesh(p, a, c, x, y, z, w, h, d, lit);
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 8 — ADDITIONAL PRIMITIVES (new)
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Alias to box — semantic clarity for flat panels.
 */
function plate(p, c, x, y, z, w, h, d, lit = true) {
  return box(p, c, x, y, z, w, h, d, lit);
}

/**
 * Alias to box — semantic clarity for thin beams.
 */
function bar(p, c, x, y, z, w, h, d, lit = true) {
  return box(p, c, x, y, z, w, h, d, lit);
}

/**
 * Right-triangular prism — a ramp / roof wedge.
 * The right angle is at (x + w/2, y - h/2).
 */
function wedge(p, c, x, y, z, w, h, d, lit = true) {
  const a = geom("wedge", () => {
    const s = new T.Shape();
    s.moveTo(-0.5, -0.5);
    s.lineTo(0.5, -0.5);
    s.lineTo(0.5, 0.5);
    s.closePath();
    return new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false })
      .translate(0, 0, -0.5);
  });
  return mesh(p, a, c, x, y, z, w, h, d, lit);
}

/**
 * Cone (point upward by default).
 * @param {number} [n=12] — radial segments
 */
function cone(p, c, x, y, z, r, h, n = 12, lit = true) {
  return mesh(
    p,
    geom("cone" + n, () => new T.ConeGeometry(1, 1, n)),
    c, x, y, z, r, h, r, lit
  );
}

/**
 * Capsule — cylinder with rounded caps. `h` is total height (including caps).
 */
function capsule(p, c, x, y, z, r, h, n = 8, lit = true) {
  return mesh(
    p,
    geom("cap" + n, () => new T.CapsuleGeometry(0.5, 1, 4, n)),
    c, x, y, z, r * 2, h / 2, r * 2, lit
  );
}

/**
 * Torus — flat (lies in XZ plane by default).
 * @param {number} R — major radius
 * @param {number} r — tube radius
 */
function torus(p, c, x, y, z, R, r, segs = 8, ringSegs = 16, lit = true) {
  const key = "torus" + segs + "/" + ringSegs + "/" +
              R.toFixed(2) + "/" + r.toFixed(2);
  return mesh(
    p,
    geom(key, () => new T.TorusGeometry(R, r, segs, ringSegs)
      .rotateX(-HALF)),
    c, x, y, z, 1, 1, 1, lit
  );
}

/**
 * Flat ring — lies in XZ plane.
 * @param {number} inner — inner radius
 * @param {number} outer — outer radius
 */
function ring(p, c, x, y, z, inner, outer, n = 24, lit = true) {
  const ratio = inner / outer;
  const key = "ring" + n + "/" + ratio.toFixed(2);
  return mesh(
    p,
    geom(key, () => new T.RingGeometry(ratio, 1, n).rotateX(-HALF)),
    c, x, y, z, outer, outer, 1, lit
  );
}

/**
 * Flat disc — lies in XZ plane.
 */
function disc(p, c, x, y, z, r, n = 24, lit = true) {
  return mesh(
    p,
    geom("disc" + n, () => new T.CircleGeometry(1, n).rotateX(-HALF)),
    c, x, y, z, r, r, 1, lit
  );
}

/**
 * Sphere — high-tessellation icosahedron.
 */
function sphere(p, c, x, y, z, r, lit = true) {
  return mesh(
    p,
    geom("sph", () => new T.SphereGeometry(1, 16, 12)),
    c, x, y, z, r, r, r, lit
  );
}

/**
 * Vertical pillar (cylinder with n=10 by default).
 */
function pillar(p, c, x, y, z, r, h, n = 10, lit = true) {
  return cyl(p, c, x, y, z, r, h, 1, n, lit);
}

/**
 * Spike (cone pointing up).
 */
function spike(p, c, x, y, z, r, h, n = 8, lit = true) {
  return cone(p, c, x, y, z, r, h, n, lit);
}

/**
 * Pyramid (4-sided, square base). `y` is the vertical center.
 */
function pyramid(p, c, x, y, z, w, h, d, lit = true) {
  return mesh(
    p,
    geom("pyr", () => new T.CylinderGeometry(0, Math.SQRT2, 1, 4)
      .rotateY(PI / 4)),
    c, x, y, z, w, h, d, lit
  );
}

/**
 * Staircase — returns an array of N step boxes.
 * @param {number} steps — number of steps
 * @param {boolean} [lit=true]
 */
function stair(p, c, x, y, z, w, h, d, steps, lit = true) {
  const out = [];
  const stepH = h / steps;
  const stepD = d / steps;
  for (let i = 0; i < steps; i++) {
    const sh = stepH * (i + 1);
    out.push(box(p, c, x, y + sh * 0.5, z + stepD * i,
                 w, sh, stepD, lit));
  }
  return out;
}

/**
 * Truss beam — central rod + diagonal braces.
 */
function truss(p, c, a, b, r, n = 6, lit = true) {
  rod(p, c, a, b, r, n, lit);
  const u = V(...a);
  const v = V(...b);
  const len = u.distanceTo(v);
  if (len < 0.5) return;

  const dir = v.clone().sub(u).normalize();
  const perp = dir.clone().cross(V(0, 1, 0));
  if (perp.length() < 0.1) perp.set(1, 0, 0);
  perp.normalize();

  const braces = 4;
  for (let i = 0; i < braces; i++) {
    const t0 = i / braces;
    const t1 = (i + 1) / braces;
    const p0 = u.clone().addScaledVector(dir, len * t0);
    const p1 = u.clone().addScaledVector(dir, len * t1);
    const p0b = p0.clone().addScaledVector(perp, r * 0.8);
    const p1b = p1.clone().addScaledVector(perp, -r * 0.8);
    rod(p, c, p0b.toArray(), p1b.toArray(), r * 0.35, 4, lit);
    rod(p, c, p0.toArray(), p1.toArray(), r * 0.35, 4, lit);
  }
}

/**
 * Rectangular border frame (4 thin boxes).
 */
function frame(p, c, x, y, z, w, h, d, t, lit = true) {
  const hw = w / 2;
  const hh = h / 2;
  const out = [];
  out.push(box(p, c, x, y + hh - t / 2, z, w, t, d, lit));
  out.push(box(p, c, x, y - hh + t / 2, z, w, t, d, lit));
  out.push(box(p, c, x - hw + t / 2, y, z, t, h - t * 2, d, lit));
  out.push(box(p, c, x + hw - t / 2, y, z, t, h - t * 2, d, lit));
  return out;
}

/**
 * Recessed panel — outer box with a darker inner inset.
 */
function panel(p, c, x, y, z, w, h, d, border, lit = true) {
  const out = [];
  out.push(box(p, c, x, y + h * 0.42, z, w, h * 0.16, d, lit));
  out.push(box(p, c, x, y - h * 0.42, z, w, h * 0.16, d, lit));
  out.push(box(p, border, x, y, z + d * 0.42,
               w * 0.85, h * 0.78, d * 0.15, lit));
  return out;
}

/**
 * Curved rod (bow) with sag between two points.
 */
function bow(p, c, a, b, sag, r, segs = 8, n = 6, lit = true) {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    pts.push([
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - Math.sin(PI * t) * sag,
      a[2] + (b[2] - a[2]) * t,
    ]);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    rod(p, c, pts[i], pts[i + 1], r, n, lit);
  }
}

/**
 * Helix — spiral made of rod segments.
 */
function helix(p, c, x, y, z, r, h, turns, steps, rodR, n = 6, lit = true) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * turns * TAU_LOCAL;
    pts.push([x + Math.sin(a) * r, y + t * h, z + Math.cos(a) * r]);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    rod(p, c, pts[i], pts[i + 1], rodR, n, lit);
  }
}

/**
 * Chain — alternating torus links between two points.
 */
function chain(p, c, a, b, linkR, linkLen, segs, n = 4, lit = true) {
  const u = V(...a);
  const v = V(...b);
  const totalLen = u.distanceTo(v);
  const linkCount = Math.max(1,
    Math.floor(totalLen / (linkLen + linkR * 2)));
  const dir = v.clone().sub(u).normalize();
  const out = [];
  for (let i = 0; i < linkCount; i++) {
    const t = (i + 0.5) / linkCount;
    const pos = u.clone().addScaledVector(dir, totalLen * t);
    const link = torus(p, c, pos.x, pos.y, pos.z,
                       linkR, linkR * 0.35, segs, n, lit);
    link.rotation.z = i % 2 === 0 ? 0 : HALF;
    out.push(link);
  }
  return out;
}

/**
 * Bent pipe — 3-segment path through a midpoint.
 */
function pipeBend(p, c, a, b, mid, r, n = 8, lit = true) {
  rod(p, c, a, mid, r, n, lit);
  rod(p, c, mid, b, r, n, lit);
}

/**
 * Spike field — a cluster of small cones on top of an area.
 * Uses seeded RNG for deterministic placement.
 */
function spikeField(p, c, x, y, z, w, h, d, count, seed = 1, lit = true) {
  const r = rng(seed);
  const out = [];
  for (let i = 0; i < count; i++) {
    const px = x + (r() - 0.5) * w;
    const pz = z + (r() - 0.5) * d;
    const sh = h * (0.5 + r() * 0.5);
    out.push(cone(p, c, px, y + sh / 2, pz,
                  0.04 + r() * 0.04, sh, 6, lit));
  }
  return out;
}

/**
 * Hollow box frame — 12 edge beams forming a wireframe box.
 */
function trussFrame(p, c, x, y, z, w, h, d, t, lit = true) {
  const hw = w / 2;
  const hh = h / 2;
  const hd = d / 2;
  const out = [];

  // 8 corner cubes
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        out.push(box(p, c, x + sx * hw, y + sy * hh, z + sz * hd,
                     t, t, t, lit));
      }
    }
  }
  // 12 edge beams
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    out.push(box(p, c, x, y + sy * hh, z + sz * hd, w, t, t, lit));
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    out.push(box(p, c, x + sx * hw, y, z + sz * hd, t, h, t, lit));
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    out.push(box(p, c, x + sx * hw, y + sy * hh, z, t, t, d, lit));
  }
  return out;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 9 — MATERIALS
// ═════════════════════════════════════════════════════════════════════════════

/** Shared vertex-colored Lambert material (used by `batch`). */
const colMat = new T.MeshLambertMaterial({ vertexColors: true });

/** Shared vertex-colored Basic material (used by `batch`). */
const glowMat = new T.MeshBasicMaterial({ vertexColors: true });

/** Unlit / emissive material. */
function emissive(c) {
  return new T.MeshBasicMaterial({ color: c });
}

/** Transparent lambert material. */
function alpha(c, opacity) {
  return new T.MeshLambertMaterial({
    color: c,
    transparent: true,
    opacity: opacity,
  });
}

/** Glassy transparent material. */
function glass(c, opacity = 0.35) {
  return new T.MeshLambertMaterial({
    color: c,
    transparent: true,
    opacity: opacity,
    depthWrite: false,
  });
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 10 — BATCH (bake into 2 draw calls)
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Bake all meshes in a group into two merged meshes:
 *   · one for lit (Lambert) geometry
 *   · one for unlit (Basic) geometry
 *
 * After batching, the group's children are removed and replaced by the
 * two merged meshes (stored in `g.userData.b0` and `g.userData.b1`).
 *
 * Original geometries that were previously baked are disposed.
 *
 * @param {T.Group} g
 * @param {boolean} [cast=true]
 * @param {boolean} [receive=true]
 * @returns {T.Group}
 */
function batch(g, cast = true, receive = true) {
  g.updateWorldMatrix(true, true);
  const inv = g.matrixWorld.clone().invert();
  const v = V();
  const ma = new T.Matrix4();
  const nor = new T.Matrix3();
  const sub = [[], []];

  // Group meshes by material type
  g.traverse(o => {
    if (o.isMesh) sub[o.material.isMeshBasicMaterial ? 1 : 0].push(o);
  });

  for (let k = 0; k < 2; k++) {
    const list = sub[k];
    if (!list.length) continue;

    // Count vertices & indices
    let vs = 0, ix = 0;
    for (const o of list) {
      const a = o.geometry;
      vs += a.attributes.position.count;
      ix += a.index ? a.index.count : a.attributes.position.count;
    }

    const pos = new Float32Array(vs * 3);
    const norm = new Float32Array(vs * 3);
    const rgb = new Float32Array(vs * 3);
    const finish = !k && (g.userData.finish || list.some(o=>o.userData.finish))
      ? new Float32Array(vs*4) : null;
    const ind = new (vs > 65535 ? Uint32Array : Uint16Array)(ix);

    let u = 0, i = 0;
    for (const o of list) {
      ma.multiplyMatrices(inv, o.matrixWorld);
      nor.getNormalMatrix(ma);
      const geo = o.geometry;
      const { position, normal, color } = geo.attributes;
      const idx = geo.index;
      const c = o.material.color;
      const surfaceKind = o.userData.finish || g.userData.finish || 0;

      for (let j = 0; j < (idx ? idx.count : position.count); j++) {
        ind[i++] = u + (idx ? idx.getX(j) : j);
      }
      for (let j = 0; j < position.count; j++, u++) {
        v.fromBufferAttribute(position, j).applyMatrix4(ma)
          .toArray(pos, u * 3);
        v.fromBufferAttribute(normal, j).applyNormalMatrix(nor)
          .toArray(norm, u * 3);
        if (color) v.fromBufferAttribute(color, j).toArray(rgb, u * 3);
        else c.toArray(rgb, u * 3);
        if (finish && surfaceKind) {
          const n=u*3;
          ridgeUV(finish,u,surfaceKind,pos[n],pos[n+1],pos[n+2],v.x,v.y,v.z);
          if(surfaceKind===ridgeFinish.tank && Math.abs(v.y)<.2) {
            finish[4*u]=geo.attributes.uv.getX(j)*Math.max(1,Math.round(o.scale.x*TAU/5.8));
          }
        }
      }
      if (geo.userData.baked) geo.dispose();
    }

    const geo = new T.BufferGeometry();
    for (const [a, b] of [
      ["position", pos],
      ["normal", norm],
      ["color", rgb],
    ]) {
      geo.setAttribute(a, new T.BufferAttribute(b, 3));
    }
    geo.setIndex(new T.BufferAttribute(ind, 1));
    geo.userData.baked = true;

    if (finish) geo.setAttribute("finish",new T.BufferAttribute(finish,4));
    const m = new T.Mesh(geo, k ? glowMat : (finish ? ridgeMaterial() : colMat));
    m.castShadow = !k && cast;
    m.receiveShadow = !k && receive;
    if (!k) g.userData.b0 = m;
    else g.userData.b1 = m;
  }

  g.clear();
  if (g.userData.b0) g.add(g.userData.b0);
  if (g.userData.b1) g.add(g.userData.b1);
  return g;
}

/**
 * Batch with an options object.
 * @param {T.Group} g
 * @param {{cast?: boolean, receive?: boolean}} [opts]
 */
function batchOpts(g, opts = {}) {
  const cast = opts.cast !== false;
  const receive = opts.receive !== false;
  return batch(g, cast, receive);
}

/**
 * Remove a group from its parent and dispose baked geometry + owned materials.
 * @param {T.Object3D} o
 */
function disposeGroup(o) {
  if (!o) return;
  o.removeFromParent();
  o.traverse(m => {
    if (m.geometry && m.geometry.userData.baked) {
      m.geometry.dispose();
    }
    if (m.material && m.material.userData.own) {
      if (m.material.map) m.material.map.dispose();
      m.material.dispose();
    }
    if (m.isSkinnedMesh) m.skeleton.dispose();
    if (m.isInstancedMesh) m.dispose();
    if (m.shadow) m.shadow.dispose();
  });
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 11 — TEXTURE UTILITIES
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Wrap a canvas in a CanvasTexture with sensible defaults.
 */
function tex(canvas) {
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = GEOM_CFG.tex.aniso;
  return t;
}

/**
 * Create a 2D canvas context of given size.
 */
function canvas2(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d");
}

/**
 * Radial white-to-transparent gradient texture (used for halos & shadows).
 */
function fadeTexture() {
  const ctx = canvas2(128, 128);
  const gd = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gd.addColorStop(0, "#fff");
  gd.addColorStop(0.33, "#ffffffaa");
  gd.addColorStop(1, "#ffffff00");
  ctx.fillStyle = gd;
  ctx.fillRect(0, 0, 128, 128);
  return tex(ctx.canvas);
}

/** Shared soft glow texture. */
const softTex = fadeTexture();

/** Shared drop-shadow material. */
const dropShadow = new T.MeshBasicMaterial({
  map: softTex,
  color: GEOM_CFG.shadow.color,
  transparent: true,
  opacity: GEOM_CFG.shadow.opacity,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
});

/**
 * Create a drop-shadow plane under an entity.
 * @param {T.Object3D} g
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} w
 * @param {number} d
 */
function shadow(g, x, y, z, w, d) {
  const m = mesh(g, quad, dropShadow, x, y + GEOM_CFG.shadow.offset, z, w, d, 1);
  m.rotation.x = -HALF;
  return m;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 12 — HALO (sprite glows)
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Create an additive glow sprite.
 * Sprite materials are cached per color.
 */
function halo(p, x, y, z, color, size) {
  if (!glows.has(color)) {
    glows.set(
      color,
      new T.SpriteMaterial({
        map: softTex,
        color: color,
        transparent: true,
        opacity: GEOM_CFG.glow.opacity,
        depthWrite: GEOM_CFG.glow.depthWrite,
        blending: T.AdditiveBlending,
      })
    );
  }
  const o = new T.Sprite(glows.get(color));
  o.position.set(x, y, z);
  o.scale.setScalar(size);
  p.add(o);
  return o;
}

/**
 * Mark a material as owned (will be disposed by `disposeGroup`).
 */
function owned(m) {
  m.userData.own = true;
  return m;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 13 — TILE TEXTURES
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Generate a 512×512 tile texture for ground surfaces.
 * @param {number} index — map index (0-9)
 * @returns {T.CanvasTexture}
 */
function tileTexture(index) {
  const ctx = canvas2(512, 512);
  const r = rng(731 + index);
  const metal = [3, 6, 7, 8].includes(index);

  ctx.fillStyle = "#eeeeef";
  ctx.fillRect(0, 0, 512, 512);

  if (metal) {
    // ── Industrial metal panels ───────────────────────────────────────────
    for (let i = 0; i < 512; i += 256) {
      for (let j = 0; j < 512; j += 128) {
        ctx.fillStyle = r() < 0.5 ? "#ebeaec" : "#dadce0";
        ctx.fillRect(i, j, 256, 128);
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#888998";
        ctx.strokeRect(i, j, 256, 128);
        // Corner rivets
        for (let k = 0; k < 4; k++) {
          ctx.fillStyle = "#77777c";
          ctx.fillRect(i + (k % 2 ? 247 : 6),
                       j + (k > 1 ? 119 : 6), 3, 3);
        }
        // Occasional vent slots
        if (r() < 0.4) {
          for (let k = 0; k < 9; k++) {
            ctx.fillStyle = "#777789";
            ctx.fillRect(i + 15 + k * 5, j + 32, 2, 63);
          }
        }
      }
    }
  } else {
    // ── Organic / dirt ground ─────────────────────────────────────────────
    for (let i = 0; i < 600; i++) {
      const x = r() * 512;
      const y = r() * 512;
      const a = r() * 40;
      ctx.fillStyle = "rgba(38,33,50," + r() * 0.052 + ")";
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + a, y + 8);
      ctx.lineTo(x + 2 * a, y);
      ctx.lineTo(x + a * 0.4, y + r() * 34);
      ctx.closePath();
      ctx.fill();
    }
  }

  // ── Uniform noise overlay ───────────────────────────────────────────────
  for (let i = 0; i < 9000; i++) {
    const a = r();
    ctx.fillStyle = a < 0.5 ? "#14112712" : "#ffffff65";
    ctx.fillRect(r() * 512, r() * 512, r() * 3, r() * 2);
  }

  const tx = tex(ctx.canvas);
  tx.wrapS = tx.wrapT = T.RepeatWrapping;
  return tx;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 14 — PROCEDURAL TEXTURES (new)
// ═════════════════════════════════════════════════════════════════════════════

/** White-noise texture. */
function noiseTexture(seed = 1, size = 256, intensity = 0.4) {
  const ctx = canvas2(size, size);
  const r = rng(seed);
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (r() - 0.5) * 255 * intensity;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(ctx.canvas);
}

/** Film-grain texture on black. */
function grainTexture(seed = 1, size = 512) {
  const ctx = canvas2(size, size);
  const r = rng(seed);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < size * size * 0.6; i++) {
    ctx.fillStyle = "rgba(255,255,255," + r() * 0.35 + ")";
    ctx.fillRect(r() * size, r() * size, 1, 1);
  }
  return tex(ctx.canvas);
}

/** Linear vertical gradient. */
function gradientTexture(c1, c2, size = 256) {
  const ctx = canvas2(size, size);
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return tex(ctx.canvas);
}

/** Radial gradient. */
function radialTexture(c1, c2, size = 256) {
  const ctx = canvas2(size, size);
  const g = ctx.createRadialGradient(
    size / 2, size / 2, 0,
    size / 2, size / 2, size / 2
  );
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return tex(ctx.canvas);
}

/** Crack / fracture pattern. */
function crackTexture(seed = 1, size = 512) {
  const ctx = canvas2(size, size);
  const r = rng(seed);
  ctx.fillStyle = "#888";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = "rgba(0,0,0," + (0.3 + r() * 0.5) + ")";
    ctx.lineWidth = 1 + r() * 2;
    ctx.beginPath();
    let x = r() * size;
    let y = r() * size;
    ctx.moveTo(x, y);
    for (let j = 0; j < 8; j++) {
      x += (r() - 0.5) * 60;
      y += (r() - 0.5) * 60;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  return tex(ctx.canvas);
}

/** Wood grain pattern. */
function woodTexture(seed = 1, size = 512) {
  const ctx = canvas2(size, size);
  const r = rng(seed);
  ctx.fillStyle = "#6b4a2b";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 80; i++) {
    ctx.strokeStyle = "rgba(" +
      (100 + r() * 60) + "," +
      (70 + r() * 40) + "," +
      (40 + r() * 30) + "," +
      (0.3 + r() * 0.4) + ")";
    ctx.lineWidth = 1 + r() * 3;
    ctx.beginPath();
    const y = r() * size;
    ctx.moveTo(0, y);
    for (let x = 0; x < size; x += 20) {
      ctx.lineTo(x, y + Math.sin(x * 0.02) * 4 + (r() - 0.5) * 3);
    }
    ctx.stroke();
  }
  return tex(ctx.canvas);
}

/** Metal panel grid. */
function metalPanelTexture(seed = 1, size = 512) {
  const ctx = canvas2(size, size);
  const r = rng(seed);
  ctx.fillStyle = "#8a8e94";
  ctx.fillRect(0, 0, size, size);
  const cell = size / 4;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      ctx.fillStyle = r() < 0.5 ? "#9a9ea4" : "#7a7e84";
      ctx.fillRect(i * cell + 4, j * cell + 4, cell - 8, cell - 8);
      ctx.strokeStyle = "#555";
      ctx.lineWidth = 2;
      ctx.strokeRect(i * cell + 4, j * cell + 4, cell - 8, cell - 8);
    }
  }
  return tex(ctx.canvas);
}

/** Fabric / cloth pattern. */
function fabricTexture(seed = 1, size = 256) {
  const ctx = canvas2(size, size);
  const r = rng(seed);
  ctx.fillStyle = "#5a4a38";
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = "rgba(0,0,0,0.15)";
    ctx.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 4) {
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(x, 0, 2, size);
  }
  for (let i = 0; i < 300; i++) {
    ctx.fillStyle = "rgba(0,0,0," + r() * 0.2 + ")";
    ctx.fillRect(r() * size, r() * size, 2, 2);
  }
  return tex(ctx.canvas);
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 15 — MATH HELPERS
// ═════════════════════════════════════════════════════════════════════════════

/** Degrees → radians. */
function toRad(d) { return d * DEG; }

/** Radians → degrees. */
function toDeg(r) { return r / DEG; }

/**
 * Y-rotation to face from `pos` toward `target`.
 * Returns the yaw angle for `Object3D.rotation.y`.
 */
function facingY(pos, target) {
  return Math.atan2(target.x - pos.x, target.z - pos.z);
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 16 — BOUNDS & MEASUREMENT
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Compute world-space bounding box of a group.
 * @param {T.Object3D} g
 * @returns {{min, max, size, center}}
 */
function boundsOf(g) {
  const box = new T.Box3();
  g.updateWorldMatrix(true, true);
  g.traverse(o => {
    if (o.isMesh) {
      o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox.clone();
      b.applyMatrix4(o.matrixWorld);
      box.union(b);
    }
  });
  return {
    min: box.min,
    max: box.max,
    size: box.getSize(V()),
    center: box.getCenter(V()),
  };
}

/**
 * Convenience — world-space center of a group.
 */
function centerOf(g) {
  return boundsOf(g).center;
}

// ═════════════════════════════════════════════════════════════════════════════
//  SECTION 17 — DEBUG
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Dump current cache sizes and keys. Useful in DevTools.
 */
window.__geomStats = function () {
  return {
    geomCacheSize: geomStore.size,
    matCacheSize:  matStore.size,
    glowCacheSize: glows.size,
    geomKeys:      Array.from(geomStore.keys()).slice(0, 50),
    matKeys:       Array.from(matStore.keys()).slice(0, 50),
    glowColors:    Array.from(glows.keys()).slice(0, 20),
  };
};

/**
 * Clear all caches. Useful when debugging memory leaks.
 */
window.__geomClearCaches = function () {
  geomStore.clear();
  matStore.clear();
  glows.clear();
};

/**
 * Test the new primitives by building one of each in a group.
 * Returns the group for inspection.
 */
window.__geomTest = function () {
  const g = new T.Group();
  box(g, 0xff0000, 0, 0, 0, 1, 1, 1);
  cyl(g, 0x00ff00, 2, 0, 0, 0.5, 1);
  rod(g, 0x0000ff, [4, 0, 0], [5, 1, 0], 0.1);
  bevel(g, 0xffff00, 6, 0, 0, 1, 1, 1, 0.15);
  wedge(g, 0xff00ff, 8, 0, 0, 1, 1, 1);
  cone(g, 0x00ffff, 10, 0, 0, 0.5, 1);
  capsule(g, 0xff8800, 12, 0, 0, 0.3, 1);
  torus(g, 0x8800ff, 14, 0, 0, 0.5, 0.15);
  ring(g, 0xff0088, 16, 0, 0, 0.3, 0.5);
  disc(g, 0x88ff00, 18, 0, 0, 0.5);
  sphere(g, 0x0088ff, 20, 0, 0, 0.5);
  pillar(g, 0xff8800, 22, 0, 0, 0.3, 1);
  spike(g, 0x00ff88, 24, 0, 0, 0.3, 1);
  pyramid(g, 0x8800ff, 26, 0, 0, 1, 1, 1);
  stair(g, 0xff0088, 28, 0, 0, 1, 1, 2, 4);
  frame(g, 0x88ff00, 32, 0, 0, 1, 1, 1, 0.1);
  panel(g, 0x0088ff, 34, 0, 0, 1, 1, 1, 0xff0000);
  return g;
};

// Surface library. The four channels are independent scalar fields, NOT sRGB.
// One allocation per game, shared by every batched solid and close-up model.
// All frequencies wrap at the edges, including the low frequency distortion.
const ridgeFinish = Object.freeze({
  strata: 1, steel: 2, timber: 3, plaster: 4, fabric: 5, alloy: 6,
  masonry: 7, canopy: 8, basalt: 9, tank: 10
});
let ridgeAtlas, ridgePaint;
function ridgeFields() {
  if (ridgeAtlas) return ridgeAtlas;
  const N=512, r=rng(317211), fields=new Uint8Array(N*N*4);
  function lattice(nx,ny) {
    const a=Float32Array.from({length:nx*ny},()=>r()-.5);
    return (x,y)=>{
      x*=nx; y*=ny;
      const i=Math.floor(x), j=Math.floor(y);
      let u=x-i,v=y-j; u*=u*(3-2*u); v*=v*(3-2*v);
      const p=i&(nx-1), q=(i+1)&(nx-1), b=(j&(ny-1))*nx, c=((j+1)&(ny-1))*nx;
      return lerp(lerp(a[b+p],a[b+q],u),lerp(a[c+p],a[c+q],u),v);
    };
  }
  const swell=lattice(4,4),grain=lattice(64,64),pits=lattice(128,128);
  const ledge=lattice(8,32),wash=lattice(128,8),stains=lattice(16,16);
  const rock=lattice(4,64),ring=lattice(8,128), patina=lattice(32,8);
  let p=0;
  for(let j=0;j<N;j++) for(let i=0;i<N;i++) {
    const x=i/N,y=j/N;
    const a=swell(x,y), b=stains(x,y), c=grain(x,y), d=pits(x,y), grit=r()-.5;
    const f=y+.054*a+.009*b+.002*c;
    const band=Math.sin(TAU*(f*5+.10*Math.sin(f*TAU*7)));
    const iron=Math.max(0,Math.sin(TAU*(f*13+.18*a))-.81)*142;
    fields[p++]=clamp(128+band*14+ledge(x,f)*34+rock(x,f)*29+12*c+12*d+grit*10-iron,18,235);
    fields[p++]=clamp(134+wash(x,y)*28+patina(x,y)*37+grit*15+c*8-Math.max(0,b+.45*d-.25)*130,15,234);
    const g=f+.012*ledge(x,y);
    fields[p++]=clamp(128+ring(x,g)*60+rock(x,g)*40+19*Math.sin(g*TAU*43)+grit*18+b*17,26,221);
    fields[p++]=clamp(128+48*a+37*b+28*c+30*d+grit*41,8,247);
  }
  // Short scuffs follow the brushed metal direction. Never present on the stone.
  for(let i=0;i<590;i++) {
    const x=r()*N|0,y=r()*N|0,len=2+r()**4*54,slope=(r()-.5)*.23;
    for(let k=0;k<len;k++) {
      const t=(((y+Math.floor(k*slope))&511)*N+((x+k)&511))*4+1;
      fields[t]=Math.min(255,fields[t]+(1-k/len)*68);
    }
  }
  ridgeAtlas=new T.DataTexture(fields,N,N,T.RGBAFormat);
  ridgeAtlas.wrapS=ridgeAtlas.wrapT=T.RepeatWrapping;
  ridgeAtlas.minFilter=T.LinearMipmapLinearFilter; ridgeAtlas.magFilter=T.LinearFilter;
  ridgeAtlas.generateMipmaps=true; ridgeAtlas.needsUpdate=true;
  return ridgeAtlas;
}

function ridgeMaterial() {
  if (ridgePaint) return ridgePaint;
  const atlas=ridgeFields();
  ridgePaint=new T.MeshLambertMaterial({vertexColors:true});
  ridgePaint.onBeforeCompile=shader=>{
    shader.uniforms.uGrain={value:atlas};
    // Most of each surface response is constant over a triangle. Move finish
    // selection, wear and rim light to the vertex stage. One filtered lookup.
    const vary='varying vec4 vField, vFx; varying vec2 vGrainUV;\n';
    shader.vertexShader='attribute vec4 finish;\n'+vary+shader.vertexShader
      .replace('#include <project_vertex>', /* glsl */`
        #include <project_vertex>
        float k=finish.w;
        float h=finish.z;
        vGrainUV=finish.xy;
        vField=vec4(0.);
        float dust=0.,coat=0.,moss=0.;
        if(k>.5){
          if(k<1.5){
            vField=vec4(1.63,0.,0.,.26);dust=1.;
          }else if(k<2.5 || k>9.5){
            vField=vec4(0.,1.35,0.,.26);
            vColor.rgb*=mix(vec3(.68,.57,.53),vec3(1.),smoothstep(-.05,1.42,h));
            coat=.026;
          }else if(k<3.5){
            vField=vec4(0.,0.,1.39,.12);
          }else if(k<4.5){
            vField.w=1.5;
            vColor.rgb*=mix(vec3(.56,.49,.42),vec3(1.),smoothstep(-.1,1.5,h));
          }else if(k<5.5){
            vField=vec4(0.,0.,.41,1.19);
          }else if(k<6.5){
            vField=vec4(0.,1.21,0.,.34);coat=.06;
          }else if(k<7.5){
            vField=vec4(.44,0.,0.,1.43);moss=1.;
          }else if(k<8.5){
            vField=vec4(0.,0.,.45,1.44);
          }else{
            vField=vec4(.98,0.,0.,.85);
            vColor.rgb*=.69+.31*smoothstep(-.05,1.3,h);
          }
        }
        vec3 n=normalize(transformedNormal);
        float edge=1.-abs(dot(n,normalize(mvPosition.xyz)));
        vFx=vec4(h,dust,moss,coat*(edge*edge+.23*max(n.y,0.)));
      `);
    shader.fragmentShader='uniform sampler2D uGrain;\n'+vary+shader.fragmentShader
      .replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        vec4 field=texture2D(uGrain,vGrainUV)-.5;
        diffuseColor.rgb*=max(.23,1.+dot(field,vField));
        float dust=vFx.y*(1.-smoothstep(-.26,1.52,vFx.x+field.a*.94));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.343,.142),dust*.68);
        if(vFx.z>.5){
          vec2 b=vGrainUV*vec2(2.5,5.);
          b.x+=.5*mod(floor(b.y),2.);
          vec2 side=abs(fract(b)-.5);
          diffuseColor.rgb*=1.-.33*smoothstep(.459,.5,max(side.x,side.y));
          float moss=1.-smoothstep(.08,1.75,vFx.x+field.a*2.7+field.r*.52);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.079,.141,.032),.77*moss);
        }
      `).replace('#include <opaque_fragment>', /* glsl */`
        outgoingLight+=vec3(.68,.81,1.)*vFx.w*(1.+field.g);
        #include <opaque_fragment>
      `);
  };
  return ridgePaint;
}

// UV scale is in metres, not unit-cube coordinates. Rigid models use positions
// relative to the batch root, so their finish stays attached through animation.
function ridgeUV(buf,i,kind,x,y,z,nx,ny,nz) {
  const scale=kind===6?.19:kind===5?.26:kind===3?2.45:kind===7?3.5:kind===10?5.8:4.7;
  let u=Math.abs(nx)>Math.abs(nz)?z:x, v=y;
  if (Math.abs(ny)>.72) { u=x;v=z; }
  if(kind===1||kind===9){u=.069*x+.048*z;v=y*.154+.006*x-.004*z;}
  else {u/=scale;v/=scale;}
  const j=i*4;
  buf[j]=u;buf[j+1]=v;buf[j+2]=y;buf[j+3]=kind;
}
