/* SUI Surfers — a Mystic Games original starring Lofi the Yeti.
   Swipe left/right to change lane, up to jump, down to duck.
   Each level starts on the water and freezes into ice before the finish. */
import * as THREE from './vendor/three.min.js';

const T = (k) => (window.MG_T ? window.MG_T(k) : k);
const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* ------------------------------------------------------------------ */
/* Tuning                                                               */
/* ------------------------------------------------------------------ */
const LANE = 1.7;
const LANES = [-LANE, 0, LANE];
const SPAWN_Z = -125;
const GONE_Z = 14;
const ICE_START = 0.6;      // progress where the water starts to freeze
const ICE_FULL = 0.7;       // fully frozen from here to the finish
const STAND_H = 1.9;
const DUCK_H = 1.1;
const GRAVITY = 22;
const DANGER_TIME = 5;      // after a crash, another crash within this many seconds ends the run

const levelLength = (lv) => 900 + 150 * (lv - 1);
const levelSpeed = (lv) => 16 * (1 + 0.12 * (lv - 1));

/* ------------------------------------------------------------------ */
/* Renderer, scene, camera                                              */
/* ------------------------------------------------------------------ */
const stage = $('stage');
const canvas = $('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const FOG_WATER = new THREE.Color(0xcfeaff);
const FOG_ICE = new THREE.Color(0xf0f7ff);
scene.fog = new THREE.Fog(FOG_WATER.clone(), 40, 120);

const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 260);
let camBaseZ = 7;

scene.add(new THREE.HemisphereLight(0xffffff, 0x4f86c9, 1.25));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(5, 12, 8);
scene.add(sun);

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  const aspect = w / h;
  camera.aspect = aspect;
  camera.fov = aspect < 1 ? 66 : 56;
  camera.updateProjectionMatrix();
  // Keep all three lanes in view on narrow phones.
  const halfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * aspect;
  camBaseZ = Math.max(7, 2.9 / halfTan);
}
window.addEventListener('resize', resize);

/* ------------------------------------------------------------------ */
/* Canvas textures (drawn in code, no extra downloads)                  */
/* ------------------------------------------------------------------ */
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat[0], repeat[1]); }
  return tex;
}

// Draw a mark at every wrap offset so the tiles join without seams.
function tiled(w, h, fn) { for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) fn(dx, dy); }

const waterTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#2884df'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(120,200,255,.55)'; g.lineWidth = 5; g.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * w, y = Math.random() * h, l = 18 + Math.random() * 40;
    tiled(w, h, (dx, dy) => { g.beginPath(); g.moveTo(x + dx, y + dy); g.quadraticCurveTo(x + dx + l / 2, y + dy - 6, x + dx + l, y + dy); g.stroke(); });
  }
  g.fillStyle = 'rgba(255,255,255,.55)';
  for (let i = 0; i < 40; i++) { const x = Math.random() * w, y = Math.random() * h, r = Math.random() * 2.5 + .5; tiled(w, h, (dx, dy) => { g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); }); }
}, [3, 46]);

const foamTex = canvasTex(256, 256, (g, w, h) => {
  g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; g.lineCap = 'round';
  for (let i = 0; i < 18; i++) {
    const x = Math.random() * w, y = Math.random() * h, l = 14 + Math.random() * 30;
    tiled(w, h, (dx, dy) => { g.beginPath(); g.moveTo(x + dx, y + dy); g.bezierCurveTo(x + dx + l * .3, y + dy - 5, x + dx + l * .7, y + dy + 5, x + dx + l, y + dy); g.stroke(); });
  }
}, [2, 30]);

const iceTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#c8ecfe'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const pts = [[Math.random() * w, Math.random() * h]];
    for (let k = 0; k < 4; k++) pts.push([pts[k][0] + rand(-30, 30), pts[k][1] + rand(-30, 30)]);
    tiled(w, h, (dx, dy) => { g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy))); g.stroke(); });
  }
  g.fillStyle = 'rgba(255,255,255,.5)';
  for (let i = 0; i < 8; i++) { const x = Math.random() * w, y = Math.random() * h, l = rand(20, 60); tiled(w, h, (dx, dy) => g.fillRect(x + dx, y + dy, l, 3)); }
}, [3, 40]);

const bankWaterTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#dfe8f3'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#c3d1e2'; g.lineWidth = 3;
  for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
}, [2, 60]);

const bankIceTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#e6f2fb';
  for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, rand(8, 22), rand(3, 7), 0, 0, 7); g.fill(); }
}, [2, 60]);

const windowTex = canvasTex(64, 128, (g, w, h) => {
  g.fillStyle = '#5b9fe6'; g.fillRect(0, 0, w, h);
  for (let y = 6; y < h; y += 14) for (let x = 5; x < w; x += 15) {
    g.fillStyle = Math.random() < .25 ? '#e8f6ff' : '#8cc6f7'; g.fillRect(x, y, 10, 9);
  }
});

const crateTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#b9824a'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#7a4f26'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
  g.lineWidth = 7; g.beginPath(); g.moveTo(8, 8); g.lineTo(w - 8, h - 8); g.moveTo(w - 8, 8); g.lineTo(8, h - 8); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.15)'; g.lineWidth = 2;
  for (let y = 24; y < h; y += 24) { g.beginPath(); g.moveTo(8, y); g.lineTo(w - 8, y); g.stroke(); }
});

const stripeTex = canvasTex(64, 64, (g, w, h) => {
  for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#e43b3b'; g.fillRect(0, i * h / 4, w, h / 4); }
});


const signTex = (text, bg, fg) => canvasTex(256, 64, (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  g.fillStyle = fg; g.font = '900 40px Gluten, Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 2);
});

const chevronTex = canvasTex(64, 128, (g, w, h) => {
  g.fillStyle = '#c99a62'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#5fc8ff'; g.lineWidth = 9; g.lineJoin = 'round';
  for (let y = 24; y < h; y += 36) { g.beginPath(); g.moveTo(10, y + 14); g.lineTo(w / 2, y); g.lineTo(w - 10, y + 14); g.stroke(); }
});

const shadowTex = canvasTex(64, 64, (g, w, h) => {
  const grd = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
  grd.addColorStop(0, 'rgba(10,40,90,.45)'); grd.addColorStop(1, 'rgba(10,40,90,0)');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
});

const dotTex = canvasTex(32, 32, (g, w, h) => {
  const grd = g.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
});

const powerTex = (emoji, color) => canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = color; g.beginPath(); g.arc(w / 2, h / 2, 58, 0, 7); g.fill();
  g.lineWidth = 6; g.strokeStyle = '#ffffff'; g.stroke();
  g.font = '64px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, w / 2, h / 2 + 4);
});

/* ------------------------------------------------------------------ */
/* World: water, ice, banks, rails                                     */
/* ------------------------------------------------------------------ */
const TRACK_LEN = 280;
const trackZ = -TRACK_LEN / 2 + 14;
function strip(width, tex, y, opts) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(width, TRACK_LEN),
    new THREE.MeshStandardMaterial(Object.assign({ map: tex, roughness: .35, metalness: .05 }, opts || {}))
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, y, trackZ);
  scene.add(m);
  return m;
}
const water = strip(8.4, waterTex, 0);
const foam = strip(8.4, foamTex, .02, { transparent: true, opacity: .8, depthWrite: false });
const ice = strip(8.4, iceTex, .03, { transparent: true, opacity: 0, roughness: .15, metalness: .1, depthWrite: false });

const banks = [];
[-1, 1].forEach((side) => {
  const wb = strip(14, bankWaterTex, .45);
  wb.position.x = side * (4.2 + 7);
  const ib = strip(14, bankIceTex, .46, { transparent: true, opacity: 0, depthWrite: false });
  ib.position.x = side * (4.2 + 7);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(.12, .12, TRACK_LEN), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  rail.position.set(side * 4.3, 1.25, trackZ);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(.25, .5, TRACK_LEN), new THREE.MeshStandardMaterial({ color: 0xbcd3ec }));
  wall.position.set(side * 4.3, .22, trackZ);
  scene.add(rail, wall);
  banks.push({ wb, ib, wall });
});

// Rail posts scroll with the world.
const postGeo = new THREE.BoxGeometry(.1, .8, .1);
const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
const POSTS = 44;
const posts = new THREE.InstancedMesh(postGeo, postMat, POSTS * 2);
scene.add(posts);
const postZ = [];
for (let i = 0; i < POSTS; i++) postZ.push(SPAWN_Z + i * ((GONE_Z - SPAWN_Z) / POSTS));
const tmpM = new THREE.Matrix4();
function updatePosts() {
  for (let i = 0; i < POSTS; i++) {
    tmpM.makeTranslation(-4.3, .85, postZ[i]); posts.setMatrixAt(i * 2, tmpM);
    tmpM.makeTranslation(4.3, .85, postZ[i]); posts.setMatrixAt(i * 2 + 1, tmpM);
  }
  posts.instanceMatrix.needsUpdate = true;
}

// Far backdrop: city skyline for the water, mountains for the ice.
const skyline = new THREE.Group();
const skyMat = new THREE.MeshBasicMaterial({ color: 0x8fbfee, transparent: true, fog: false });
for (let i = 0; i < 26; i++) {
  const h = rand(10, 34), w = rand(6, 12);
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 6), skyMat);
  b.position.set(rand(-90, 90), h / 2 - 2, -190 - rand(0, 30));
  skyline.add(b);
}
scene.add(skyline);
const peaks = new THREE.Group();
const peakMat = new THREE.MeshBasicMaterial({ color: 0xdbeeff, transparent: true, opacity: 0, fog: false });
const capMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false });
for (let i = 0; i < 11; i++) {
  const h = rand(40, 80), r = rand(26, 44);
  const p = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), peakMat);
  p.position.set(-110 + i * 22 + rand(-6, 6), h / 2 - 4, -200 - rand(0, 30));
  p.rotation.y = rand(0, 3);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(r * .36, h * .36, 5), capMat);
  cap.position.y = h * .32; cap.rotation.y = p.rotation.y;
  p.add(cap);
  peaks.add(p);
}
scene.add(peaks);

/* ------------------------------------------------------------------ */
/* Pools                                                                */
/* ------------------------------------------------------------------ */
class Pool {
  constructor(make) { this.make = make; this.free = []; }
  get() { const o = this.free.pop() || this.make(); o.visible = true; if (!o.parent) scene.add(o); return o; }
  put(o) { o.visible = false; this.free.push(o); }
}

/* Scenery ------------------------------------------------------------ */
const buildingMats = [0x5b9fe6, 0x7ab4f0, 0x4a8bd6, 0x9cc8f4].map((c) => new THREE.MeshStandardMaterial({ color: c, map: windowTex, roughness: .4 }));
const roofMat = new THREE.MeshStandardMaterial({ color: 0xe9f4ff });
const trunkMat = new THREE.MeshStandardMaterial({ color: 0xc98a5a });
const leafMat = new THREE.MeshStandardMaterial({ color: 0x5ccf62, flatShading: true });
const pineMat = new THREE.MeshStandardMaterial({ color: 0x2f8f7a, flatShading: true });
const snowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true });
const crystalMat = new THREE.MeshStandardMaterial({ color: 0x9fe3ff, transparent: true, opacity: .85, roughness: .1, metalness: .2, flatShading: true });
const boxGeo = new THREE.BoxGeometry(1, 1, 1);

const sceneryPools = {
  building: new Pool(() => {
    const g = new THREE.Group();
    const b = new THREE.Mesh(boxGeo, pick(buildingMats)); b.name = 'b';
    const r = new THREE.Mesh(boxGeo, roofMat); r.name = 'r';
    g.add(b, r);
    return g;
  }),
  tree: new Pool(() => {
    const g = new THREE.Group();
    const t = new THREE.Mesh(new THREE.CylinderGeometry(.18, .25, 1.4, 6), trunkMat); t.position.y = .7;
    const l = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 0), leafMat); l.position.y = 2; l.scale.y = .8;
    g.add(t, l);
    return g;
  }),
  pine: new Pool(() => {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(1.3 - i * .35, 1.4, 7), pineMat); c.position.y = 1 + i * .8; g.add(c);
      const s = new THREE.Mesh(new THREE.ConeGeometry(.7 - i * .18, .5, 7), snowMat); s.position.y = 1.55 + i * .8; g.add(s);
    }
    return g;
  }),
  crystal: new Pool(() => {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(rand(.6, 1.1), 0), crystalMat);
      c.scale.y = rand(1.8, 2.8); c.position.set(rand(-.8, .8), 1.2, rand(-.8, .8)); c.rotation.y = rand(0, 3);
      g.add(c);
    }
    const s = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), snowMat);
    g.add(s);
    return g;
  })
};
const scenery = [];
let sceneryGap = 0;

function spawnScenery(z, frozen) {
  [-1, 1].forEach((side) => {
    let kind;
    if (!frozen) kind = Math.random() < .72 ? 'building' : 'tree';
    else kind = Math.random() < .6 ? 'pine' : 'crystal';
    const o = sceneryPools[kind].get();
    if (kind === 'building') {
      const w = rand(3, 5.5), h = rand(4, 15), d = rand(3.5, 6);
      const b = o.getObjectByName('b'), r = o.getObjectByName('r');
      b.scale.set(w, h, d); b.position.y = h / 2 + .4;
      r.scale.set(w * .7, .5, d * .7); r.position.y = h + .65;
      o.position.set(side * (5.3 + w / 2 + rand(0, 2.5)), 0, z);
    } else {
      o.position.set(side * rand(5.4, 9), .45, z);
      o.scale.setScalar(rand(.8, 1.3));
      o.rotation.y = rand(0, 6);
    }
    scenery.push({ o, kind });
  });
}

/* Obstacles ----------------------------------------------------------- */
const mats = {
  crate: new THREE.MeshStandardMaterial({ map: crateTex, roughness: .8 }),
  buoy: new THREE.MeshStandardMaterial({ map: stripeTex, roughness: .5 }),
  candle: new THREE.MeshStandardMaterial({ color: 0xe5383b, roughness: .4, emissive: 0x3a0000 }),
  wick: new THREE.MeshStandardMaterial({ color: 0x7a1b1b }),
  ice: new THREE.MeshStandardMaterial({ color: 0xaee8ff, transparent: true, opacity: .88, roughness: .05, metalness: .2 }),
  log: new THREE.MeshStandardMaterial({ color: 0x9c6a3c, roughness: .9 }),
  snowLog: new THREE.MeshStandardMaterial({ color: 0xeaf6ff, roughness: .9 }),
  beam: new THREE.MeshStandardMaterial({ color: 0x5c6f8a, roughness: .6 }),
  beamIce: new THREE.MeshStandardMaterial({ color: 0xbfeaff, transparent: true, opacity: .92, roughness: .1 }),
  bear: new THREE.MeshStandardMaterial({ color: 0x8a5a3b, roughness: .8, flatShading: true }),
  bearLight: new THREE.MeshStandardMaterial({ color: 0xd2a679, roughness: .8, flatShading: true }),
  floe: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .6, flatShading: true }),
  ramp: new THREE.MeshStandardMaterial({ map: chevronTex, roughness: .7 }),
  sign: new THREE.MeshBasicMaterial({ map: signTex('FUD', '#e5383b', '#ffffff') }),
  signIce: new THREE.MeshBasicMaterial({ map: signTex('BEAR MARKET', '#1b2140', '#9fe3ff') })
};

// kind -> { type, half (x half-width), h (height or beam bottom), depth }
const OB = {
  crate: { type: 'low', half: .62, h: 1.2, depth: 1.2 },
  buoy: { type: 'low', half: .5, h: 1.35, depth: 1 },
  iceblock: { type: 'low', half: .62, h: 1.25, depth: 1.2 },
  bear: { type: 'low', half: .65, h: 1.35, depth: 1.2 },
  candle: { type: 'tall', half: .38, h: 9, depth: .7 },
  pillar: { type: 'tall', half: .5, h: 9, depth: .9 },
  log: { type: 'low', half: 9, h: .75, depth: .8 },
  snowlog: { type: 'low', half: 9, h: .75, depth: .8 },
  beam: { type: 'over', half: 9, h: 1.45, depth: .7 },
  beamice: { type: 'over', half: 9, h: 1.45, depth: .7 },
  ramp: { type: 'ramp', half: .75, h: .5, depth: 2.6 }
};

const obstaclePools = {
  crate: new Pool(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), mats.crate); m.userData.y = .55; return wrap(m); }),
  buoy: new Pool(() => { const m = new THREE.Mesh(new THREE.ConeGeometry(.55, 1.5, 14), mats.buoy); m.userData.y = .7; return wrap(m); }),
  iceblock: new Pool(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.25, 1.25), mats.ice); m.userData.y = .6; return wrap(m); }),
  candle: new Pool(() => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(.7, 2.2, .7), mats.candle); body.position.y = 1.5;
    const w1 = new THREE.Mesh(new THREE.BoxGeometry(.12, .9, .12), mats.wick); w1.position.y = 3;
    const w2 = new THREE.Mesh(new THREE.BoxGeometry(.12, .5, .12), mats.wick); w2.position.y = .25;
    g.add(body, w1, w2); return g;
  }),
  pillar: new Pool(() => {
    const g = new THREE.Group();
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(.75, 0), mats.ice); c.scale.y = 2.6; c.position.y = 1.9;
    g.add(c); return g;
  }),
  bear: new Pool(() => {
    const g = new THREE.Group();
    const floe = new THREE.Mesh(new THREE.CylinderGeometry(.85, .95, .25, 8), mats.floe); floe.position.y = .1;
    const body = new THREE.Mesh(new THREE.SphereGeometry(.55, 10, 8), mats.bear); body.position.y = .7; body.scale.set(1, 1.1, .9);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.36, 10, 8), mats.bear); head.position.set(0, 1.35, .12);
    const snout = new THREE.Mesh(new THREE.SphereGeometry(.15, 8, 6), mats.bearLight); snout.position.set(0, 1.3, .44);
    const e1 = new THREE.Mesh(new THREE.SphereGeometry(.12, 6, 5), mats.bear); e1.position.set(-.25, 1.62, .08);
    const e2 = e1.clone(); e2.position.x = .25;
    g.add(floe, body, head, snout, e1, e2); return g;
  }),
  log: new Pool(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.38, .38, 8.2, 10), mats.log); m.rotation.z = Math.PI / 2; m.userData.y = .38; return wrap(m); }),
  snowlog: new Pool(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.38, .38, 8.2, 10), mats.snowLog); m.rotation.z = Math.PI / 2; m.userData.y = .38; return wrap(m); }),
  beam: new Pool(() => beamGate(mats.beam, mats.sign)),
  beamice: new Pool(() => beamGate(mats.beamIce, mats.signIce)),
  ramp: new Pool(() => {
    const g = new THREE.Group();
    const r = new THREE.Mesh(new THREE.BoxGeometry(1.5, .14, 2.8), mats.ramp);
    r.rotation.x = .2; r.position.y = .3;
    g.add(r); return g;
  })
};
function wrap(mesh) { const g = new THREE.Group(); mesh.position.y = mesh.userData.y || 0; g.add(mesh); return g; }
function beamGate(mat, signMat) {
  const g = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.BoxGeometry(8.6, .55, .6), mat); bar.position.y = 1.75;
  const p1 = new THREE.Mesh(new THREE.BoxGeometry(.4, 2.1, .5), mat); p1.position.set(-4.3, 1.05, 0);
  const p2 = p1.clone(); p2.position.x = 4.3;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .65), signMat); sign.position.set(0, 1.75, .31);
  g.add(bar, p1, p2, sign);
  return g;
}

const obstacles = [];
function addObstacle(kind, lane, z) {
  const o = obstaclePools[kind].get();
  const spec = OB[kind];
  const x = spec.half > 5 ? 0 : LANES[lane];
  o.position.set(x, 0, z);
  o.rotation.set(0, kind === 'bear' ? Math.PI : 0, 0);
  o.scale.setScalar(1);
  obstacles.push({ o, kind, spec, x, z, hit: false, fly: 0, vx: 0, vy: 0, spin: 0 });
}

/* Coins ---------------------------------------------------------------- */
const loader = new THREE.TextureLoader();
function tex(url) { const t = loader.load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const coinCap = new THREE.MeshStandardMaterial({ map: tex('assets/coin.webp'), transparent: true, alphaTest: .3, roughness: .3, metalness: .2 });
const coinSide = new THREE.MeshStandardMaterial({ color: 0x1d5fd6, roughness: .3, metalness: .4 });
const coinGeo = new THREE.CylinderGeometry(.4, .4, .1, 24);
const coinPool = new Pool(() => {
  const g = new THREE.Group();
  const m = new THREE.Mesh(coinGeo, [coinSide, coinCap, coinCap]);
  m.rotation.x = Math.PI / 2;
  g.add(m);
  return g;
});
const coins = [];
function addCoin(x, y, z) {
  const o = coinPool.get();
  o.position.set(x, y, z);
  coins.push({ o, taken: false, t: 0 });
}
function coinLine(lane, z, n, y) { for (let i = 0; i < n; i++) addCoin(LANES[lane], y == null ? .9 : y, z - i * 2.2); }
function coinArc(lane, z, n, peak) {
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    addCoin(LANES[lane], .9 + Math.sin(t * Math.PI) * peak, z + 3 - i * 1.9);
  }
}

/* Power-ups ------------------------------------------------------------ */
const POWERS = {
  shield: { tex: powerTex('❄️', '#5ab8ff'), time: 0 },
  magnet: { tex: powerTex('🧲', '#ff8fd1'), time: 9 },
  pump: { tex: powerTex('🚀', '#ffb347'), time: 6 }
};
const powerSprites = {};
Object.keys(POWERS).forEach((k) => {
  powerSprites[k] = new Pool(() => new THREE.Sprite(new THREE.SpriteMaterial({ map: POWERS[k].tex, transparent: true })));
});
const powers = [];
function addPower(kind, lane, z) {
  const s = powerSprites[kind].get();
  s.scale.set(1.1, 1.1, 1);
  s.position.set(LANES[lane], 1.1, z);
  powers.push({ o: s, kind, taken: false });
}

/* ------------------------------------------------------------------ */
/* Lofi on his board: picture cut into body, head and arms that move   */
/* ------------------------------------------------------------------ */
const SPR_H = 2.5;                             // world height of the picture
const PX = SPR_H / 700;                        // world units per picture pixel (473 x 700)
const SPR_W = 473 * PX;
const ROOT = [245, 645];                       // between his feet: he rocks on this point
const toW = (px, py) => [(px - ROOT[0]) * PX, (ROOT[1] - py) * PX];
const lofiGeo = new THREE.PlaneGeometry(SPR_W, SPR_H);
const lofiMats = [];
// Every part is the full picture size, so it lines up; the pivot is the joint.
function part(url, pivotPx, z) {
  const mat = new THREE.MeshBasicMaterial({ map: tex(url), transparent: true, alphaTest: .08, side: 2 });
  lofiMats.push(mat);
  const mesh = new THREE.Mesh(lofiGeo, mat);
  const [cx, cy] = toW(473 / 2, 350);
  const [px, py] = toW(pivotPx[0], pivotPx[1]);
  const pivot = new THREE.Group();
  pivot.position.set(px, py, z);
  mesh.position.set(cx - px, cy - py, 0);
  pivot.add(mesh);
  pivot.userData.y = py;
  return pivot;
}

const player = new THREE.Group();          // moves in lanes, jumps
const tilt = new THREE.Group();            // leans with the board
const rig = new THREE.Group();             // glide sway, squash, crouch
player.add(tilt); tilt.add(rig);
scene.add(player);

const body = part('assets/surf-body.webp', ROOT, 0);
const head = part('assets/surf-head.webp', [215, 178], .01);
const armL = part('assets/surf-arm-l.webp', [150, 205], .02);
const armR = part('assets/surf-arm-r.webp', [315, 200], .02);
rig.add(body, head, armL, armR);
rig.position.y = .14;

// The board points straight ahead so he glides forward, not sideways.
const boardTop = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#2f86ee'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#7fcfff'; g.fillRect(0, h * .28, w, h * .1); g.fillRect(0, h * .62, w, h * .1);
  g.fillStyle = '#ffffff'; g.fillRect(0, h * .47, w, h * .06);
  g.strokeStyle = '#123a7a'; g.lineWidth = 5; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 3, 0, 7); g.stroke();
});
const board = new THREE.Mesh(
  new THREE.CylinderGeometry(1, 1, 1, 40),
  [
    new THREE.MeshStandardMaterial({ color: 0xe9f6ff, roughness: .4 }),
    new THREE.MeshStandardMaterial({ map: boardTop, roughness: .35, metalness: .05 }),
    new THREE.MeshStandardMaterial({ color: 0x1d5fd6, roughness: .4 })
  ]
);
board.scale.set(.55, .07, 1.4);
board.position.set(0, .1, -.55);
tilt.add(board);

const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.6), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
shadow.rotation.x = -Math.PI / 2;
shadow.position.y = .05;
scene.add(shadow);

const bubble = new THREE.Mesh(
  new THREE.SphereGeometry(1.25, 20, 14),
  new THREE.MeshStandardMaterial({ color: 0x9fe3ff, transparent: true, opacity: .28, roughness: .1, depthWrite: false })
);
bubble.position.y = 1.1;
bubble.visible = false;
tilt.add(bubble);

/* Spray particles ------------------------------------------------------ */
const SPRAY = 280;
const sprayGeo = new THREE.BufferGeometry();
const sprayPos = new Float32Array(SPRAY * 3);
const sprayVel = new Float32Array(SPRAY * 3);
const sprayLife = new Float32Array(SPRAY);
sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
const sprayMat = new THREE.PointsMaterial({ size: .26, map: dotTex, transparent: true, depthWrite: false, color: 0xffffff });
const spray = new THREE.Points(sprayGeo, sprayMat);
spray.frustumCulled = false;
scene.add(spray);
let sprayNext = 0;
// side: -1 or 1 throws the water to that side (a carve), 0 sprays all round
function emitSpray(x, y, z, n, power, side = 0, len = .6) {
  for (let i = 0; i < n; i++) {
    const k = sprayNext; sprayNext = (sprayNext + 1) % SPRAY;
    sprayPos[k * 3] = x + rand(-.5, .5); sprayPos[k * 3 + 1] = y; sprayPos[k * 3 + 2] = z + rand(-len, .6);
    sprayVel[k * 3] = (side ? side * rand(2, 6) : rand(-2, 2)) * power; sprayVel[k * 3 + 1] = rand(1.5, 4) * power; sprayVel[k * 3 + 2] = rand(2, 5);
    sprayLife[k] = rand(.35, .7);
  }
}
// A fan of water thrown off the board edge: drawn once, shown as sprites.
const splashTex = canvasTex(256, 192, (g, w, h) => {
  const ox = 20, oy = h - 10;                    // the board edge, bottom left
  for (let i = 0; i < 70; i++) {
    const a = rand(-.15, 1.25), r = rand(40, 230);
    const x = ox + Math.cos(a) * r, y = oy - Math.sin(a) * r * .75;
    const sz = rand(2, 7) * (1.2 - r / 260);
    g.fillStyle = `rgba(255,255,255,${rand(.55, .95)})`;
    g.beginPath(); g.ellipse(x, y, sz * 1.6, sz, -a, 0, 7); g.fill();
  }
  g.strokeStyle = 'rgba(235,248,255,.75)'; g.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const a = rand(.1, 1.1), r0 = rand(10, 50), r1 = r0 + rand(50, 140);
    g.lineWidth = rand(3, 8);
    g.beginPath(); g.moveTo(ox + Math.cos(a) * r0, oy - Math.sin(a) * r0 * .75); g.lineTo(ox + Math.cos(a) * r1, oy - Math.sin(a) * r1 * .75); g.stroke();
  }
});
// Plane that grows from its bottom-left corner (the board edge).
const splashGeo = new THREE.PlaneGeometry(1, 1).translate(.5, .5, 0);
const splashes = [0, 1, 2].map(() => {
  const sp = new THREE.Mesh(splashGeo, new THREE.MeshBasicMaterial({ map: splashTex, transparent: true, depthWrite: false, opacity: 0, side: 2 }));
  sp.userData = { life: 0, side: 1 };
  sp.visible = false;
  scene.add(sp);
  return sp;
});
let splashNext = 0;
function showSplash(x, z, side, size) {
  const sp = splashes[splashNext]; splashNext = (splashNext + 1) % splashes.length;
  sp.userData.life = 1; sp.userData.side = side; sp.userData.size = size;
  sp.position.set(x, .05, z);
  sp.visible = true;
}
function updateSplashes(dt, dz) {
  splashes.forEach((sp) => {
    const u = sp.userData;
    if (u.life <= 0) { sp.visible = false; return; }
    u.life -= dt * 2.2;
    const grow = 1 - u.life;                      // 0 -> 1
    const sz = u.size * (.55 + grow * .7);
    sp.scale.set(u.side * sz * 1.33, sz, 1);
    sp.rotation.x = -.35;                         // lean toward the camera like a thrown sheet
    sp.position.z += dz * .2;
    sp.material.opacity = Math.min(1, u.life * 2.2);
  });
}

function updateSpray(dt) {
  for (let k = 0; k < SPRAY; k++) {
    if (sprayLife[k] <= 0) { sprayPos[k * 3 + 1] = -50; continue; }
    sprayLife[k] -= dt;
    sprayVel[k * 3 + 1] -= 14 * dt;
    sprayPos[k * 3] += sprayVel[k * 3] * dt;
    sprayPos[k * 3 + 1] += sprayVel[k * 3 + 1] * dt;
    sprayPos[k * 3 + 2] += sprayVel[k * 3 + 2] * dt;
  }
  sprayGeo.attributes.position.needsUpdate = true;
}

/* Snowfall in the ice part ------------------------------------------- */
const FLAKES = 260;
const flakeGeo = new THREE.BufferGeometry();
const flakePos = new Float32Array(FLAKES * 3);
for (let i = 0; i < FLAKES; i++) { flakePos[i * 3] = rand(-14, 14); flakePos[i * 3 + 1] = rand(0, 12); flakePos[i * 3 + 2] = rand(-40, 8); }
flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));
const flakeMat = new THREE.PointsMaterial({ size: .16, map: dotTex, transparent: true, opacity: 0, depthWrite: false });
const flakes = new THREE.Points(flakeGeo, flakeMat);
flakes.frustumCulled = false;
scene.add(flakes);

/* ------------------------------------------------------------------ */
/* Sound (generated, no files)                                          */
/* ------------------------------------------------------------------ */
let ac = null, master = null;
let soundOn = localStorage.getItem('mg-surf-sound') !== 'off';
function audio() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC(); master = ac.createGain(); master.gain.value = .5; master.connect(ac.destination);
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function tone(freq, dur, type, vol, slideTo, delay) {
  if (!soundOn) return;
  const a = audio(); if (!a) return;
  const t0 = a.currentTime + (delay || 0);
  const o = a.createOscillator(), g = a.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(vol || .15, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + dur);
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + .02);
}
function noise(dur, vol) {
  if (!soundOn) return;
  const a = audio(); if (!a) return;
  const len = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 900;
  s.buffer = buf; g.gain.value = vol || .3; s.connect(f); f.connect(g); g.connect(master); s.start();
}
const sfx = {
  coin: () => { tone(988, .08, 'square', .07); tone(1480, .12, 'square', .07, null, .06); },
  jump: () => tone(330, .22, 'triangle', .16, 720),
  duck: () => tone(520, .18, 'sine', .12, 220),
  lane: () => noise(.08, .08),
  hit: () => { noise(.3, .45); tone(160, .3, 'sawtooth', .14, 60); },
  power: () => [660, 880, 1100, 1320].forEach((f, i) => tone(f, .12, 'triangle', .12, null, i * .06)),
  level: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, .18, 'triangle', .14, null, i * .09)),
  over: () => [440, 370, 311, 262].forEach((f, i) => tone(f, .25, 'triangle', .14, null, i * .16)),
  ramp: () => tone(260, .35, 'triangle', .16, 900)
};

/* ------------------------------------------------------------------ */
/* Game state                                                           */
/* ------------------------------------------------------------------ */
const st = {
  mode: 'title',          // title | playing | paused | dying | over
  level: 1, dist: 0, levelDist: 0, speed: 0,
  score: 0, coins: 0, danger: 0,
  lane: 1, x: 0, vx: 0, y: 0, vy: 0, jumps: 0, duck: 0,
  hurt: 0, shield: false, magnet: 0, pump: 0,
  frozen: 0, nextRow: 30, nextPower: 600, started: 0, banner: 0,
  t: 0, lean: 0
};

function clearWorld() {
  obstacles.forEach((ob) => obstaclePools[ob.kind].put(ob.o)); obstacles.length = 0;
  coins.forEach((c) => coinPool.put(c.o)); coins.length = 0;
  powers.forEach((p) => powerSprites[p.kind].put(p.o)); powers.length = 0;
}

function resetGame() {
  clearWorld();
  Object.assign(st, {
    level: 1, dist: 0, levelDist: 0, speed: levelSpeed(1),
    score: 0, coins: 0, danger: 0,
    lane: 1, x: 0, vx: 0, y: 0, vy: 0, jumps: 0, duck: 0,
    hurt: 0, shield: false, magnet: 0, pump: 0,
    frozen: 0, nextRow: 28, nextPower: rand(280, 420), banner: 0, lean: 0
  });
  rig.rotation.set(0, 0, 0); rig.scale.set(1, 1, 1);
  player.position.set(0, 0, 0);
  lofiMats.forEach((m) => { m.opacity = 1; });
  bubble.visible = false;
  renderHud(true);
}

/* Rows of obstacles and coins ---------------------------------------- */
function lanesShuffled() { return [0, 1, 2].sort(() => Math.random() - .5); }

function spawnRow(z, frozen, lv) {
  const low = () => (frozen ? pick(['iceblock', 'bear', 'iceblock']) : pick(['crate', 'buoy', 'crate']));
  const tall = () => (frozen ? pick(['candle', 'pillar']) : 'candle');
  const r = Math.random();
  const [a, b, c] = lanesShuffled();
  if (r < .22) {                                   // one low block, coins next to it
    addObstacle(low(), a, z);
    coinLine(b, z + 4, 5);
    if (lv > 1 && Math.random() < .5) addObstacle(low(), c, z - 6);
  } else if (r < .42) {                            // two tall candles: change lane
    addObstacle(tall(), a, z); addObstacle(tall(), b, z);
    coinLine(c, z + 6, 6);
  } else if (r < .55) {                            // gate across the river: duck
    addObstacle(frozen ? 'beamice' : 'beam', 1, z);
    coinLine(a, z + 5, 4, .55);
  } else if (r < .68) {                            // log across the river: jump
    addObstacle(frozen ? 'snowlog' : 'log', 1, z);
    coinArc(a, z, 6, 1.4);
  } else if (r < .8) {                             // ramp: big air
    addObstacle('ramp', a, z);
    coinArc(a, z - 6, 8, 3);
    addObstacle(low(), b, z - 3);
    addObstacle(tall(), c, z - 3);
  } else if (r < .92) {                            // two low, one tall: jump or squeeze
    addObstacle(low(), a, z); addObstacle(low(), b, z); addObstacle(tall(), c, z);
    coinArc(a, z, 5, 1.5);
  } else {                                         // breather: coin zigzag
    for (let i = 0; i < 9; i++) addCoin(LANES[[0, 1, 2, 1][i % 4]], .9, z - i * 2.4);
  }
}

/* ------------------------------------------------------------------ */
/* Input: swipe, drag, keys                                             */
/* ------------------------------------------------------------------ */
// Turning on the water throws a sheet of spray out the far side of the board.
function carve(side) {
  if (st.y > .05) return;
  emitSpray(st.x + side * .35, .15, -.2, 30, 1.1, side, 1.4);
  showSplash(st.x + side * .3, -.3, side, 1.5);
  emitSpray(st.x, .12, .4, 10, .7);
}

function move(dir) {
  if (st.mode !== 'playing') return;
  if (dir === 'left' && st.lane > 0) { st.lane--; st.lean = 1; sfx.lane(); carve(1); }
  else if (dir === 'right' && st.lane < 2) { st.lane++; st.lean = -1; sfx.lane(); carve(-1); }
  else if (dir === 'up') {
    if (st.y <= .001) { st.vy = 8.2; st.jumps = 1; st.duck = 0; sfx.jump(); emitSpray(st.x, .2, .3, 14, 1); }
    else if (st.jumps < 2) { st.vy = 7; st.jumps = 2; sfx.jump(); }
  } else if (dir === 'down') {
    st.duck = .75;
    if (st.y > .001) st.vy = Math.min(st.vy, -13);
    sfx.duck();
    emitSpray(st.x, .15, .2, 10, .8);
  }
}

let touch = null;
canvas.addEventListener('pointerdown', (e) => { touch = { x: e.clientX, y: e.clientY, done: false }; });
canvas.addEventListener('pointermove', (e) => {
  if (!touch || touch.done) return;
  const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
  const min = Math.max(24, Math.min(window.innerWidth, window.innerHeight) * .05);
  if (Math.abs(dx) < min && Math.abs(dy) < min) return;
  touch.done = true;
  if (Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 'left' : 'right');
  else move(dy < 0 ? 'up' : 'down');
});
window.addEventListener('pointerup', () => { touch = null; });
window.addEventListener('pointercancel', () => { touch = null; });

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  const map = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', ' ': 'up', arrowdown: 'down', s: 'down' };
  if (map[k]) { e.preventDefault(); if (st.mode === 'title' || st.mode === 'over') return; move(map[k]); }
  else if (k === 'p' || k === 'escape') { if (st.mode === 'playing') pause(); }
  else if (k === 'enter') { if (st.mode === 'title' || st.mode === 'over') start(); else if (st.mode === 'paused') resume(); }
});

/* ------------------------------------------------------------------ */
/* HUD and screens                                                      */
/* ------------------------------------------------------------------ */
const ui = {
  hud: $('hud'), score: $('hud-score'), coins: $('hud-coins'), lives: $('hud-lives'), level: $('hud-level'),
  fill: $('progress-fill'), pct: $('progress-pct'), powers: $('hud-powers'),
  title: $('screen-title'), paused: $('screen-pause'), over: $('screen-over'), banner: $('banner'),
  sound: $('btn-sound'), pauseBtn: $('btn-pause'),
  heart: $('hud-heart'), dangerBar: $('hud-danger-bar')
};
let hudCache = {};
function renderHud(force) {
  const p = clamp(st.levelDist / levelLength(st.level), 0, 1);
  const vals = {
    score: Math.floor(st.score).toLocaleString(), coins: st.coins, level: st.level,
    danger: st.danger > 0, pct: Math.floor(p * 100),
    powers: (st.shield ? '❄️' : '') + (st.magnet > 0 ? '🧲' : '') + (st.pump > 0 ? '🚀' : '')
  };
  if (force || vals.score !== hudCache.score) ui.score.textContent = vals.score;
  if (force || vals.coins !== hudCache.coins) ui.coins.textContent = vals.coins;
  if (force || vals.level !== hudCache.level) ui.level.textContent = T('surf.level') + ' ' + vals.level;
  // One heart: whole when safe, broken with a draining bar after a crash
  if (force || vals.danger !== hudCache.danger) {
    ui.lives.classList.toggle('danger', vals.danger);
    ui.heart.textContent = vals.danger ? '💔' : '❤';
  }
  if (vals.danger) ui.dangerBar.style.width = (st.danger / DANGER_TIME * 100).toFixed(1) + '%';
  if (force || vals.pct !== hudCache.pct) { ui.fill.style.height = vals.pct + '%'; ui.pct.textContent = vals.pct + '%'; ui.pct.style.bottom = vals.pct + '%'; }
  if (force || vals.powers !== hudCache.powers) ui.powers.textContent = vals.powers;
  hudCache = vals;
}

function showBanner(text, ms) {
  ui.banner.textContent = text;
  ui.banner.classList.remove('show'); void ui.banner.offsetWidth; ui.banner.classList.add('show');
  clearTimeout(showBanner.t);
  showBanner.t = setTimeout(() => ui.banner.classList.remove('show'), ms || 1800);
}

let bumpT = 0;
function bumpCoins() {
  const el = ui.coins.parentElement;
  el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  clearTimeout(bumpT); bumpT = setTimeout(() => el.classList.remove('bump'), 250);
}

function setScreen(name) {
  ui.title.hidden = name !== 'title';
  ui.paused.hidden = name !== 'paused';
  ui.over.hidden = name !== 'over';
  ui.hud.hidden = name === 'title';
  stage.classList.toggle('in-game', name === 'playing' || name === 'paused');
  player.visible = shadow.visible = name !== 'title';
}

function paintSound() {
  ui.sound.textContent = soundOn ? '🔊' : '🔇';
  ui.sound.setAttribute('aria-pressed', String(soundOn));
}
ui.sound.addEventListener('click', () => {
  soundOn = !soundOn;
  localStorage.setItem('mg-surf-sound', soundOn ? 'on' : 'off');
  paintSound();
  if (soundOn) sfx.coin();
});
ui.pauseBtn.addEventListener('click', () => { if (st.mode === 'playing') pause(); else if (st.mode === 'paused') resume(); });
paintSound();

/* Full screen: portrait on phones, landscape on computers. */
function goFullscreen() {
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  const isTouch = matchMedia('(pointer: coarse)').matches;
  if (req && !document.fullscreenElement && !document.webkitFullscreenElement) {
    try {
      const p = req.call(el, { navigationUI: 'hide' });
      if (p && p.then) {
        p.then(() => {
          if (screen.orientation && screen.orientation.lock) screen.orientation.lock(isTouch ? 'portrait' : 'landscape').catch(() => {});
        }).catch(() => {});
      }
    } catch (e) { /* not allowed here: keep playing in the page */ }
  }
}

function start() {
  audio();
  goFullscreen();
  resetGame();
  st.mode = 'playing';
  st.started = performance.now();
  setScreen('playing');
  showBanner(T('surf.level') + ' 1', 1400);
}
function pause() { if (st.mode !== 'playing') return; st.mode = 'paused'; setScreen('paused'); }
function resume() { if (st.mode !== 'paused') return; st.mode = 'playing'; setScreen('playing'); last = performance.now(); }

$('btn-play').addEventListener('click', start);
$('btn-again').addEventListener('click', start);
$('btn-resume').addEventListener('click', resume);
function toTitle() {
  st.mode = 'title'; clearWorld(); setScreen('title'); exitFull();
  $('title-best').textContent = Number(localStorage.getItem('mg-surf-best') || 0).toLocaleString();
}
$('btn-quit').addEventListener('click', toTitle);
$('btn-menu').addEventListener('click', toTitle);
function exitFull() {
  const ex = document.exitFullscreen || document.webkitExitFullscreen;
  if ((document.fullscreenElement || document.webkitFullscreenElement) && ex) {
    const p = ex.call(document);
    if (p && p.catch) p.catch(() => {});
  }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) pause(); resize(); });

/* Game over and leaderboard ------------------------------------------ */
const saveBtn = $('btn-save');
const saveMsg = $('over-save');
let lastRun = null;

function gameOver() {
  st.mode = 'over';
  sfx.over();
  const score = Math.floor(st.score);
  const best = Math.max(score, Number(localStorage.getItem('mg-surf-best') || 0));
  const isBest = score > 0 && score >= best;
  localStorage.setItem('mg-surf-best', String(best));
  lastRun = { score, ms: Math.round(performance.now() - st.started) };
  $('over-score').textContent = score.toLocaleString();
  $('over-best').textContent = best.toLocaleString();
  $('over-coins').textContent = st.coins;
  $('over-level').textContent = st.level;
  $('over-newbest').hidden = !isBest;
  setScreen('over');
  submitRun(false);
}

function submitRun(fromButton) {
  const auth = window.MG_AUTH;
  saveBtn.hidden = true;
  if (!auth || !lastRun || lastRun.score <= 0) { saveMsg.textContent = ''; return; }
  if (!auth.user()) {
    saveMsg.textContent = T('surf.guestNote');
    saveBtn.hidden = false;
    if (fromButton) auth.submitScore('surf', lastRun.score, lastRun.ms);
    return;
  }
  saveMsg.textContent = T('surf.saving');
  auth.submitScore('surf', lastRun.score, lastRun.ms).then((r) => {
    saveMsg.textContent = r && r.saved ? T('surf.saved') : T('surf.notSaved');
    if (r && r.saved) lastRun.score = 0;
  });
}
saveBtn.addEventListener('click', () => submitRun(true));
document.addEventListener('mg:signed-in', (e) => {
  if (st.mode !== 'over' || !lastRun || lastRun.score <= 0) return;
  if (e.detail && e.detail.saved) { saveBtn.hidden = true; saveMsg.textContent = T('surf.saved'); lastRun.score = 0; }
});

/* ------------------------------------------------------------------ */
/* Main loop                                                            */
/* ------------------------------------------------------------------ */
let last = performance.now();
const camLook = new THREE.Vector3();
const skyEl = $('sky-ice');

function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000);
  last = now;
  st.t += dt;
  const playing = st.mode === 'playing';
  const dying = st.mode === 'dying';
  const moving = playing || st.mode === 'title' || dying;

  // Speed and distance
  const L = levelLength(st.level);
  const prog = clamp(st.levelDist / L, 0, 1);
  let speed = 0;
  if (playing) {
    speed = levelSpeed(st.level) * (1 + .2 * prog) * (1 + .12 * st.frozen) * (st.pump > 0 ? 1.3 : 1);
  } else if (st.mode === 'title') speed = 9;
  else if (dying) speed = Math.max(0, st.speed - dt * 30);
  st.speed = speed;
  const dz = speed * dt;

  if (playing) {
    st.dist += dz; st.levelDist += dz;
    st.score += dz * (st.pump > 0 ? 2 : 1);
  }

  // Water freezing toward the end of each level
  const targetFrozen = playing || dying ? smooth(ICE_START, ICE_FULL, prog) : 0;
  st.frozen = lerp(st.frozen, targetFrozen, Math.min(1, dt * 3));
  const f = st.frozen;
  ice.material.opacity = f;
  foam.material.opacity = .8 * (1 - f);
  banks.forEach((b) => { b.ib.material.opacity = f; });
  skyMat.opacity = 1 - f; peakMat.opacity = f; capMat.opacity = f;
  skyline.visible = f < .99; peaks.visible = f > .01;
  scene.fog.color.copy(FOG_WATER).lerp(FOG_ICE, f);
  skyEl.style.opacity = f;
  flakeMat.opacity = f * .9;
  sprayMat.color.setRGB(1, 1, 1);

  // Scroll textures and world objects
  const tileW = TRACK_LEN / 46, tileF = TRACK_LEN / 30, tileI = TRACK_LEN / 40, tileB = TRACK_LEN / 60;
  waterTex.offset.y += dz / tileW; waterTex.offset.x = Math.sin(st.t * .8) * .03;
  foamTex.offset.y += dz * 1.25 / tileF; foamTex.offset.x = Math.sin(st.t * 1.3) * .06;
  iceTex.offset.y += dz / tileI;
  bankWaterTex.offset.y += dz / tileB; bankIceTex.offset.y += dz / tileB;
  for (let i = 0; i < POSTS; i++) { postZ[i] += dz; if (postZ[i] > GONE_Z) postZ[i] -= (GONE_Z - SPAWN_Z); }
  updatePosts();

  sceneryGap -= dz;
  if (sceneryGap <= 0) {
    // What will the world be like when this reaches the player?
    const arrive = playing ? (st.levelDist + (-SPAWN_Z)) / L : 0;
    spawnScenery(SPAWN_Z, playing && arrive > (ICE_START + ICE_FULL) / 2 && arrive < 1);
    sceneryGap = rand(5, 8);
  }
  for (let i = scenery.length - 1; i >= 0; i--) {
    const s = scenery[i]; s.o.position.z += dz;
    if (s.o.position.z > GONE_Z) { sceneryPools[s.kind].put(s.o); scenery.splice(i, 1); }
  }

  if (playing) {
    // New rows of obstacles
    st.nextRow -= dz;
    if (st.nextRow <= 0) {
      const arrive = (st.levelDist + (-SPAWN_Z)) / L;
      if (arrive < .97) spawnRow(SPAWN_Z, arrive > (ICE_START + ICE_FULL) / 2, st.level);
      const gap = Math.max(13, 24 - st.level * 1.6 - prog * 4);
      st.nextRow = gap + rand(0, 5);
    }
    st.nextPower -= dz;
    if (st.nextPower <= 0) {
      addPower(pick(['shield', 'magnet', 'pump']), (Math.random() * 3) | 0, SPAWN_Z + 10);
      st.nextPower = rand(380, 560);
    }
    // Finish line: next level
    if (st.levelDist >= L) {
      st.level++; st.levelDist = 0; st.score += 500 * (st.level - 1);
      clearWorld(); st.nextRow = 26;
      sfx.level();
      showBanner(T('surf.levelUp').replace('{n}', st.level), 2200);
      stage.classList.remove('flash'); void stage.offsetWidth; stage.classList.add('flash');
    } else if (prog > ICE_START - .02 && prog < ICE_START && !st.iceWarned) {
      st.iceWarned = true; showBanner(T('surf.iceAhead'), 1800);
    }
    if (prog < .5) st.iceWarned = false;
  }

  /* ---- Player physics ---- */
  const tx = LANES[st.lane];
  if (st.frozen > .5) {                 // slippery: overshoots a little
    st.vx += (tx - st.x) * 70 * dt; st.vx *= Math.max(0, 1 - 6.5 * dt);
  } else {
    st.vx += (tx - st.x) * 200 * dt; st.vx *= Math.max(0, 1 - 16 * dt);
  }
  st.x += st.vx * dt;
  if (st.y > 0 || st.vy > 0) {
    st.vy -= GRAVITY * dt; st.y += st.vy * dt;
    if (st.y <= 0) { st.y = 0; st.vy = 0; st.jumps = 0; if (moving) { emitSpray(st.x - .3, .15, .2, 16, 1.2, -1, 1.2); emitSpray(st.x + .3, .15, .2, 16, 1.2, 1, 1.2); showSplash(st.x - .3, -.2, -1, 1.1); showSplash(st.x + .3, -.2, 1, 1.1); } }
  }
  if (st.duck > 0) st.duck -= dt;
  if (st.hurt > 0) st.hurt -= dt;
  if (st.danger > 0 && playing) st.danger = Math.max(0, st.danger - dt);
  if (st.magnet > 0) st.magnet -= dt;
  if (st.pump > 0) st.pump -= dt;
  st.lean *= Math.max(0, 1 - 5 * dt);

  player.position.set(st.x, st.y, 0);

  /* ---- Lofi animation ---- */
  const t = st.t;
  const ducking = st.duck > 0;
  const air = st.y > .05;
  const bob = air ? 0 : Math.sin(t * 3.4) * .025;
  rig.position.y = .14 + bob;
  const crouch = ducking ? .62 : (air ? .97 : 1 + Math.sin(t * 3.4) * .01);
  rig.scale.y = lerp(rig.scale.y, crouch, Math.min(1, dt * 16));
  rig.scale.x = lerp(rig.scale.x, ducking ? 1.08 : 1, Math.min(1, dt * 16));
  tilt.rotation.z = lerp(tilt.rotation.z, st.lean * .2 - st.vx * .03, Math.min(1, dt * 10));
  tilt.rotation.x = lerp(tilt.rotation.x, air ? -.18 + st.vy * -.015 : 0, Math.min(1, dt * 8));
  // Gentle glide: a small side-to-side rock and drift, never more than a few degrees
  rig.rotation.z = air ? 0 : Math.sin(t * 1.7) * .04;
  board.rotation.z = rig.rotation.z * .5;
  rig.position.x = air ? 0 : Math.sin(t * 1.7 - .6) * .07;
  // Body breathes, head nods, arms keep balance; up in the air, down when ducking
  body.scale.y = 1 + Math.sin(t * 3.4 + .4) * .012;
  head.rotation.z = Math.sin(t * 2.2) * .05 - st.lean * .1 - rig.rotation.z * .6;
  head.position.y = head.userData.y + Math.sin(t * 3.4 + 1) * .012 + (ducking ? -.04 : 0);
  const raise = air ? .3 + Math.min(.1, Math.max(0, st.vy) * .02) : (ducking ? .2 : 0);
  const balance = Math.sin(t * 1.7) * .08;
  const ease = Math.min(1, dt * 10);
  armL.rotation.z = lerp(armL.rotation.z, -(raise + balance + Math.max(0, st.lean) * .25) + Math.sin(t * 4.1) * .03, ease);
  armR.rotation.z = lerp(armR.rotation.z, raise - balance + Math.max(0, -st.lean) * .25 + Math.sin(t * 4.1 + 1.3) * .03, ease);
  shadow.position.x = st.x;
  const ss = 1 / (1 + st.y * .35);
  shadow.scale.set(ss, ss, 1);
  shadow.material.opacity = ss;
  bubble.visible = st.shield;
  if (bubble.visible) bubble.scale.setScalar(1 + Math.sin(t * 5) * .03);
  // Blink while hurt
  const blinkOff = st.hurt > 0 && Math.floor(st.hurt * 14) % 2 === 0;
  rig.visible = !blinkOff;

  if (moving && !air && speed > 0 && Math.random() < .7) emitSpray(st.x + rand(-.3, .3), .12, .9, 1, .55 + st.frozen * .2);

  if (dying) {
    st.dieT += dt;
    tilt.rotation.z = lerp(tilt.rotation.z, 1.3, dt * 4);
    rig.position.y -= st.dieT * .6;
    if (st.dieT > 1.1) gameOver();
  }

  /* ---- Obstacles ---- */
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const ob = obstacles[i];
    ob.z += dz; ob.o.position.z = ob.z;
    if (ob.fly > 0) {
      ob.fly -= dt; ob.vy -= GRAVITY * dt;
      ob.o.position.x += ob.vx * dt; ob.o.position.y += ob.vy * dt; ob.o.rotation.x += ob.spin * dt; ob.o.rotation.z += ob.spin * dt;
    }
    if (ob.kind === 'buoy' || ob.kind === 'bear') ob.o.position.y = Math.sin(t * 3 + ob.z) * .06 * (ob.fly > 0 ? 0 : 1) + (ob.fly > 0 ? ob.o.position.y : 0);
    if (ob.z > GONE_Z) { obstaclePools[ob.kind].put(ob.o); obstacles.splice(i, 1); continue; }
    if (!playing || ob.hit) continue;
    const s = ob.spec;
    const reach = s.depth / 2 + .4;
    if (ob.z < -reach || ob.z - dz > reach) continue;   // swept, so fast frames cannot skip it
    if (Math.abs(ob.x - st.x) > s.half + .42) continue;
    if (s.type === 'ramp') {
      if (st.y < .35) { st.vy = 11.5; st.y = .36; st.jumps = 1; sfx.ramp(); emitSpray(st.x, .3, .2, 22, 1.4); ob.hit = true; }
      continue;
    }
    const hgt = (ducking ? DUCK_H : STAND_H);
    let collide = false;
    if (s.type === 'low') collide = st.y < s.h - .12;
    else if (s.type === 'tall') collide = true;
    else if (s.type === 'over') collide = st.y + hgt > s.h;
    if (collide) hitObstacle(ob);
  }

  /* ---- Coins ---- */
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.o.position.z += dz;
    c.o.rotation.y += dt * 4;
    if (c.taken) { coinPool.put(c.o); coins.splice(i, 1); continue; }
    if (c.o.position.z > GONE_Z) { coinPool.put(c.o); coins.splice(i, 1); continue; }
    if (!playing) continue;
    if (st.magnet > 0 && c.o.position.z > -14) {
      c.o.position.x = lerp(c.o.position.x, st.x, Math.min(1, dt * 7));
      c.o.position.y = lerp(c.o.position.y, st.y + 1, Math.min(1, dt * 7));
      c.o.position.z = lerp(c.o.position.z, 0, Math.min(1, dt * 4));
    }
    const cz = c.o.position.z;
    if (cz > -.8 && cz - dz < .8 && Math.abs(c.o.position.x - st.x) < .75 && Math.abs(c.o.position.y - (st.y + .9)) < 1.05) {
      c.taken = true; c.t = 0;
      st.coins += st.pump > 0 ? 2 : 1;
      st.score += st.pump > 0 ? 20 : 10;
      sfx.coin();
      emitSpray(c.o.position.x, c.o.position.y, c.o.position.z, 6, .6);
      bumpCoins();
    }
  }

  /* ---- Power-ups ---- */
  for (let i = powers.length - 1; i >= 0; i--) {
    const p = powers[i];
    p.o.position.z += dz;
    p.o.position.y = 1.1 + Math.sin(t * 3) * .15;
    if (p.o.position.z > GONE_Z || p.taken) { powerSprites[p.kind].put(p.o); powers.splice(i, 1); continue; }
    if (!playing) continue;
    if (p.o.position.z > -.9 && p.o.position.z - dz < .9 && Math.abs(p.o.position.x - st.x) < .85 && st.y < 2.2) {
      p.taken = true; sfx.power();
      if (p.kind === 'shield') st.shield = true;
      if (p.kind === 'magnet') st.magnet = POWERS.magnet.time;
      if (p.kind === 'pump') st.pump = POWERS.pump.time;
      showBanner(T('surf.power.' + p.kind), 1300);
    }
  }

  updateSpray(dt);
  updateSplashes(dt, playing || dying ? dz : 0);
  // Snowflakes drift down around the camera
  if (f > .01) {
    for (let i = 0; i < FLAKES; i++) {
      flakePos[i * 3 + 1] -= dt * 1.6; flakePos[i * 3 + 2] += dz * .6 + dt;
      flakePos[i * 3] += Math.sin(t + i) * dt * .3;
      if (flakePos[i * 3 + 1] < 0 || flakePos[i * 3 + 2] > 8) { flakePos[i * 3 + 1] = rand(4, 12); flakePos[i * 3 + 2] = rand(-40, -5); }
    }
    flakeGeo.attributes.position.needsUpdate = true;
  }

  /* ---- Camera ---- */
  const shake = st.hurt > 1.2 ? (st.hurt - 1.2) * .5 : 0;
  camera.position.set(
    lerp(camera.position.x, st.x * .55, Math.min(1, dt * 6)) + rand(-shake, shake),
    4.3 + st.y * .3 + rand(-shake, shake),
    camBaseZ
  );
  camLook.set(st.x * .35, .8 + st.y * .25, -10);
  camera.lookAt(camLook);

  if (playing) renderHud(false);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function hitObstacle(ob) {
  ob.hit = true;
  if (st.hurt > 0) return;
  // Knock the obstacle away either way
  ob.fly = 1.2; ob.vx = (ob.x >= st.x ? 1 : -1) * rand(4, 7); ob.vy = rand(5, 8); ob.spin = rand(4, 8);
  if (ob.spec.half > 5) ob.vx = 0;
  if (st.shield) {
    st.shield = false; st.hurt = .8; sfx.power(); showBanner(T('surf.shieldUsed'), 1100);
    return;
  }
  sfx.hit();
  if (navigator.vibrate) navigator.vibrate(90);
  emitSpray(st.x, .5, .2, 24, 1.5);
  if (st.danger > 0) {                         // second crash in a row: wipeout
    st.danger = 0; st.hurt = 1.6;
    renderHud(true);
    st.mode = 'dying'; st.dieT = 0; setScreen('dying');
    return;
  }
  st.danger = DANGER_TIME; st.hurt = 1;
  showBanner(T('surf.careful'), 1300);
  renderHud(true);
}

/* ------------------------------------------------------------------ */
/* Boot                                                                 */
/* ------------------------------------------------------------------ */
resize();
updatePosts();
for (let z = SPAWN_Z; z < GONE_Z; z += 7) spawnScenery(z, false);
setScreen('title');
$('title-best').textContent = Number(localStorage.getItem('mg-surf-best') || 0).toLocaleString();
document.addEventListener('mg:lang', () => renderHud(true));
requestAnimationFrame((n) => { last = n; frame(n); });

// For automated checks.
window.__surf = { st, move, start, obstacles, coins, hit: () => hitObstacle({ hit: false, x: st.x, spec: { half: 1 } }) };
