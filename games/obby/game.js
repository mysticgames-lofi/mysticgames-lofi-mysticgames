/* Lofi Speed Obby: a 3D block obby. Every step makes Lofi faster.
   Four stages (Sui City, Snow Forest, Himalaya, the Moon) built from studded
   blocks: candle chart hills, liquidation lava, ice belts, speed pads, moving
   platforms and gaps. Trophies at the end of each stage unlock skins, trails
   and pets. Progress is kept in this browser; speed goes to the leaderboard. */
import * as THREE from '../surf/vendor/three.min.js';
import { loadLofi3D } from '/js/lofi3d.js';

const $ = (id) => document.getElementById(id);
const T = (k, d) => { const v = window.MG_T ? window.MG_T(k) : k; return v === k && d ? d : v; };
const stageEl = $('stage');
const canvas = $('game');
const isTouch = matchMedia('(pointer: coarse)').matches;
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;

/* ------------------------------------------------------------------ */
/* Renderer                                                             */
/* ------------------------------------------------------------------ */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fd3ff);
scene.fog = new THREE.Fog(0x8fd3ff, 60, 190);
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 600);
const hemi = new THREE.HemisphereLight(0xffffff, 0x9aa8c0, 1.55);
const sun = new THREE.DirectionalLight(0xffffff, 1.7);
sun.position.set(-8, 20, 6);
scene.add(hemi, sun);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 1.2 ? 72 : 62;
  if (typeof stReady !== 'undefined' && st.mode === 'menu' && w / h > 1) camera.setViewOffset(w, h, w * 0.2, 0, w, h);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  checkRotate();
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const mat = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.55 }, o || {}));

/* Studs: the look of plastic toy bricks. 2 x 2 studs on each block top. */
function drawStuds(g, w, h, n) {
  g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(0,0,0,.10)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3);
  const s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const cx = s * (i + 0.5), cy = s * (j + 0.5), r = s * 0.3;
    g.fillStyle = 'rgba(0,0,0,.16)'; g.beginPath(); g.arc(cx + r * 0.16, cy + r * 0.2, r, 0, 7); g.fill();
    const gr = g.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#dcdcdc');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
  }
}
const studTex = canvasTex(128, 128, (g, w, h) => drawStuds(g, w, h, 2));
const sideTex = canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(0, h - 6, w, 6);
  g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, 0, w, 3);
});
sideTex.wrapS = sideTex.wrapT = THREE.RepeatWrapping;
const dotTex = canvasTex(32, 32, (g) => {
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
});

/* ------------------------------------------------------------------ */
/* Course: a 9 wide grid of blocks running toward -z                    */
/* ------------------------------------------------------------------ */
const C = 1.8, COLS = 9, HALFW = COLS * C / 2;
const TY = { VOID: 0, SOLID: 1, LAVA: 2, ICE: 3, X2: 4, X5: 5, X10: 6, CP: 7, TROPHY: 8, PORTAL: 9 };
const MULT = { 4: 2, 5: 5, 6: 10, 3: 2 };
const cellT = [], cellH = [], cellC = [];
const rowStage = [], rowBase = [];
let NR = 0;
const cpRows = [];          // checkpoint rows
const stageStart = [];      // first row of each stage
const stageEnd = [];        // last row of each stage
const trophyRows = [];      // [stage] -> first trophy row
const movers = [];
const arches = [];          // { row, stage }
const flags = [];           // checkpoint flags { row, mesh }
const G = { stage: 0, base: 0, rnd: rng(7) };

const STAGES = [
  { key: 'obby.s1', name: 'Sui City', floor: ['#e9eef5', '#d3dce8'], accent: '#4aa3ff', sky: 0x8fd3ff, fog: 0x8fd3ff, ground: '#7ccf6a', grav: 45, jump: 13.2 },
  { key: 'obby.s2', name: 'Snow Forest', floor: ['#ffffff', '#e1efff'], accent: '#7fd3ff', sky: 0xbfe3ff, fog: 0xdbefff, ground: '#f4f9ff', grav: 45, jump: 13.2 },
  { key: 'obby.s3', name: 'Himalaya', floor: ['#c4bdb3', '#aba399'], accent: '#ff9f43', sky: 0xffb38a, fog: 0xffc9a8, ground: '#8d8378', grav: 45, jump: 13.6 },
  { key: 'obby.s4', name: 'The Moon', floor: ['#cfd0dc', '#b6b7c7'], accent: '#c9f27a', sky: 0x0d1130, fog: 0x0d1130, ground: null, grav: 20, jump: 11 }
];
const RAINBOW = ['#ff4d6d', '#ff9f43', '#ffd166', '#2fd67b', '#4aa3ff', '#9b5cff'];
const GREEN = '#2fd67b', RED = '#ff4d6d';

function row(fill) {
  for (let c = 0; c < COLS; c++) {
    const [t, h, col] = fill(c);
    cellT.push(t); cellH.push(h); cellC.push(col);
  }
  rowStage.push(G.stage); rowBase.push(G.base);
  return NR++;
}
const R = () => G.rnd();
const RI = (a, b) => a + Math.floor(R() * (b - a + 1));
const floorCol = (i, c) => STAGES[G.stage].floor[(i + c) & 1];

const seg = {
  flat(n) { for (let i = 0; i < n; i++) row((c) => [TY.SOLID, G.base, floorCol(i, c)]); },
  stairs(n, dh) {
    for (let i = 0; i < n; i++) { G.base += dh; row(() => [TY.SOLID, G.base, RAINBOW[i % 6]]); }
  },
  candles(n, amp) {
    const hs = Array(COLS).fill(G.base), cs = Array(COLS).fill('#9aa0b5');
    for (let i = 0; i < n; i++) {
      row((c) => {
        const r = R();
        let d = r < 0.36 ? -0.5 : r < 0.6 ? 0 : r < 0.9 ? 0.5 : 1.0;
        const nh = clamp(hs[c] + d, G.base - 0.5, G.base + amp);
        if (nh > hs[c]) cs[c] = GREEN; else if (nh < hs[c]) cs[c] = RED;
        hs[c] = nh;
        return [TY.SOLID, nh, cs[c]];
      });
    }
  },
  lava(n, extra, bumpy) {
    let p = RI(2, 6);
    for (let i = 0; i < n; i++) {
      const np = clamp(p + RI(-2, 2), 0, COLS - 1);
      const safe = new Set();
      for (let c = Math.min(p, np); c <= Math.max(p, np); c++) safe.add(c);
      for (let c = 0; c < COLS; c++) if (R() < extra) safe.add(c);
      p = np;
      row((c) => safe.has(c)
        ? [TY.SOLID, G.base + (bumpy && (i + c) % 3 === 1 ? 0.5 : 0), (i + c) & 1 ? '#6b7280' : '#7d8597']
        : [TY.LAVA, G.base - 0.45, '#ff5a1f']);
    }
  },
  gaps(n, maxGap, hiVar) {
    let off = RI(1, 4), w = 4;
    for (let i = 0; i < n; i++) {
      const g = RI(1, maxGap);
      for (let k = 0; k < g; k++) row(() => [TY.VOID, 0, '#000']);
      w = RI(2, 4);
      off = clamp(off + RI(-2, 2), 0, COLS - w);
      const hh = G.base + (hiVar ? RI(0, 2) * 0.5 : 0);
      const col = RAINBOW[RI(0, 5)];
      row((c) => c >= off && c < off + w ? [TY.SOLID, hh, col] : [TY.VOID, 0, '#000']);
    }
    for (let k = 0; k < 1; k++) row(() => [TY.VOID, 0, '#000']);
  },
  ice(n) {
    for (let i = 0; i < n; i++) { G.base -= 0.1; row((c) => [TY.ICE, G.base, (i + c) & 1 ? '#bfeaff' : '#d9f4ff']); }
  },
  pads() {
    for (let i = 0; i < 6; i++) row((c) => [TY.X2, G.base, (i + c) & 1 ? '#57e08f' : '#45d17f']);
    seg.flat(1);
    for (let i = 0; i < 5; i++) row((c) => c < 2 || c > 6 ? [TY.LAVA, G.base - 0.45, '#ff5a1f'] : [TY.X5, G.base, (i + c) & 1 ? '#4aa3ff' : '#3b93f0']);
    seg.flat(1);
    let off = RI(0, 6);
    for (let i = 0; i < 5; i++) {
      off = clamp(off + RI(-1, 1), 0, COLS - 3);
      row((c) => c >= off && c < off + 3 ? [TY.X10, G.base, (i + c) & 1 ? '#ffcf40' : '#ffc21f'] : [TY.LAVA, G.base - 0.45, '#ff5a1f']);
    }
    seg.flat(1);
  },
  movers(n, speed) {
    const r0 = NR;
    for (let i = 0; i < n; i++) row(() => [TY.VOID, 0, '#000']);
    for (let k = 1; k + 1 < n - 1; k += 3) {
      const w = 3 * C, amp = (HALFW - w / 2) * (0.55 + R() * 0.45);
      movers.push({
        z: -(r0 + k + 0.5) * C, w, d: 2 * C * 0.98, top: G.base, amp, speed: speed * (0.8 + R() * 0.4),
        phase: R() * 6.28, x: 0, dx: 0, color: RAINBOW[RI(0, 5)], mesh: null
      });
    }
  },
  pillars(n) {
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 2; k++) row(() => [TY.VOID, 0, '#000']);
      const a = RI(0, COLS - 1), b = clamp(a + RI(-3, 3), 0, COLS - 1);
      const h = G.base + RI(0, 4) * 0.5;
      row((c) => c === a || c === b ? [TY.SOLID, h, RAINBOW[(i + c) % 6]] : [TY.VOID, 0, '#000']);
    }
    for (let k = 0; k < 2; k++) row(() => [TY.VOID, 0, '#000']);
  },
  checkpoint() {
    const r = row((c) => [TY.CP, G.base, c & 1 ? '#2fbf71' : '#3ddc84']);
    cpRows.push(r);
  },
  trophy() {
    trophyRows[G.stage] = NR;
    for (let i = 0; i < 4; i++) row((c) => [TY.TROPHY, G.base, (i + c) & 1 ? '#ffcf40' : '#ffd966']);
  },
  portal() { for (let i = 0; i < 3; i++) row((c) => [TY.PORTAL, G.base, (i + c) & 1 ? '#9b5cff' : '#8a48f0']); }
};

function buildCourse() {
  // Stage 1: Sui City
  G.stage = 0; G.base = 0; stageStart[0] = 0;
  seg.flat(7); seg.checkpoint(); arches.push({ row: NR - 1, stage: 0 });
  seg.flat(3); seg.candles(14, 2); seg.flat(2); seg.checkpoint();
  seg.lava(10, 0.12, false); seg.flat(2); seg.gaps(6, 1, false); seg.flat(2); seg.checkpoint();
  seg.stairs(6, 0.5); seg.candles(12, 2.5); seg.flat(1); seg.pads(); seg.trophy();
  stageEnd[0] = NR - 1;
  // Stage 2: Snow Forest
  G.stage = 1; stageStart[1] = NR;
  seg.stairs(5, 0.5); seg.checkpoint(); arches.push({ row: NR - 1, stage: 1 });
  seg.ice(14); seg.flat(2); seg.candles(14, 2.5); seg.flat(1); seg.checkpoint();
  seg.gaps(8, 1, true); seg.flat(2); seg.lava(12, 0.08, true); seg.flat(1); seg.checkpoint();
  seg.movers(12, 0.9); seg.flat(2); seg.pads(); seg.trophy();
  stageEnd[1] = NR - 1;
  // Stage 3: Himalaya
  G.stage = 2; stageStart[2] = NR;
  seg.stairs(8, 0.5); seg.checkpoint(); arches.push({ row: NR - 1, stage: 2 });
  seg.candles(18, 3.5); seg.flat(1); seg.checkpoint();
  seg.movers(15, 1.2); seg.flat(2); seg.lava(14, 0.05, true); seg.flat(1); seg.checkpoint();
  seg.ice(10); seg.gaps(10, 2, true); seg.flat(2); seg.checkpoint();
  seg.stairs(6, 0.5); seg.pads(); seg.trophy();
  stageEnd[2] = NR - 1;
  // Stage 4: the Moon (low gravity)
  G.stage = 3; stageStart[3] = NR;
  seg.stairs(8, 0.5); seg.checkpoint(); arches.push({ row: NR - 1, stage: 3 });
  seg.pillars(8); seg.flat(2); seg.checkpoint();
  seg.candles(14, 4); seg.flat(1); seg.movers(15, 1.4); seg.flat(2); seg.checkpoint();
  seg.gaps(10, 3, true); seg.flat(2); seg.lava(10, 0.05, true); seg.flat(2); seg.pads(); seg.trophy();
  seg.flat(2); seg.portal();
  stageEnd[3] = NR - 1;
}
buildCourse();

const colX = (c) => (c - (COLS - 1) / 2) * C;
const rowZ = (r) => -r * C;
const rowOf = (z) => Math.round(-z / C);
const colOf = (x) => Math.round(x / C + (COLS - 1) / 2);

/* Blocks as one instanced mesh, lava as another ---------------------- */
const blockGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const topMat = mat(0xffffff, { map: studTex });
const sideMat = mat(0xffffff, { map: sideTex });
const blockMats = [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
let nBlocks = 0, nLava = 0;
for (let i = 0; i < cellT.length; i++) { if (cellT[i] === TY.LAVA) nLava++; else if (cellT[i] !== TY.VOID) nBlocks++; }
const blocks = new THREE.InstancedMesh(blockGeo, blockMats, nBlocks);
const lavaTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#ff4a12'; g.fillRect(0, 0, w, h);
  const r = rng(3);
  for (let i = 0; i < 26; i++) {
    const x = r() * w, y = r() * h, s = 6 + r() * 16;
    g.fillStyle = r() < 0.5 ? '#ffb020' : '#ff7a1a';
    g.beginPath(); g.ellipse(x, y, s, s * 0.6, r() * 3, 0, 7); g.fill();
  }
  g.fillStyle = 'rgba(120,0,0,.35)';
  for (let i = 0; i < 10; i++) { g.beginPath(); g.arc(r() * w, r() * h, 3 + r() * 5, 0, 7); g.fill(); }
});
lavaTex.wrapS = lavaTex.wrapT = THREE.RepeatWrapping;
const lavaMesh = new THREE.InstancedMesh(blockGeo, new THREE.MeshBasicMaterial({ map: lavaTex }), Math.max(1, nLava));
{
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  let bi = 0, li = 0;
  for (let r = 0; r < NR; r++) for (let c = 0; c < COLS; c++) {
    const i = r * COLS + c, t = cellT[i];
    if (t === TY.VOID) continue;
    const bottom = rowBase[r] - 14, h = cellH[i] - bottom;
    m4.makeScale(C * 0.995, h, C * 0.995).setPosition(colX(c), bottom, rowZ(r));
    if (t === TY.LAVA) { lavaMesh.setMatrixAt(li++, m4); continue; }
    blocks.setMatrixAt(bi, m4);
    blocks.setColorAt(bi, col.set(cellC[i]));
    bi++;
  }
  lavaMesh.count = li;
}
blocks.frustumCulled = false; lavaMesh.frustumCulled = false;
scene.add(blocks, lavaMesh);

/* Decals on block tops: ice arrows, multipliers, checkpoints, portal --- */
function decalTex(draw) { return canvasTex(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); draw(g, w, h); }); }
function bigText(g, txt, color, size) {
  g.font = `900 ${size}px Nunito, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = size * 0.16; g.strokeStyle = '#1b1f2e'; g.strokeText(txt, 64, 68);
  g.fillStyle = color; g.fillText(txt, 64, 68);
}
const DECALS = {
  [TY.ICE]: decalTex((g) => {
    g.fillStyle = 'rgba(255,255,255,.85)';
    for (const y of [20, 64]) { g.beginPath(); g.moveTo(64, y); g.lineTo(104, y + 34); g.lineTo(84, y + 34); g.lineTo(64, y + 18); g.lineTo(44, y + 34); g.lineTo(24, y + 34); g.closePath(); g.fill(); }
  }),
  [TY.X2]: decalTex((g) => bigText(g, 'x2', '#ffffff', 64)),
  [TY.X5]: decalTex((g) => bigText(g, 'x5', '#ffffff', 64)),
  [TY.X10]: decalTex((g) => bigText(g, 'x10', '#ffffff', 56)),
  [TY.CP]: decalTex((g) => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) & 1 ? 'rgba(255,255,255,.75)' : 'rgba(0,0,0,.18)'; g.fillRect(16 + i * 24, 16 + j * 24, 24, 24); }
  }),
  [TY.PORTAL]: decalTex((g) => {
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 7;
    for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(64, 64, 16 + k * 16, k, k + 4.4); g.stroke(); }
  })
};
const decalMeshes = {};
{
  const plane = new THREE.PlaneGeometry(C * 0.9, C * 0.9).rotateX(-Math.PI / 2);
  const m4 = new THREE.Matrix4();
  for (const k of Object.keys(DECALS)) {
    const t = +k, list = [];
    for (let i = 0; i < cellT.length; i++) if (cellT[i] === t) list.push(i);
    if (!list.length) continue;
    const m = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({ map: DECALS[k], transparent: true, depthWrite: false }), list.length);
    list.forEach((i, n) => {
      const r = Math.floor(i / COLS), c = i % COLS;
      m4.makeTranslation(colX(c), cellH[i] + 0.012, rowZ(r));
      m.setMatrixAt(n, m4);
    });
    m.frustumCulled = false;
    decalMeshes[k] = m;
    scene.add(m);
  }
}

/* Moving platforms ----------------------------------------------------- */
for (const mv of movers) {
  const h = 1.2;
  const g = new THREE.BoxGeometry(mv.w * 0.99, h, mv.d).translate(0, -h / 2, 0);
  const sm = mat(mv.color, { map: sideTex });
  mv.mesh = new THREE.Mesh(g, [sm, sm, mat(mv.color, { map: studTex }), sm, sm, sm]);
  // stud repeat across the top
  mv.mesh.material[2].map = studTex.clone(); mv.mesh.material[2].map.wrapS = mv.mesh.material[2].map.wrapT = THREE.RepeatWrapping;
  mv.mesh.material[2].map.repeat.set(3, 2); mv.mesh.material[2].map.needsUpdate = true;
  mv.mesh.position.set(0, mv.top, mv.z);
  scene.add(mv.mesh);
}
function updateMovers(t, dt) {
  for (const mv of movers) {
    const nx = Math.sin(t * mv.speed + mv.phase) * mv.amp;
    mv.dx = nx - mv.x; mv.x = nx;
    mv.mesh.position.x = nx;
  }
}

/* Side glass walls so speed does not throw you off the sides --------- */
{
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.18, roughness: 0.1, depthWrite: false });
  const railMat = mat(0xffffff);
  for (let s = 0; s < 4; s++) {
    const z0 = rowZ(stageStart[s]) + C / 2, z1 = rowZ(stageEnd[s]) - C / 2, len = z0 - z1, zc = (z0 + z1) / 2;
    let hi = -1e9, lo = 1e9;
    for (let r = stageStart[s]; r <= stageEnd[s]; r++) { hi = Math.max(hi, rowBase[r]); lo = Math.min(lo, rowBase[r]); }
    const top = hi + 7, bottom = lo - 3, h = top - bottom;
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.15, h, len), wallMat);
      w.position.set(side * (HALFW + 0.08), bottom + h / 2, zc);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, len), railMat);
      rail.position.set(side * (HALFW + 0.08), top, zc);
      scene.add(w, rail);
    }
  }
}

/* Stage arches with big signs ------------------------------------------ */
function signTex(txt, sub, bg) {
  return canvasTex(512, 160, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(0, 0, w, 14);
    g.strokeStyle = '#1b1f2e'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12);
    g.font = '900 78px Gluten, Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 12; g.strokeStyle = '#1b1f2e'; g.strokeText(txt, w / 2, sub ? 62 : 82); g.fillStyle = '#fff'; g.fillText(txt, w / 2, sub ? 62 : 82);
    if (sub) { g.font = '900 36px Nunito, sans-serif'; g.lineWidth = 8; g.strokeText(sub, w / 2, 122); g.fillStyle = '#ffe28a'; g.fillText(sub, w / 2, 122); }
  });
}
const archSigns = [];
for (const a of arches) {
  const st = STAGES[a.stage], base = rowBase[a.row], z = rowZ(a.row);
  const pm = mat(st.accent), H = 7.5;
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, H, 0.8), pm);
    p.position.set(side * (HALFW + 0.6), base + H / 2, z);
    scene.add(p);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(HALFW * 2 + 2, 0.8, 0.8), pm);
  beam.position.set(0, base + H, z);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.5), new THREE.MeshBasicMaterial({ map: signTex('STAGE 0' + (a.stage + 1), st.name, st.accent), side: THREE.DoubleSide }));
  sign.position.set(0, base + H + 1.6, z + 0.45);
  scene.add(beam, sign);
  archSigns.push(sign);
}

/* Checkpoint flags ------------------------------------------------------ */
const poleGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.6, 8).translate(0, 1.3, 0);
const flagGeo = new THREE.PlaneGeometry(1, 0.65).translate(0.5, 0, 0);
for (const r of cpRows) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(poleGeo, mat(0xffffff));
  const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ color: 0xff4d6d, side: THREE.DoubleSide, roughness: 0.7 }));
  flag.position.y = 2.25;
  g.add(pole, flag);
  g.position.set(colX(COLS - 1) + 0.4, rowBase[r], rowZ(r));
  scene.add(g);
  flags.push({ row: r, flag, group: g });
}

/* Trophies --------------------------------------------------------------- */
const goldMat = mat(0xffcc33, { metalness: 0.15, roughness: 0.35, emissive: 0xa86a00, emissiveIntensity: 0.55 });
function makeTrophy(scale) {
  const g = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.3, 0.9, 20, 1, true), goldMat);
  cup.position.y = 1.55;
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.3, 0.86, 20), mat(0xe0a21a, { emissive: 0x6b4200, emissiveIntensity: 0.5 }));
  inner.position.y = 1.56;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.5, 10), goldMat); stem.position.y = 0.9;
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.25, 0.8), goldMat); foot.position.y = 0.6;
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 1.1), mat(0x2b2f45)); base.position.y = 0.25;
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.14), goldMat); h.position.set(s * 0.72, 1.6, 0);
    const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.14), goldMat); h2.position.set(s * 0.64, 1.82, 0);
    const h3 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.14), goldMat); h3.position.set(s * 0.6, 1.38, 0);
    g.add(h, h2, h3);
  }
  g.add(cup, inner, stem, foot, base);
  g.scale.setScalar(scale);
  return g;
}
const trophies = trophyRows.map((r, s) => {
  const g = makeTrophy(s === 3 ? 1.6 : 1.2);
  g.position.set(0, rowBase[r], rowZ(r + 1.5));
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTex('+' + (s + 1) + ' 🏆', null, '#ffb020'), depthWrite: false }));
  tag.scale.set(3.2, 1, 1);
  tag.position.set(0, rowBase[r] + (s === 3 ? 4.4 : 3.6), rowZ(r + 1.5));
  scene.add(g, tag);
  return { group: g, tag, row: r };
});
// The 100B flag on the moon, next to the last trophy.
{
  const r = trophyRows[3];
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.5, 8).translate(0, 2.25, 0), mat(0xffffff));
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.3).translate(1.2, 0, 0), new THREE.MeshBasicMaterial({ map: signTex('100B MC', null, '#2f86ee'), side: THREE.DoubleSide }));
  flag.position.y = 3.7;
  const g = new THREE.Group(); g.add(pole, flag);
  g.position.set(colX(1), rowBase[r], rowZ(r + 2));
  scene.add(g);
}

/* ------------------------------------------------------------------ */
/* Scenery per stage: city blocks, snowy pines, mountains, moon        */
/* ------------------------------------------------------------------ */
const groundTex = canvasTex(128, 128, (g, w, h) => drawStuds(g, w, h, 2));
groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
const windowsTex = canvasTex(64, 128, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  for (let y = 6; y < h - 4; y += 14) for (let x = 6; x < w - 4; x += 16) { g.fillStyle = 'rgba(40,70,120,.35)'; g.fillRect(x, y, 10, 8); }
});
const deco = rng(99);
for (let s = 0; s < 4; s++) {
  const st = STAGES[s];
  const z0 = rowZ(stageStart[s]) + 30, z1 = rowZ(stageEnd[s]) - 30, len = z0 - z1, zc = (z0 + z1) / 2;
  const gy = rowBase[stageStart[s]] - 14;
  if (st.ground) {
    const t = groundTex.clone(); t.needsUpdate = true; t.repeat.set(220 / 4, len / 4);
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(220, len).rotateX(-Math.PI / 2), mat(st.ground, { map: t, roughness: 0.8 }));
    gm.position.set(0, gy, zc);
    scene.add(gm);
  }
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  if (s === 0) {
    const n = 70, bm = new THREE.InstancedMesh(box, mat(0xffffff, { map: windowsTex }), n);
    const pal = ['#ff8fab', '#ffd166', '#4aa3ff', '#a78bfa', '#5fe0b0', '#ffffff', '#ff9f43'];
    for (let i = 0; i < n; i++) {
      const side = i & 1 ? 1 : -1, x = side * (HALFW + 8 + deco() * 50), z = z1 + deco() * len;
      const w = 5 + deco() * 7, h = 12 + deco() * 38;
      m4.makeScale(w, h, w).setPosition(x, gy, z); bm.setMatrixAt(i, m4); bm.setColorAt(i, col.set(pal[i % pal.length]));
    }
    scene.add(bm);
    // blocky trees
    const n2 = 50, trunk = new THREE.InstancedMesh(box, mat(0x8a5a35), n2), leaf = new THREE.InstancedMesh(box, mat(0x3fbf5f, { map: studTex }), n2);
    for (let i = 0; i < n2; i++) {
      const side = i & 1 ? 1 : -1, x = side * (HALFW + 4 + deco() * 30), z = z1 + deco() * len, s2 = 2 + deco() * 2;
      m4.makeScale(0.8 * s2 / 2, 3 * s2, 0.8 * s2 / 2).setPosition(x, gy, z); trunk.setMatrixAt(i, m4);
      m4.makeScale(2.6 * s2, 2.2 * s2, 2.6 * s2).setPosition(x, gy + 2.6 * s2, z); leaf.setMatrixAt(i, m4);
    }
    scene.add(trunk, leaf);
  } else if (s === 1 || s === 2) {
    const n = s === 1 ? 90 : 30;
    const cone = new THREE.ConeGeometry(1, 1, 4).translate(0, 0.5, 0).rotateY(Math.PI / 4);
    const pines = new THREE.InstancedMesh(cone, mat(0xffffff), n * 2);
    for (let i = 0; i < n; i++) {
      const side = i & 1 ? 1 : -1, k = 2 + deco() * 3, x = side * (HALFW + 4 + 2.2 * k + deco() * 40), z = z1 + 30 + deco() * (len - 60);
      m4.makeScale(2.2 * k, 3.6 * k, 2.2 * k).setPosition(x, gy, z); pines.setMatrixAt(i * 2, m4); pines.setColorAt(i * 2, col.set('#2e8b57'));
      m4.makeScale(1.4 * k, 2.4 * k, 1.4 * k).setPosition(x, gy + 2.6 * k, z); pines.setMatrixAt(i * 2 + 1, m4); pines.setColorAt(i * 2 + 1, col.set(s === 1 ? '#ffffff' : '#3a9d6a'));
    }
    scene.add(pines);
    const nm = s === 1 ? 10 : 24;
    const mts = new THREE.InstancedMesh(cone, mat(0xffffff, { flatShading: true }), nm * 2);
    for (let i = 0; i < nm; i++) {
      const side = i & 1 ? 1 : -1, k = 30 + deco() * 40, x = side * (HALFW + 40 + k + deco() * 50), z = z1 + deco() * len;
      m4.makeScale(k, k * 1.1, k).setPosition(x, gy, z); mts.setMatrixAt(i * 2, m4); mts.setColorAt(i * 2, col.set(s === 1 ? '#9fb8d8' : '#8f7f75'));
      m4.makeScale(k * 0.36, k * 0.4, k * 0.36).setPosition(x, gy + k * 0.705, z); mts.setMatrixAt(i * 2 + 1, m4); mts.setColorAt(i * 2 + 1, col.set('#ffffff'));
    }
    scene.add(mts);
  } else {
    // Moon: floating rocks, the Earth and stars
    const rock = new THREE.IcosahedronGeometry(1, 0);
    const n = 40, rocks = new THREE.InstancedMesh(rock, mat(0xa9aabb, { flatShading: true }), n);
    for (let i = 0; i < n; i++) {
      const side = i & 1 ? 1 : -1, x = side * (HALFW + 6 + deco() * 50), z = z1 + deco() * len, k = 1 + deco() * 5;
      m4.makeScale(k, k * 0.8, k).setPosition(x, rowBase[stageStart[s]] - 10 + deco() * 30, z); rocks.setMatrixAt(i, m4);
    }
    scene.add(rocks);
  }
  // clouds as flat white blocks
  if (s < 3) {
    const n = 26, cl = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.25 }), n * 3);
    for (let i = 0; i < n; i++) {
      const x = (deco() - 0.5) * 220, z = z1 + deco() * len, y = rowBase[stageStart[s]] + 16 + deco() * 16;
      for (let k = 0; k < 3; k++) {
        m4.makeScale(6 + deco() * 6, 1.4 + deco(), 4 + deco() * 4).setPosition(x + (k - 1) * 4, y + (k === 1 ? 0.6 : 0), z + (deco() - 0.5) * 3);
        cl.setMatrixAt(i * 3 + k, m4);
      }
    }
    scene.add(cl);
  }
}
// Stars and the Earth (seen from the moon stage)
const stars = (() => {
  const n = 600, pos = new Float32Array(n * 3);
  const zc = rowZ((stageStart[3] + stageEnd[3]) / 2);
  for (let i = 0; i < n; i++) {
    const a = deco() * 6.28, b = deco() * 1.4 - 0.2, r = 260;
    pos[i * 3] = Math.cos(a) * Math.cos(b) * r; pos[i * 3 + 1] = Math.sin(b) * r + 20; pos[i * 3 + 2] = zc + Math.sin(a) * Math.cos(b) * r;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, map: dotTex, transparent: true, depthWrite: false, fog: false }));
  p.frustumCulled = false; p.material.opacity = 0;
  scene.add(p);
  return p;
})();
const earth = (() => {
  const t = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#2f86ee'; g.fillRect(0, 0, w, h);
    const r = rng(5);
    for (let i = 0; i < 18; i++) { g.fillStyle = r() < 0.6 ? '#3fbf5f' : '#e8d39a'; g.beginPath(); g.ellipse(r() * w, 20 + r() * (h - 40), 10 + r() * 30, 6 + r() * 16, r() * 3, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.7)';
    for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(r() * w, r() * h, 12 + r() * 30, 3 + r() * 5, 0, 0, 7); g.fill(); }
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(14, 32, 20), new THREE.MeshBasicMaterial({ map: t, fog: false }));
  m.position.set(-70, rowBase[stageStart[3]] + 45, rowZ(stageEnd[3]) - 80);
  m.visible = false;
  scene.add(m);
  return m;
})();
// Snowfall in the snow stage
const snowN = 500, snowPos = new Float32Array(snowN * 3);
for (let i = 0; i < snowN; i++) { snowPos[i * 3] = (Math.random() - 0.5) * 50; snowPos[i * 3 + 1] = Math.random() * 30; snowPos[i * 3 + 2] = (Math.random() - 0.5) * 50; }
const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.22, map: dotTex, transparent: true, depthWrite: false }));
snow.frustumCulled = false; snow.material.opacity = 0;
scene.add(snow);

/* ------------------------------------------------------------------ */
/* Save data                                                            */
/* ------------------------------------------------------------------ */
const SAVE_KEY = 'mg-obby';
const save = Object.assign({
  speed: 0, level: 1, lvSteps: 0, trophies: 0, maxStage: 0, cp: 0, claimed: [false, false, false, false],
  skin: 0, trail: 0, pet: 0, cap: 0, sound: true, music: true, ms: 0, best: 0
}, (() => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch (e) { return {}; } })());
if (!cpRows.includes(save.cp)) save.cp = cpRows[0];
let saveTimer = 0;
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

const needFor = (l) => Math.round(10 + 5 * (l - 1) + 0.5 * (l - 1) * (l - 1));
const stepValue = (l) => 1 + Math.floor((l - 1) / 2);
const MAX_RUN = 26, BASE_RUN = 7;
const maxRun = () => Math.min(MAX_RUN, BASE_RUN + Math.sqrt(save.speed) * 0.32);
const runSpeed = () => { const m = maxRun(); return save.cap > 0 ? Math.min(m, save.cap) : m; };

/* Cosmetics, unlocked by trophies */
const SKINS = [
  { id: 'classic', name: 'Classic', need: 0, color: 0xffffff, emoji: '🤍' },
  { id: 'ice', name: 'Ice', need: 1, color: 0xb9e4ff, emoji: '🧊' },
  { id: 'mint', name: 'Mint', need: 3, color: 0xa8f0c0, emoji: '🌿' },
  { id: 'pink', name: 'Bubblegum', need: 5, color: 0xffb3d4, emoji: '🍬' },
  { id: 'gold', name: 'Gold', need: 8, color: 0xffd36b, emoji: '🥇', glow: 0x6b4a00 },
  { id: 'night', name: 'Night', need: 12, color: 0x8189b0, emoji: '🌙' },
  { id: 'neon', name: 'Neon Sui', need: 18, color: 0x7fd7ff, emoji: '💧', glow: 0x0a5aa0 }
];
const TRAILS = [
  { id: 'none', name: 'None', need: 0, emoji: '➖' },
  { id: 'snow', name: 'Snow', need: 0, colors: [0xffffff], emoji: '❄️' },
  { id: 'candle', name: 'Green Candle', need: 2, colors: [0x2fd67b, 0x9cf2b5], emoji: '📈' },
  { id: 'sui', name: 'Sui Blue', need: 4, colors: [0x4aa3ff, 0x9fd8ff], emoji: '💧' },
  { id: 'fire', name: 'Fire', need: 7, colors: [0xff4d1a, 0xffb020, 0xffe14d], emoji: '🔥' },
  { id: 'rainbow', name: 'Rainbow', need: 10, rainbow: true, emoji: '🌈' }
];
const PETS = [
  { id: 'none', name: 'No pet', need: 0, mult: 1, emoji: '➖' },
  { id: 'drop', name: 'Sui Drop', need: 3, mult: 1.25, emoji: '💧' },
  { id: 'cub', name: 'Bear Cub', need: 7, mult: 1.5, emoji: '🐻' },
  { id: 'coin', name: 'Gold Coin', need: 12, mult: 2, emoji: '🪙' },
  { id: 'mini', name: 'Mini Lofi', need: 20, mult: 3, emoji: '🐾' }
];
for (const k of ['skin', 'trail', 'pet']) save[k] = Math.max(0, Math.min(save[k] | 0, { skin: SKINS, trail: TRAILS, pet: PETS }[k].length - 1));

/* ------------------------------------------------------------------ */
/* Sound and music (generated)                                          */
/* ------------------------------------------------------------------ */
let ac = null, master = null, musicBus = null;
function audio() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC(); master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
    musicBus = ac.createGain(); musicBus.gain.value = save.music ? 0.45 : 0; musicBus.connect(master);
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function tone(freq, dur, type, vol, slideTo, delay, bus) {
  const a = audio(); if (!a) return;
  if (!bus && !save.sound) return;
  const t0 = a.currentTime + (delay || 0);
  const o = a.createOscillator(), g = a.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(vol || 0.15, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(bus || master); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(dur, vol, freq, delay, bus) {
  const a = audio(); if (!a) return;
  if (!bus && !save.sound) return;
  const len = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter();
  f.type = freq > 3000 ? 'highpass' : 'lowpass'; f.frequency.value = freq || 900;
  s.buffer = buf; g.gain.value = vol || 0.3; s.connect(f); f.connect(g); g.connect(bus || master); s.start(a.currentTime + (delay || 0));
}
const sfx = {
  jump: () => tone(380, 0.16, 'square', 0.06, 760),
  land: () => noise(0.06, 0.08, 500),
  step: () => tone(900, 0.04, 'sine', 0.025),
  level: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'square', 0.07, null, i * 0.07)); },
  trophy: () => { [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, null, i * 0.09)); },
  cp: () => { tone(660, 0.12, 'triangle', 0.1); tone(990, 0.2, 'triangle', 0.1, null, 0.1); },
  die: () => { tone(400, 0.5, 'sawtooth', 0.09, 60); noise(0.35, 0.18, 700); },
  click: () => tone(700, 0.05, 'square', 0.05),
  portal: () => tone(300, 0.7, 'sine', 0.15, 1400)
};
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const TRACKS = [
  { bpm: 124, chords: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]] },
  { bpm: 116, chords: [[62, 66, 69], [57, 61, 64], [59, 62, 66], [55, 59, 62]] },
  { bpm: 132, chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]] },
  { bpm: 84, chords: [[53, 57, 60, 64], [55, 59, 62, 66], [52, 55, 59, 62], [57, 60, 64, 67]] }
];
let musicStep = 0, musicNext = 0, musicTrack = 0, musicTimer = 0;
function startMusic() {
  if (musicTimer || !audio()) return;
  musicNext = ac.currentTime + 0.1;
  musicTimer = setInterval(() => {
    if (!ac || document.hidden) return;
    while (musicNext < ac.currentTime + 0.25) {
      const tr = TRACKS[musicTrack], spb = 60 / tr.bpm / 2, step = musicStep % 64, bar = Math.floor(step / 16) % 4;
      const ch = tr.chords[bar], d = musicNext - ac.currentTime;
      if (musicTrack === 3) {
        if (step % 8 === 0) ch.forEach((n) => tone(mtof(n), spb * 7, 'sine', 0.05, null, d, musicBus));
        if (step % 4 === 2) tone(mtof(ch[(step / 4 | 0) % ch.length] + 12), spb * 3, 'triangle', 0.035, null, d, musicBus);
      } else {
        if (step % 4 === 0) tone(mtof(ch[0] - 24), spb * 1.8, 'triangle', 0.16, null, d, musicBus);
        if (step % 4 === 2) tone(mtof(ch[0] - 12), spb * 1.2, 'triangle', 0.1, null, d, musicBus);
        const arp = [0, 1, 2, 1, 0, 2, 1, 2][step % 8];
        tone(mtof(ch[arp] + 12), spb * 0.9, 'square', 0.028, null, d, musicBus);
        if (step % 2 === 1) noise(0.04, 0.05, 6000, d, musicBus);
        if (step % 8 === 4) noise(0.12, 0.12, 1800, d, musicBus);
        if (step % 16 === 0) tone(110, 0.18, 'sine', 0.22, 45, d, musicBus);
      }
      musicStep++; musicNext += spb;
    }
  }, 60);
}
function setMusicOn(on) { save.music = on; persist(); if (musicBus) musicBus.gain.setTargetAtTime(on ? 0.45 : 0, ac.currentTime, 0.1); }

/* ------------------------------------------------------------------ */
/* Player                                                                */
/* ------------------------------------------------------------------ */
const LOFI_H = 1.75, PR = 0.36, STEP_UP = 0.62;
const rig = new THREE.Group();
const body = new THREE.Group();
rig.add(body);
scene.add(rig);
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: dotTex, color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
scene.add(shadow);
let lofi = null;
const p = {
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: false, coyote: 0, buffer: 0, face: Math.PI, faceTarget: Math.PI,
  stepAcc: 0, gained: 0, popT: 0, runPh: 0, onMover: null, dead: 0, lastRow: 0, airT: 0
};
// placeholder until the model loads
const placeholder = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.6, 0.6).translate(0, 0.8, 0), mat(0xffffff));
body.add(placeholder);
loadLofi3D(THREE, LOFI_H).then((l) => {
  lofi = l;
  l.material.emissiveMap = l.material.map; l.material.emissive = new THREE.Color(0xffffff); l.material.emissiveIntensity = 0.28;
  l.material.needsUpdate = true;
  body.remove(placeholder);
  body.add(l.mesh);
  applySkin();
  if (save.pet === 4) setPet(4);
}).catch(() => {});

function applySkin() {
  const s = SKINS[save.skin];
  if (!lofi) { placeholder.material.color.setHex(s.color); return; }
  lofi.material.color.setHex(s.color);
  lofi.material.emissive.setHex(s.glow ? 0xffffff : 0xffffff);
  lofi.material.emissiveIntensity = s.glow ? 0.5 : 0.28;
}

/* Pets */
let pet = null;
function makePet(i) {
  const g = new THREE.Group();
  if (i === 1) {
    const m = mat(0x4aa3ff, { roughness: 0.2, emissive: 0x0b3a7a, emissiveIntensity: 0.4 });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 14), m);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.45, 20).translate(0, 0.38, 0), m);
    g.add(b, tip);
  } else if (i === 2) {
    const fur = mat(0x8a5a35), light = mat(0xd9a877), dark = mat(0x1b1f2e);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.5), fur);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.14), light); snout.position.set(0, -0.08, 0.3);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.05), dark); nose.position.set(0, -0.02, 0.38);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.1), fur); ear.position.set(s * 0.22, 0.3, 0);
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.03), dark); eye.position.set(s * 0.13, 0.07, 0.26);
      g.add(ear, eye);
    }
    const bod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.4), fur); bod.position.y = -0.42;
    g.add(head, snout, nose, bod);
  } else if (i === 3) {
    const t = new THREE.TextureLoader().load('/games/moon/assets/coin.webp'); t.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.MeshStandardMaterial({ map: t, metalness: 0.3, roughness: 0.4, emissive: 0x553300, emissiveIntensity: 0.4 });
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.09, 28).rotateX(Math.PI / 2), [goldMat, face, face]);
    g.add(c);
  } else if (i === 4 && lofi) {
    const m = lofi.mesh.clone(); m.scale.setScalar(0.42 * LOFI_H); m.position.y = -0.35;
    g.add(m);
  }
  return g;
}
function setPet(i) {
  save.pet = i;
  if (pet) { scene.remove(pet); pet = null; }
  if (i > 0) { pet = makePet(i); pet.position.set(p.x + 1, p.y + 1.5, p.z + 1); scene.add(pet); }
}

/* Trail particles */
const TRAIL_N = 220;
const trailPos = new Float32Array(TRAIL_N * 3), trailCol = new Float32Array(TRAIL_N * 3), trailLife = new Float32Array(TRAIL_N);
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
const trail = new THREE.Points(trailGeo, new THREE.PointsMaterial({ size: 0.45, map: dotTex, transparent: true, depthWrite: false, vertexColors: true }));
trail.frustumCulled = false;
scene.add(trail);
let trailI = 0, trailT = 0, hue = 0;
const tmpCol = new THREE.Color();
function emitTrail(dt, moving) {
  const tr = TRAILS[save.trail];
  for (let i = 0; i < TRAIL_N; i++) {
    if (trailLife[i] <= 0) { trailPos[i * 3 + 1] = -9999; continue; }
    trailLife[i] -= dt;
    trailPos[i * 3 + 1] += dt * 0.6;
    const k = Math.max(0, trailLife[i] / 0.8);
    trailCol[i * 3] *= 0.985; trailCol[i * 3 + 1] *= 0.985; trailCol[i * 3 + 2] *= 0.985;
    if (k <= 0) trailPos[i * 3 + 1] = -9999;
  }
  trailT -= dt;
  if (tr.id !== 'none' && moving && trailT <= 0) {
    trailT = 0.018;
    const i = trailI++ % TRAIL_N;
    trailLife[i] = 0.8;
    trailPos[i * 3] = p.x + (Math.random() - 0.5) * 0.4; trailPos[i * 3 + 1] = p.y + 0.25 + Math.random() * 0.3; trailPos[i * 3 + 2] = p.z + (Math.random() - 0.5) * 0.4;
    if (tr.rainbow) { hue = (hue + 0.02) % 1; tmpCol.setHSL(hue, 1, 0.6); } else tmpCol.setHex(tr.colors[(Math.random() * tr.colors.length) | 0]);
    trailCol[i * 3] = tmpCol.r; trailCol[i * 3 + 1] = tmpCol.g; trailCol[i * 3 + 2] = tmpCol.b;
  }
  trailGeo.attributes.position.needsUpdate = true;
  trailGeo.attributes.color.needsUpdate = true;
}

/* "+N" pops above Lofi */
const popTexCache = new Map();
function popTex(txt, color) {
  const key = txt + color;
  if (!popTexCache.has(key)) popTexCache.set(key, canvasTex(256, 128, (g, w, h) => {
    g.font = '900 84px Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 14; g.strokeStyle = '#1b1f2e'; g.strokeText(txt, w / 2, h / 2); g.fillStyle = color; g.fillText(txt, w / 2, h / 2);
  }));
  return popTexCache.get(key);
}
const pops = [];
for (let i = 0; i < 10; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
  s.visible = false; s.renderOrder = 10; s.scale.set(1.4, 0.7, 1);
  scene.add(s); pops.push({ s, life: 0 });
}
let popI = 0;
function pop(txt, color) {
  const o = pops[popI++ % pops.length];
  o.s.material.map = popTex(txt, color || '#c9f27a'); o.s.material.needsUpdate = true;
  o.ox = (Math.random() - 0.5) * 0.8; o.oy = LOFI_H + 0.4;
  o.life = 1; o.s.visible = true;
}
function updatePops(dt) {
  for (const o of pops) {
    if (o.life <= 0) continue;
    o.life -= dt * 1.2;
    o.oy += dt * 1.6;
    o.s.position.set(p.x + o.ox, p.y + o.oy, p.z);
    o.s.material.opacity = Math.min(1, o.life * 2);
    if (o.life <= 0) o.s.visible = false;
  }
}

/* ------------------------------------------------------------------ */
/* Collision against the block grid                                    */
/* ------------------------------------------------------------------ */
let hitType = TY.VOID, hitMover = null;
function topAt(x, z, r) {
  let best = -Infinity; hitType = TY.VOID; hitMover = null;
  const c0 = colOf(x - r), c1 = colOf(x + r), r0 = rowOf(z + r), r1 = rowOf(z - r);
  for (let rr = r0; rr <= r1; rr++) {
    if (rr < 0 || rr >= NR) continue;
    for (let c = c0; c <= c1; c++) {
      if (c < 0 || c >= COLS) continue;
      const i = rr * COLS + c, t = cellT[i];
      if (t === TY.VOID) continue;
      const h = cellH[i];
      if (h > best + 0.01 || (Math.abs(h - best) <= 0.01 && hitType === TY.LAVA)) { best = h; hitType = t; }
    }
  }
  for (const mv of movers) {
    if (Math.abs(z - mv.z) < mv.d / 2 + r && Math.abs(x - mv.x) < mv.w / 2 + r && mv.top > best) { best = mv.top; hitType = TY.SOLID; hitMover = mv; }
  }
  return best;
}
function cellUnder(x, z) {
  const r = rowOf(z), c = colOf(x);
  if (r < 0 || r >= NR || c < 0 || c >= COLS) return TY.VOID;
  return cellT[r * COLS + c];
}

/* ------------------------------------------------------------------ */
/* Game state                                                            */
/* ------------------------------------------------------------------ */
var stReady = true;
const st = { mode: 'menu', t: 0, stage: 0, camYaw: 0, camPitch: 0.42, camDist: 8.5, dragT: 0, flash: 0, introT: 0 };
const keys = { f: 0, b: 0, l: 0, r: 0, jump: false, rl: 0, rr: 0 };
const joy = { x: 0, y: 0, id: null };

function spawnAt(row) {
  p.x = 0; p.z = rowZ(row); p.y = cellH[row * COLS + 4] + 0.01;
  p.vx = p.vy = p.vz = 0; p.onGround = true; p.face = p.faceTarget = Math.PI; p.dead = 0;
  st.camYaw = 0;
  updateRig(0);
}
function die(kind) {
  if (p.dead > 0) return;
  p.dead = 0.9;
  sfx.die();
  banner(kind === 'lava' ? T('obby.liquidated', 'LIQUIDATED! 🔥') : T('obby.fell', 'WIPED OUT! 💨'), kind === 'lava' ? '#ff9f43' : '#ffffff');
  if (navigator.vibrate) try { navigator.vibrate(60); } catch (e) {}
}
function stageOfRow(r) { return rowStage[clamp(r, 0, NR - 1)]; }

function addSteps(n) {
  const mult = PETS[save.pet].mult;
  let gain = 0;
  for (let i = 0; i < n; i++) {
    const v = stepValue(save.level) * mult * stepMult;
    gain += v;
    save.lvSteps += stepMult;
    if (save.lvSteps >= needFor(save.level)) {
      save.lvSteps -= needFor(save.level);
      save.level++;
      sfx.level();
      levelUp();
    }
  }
  gain = Math.round(gain);
  save.speed = Math.min(10000000, save.speed + gain);
  p.gained += gain;
}
let stepMult = 1;

function claimTrophy(s) {
  if (save.claimed[s]) return;
  save.claimed[s] = true;
  save.trophies += s + 1;
  save.maxStage = Math.max(save.maxStage, Math.min(3, s + 1));
  sfx.trophy();
  banner(T('obby.trophy', 'TROPHY! 🏆') + ' +' + (s + 1), '#ffd166');
  burst(0xffd166);
  persist();
  submit(false);
  refreshHud(true);
}
function burst(color) {
  for (let i = 0; i < 40; i++) {
    const k = trailI++ % TRAIL_N;
    trailLife[k] = 0.8;
    trailPos[k * 3] = p.x + (Math.random() - 0.5) * 3; trailPos[k * 3 + 1] = p.y + Math.random() * 3; trailPos[k * 3 + 2] = p.z + (Math.random() - 0.5) * 3;
    tmpCol.setHex(color).offsetHSL(Math.random() * 0.2 - 0.1, 0, 0);
    trailCol[k * 3] = tmpCol.r; trailCol[k * 3 + 1] = tmpCol.g; trailCol[k * 3 + 2] = tmpCol.b;
  }
}
function teleport(stageIdx) {
  save.claimed = save.claimed.map((v, i) => (i >= stageIdx ? false : v));
  if (stageIdx === 0) save.claimed = [false, false, false, false];
  const r = cpRows.find((cr) => cr >= stageStart[stageIdx]);
  save.cp = r;
  persist();
  spawnAt(r);
  sfx.portal();
  banner('STAGE 0' + (stageIdx + 1), '#ffffff');
}

/* ------------------------------------------------------------------ */
/* Update                                                                */
/* ------------------------------------------------------------------ */
const tmpV = new THREE.Vector3();
function physics(dt) {
  const s = STAGES[stageOfRow(rowOf(p.z))];
  const grav = s.grav, jumpV = s.jump;
  // input relative to the camera
  let ix = (keys.r - keys.l) + joy.x, iz = (keys.b - keys.f) + joy.y;
  const il = Math.hypot(ix, iz);
  if (il > 1) { ix /= il; iz /= il; }
  const yaw = st.camYaw, sy = Math.sin(yaw), cy = Math.cos(yaw);
  const wx = ix * cy + iz * sy, wz = -ix * sy + iz * cy;
  const spd = runSpeed();
  const under = p.onGround ? cellUnder(p.x, p.z) : TY.VOID;
  const ice = under === TY.ICE;
  let tx = wx * spd, tz = wz * spd;
  if (ice) tz -= 5;
  const k = p.onGround ? (ice ? 3 : 16) : 7;
  p.vx += (tx - p.vx) * Math.min(1, k * dt);
  p.vz += (tz - p.vz) * Math.min(1, k * dt);
  if (Math.hypot(wx, wz) > 0.1) p.faceTarget = Math.atan2(wx, wz);

  // jump
  p.coyote = p.onGround ? 0.1 : p.coyote - dt;
  p.buffer -= dt;
  if (p.buffer > 0 && p.coyote > 0) {
    p.vy = jumpV; p.onGround = false; p.coyote = 0; p.buffer = 0; sfx.jump();
  }
  if (!keys.jump && p.vy > 0 && !p.onGround) p.vy -= grav * dt * 0.9; // short hop when released

  // carry on moving platforms
  if (p.onGround && p.onMover) p.x += p.onMover.dx;

  // horizontal with step up
  const lim = HALFW - PR;
  let nx = clamp(p.x + p.vx * dt, -lim, lim);
  if (topAt(nx, p.z, PR) > p.y + STEP_UP) { nx = p.x; p.vx = 0; }
  p.x = nx;
  let nz = p.z + p.vz * dt;
  if (topAt(p.x, nz, PR) > p.y + STEP_UP) { nz = p.z; p.vz = 0; }
  const moved = Math.hypot(nz - p.z, 0) ;
  p.z = nz;

  // vertical
  p.vy -= grav * dt;
  p.y += p.vy * dt;
  const top = topAt(p.x, p.z, PR);
  const wasGround = p.onGround;
  if (p.y <= top && (p.vy <= 0 || top - p.y < STEP_UP + 0.05)) {
    p.y = top; if (!wasGround && p.airT > 0.25) sfx.land();
    p.vy = 0; p.onGround = true; p.airT = 0;
    p.onMover = hitMover;
    if (hitType === TY.LAVA) die('lava');
  } else {
    p.onGround = false; p.onMover = null; p.airT += dt;
  }
  if (p.onGround && p.y > top + 0.05) p.onGround = false;
  return moved;
}

function update(dt) {
  st.t += dt;
  updateMovers(st.t, dt);
  lavaTex.offset.set(st.t * 0.05, st.t * 0.08);

  if (st.mode === 'playing') {
    if (p.dead > 0) {
      p.dead -= dt;
      body.scale.setScalar(Math.max(0.01, p.dead / 0.9));
      if (p.dead <= 0) { body.scale.setScalar(1); spawnAt(save.cp); }
    } else {
      const ox = p.x, oz = p.z;
      const n = Math.ceil(dt / (1 / 120));
      for (let i = 0; i < n; i++) { physics(dt / n); if (p.dead > 0) break; }
      // steps from ground travel
      const d = Math.hypot(p.x - ox, p.z - oz);
      if (p.onGround && d > 0.0001) {
        const u = cellUnder(p.x, p.z);
        stepMult = (MULT[u] || 1);
        p.stepAcc += d;
        const steps = Math.floor(p.stepAcc);
        if (steps > 0) { p.stepAcc -= steps; addSteps(steps); }
      }
      p.popT -= dt;
      if (p.popT <= 0 && p.gained > 0) {
        pop('+' + p.gained, stepMult >= 10 ? '#ffd166' : stepMult >= 5 ? '#8fd0ff' : '#c9f27a');
        p.gained = 0; p.popT = 0.28;
        sfx.step();
      }
      // falls
      const r = rowOf(p.z);
      if (p.y < rowBase[clamp(r, 0, NR - 1)] - 9) die('fall');
      // checkpoints, trophies, portal
      const cu = p.onGround ? cellUnder(p.x, p.z) : TY.VOID;
      if (cu === TY.CP && r > save.cp) {
        save.cp = r; sfx.cp(); banner(T('obby.checkpoint', 'CHECKPOINT ✅'), '#c9f27a'); persist();
      }
      if (cu === TY.TROPHY) claimTrophy(stageOfRow(r));
      if (cu === TY.PORTAL) { teleport(0); banner(T('obby.again', 'AGAIN! Trophies are back 🏆'), '#d6a2ff'); }
      const s = stageOfRow(r);
      if (s !== st.stage) {
        st.stage = s; musicTrack = s; refreshHud(true);
        if (s > save.maxStage) { save.maxStage = s; persist(); }
      }
      save.ms += dt * 1000;
    }
    // camera keys
    st.camYaw += (keys.rr - keys.rl) * dt * 2.4;
  } else if (st.mode === 'menu') {
    st.camYaw += dt * 0.15;
  }
  updateRig(dt);
  updateSky(dt);
  updatePets(dt);
  emitTrail(dt, st.mode === 'playing' && Math.hypot(p.vx, p.vz) > 1 && p.dead <= 0);
  updatePops(dt);
  updateCamera(dt);
  for (const t of trophies) t.group.rotation.y += dt * 1.2;
  for (const f of flags) {
    const on = f.row <= save.cp;
    f.flag.material.color.setHex(on ? 0x2fd67b : 0xff4d6d);
    f.flag.rotation.y = Math.sin(st.t * 3 + f.row) * 0.25;
  }
  saveTimer += dt;
  if (saveTimer > 2) { saveTimer = 0; persist(); refreshHud(false); }
  else refreshHud(false);
}

function updateRig(dt) {
  rig.position.set(p.x, p.y, p.z);
  let dA = p.faceTarget - p.face;
  dA = Math.atan2(Math.sin(dA), Math.cos(dA));
  p.face += dA * Math.min(1, dt * 14);
  body.rotation.y = p.face;
  const hs = Math.hypot(p.vx, p.vz);
  const sh = topAt(p.x, p.z, 0.1);
  if (sh > -Infinity) {
    shadow.visible = true;
    shadow.position.set(p.x, sh + 0.02, p.z);
    const k = clamp(1 - (p.y - sh) / 8, 0.3, 1);
    shadow.scale.setScalar(1.2 * k); shadow.material.opacity = 0.35 * k;
  } else shadow.visible = false;
  if (!lofi) return;
  const ps = lofi.pose;
  if (!p.onGround) {
    ps.legL = 0.55; ps.legR = -0.35; ps.armL = -0.5; ps.armR = 0.35; ps.armOutL = ps.armOutR = 0.45; ps.crouch = 0; ps.legOut = 0.08;
    body.rotation.x = 0;
    lofi.apply(Math.min(1, dt * 12));
  } else if (hs > 0.5) {
    p.runPh += dt * (5 + hs * 0.55);
    const a = Math.min(0.95, 0.45 + hs * 0.03), sw = Math.sin(p.runPh);
    ps.legL = sw * a; ps.legR = -sw * a; ps.armL = -sw * a * 0.6; ps.armR = sw * a * 0.6;
    ps.armOutL = ps.armOutR = 0.18; ps.crouch = 0.08; ps.legOut = 0.05;
    body.position.y = Math.abs(Math.cos(p.runPh)) * 0.08;
    body.rotation.x = Math.min(0.22, hs * 0.008);
    lofi.apply(Math.min(1, dt * 18));
  } else {
    const b = Math.sin(st.t * 2.2);
    ps.legL = ps.legR = 0; ps.armL = b * 0.05; ps.armR = -b * 0.05; ps.armOutL = ps.armOutR = 0.12 + b * 0.03; ps.crouch = 0.03 + b * 0.02; ps.legOut = 0.04;
    body.position.y = 0; body.rotation.x = 0;
    lofi.apply(Math.min(1, dt * 8));
  }
}

function updatePets(dt) {
  if (!pet) return;
  const bx = p.x - Math.sin(p.face) * 1.2 + Math.cos(p.face) * 0.9, bz = p.z - Math.cos(p.face) * 1.2 - Math.sin(p.face) * 0.9;
  const k = Math.min(1, dt * 6);
  pet.position.x += (bx - pet.position.x) * k;
  pet.position.z += (bz - pet.position.z) * k;
  pet.position.y += (p.y + 1.3 + Math.sin(st.t * 3) * 0.15 - pet.position.y) * k;
  if (save.pet === 3) pet.rotation.y += dt * 3; else pet.rotation.y = p.face;
}

const skyCol = new THREE.Color(), fogCol = new THREE.Color();
function updateSky(dt) {
  const r = rowOf(p.z), s = stageOfRow(r);
  // blend into the next stage near the stage edges
  let k = 0, s2 = s;
  if (s < 3) { const e = stageEnd[s]; k = clamp(1 - (e - r) / 10, 0, 1); s2 = s + 1; }
  skyCol.setHex(STAGES[s].sky).lerp(tmpCol.setHex(STAGES[s2].sky), k);
  fogCol.setHex(STAGES[s].fog).lerp(tmpCol.setHex(STAGES[s2].fog), k);
  scene.background.lerp(skyCol, Math.min(1, dt * 3 + (st.introT < 0.1 ? 1 : 0)));
  scene.fog.color.lerp(fogCol, Math.min(1, dt * 3 + (st.introT < 0.1 ? 1 : 0)));
  st.introT += dt;
  const moon = s === 3 ? 1 : s === 2 ? k : 0;
  stars.material.opacity = moon;
  earth.visible = moon > 0.05;
  hemi.intensity = lerp(1.55, 1.1, moon);
  scene.fog.far = lerp(190, 320, moon);
  const sn = s === 1 ? 1 : 0;
  snow.material.opacity += (sn - snow.material.opacity) * Math.min(1, dt * 2);
  if (snow.material.opacity > 0.01) {
    const a = snowGeo.attributes.position.array;
    for (let i = 0; i < snowN; i++) {
      a[i * 3 + 1] -= dt * 2.2;
      if (a[i * 3 + 1] < -5) a[i * 3 + 1] += 30;
    }
    snowGeo.attributes.position.needsUpdate = true;
    snow.position.set(p.x, p.y - 4, p.z);
  }
}

function updateCamera(dt) {
  const target = tmpV.set(p.x, p.y + 1.6, p.z);
  const cp = Math.cos(st.camPitch), d = st.camDist;
  const want = new THREE.Vector3(target.x + Math.sin(st.camYaw) * cp * d, target.y + Math.sin(st.camPitch) * d, target.z + Math.cos(st.camYaw) * cp * d);
  if (st.mode === 'menu') { camera.position.copy(want); }
  else camera.position.lerp(want, Math.min(1, dt * 12));
  camera.lookAt(target);
  sun.position.set(p.x - 8, p.y + 20, p.z + 6);
  sun.target.position.set(p.x, p.y, p.z);
  sun.target.updateMatrixWorld();
}

/* ------------------------------------------------------------------ */
/* HUD                                                                   */
/* ------------------------------------------------------------------ */
const ui = {
  hud: $('hud'), start: $('screen-start'), panel: $('screen-panel'), rotate: $('screen-rotate'),
  trophies: $('hud-trophies'), stage: $('hud-stage'), stagebar: $('stagebar'), you: $('stagebar-you'),
  cap: $('hud-cap'), max: $('hud-max'), speed: $('hud-speed'), level: $('hud-level'), steps: $('hud-steps'), fill: $('hud-levelfill'),
  banner: $('banner'), levelup: $('levelup'), joy: $('joy'), knob: $('joy-knob'), jumpBtn: $('jump-btn')
};
STAGES.forEach((s, i) => {
  const seg = document.createElement('i');
  seg.style.background = s.accent;
  seg.style.flex = String(stageEnd[i] - stageStart[i] + 1);
  ui.stagebar.appendChild(seg);
});
const fmt = (n) => n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : String(Math.floor(n));
let lastHud = '';
function refreshHud(force) {
  const key = [save.speed, save.level, Math.floor(save.lvSteps), save.trophies, save.cap, st.stage, Math.floor(-p.z)].join('|');
  if (!force && key === lastHud) return;
  lastHud = key;
  ui.trophies.textContent = save.trophies;
  ui.speed.textContent = fmt(save.speed);
  ui.level.textContent = save.level;
  const need = needFor(save.level);
  ui.steps.textContent = Math.floor(save.lvSteps) + '/' + need;
  ui.fill.style.width = (100 * save.lvSteps / need).toFixed(1) + '%';
  ui.max.textContent = maxRun().toFixed(1);
  ui.cap.textContent = runSpeed().toFixed(1);
  ui.stage.textContent = 'STAGE 0' + (st.stage + 1) + ' · ' + T(STAGES[st.stage].key, STAGES[st.stage].name);
  const prog = clamp(rowOf(p.z) / (NR - 1), 0, 1);
  ui.you.style.left = (prog * 100).toFixed(2) + '%';
  [...ui.stagebar.children].forEach((e, i) => e.classList.toggle('done', save.claimed[i] || i < st.stage));
  $('start-speed').textContent = fmt(save.speed);
  $('start-trophies').textContent = save.trophies;
  $('start-level').textContent = save.level;
}
let bannerT = 0;
function banner(txt, color) {
  ui.banner.textContent = txt; ui.banner.style.color = color || '#fff';
  ui.banner.classList.remove('show'); void ui.banner.offsetWidth; ui.banner.classList.add('show');
}
function levelUp() {
  ui.levelup.textContent = T('obby.levelUp', 'LEVEL UP!') + ' ' + save.level + ' · +' + stepValue(save.level) + '/' + T('obby.step', 'step');
  ui.levelup.classList.remove('show'); void ui.levelup.offsetWidth; ui.levelup.classList.add('show');
  burst(0xc9f27a);
}

/* Set speed card and zoom */
$('cap-minus').addEventListener('click', () => { sfx.click(); const v = runSpeed(); save.cap = Math.max(BASE_RUN, Math.round(v) - 1); persist(); refreshHud(true); });
$('cap-plus').addEventListener('click', () => { sfx.click(); const v = runSpeed() + 1; save.cap = v >= maxRun() ? 0 : Math.round(v); persist(); refreshHud(true); });
$('zoom-in').addEventListener('click', () => { st.camDist = clamp(st.camDist - 1.5, 4, 18); });
$('zoom-out').addEventListener('click', () => { st.camDist = clamp(st.camDist + 1.5, 4, 18); });

/* Panels: teleport, skins, trails, pets, settings */
const panelTitle = $('panel-title'), panelNote = $('panel-note'), panelGrid = $('panel-grid');
let panelOpen = null;
function openPanel(kind) {
  panelOpen = kind;
  ui.panel.hidden = false;
  if (st.mode === 'playing') st.mode = 'panel';
  renderPanel();
  sfx.click();
}
function closePanel() {
  ui.panel.hidden = true;
  panelOpen = null;
  if (st.mode === 'panel') { st.mode = 'playing'; last = performance.now(); }
}
function item(big, name, sub, opts) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'item' + (opts.on ? ' on' : '') + (opts.locked ? ' locked' : '');
  b.innerHTML = `<span class="big">${big}</span><span>${name}</span><small>${sub}</small>`;
  b.addEventListener('click', () => { if (opts.locked) { sfx.die(); return; } opts.click(); });
  panelGrid.appendChild(b);
}
function renderPanel() {
  panelGrid.innerHTML = '';
  const tro = save.trophies;
  const lockTxt = (n) => '🔒 ' + n + ' 🏆';
  if (panelOpen === 'teleport') {
    panelTitle.textContent = T('obby.teleport', 'Teleport');
    panelNote.textContent = T('obby.teleportNote', 'Going back puts the trophies ahead of you up for grabs again.');
    STAGES.forEach((s, i) => item(['🏙️', '🌲', '🏔️', '🌕'][i], 'STAGE 0' + (i + 1), i > save.maxStage ? lockTxt('?') : T(s.key, s.name), {
      on: st.stage === i, locked: i > save.maxStage, click: () => { closePanel(); teleport(i); }
    }));
  } else if (panelOpen === 'skins') {
    panelTitle.textContent = T('obby.skin', 'Skin');
    panelNote.textContent = T('obby.unlockNote', 'Collect trophies 🏆 to unlock more.');
    SKINS.forEach((s, i) => item(s.emoji, s.name, tro >= s.need ? (save.skin === i ? T('obby.equipped', 'Equipped') : T('obby.equip', 'Equip')) : lockTxt(s.need), {
      on: save.skin === i, locked: tro < s.need, click: () => { save.skin = i; applySkin(); persist(); renderPanel(); sfx.click(); }
    }));
  } else if (panelOpen === 'trails') {
    panelTitle.textContent = T('obby.trails', 'Trails');
    panelNote.textContent = T('obby.unlockNote', 'Collect trophies 🏆 to unlock more.');
    TRAILS.forEach((s, i) => item(s.emoji, s.name, tro >= s.need ? (save.trail === i ? T('obby.equipped', 'Equipped') : T('obby.equip', 'Equip')) : lockTxt(s.need), {
      on: save.trail === i, locked: tro < s.need, click: () => { save.trail = i; persist(); renderPanel(); sfx.click(); }
    }));
  } else if (panelOpen === 'pets') {
    panelTitle.textContent = T('obby.pet', 'Pet');
    panelNote.textContent = T('obby.petNote', 'Pets boost the speed you get from every step.');
    PETS.forEach((s, i) => item(s.emoji, s.name, tro >= s.need ? 'x' + s.mult + ' ' + T('obby.speed', 'Speed') : lockTxt(s.need), {
      on: save.pet === i, locked: tro < s.need, click: () => { setPet(i); persist(); renderPanel(); sfx.click(); }
    }));
  } else if (panelOpen === 'settings') {
    panelTitle.textContent = T('obby.settings', 'Settings');
    const u = window.MG_AUTH && window.MG_AUTH.user && window.MG_AUTH.user();
    panelNote.textContent = (u ? '' : T('surf.guestNote', '') + ' ') + T('obby.boardNote', 'Your Speed goes on the leaderboard.');
    item(save.sound ? '🔊' : '🔇', T('obby.sound', 'Sound'), save.sound ? 'ON' : 'OFF', { click: () => { save.sound = !save.sound; persist(); renderPanel(); sfx.click(); } });
    item(save.music ? '🎵' : '🔕', T('obby.music', 'Music'), save.music ? 'ON' : 'OFF', { click: () => { setMusicOn(!save.music); renderPanel(); } });
    item('📤', T('obby.saveScore', 'Save to leaderboard'), fmt(save.speed) + ' ' + T('obby.speed', 'Speed'), { click: () => { submit(true); } });
    item('🏆', T('nav.leaderboard', 'Leaderboard'), '/leaderboard', { click: () => { location.href = '/leaderboard/?game=obby'; } });
    item('📍', T('obby.toCp', 'Back to checkpoint'), '', { click: () => { closePanel(); spawnAt(save.cp); } });
    item('🕹️', T('surf.back', 'Arcade'), '/games', { click: () => { location.href = '/games/'; } });
  }
}
document.querySelectorAll('[data-panel]').forEach((b) => b.addEventListener('click', () => openPanel(b.dataset.panel)));
$('btn-settings').addEventListener('click', () => openPanel('settings'));
$('panel-close').addEventListener('click', closePanel);
ui.panel.addEventListener('click', (e) => { if (e.target === ui.panel) closePanel(); });
document.addEventListener('mg:lang', () => { if (panelOpen) renderPanel(); refreshHud(true); });

/* Leaderboard */
let lastSubmitted = 0;
function submit(fromButton) {
  const auth = window.MG_AUTH;
  if (!auth || save.speed <= 0) return;
  if (!auth.user()) {
    if (fromButton) { auth.submitScore('obby', Math.floor(save.speed), Math.min(86400000, Math.floor(save.ms))); }
    return;
  }
  if (!fromButton && save.speed === lastSubmitted) return;
  const v = Math.floor(save.speed);
  auth.submitScore('obby', v, Math.min(86400000, Math.floor(save.ms))).then((r) => {
    if (r && r.saved) { lastSubmitted = v; if (fromButton && window.MG_TOAST) window.MG_TOAST(T('surf.saved', 'Saved')); }
    else if (fromButton && window.MG_TOAST) window.MG_TOAST(T('surf.notSaved', 'Not saved'));
  });
}

/* ------------------------------------------------------------------ */
/* Input                                                                 */
/* ------------------------------------------------------------------ */
const KEYMAP = {
  KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r',
  KeyQ: 'rl', KeyE: 'rr'
};
function pressJump(down) {
  if (down && !keys.jump) p.buffer = 0.14;
  keys.jump = down;
}
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') { if (panelOpen) closePanel(); else if (st.mode === 'playing') openPanel('settings'); return; }
  if (st.mode !== 'playing') return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) pressJump(true); return; }
  const k = KEYMAP[e.code];
  if (!k) return;
  e.preventDefault();
  keys[k] = 1;
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') { pressJump(false); return; }
  const k = KEYMAP[e.code]; if (k) keys[k] = 0;
});
window.addEventListener('blur', () => { for (const k in keys) keys[k] = typeof keys[k] === 'boolean' ? false : 0; });

// Camera: drag anywhere on the canvas (right side on phones), wheel to zoom.
const drags = new Map();
canvas.addEventListener('pointerdown', (e) => {
  if (st.mode !== 'playing') return;
  drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  const d = drags.get(e.pointerId);
  if (!d) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y;
  d.x = e.clientX; d.y = e.clientY;
  st.camYaw -= dx * 0.007;
  st.camPitch = clamp(st.camPitch + dy * 0.005, 0.08, 1.2);
});
const endDrag = (e) => drags.delete(e.pointerId);
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); st.camDist = clamp(st.camDist + e.deltaY * 0.01, 4, 18); }, { passive: false });

// Joystick
function joyMove(e) {
  const r = ui.joy.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
  let dx = e.clientX - cx, dy = e.clientY - cy;
  const l = Math.hypot(dx, dy);
  if (l > R) { dx *= R / l; dy *= R / l; }
  joy.x = dx / R; joy.y = dy / R;
  ui.knob.style.transform = `translate(${dx}px, ${dy}px)`;
}
ui.joy.addEventListener('pointerdown', (e) => { joy.id = e.pointerId; ui.joy.setPointerCapture(e.pointerId); joyMove(e); });
ui.joy.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) joyMove(e); });
const joyEnd = (e) => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; ui.knob.style.transform = ''; };
ui.joy.addEventListener('pointerup', joyEnd);
ui.joy.addEventListener('pointercancel', joyEnd);
ui.jumpBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); ui.jumpBtn.classList.add('on'); pressJump(true); });
const jumpEnd = () => { ui.jumpBtn.classList.remove('on'); pressJump(false); };
ui.jumpBtn.addEventListener('pointerup', jumpEnd);
ui.jumpBtn.addEventListener('pointercancel', jumpEnd);
ui.jumpBtn.addEventListener('pointerleave', jumpEnd);

/* Start, full screen, rotate --------------------------------------------- */
function goFullscreen() {
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (req && !document.fullscreenElement && !document.webkitFullscreenElement) {
    try {
      const pr = req.call(el, { navigationUI: 'hide' });
      if (pr && pr.then) pr.then(() => {
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
      }).catch(() => {});
    } catch (e) { /* keep playing in the page */ }
  }
}
function play() {
  if (isTouch) goFullscreen();
  audio();
  startMusic();
  ui.start.hidden = true;
  ui.hud.hidden = false;
  ui.joy.hidden = !isTouch; ui.jumpBtn.hidden = !isTouch;
  stageEl.classList.add('in-game');
  st.mode = 'playing';
  resize();
  spawnAt(save.cp);
  st.stage = stageOfRow(save.cp); musicTrack = st.stage;
  st.camDist = isTouch ? 9.5 : 8.5; st.camPitch = 0.42;
  refreshHud(true);
  banner('STAGE 0' + (st.stage + 1), '#ffffff');
  checkRotate();
}
$('btn-play').addEventListener('click', play);
function checkRotate() {
  const portrait = window.innerHeight > window.innerWidth;
  ui.rotate.hidden = !(isTouch && portrait && stageEl.classList.contains('in-game'));
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { persist(); if (st.mode === 'playing') openPanel('settings'); } });
window.addEventListener('pagehide', persist);
window.addEventListener('resize', resize);

/* ------------------------------------------------------------------ */
/* Loop                                                                  */
/* ------------------------------------------------------------------ */
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
resize();
spawnAt(save.cp);
st.stage = stageOfRow(save.cp);
st.camYaw = 0.7;
refreshHud(true);
requestAnimationFrame(frame);

window.__obby = { st, p, save, keys, joy, play, teleport, spawnAt, cpRows, stageStart, trophyRows, NR, cellT, TY, rowZ, colX, cellH, COLS, openPanel, closePanel, camera };
