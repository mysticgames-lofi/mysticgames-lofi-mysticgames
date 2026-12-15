/* Road to 100B: a 3D side-scrolling platformer starring Lofi the Yeti.
   Level 1 Sui City Beach, Level 2 Snow Forest, Level 3 Himalaya Peak with the
   Big Bear, a bear market chase to the rocket, then a bonus walk on the moon. */
import * as THREE from '../surf/vendor/three.min.js';

const $ = (id) => document.getElementById(id);
const T = (k) => (window.MG_T ? window.MG_T(k) : k);
const stageEl = $('stage');
const canvas = $('game');
const isTouch = matchMedia('(pointer: coarse)').matches;

/* ------------------------------------------------------------------ */
/* Renderer, camera, light                                              */
/* ------------------------------------------------------------------ */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 500);
const hemi = new THREE.HemisphereLight(0xffffff, 0x8aa0c0, 1.5);
const sun = new THREE.DirectionalLight(0xffffff, 1.9);
sun.position.set(-5, 12, 9);
scene.add(hemi, sun);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 1.2 ? 52 : 36;
  camera.updateProjectionMatrix();
  checkRotate();
}
window.addEventListener('resize', resize);

const mat = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85 }, o || {}));
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* ------------------------------------------------------------------ */
/* Lofi: a real 3D model (made from the front and back art) with legs  */
/* and arms that swing in the vertex shader.                           */
/* ------------------------------------------------------------------ */
const LOFI_H = 1.75;
const lofi = new THREE.Group();      // at the feet
const lofiBody = new THREE.Group();  // squash and bob
const lofiTurn = new THREE.Group();  // faces left or right
lofi.add(lofiBody); lofiBody.add(lofiTurn);
scene.add(lofi);
const pose = { uLegL: { value: 0 }, uLegR: { value: 0 }, uArmL: { value: 0 }, uArmR: { value: 0 } };
let lofiReady = false;

async function loadLofi() {
  const [buf, tex] = await Promise.all([
    fetch('assets/lofi.bin').then((r) => r.arrayBuffer()),
    new THREE.TextureLoader().loadAsync('assets/lofi-skin.webp')
  ]);
  tex.colorSpace = THREE.SRGBColorSpace;
  const head = new Uint32Array(buf, 0, 2), ext = new Float32Array(buf, 8, 1)[0];
  const n = head[0], ni = head[1];
  let o = 12;
  const P = new Int16Array(buf, o, n * 3); o += n * 6;
  const N = new Int8Array(buf, o, n * 4); o += n * 4;
  const U = new Uint16Array(buf, o, n * 2); o += n * 4;
  const I = new Uint16Array(buf, o, ni);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), part = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3] * ext / 32767, y = P[i * 3 + 1] * ext / 32767, z = P[i * 3 + 2] * ext / 32767;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    for (let k = 0; k < 3; k++) nor[i * 3 + k] = N[i * 4 + k] / 127;
    uv[i * 2] = U[i * 2] / 65535; uv[i * 2 + 1] = U[i * 2 + 1] / 65535;
    const ax = Math.abs(x);
    // Legs: below the hips, split down the middle.
    const leg = smooth(0.34, 0.25, y) * (y < 0.21 ? 1 : 1 - smooth(0.14, 0.16, ax));
    const side = smooth(-0.03, 0.03, x);
    // Arms: outside the body between the hands and the shoulders.
    const arm = smooth(0.14, 0.18, ax) * smooth(0.2, 0.24, y) * smooth(0.66, 0.48, y);
    part[i * 4] = leg * (1 - side); part[i * 4 + 1] = leg * side;
    part[i * 4 + 2] = x < 0 ? arm : 0; part[i * 4 + 3] = x >= 0 ? arm : 0;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aPart', new THREE.BufferAttribute(part, 4));
  g.setIndex(new THREE.BufferAttribute(I, 1));
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, pose);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aPart;
uniform float uLegL, uLegR, uArmL, uArmR;
vec3 rotX(vec3 p, float a, float py) {
  p.y -= py; float c = cos(a), s = sin(a);
  p = vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
  p.y += py; return p;
}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
float aLeg = aPart.x * uLegL + aPart.y * uLegR;
float aArm = aPart.z * uArmL + aPart.w * uArmR;
objectNormal = rotX(rotX(objectNormal, aLeg, 0.0), aArm, 0.0);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
transformed = rotX(transformed, aLeg, 0.30);
transformed = rotX(transformed, aArm, 0.64);`);
  };
  const mesh = new THREE.Mesh(g, m);
  mesh.scale.setScalar(LOFI_H);
  mesh.frustumCulled = false;
  lofiTurn.add(mesh);
  lofiReady = true;
}

// Soft round shadow under Lofi and the bears.
const shadowTex = canvasTex(64, 64, (c) => {
  const g = c.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(10,20,50,.45)'); g.addColorStop(1, 'rgba(10,20,50,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
});
const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
function makeShadow(s) { const m = new THREE.Mesh(shadowGeo, shadowMat); m.scale.set(s, 1, s * 0.6); return m; }
const lofiShadow = makeShadow(1.3);
scene.add(lofiShadow);

/* ------------------------------------------------------------------ */
/* Shared textures and parts                                            */
/* ------------------------------------------------------------------ */
const coinTex = new THREE.TextureLoader().load('assets/coin.webp');
coinTex.colorSpace = THREE.SRGBColorSpace;
const coinGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.09, 28).rotateX(Math.PI / 2);
const coinMats = [mat(0xf2b632, { metalness: 0.4, roughness: 0.4 }), new THREE.MeshBasicMaterial({ map: coinTex }), new THREE.MeshBasicMaterial({ map: coinTex })];

const crateTex = canvasTex(128, 128, (c) => {
  c.fillStyle = '#bfe9ff'; c.fillRect(0, 0, 128, 128);
  c.fillStyle = '#e9f8ff'; c.fillRect(12, 12, 104, 104);
  c.strokeStyle = '#6fb6e6'; c.lineWidth = 10; c.strokeRect(5, 5, 118, 118);
  c.lineWidth = 9; c.beginPath(); c.moveTo(14, 14); c.lineTo(114, 114); c.moveTo(114, 14); c.lineTo(14, 114); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.8)'; c.fillRect(18, 18, 30, 8);
});
const crateMat = mat(0xffffff, { map: crateTex, roughness: 0.35 });
const iceMat = mat(0xc9efff, { roughness: 0.25, emissive: 0x3a7fb0, emissiveIntensity: 0.15 });
const crackTex = canvasTex(256, 64, (c) => {
  c.fillStyle = '#d4f2ff'; c.fillRect(0, 0, 256, 64);
  c.strokeStyle = '#5a9fd0'; c.lineWidth = 3;
  const r = rng(7);
  for (let i = 0; i < 7; i++) {
    let x = r() * 256, y = 0; c.beginPath(); c.moveTo(x, y);
    while (y < 64) { x += (r() - 0.5) * 40; y += 10 + r() * 12; c.lineTo(x, y); }
    c.stroke();
  }
});
const crackMat = mat(0xffffff, { map: crackTex, roughness: 0.3 });
const moverMat = mat(0x9fe3ff, { roughness: 0.3, emissive: 0x2a8fd0, emissiveIntensity: 0.25 });
const spikeMat = mat(0xe6f8ff, { roughness: 0.15, metalness: 0.1, emissive: 0x7fc8ff, emissiveIntensity: 0.2 });
const candleMat = mat(0xe5383b, { roughness: 0.5, emissive: 0x7a0000, emissiveIntensity: 0.25 });
const wickMat = mat(0x5a1010);
const goldMat = mat(0xffc93c, { metalness: 0.25, roughness: 0.35, emissive: 0x8a5a00, emissiveIntensity: 0.45 });
const snowMat = mat(0xffffff, { roughness: 0.9 });

function labelSprite(text, bg, fg, w = 256, h = 96, scale = 1) {
  const t = canvasTex(w, h, (c) => {
    c.fillStyle = bg; c.strokeStyle = '#1b2140'; c.lineWidth = 8;
    c.beginPath(); c.roundRect(6, 6, w - 12, h - 12, 22); c.fill(); c.stroke();
    c.fillStyle = fg; c.font = `900 ${Math.round(h * 0.52)}px Gluten, Nunito, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 3);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false }));
  s.scale.set(scale * w / h * 0.5, scale * 0.5, 1);
  return s;
}
function flagTex(text, bg, fg) {
  return canvasTex(256, 160, (c) => {
    c.fillStyle = bg; c.fillRect(0, 0, 256, 160);
    c.fillStyle = fg; c.font = `900 ${text.length > 4 ? 58 : 80}px Gluten, Nunito, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 128, 84);
  });
}

/* Bears: the FUD bears, the Big Bear boss and the bear market horde. */
function makeBear(color, scale, label) {
  const g = new THREE.Group();
  const fur = mat(color), light = mat(0xe8c9a0), dark = mat(0x1b1410);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 12), fur);
  body.scale.set(1.25, 0.85, 0.85); body.position.y = 0.62; g.add(body);
  const headG = new THREE.Group(); headG.position.set(0.62, 0.92, 0); g.add(headG);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), fur); headG.add(head);
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), light); snout.position.set(0.28, -0.07, 0); snout.scale.set(1.2, 0.8, 1); headG.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), dark); nose.position.set(0.46, -0.02, 0); headG.add(nose);
  [-1, 1].forEach((s) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), fur); ear.position.set(-0.05, 0.28, 0.2 * s); headG.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), label === 'BOSS' ? mat(0xff2020, { emissive: 0xff0000, emissiveIntensity: 1 }) : dark);
    eye.position.set(0.24, 0.1, 0.17 * s); headG.add(eye);
    // Angry brows
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.04), dark);
    brow.position.set(0.24, 0.19, 0.16 * s); brow.rotation.x = 0.0; brow.rotation.z = -0.35; headG.add(brow);
  });
  const legs = [];
  [[0.35, 0.25], [0.35, -0.25], [-0.35, 0.25], [-0.35, -0.25]].forEach(([x, z]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.42, 10).translate(0, -0.21, 0), fur);
    leg.position.set(x, 0.42, z); g.add(leg); legs.push(leg);
  });
  if (label && label !== 'BOSS') {
    const tag = labelSprite(label, '#e5383b', '#fff', 256, 96, 0.9);
    tag.position.set(0.2, 1.55, 0); g.add(tag);
  }
  g.scale.setScalar(scale);
  g.userData = { legs, headG, body };
  return g;
}
function walkBear(b, t, amt) {
  const u = b.userData;
  u.legs.forEach((l, i) => { l.rotation.z = Math.sin(t + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) * 0.6 * amt; });
  u.body.position.y = 0.62 + Math.abs(Math.sin(t)) * 0.05 * amt;
  u.headG.rotation.z = Math.sin(t * 0.5) * 0.08;
}

/* ------------------------------------------------------------------ */
/* Particles (snow puffs, gold sparks, rocket fire)                     */
/* ------------------------------------------------------------------ */
const dotTex = canvasTex(32, 32, (c) => {
  const g = c.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 32, 32);
});
function makeBurst(color, size, count) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3).fill(-999);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, map: dotTex, transparent: true, depthWrite: false }));
  pts.frustumCulled = false;
  scene.add(pts);
  const p = { pts, pos, vel: new Float32Array(count * 3), life: new Float32Array(count), i: 0, count, grav: 9 };
  p.emit = (x, y, z, n, power, up = 1) => {
    for (let k = 0; k < n; k++) {
      const i = p.i++ % count;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2;
      p.vel[i * 3] = Math.cos(a) * power * (0.4 + Math.random());
      p.vel[i * 3 + 1] = (Math.random() * 0.8 + 0.4) * power * up;
      p.vel[i * 3 + 2] = Math.sin(a) * power * (0.4 + Math.random());
      p.life[i] = 0.5 + Math.random() * 0.5;
    }
  };
  p.update = (dt) => {
    for (let i = 0; i < count; i++) {
      if (p.life[i] <= 0) continue;
      p.life[i] -= dt;
      if (p.life[i] <= 0) { pos[i * 3 + 1] = -999; continue; }
      p.vel[i * 3 + 1] -= p.grav * dt;
      pos[i * 3] += p.vel[i * 3] * dt; pos[i * 3 + 1] += p.vel[i * 3 + 1] * dt; pos[i * 3 + 2] += p.vel[i * 3 + 2] * dt;
    }
    geo.attributes.position.needsUpdate = true;
  };
  p.clear = () => { p.life.fill(0); pos.fill(-999); geo.attributes.position.needsUpdate = true; };
  return p;
}
const puffs = makeBurst(0xffffff, 0.35, 160);
const sparks = makeBurst(0xffd34d, 0.25, 160);
const fire = makeBurst(0xff8a2a, 0.7, 200);
fire.grav = -2;

// Falling snow around the camera.
const SNOW = 500;
const snowGeo = new THREE.BufferGeometry();
const snowPos = new Float32Array(SNOW * 3);
for (let i = 0; i < SNOW; i++) { snowPos[i * 3] = Math.random() * 60 - 30; snowPos[i * 3 + 1] = Math.random() * 30 - 6; snowPos[i * 3 + 2] = Math.random() * 24 - 16; }
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.14, map: dotTex, transparent: true, depthWrite: false }));
snow.frustumCulled = false;
scene.add(snow);

/* ------------------------------------------------------------------ */
/* Sound (generated, no files)                                          */
/* ------------------------------------------------------------------ */
let ac = null, master = null;
let soundOn = localStorage.getItem('mg-moon-sound') !== 'off';
function audio() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC(); master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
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
  g.gain.setValueAtTime(vol || 0.15, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(dur, vol, freq) {
  if (!soundOn) return;
  const a = audio(); if (!a) return;
  const len = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = freq || 900;
  s.buffer = buf; g.gain.value = vol || 0.3; s.connect(f); f.connect(g); g.connect(master); s.start();
}
/* Background music, generated: calm while exploring, dramatic for the Big Bear. */
let musicBus = null, musicName = null, musicGain = null, musicStep = 0, musicT = 0;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const TRACKS = {
  calm: { bpm: 90, chords: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]] },
  moon: { bpm: 68, chords: [[53, 57, 60, 64], [55, 59, 62, 66], [52, 55, 59, 62], [57, 60, 64, 67]] },
  boss: { bpm: 148, chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]] }
};
function mNote(m, t, dur, type, vol, attack) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(typeof m === 'number' && m < 200 ? mtof(m) : m, t);
  const a = attack || 0.01;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + dur + 0.05);
  return o;
}
function mNoise(t, dur, vol, freq) {
  const len = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
  f.type = freq > 3000 ? 'highpass' : 'lowpass'; f.frequency.value = freq;
  src.buffer = buf; g.gain.value = vol; src.connect(f); f.connect(g); g.connect(musicGain); src.start(t);
}
function musicStepAt(name, s, t) {
  const tr = TRACKS[name], sixteenth = 60 / tr.bpm / 4, bar = sixteenth * 16;
  const st16 = s % 16, ch = tr.chords[Math.floor(s / 16) % tr.chords.length];
  if (name === 'calm') {
    if (st16 === 0) ch.forEach((m) => mNote(m, t, bar * 0.95, 'triangle', 0.018, 0.4));
    if (st16 % 2 === 0) { const pat = [0, 1, 2, 3, 2, 1, 2, 3]; mNote(ch[pat[st16 / 2]] + 12, t, sixteenth * 3, 'sine', 0.035); }
    if (st16 === 0 || st16 === 8 || st16 === 11) mNote(ch[0] - 24, t, sixteenth * 4, 'sine', 0.09);
    if (st16 === 4 || st16 === 12) mNoise(t, 0.08, 0.03, 1800);
    if (st16 % 4 === 2) mNoise(t, 0.03, 0.012, 7000);
  } else if (name === 'moon') {
    if (st16 === 0) ch.forEach((m) => mNote(m, t, bar * 1.1, 'sine', 0.02, 0.8));
    if (st16 % 4 === 0) mNote(ch[(st16 / 4) % ch.length] + 24, t, sixteenth * 6, 'sine', 0.025, 0.05);
    if (st16 === 0) mNote(ch[0] - 24, t, bar * 0.9, 'sine', 0.06, 0.3);
  } else {
    if (st16 % 2 === 0) mNote(ch[0] - 24, t, sixteenth * 1.6, 'sawtooth', 0.045);
    if (st16 % 4 === 0) { const o = mNote(130, t, 0.18, 'sine', 0.22); o.frequency.exponentialRampToValueAtTime(40, t + 0.16); }
    if (st16 === 4 || st16 === 12) mNoise(t, 0.16, 0.12, 2200);
    if (st16 % 2 === 1) mNoise(t, 0.03, 0.02, 8000);
    if ([0, 3, 6, 10, 12, 14].includes(st16)) mNote(ch[[0, 1, 2, 1, 2, 0][[0, 3, 6, 10, 12, 14].indexOf(st16)]] + 12, t, sixteenth * 1.4, 'square', 0.03);
    if (st16 === 0) ch.forEach((m) => mNote(m - 12, t, bar * 0.95, 'sawtooth', 0.012, 0.2));
  }
}
function setMusic(name) {
  if (name === musicName) return;
  if (name && !ac) return;
  if (ac && !musicBus) { musicBus = ac.createGain(); musicBus.gain.value = soundOn ? 0.55 : 0; musicBus.connect(master); }
  if (musicGain) {
    const old = musicGain, now = ac.currentTime;
    old.gain.setValueAtTime(old.gain.value, now); old.gain.linearRampToValueAtTime(0.0001, now + 0.8);
    setTimeout(() => old.disconnect(), 1000);
    musicGain = null;
  }
  musicName = name;
  if (!name) return;
  musicGain = ac.createGain();
  musicGain.gain.setValueAtTime(0.0001, ac.currentTime);
  musicGain.gain.linearRampToValueAtTime(1, ac.currentTime + 1);
  musicGain.connect(musicBus);
  musicStep = 0; musicT = ac.currentTime + 0.1;
}
setInterval(() => {
  if (!ac || !musicName || !musicGain) return;
  const tr = TRACKS[musicName];
  if (musicT < ac.currentTime) musicT = ac.currentTime + 0.05;
  while (musicT < ac.currentTime + 0.3) {
    musicStepAt(musicName, musicStep, musicT);
    musicT += 60 / tr.bpm / 4;
    musicStep++;
  }
}, 80);
function levelMusic() { return L && L.def.bonus ? 'moon' : 'calm'; }

const sfx = {
  coin: () => { tone(988, 0.08, 'square', 0.06); tone(1480, 0.12, 'square', 0.06, null, 0.06); },
  jump: () => tone(300, 0.2, 'triangle', 0.15, 660),
  stomp: () => { tone(220, 0.12, 'square', 0.12, 90); noise(0.12, 0.2); },
  throw: () => noise(0.1, 0.12, 2200),
  pop: () => noise(0.08, 0.15, 1500),
  hit: () => { noise(0.3, 0.4); tone(160, 0.3, 'sawtooth', 0.12, 60); },
  crack: () => noise(0.25, 0.25, 3000),
  check: () => [660, 880].forEach((f, i) => tone(f, 0.12, 'triangle', 0.12, null, i * 0.08)),
  clear: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.18, 'triangle', 0.14, null, i * 0.09)),
  fail: () => [440, 370, 311, 262].forEach((f, i) => tone(f, 0.25, 'triangle', 0.14, null, i * 0.16)),
  boss: () => { tone(110, 0.5, 'sawtooth', 0.14, 70); noise(0.4, 0.3, 400); },
  rocket: () => { noise(2.4, 0.4, 500); tone(80, 2.2, 'sawtooth', 0.1, 400); },
  thunder: () => { noise(1.6, 0.35, 260); noise(0.4, 0.25, 900); },
  egg: () => [523, 659, 784, 1046, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.22, 'triangle', 0.14, null, i * 0.12))
};

/* ------------------------------------------------------------------ */
/* Levels                                                               */
/* ------------------------------------------------------------------ */
const LEVELS = [
  { n: 1, key: 'moon.l1', theme: 'beach', len: 150, par: 110, pool: ['coins', 'gap', 'crates', 'fud', 'spikes', 'float', 'gap', 'fud'] },
  { n: 2, key: 'moon.l2', theme: 'snow', len: 190, par: 140, pool: ['gap', 'crates', 'fud', 'spikes', 'float', 'candles', 'cracked', 'high', 'fud'] },
  { n: 3, key: 'moon.l3', theme: 'peak', len: 200, par: 200, boss: true, pool: ['gap', 'fud', 'spikes', 'float', 'candles', 'cracked', 'high', 'mover', 'fud', 'candles'] },
  { n: 4, key: 'moon.l4', theme: 'moon', bonus: true }
];
const THEMES = {
  beach: { sky: ['#3d9df0', '#9fd8ff', '#e9f7ff'], fog: 0xbfe3fa, top: 0xf6dca4, body: 0xd9a564, snow: false, hemi: 1.6 },
  snow: { sky: ['#7ea6d6', '#c6dcf2', '#f1f7ff'], fog: 0xdbe8f6, top: 0xffffff, body: 0x9fb7d2, snow: true, hemi: 1.5 },
  peak: { sky: ['#3b5c9e', '#87a6d6', '#dbe6f7'], fog: 0xb7c8e4, top: 0xeef6ff, body: 0x67758f, snow: true, hemi: 1.35 },
  moon: { sky: ['#020309', '#0a0f26', '#1b2350'], fog: 0x0a0f26, top: 0xc9ccd6, body: 0x7d8290, snow: false, hemi: 1.2 }
};

let world = null;           // the group for the current level
let L = null;               // level data

function newLevelData(def) {
  return {
    def, solids: [], coins: [], enemies: [], hazards: [], checkpoints: [], movers: [],
    goalX: 0, endX: 0, camMin: -6, camMax: 1e9, boss: null, arena: null, rocket: null, summit: null, horde: null
  };
}

function addBox(x0, y0, x1, y1, material, zDepth = 3, z = 0) {
  const geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, zDepth);
  const m = new THREE.Mesh(geo, material);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z);
  world.add(m);
  return m;
}

function buildLevel(def) {
  if (world) { world.traverse((o) => { if (o.geometry && o.geometry !== coinGeo && o.geometry !== shadowGeo) o.geometry.dispose(); }); scene.remove(world); }
  world = new THREE.Group();
  scene.add(world);
  L = newLevelData(def);
  const th = THEMES[def.theme];
  const r = rng(def.n * 7919 + 13);
  const topMat = mat(th.top, { roughness: 0.95 });
  const bodyMat = mat(th.body, { roughness: 1 });

  // Sky and fog
  scene.background = new THREE.Color(th.sky[1]);
  scene.fog = new THREE.Fog(th.fog, 45, 150);
  hemi.intensity = th.hemi;
  snow.visible = th.snow;
  const skyTex = canvasTex(4, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, th.sky[0]); g.addColorStop(0.6, th.sky[1]); g.addColorStop(1, th.sky[2]);
    c.fillStyle = g; c.fillRect(0, 0, 4, 256);
  });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(600, 160), new THREE.MeshBasicMaterial({ map: skyTex, fog: false, depthWrite: false }));
  sky.position.set(0, 30, -140);
  sky.renderOrder = -1;
  world.add(sky);
  L.sky = sky;
  L.th = th;
  if (def.boss) {
    // Dark red storm sky for the Big Bear fight (fades in when the fight starts).
    const stormTex = canvasTex(512, 256, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, '#12040a'); g.addColorStop(0.45, '#4a0f16'); g.addColorStop(0.8, '#8a2a1e'); g.addColorStop(1, '#c4502c');
      c.fillStyle = g; c.fillRect(0, 0, 512, 256);
      const rr = rng(11);
      for (let i = 0; i < 46; i++) {
        c.fillStyle = `rgba(${20 + rr() * 30},${8 + rr() * 10},${14 + rr() * 12},${0.35 + rr() * 0.4})`;
        c.beginPath(); c.ellipse(rr() * 512, 20 + rr() * 140, 40 + rr() * 90, 12 + rr() * 22, 0, 0, 7); c.fill();
      }
    });
    const storm = new THREE.Mesh(new THREE.PlaneGeometry(600, 160), new THREE.MeshBasicMaterial({ map: stormTex, fog: false, depthWrite: false, transparent: true, opacity: 0 }));
    storm.position.set(0, 30, -139);
    storm.renderOrder = -1;
    world.add(storm);
    L.stormSky = storm;
  }

  /* --- solids --- */
  const ground = (x0, x1, top = 0) => {
    const s = { x0, x1, y0: top - 10, y1: top, kind: 'ground' };
    addBox(x0, top - 10, x1, top - 0.35, bodyMat, 4.6);
    addBox(x0 - 0.04, top - 0.4, x1 + 0.04, top, topMat, 4.9);
    L.solids.push(s);
    return s;
  };
  const crate = (x, y, size = 1) => {
    const s = { x0: x, x1: x + size, y0: y, y1: y + size, kind: 'crate' };
    s.mesh = addBox(x, y, x + size, y + size, crateMat, size);
    L.solids.push(s);
    return s;
  };
  const plat = (x, y, w, kind = 'ice') => {
    const s = { x0: x, x1: x + w, y0: y - 0.45, y1: y, kind, baseX: x, baseY: y };
    s.mesh = addBox(x, y - 0.45, x + w, y, kind === 'cracked' ? crackMat : kind === 'mover' ? moverMat : iceMat, 2.2);
    L.solids.push(s);
    if (kind === 'mover') L.movers.push(s);
    return s;
  };
  const coin = (x, y) => {
    const m = new THREE.Mesh(coinGeo, coinMats);
    m.position.set(x, y, 0);
    world.add(m);
    L.coins.push({ x, y, mesh: m, taken: false });
  };
  const arc = (x0, x1, y, h, n) => { for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1); coin(lerp(x0, x1, t), y + Math.sin(t * Math.PI) * h); } };
  const row = (x0, n, y, gap = 1) => { for (let i = 0; i < n; i++) coin(x0 + i * gap, y); };
  const fud = (x0, x1, y = 0) => {
    const m = makeBear(0x8a5a32, 0.85, 'FUD');
    world.add(m);
    const sh = makeShadow(1.2); world.add(sh);
    L.enemies.push({ x: (x0 + x1) / 2, y, x0, x1, dir: -1, speed: 1.6 + r() * 0.8, mesh: m, shadow: sh, alive: true, dead: 0, t: r() * 6, hw: 0.5, h: 0.95 });
  };
  const spikes = (x0, w) => {
    const n = Math.round(w / 0.5);
    for (let i = 0; i < n; i++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.75 + (i % 2) * 0.15, 6), spikeMat);
      c.position.set(x0 + 0.25 + i * 0.5, 0.38, (i % 3 - 1) * 0.35);
      world.add(c);
    }
    L.hazards.push({ x0: x0 + 0.1, x1: x0 + w - 0.1, y0: 0, y1: 0.55, kind: 'spike' });
  };
  const candle = (x, phase) => {
    const g = new THREE.Group();
    const bodyH = 1.9;
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, bodyH, 0.7), candleMat); b.position.y = bodyH / 2; g.add(b);
    const w1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.7, 6), wickMat); w1.position.y = bodyH + 0.35; g.add(w1);
    g.position.set(x, 0, 0);
    world.add(g);
    L.hazards.push({ x0: x - 0.35, x1: x + 0.35, y0: 0, y1: bodyH + 0.5, kind: 'candle', mesh: g, phase, h: bodyH + 0.5, x });
  };
  const checkpoint = (x) => {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8), mat(0xdfe8f5)); pole.position.y = 1.2; g.add(pole);
    const flagM = mat(0x6fd3ff, { side: 2 });
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55), flagM); flag.position.set(0.45, 2.1, 0); g.add(flag);
    g.position.set(x, 0, -1.2);
    world.add(g);
    L.checkpoints.push({ x, done: false, flagM });
  };

  /* --- chunks --- */
  const hard = def.n;
  const chunks = {
    coins: (x) => { ground(x, x + 9); arc(x + 1.5, x + 7.5, 1.3, 1.6, 6); return x + 9; },
    gap: (x) => {
      const g = 2 + r() * (0.8 + hard * 0.5);
      ground(x, x + 3); ground(x + 3 + g, x + 8 + g);
      arc(x + 2, x + 4 + g, 1.4, 2.2, 5);
      return x + 8 + g;
    },
    crates: (x) => {
      ground(x, x + 11);
      crate(x + 2, 0); crate(x + 3, 0); crate(x + 3, 1); crate(x + 6, 0, 1.4); crate(x + 6, 1.4, 1.4);
      row(x + 2.5, 2, 2.6); coin(x + 6.7, 3.6); coin(x + 6.7, 4.5);
      return x + 11;
    },
    fud: (x) => { ground(x, x + 12); fud(x + 3, x + 10); row(x + 4, 4, 1.2, 1.2); return x + 12; },
    spikes: (x) => {
      ground(x, x + 10);
      const w = 1.5 + r() * (0.5 + hard * 0.4);
      spikes(x + 4, w);
      arc(x + 3, x + 5 + w, 1.6, 1.8, 5);
      return x + 10;
    },
    float: (x) => {
      ground(x, x + 2.5);
      const g = 7 + hard;
      plat(x + 3.5, 1.6, 2.2); plat(x + 3.5 + g / 2 - 0.2, 2.8, 2.2);
      if (hard > 1) plat(x + 2.5 + g - 1.5, 1.8, 1.8);
      row(x + 4, 2, 2.4); row(x + 3.6 + g / 2, 2, 3.6);
      ground(x + 2.5 + g, x + 7.5 + g);
      return x + 7.5 + g;
    },
    candles: (x) => {
      ground(x, x + 12);
      candle(x + 4, 0); candle(x + 8, Math.PI);
      row(x + 5.5, 2, 1, 1); coin(x + 4, 3.4); coin(x + 8, 3.4);
      return x + 12;
    },
    cracked: (x) => {
      ground(x, x + 2.5);
      const n = 3 + (hard > 2 ? 1 : 0);
      for (let i = 0; i < n; i++) plat(x + 3 + i * 2.6, 0.6 + (i % 2) * 0.5, 2, 'cracked');
      row(x + 3.5, n * 2, 2.2, 1.3);
      ground(x + 3 + n * 2.6 + 0.6, x + 8 + n * 2.6);
      return x + 8 + n * 2.6;
    },
    high: (x) => {
      ground(x, x + 3); ground(x + 3, x + 13, 1.6); ground(x + 13, x + 15);
      crate(x + 1.6, 0);
      fud(x + 5, x + 11, 1.6);
      row(x + 4.5, 5, 3, 1.2);
      return x + 15;
    },
    mover: (x) => {
      ground(x, x + 2.5);
      const m = plat(x + 3.5, 1.2, 2.4, 'mover');
      m.range = 4.2; m.speed = 1.1; m.phase = r() * 6;
      row(x + 5, 5, 2.4, 1.1);
      ground(x + 13, x + 18);
      return x + 18;
    }
  };

  if (def.bonus) buildMoon(ground, plat, coin, row, crate);
  else {
    // Start area and a short run-up.
    ground(-14, 8);
    arc(3, 7, 1.3, 1, 4);
    let x = 8, last = '';
    const mid = def.len / 2;
    let checked = false;
    while (x < def.len) {
      let c = x === 8 ? def.pool[0] : def.pool[Math.floor(r() * def.pool.length)];
      if (c === last) c = def.pool[Math.floor(r() * def.pool.length)];
      last = c;
      if (!checked && x > mid) { ground(x, x + 6); checkpoint(x + 3); x += 6; checked = true; }
      x = chunks[c](x);
    }
    if (def.boss) buildBossArena(x, ground, plat, crate, coin, row, arc);
    else {
      ground(x, x + 22);
      L.goalX = x + 9;
      buildIgloo(x + 11);
      L.endX = x + 22;
      L.camMax = x + 12;
    }
  }
  L.coinTotal = L.coins.length;
  buildDecor(def, th, r);
}

function buildIgloo(x) {
  const g = new THREE.Group();
  const iglooTex = canvasTex(256, 128, (c) => {
    c.fillStyle = '#f4fbff'; c.fillRect(0, 0, 256, 128);
    c.strokeStyle = '#9cc7e6'; c.lineWidth = 3;
    for (let y = 0; y < 128; y += 21) {
      c.beginPath(); c.moveTo(0, y); c.lineTo(256, y); c.stroke();
      for (let xx = (y / 21) % 2 ? 0 : 16; xx < 256; xx += 32) { c.beginPath(); c.moveTo(xx, y); c.lineTo(xx, y + 21); c.stroke(); }
    }
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.2, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xffffff, { map: iglooTex }));
  g.add(dome);
  const door = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.2, 16, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), mat(0xe8f4ff, { map: iglooTex }));
  door.position.set(-1.9, 0, 0.0); g.add(door);
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.1), mat(0x1b2140));
  hole.position.set(-2.51, 0.5, 0); hole.rotation.y = -Math.PI / 2; g.add(hole);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 8), mat(0xdfe8f5)); pole.position.y = 3.3; g.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.85), new THREE.MeshStandardMaterial({ map: flagTex('SUI', '#2f7cf0', '#fff'), side: 2 }));
  flag.position.set(0.72, 4.1, 0); g.add(flag);
  g.position.set(x, 0, -0.6);
  world.add(g);
  L.goalFlag = flag;
}

function buildBossArena(x, ground, plat, crate, coin, row, arc) {
  // Boss floor
  ground(x, x + 30);
  plat(x + 6, 2.6, 2.6); plat(x + 21.4, 2.6, 2.6);
  L.arena = { x0: x + 1, x1: x + 29, started: false, done: false };
  const boss = makeBear(0x5a3218, 2.4, 'BOSS');
  world.add(boss);
  const sh = makeShadow(3.6); world.add(sh);
  const tag = labelSprite('BIG BEAR', '#1b2140', '#ff4d6d', 320, 96, 1.1);
  world.add(tag);
  L.boss = { x: x + 22, y: 0, vx: 0, vy: 0, dir: -1, hp: 6, max: 6, mesh: boss, shadow: sh, tag, inv: 0, t: 0, jumpT: 3, state: 'wait', hw: 1.2, h: 2.3, dead: 0, waves: [] };
  // Walls to keep the fight in the arena (on while fighting).
  L.arenaWalls = [
    { x0: x - 1, x1: x + 1, y0: 0, y1: 40, kind: 'wall', off: true },
    { x0: x + 29, x1: x + 31, y0: 0, y1: 40, kind: 'wall', off: true }
  ];
  L.solids.push(...L.arenaWalls);
  // Bear market chase: a run to the rocket.
  let cx = x + 30;
  const r = rng(99);
  const parts = ['flat', 'gap', 'crates', 'gap', 'flat', 'gap', 'crates', 'flat'];
  for (const p of parts) {
    if (p === 'flat') { ground(cx, cx + 9); row(cx + 2, 5, 1.2, 1.2); cx += 9; }
    else if (p === 'gap') { const g = 2.2 + r() * 1.2; ground(cx, cx + 2); ground(cx + 2 + g, cx + 6 + g); arc(cx + 1.4, cx + 2.6 + g, 1.4, 2, 4); cx += 6 + g; }
    else { ground(cx, cx + 9); crate(cx + 3, 0); crate(cx + 6, 0); crate(cx + 6, 1); cx += 9; }
  }
  ground(cx, cx + 26);
  const rocket = makeRocket();
  rocket.position.set(cx + 10, 0, -0.4);
  world.add(rocket);
  L.rocket = { x: cx + 10, mesh: rocket, launched: false };
  L.goalX = cx + 9;
  L.endX = cx + 26;
  L.camMax = L.arena.x0 + 14;
}

function makeRocket() {
  const g = new THREE.Group();
  const white = mat(0xf4f7ff, { metalness: 0.3, roughness: 0.35 }), red = mat(0xe5383b, { roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 4.6, 24), white); body.position.y = 3.2; g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.8, 24), red); nose.position.y = 6.4; g.add(nose);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.35, 24), mat(0x2f7cf0)); band.position.y = 2.0; g.add(band);
  const win = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 10), mat(0x6fd3ff, { emissive: 0x2a7fc0, emissiveIntensity: 0.5, metalness: 0.4, roughness: 0.2 }));
  win.position.set(0, 4.2, 0.82); win.scale.z = 0.5; g.add(win);
  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.6, 1.1), red);
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    fin.position.set(Math.sin(a) * 1.05, 1.4, Math.cos(a) * 1.05); fin.rotation.y = a; g.add(fin);
  }
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 0.6, 16), mat(0x3a3f55)); nozzle.position.y = 0.6; g.add(nozzle);
  const tag = labelSprite('🚀 TO THE MOON', '#ffd166', '#1b2140', 420, 96, 0.9);
  tag.position.y = 8; g.add(tag);
  g.userData.tag = tag;
  return g;
}

function buildMoon(ground, plat, coin, row, crate) {
  ground(-14, 70);
  // A trail of coins to follow.
  for (let i = 0; i < 12; i++) coin(6 + i * 4.5, 1.3 + Math.sin(i) * 0.4);
  // The gold mountain: wide gold steps up to the summit.
  const steps = 6, sw = 2.6, sh = 1.05;
  const gx = 70;
  for (let i = 0; i < steps; i++) {
    const x0 = gx + i * sw;
    const s = { x0, x1: x0 + sw + 0.01, y0: -10, y1: (i + 1) * sh, kind: 'gold' };
    addBox(x0, -10, x0 + sw + 0.01, (i + 1) * sh, goldMat, 5 - i * 0.3);
    L.solids.push(s);
  }
  const top = steps * sh, sx0 = gx + steps * sw;
  L.solids.push({ x0: sx0, x1: sx0 + 9, y0: -10, y1: top, kind: 'gold' });
  addBox(sx0, -10, sx0 + 9, top, goldMat, 3.2);
  // The very top of the mountain rises behind the summit and closes the way.
  L.solids.push({ x0: sx0 + 9, x1: sx0 + 14, y0: -10, y1: top + 30, kind: 'wall' });
  addBox(sx0 + 9, -10, sx0 + 13, top + 2.5, goldMat, 3.6);
  // Big gold peaks behind.
  const peak = new THREE.Mesh(new THREE.ConeGeometry(11, 16, 7), goldMat);
  peak.position.set(sx0 + 4, 4, -9); world.add(peak);
  [[-12, 10, -14, 7], [14, 11, -15, 8], [-22, 7, -18, 6], [24, 8, -20, 6]].forEach(([dx, h, z, rad]) => {
    const p = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 6), goldMat); p.position.set(sx0 + 4 + dx, h / 2 - 1, z); world.add(p);
  });
  // The flag that is waiting on top (hidden until planted).
  const flagG = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.4, 8), mat(0xf4f7ff, { metalness: 0.5 })); pole.position.y = 1.7; flagG.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), new THREE.MeshStandardMaterial({ map: flagTex('100B MC', '#1b2140', '#ffd166'), side: 2, emissive: 0x222222 }));
  flag.position.set(1.1, 2.7, 0); flagG.add(flag);
  flagG.position.set(sx0 + 4.6, top, 0.2);
  flagG.scale.set(1, 0.01, 1); flagG.visible = false;
  world.add(flagG);
  // A glowing spot marks where to plant it.
  const spot = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.06, 24), new THREE.MeshBasicMaterial({ color: 0xfff2a8, transparent: true, opacity: 0.8 }));
  spot.position.set(sx0 + 4, top + 0.04, 0); world.add(spot);
  L.summit = { x: sx0 + 4, y: top, flagG, flag, spot, done: false };
  // The rocket we landed with.
  const rocket = makeRocket();
  rocket.userData.tag.visible = false;
  rocket.position.set(-7, 0, -1.4); rocket.rotation.z = 0.08;
  world.add(rocket);
  L.goalX = 1e9;
  L.endX = sx0 + 14;
  L.camMax = sx0 + 5;
}

function buildDecor(def, th, r) {
  const span = [-30, (L.endX || 200) + 40];
  const len = span[1] - span[0];
  if (def.theme === 'beach') {
    // Sea behind the beach
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(len + 200, 150), mat(0x2f8fe0, { roughness: 0.2, metalness: 0.2 }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(span[0] + len / 2, -0.6, -71); world.add(sea);
    const shallow = new THREE.Mesh(new THREE.PlaneGeometry(len + 200, 12), mat(0x3fb0f0, { roughness: 0.15, metalness: 0.2 }));
    shallow.rotation.x = -Math.PI / 2; shallow.position.set(span[0] + len / 2, -1.6, 0); world.add(shallow);
    // Sui City skyline far away
    const winTex = canvasTex(64, 128, (c) => {
      c.fillStyle = '#5b8fd6'; c.fillRect(0, 0, 64, 128);
      c.fillStyle = '#cfe7ff';
      for (let y = 8; y < 120; y += 14) for (let x = 8; x < 60; x += 16) c.fillRect(x, y, 8, 8);
    });
    winTex.wrapS = winTex.wrapT = THREE.RepeatWrapping;
    for (let x = span[0]; x < span[1]; x += 5 + r() * 6) {
      const h = 8 + r() * 22, w = 4 + r() * 4;
      const t = winTex.clone(); t.needsUpdate = true; t.repeat.set(w / 4, h / 8);
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 4), mat(0xffffff, { map: t }));
      b.position.set(x, h / 2 - 1, -110 - r() * 10); world.add(b);
    }
    // Palms
    const trunkM = mat(0x9a6a3a), leafM = mat(0x2fbf71, { side: 2 });
    for (let x = span[0]; x < span[1]; x += 7 + r() * 9) {
      const g = new THREE.Group();
      const h = 4 + r() * 2;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, h, 8).translate(0, h / 2, 0), trunkM);
      trunk.rotation.z = (r() - 0.5) * 0.3; g.add(trunk);
      for (let i = 0; i < 6; i++) {
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.6, 4).translate(0, 1.3, 0), leafM);
        leaf.position.set(Math.sin(trunk.rotation.z) * -h, h, 0);
        leaf.rotation.set(Math.cos(i) * 1.2, (i / 6) * Math.PI * 2, 1.25);
        g.add(leaf);
      }
      g.position.set(x, 0, -3.5 - r() * 6);
      world.add(g);
    }
    const sunM = new THREE.Mesh(new THREE.SphereGeometry(7, 20, 12), new THREE.MeshBasicMaterial({ color: 0xfff3b0, fog: false }));
    sunM.position.set(40, 45, -130); world.add(sunM); L.sun = sunM;
  } else if (def.theme === 'snow' || def.theme === 'peak') {
    const field = new THREE.Mesh(new THREE.PlaneGeometry(len + 200, 160), mat(def.theme === 'snow' ? 0xf4f8ff : 0xdde7f5, { roughness: 1 }));
    field.rotation.x = -Math.PI / 2; field.position.set(span[0] + len / 2, -0.5, -82); world.add(field);
    const pineM = mat(def.theme === 'snow' ? 0x2f7d5a : 0x2a5c55), trunkM = mat(0x6b4a2a);
    const step = def.theme === 'snow' ? 3.5 : 8;
    for (let x = span[0]; x < span[1]; x += step + r() * step) {
      const g = new THREE.Group();
      const s = 0.8 + r() * 0.8;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 1, 6).translate(0, 0.5, 0), trunkM); g.add(trunk);
      for (let i = 0; i < 3; i++) {
        const c = new THREE.Mesh(new THREE.ConeGeometry(1.3 - i * 0.3, 1.6, 8), pineM); c.position.y = 1.4 + i * 0.9; g.add(c);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.75 - i * 0.18, 0.6, 8), snowMat); cap.position.y = 1.9 + i * 0.9; g.add(cap);
      }
      g.scale.setScalar(s);
      const near = r() < 0.25;
      g.position.set(x, near ? 0 : -0.5, near ? -3.2 : -5 - r() * 18);
      world.add(g);
    }
    // Mountains
    const rockM = mat(def.theme === 'peak' ? 0x51607d : 0x8ea7c6, { roughness: 1 });
    const n = def.theme === 'peak' ? 14 : 9;
    for (let i = 0; i < n; i++) {
      const x = span[0] + (i + r() * 0.6) * len / n;
      const h = (def.theme === 'peak' ? 40 : 22) + r() * 22, rad = h * (0.55 + r() * 0.2);
      const m = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), rockM);
      m.position.set(x, h / 2 - 4, -90 - r() * 25); world.add(m);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.36, h * 0.36, 7), snowMat);
      cap.position.set(x, h - 4 - h * 0.18 + 0.01, m.position.z + 0.02); world.add(cap);
    }
  } else if (def.theme === 'moon') {
    const N = 900, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = span[0] + Math.random() * len * 1.4 - 40; pos[i * 3 + 1] = Math.random() * 90 - 10; pos[i * 3 + 2] = -100 - Math.random() * 30; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    world.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.6, map: dotTex, transparent: true, depthWrite: false, fog: false })));
    const earthTex = canvasTex(256, 128, (c) => {
      c.fillStyle = '#2f7cf0'; c.fillRect(0, 0, 256, 128);
      c.fillStyle = '#3fbf6f';
      const rr = rng(3);
      for (let i = 0; i < 14; i++) { c.beginPath(); c.ellipse(rr() * 256, 20 + rr() * 88, 10 + rr() * 26, 6 + rr() * 14, rr() * 3, 0, 7); c.fill(); }
      c.fillStyle = 'rgba(255,255,255,.7)';
      for (let i = 0; i < 10; i++) { c.beginPath(); c.ellipse(rr() * 256, rr() * 128, 14 + rr() * 20, 3, 0, 0, 7); c.fill(); }
    });
    const field = new THREE.Mesh(new THREE.PlaneGeometry(len + 200, 160), mat(0x8d929e, { roughness: 1 }));
    field.rotation.x = -Math.PI / 2; field.position.set(span[0] + len / 2, -0.3, -82); world.add(field);
    const earth = new THREE.Mesh(new THREE.SphereGeometry(9, 32, 20), new THREE.MeshStandardMaterial({ map: earthTex, fog: false, emissive: 0x112244, emissiveIntensity: 0.4 }));
    earth.position.set(20, 26, -120); world.add(earth); L.earth = earth;
    // Craters and rocks on the ground
    const craterM = mat(0x9da2ae);
    for (let x = -10; x < 68; x += 3 + r() * 5) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.6 + r() * 0.8, 0.9 + r() * 0.8, 0.12, 14), craterM);
      c.position.set(x, 0.02, -1.4 + r() * 2.6); world.add(c);
    }
    for (let x = span[0]; x < span[1]; x += 6 + r() * 8) {
      const size = 1 + r() * 2.5;
      const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 0), mat(0xa4a9b6));
      rock.position.set(x, size * 0.25 - 0.3, -6 - r() * 20); rock.rotation.set(r() * 3, r() * 3, 0); world.add(rock);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Game state                                                           */
/* ------------------------------------------------------------------ */
const HW = 0.34, PH = 1.6;
const p = {
  x: 0, y: 0, vx: 0, vy: 0, face: 1, ground: null, coyote: 0, buffer: 0, jumpHeld: false,
  hearts: 3, maxHearts: 3, inv: 0, throwCd: 0, throwT: 0, phase: 0, land: 0, prevY: 0, spawnX: 0, hidden: false
};
const st = {
  mode: 'menu',   // menu | playing | paused | cut | over
  level: 0, t: 0, wallet: 0, coins: 0, kills: 0, bossKilled: false, cut: null, cutT: 0, started: 0, shake: 0
};
const keys = { left: false, right: false, jump: false, throw: false };
const balls = [];
const ballGeo = new THREE.SphereGeometry(0.2, 12, 8);

function physics() {
  const moon = L.def.bonus;
  return { G: moon ? 15 : 34, JUMP: moon ? 9.6 : 13.2, RUN: moon ? 5.2 : 6.6 };
}

function startLevel(i) {
  audio();
  goFullscreen();
  st.level = i;
  buildLevel(LEVELS[i]);
  Object.assign(p, { x: 0, y: 0, vx: 0, vy: 0, face: 1, ground: null, coyote: 0, buffer: 0, hearts: 3, maxHearts: 3, inv: 0, throwCd: 0, throwT: 0, land: 0, spawnX: 0, hidden: false });
  Object.assign(st, { mode: 'playing', t: 0, wallet: 0, coins: 0, kills: 0, bossKilled: false, cut: null, cutT: 0, started: performance.now(), shake: 0 });
  balls.forEach((b) => world.remove(b.mesh)); balls.length = 0;
  puffs.clear(); sparks.clear(); fire.clear();
  lofi.visible = true; lofi.scale.setScalar(1); p.prevY = 0;
  bossBar.hidden = true;
  st.storm = 0; st.stormTarget = 0; st.flash = 0;
  setScreen('playing');
  setMusic(null);
  setMusic(levelMusic());
  const def = LEVELS[i];
  showBanner(def.bonus ? T('moon.bonus') : T('moon.level') + ' ' + def.n + ' · ' + T(def.key), 2200);
  if (def.bonus) setTimeout(() => { if (st.mode === 'playing' && st.level === i) showBanner(T('moon.bonusHint'), 2400); }, 2600);
  camPos.set(p.x + 3, 3, 14);
  last = performance.now();
}

function overlap(ax0, ay0, ax1, ay1, s) { return ax1 > s.x0 && ax0 < s.x1 && ay1 > s.y0 && ay0 < s.y1; }

function hurt(fromX) {
  if (p.inv > 0 || st.mode !== 'playing') return;
  p.hearts--;
  sfx.hit();
  st.shake = 0.3;
  p.inv = 1.6;
  p.vx = (p.x < fromX ? -1 : 1) * 7; p.vy = 8; p.ground = null;
  puffs.emit(p.x, p.y + 0.8, 0, 10, 3);
  if (p.hearts <= 0) respawn();
}

function fall() {
  p.hearts--;
  sfx.hit();
  if (p.hearts <= 0) { respawn(); return; }
  Object.assign(p, { x: p.spawnX, y: 3, vx: 0, vy: 0, inv: 2, ground: null });
}

// Out of hearts: back to the last checkpoint with full hearts.
function respawn() {
  sfx.fail();
  showBanner(T('moon.respawn'), 1800);
  const a = L.arena, b = L.boss;
  if (b && a.started && !st.bossKilled) {
    // The Big Bear fight starts over, the bear keeps its full health.
    a.started = false;
    L.arenaWalls[0].off = true; L.arenaWalls[1].off = true;
    L.camMin = -6; L.camMax = a.x0 + 14;
    Object.assign(b, { x: a.x0 + 21, y: 0, vx: 0, vy: 0, hp: b.max, inv: 0, state: 'wait', jumpT: 3 });
    b.waves.forEach((w) => world.remove(w.mesh)); b.waves.length = 0;
    bossBar.hidden = true;
    st.stormTarget = 0;
    setMusic(levelMusic());
  }
  if (L.horde) L.horde.x = p.spawnX - 13;
  Object.assign(p, { x: p.spawnX, y: 2, vx: 0, vy: 0, inv: 2, ground: null, hearts: p.maxHearts });
  camPos.x = p.spawnX + 2;
}

function addWallet(v, x, y) {
  st.wallet += v;
  if (x != null) popText('+$' + v.toLocaleString(), x, y);
}

/* Floating "+$100" texts */
const pops = [];
function popText(text, x, y) {
  const t = canvasTex(256, 80, (c) => {
    c.font = '900 52px Gluten, Nunito, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 10; c.strokeStyle = '#1b2140'; c.strokeText(text, 128, 42);
    c.fillStyle = '#ffd166'; c.fillText(text, 128, 42);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true }));
  s.scale.set(1.6, 0.5, 1);
  s.position.set(x, y, 0.5);
  world.add(s);
  pops.push({ s, t: 0 });
}

function takeCoin(c) {
  c.taken = true; c.mesh.visible = false;
  st.coins++;
  addWallet(100);
  sparks.emit(c.x, c.y, 0, 8, 2.5);
  sfx.coin();
  bumpCoins();
}

function throwBall() {
  if (p.throwCd > 0 || balls.length >= 3 || L.def.bonus) return;
  p.throwCd = 0.32; p.throwT = 0.25;
  const m = new THREE.Mesh(ballGeo, snowMat);
  const b = { x: p.x + p.face * 0.5, y: p.y + 1.1, vx: p.face * 13 + p.vx * 0.3, vy: 3.5, life: 1.6, bounced: 0, mesh: m };
  m.position.set(b.x, b.y, 0);
  world.add(m);
  balls.push(b);
  sfx.throw();
}

function killEnemy(e, how) {
  e.alive = false; e.dead = 0.001;
  st.kills++;
  addWallet(250, e.x, e.y + 1.6);
  puffs.emit(e.x, e.y + 0.6, 0, 16, 4);
  if (how === 'stomp') sfx.stomp(); else sfx.pop();
}

function hitBoss(how) {
  const b = L.boss;
  if (b.inv > 0 || b.hp <= 0) return;
  b.hp--; b.inv = 0.7;
  sfx.boss();
  puffs.emit(b.x, b.y + 2, 0, 20, 5);
  bossFill.style.width = (b.hp / b.max * 100) + '%';
  if (how === 'stomp') { p.vy = 15; }
  if (b.hp <= 0) bossDown();
}

function bossDown() {
  const b = L.boss;
  b.state = 'dead'; b.dead = 0.001;
  st.bossKilled = true; st.kills++;
  addWallet(5000, b.x, b.y + 4);
  sfx.clear();
  bossBar.hidden = true;
  showBanner(T('moon.bossDown'), 1800);
  // The right wall opens and the bear market arrives from the left.
  L.arenaWalls[1].off = true;
  L.camMax = L.endX - 12;
  p.spawnX = L.arena.x1 - 2;
  setTimeout(() => {
    if (!L || !L.boss || st.mode !== 'playing') return;
    showBanner(T('moon.chase'), 2400);
    startHorde();
  }, 1500);
}

function startHorde() {
  const n = 9, bears = [];
  for (let i = 0; i < n; i++) {
    const m = makeBear([0x8a5a32, 0x6b4226, 0x9a6a3a][i % 3], 0.9 + (i % 3) * 0.12, i % 2 ? '📉' : 'SELL');
    world.add(m);
    bears.push({ mesh: m, off: i * 1.1 + Math.random() * 0.5, hop: Math.random() * 6, z: (i % 3 - 1) * 0.9 - 0.4 });
  }
  L.horde = { x: p.x - 13, bears, speed: 5.4 };
  L.arenaWalls[0].off = true;
}

/* ------------------------------------------------------------------ */
/* Update                                                               */
/* ------------------------------------------------------------------ */
function update(dt) {
  st.t += dt;
  const ph = physics();
  const control = st.mode === 'playing' && !st.cut;

  // Moving platforms
  for (const m of L.movers) {
    const nx = m.baseX + (Math.sin(st.t * m.speed + m.phase) * 0.5 + 0.5) * m.range;
    m.dx = nx - m.x0;
    m.x1 += m.dx; m.x0 = nx;
    m.mesh.position.x = (m.x0 + m.x1) / 2;
    if (p.ground === m) p.x += m.dx;
  }
  // Candles pump up and down
  for (const h of L.hazards) {
    if (h.kind !== 'candle') continue;
    const k = Math.sin(st.t * 1.6 + h.phase) * 0.5 + 0.5;  // 0 = sunk, 1 = up
    const y = -h.h + 0.15 + k * h.h;
    h.mesh.position.y = y;
    h.y0 = y; h.y1 = y + h.h;
  }
  // Cracked ice
  for (const s of L.solids) {
    if (s.kind !== 'cracked') continue;
    if (s.t != null) {
      s.t += dt;
      if (s.t < 0.55) s.mesh.position.x = (s.x0 + s.x1) / 2 + Math.sin(s.t * 70) * 0.05;
      else if (!s.off) { s.off = true; sfx.crack(); puffs.emit((s.x0 + s.x1) / 2, s.y1, 0, 10, 2); }
      if (s.off) { s.mesh.position.y -= dt * (s.t - 0.4) * 14; s.mesh.rotation.z += dt * 0.6; }
      if (s.t > 4) { s.t = null; s.off = false; s.mesh.position.set((s.x0 + s.x1) / 2, s.y1 - 0.225, 0); s.mesh.rotation.z = 0; }
    }
  }

  // Player input
  let want = 0;
  if (control) want = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  if (st.cut === 'chaseRun' || st.cut === 'summitWalk') want = 1;
  if (want) p.face = want;
  const accel = p.ground ? 42 : 26;
  const target = want * ph.RUN;
  if (p.vx < target) p.vx = Math.min(target, p.vx + accel * dt);
  else if (p.vx > target) p.vx = Math.max(target, p.vx - accel * dt);

  if (p.buffer > 0) p.buffer -= dt;
  if (p.coyote > 0) p.coyote -= dt;
  if (p.buffer > 0 && p.coyote > 0 && control) {
    p.vy = ph.JUMP; p.ground = null; p.coyote = 0; p.buffer = 0;
    sfx.jump();
    puffs.emit(p.x, p.y + 0.1, 0, 5, 1.2);
  }
  if (!keys.jump && p.vy > 4 && !p.bounced) p.vy *= Math.pow(0.0001, dt);
  if (p.throwCd > 0) p.throwCd -= dt;
  if (p.throwT > 0) p.throwT -= dt;
  if (p.inv > 0) p.inv -= dt;

  // Physics in small steps
  const steps = Math.ceil(dt / (1 / 120));
  const h = dt / steps;
  const wasGround = !!p.ground;
  for (let s = 0; s < steps; s++) {
    p.vy -= ph.G * h;
    if (p.vy < -26) p.vy = -26;
    p.x += p.vx * h;
    for (const b of L.solids) {
      if (b.off || !overlap(p.x - HW, p.y + 0.01, p.x + HW, p.y + PH, b)) continue;
      if (p.y >= b.y1 - 0.25 && b.kind !== 'wall') { p.y = b.y1; continue; } // step up small ledges
      if (p.x < (b.x0 + b.x1) / 2) p.x = b.x0 - HW; else p.x = b.x1 + HW;
      p.vx = 0;
    }
    const py = p.y;
    p.y += p.vy * h;
    p.ground = null;
    for (const b of L.solids) {
      if (b.off || !overlap(p.x - HW + 0.02, p.y, p.x + HW - 0.02, p.y + PH, b)) continue;
      if (p.vy <= 0 && py >= b.y1 - 0.06) { p.y = b.y1; p.vy = 0; p.ground = b; p.bounced = false; }
      else if (p.vy > 0 && py + PH <= b.y0 + 0.06) { p.y = b.y0 - PH; p.vy = 0; }
    }
    if (!p.ground) {
      // Still standing on something right below the feet?
      for (const b of L.solids) {
        if (!b.off && p.vy <= 0 && Math.abs(p.y - b.y1) < 0.02 && p.x + HW - 0.02 > b.x0 && p.x - HW + 0.02 < b.x1) { p.ground = b; p.y = b.y1; p.vy = 0; break; }
      }
    }
  }
  if (p.ground) {
    p.coyote = 0.1;
    if (!wasGround) { p.land = 1; puffs.emit(p.x, p.y + 0.05, 0, 6, 1.4); }
    if (p.ground.kind === 'cracked' && p.ground.t == null) p.ground.t = 0;
  }
  if (p.y < -9 && st.mode === 'playing' && !st.cut) fall();

  // Coins
  for (const c of L.coins) {
    if (c.taken) continue;
    c.mesh.rotation.y = st.t * 3 + c.x;
    if (Math.abs(c.x - p.x) < 0.6 && c.y > p.y - 0.2 && c.y < p.y + PH + 0.3) takeCoin(c);
  }

  // Hazards
  for (const hz of L.hazards) {
    if (overlap(p.x - HW + 0.08, p.y + 0.05, p.x + HW - 0.08, p.y + PH - 0.1, hz)) hurt(hz.x != null ? hz.x : (hz.x0 + hz.x1) / 2);
  }

  // Enemies
  for (const e of L.enemies) {
    if (!e.alive) {
      if (e.dead > 0) {
        e.dead += dt;
        e.mesh.scale.y = Math.max(0.05, 0.85 * (1 - e.dead * 4));
        if (e.dead > 0.5) { e.mesh.visible = false; e.shadow.visible = false; e.dead = -1; }
      }
      continue;
    }
    e.t += dt * 6;
    e.x += e.dir * e.speed * dt;
    if (e.x < e.x0) { e.x = e.x0; e.dir = 1; }
    if (e.x > e.x1) { e.x = e.x1; e.dir = -1; }
    e.mesh.position.set(e.x, e.y, 0);
    e.mesh.rotation.y = e.dir > 0 ? 0 : Math.PI;
    e.shadow.position.set(e.x, e.y + 0.02, 0);
    walkBear(e.mesh, e.t, 1);
    if (control && overlap(p.x - HW, p.y, p.x + HW, p.y + PH, { x0: e.x - e.hw, x1: e.x + e.hw, y0: e.y, y1: e.y + e.h })) {
      if (p.vy < 0 && p.prevY > e.y + e.h * 0.45) { killEnemy(e, 'stomp'); p.vy = keys.jump ? 14 : 10; p.bounced = true; }
      else hurt(e.x);
    }
  }

  // Snowballs
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i];
    b.life -= dt;
    b.vy -= 14 * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    let gone = b.life <= 0;
    for (const s of L.solids) {
      if (s.off || !overlap(b.x - 0.15, b.y - 0.15, b.x + 0.15, b.y + 0.15, s)) continue;
      if (b.vy < 0 && b.y - b.vy * dt >= s.y1 - 0.05 && b.bounced < 2) { b.y = s.y1 + 0.15; b.vy = 5; b.bounced++; }
      else gone = true;
    }
    for (const e of L.enemies) {
      if (e.alive && Math.abs(b.x - e.x) < e.hw + 0.2 && b.y > e.y && b.y < e.y + e.h + 0.2) { killEnemy(e, 'ball'); gone = true; break; }
    }
    const bo = L.boss;
    if (bo && bo.state !== 'wait' && bo.hp > 0 && Math.abs(b.x - bo.x) < bo.hw + 0.2 && b.y > bo.y && b.y < bo.y + bo.h) { hitBoss('ball'); gone = true; }
    b.mesh.position.set(b.x, b.y, 0);
    if (gone) { puffs.emit(b.x, b.y, 0, 6, 2); world.remove(b.mesh); balls.splice(i, 1); }
  }

  // Checkpoints
  for (const c of L.checkpoints) {
    if (!c.done && p.x > c.x) { c.done = true; p.spawnX = c.x; c.flagM.color.setHex(0xffd166); sfx.check(); showBanner(T('moon.checkpoint'), 1200); }
  }

  updateBoss(dt);
  updateHorde(dt);

  // Goal: the igloo, the rocket or the summit
  if (st.mode === 'playing' && !st.cut) {
    if (L.rocket && st.bossKilled && p.x >= L.rocket.x - 1.2) startLaunch();
    else if (!L.def.boss && !L.def.bonus && p.x >= L.goalX) levelClear();
    if (L.summit && !L.summit.done && p.ground && p.y >= L.summit.y - 0.01 && p.x > L.summit.x - 3.5) plantFlag();
  }

  updateCut(dt);
  p.prevY = p.y;
}

function updateBoss(dt) {
  const b = L.boss;
  if (!b) return;
  const a = L.arena;
  if (!a.started && p.x > a.x0 + 3) {
    a.started = true;
    // Fighting the Big Bear: 5 hearts, a checkpoint at the arena door, storm and battle music.
    p.maxHearts = 5; p.hearts = 5;
    p.spawnX = a.x0 + 1;
    st.stormTarget = 1;
    setMusic('boss');
    L.arenaWalls[0].off = false; L.arenaWalls[1].off = false;
    L.camMin = a.x0 + 13; L.camMax = a.x0 + 15;
    b.state = 'walk';
    bossBar.hidden = false; bossFill.style.width = '100%';
    showBanner(T('moon.boss'), 2000);
    sfx.boss();
    st.shake = 0.4;
  }
  b.t += dt;
  if (b.inv > 0) b.inv -= dt;
  if (b.state === 'walk') {
    b.dir = p.x < b.x ? -1 : 1;
    b.vx = lerp(b.vx, b.dir * (b.hp <= 3 ? 3.4 : 2.4), dt * 2);
    b.jumpT -= dt;
    if (b.jumpT <= 0) { b.state = 'jump'; b.vy = 13; b.vx = b.dir * 3; b.jumpT = b.hp <= 3 ? 2.2 : 3.2; }
  }
  if (b.state === 'jump') {
    b.vy -= 30 * dt;
    b.y += b.vy * dt;
    if (b.y <= 0) {
      b.y = 0; b.vy = 0; b.state = 'walk';
      st.shake = 0.5; sfx.boss();
      puffs.emit(b.x, 0.2, 0, 24, 5);
      // Shock waves along the floor: jump over them.
      [-1, 1].forEach((d) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xffffff, { emissive: 0x9fdcff, emissiveIntensity: 0.7, transparent: true, opacity: 0.85 }));
        world.add(m);
        b.waves.push({ x: b.x + d * 1.5, d, life: 1.6, mesh: m });
      });
    }
  }
  if (b.state === 'walk' || b.state === 'jump') {
    b.x += b.vx * dt;
    b.x = clamp(b.x, a.x0 + 1.5, a.x1 - 1.5);
    if (st.mode === 'playing' && overlap(p.x - HW, p.y, p.x + HW, p.y + PH, { x0: b.x - b.hw, x1: b.x + b.hw, y0: b.y, y1: b.y + b.h })) {
      if (p.vy < 0 && p.prevY > b.y + b.h * 0.6) hitBoss('stomp');
      else hurt(b.x);
    }
  }
  for (let i = b.waves.length - 1; i >= 0; i--) {
    const w = b.waves[i];
    w.life -= dt; w.x += w.d * 8 * dt;
    w.mesh.position.set(w.x, 0, 0);
    w.mesh.scale.setScalar(1 + (1.6 - w.life) * 0.4);
    if (Math.abs(w.x - p.x) < 0.5 && p.y < 0.45) hurt(w.x - w.d);
    if (w.life <= 0) { world.remove(w.mesh); b.waves.splice(i, 1); }
  }
  if (b.state === 'dead') {
    b.dead += dt;
    b.mesh.rotation.z = Math.min(Math.PI / 2, b.dead * 2) * (b.dir > 0 ? 1 : -1);
    b.mesh.position.y = b.y - Math.max(0, b.dead - 1) * 2;
    if (b.dead > 2.5) { b.mesh.visible = false; b.shadow.visible = false; b.tag.visible = false; }
  } else {
    b.mesh.position.set(b.x, b.y, 0);
    b.mesh.rotation.y = b.dir > 0 ? 0 : Math.PI;
    walkBear(b.mesh, b.t * 5, b.state === 'wait' ? 0.1 : 1);
  }
  b.mesh.visible = b.mesh.visible && !(b.inv > 0 && Math.floor(b.inv * 16) % 2);
  if (b.state !== 'dead') b.mesh.visible = !(b.inv > 0 && Math.floor(b.inv * 16) % 2);
  b.shadow.position.set(b.x, 0.03, 0);
  b.tag.position.set(b.x, b.y + 3.6, 0);
}

function updateHorde(dt) {
  const h = L.horde;
  if (!h) return;
  if (st.cut !== 'launch') {
    h.x += h.speed * dt;
    h.x = Math.max(h.x, p.x - 14);
    if (st.mode === 'playing' && !st.cut && h.x > p.x - 0.6) { hurt(p.x - 2); h.x = p.x - 5; }
  } else h.x += h.speed * 0.7 * dt;
  for (const b of h.bears) {
    b.hop += dt * 9;
    const x = h.x - b.off;
    b.mesh.position.set(x, Math.abs(Math.sin(b.hop)) * 0.35, b.z);
    walkBear(b.mesh, b.hop, 1.4);
  }
}

/* Cutscenes ------------------------------------------------------------ */
function startLaunch() {
  st.cut = 'launch'; st.cutT = 0;
  p.vx = 0;
  showBanner(T('moon.launch'), 2200);
}
function plantFlag() {
  L.summit.done = true;
  st.cut = 'flag'; st.cutT = 0;
  p.vx = 0;
  L.summit.flagG.visible = true;
  sfx.egg();
}
function updateCut(dt) {
  if (!st.cut) return;
  st.cutT += dt;
  if (st.cut === 'launch') {
    const R = L.rocket;
    if (st.cutT < 0.6) { p.x = lerp(p.x, R.x, dt * 8); lofi.scale.setScalar(Math.max(0.01, 1 - st.cutT * 1.6)); }
    else { lofi.visible = false; p.hidden = true; }
    if (st.cutT > 0.8) {
      if (!R.launched) { R.launched = true; sfx.rocket(); st.shake = 1.2; R.vy = 0; R.mesh.userData.tag.visible = false; }
      R.vy += dt * (st.cutT < 1.6 ? 3 : 18);
      R.mesh.position.y += R.vy * dt;
      R.mesh.rotation.y += dt * 2;
      fire.emit(R.x, R.mesh.position.y + 0.3, 0, 6, 2, -1);
      puffs.emit(R.x, R.mesh.position.y + 0.3, 0, 3, 2.5, -0.4);
    }
    if (st.cutT > 3.6 && st.mode === 'playing') levelClear();
  } else if (st.cut === 'flag') {
    const S = L.summit;
    S.flagG.scale.y = Math.min(1, st.cutT * 1.4);
    S.flag.rotation.y = Math.sin(st.t * 3) * 0.15;
    S.spot.material.opacity = Math.max(0, 0.8 - st.cutT);
    if (st.cutT > 0.9 && !S.egg) {
      S.egg = true;
      showBanner(T('moon.eggFound'), 3200);
      stageEl.classList.add('flash');
      setTimeout(() => stageEl.classList.remove('flash'), 800);
    }
    if (st.cutT > 1) {
      // The wallet ticks up to 100 billion.
      const k = Math.min(1, (st.cutT - 1) / 3.2);
      st.wallet = Math.max(st.wallet, Math.floor(100e9 * k * k * k));
      sparks.emit(S.x + (Math.random() - 0.5) * 8, S.y + 7, (Math.random() - 0.5) * 3, 3, 1.5);
    }
    if (st.cutT > 5.4 && st.mode === 'playing') { st.wallet = 100e9; eggEnding(); }
  }
}

/* ------------------------------------------------------------------ */
/* Lofi animation and camera                                           */
/* ------------------------------------------------------------------ */
const camPos = new THREE.Vector3(3, 3, 14);
const camLook = new THREE.Vector3();
let walkAmt = 0;
function animateLofi(dt) {
  if (p.hidden) return;
  lofi.position.set(p.x, p.y, 0);
  const speed = Math.abs(p.vx);
  const target = st.mode === 'menu' ? 0.35 : p.face > 0 ? Math.PI / 2 - 0.75 : -Math.PI / 2 + 0.75;
  lofiTurn.rotation.y += (target - lofiTurn.rotation.y) * Math.min(1, dt * 14);
  walkAmt = lerp(walkAmt, p.ground ? Math.min(1, speed / 5) : 0, dt * 10);
  p.phase += speed * dt * 2.1;
  const sw = Math.sin(p.phase) * 0.75 * walkAmt;
  let legL = sw, legR = -sw, armL = -sw * 0.6, armR = sw * 0.6;
  if (!p.ground && st.mode !== 'menu') {
    // In the air: knees up, arms up.
    const up = p.vy > 0 ? 1 : 0.6;
    legL = -0.55 * up; legR = 0.3 * up; armL = -0.95 * up; armR = -0.75 * up;
  }
  if (st.mode === 'menu') {
    armL = Math.sin(st.t * 1.6) * 0.1; armR = -armL;
  } else if (speed < 0.5 && p.ground) {
    armL = Math.sin(st.t * 2) * 0.06; armR = -armL;
  }
  if (p.throwT > 0) armR = -1.3 + (0.25 - p.throwT) * 6;
  const k = Math.min(1, dt * 18);
  pose.uLegL.value = lerp(pose.uLegL.value, legL, k);
  pose.uLegR.value = lerp(pose.uLegR.value, legR, k);
  pose.uArmL.value = lerp(pose.uArmL.value, armL, k);
  pose.uArmR.value = lerp(pose.uArmR.value, armR, k);
  // Bob, squash on landing, lean when running
  if (p.land > 0) p.land = Math.max(0, p.land - dt * 5);
  const bob = p.ground ? Math.abs(Math.sin(p.phase)) * 0.06 * walkAmt + Math.sin(st.t * 2.2) * 0.012 : 0;
  lofiBody.position.y = bob;
  lofiBody.scale.set(1 + p.land * 0.12, 1 - p.land * 0.16, 1 + p.land * 0.12);
  lofiBody.rotation.z = -p.vx * 0.012;
  lofi.visible = !(p.inv > 0 && Math.floor(p.inv * 14) % 2) && !p.hidden;
  // Shadow on whatever is below
  let gy = -50;
  for (const b of L.solids) if (!b.off && b.kind !== 'wall' && p.x > b.x0 && p.x < b.x1 && b.y1 <= p.y + 0.05 && b.y1 > gy) gy = b.y1;
  lofiShadow.visible = gy > -50 && !p.hidden;
  lofiShadow.position.set(p.x, gy + 0.02, 0);
  const sc = Math.max(0.3, 1.3 - (p.y - gy) * 0.15);
  lofiShadow.scale.set(sc, 1, sc * 0.6);
}

function updateCamera(dt) {
  let tx, ty, dist = 11.5;
  if (st.mode === 'menu') {
    const wide = camera.aspect > 1.2;
    tx = p.x + (wide ? 2.2 : 0); ty = wide ? 1.3 : -1.8; dist = wide ? 7 : 9;
  } else if (st.cut === 'launch' && L.rocket.launched) {
    tx = L.rocket.x; ty = Math.max(3, L.rocket.mesh.position.y - 1); dist = 16;
  } else if (st.cut === 'flag') {
    tx = L.summit.x + 1; ty = L.summit.y + 2.2; dist = 11;
  } else {
    tx = clamp(p.x + p.face * 1.8, L.camMin, L.camMax);
    ty = Math.max(2.6, p.y * 0.7 + 2.4);
    if (L.arena && L.arena.started && !st.bossKilled) { tx = (L.arena.x0 + L.arena.x1) / 2; ty = 4; dist = 19; }
  }
  const k = Math.min(1, dt * 4);
  camPos.x = lerp(camPos.x, tx, k);
  camPos.y = lerp(camPos.y, ty + 1.2, k);
  camPos.z = lerp(camPos.z, dist, k * 0.6);
  camera.position.copy(camPos);
  if (st.shake > 0) {
    st.shake = Math.max(0, st.shake - dt);
    camera.position.x += (Math.random() - 0.5) * st.shake * 0.6;
    camera.position.y += (Math.random() - 0.5) * st.shake * 0.6;
  }
  camLook.set(camPos.x, camPos.y - 1.3, 0);
  camera.lookAt(camLook);
  if (L && L.sky) L.sky.position.x = camPos.x;
  // Snow follows the camera
  if (snow.visible) {
    for (let i = 0; i < SNOW; i++) {
      snowPos[i * 3 + 1] -= dt * (1.2 + (i % 5) * 0.25);
      snowPos[i * 3] += Math.sin(st.t + i) * dt * 0.3;
      if (snowPos[i * 3 + 1] < camPos.y - 14) snowPos[i * 3 + 1] += 30;
      const rx = snowPos[i * 3] - camPos.x;
      if (rx < -30) snowPos[i * 3] += 60; else if (rx > 30) snowPos[i * 3] -= 60;
    }
    snowGeo.attributes.position.needsUpdate = true;
  }
}

/* ------------------------------------------------------------------ */
/* HUD and screens                                                      */
/* ------------------------------------------------------------------ */
const ui = {
  hud: $('hud'), pad: $('pad'), wallet: $('hud-wallet'), coins: $('hud-coins'), hearts: $('hud-hearts'),
  level: $('hud-level'), time: $('hud-time'), banner: $('banner'),
  menu: $('screen-menu'), pause: $('screen-pause'), result: $('screen-result'), rotate: $('screen-rotate')
};
const bossBar = $('boss-bar');
const bossFill = $('boss-fill');
const fmtMoney = (v) => '$' + Math.floor(v).toLocaleString('en-US');
const fmtTime = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
let hudCache = '';
function updateHud() {
  const def = L.def;
  const s = [st.wallet, st.coins, p.hearts, p.maxHearts, Math.floor(st.t)].join('|');
  if (s === hudCache) return;
  hudCache = s;
  ui.wallet.textContent = fmtMoney(st.wallet);
  ui.coins.textContent = st.coins + '/' + L.coinTotal;
  ui.hearts.textContent = '❤️'.repeat(Math.max(0, p.hearts)) + '🤍'.repeat(Math.max(0, p.maxHearts - p.hearts));
  ui.level.textContent = def.bonus ? '🌕 ' + T('moon.bonusShort') : T('moon.level') + ' ' + def.n;
  ui.time.textContent = fmtTime(st.t);
}
function bumpCoins() {
  ui.wallet.parentElement.classList.remove('bump');
  void ui.wallet.parentElement.offsetWidth;
  ui.wallet.parentElement.classList.add('bump');
}
let bannerTimer = 0;
function showBanner(text, ms) {
  ui.banner.textContent = text;
  ui.banner.classList.remove('show');
  void ui.banner.offsetWidth;
  ui.banner.style.animationDuration = (ms || 1800) + 'ms';
  ui.banner.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => ui.banner.classList.remove('show'), ms || 1800);
}

function setScreen(name) {
  ui.menu.hidden = name !== 'menu';
  ui.pause.hidden = name !== 'paused';
  ui.result.hidden = name !== 'result';
  const inGame = name === 'playing' || name === 'paused';
  ui.hud.hidden = !(inGame || name === 'result');
  ui.pad.hidden = !(isTouch && name === 'playing');
  stageEl.classList.toggle('in-game', inGame);
  if (name !== 'playing') Object.keys(keys).forEach((k) => { keys[k] = false; });
  checkRotate();
}

/* Progress: which levels are open, best wallet per level */
function progress() {
  let unlocked = 1, best = [0, 0, 0, 0];
  try {
    unlocked = Math.max(1, Math.min(4, Number(localStorage.getItem('mg-moon-unlocked')) || 1));
    const b = JSON.parse(localStorage.getItem('mg-moon-best') || '[]');
    if (Array.isArray(b)) best = [0, 1, 2, 3].map((i) => Number(b[i]) || 0);
  } catch (e) {}
  return { unlocked, best };
}
function saveProgress(unlocked, best) {
  try {
    localStorage.setItem('mg-moon-unlocked', String(unlocked));
    localStorage.setItem('mg-moon-best', JSON.stringify(best));
  } catch (e) {}
}

function renderLevels() {
  const pr = progress();
  const box = $('levels');
  box.innerHTML = '';
  LEVELS.forEach((def, i) => {
    const open = i < pr.unlocked;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'level-card theme-' + def.theme + (open ? '' : ' locked') + (def.bonus ? ' bonus' : '');
    b.disabled = !open;
    const num = def.bonus ? '🌕' : String(def.n);
    const title = def.bonus ? T('moon.bonus') : T(def.key);
    const sub = !open ? '🔒 ' + T(def.bonus ? 'moon.lockedBonus' : 'moon.locked')
      : def.bonus ? T('moon.bonusDesc')
      : pr.best[i] ? T('moon.best') + ' ' + fmtMoney(pr.best[i]) : T(def.key + 'Desc');
    b.innerHTML = '<span class="lv-num"></span><span class="lv-text"><b></b><small></small></span>';
    b.querySelector('.lv-num').textContent = num;
    b.querySelector('b').textContent = (def.bonus ? '' : T('moon.level') + ' ' + def.n + ' · ') + title;
    b.querySelector('small').textContent = sub;
    if (open) b.addEventListener('click', () => startLevel(i));
    box.appendChild(b);
  });
  const total = pr.best.slice(0, 3).reduce((a, v) => a + v, 0);
  $('menu-total').textContent = fmtMoney(total);
}

function toMenu() {
  st.mode = 'menu';
  st.cut = null;
  exitFull();
  buildLevel(LEVELS[0]);
  Object.assign(p, { x: 0, y: 0, vx: 0, vy: 0, face: 1, ground: null, inv: 0, hidden: false, throwT: 0 });
  lofi.visible = true; lofi.scale.setScalar(1);
  bossBar.hidden = true;
  st.storm = 0; st.stormTarget = 0;
  setMusic(ac ? 'calm' : null);
  camPos.set(2.6, 2.6, 7.5);
  renderLevels();
  setScreen('menu');
}

/* Results ------------------------------------------------------------- */
let lastRun = null;
const saveBtn = $('btn-save'), saveMsg = $('result-save');
let nextAction = null;

function stat(label, value) {
  return '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>';
}

function levelClear() {
  if (st.mode !== 'playing') return;
  st.mode = 'over';
  setMusic(null);
  sfx.clear();
  const def = L.def;
  const timeBonus = Math.max(0, Math.floor((def.par - st.t) * 20));
  const heartBonus = p.hearts * 500;
  st.wallet += timeBonus + heartBonus;
  const pr = progress();
  const i = st.level;
  pr.best[i] = Math.max(pr.best[i], Math.floor(st.wallet));
  const unlocked = Math.max(pr.unlocked, i + 2);
  saveProgress(Math.min(4, unlocked), pr.best);
  const total = pr.best.slice(0, 3).reduce((a, v) => a + v, 0);
  $('result-title').textContent = def.boss ? T('moon.escaped') : T('moon.clear');
  $('result-big').textContent = fmtMoney(st.wallet);
  $('result-stats').innerHTML =
    stat('🪙 ' + T('moon.coins'), st.coins + '/' + L.coinTotal) +
    stat('🐻 ' + T('moon.stomped'), st.kills) +
    stat('⏱ ' + T('moon.time'), fmtTime(st.t));
  $('result-note').textContent = T('moon.total') + ' ' + fmtMoney(total);
  $('btn-next-label').textContent = def.boss ? T('moon.toMoon') : T('moon.next');
  nextAction = () => startLevel(i + 1);
  setTimeout(() => { if (st.mode === 'over') setScreen('result'); }, 400);
  lastRun = { score: Math.min(10000000, total), ms: Math.round(performance.now() - st.started) };
  submitRun(false);
}

function fail() {
  if (st.mode !== 'playing') return;
  st.mode = 'over';
  sfx.fail();
  p.vy = 10; p.vx = 0;
  $('result-title').textContent = T('moon.rekt');
  $('result-big').textContent = fmtMoney(st.wallet);
  $('result-stats').innerHTML =
    stat('🪙 ' + T('moon.coins'), st.coins + '/' + L.coinTotal) +
    stat('🐻 ' + T('moon.stomped'), st.kills) +
    stat('⏱ ' + T('moon.time'), fmtTime(st.t));
  $('result-note').textContent = T('moon.failNote');
  $('btn-next-label').textContent = T('moon.retry');
  const i = st.level;
  nextAction = () => startLevel(i);
  lastRun = null;
  saveBtn.hidden = true; saveMsg.textContent = '';
  setTimeout(() => setScreen('result'), 1200);
}

function eggEnding() {
  st.mode = 'over';
  $('result-title').textContent = T('moon.eggTitle');
  $('result-big').textContent = '$100,000,000,000';
  $('result-stats').innerHTML = stat('🏔 ' + T('moon.mountain'), '✅') + stat('🚩 ' + T('moon.flag'), '100B MC') + stat('⏱ ' + T('moon.time'), fmtTime(st.t));
  $('result-note').textContent = T('moon.eggNote');
  $('btn-next-label').textContent = T('moon.playAgain');
  nextAction = () => toMenu();
  lastRun = null;
  saveBtn.hidden = true; saveMsg.textContent = '';
  try { localStorage.setItem('mg-moon-egg', '1'); } catch (e) {}
  setScreen('result');
  stageEl.classList.add('egg');
}

function submitRun(fromButton) {
  const auth = window.MG_AUTH;
  saveBtn.hidden = true;
  if (!auth || !lastRun || lastRun.score <= 0) { saveMsg.textContent = ''; return; }
  if (!auth.user()) {
    saveMsg.textContent = T('surf.guestNote');
    saveBtn.hidden = false;
    if (fromButton) auth.submitScore('moon', lastRun.score, lastRun.ms);
    return;
  }
  saveMsg.textContent = T('surf.saving');
  auth.submitScore('moon', lastRun.score, lastRun.ms).then((r) => {
    saveMsg.textContent = r && r.saved ? T('surf.saved') : T('surf.notSaved');
    if (r && r.saved) lastRun.score = 0;
  });
}
saveBtn.addEventListener('click', () => submitRun(true));
document.addEventListener('mg:signed-in', (e) => {
  if (!lastRun || lastRun.score <= 0 || ui.result.hidden) return;
  if (e.detail && e.detail.saved) { saveBtn.hidden = true; saveMsg.textContent = T('surf.saved'); lastRun.score = 0; }
});

$('btn-badge').addEventListener('click', () => { if (window.MG_BADGE) window.MG_BADGE.open(); });
$('btn-next').addEventListener('click', () => { stageEl.classList.remove('egg'); if (nextAction) nextAction(); });
$('btn-levels').addEventListener('click', () => { stageEl.classList.remove('egg'); toMenu(); });

/* Pause, sound, full screen ------------------------------------------ */
function pause() { if (st.mode !== 'playing') return; st.mode = 'paused'; setScreen('paused'); if (musicBus) musicBus.gain.setTargetAtTime(soundOn ? 0.15 : 0, ac.currentTime, 0.2); }
function resume() { if (st.mode !== 'paused') return; st.mode = 'playing'; setScreen('playing'); last = performance.now(); if (musicBus) musicBus.gain.setTargetAtTime(soundOn ? 0.55 : 0, ac.currentTime, 0.2); }
$('btn-pause').addEventListener('click', () => { if (st.mode === 'playing') pause(); else if (st.mode === 'paused') resume(); });
$('btn-resume').addEventListener('click', resume);
$('btn-restart').addEventListener('click', () => startLevel(st.level));
$('btn-quit').addEventListener('click', toMenu);
function paintSound() { $('btn-sound').textContent = soundOn ? '🔊' : '🔇'; }
$('btn-sound').addEventListener('click', () => {
  soundOn = !soundOn;
  localStorage.setItem('mg-moon-sound', soundOn ? 'on' : 'off');
  paintSound();
  if (musicBus) musicBus.gain.setTargetAtTime(soundOn ? 0.55 : 0, ac.currentTime, 0.1);
  if (soundOn) sfx.coin();
});
paintSound();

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
function exitFull() {
  const ex = document.exitFullscreen || document.webkitExitFullscreen;
  if ((document.fullscreenElement || document.webkitFullscreenElement) && ex) {
    const pr = ex.call(document);
    if (pr && pr.catch) pr.catch(() => {});
  }
}
function checkRotate() {
  const portrait = window.innerHeight > window.innerWidth;
  const need = isTouch && portrait && stageEl.classList.contains('in-game');
  ui.rotate.hidden = !need;
  if (need && st.mode === 'playing') pause();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && st.mode === 'playing' && isTouch) pause(); resize(); });

/* Input: keyboard and the see-through buttons ------------------------- */
const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', KeyF: 'throw', KeyJ: 'throw', KeyK: 'throw'
};
function press(k, down) {
  if (k === 'jump' && down && !keys.jump) p.buffer = 0.13;
  if (k === 'throw' && down && st.mode === 'playing' && !st.cut) throwBall();
  keys[k] = down;
}
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyP') { if (st.mode === 'playing') pause(); else if (st.mode === 'paused') resume(); return; }
  const k = KEYMAP[e.code];
  if (!k || st.mode !== 'playing') return;
  e.preventDefault();
  if (!e.repeat) press(k, true);
});
window.addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) press(k, false); });

// Each finger holds one button; sliding a finger between ◀ and ▶ switches.
const fingers = new Map();
function keyAt(x, y) {
  const el = document.elementFromPoint(x, y);
  const b = el && el.closest && el.closest('.pad-btn');
  return b ? b.dataset.key : null;
}
function refreshPad() {
  const held = new Set(fingers.values());
  ['left', 'right', 'jump', 'throw'].forEach((k) => {
    const on = held.has(k);
    if (on !== keys[k]) press(k, on);
    const el = ui.pad.querySelector('[data-key="' + k + '"]');
    if (el) el.classList.toggle('on', on);
  });
}
ui.pad.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const k = keyAt(e.clientX, e.clientY);
  if (!k) return;
  fingers.set(e.pointerId, k);
  refreshPad();
});
ui.pad.addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId)) return;
  const k = keyAt(e.clientX, e.clientY);
  const cur = fingers.get(e.pointerId);
  if (k && k !== cur && (k === 'left' || k === 'right') && (cur === 'left' || cur === 'right')) { fingers.set(e.pointerId, k); refreshPad(); }
});
['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => ui.pad.addEventListener(ev, (e) => {
  if (!fingers.delete(e.pointerId)) return;
  refreshPad();
}));
ui.pad.addEventListener('contextmenu', (e) => e.preventDefault());

const stormFog = new THREE.Color(0x4a1418), stormBg = new THREE.Color(0x3a0c12), tmpC = new THREE.Color();
const sunWhite = new THREE.Color(0xffffff), sunRed = new THREE.Color(0xff7a5a);
function updateStorm(dt) {
  if (!L || !L.stormSky) return;
  st.storm = (st.storm || 0) + ((st.stormTarget || 0) - (st.storm || 0)) * Math.min(1, dt * 0.8);
  const k = st.storm;
  L.stormSky.material.opacity = k;
  L.stormSky.position.x = camPos.x;
  scene.fog.color.copy(tmpC.setHex(L.th.fog)).lerp(stormFog, k);
  scene.background.copy(tmpC.setStyle(L.th.sky[1])).lerp(stormBg, k);
  sun.color.copy(sunWhite).lerp(sunRed, k);
  // Lightning now and then
  if (k > 0.7 && st.mode === 'playing' && Math.random() < dt * 0.25) { st.flash = 1; sfx.thunder(); }
  st.flash = Math.max(0, (st.flash || 0) - dt * 3);
  hemi.intensity = L.th.hemi * (1 - 0.35 * k) + st.flash * 2.5;
}

/* ------------------------------------------------------------------ */
/* Main loop                                                            */
/* ------------------------------------------------------------------ */
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 1 / 20) dt = 1 / 20;
  if (dt < 0) dt = 0;
  if (!L) return;
  if (st.mode === 'menu') {
    st.t += dt;
    p.ground = L.solids[0];
    for (const e of L.enemies) { e.t += dt * 6; e.x += e.dir * e.speed * dt; if (e.x < e.x0 || e.x > e.x1) e.dir *= -1; e.mesh.position.set(e.x, e.y, 0); e.mesh.rotation.y = e.dir > 0 ? 0 : Math.PI; e.shadow.position.set(e.x, e.y + 0.02, 0); walkBear(e.mesh, e.t, 1); }
    for (const c of L.coins) c.mesh.rotation.y = st.t * 3 + c.x;
  } else if (st.mode === 'playing' || st.mode === 'over') {
    update(dt);
    if (st.mode === 'playing' || st.cut) updateHud();
  }
  if (st.mode !== 'paused') {
    for (let i = pops.length - 1; i >= 0; i--) {
      const q = pops[i];
      q.t += dt; q.s.position.y += dt * 1.4; q.s.material.opacity = 1 - q.t;
      if (q.t > 1) { world.remove(q.s); q.s.material.map.dispose(); q.s.material.dispose(); pops.splice(i, 1); }
    }
    puffs.update(dt); sparks.update(dt); fire.update(dt);
    updateStorm(dt);
    if (L.earth) { L.earth.rotation.y += dt * 0.05; L.earth.position.x = camPos.x + 22; }
    if (L.sun) L.sun.position.x = camPos.x + 40;
    if (L.goalFlag) L.goalFlag.rotation.y = Math.sin(st.t * 3) * 0.2;
    if (lofiReady) animateLofi(dt);
    updateCamera(dt);
  }
  renderer.render(scene, camera);
}

/* Boot */
window.addEventListener('mg:lang', () => { if (st.mode === 'menu') renderLevels(); hudCache = ''; });
resize();
toMenu();
// Redraw the level once the game font is in, so signs and flags use it.
if (document.fonts && document.fonts.load) document.fonts.load('900 40px Gluten').then(() => { if (st.mode === 'menu') toMenu(); }).catch(() => {});
loadLofi().catch((e) => console.error('Lofi model failed to load', e));
requestAnimationFrame(frame);

// For testing in the browser console.
window.__moon = { st, p, keys, get L() { return L; }, startLevel, press, toMenu, levelClear, hurt, hitBoss, LEVELS, camera, get music() { return musicName; } };
