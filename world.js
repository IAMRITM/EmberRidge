"use strict";

// ============================================================================
//  Tuning constants
// ============================================================================
const SKY_RADIUS      = 195;
const SKY_SEG_W       = 40;
const SKY_SEG_H       = 19;
const SHADOW_SIZE     = 2048;
const SHADOW_SPAN     = 45;
const SHADOW_FAR      = 145;
const SHADOW_BIAS     = -0.00023;
const SHADOW_NORMAL_B = 0.032;

// Visual grading is kept separate from MAPS (which also drives AI, HUD and saves).
// Sky zenith, horizon, distance fog, density, key, key strength, sky fill, ground bounce, fill strength.
const RIDGE_WEATHER = [
  [0x213f56,0xffbb78,0xd19364,.0150,0xffcc88,2.38,0xfff0d7,0x839fb2,1.94],
  [0x1374ae,0xffe6c1,0xf5c299,.0125,0xffe9c2,2.24,0xfff4e3,0xb6b8bf,1.87],
  [0x375d8c,0xeffaff,0xbddbed,.0162,0xfff6df,2.17,0xe0f3ff,0xa0bfe1,1.82],
  [0x061831,0x6291b5,0x43688a,.0182,0xbddfff,2.25,0xbadaff,0x9d8bb3,1.95],
  [0x237078,0xfff8bf,0x96bc91,.0175,0xffe6a1,2.52,0xe1ffe9,0x98b68b,1.82],
  [0x076fae,0xffefd2,0xffdba6,.0125,0xffe5b3,2.22,0xfff4df,0xa7cfe9,1.97],
  [0x251d3d,0xff7c38,0xa05243,.0170,0xffae6f,2.28,0xffdccb,0xdf7b59,1.95],
  [0x105875,0xfff1d2,0x97c6d6,.0135,0xffe6b5,2.28,0xd8f3ff,0x89b6cc,1.86],
  [0x120c3b,0xd251a6,0x673f8b,.0167,0xd1bbff,2.11,0x9fdfff,0xc577db,1.98],
  [0x0d1029,0xff673a,0x9c4345,.0155,0xffae71,2.18,0xffd2ce,0xbd749a,1.83]
];

const WEATHER_CEILING = 16;
const WEATHER_FLOOR   = 0.1;
const WEATHER_COUNT   = { default: 410, dock: 940 };
const DETAIL_COUNT    = { heavy: 460, light: 130 };
const FLAG_SEGMENTS   = 12;
const MIRROR          = [-1, 1];

const HEAVY_DETAIL_LEVELS = new Set([0, 1, 2, 4, 5, 9]);
const URBAN_LEVELS        = new Set([3, 8]);
const SEA_LEVELS          = new Set([3, 7, 8]);
const NIGHT_LEVELS        = new Set([3, 6, 8, 9]);

// ============================================================================
//  Sky dome
// ============================================================================
function skyDome(scene, m, id) {
  const uniforms = {
    cloudTex: { value:ridgeFields() },
    topCol:  { value: new T.Color(m.top) },
    lowCol:  { value: new T.Color(m.horizon) },
    sunDir:  { value: V(...m.sun).normalize() },
    night:   { value: NIGHT_LEVELS.has(id) ? 1 : 0 },
    eclipse: { value: id === 9 ? 1 : 0 },
  };

  const shader = owned(new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vDir;
      uniform vec3 topCol, lowCol, sunDir;
      uniform float night, eclipse;

      float hash(vec2 p) {
        return fract(sin(dot(mod(p, 256.0), vec2(127.1, 311.7))) * 43758.545);
      }
      uniform sampler2D cloudTex;

      void main() {
        vec3 d = normalize(vDir);
        float y = clamp(d.y, 0.0, 1.0);
        float s = distance(d, sunDir);

        vec3 col = mix(lowCol, topCol, pow(smoothstep(-0.06, 0.81, y), 0.51));

        // Cloud layer
        vec2 x = d.xz / (y + 0.04) * vec2(2.4, 4.2);
        float q=.5+2.25*(texture2D(cloudTex,x*.143,2.65).a-.5);
        col = mix(col, mix(lowCol, vec3(1.0, 0.85, 0.68), 0.3 * (1.0 - night)),
                  smoothstep(0.52, 0.72, q) * 0.53 * smoothstep(0.04, 0.21, y));

        // Stars
        col += smoothstep(0.997, 1.0,
                hash(floor(d.xy * 650.0) + floor(d.z * 350.0))) * night * y * 0.9;

        // Sun disc + glow
        vec3 sc = mix(vec3(1.0, 0.69, 0.32), vec3(0.6, 0.81, 1.0),
                      night * (1.0 - eclipse));
        col += sc * (pow(max(dot(d, sunDir), 0.0), 15.0) * 0.57
                   + exp(-abs(s - 0.084) * 36.0) * 1.1);

        // Eclipse
        col = mix(col, mix(vec3(1.0, 0.951, 0.65), vec3(0.04, 0.01, 0.045), eclipse),
                  1.0 - smoothstep(0.082, 0.084, s));

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  }));

  const sky = mesh(
    scene,
    geom("sky", () => new T.SphereGeometry(SKY_RADIUS, SKY_SEG_W, SKY_SEG_H)),
    shader, 0, 0, 0
  );
  // Test against opaque world depth before running the sky shader.
  sky.renderOrder = 20;
  return sky;
}

// ============================================================================
//  World builder
// ============================================================================
function buildWorld(id) {
  // --------------------------------------------------------------------------
  // 1. Scene, lights, ground
  // --------------------------------------------------------------------------
  const [top,horizon,fog,density,key,power,fill,bounce,ambient]=RIDGE_WEATHER[id];
  const m = MAPS[id];
  const rockFeet=[];
  const F=ridgeFinish;
  const wallFinish=[F.timber,F.plaster,F.steel,F.steel,F.masonry,F.plaster,
                    F.steel,F.steel,F.alloy,F.basalt][id];
  const R   = m.r, D = m.d;
  const A   = m.accent, B = m.trim, C = m.wall;
  const r   = rng(5461 + id * 1731);
  const rr  = (a, b) => a + r() * (b - a);
  const pick = a => a[Math.floor(r() * a.length)];

  const dark  = 0x29303a;
  const steel = 0x5b6366;
  const bone  = 0xd6ccad;

  const urban = URBAN_LEVELS.has(id);
  const sea   = SEA_LEVELS.has(id);
  const night = NIGHT_LEVELS.has(id);
  const snow  = id === 2;

  const scene = new T.Scene();
  const sky   = skyDome(scene, {...m,top,horizon}, id);
  const land  = group(scene);
  const far   = group(scene);
  const s     = group(scene);
  const walls = [];
  const props = [];
  const flags = [];
  const rotors = [];

  scene.background = new T.Color(fog);
  scene.fog        = new T.FogExp2(fog,density);

  const sun = new T.DirectionalLight(key,power);
  sun.position.set(...m.sun).normalize().multiplyScalar(68);
  sun.position.y = Math.max(36, sun.position.y);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
  Object.assign(sun.shadow.camera, {
    left: -SHADOW_SPAN, right: SHADOW_SPAN,
    bottom: -SHADOW_SPAN, top: SHADOW_SPAN,
    near: 1, far: SHADOW_FAR,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = SHADOW_NORMAL_B;
  sun.shadow.bias       = SHADOW_BIAS;
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = true;
  scene.add(sun);
  scene.add(new T.HemisphereLight(fill,bounce,ambient));

  // --------------------------------------------------------------------------
  // 2. Helpers (closures over land/far/etc.)
  // --------------------------------------------------------------------------
  function solid(x, z, w, d, h, y = 0) {
    walls.push({ x, z, x1: x - w / 2, x2: x + w / 2,
                 z1: z - d / 2, z2: z + d / 2, lo: y, hi: y + h });
  }
  function wall(x, z, w, d, h, c = C, y = 0) {
    solid(x, z, w, d, h, y);
    const panel=box(land, c, x, y + h * 0.5, z, w, h, d);
    panel.userData.finish=wallFinish;
    return panel;
  }
  function strip(x, z, w, d, c = A, y = 0.018) {
    box(land, c, x, y, z, w, 0.012, d);
  }
  function light(x, y, z, w, h, d, c = A, glow = 0, ry = 0) {
    const b = box(land, c, x, y, z, w, h, d, false);
    const target = b || land.children[land.children.length - 1];
    if (ry && target) target.rotation.y = ry;
    if (glow) halo(s, x, y, z + 0.08, c, glow);
    return b;
  }
  function pole(x, z, h = 5) {
    cyl(land, B, x, h * 0.5, z, 0.086, h);
    cyl(land, B, x, 0.45, z, 0.17, 0.9);
    box(land, dark, x, h, z + 0.55, 0.18, 0.2, 1.3);
    light(x, h - 0.12, z + 1, 0.34, 0.12, 0.65, 0xffdb94, 1.7);
  }
  function wire(a, b) {
    let l = a;
    for (let i = 1; i <= 9; i++) {
      const t = i / 9;
      const q = a.map((v, j) =>
        lerp(v, b[j], t) - (j === 1 ? Math.sin(PI * t) * 1.4 : 0));
      rod(land, 0x211c23, l, q, 0.029, 4);
      l = q;
    }
  }
  function sign(x, y, z, w, h, word, bg = "#24363a", fg = "#fff4d4", angle = 0) {
    const c = canvas2(512, Math.max(64, Math.floor(512 * h / w)));
    c.fillStyle = bg; c.fillRect(0, 0, 512, c.canvas.height);
    c.font = "900 " + c.canvas.height * 0.75 + "px sans-serif";
    c.fillStyle = fg; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(word, 256, c.canvas.height * 0.55, 460);
    const a = mesh(s, quad,
      owned(new T.MeshBasicMaterial({ map: tex(c.canvas) })),
      x, y, z, w, h);
    a.rotation.y = angle;
  }
  function banner(x, y, z, c = A, length = 2.2) {
    cyl(land, B, x, y * 0.5, z, 0.047, y + 0.22);
    // A continuous strip pinned to the pole instead of disconnected boxes.
    const cloth=new T.PlaneGeometry(length,1,FLAG_SEGMENTS,1);
    cloth.translate(length*.5,-.51,0);
    cloth.userData.baked=true;
    const clothMat=owned(new T.MeshLambertMaterial({color:c,side:T.DoubleSide}));
    const flag=mesh(scene,cloth,clothMat,x,y,z);
    flags.push(flag);
  }
  function pine(p, x, z, h, collide = false) {
    const rad  = h * rr(0.157, 0.234);
    const tone = pick(snow
      ? [0x355468, 0x32465b, 0x2b4a57]
      : [0x26433c, 0x243b37, 0x345149, 0x48583a]);
    const bark=cyl(p, 0x49382f, x, h * 0.22, z, h * 0.033, h * 0.44, 0.65, 6);
    if(p===land)bark.userData.finish=F.timber;
    for (let i = 0; i < 3; i++) {
      const a = rad * (1 - i * 0.205);
      const k = cyl(p, tone, x, h * (0.445 + 0.177 * i), z,
                    a, h * (0.414 - i * 0.01), 0.025, 7);
      k.rotation.y = i * 1.7;
      if(p===land)k.userData.finish=F.canopy;
      if (snow) cyl(p, 0xe5f2ff, x, h * (0.51 + 0.18 * i), z,
                    a * 0.77, h * 0.36, 0.02, 7);
    }
    if (collide) {
      solid(x, z, 0.49, 0.49, h * 0.55);
      for (let i = 0; i < 6; i++) {
        const a = i * TAU / 6;
        rod(p, 0x44332a,
          [x, h * 0.26, z],
          [x + Math.sin(a) * rad * 0.74, h * 0.25, z + Math.cos(a) * rad * 0.74],
          0.053, 5);
      }
    }
  }
  function palm(x, z, h, tree = false) {
    cyl(land, 0x684636, x, h / 2, z, 0.24, h, 0.63, 7).userData.finish=F.timber;
    solid(x, z, 0.45, 0.45, h);
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8, rad = rr(1.2, 1.85);
      const v = mesh(land, tree ? stone : diamond,
        pick([0x3c683e, 0x618439, 0x829532, 0x426c4d]),
        x + Math.sin(a) * rad, h + rr(-0.45, 0.45), z + Math.cos(a) * rad,
        tree ? 1.85 : 0.68, tree ? 1.1 : 0.23, rad * 1.31);
      v.userData.finish=F.canopy;
      v.rotation.order = "YXZ";
      v.rotation.y = a;
      v.rotation.x = rr(-0.3, 0.45);
    }
  }
  function rock(x, z, w, h, d, c = C) {
    const c1=id===1 ? (c===C ? [0xb45638,0xa84c35,0xc1643e,0xb55232]
      : [0xc97b4f,0xcb7548,0xcb7041,0xd08250])[(Math.abs(Math.floor(x+z*.5)))%4] : c;
    const b = mesh(land, stone, c1, x, h * 0.38, z, w * 0.64, h * 0.72, d * 0.64);
    b.userData.finish=id===1?F.strata:F.basalt;
    rockFeet.push([x,z,w,d]);
    b.rotation.y = rr(-0.41, 0.4);
    b.rotation.z = rr(-0.24, 0.24);
    solid(x, z, w * 0.93, d * 0.93, h * 0.93);
  }
  function crate(x, z, n = 1, co = 0x92623f, size = 1.68, y = 0) {
    solid(x, z, size, size, n * size, y);
    for (let j = 0; j < n; j++) {
      const k = y + (j + 0.5) * size;
      bevel(land, co, x, k, z, size * 0.955, size * 0.96, size * 0.97, 0.05)
        .userData.finish=co===0x92623f?F.timber:F.steel;
      for (const a of MIRROR) {
        box(land, B, x + a * size * 0.34, k, z, size * 0.095, size, size);
        box(land, B, x, k + a * size * 0.38, z, size * 1.005, size * 0.096, size);
        box(land, 0xe1bb65, x + a * size * 0.34, k + 0.15 * size, z + size * 0.51,
            size * 0.095, 0.13, 0.025);
      }
      box(land, 0xcac1a3, x + 0.13 * size, k, z + size * 0.493,
          0.29 * size, 0.21 * size, 0.022);
      for (let i = 0; i < 3; i++)
        box(land, 0x4e5053, x + 0.13 * size, k + i * 0.055, z + size * 0.505,
            0.24 * size, 0.025, 0.02);
    }
  }
  function container(x, z, axis, color, n = 1) {
    const g = group(land, x, 0, z);
    if (axis) g.rotation.y = HALF;
    solid(x, z, axis ? 3.2 : 8, axis ? 8 : 3.2, n * 3.1);
    for (let l = 0; l < n; l++) {
      const y = l * 3.1;
      box(g, color, 0, y + 1.55, 0, 7.99, 3.04, 3.15);
      for (const a of MIRROR) {
        for (let i = -11; i < 12; i++)
          box(g, color, i * 0.33, y + 1.55, a * 1.59, 0.195, 2.79, 0.059);
        for (const j of [0.12, 2.98])
          box(g, 0x353c47, 0, y + j, a * 1.59, 8, 0.21, 0.103);
        for (const j of MIRROR) {
          box(g, dark, a * 3.94, y + 1.55, 1.54 * j, 0.2, 3.11, 0.22);
          box(g, 0x96a6a6, a * 4.02, y + 1.55, 0.65 * j, 0.08, 2.8, 0.076);
        }
        box(g, bone, 2.6, y + 2.03, 1.65 * a, 1.45, 0.66, 0.054);
        box(g, B, 2.6, y + 2.08, 1.69 * a, 1.1, 0.14, 0.01);
      }
    }
  }
  function barricade(x, z, w = 4, a = false, col = 0x747676) {
    const p = group(land, x, 0, z);
    if (a) p.rotation.y = HALF;
    solid(x, z, a ? 0.8 : w, a ? w : 0.8, 1.06);
    box(p, col, 0, 0.23, 0, w, 0.46, 0.86);
    box(p, col, 0, 0.72, 0, w, 0.76, 0.53);
    for (let i = -1; i <= 1; i++)
      box(p, A, w * 0.31 * i, 0.79, 0, 0.33, 0.57, 0.556).rotation.z = -0.42;
  }
  function stairs(x, z, w, h, n = 16) {
    const rise  = h / n;
    const tread = 0.42;
    for (let i = 0; i < n; i++) {
      const k = h - i * rise;
      wall(x, z + (i + 0.5) * tread, w, tread + 0.008, k, B);
      box(land, i % 4 === 0 ? A : 0x9e9584,
          x, k - 0.05, z + (i + 1) * tread, w + 0.03, 0.097, 0.06);
    }
  }
  function tower(x, z, height = 4.2, roof = true) {
    const h = height;
    for (const i of MIRROR) for (const j of MIRROR) {
      wall(x + i * 2.13, z + j * 2.13, 0.22, 0.22, h + (roof ? 3 : 0.86), B);
      box(land, A, x + i * 2.13, h - 0.65, z + j * 2.13, 0.28, 0.62, 0.28);
    }
    for (const i of MIRROR) {
      rod(land, B, [x + 2.13 * i, 0, z - 2.13],
                   [x + 2.13 * i, h, z + 2.13], 0.094);
      rod(land, B, [x + 2.13 * i, 0, z + 2.13],
                   [x + 2.13 * i, h, z - 2.13], 0.094);
      wall(x + i * 2.26, z, 0.16, 4.7, 0.74, C, h);
      light(x + i * 2.26, h + 0.75, z, 0.19, 0.06, 4.7, A);
    }
    wall(x, z, 4.72, 4.72, 0.23, B, h - 0.23);
    wall(x, z - 2.27, 4.54, 0.18, 0.72, C, h);
    stairs(x, z + 2.36, 2.22, h, Math.ceil(h / 0.26));
    if (roof) {
      wall(x, z, 5.25, 5.25, 0.25, B, h + 3);
      light(x, h + 2.87, z + 2.43, 4.95, 0.11, 0.11, 0xffbf55);
      banner(x + 2, h + 5, z - 0.8);
    } else banner(x + 2, h + 2.75, z - 1);
    sign(x, h - 0.28, z + 2.4, 2.72, 0.52, "▲   HIGH GROUND", "#ff742b", "#242328");
  }
  function house(x, z, w = 8, d = 7, h = 3.65, roof = 0, tag = "01") {
    const t = 0.32, f = z + d / 2;
    for (const i of MIRROR) {
      const half = (w - 2.3) * 0.5;
      wall(x + i * (1.15 + half * 0.5), f, half, t, h, C);
      wall(x + i * (w / 2 - t / 2), z, t, d, 1.02, C);
      wall(x + i * (w / 2 - t / 2), z, t, d, h - 2.55, C, 2.55);
      for (const j of MIRROR)
        wall(x + i * (w / 2 - t / 2),
             z + j * (d - 2.6) * 0.25 + j * 1.3,
             t, (d - 2.6) * 0.5, 1.53, C, 1.02);
      box(land, B, x + i * (w / 2 - t / 2), 1.02, z, t + 0.26, 0.12, 3);
      box(land, B, x + i * 1.18, 1.35, f, 0.16, 2.7, 0.53);
      box(land, B, x + i * (w / 2 - 0.16), h / 2, f, h * 0.092, h, 0.57);
      box(land, B, x + i * (w / 4 + 0.55), 0.26, f,
          (w - 2.3) * 0.5, 0.51, t + 0.08);
      if (roof === 1)
        for (let k = 0.7; k < h; k += 0.37)
          box(land, 0x784c35, x + i * (w / 4 + 0.55), k, f,
              (w - 2.3) * 0.5, 0.036, t + 0.04);
      if (roof === 2)
        box(land, A, x + i * (w / 4 + 0.55), h * 0.62, f,
            (w - 2.3) * 0.5, 0.43, t + 0.048);
    }
    wall(x, f, 2.3, t, h - 2.7, C, 2.7);
    wall(x, z - d / 2, w, t, h, C);
    wall(x, z, w + 0.65, d + 0.7, 0.27, B, h);
    box(land, B, x, 2.74, f, 2.6, 0.18, 0.55);
    light(x, h - 0.18, f + 0.22, 1.45, 0.15, 0.25, 0xffdf8e, 1.3);
    sign(x + w * 0.32, 1.94, f + 0.215, 1.37, 1.15, tag, "#22353b");
    strip(x, z, w - 0.46, d - 0.36, roof === 1 ? 0x735640 : 0x667074);
    light(x, h - 0.04, z, 1.4, 0.08, 0.45, 0xffde99);
    if (roof === 1) {
      for (const i of MIRROR) {
        box(land, snow ? 0xe1eaeb : B, x + i * w * 0.25, h + 1.04, z,
            w * 0.62, 0.22, d + 1.14).rotation.z = -i * 0.41;
        rod(land, B, [x, h + 1.98, f + 0.5],
                     [x + i * (w * 0.56), h + 0.08, f + 0.5], 0.15, 6);
      }
      for (let i = -10; i <= 10; i++) {
        const hh = (10 - Math.abs(i)) * 0.18 + 0.1;
        box(land, C, x + w * i / 20, h + 0.18 + hh / 2, z,
            w * 0.052, hh, d);
      }
      box(land, 0x695143, x + 2, h + 1.35, z - 1, 0.85, 2.7, 1);
    } else if (roof === 0) {
      stairs(x - w / 2 - 1.6, z - d / 2 + 1.4, 2.25, h + 0.27);
      box(land, B, x - w / 2 - 1.6, h + 0.15, z - d / 2 + 0.24,
          3.23, 0.24, 2.4);
      solid(x - w / 2 - 1.6, z - d / 2 + 0.24, 3.23, 2.4, 0.24, h + 0.03);
      banner(x + w / 2 - 0.7, h + 3.45, z + 0.3);
    } else {
      box(land, A, x, h + 0.19, z, w + 0.84, 0.16, d + 0.8);
      box(land, B, x + 1, h + 0.7, z - 0.7, 2.4, 0.88, 2.3);
      for (let j = 0; j < 4; j++)
        box(land, steel, x + 1, h + 0.52 + j * 0.15, z + 0.47,
            1.97, 0.062, 0.1);
    }
  }
  function tent(x, z, col) {
    const w = 5, d = 6;
    for (const a of MIRROR) {
      wall(x + 2.34 * a, z, 0.18, d, 2.48, col);
      box(land, col, x + 1.27 * a, 2.91, z, 3.12, 0.15, d + 0.38)
        .rotation.z = -a * 0.46;
      for (const i of [-3, 0, 3]) {
        box(land, B, x + 2.47 * a, 1.23, z + i, 0.12, 2.46, 0.12);
        rod(land, B, [x, 3.66, z + i],
                     [x + a * 2.59, 2.42, z + i], 0.068);
      }
    }
    wall(x, z - 3, w, 0.14, 2.74, col);
    wall(x, z, w, d, 0.18, col, 2.61);
    strip(x, z, 4.8, 6, 0x6a6452);
    light(x, 2.44, z + 3, 0.54, 0.12, 0.13, 0xffd284, 1);
  }
  function radio(x, z, h = 14, p = land) {
    for (const a of MIRROR) for (const b of MIRROR) {
      const point = y => [x + a * (1 - y / h * 0.78), y, z + b * (1 - y / h * 0.78)];
      rod(p, 0x453636, point(0), point(h), 0.086);
      for (let i = 0; i < 8; i++) {
        const l = point(h * i / 8);
        const u = point(h * (i + 1) / 8);
        if (a === b) u[0] = 2 * x - u[0]; else u[2] = 2 * z - u[2];
        rod(p, i % 2 ? 0xa64a35 : bone, l, u, 0.052, 5);
      }
    }
    cyl(p, 0x692d2a, x, h + 0.95, z, 0.075, 2.5);
    for (const a of MIRROR)
      box(p, bone, x + a * 0.42, h * 0.87, z, 0.34, 1.66, 0.47);
    box(p, 0xff4322, x, h + 2.18, z, 0.34, 0.4, 0.34, false);
    halo(s, x, h + 2.2, z, 0xff3311, 2.7);
    if (p === land) solid(x, z, 1.8, 1.8, h);
  }
  function tank(x, z, size = 2, h = 6, c = steel) {
    solid(x, z, size * 1.8, size * 1.8, h);
    cyl(land, c, x, h * 0.5, z, size, h, 1, 16).userData.finish=F.tank;
    for (const y of [0.23, h * 0.68, h - 0.1])
      cyl(land, y === 0.23 ? B : A, x, y, z, size + 0.06, 0.27, 1, 16);
    cyl(land, B, x, h + 0.15, z, size, 0.42, 0.4, 16);
    for (let i = 0; i < h / 0.32; i++)
      box(land, dark, x, i * 0.32, z + size, 0.61, 0.062, 0.16);
  }
  function arch(x, z, w, h) {
    for (const a of MIRROR) {
      wall(x + a * w / 2, z, 1.4, 1.55, h);
      wall(x + a * w / 2, z, 1.9, 1.9, 0.45, B, h - 0.72);
      wall(x + a * w / 2, z, 1.91, 1.91, 0.54, B);
    }
    wall(x, z, w + 2.34, 1.84, 0.77, C, h);
    wall(x, z, w + 2.66, 2, 0.22, A, h + 0.77);
    box(land, A, x, h + 0.26, z, 0.88, 1.03, 1.98).rotation.z = PI * 0.25;
  }
  function drums(x, z) { props.push([x, z]); }
  function lane(x, z, w, d) {
    // The driving surface is part of the continuous floor texture.
    for (const a of MIRROR)
      for (let i = -d * 0.5; i < d * 0.5 - 1.4; i += 2.6)
        strip(x + a * (w * 0.5 - 0.34), z + i + 0.75,
              id === 0 ? 0.12 : 0.17, 1.51,
              id === 0 ? 0x705444 : A, 0.018);
  }
  function rotor(x, z) {
    const h = 14;
    cyl(far, bone, x, 5, z, 0.73, 19, 0.4);
    const g = group(scene, x, h, z);
    if (rotors.length) {g.removeFromParent();rotors.push(g);return;}
    for (let i = 0; i < 3; i++) {
      const a = group(g);
      a.rotation.z = i * TAU / 3;
      box(a, 0xf5edce, 0, 4, 0.34, 0.47, 8, 0.21);
      box(a, 0xd86042, 0, 7.53, 0.34, 0.5, 1.01, 0.22);
    }
    cyl(g, B, 0, 0, 0.24, 0.63, 1.5).rotation.x = HALF;
    batch(g,false,false);
    g.removeFromParent();
    rotors.push(g);
  }
  function crane(x, z) {
    for (const i of MIRROR)
      box(far, 0xd37f37, x + 1.6 * i, 5, z, 0.63, 17, 1.6);
    box(far, 0xe17b3d, x - 4, 13, z, 20, 1.08, 1.4);
    box(far, 0x723843, x + 4, 15, z, 2.7, 3, 2);
    rod(far, B, [x + 3, 17, z], [x - 14, 13.55, z], 0.086);
    rod(far, B, [x - 9, 13, z], [x - 9, 8, z], 0.057);
    box(far, 0xffc356, x - 9, 7.7, z, 0.76, 0.53, 0.76);
  }
  function portal(x, z, h, w = 3) {
    wall(x, z, w, w, h, B);
    box(land, C, x, h * 0.55, z, w * 0.82, h * 0.82, w * 1.01);
    light(x, h * 0.58, z, 0.21, h * 0.68, w * 1.024, A, 0);
    light(x, h - 0.16, z, w + 0.11, 0.12, w + 0.1, A);
  }

  // --------------------------------------------------------------------------
  // 3. Level builders (each in its own function → clean scoping)
  // --------------------------------------------------------------------------
  function buildLevel0() {
    // Wheel ruts are baked on the floor, avoiding 672 small meshes.
    tower(-12, 10, 4.25);
    house(11, 4, 9, 7, 3.54, 1, "01");
    house(-13, -12, 8, 7, 3.5, 1, "02");
    tent(17, -13, 0x5c715a);
    tent(-20, 1, 0x757546);
    tent(20, 18, 0x5e694f);
    radio(6, -15, 14.4);
    banner(6, 5, 8);
    pole(-4, 7);
    pole(-5, -17);
    wire([-4, 5, 7], [-5, 5, -17]);
    wire([-4, 5, 7], [-10, 7.3, 12]);
    crate(5, 13);
    crate(6.76, 13, 2);
    crate(-6, -3, 2);
    crate(-4.3, -3);
    crate(11, -10);
    crate(-17, 16);
    barricade(1, 3, 3.9);
    barricade(-2, -13, 4);
    barricade(16, -4, 4, true);
    drums(4, 12.4);
    drums(-3, -2);
    drums(14, -11);
    drums(-16, -7);

    for (const [x, z] of [
      [-21, 19], [15, 11], [-20, -18], [11, -21], [-9, -22], [21, -4],
      [-8, 1], [-17, 22], [23, 11], [2, -10], [18, -21], [-23, 9],
    ]) pine(land, x, z, rr(5, 10), true);

    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 3 - j; k++)
        cyl(land, 0x855b36, 11 + (k - 1 + j * 0.5) * 0.75, 0.39 + j * 0.68, 17,
            0.385, 4.34, 1, 10).rotation.x = HALF;
    solid(11, 17, 2.25, 4.34, 1.97);
    for(const o of land.children){
      if(o.material===mat(0x855b36))o.userData.finish=F.timber;
    }
  }

  function buildLevel1() {
    for (const [x, z, w, h, d] of [
      [-9, 15, 7, 7, 8], [9, 9, 8, 10, 7], [-6, -4, 7, 6, 9],
      [9, -14, 8, 7, 6], [-15, -24, 7, 10, 8], [18, 23, 4, 5, 9],
    ]) {
      rock(x, z, w, h, d);
      rock(x + w * 0.4, z + d * 0.33, w * 0.6, h * 0.55, d * 0.6, 0xc87945);
    }
    tower(16, -21, 4.3, false);
    house(-15, -12, 7, 5, 3.5, 2, "M");
    arch(0, 3, 6, 5.3);

    for (const a of MIRROR) {
      for (let i = -2; i < 3; i++) {
        const x = i * 9, z = 20 * a;
        cyl(land, B, x, 3, z, 0.21, 6);
      }
      rod(land, 0xb38456, [-20, 6, a * 20], [20, 6, a * 20], 0.37);
    }
    for (let i = 0; i < 14; i++) {
      const x = (i % 2 ? 1 : -1) * rr(18, 22), z = rr(-30, 30);
      cyl(land, 0x456a46, x, 1.2, z, 0.24, 2.4);
      for (const j of MIRROR) {
        box(land, 0x476649, x + 0.31 * j, 1.36 + j * 0.21, z, 0.64, 0.27, 0.25);
        cyl(land, 0x546d46, x + 0.57 * j, 1.72 + j * 0.21, z, 0.144, 0.92);
      }
    }
    container(-16, 23, false, 0x457786);
    crate(4, 17);
    crate(-9, 6);
    barricade(-1, -14);
    drums(6, 12);
    drums(-9, 3);
    drums(13, -9);
  }

  function buildLevel2() {
    m.points.forEach(([x, z]) => tower(x, z, 5.2, false));
    house(-11, -15, 7, 6, 3.5, 2, "B");
    house(12, 9, 8, 7, 3.6, 1, "A");
    for (const a of MIRROR) {
      const x = a * 21;
      tank(x, -22, 4, 4, 0x8d99a6);
      mesh(land, sph, 0xebedf2, x, 4.25, -22, 4.48, 4.48, 4.48);
      radio(a * 26, -24, 11);
    }
    crate(-10, 11, 2, 0x4d6377);
    crate(-8.3, 11);
    container(-10, -2, true, 0xb34332);
    barricade(1, 17, 5);
    barricade(0, 2, 5);
    barricade(8, -10, 5);
    barricade(-20, 20, 4);
    for (const a of MIRROR)
      for (let i = 0; i < 7; i++)
        pine(land, a * rr(23, 28), rr(-11, 26), rr(5, 10), true);
    drums(-7, 9);
    drums(15, -3);
  }

  function buildLevel3() {
    for (let i = -1; i <= 1; i++) crane(i * 18, -36);
    lane(0, 0, 9, 55);
    for (const [x, z, a, n] of [
      [-18, 15, 0, 2], [-8, 9, 1, 1], [12, 16, 0, 1], [20, 8, 1, 2],
      [-19, 0, 1, 1], [8, 3, 0, 1], [-12, -8, 0, 2], [13, -11, 1, 1],
      [-21, -18, 0, 2], [5, -18, 0, 2],
    ]) container(x, z, a, pick([0xaa3e39, 0xde8634, 0x247683, 0x5267b0]), n);
    tower(22, -12, 4.17);
    house(-11, -19, 7, 6, 3.5, 2, "05");
    for (const i of MIRROR) {
      pole(5 * i, -6, 6);
      pole(4.5 * i, 16, 6);
      barricade(4.5 * i, -4, 3, true);
      drums(i * 12, 6);
      drums(i * 9, -12);
    }
    sign(5, 3.25, -16.29, 6, 1.37, "DOCK   //   04", "#0bb2bd", "#fff");
  }

  function buildLevel4() {
    arch(0, 13, 7, 5.8);
    arch(0, -12, 9, 6.6);
    for (const a of MIRROR) {
      for (let i = -1; i <= 1; i++) {
        const x = a * (12 + (i === 0 ? 1 : 0)), z = 14 * i;
        wall(x, z, 4, 4, 1.2, B);
        wall(x, z, 3.15, 3.15, 2.1, C, 1.2);
        wall(x, z, 2.76, 2.76, rr(1, 3), B, 3.3);
        wall(x, z, 2.12, 2.12, 1.2, C, 5);
        box(land, A, x, 2.55, z, 3.4, 0.31, 3.41);
        palm(a * rr(21, 25), z + 4, rr(6, 10), true);
      }
      for (let i = 0; i < 6; i++)
        palm(a * rr(25, 28), rr(-25, 25), rr(6, 11));
      wall(a * 21, -12, 7, 2.33, 2.4);
      wall(a * 17, 20, 4, 2.3, 1.28);
      drums(a * 9, 13);
    }
    tower(-21, -6, 3.74, false);
    rock(6, 6, 4, 2.14, 3);
    rock(-6, -5, 4, 2.75, 4);
    arch(18, 8, 5.6, 4.1);
  }

  function buildLevel5() {
    house(-12, 11, 8, 7, 3.7, 0, "61");
    house(13, 10, 7, 9, 4, 0, "62");
    house(0, -3, 8, 7, 3.6, 0, "63");
    house(-16, -16, 9, 7, 3.8, 0, "64");
    house(18, -7, 7, 6, 3.7, 0, "65");
    arch(0, 13, 7, 4.5);
    arch(9, -10, 4.6, 5.3);
    arch(-8, -6, 4.7, 4.65);
    for (let i = -2; i <= 2; i++) {
      const x = i * 11;
      box(far, C, x, 2, -33, 10, 8, 7);
      mesh(far, sph, i % 2 ? A : 0xe6cb96, x, 6, -33, 4.6, 4.5, 4.6);
      cyl(far, B, x, 10, -33, 0.095, 3);
    }
    for (const a of MIRROR) {
      palm(a * 19, 19, 7);
      palm(a * 22, 2, 6);
      palm(a * 22, -20, 7);
      drums(a * 7, 8);
      crate(a * 7, -16, 2);
    }
    for (const z of [8, 12, -13]) {
      wire([-11, 6, z], [11, 6, z]);
      for (let i = -9; i < 10; i += 1.5) {
        const y = 5.56 - Math.sin((i + 11) * PI / 22) * 1.4;
        box(land, pick([0xdc602a, 0x11858e, bone]),
            i, y, z, 1.18, 0.87, 0.045).rotation.z = i * 0.026;
      }
    }
  }

  function buildLevel6() {
    lane(0, 0, 8, 57);
    for (const a of MIRROR) {
      for (let i = -1; i <= 1; i++) {
        tank(a * 11, i * 15, 2.84, rr(5, 9), C);
        tank(35 * a, i * 19, 2.9, 19, steel);
        drums(a * 7, i * 15 + 2);
      }
      for (let i = 0; i < 3; i++)
        rod(land, i === 1 ? A : B,
            [a * 11, 5 + i * 0.66, -27],
            [a * 11, 5 + i * 0.66, 27], 0.33, 12);
      for (let i = 0; i < 4; i++) {
        const z = -21 + i * 14;
        box(land, B, a * 25, 2.73, z, 0.68, 5.46, 1);
        solid(a * 25, z, 0.68, 1, 5.46);
      }
      light(a * 25, 5.46, 0, 0.46, 0.43, 53, 0xff7c28);
      for (let j = 0; j < 13; j++)
        light(a * 17, 0.026, -26 + j * 4, 2.1, 0.04, 0.68, 0xff591b);
      tower(a * 22, a * 4 - 4, 4.3, false);
      crate(a * 5, 12, 2, 0x616362);
    }
    arch(0, -10, 10, 5);
    container(0, 3, 0, 0x4f616a);
    barricade(0, -17);
  }

  function buildLevel7() {
    for (let i = -1; i <= 1; i++) {
      rotor(i * 31, -48);
      rotor(39, i * 25);
      rotor(-42, i * 25);
    }
    lane(0, 0, 11, 71);
    for (const a of MIRROR) {
      container(a * 13, 14, 1, C, 2);
      house(a * 16, -10, 7, 7, 3.7, 2, "H");
      tank(a * 10, -24, 3, 6, 0xbebdbc);
      pole(a * 7, -13);
      crate(a * 9, 2, 2);
      drums(a * 9, -2);
      barricade(a * 6, -8, 4, true);
      light(a * 22, 0.065, 0, 0.19, 0.085, 70, 0xffc33f);
    }
    tower(-16, 22, 4.1);
    radio(21, -26, 13);
    barricade(0, 12, 5);
    strip(0, -9, 4, 0.62, bone, 0.033);
    for (const a of MIRROR) strip(1.7 * a, -9, 0.61, 5, bone, 0.033);
    for (let i = 0; i < 32; i++)
      box(land, A,
          Math.sin(i * TAU / 32) * 4.37, 0.033,
          -9 + Math.cos(i * TAU / 32) * 4.37,
          0.86, 0.021, 0.22).rotation.y = i * TAU / 32;
  }

  function buildLevel8() {
    for (const a of MIRROR) {
      house(a * 14, 7, 7, 7, 3.93, 0, "0" + (2 + a));
      portal(a * 8, -7, 7);
      portal(a * 19, -6, 5);
      portal(a * 22, 18, 6);
      barricade(a * 13, -16, 5);
      drums(a * 8, 3);
      strip(a * 5, 0, 0.16, 52, A);
      for (let i = 0; i < 8; i++)
        light(a * 24, 0.033, i * 6 - 22, 0.24, 0.06, 3.2, 0xff33bd);
    }
    tower(0, -4, 3.5, false);
    radio(-15, -22, 9);
    barricade(0, 12);
    arch(0, -18, 8, 6);
    sign(0, 6.34, -16.94, 8, 1.18, "S K Y   /   0 9", "#b01975");
  }

  function buildLevel9() {
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8 + 0.39;
      const x = Math.sin(a) * 21, z = Math.cos(a) * 21;
      portal(x, z, rr(4, 8), 3.7);
      for (let j = 0; j < 8; j++) {
        const l = 6 + j * 1.78;
        // light() now accepts a rotation → no more fragile last-child hack.
        light(l * Math.sin(a), 0.019, l * Math.cos(a), 0.2, 0.03, 1.67, A, 0, a);
      }
    }
    for (const a of MIRROR) {
      tower(a * 23, 10, 4, false);
      barricade(a * 8, -7, 5);
      barricade(a * 7, 10, 4);
      drums(a * 10, 3);
      drums(a * 17, -7);
      arch(a * 18, -17, 5.8, 5);
      for (let j = 0; j < 4; j++)
        portal(a * (7 + j * 6.4), -30, 15 - j * 2, 3.1);
    }
    for (let i = 0; i < 3; i++) {
      const q = mesh(far,
        geom("torus" + i, () => new T.TorusGeometry(11 + i * 0.5, 0.13, 6, 64)),
        i === 1 ? B : 0xff9a53, 0, 11, -35, 1, 1, 1, false);
      q.rotation.y = i * 0.38 - 0.38;
    }
  }

  // --------------------------------------------------------------------------
  // 4. Dispatch
  // --------------------------------------------------------------------------
  const LEVEL_BUILDERS = {
    0: buildLevel0, 1: buildLevel1, 2: buildLevel2, 3: buildLevel3,
    4: buildLevel4, 5: buildLevel5, 6: buildLevel6, 7: buildLevel7,
    8: buildLevel8, 9: buildLevel9,
  };
  if (LEVEL_BUILDERS[id]) LEVEL_BUILDERS[id]();

  // --------------------------------------------------------------------------
  // 5. Common boundary + distant ring
  // --------------------------------------------------------------------------
  box(far, m.soil, 0, -1.23, 0, 2 * R + 1, 2.4, 2 * D + 1);
  if (sea) {
    box(far, id === 7 ? 0x20728a : 0x253754, 0, -3.3, 0, 285, 0.25, 285);
    for (let i = 0; i < 570; i++)
      box(far, id === 7 ? 0x70b6cd : 0x725686,
          rr(-90, 90), -3.1, rr(-90, 90),
          rr(0.25, 4), 0.065, rr(0.08, 0.4));
  } else {
    box(far, m.soil, 0, -1, 0, 210, 1.8, 210);
  }

  for (let i = 0; i < 71; i++) {
    const a = i / 71 * TAU;
    const l = rr(52, 100);
    const x = Math.sin(a) * l, z = Math.cos(a) * l;
    const h = rr(10, 33);

    if (urban) {
      const H = h * (id === 8 ? 1.26 : 0.73), w = rr(5, 12);
      box(far, pick([0x222944, 0x354763, 0x33214e]),
          x, H / 2 - 4, z, w, H + 5, w);
      for (let j = 0; j < H - 1; j += 1.76) {
        if (r() < 0.3) continue;
        const c = pick([0x688aff, 0x63c1c4, 0xff8a82, 0xdb49ae]);
        box(far, c, x, j, z, w + 0.14, 0.29, w + 0.16, false);
      }
      if (r() < 0.65) {
        box(far, A, x, H - 1.6, z, w + 0.25, 0.13, w + 0.24, false);
        box(far, B, x, H, z, 0.11, 6, 0.11);
      }
    } else if (id === 1) {
      cyl(far, pick([0x8e3d31, 0xc2623d, 0xbc7544]),
          x, h * 0.37 - 2, z, rr(6, 15), h * 0.87, 0.57, 7);
      cyl(far, 0xab5335, x, h * 0.72, z, 5, h * 0.34, 0.68, 7);
    } else {
      const t = id === 7 ? 0.38 : 1;
      const co = pick([B, C, 0x415169, 0x3e4b54]);
      const rockGeo = geom("peak", () => new T.CylinderGeometry(0.048, 1, 1, 7));
      const peak = mesh(far, rockGeo, co,
                        x, h * 0.45 * t - 2, z,
                        rr(16, 35), h * t, rr(15, 35));
      peak.rotation.z = rr(-0.3, 0.3);
      if (snow) {
        const pt = V(0, h * 0.311, 0)
          .applyEuler(peak.rotation).add(peak.position);
        mesh(far, rockGeo, 0xe6ecfa, pt.x, pt.y, pt.z,
             peak.scale.x * 0.433, h * 0.405, peak.scale.z * 0.433)
          .rotation.copy(peak.rotation);
      }
    }
  }

  if (id === 0 || snow || id === 4) {
    for (let i = 0; i < 177; i++) {
      const x = rr(-R - 21, R + 21), z = rr(-D - 21, D + 21);
      if (Math.abs(x) < R + 2 && Math.abs(z) < D + 2) continue;
      pine(far, x, z, rr(4, 14));
    }
  }

  // Boundary wall / fence
  const sides = [[-R, 0, 0], [R, 0, 0], [0, -D, 1], [0, D, 1]];
  for (const [x, z, k] of sides) {
    const L = k ? R : D;
    box(land, B, x, 0.36, z, k ? L * 2 : 0.41, 0.74, k ? 0.41 : L * 2);
    for (let j = -L; j <= L; j += 4) {
      const xx = k ? j : x, zz = k ? z : j;
      if (sea) {
        box(land, B, xx, 0.67, zz, 0.12, 1.34, 0.12);
        light(xx, 1.31, zz, k ? 4 : 0.1, 0.082, k ? 0.1 : 4, A);
      } else if (id === 1 || id === 4 || id === 9) {
        mesh(far, stone, pick([B, C]),
             xx * 1.12, 1.3, zz * 1.12,
             rr(2.5, 4.35), rr(2, 7), rr(2.7, 4.3));
      } else {
        box(land, B, xx, 0.95, zz, 0.17, 2.2, 0.17);
        box(land, B, xx, 1.91, zz,
            k ? 4 : 0.075, 0.087, k ? 0.075 : 4);
        for (let b = 0; b < 5; b++)
          box(land, B, xx, 0.84 + b * 0.2, zz,
              k ? 4 : 0.042, 0.033, k ? 0.042 : 4);
      }
    }
  }

  // Ground details + distant markers
  const detailCount = HEAVY_DETAIL_LEVELS.has(id)
    ? DETAIL_COUNT.heavy : DETAIL_COUNT.light;
  for (let i = 0; i < detailCount; i++) {
    const x = rr(-R, R), z = rr(-D, D);
    const rad = rr(0.027, 0.21);
    const c = pick([B, m.soil, m.soil, steel]);
    if (Math.abs(x) < 3 && r() < 0.86) continue;
    mesh(land, stone, c, x, 0.018, z, rad, rad * 0.48, rad * 0.74);
    if ((id === 0 || id === 4) && r() < 0.67) {
      for (let k = 0; k < 4; k++)
        cyl(land, pick([0x858143, 0x596331, 0xb3984a]),
            x + k * 0.095, 0.14, z, 0.079, rr(0.21, 0.57), 0, 3)
          .rotation.z = rr(-0.6, 0.6);
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = TAU * i / 4;
    const l = (id === 0 || snow) ? 15 : 9;
    radio(Math.cos(a) * (R + 8) + 6, Math.sin(a) * (D + 10), l, far);
  }

  const groundMat=ridgeFloor(id,m,walls,rockFeet);
  const ground=mesh(scene,quad,groundMat,0,0,0,2*R+1,2*D+1);
  ground.rotation.x=-HALF;
  ground.receiveShadow=true;
  const choose=(o,kind)=>{if(o.isMesh && !o.userData.finish)o.userData.finish=kind;};
  land.traverse(o=>{
    if(!o.isMesh || o.material.isMeshBasicMaterial) return;
    if(id===0 && [0x5c715a,0x757546,0x5e694f].includes(o.material.color.getHex())) {
      o.userData.finish=F.fabric;
      return;
    }
    if(o.userData.finish)return;
    if(o.geometry===stone && o.scale.x<.3)return;
    if(Math.max(o.scale.x,o.scale.y,o.scale.z)>.72)choose(o,F.steel);
  });
  if(id===1)far.traverse(o=>{
    if(o.geometry===stone||o.geometry?.type==='CylinderGeometry'&&o.scale.x>2)choose(o,F.strata);
  });
  // Flush inlays only. No decoration calls solid() or advances the level RNG.
  function dressSector() {
    const finish=(obj,kind)=>{obj.userData.finish=kind;return obj};
    const accent=(x,y,z,w,h,d,c)=>box(land,c,x,y,z,w,h,d,false);
    const color=(x,y,z,w,h,d,c)=>box(land,c,x,y,z,w,h,d);
    const art=rng(8707+id);
    // Shared inlay follows both faces of the gate and stays on the masonry.
    function gate(z,w,h,body,glint,style) {
      for(const a of MIRROR) {
        const x=a*w*.5;
        for(const f of MIRROR) {
          const front=z+f*.789;
          color(x,h*.48,front,.81,h*.68,.035,body);
          for(const j of MIRROR)
            accent(x+j*.344,h*.48,front+.024*f,.038,h*.67,.016,glint);
          for(let i=0;i<3;i++) {
            const y=h*.43+i*.31;
            accent(x,y,front+.038*f,.34,.105,.024,glint).rotation.z=style?PI*.25:0;
            if(style)accent(x,y,front+.039*f,.34,.105,.024,glint).rotation.z=-PI*.25;
          }
          color(x,h+.37,z+.933*f,1.38,.68,.054,body);
          accent(x,h+.37,z+.968*f,.38,.38,.025,glint).rotation.z=PI*.25;
        }
      }
      accent(0,h+.668,z,w-1.42,.09,1.887,glint);
    }
    if(id===1) {
      gate(3,6,5.3,0x06565e,0x75ede7,false);
      for(const a of MIRROR) {
        // Turquoise enamel panels on the existing pipeline and two side posts.
        for(const x of [-9,0,9]) {
          cyl(land,0x24656a,x,5.44,a*20,.23,.55);
          cyl(land,0xffcc8e,x,5.12,a*20,.235,.12);
          cyl(land,0x414049,x,6,a*20,.436,.44).rotation.z=HALF;
        }
        for(const x of [-16,-12,-6,-3,3,6,12,16])
          cyl(land,0x76513b,x,6,a*20,.405,.136).rotation.z=HALF;
      }
    }
    if(id===0) {
      // The lookout has a timber fascia and backlit orange louvers.
      for(const a of MIRROR) {
        const x=-12+a*2.13;
        for(let i=0;i<3;i++)
          accent(x,4.81+i*.17,12.142,.235,.093,.239,0xff963a);
      }
      finish(color(-12,7.37,12.67,4.98,.49,.133,0x71442b),F.timber);
      for(let j=-2;j<=2;j++)
        accent(-12+j*.91,7.35,12.743,.62,.082,.041,0xffca76);
      for(const [x,z] of [[11,4],[-13,-12]]){
        const f=z+3.5;
        // Keep the numbered sign on the right half of the facade unobstructed.
        finish(color(x-2.44,2.1,f+.19,1.52,1.11,.16,0x372d29),F.timber);
        for(const j of MIRROR)for(const k of MIRROR)
          accent(x-2.44+j*.34,2.1+k*.221,f+.284,.569,.328,.04,0xffb05a);
      }
    }
    if(id===2) {
      // Rime along the exposed tower edges and high-visibility survey stripes.
      for(const [x,z] of m.points)for(const a of MIRROR) {
        const k=x+a*2.13;
        color(k,3.98,z+2.13,.263,2.08,.264,0xde521e);
        for(let i=0;i<3;i++)
          color(k,3.32+i*.62,z+2.13,.273,.21,.272,0xfff9df);
        color(x+a*2.26,6.04,z,.225,.138,4.8,0xebfcff);
        for(let j=0;j<7;j++){
          const len=.21+art()*.47;
          cyl(land,0xbce0f7,x+a*2.33,6-len*.5,z+2-j*.68,.014,len,5.6,4);
        }
      }
      for(const a of MIRROR){
        const x=a*21;
        // Segmented equator of the two radar domes.
        cyl(land,0x466281,x,4.47,-22,4.49,.21,1,24);
        cyl(land,0xe06b2d,x,4.69,-22,4.46,.21,1,24);
      }
    }
    if(id===3) {
      for(const x of [-18,0,18]){
        for(let i=-13;i<6;i+=2){
          const up=((i+13)/2)%2;
          rod(far,0xf6a052,[x+i,13.55+up*1.35,-35.45],
              [x+i+2,14.9-up*1.35,-35.45],.087,4,false);
        }
        box(far,0xffb769,x-4,12.58,-35.23,19.65,.105,.07,false);
      }
      for(const a of MIRROR) {
        for(const z of [-6,16]){
          const x=a*(z===16?4.5:5);
          accent(x,5.27,z,.2,.79,.2,0x74edff);
          accent(x,1.02,z,.216,.148,.226,0xf4ab4c);
        }
      }
    }
    if(id===4) {
      for(const [z,w,h] of [[13,7,5.8],[-12,9,6.6]]){
        gate(z,w,h,0x354e36,0xf6c868,true);
        // Strands of hanging leaves originate on the stone lintel.
        for(let j=0;j<28;j++){
          const x=(art()-.5)*(w+2.12);
          const length=3+Math.floor(art()*(Math.abs(x)<w*.36?4:11));
          for(let k=0;k<length;k++){
            const l=color(x+.085*Math.sin(k*1.7),h+.93-k*.145,z+1.062,
                          .168+art()*.14,.25,.116,art()<.48?0x496f27:0x769138);
            l.rotation.z=k%2?.54:-.54;
          }
        }
        for(const a of MIRROR)for(let k=0;k<6;k++){
          const leaf=mesh(land,diamond,0x46682d,w*.5*a+.28*Math.sin(k),h+.97,z+.4,.175,.44+art()*.45,.156);
          leaf.rotation.z=-.87+k*.34;
        }
      }
    }
    if(id===5) {
      // A cobalt and glazed-tile band on the souk entrance.
      gate(13,7,4.5,0x156378,0xffdfa1,true);
      for(let k=-13;k<=13;k++){
        color(k*.32,4.91,13.98,.323,.51,.07,0x10556c);
        color(k*.32,4.91,14.03,.185,.185,.053,k%2?0x46c9bd:0xffdd97).rotation.z=PI*.25;
      }
      for(const a of MIRROR) {
        color(a*3.5,1.02,13,1.424,.54,1.585,0x146f80);
        accent(a*3.5,1.36,13,1.432,.064,1.588,0xfed79a);
      }
    }
    if(id===6) {
      for(const a of MIRROR){
        for(const z of [-15,0,15]) {
          const x=a*11;
          for(let j=0;j<16;j++){
            const angle=TAU*j/16;
            const port=(radius,y,w,h,d,c,lit)=>box(land,c,x+Math.sin(angle)*radius,
              y,z+Math.cos(angle)*radius,w,h,d,lit).rotation.y=angle;
            port(2.799,1.49,.85,1.32,.1,0x392937,true);
            for(let k=0;k<3;k++)port(2.872,1.08+.39*k,.66,.138,.059,k===1?0xffbc47:0xf85b17,false);
          }
        }
        for(let k=0;k<6;k++) {
          const f=color(a*(2.19+.23*k),1.63,4.67,.122,1.12,.071,k%2?0x26202b:0xf8a62a);
          f.rotation.z=-a*.37;
        }
      }
    }
    if(id===7){
      // Painted diagonal warning strips at the landing deck threshold.
      for(const a of MIRROR) {
        for(let j=0;j<7;j++){
          const x=a*(13+.365*(j-3));
          color(x,4.73,18.061,.234,1.24,.037,j%2?0x304656:0xffb027).rotation.z=.34*a;
        }
        for(let i=0;i<7;i++){
          const z=24-i*8;
          accent(6.14*a,.028,z,.255,.03,.56,0xffe6a3);
        }
      }
    }
    if(id===8) {
      for(const a of MIRROR){
        const neon=a<0?0xff55bf:0x63f6ff;
        for(const [x,z,h] of [[8,-7,7],[19,-6,5],[22,18,6]]){
          for(let k=0;k<3;k++){
            const y=h-.62-.28*k;
            accent(x*a,y,z,3.04,.061,3.04,neon);
          }
          for(const j of MIRROR)accent(x*a+j*1.09,h*.46,z+1.531,.067,h*.57,.035,neon);
        }
        accent(14*a,4.02,7,7.7,.117,7.76,neon);
        accent(14*a,3.61,10.72,6.73,.077,.089,neon);
      }
    }
    if(id===9) {
      // Incandescent wall recesses opposite the eclipse. No extra light sources.
      for(let i=0;i<8;i++){
        const a=i/8*TAU+.39,x=Math.sin(a)*21,z=Math.cos(a)*21;
        for(const f of MIRROR){
          for(let j=0;j<3;j++){
            const k=1.28-j*.21;
            color(x+f*k,1.4+j*.44,z+1.89,.145,1.86,.074,0x211c33);
            accent(x+f*k,1.37+j*.44,z+1.94,.054,1.57,.026,0xff6a30);
          }
        }
      }
      for(let i=0;i<32;i++){
        const a=i/32*TAU;
        box(far,i%4?0xff9f59:0xffe59b,Math.sin(a)*11.5,11+Math.cos(a)*11.5,-35,
            .18,i%4?.69:1.55,.22,false).rotation.z=-a;
      }
    }
  }
  dressSector();

  batch(land);
  batch(far, false, false);
  // One shared set of blades and one draw for all nine wind turbines.
  let turbines=null;
  if(rotors.length){
    const blade=rotors[0].userData.b0;
    turbines=new T.InstancedMesh(blade.geometry,blade.material,rotors.length);
    turbines.instanceMatrix.setUsage(T.DynamicDrawUsage);
    rotors.forEach((g,i)=>{g.updateMatrix();turbines.setMatrixAt(i,g.matrix);});
    scene.add(turbines);
  }

  // --------------------------------------------------------------------------
  // 6. Weather particles (precomputed velocities)
  // --------------------------------------------------------------------------
  const wCount = id === 3 ? WEATHER_COUNT.dock : WEATHER_COUNT.default;
  const weatherGeom = new T.BufferGeometry();
  const pts = new Float32Array(wCount * 3);
  const wx  = new Float32Array(wCount);
  const wy  = id === 3 ? -15 : snow ? -2.8 : 0.49;
  const drift=snow?.94:id===1?1.57:id===3?3.5:1;

  for (let p = 0; p < wCount; p++) {
    pts[p * 3]     = rr(-R, R);
    pts[p * 3 + 1] = rr(WEATHER_FLOOR, WEATHER_CEILING);
    pts[p * 3 + 2] = rr(-D, D);
    wx[p] = 0.31 + Math.sin(p * 3) * 0.18;
  }
  weatherGeom.setAttribute("position",
    new T.BufferAttribute(pts, 3));
  weatherGeom.userData.baked = true;

  const fx = new T.Points(weatherGeom, owned(new T.PointsMaterial({
    color: snow ? 0xffffff
               : id === 3 ? 0x99ccff
               : night ? 0xff7b2c : 0xffdb8a,
    size: snow ? .126 : id===3 ? .31 : .052,
    map: id===3 ? rainStreak() : null,
    opacity: snow || night ? 0.9 : 0.7,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })));
  // A soft tapered streak replaces square rain pixels.
  function rainStreak(){
    const c=canvas2(32,32);
    const grad=c.createLinearGradient(0,0,0,32);
    grad.addColorStop(0,"#ffffff00");grad.addColorStop(.83,"#ffffffda");
    grad.addColorStop(1,"#ffffff00");
    c.strokeStyle=grad;c.lineWidth=3.4;c.beginPath();c.moveTo(18,0);c.lineTo(14,32);c.stroke();
    return tex(c.canvas);
  }
  scene.add(fx);

  // --------------------------------------------------------------------------
  // 7. Per-frame tick
  // --------------------------------------------------------------------------
  function tick(dt, t) {
    // Weather
    for (let j = 0, p = 0; j < pts.length; j += 3, p++) {
      pts[j] += dt * wx[p]*drift;
      if (pts[j] > R)       pts[j] -= 2 * R;
      else if (pts[j] < -R) pts[j] += 2 * R;

      pts[j + 1] += dt * wy;
      if (pts[j + 1] < 0)                pts[j + 1] += WEATHER_CEILING;
      else if (pts[j + 1] > WEATHER_CEILING) pts[j + 1] -= WEATHER_CEILING;
    }
    weatherGeom.attributes.position.needsUpdate = true;

    // Root is pinned. Wind torque and sag increase towards the free edge.
    for(const flag of flags) {
      const geo=flag.geometry, pos=geo.attributes.position;
      const wind=4.8*t+flag.position.x*.37+flag.position.z*.14;
      for(let j=0;j<pos.count;j++){
        const f=(j%(FLAG_SEGMENTS+1))/FLAG_SEGMENTS;
        const phase=wind-f*6.2;
        pos.setY(j,(j<=FLAG_SEGMENTS?-.01:-1.01)+f*(.081*Math.sin(phase)-.05*f));
        pos.setZ(j,f*(.23*Math.sin(phase)+.055*Math.sin(phase*2.35)));
      }
      pos.needsUpdate=true;
      geo.computeVertexNormals();
    }
    if(turbines) {
      for(let i=0;i<rotors.length;i++) {
        const rotor=rotors[i];
        rotor.rotation.z=t*(.62+.016*(i%3))+i*1.41;
        rotor.updateMatrix();
        turbines.setMatrixAt(i,rotor.matrix);
      }
      turbines.instanceMatrix.needsUpdate=true;
    }
  }

  // --------------------------------------------------------------------------
  // 8. Public result (unchanged shape)
  // --------------------------------------------------------------------------
  return { id, m, scene, sky, sun, walls, props, tick, R, D };
}

// A single, non-repeating colour map per level. Coordinates below are in metres,
// projected once at build time. The shared mipmapped microdetail is independent.
function ridgeFloor(id,m,walls,feet) {
  const N=1024, ctx=canvas2(N,N), W=2*m.r+1,D=2*m.d+1;
  const r=rng(21930+id*71), sw=m.r+.5,sd=m.d+.5;
  ctx.translate(N/2,N/2);ctx.scale(N/W,N/D);
  function rect(x,z,w,d,c) {
    ctx.fillStyle=c;ctx.fillRect(x-w*.5,z-d*.5,w,d);
  }
  function soft(x,z,w,d,col) {
    ctx.save();ctx.translate(x,z);ctx.scale(w,d);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  function path(points,color,width) {
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
    for(const [x,z] of points)ctx.lineTo(x,z);
    ctx.stroke();
  }
  function circle(x,z,rad,width,c,segments=1) {
    ctx.strokeStyle=c;ctx.lineWidth=width;ctx.beginPath();
    for(let i=0;i<segments;i++){
      const a=i/segments*TAU;
      ctx.moveTo(x+Math.cos(a)*rad,z+Math.sin(a)*rad);
      ctx.arc(x,z,rad,a,a+TAU*(segments===1?1:.82)/segments);
    }
    ctx.stroke();
  }
  function stencil(word,x,z,height,color){
    ctx.save();ctx.translate(x,z);ctx.font='900 100px Barlow,sans-serif';
    ctx.scale(height*.008,height*.012);ctx.fillStyle=color;
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(word,0,0);ctx.restore();
  }
  const decks=[3,6,7,8].includes(id);
  const base=['#77644a','#c88854','#d4e4ee','#425573','#526835','#ccac7e','#51454a','#7f9296','#34345d','#453b4a'][id];
  rect(0,0,W,D,base);
  if(id===1 || id===0 || id===2){
    // Wind-scoured pass, forest wheel ruts or compressed snow.
    const canyon=id===1, snow=id===2;
    const center=z=>canyon?.92*Math.sin((z-3)*.249)-.36*Math.sin((z-3)*.41):snow?.065*z:0;
    for(let i=0;i<360;i++) {
      const z=(r()-.5)*D, x=(r()-.5)*W;
      soft(x,z,1+r()*6,.75+r()*3,snow?'#87b1d32e':canyon?(r()<.4?'#97452f50':'#ffd89349'):(r()<.5?'#261f164f':'#8c993e62'));
    }
    for(let i=0;i<85;i++){
      const z=lerp(-sd,sd,i/84);
      soft(center(z),z,4+r()*1.7,2.4,snow?'#80a2c439':canyon?'#ffd89862':'#d5945570');
    }
    for(const side of MIRROR){
      const road=[];
      for(let j=0;j<90;j++){
        const z=lerp(-sd,sd,j/89);
        road.push([center(z)+side*(1.22+.087*Math.sin(.63*z))+(r()-.5)*.064,z]);
      }
      path(road,snow?'#708dae44':canyon?'#b16e3738':'#52332070',canyon?.28:.49);
      path(road,snow?'#fbffff57':'#ffdfaa38',.094);
      if(!canyon) for(let j=0;j<210;j++){
        const z=j*.31-32;
        ctx.save();ctx.translate(center(z)+side*(1.22+.087*Math.sin(.63*z)),z);
        ctx.rotate(side*.32);ctx.globalAlpha=.19+r()*.32;
        rect(0,0,.39,.11,snow?'#7794b1':'#4b3825');ctx.restore();
      }
    }
    for(const [x,z,w,d] of feet){
      soft(x,z,w*.86,d*.87,'#8e432169');
      for(let j=0;j<22;j++){
        const a=r()*TAU;
        soft(x+Math.sin(a)*w*.54,z+Math.cos(a)*d*.54,.76+r(),r()+.5,'#f3bf762f');
      }
    }
    if(canyon) for(let j=0;j<680;j++){
      const z=(r()-.5)*D,x=center(z)+(r()<.5?-1:1)*(2.2+r()*13);
      path([[x,z],[x+.28,z+.04],[x+.46+r()*.82,z-.035]],r()<.5?'#ffe9b738':'#b16e392d',.045+r()*.08);
    }
    if(snow)for(let i=0;i<95;i++){
      const z=(r()-.5)*D;
      soft((r()-.5)*W,z,1+r()*5,.22+r()*.65,'#ffffff8e');
    }
  } else if (decks) {
    // Broad steel plates, drainage channels and painted traffic markings.
    const lane=[0,0,0,9,0,0,8,11,10][id], edge=lane*.5;
    rect(0,0,lane,D,['','','','#3b4760','','','#464049','#68777e','#272944'][id]);
    const pitch=id===7?4.8:id===8?3.7:3.2;
    for(let i=-9;i<=9;i++) for(let j=-13;j<=13;j++){
      const x=pitch*i,z=pitch*j*.72;
      if(Math.abs(x)>sw+pitch || Math.abs(z)>sd+pitch) continue;
      rect(x,z,pitch,pitch*.72,'#0e132450');
      rect(x,z,pitch-.065,pitch*.72-.065,r()<.5?'#ffffff19':'#cccdd114');
      rect(x,z-pitch*.36+.052,pitch-.11,.048,'#fff6df54');
      for (const k of MIRROR)for(const l of MIRROR)
        rect(x+k*(pitch*.5-.169),z+l*(pitch*.36-.169),.104,.104,'#0d162a86');
    }
    for(const a of MIRROR) {
      rect(a*edge,0,.23,D,'#141620ba');
      for(let z=-sd;z<sd;z+=.4) rect(a*edge,z,.19,.09,'#abb8c064');
      if(id===3||id===8){
        const cyan=id===3||a===-1;
        const tint=cyan?'#50deff':'#ff3595';
        for(let z=-sd;z<sd;z+=5) {
          soft(a*(edge-.29),z,2.65,7,tint+'51');
          for(let j=0;j<28;j++){
            const dz=z+r()*5;
            rect(a*(edge-.2+r()*.85),dz,.18+r()*.95,.034+r()*.08,tint+'44');
          }
        }
        if(id===8) rect(a*(edge-.47),0,.085,D,tint);
      }
      if(id===6){
        for(let z=-sd;z<sd;z+=3.8) {
          soft(11*a,z,7,6,'#ff52247d');soft(17*a,z,3.8,4,'#ff772982');
          ctx.save();ctx.translate(a*3.23,z);ctx.rotate(-a*.59);
          for(let i=-1;i<2;i++) rect(.28*i,.21*i,.2,.77,'#ffc554bd');
          ctx.restore();
        }
      }
      if(id===7){
        rect(a*5.94,0,.12,D,'#f5efdfd3');
        for(let j=-1;j<2;j++)rect(a*(2.5+j*.87),26,.57,4.2,'#efe8cace');
        for(let j=0;j<12;j++)rect(a*1.52+(r()-.5)*.83,18+r()*10,.095+r()*.12,r()*14,'#1c223024');
      }
    }
    if(id===3)stencil('04',0,17,2.6,'#a4ceddb0');
    if(id===7)stencil('08',0,20,3.26,'#fff4d2e6');
    if(id===6)stencil('F  /  07',0,16,1.48,'#ffd680ba');
    if(id===8)for(const z of [-18,-7,7,18])circle(0,z,2.68,.09,'#93e7fb82',12);
  } else if(id===4 || id===5) {
    const moss=id===4, w=moss?1.95:1.55,d=moss?1.24:.84;
    for(let i=-27;i<=27;i++)for(let j=-40;j<=40;j++) {
      const x=(i+(j%2)*.5)*w,z=j*d;
      if(Math.abs(x)>sw+w || Math.abs(z)>sd+d || (moss&&Math.abs(x)>2.94+r()*1.5))continue;
      if(moss&&r()<.09)continue;
      rect(x,z,w-.058,d-.065,moss?(r()<.4?'#858559':'#969368'):(r()<.4?'#bd9363':'#dabc8b'));
      rect(x,z-d*.5+.09,w-.16,.062,'#fff6d54d');
    }
    if(!moss)for(const s of MIRROR) {
      rect(2.59*s,0,.54,D,'#197778');
      for(let z=-sd;z<sd;z+=.68) {
        ctx.save();ctx.translate(2.59*s,z);ctx.rotate(PI*.25);
        rect(0,0,.33,.33,'#f5d992');rect(0,0,.17,.17,'#217e87');ctx.restore();
      }
    }
    for(let i=0;i<460;i++) {
      const x=(r()-.5)*W,z=(r()-.5)*D;
      soft(x,z,r()*3.5+.25,r()*2.2+.22,moss?(r()<.5?'#31501eb5':'#adb73f71'):'#f7dca87f');
    }
    if(moss)for(let j=0;j<600;j++){
      ctx.save();ctx.translate((r()-.5)*W,(r()-.5)*D);ctx.rotate(r()*TAU);
      rect(0,0,.07,.29,r()>.5?'#c2af48b5':'#364019ad');ctx.restore();
    }
  } else if(id===9) {
    for(let i=0;i<126;i++){
      const a=r()*TAU,l=r()*35;
      let x=Math.cos(a)*l,z=Math.sin(a)*l;
      const p=[[x,z]];
      for(let j=0;j<8;j++){
        x+=Math.sin(a+(r()-.5)*2)*.92; z-=Math.cos(a+(r()-.5)*2)*.92;
        p.push([x,z]);
      }
      path(p,'#1d122b9a',.19);
      if(i%3===0){path(p,'#ff501b59',.32);path(p,'#ff9457dd',.071);}
    }
    for(const R of [5.4,6,18.75,19.22,25.9]){
      circle(0,0,R,.37,'#1b152a99');
      circle(0,0,R,.086,'#ff652fcb',32);
    }
    for(let i=0;i<8;i++){
      const a=i*TAU/8+.39;
      soft(Math.sin(a)*21,Math.cos(a)*21,6,6,'#f3482788');
    }
  }
  // Diffuse contact underneath walls and props. Works even if shadows are off.
  for(const a of walls) if(a.lo===0&&a.hi>.48&&Math.abs(a.x)<sw&&Math.abs(a.z)<sd) {
    if(feet.some(b=>b[0]===a.x && b[1]===a.z)) continue;
    const w=a.x2-a.x1,d=a.z2-a.z1;
    for(let i=1;i<=5;i++) rect(a.x,a.z,w+i*.22,d+i*.22,'#140f2011');
  }
  for(let i=0;i<4500;i++) {
    const x=(r()-.5)*W,z=(r()-.5)*D;
    rect(x,z,.04+r()**3*(decks?.55:.21),.045+r()*.09,r()<.5?'#22142524':'#fff0c72c');
  }
  const texture=tex(ctx.canvas);
  texture.anisotropy=1;
  const mat=owned(new T.MeshLambertMaterial({map:texture}));
  const atlas=ridgeFields();
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uGrain={value:atlas};
    shader.uniforms.uSurface={value:new T.Vector4(W/5.6,D/5.6,decks?1:0,id===2?.63:1.18)};
    shader.fragmentShader='uniform sampler2D uGrain; uniform vec4 uSurface;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 st=vMapUv*uSurface.xy;
        vec4 grit=texture2D(uGrain,st)-.5;
        float soil=grit.r*.28;
        diffuseColor.rgb*=1.+mix(grit.a,grit.g,uSurface.z)*uSurface.w+soil*.62;
      `);
  };
  return mat;
}
