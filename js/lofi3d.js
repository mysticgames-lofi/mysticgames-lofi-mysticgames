/* Lofi the Yeti as a 3D model, shared by the games.
   The mesh (made from the front and back art) is in /games/moon/assets.
   Legs and arms move in the vertex shader; set the numbers in `pose`:
     legL, legR   swing forward/back (radians)
     legOut       spread both legs sideways
     crouch       0 standing .. 1 squat (knees bend forward)
     armL, armR   swing forward/back
     armOutL, armOutR  lift the arms out to the side
   Usage: const { mesh, pose } = await loadLofi3D(THREE, height); */

const BASE = '/games/moon/assets/';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export async function loadLofi3D(THREE, height) {
  const [buf, tex] = await Promise.all([
    fetch(BASE + 'lofi.bin').then((r) => r.arrayBuffer()),
    new THREE.TextureLoader().loadAsync(BASE + 'lofi-skin.webp')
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
    const leg = smooth(0.34, 0.25, y) * (y < 0.21 ? 1 : 1 - smooth(0.14, 0.16, ax));
    const side = smooth(-0.03, 0.03, x);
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

  const u = {
    uLeg: { value: new THREE.Vector3() },   // legL, legR, legOut
    uCrouch: { value: 0 },                  // 0 standing .. 1 deep squat
    uArm: { value: new THREE.Vector3() },   // armL, armR
    uArmOut: { value: new THREE.Vector3() } // armOutL, armOutR
  };
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aPart;
uniform vec3 uLeg;
uniform float uCrouch;
uniform vec3 uArm;
uniform vec3 uArmOut;
vec3 rotX(vec3 p, float a, vec2 pv) {
  p.yz -= pv; float c = cos(a), s = sin(a);
  p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z); p.yz += pv; return p;
}
vec3 rotZ(vec3 p, float a, vec2 pv) {
  p.xy -= pv; float c = cos(a), s = sin(a);
  p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y); p.xy += pv; return p;
}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
float wL = aPart.x, wR = aPart.y, aL = aPart.z, aR = aPart.w;
float legX = wL * uLeg.x + wR * uLeg.y;
float legZ = (wR - wL) * uLeg.z;
float armX = aL * uArm.x + aR * uArm.y;
float armZ = aR * uArmOut.y - aL * uArmOut.x;
objectNormal = rotZ(rotX(objectNormal, legX, vec2(0.0)), legZ, vec2(0.0));
objectNormal = rotZ(rotX(objectNormal, armX, vec2(0.0)), armZ, vec2(0.0));`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
// Squat: legs fold, everything above the hips comes down.
float legW = clamp(wL + wR, 0.0, 1.0);
float yLeg = transformed.y * (1.0 - 0.5 * uCrouch);
transformed.y = mix(transformed.y - 0.17 * uCrouch, yLeg, legW);
// Knees go forward, hips go back a little.
transformed.z += legW * uCrouch * 0.11 * sin(3.1416 * clamp(transformed.y / 0.17, 0.0, 1.0));
transformed.z -= (1.0 - legW) * uCrouch * 0.035;
transformed = rotZ(rotX(transformed, legX, vec2(0.30, 0.0)), legZ, vec2(sign(transformed.x) * 0.06, 0.32));
transformed = rotX(transformed, armX, vec2(0.62, 0.0));
transformed = rotZ(transformed, armZ, vec2(sign(transformed.x) * 0.16, 0.62));`);
  };
  const mesh = new THREE.Mesh(g, m);
  mesh.scale.setScalar(height);
  mesh.frustumCulled = false;

  const pose = { crouch: 0, legL: 0, legR: 0, legOut: 0, armL: 0, armR: 0, armOutL: 0, armOutR: 0 };
  // Call every frame after changing `pose`; k smooths the change (0..1).
  function apply(k = 1) {
    const L = u.uLeg.value, A = u.uArm.value, O = u.uArmOut.value;
    u.uCrouch.value += (pose.crouch - u.uCrouch.value) * k;
    L.x += (pose.legL - L.x) * k; L.y += (pose.legR - L.y) * k; L.z += (pose.legOut - L.z) * k;
    A.x += (pose.armL - A.x) * k; A.y += (pose.armR - A.y) * k; O.x += (pose.armOutL - O.x) * k; O.y += (pose.armOutR - O.y) * k;
  }
  return { mesh, pose, apply, material: m };
}
