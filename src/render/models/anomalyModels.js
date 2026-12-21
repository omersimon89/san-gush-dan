// @ts-check
import * as THREE from 'three';

/**
 * What's really in Petah Tikva: dinosaurs (a T-Rex and raptors from one theropod builder, a long-neck),
 * aliens, and hovering UFOs. Low-poly boxes and spheres, facing +X, feet on y = 0.
 * Each builder returns a rig of named parts; animateDino / animateAlien / animateUfo pose them.
 */

const mats = new Map();
/** One cached Lambert material per color (+ emissive). */
function mat(color, emissive = null, extra = {}) {
  const key = color + (emissive ?? '') + JSON.stringify(extra);
  if (!mats.has(key)) mats.set(key, new THREE.MeshLambertMaterial({ color, flatShading: true, ...(emissive ? { emissive, emissiveIntensity: 0.9 } : {}), ...extra }));
  return mats.get(key);
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
/** @param {THREE.Object3D} p */
function add(p, geo, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  p.add(o);
  return o;
}
/** A pivot group at (x, y, z) under `p`. */
function pivot(p, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; }

/** Shared by the T-Rex (scale 1) and the raptors (small, longer tail, striped). */
export function buildTheropod({ scale = 1, color = '#5f7d3a', belly = '#c9b77a', stripe = null, crest = false } = {}) {
  const skin = mat(color), under = mat(belly), dark = mat('#1b1b1b'), tooth = mat('#f4f1e6'), eye = mat('#ffd23f', '#ff9f1c');
  const root = new THREE.Group(), body = pivot(root, 0, 2.5, 0);
  root.scale.setScalar(scale);
  add(body, box(3.2, 1.8, 1.7), skin).rotation.z = 0.12;
  add(body, box(2.4, 0.5, 1.4), under, 0.2, -0.75, 0);
  if (stripe) for (let i = 0; i < 4; i++) add(body, box(0.25, 0.1, 1.74), mat(stripe), -1 + i * 0.6, 0.6, 0);
  // Neck + head (the jaw hinges), tiny arms.
  const head = pivot(body, 1.6, 0.8, 0);
  add(head, box(0.9, 1.1, 1.1), skin, 0.2, 0.2, 0).rotation.z = -0.4;
  add(head, box(1.6, 0.85, 1.05), skin, 1.0, 0.65, 0);
  for (const s of [-1, 1]) add(head, box(0.18, 0.18, 0.05), eye, 1.1, 0.9, s * 0.53);
  for (let i = 0; i < 5; i++) add(head, box(0.08, 0.16, 0.9), tooth, 0.5 + i * 0.28, 0.17, 0);
  if (crest) for (let i = 0; i < 4; i++) add(head, box(0.2, 0.35 - i * 0.05, 0.08), mat('#c0392b'), 0.4 - i * 0.25, 1.2, 0);
  const jaw = pivot(head, 0.4, 0.25, 0);
  add(jaw, box(1.4, 0.28, 0.95), under, 0.65, -0.12, 0);
  for (let i = 0; i < 4; i++) add(jaw, box(0.08, 0.14, 0.8), tooth, 0.3 + i * 0.28, 0.07, 0);
  for (const s of [-1, 1]) add(body, box(0.6, 0.16, 0.16), skin, 1.25, -0.35, s * 0.6).rotation.z = -0.9;
  // Tail: three segments, each a pivot so it can sway.
  const tail = [];
  let t = body, tx = -1.5;
  for (let i = 0; i < 3; i++) {
    const seg = pivot(t, tx, 0.1 - i * 0.05, 0), len = 1.5 - i * 0.2, th = 1.1 - i * 0.3;
    add(seg, box(len, th, th), skin, -len / 2, 0, 0);
    tail.push(seg); t = seg; tx = -len;
  }
  // Legs: thigh, shin, foot.
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = pivot(body, -0.3, -0.5, s * 0.75);
    add(hip, box(0.9, 1.3, 0.65), skin, 0, -0.55, 0);
    add(hip, box(0.5, 1.1, 0.45), skin, 0.1, -1.5, 0);
    add(hip, box(0.9, 0.22, 0.55), dark, 0.3, -1.98, 0);
    legs.push(hip);
  }
  return { kind: 'theropod', root, body, head, jaw, tail, legs, roar: 0 };
}

export function buildLongneck() {
  const skin = mat('#7b8fa1'), under = mat('#b9c4cc'), eye = mat('#111111');
  const root = new THREE.Group(), body = pivot(root, 0, 3.6, 0);
  add(body, box(4.4, 2.4, 2.4), skin);
  add(body, box(3.6, 0.5, 2.0), under, 0, -1.2, 0);
  const legs = [];
  for (const [x, z] of [[1.5, 0.85], [1.5, -0.85], [-1.5, 0.85], [-1.5, -0.85]]) {
    const hip = pivot(body, x, -0.9, z);
    add(hip, box(0.85, 2.7, 0.85), skin, 0, -1.35, 0);
    legs.push(hip);
  }
  // Neck: five segments up and forward; the head at the end.
  const neck = [];
  let p = body, nx = 2.0;
  for (let i = 0; i < 5; i++) {
    const seg = pivot(p, nx, i === 0 ? 0.6 : 0, 0);
    seg.rotation.z = i === 0 ? 0.55 : 0.12;
    add(seg, box(1.3, 0.75 - i * 0.07, 0.75 - i * 0.07), skin, 0.6, 0, 0);
    neck.push(seg); p = seg; nx = 1.2;
  }
  const head = pivot(p, 1.3, 0, 0);
  head.rotation.z = -1.0;
  add(head, box(1.0, 0.5, 0.6), skin, 0.4, 0, 0);
  for (const s of [-1, 1]) add(head, box(0.12, 0.12, 0.04), eye, 0.55, 0.12, s * 0.31);
  const tail = [];
  let t = body, tx = -2.2;
  for (let i = 0; i < 4; i++) {
    const seg = pivot(t, tx, i === 0 ? 0.2 : -0.05, 0), len = 1.6, th = 1.2 - i * 0.25;
    add(seg, box(len, th, th), skin, -len / 2, 0, 0);
    tail.push(seg); t = seg; tx = -len;
  }
  return { kind: 'longneck', root, body, head, jaw: null, neck, tail, legs, roar: 0 };
}

/** @param {any} rig @param {number} phase @param {number} amount 0..1 walking @param {boolean} stunned @param {number} time */
export function animateDino(rig, phase, amount, stunned, time) {
  const sw = Math.sin(phase) * 0.55 * amount;
  if (rig.kind === 'longneck') {
    rig.legs[0].rotation.z = sw; rig.legs[3].rotation.z = sw; rig.legs[1].rotation.z = -sw; rig.legs[2].rotation.z = -sw;
    for (let i = 1; i < rig.neck.length; i++) rig.neck[i].rotation.y = Math.sin(time * 0.6 + i) * 0.06;
  } else {
    rig.legs[0].rotation.z = sw; rig.legs[1].rotation.z = -sw;
    rig.body.position.y = 2.5 + Math.abs(Math.cos(phase)) * 0.12 * amount;
    rig.head.rotation.z = Math.sin(phase * 2) * 0.05 + rig.roar * 0.25;
    if (rig.jaw) rig.jaw.rotation.z = -0.08 - rig.roar * 0.7;
  }
  rig.tail.forEach((s, i) => (s.rotation.y = Math.sin(time * 2 + phase * 0.5 - i * 0.7) * 0.18));
  rig.body.rotation.x = stunned ? Math.sin(time * 18) * 0.12 + 0.35 : 0;
}

export function buildAlien() {
  const skin = mat('#8fe07a'), suit = mat('#5b6c80'), black = mat('#050505', null, { flatShading: false }), glow = mat('#c6ff5e', '#9bff3a');
  const root = new THREE.Group(), body = pivot(root, 0, 0.62, 0);
  add(body, box(0.24, 0.42, 0.34), suit, 0, 0.2, 0);
  const head = pivot(body, 0, 0.62, 0);
  add(head, new THREE.SphereGeometry(0.24, 10, 8), skin).scale.set(1, 1.25, 1);
  for (const s of [-1, 1]) add(head, new THREE.SphereGeometry(0.09, 8, 6), black, 0.17, 0.02, s * 0.1).scale.set(0.5, 0.8, 1.2);
  add(head, box(0.02, 0.22, 0.02), suit, -0.02, 0.36, 0);
  add(head, new THREE.SphereGeometry(0.05, 6, 5), glow, -0.02, 0.48, 0);
  const arms = [], legs = [];
  for (const s of [-1, 1]) {
    const a = pivot(body, 0, 0.38, s * 0.2);
    add(a, box(0.07, 0.48, 0.07), skin, 0, -0.24, 0);
    arms.push(a);
    const l = pivot(body, 0, 0, s * 0.08);
    add(l, box(0.08, 0.6, 0.08), suit, 0, -0.3, 0);
    legs.push(l);
  }
  return { root, body, head, arms, legs };
}

/** @param {ReturnType<typeof buildAlien>} rig @param {number} phase @param {number} amount @param {boolean} waving @param {boolean} down @param {number} time */
export function animateAlien(rig, phase, amount, waving, down, time) {
  const sw = Math.sin(phase) * 0.6 * amount;
  rig.legs[0].rotation.z = sw; rig.legs[1].rotation.z = -sw;
  rig.arms[0].rotation.z = -sw * 0.6;
  rig.arms[1].rotation.x = waving ? -2.6 + Math.sin(time * 9) * 0.3 : 0;
  rig.arms[1].rotation.z = waving ? 0 : sw * 0.6;
  rig.head.rotation.y = Math.sin(time * 1.3) * 0.3;
  rig.root.rotation.x = down ? Math.PI / 2 : 0;
}

export function buildUfo(beam = false) {
  const hull = mat('#b8c4cc'), rim = mat('#6c7a86'), dome = mat('#7fe7ff', '#2bd9ff', { transparent: true, opacity: 0.85 });
  const root = new THREE.Group(), disc = pivot(root, 0, 0, 0);
  add(disc, new THREE.SphereGeometry(4.4, 18, 8), hull).scale.set(1, 0.2, 1);
  add(disc, new THREE.CylinderGeometry(4.6, 4.6, 0.25, 18), rim);
  add(disc, new THREE.SphereGeometry(1.7, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), dome, 0, 0.5, 0);
  const lights = [];
  const colors = ['#ff3b3b', '#3bff6b', '#3b8bff', '#ffe23b'];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, m = new THREE.MeshBasicMaterial({ color: colors[i % 4] });
    lights.push(add(disc, new THREE.SphereGeometry(0.22, 6, 4), m, Math.cos(a) * 4.0, -0.25, Math.sin(a) * 4.0));
  }
  let ray = null;
  if (beam) {
    const g = new THREE.CylinderGeometry(1.2, 3.4, 1, 16, 1, true).translate(0, -0.5, 0);
    ray = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#b6ff9e', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    root.add(ray);
  }
  return { root, disc, lights, ray };
}

/** @param {ReturnType<typeof buildUfo>} rig @param {number} time @param {number} height above the ground */
export function animateUfo(rig, time, height) {
  rig.disc.rotation.y = time * 0.8;
  rig.disc.rotation.z = Math.sin(time * 0.9) * 0.05;
  rig.lights.forEach((l, i) => (l.visible = (Math.floor(time * 6) + i) % 3 !== 0));
  if (rig.ray) {
    rig.ray.scale.y = Math.max(0.1, height - 0.2);
    /** @type {any} */ (rig.ray.material).opacity = 0.14 + 0.1 * Math.sin(time * 5);
  }
}
