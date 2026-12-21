// @ts-check
import * as THREE from 'three';

/** Chop the tiny furious pinscher, and the municipal inspector drone. Both face +X. */

const lam = (opts) => new THREE.MeshLambertMaterial(opts);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
/** @param {THREE.Object3D} parent @param {THREE.BufferGeometry} geo @param {THREE.Material} mat */
function add(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

export function buildDog() {
  const black = lam({ color: '#161616' }), tan = lam({ color: '#a0522d' }), eye = lam({ color: '#ffffff' });
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.3;
  root.add(body);
  add(body, box(0.42, 0.17, 0.16), black);
  add(body, box(0.1, 0.12, 0.14), tan, 0.18, -0.04, 0);
  const head = new THREE.Group();
  head.position.set(0.25, 0.12, 0);
  body.add(head);
  add(head, box(0.14, 0.12, 0.12), black);
  add(head, box(0.1, 0.06, 0.07), tan, 0.1, -0.025, 0);
  add(head, box(0.02, 0.02, 0.02), black, 0.15, -0.01, 0);
  for (const s of [-1, 1]) {
    add(head, box(0.03, 0.13, 0.04), black, -0.02, 0.11, s * 0.045).rotation.z = -0.25; // pointy ears, always alert
    add(head, box(0.02, 0.025, 0.025), eye, 0.07, 0.025, s * 0.04);
  }
  const tail = add(body, box(0.13, 0.03, 0.03), black, -0.25, 0.08, 0);
  tail.rotation.z = 0.9;
  const legs = [];
  for (const [x, z] of [[0.15, 0.06], [0.15, -0.06], [-0.15, 0.06], [-0.15, -0.06]]) {
    const p = new THREE.Group();
    p.position.set(x, -0.05, z);
    body.add(p);
    add(p, box(0.045, 0.26, 0.045), tan, 0, -0.12, 0);
    legs.push(p);
  }
  return { root, body, head, tail, legs };
}

/** @param {ReturnType<typeof buildDog>} rig @param {number} phase @param {number} amount 0..1 @param {boolean} sitting */
export function animateDog(rig, phase, amount, sitting) {
  const sw = Math.sin(phase) * 0.9 * amount;
  rig.legs[0].rotation.z = sw; rig.legs[3].rotation.z = sw;
  rig.legs[1].rotation.z = -sw; rig.legs[2].rotation.z = -sw;
  rig.tail.rotation.x = Math.sin(phase * 2.5) * 0.5;
  rig.body.position.y = sitting ? 0.22 : 0.3 + Math.abs(Math.cos(phase)) * 0.03 * amount;
  rig.body.rotation.z = sitting ? 0.35 : 0;
  if (sitting) for (const l of rig.legs) l.rotation.z = 0;
}

export function buildDrone() {
  const shell = lam({ color: '#f2f2f2' }), dark = lam({ color: '#2b2f36' }), stripe = lam({ color: '#1d70b8' });
  const red = lam({ color: '#ff2a2a', emissive: '#ff0000' }), blue = lam({ color: '#2a6bff', emissive: '#0040ff' });
  const rotorMat = lam({ color: '#333333', transparent: true, opacity: 0.55 });
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  add(body, box(0.7, 0.22, 0.7), shell);
  add(body, box(0.72, 0.06, 0.72), stripe, 0, -0.02, 0);
  add(body, box(0.32, 0.12, 0.32), dark, 0, 0.16, 0);
  add(body, new THREE.SphereGeometry(0.1, 8, 6), dark, 0.25, -0.16, 0); // the camera. It sees everything.
  for (const a of [Math.PI / 4, -Math.PI / 4]) add(body, box(1.5, 0.05, 0.08), dark).rotation.y = a;
  const rotors = [];
  for (const [x, z] of [[0.53, 0.53], [0.53, -0.53], [-0.53, 0.53], [-0.53, -0.53]]) {
    const r = add(body, new THREE.CylinderGeometry(0.34, 0.34, 0.02, 10), rotorMat, x, 0.1, z);
    r.castShadow = false;
    rotors.push(r);
  }
  add(body, box(0.1, 0.08, 0.1), red, 0.3, 0.08, -0.2);
  add(body, box(0.1, 0.08, 0.1), blue, 0.3, 0.08, 0.2);
  return { root, body, rotors, red, blue };
}

/** A wild boar from the Carmel: a hairy barrel on short legs, tusks first. Faces +X. */
export function buildBoar() {
  const fur = lam({ color: '#4a3526', flatShading: true }), dark = lam({ color: '#2b1e15' }), tusk = lam({ color: '#f2ead8' }), snout = lam({ color: '#c98b7a' });
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.55;
  root.add(body);
  add(body, new THREE.SphereGeometry(0.5, 8, 6).scale(1.5, 0.95, 0.85), fur);
  add(body, box(0.9, 0.18, 0.1), dark, 0, 0.42, 0); // the bristly ridge
  const head = new THREE.Group();
  head.position.set(0.72, 0.05, 0);
  body.add(head);
  add(head, new THREE.ConeGeometry(0.33, 0.6, 7).rotateZ(-Math.PI / 2), fur, 0.2, 0, 0);
  add(head, new THREE.CylinderGeometry(0.1, 0.1, 0.08, 8).rotateZ(Math.PI / 2), snout, 0.5, 0, 0);
  for (const s of [-1, 1]) {
    add(head, box(0.04, 0.16, 0.04), tusk, 0.38, -0.02, s * 0.12).rotation.z = 0.5;
    add(head, box(0.1, 0.16, 0.04), dark, -0.02, 0.28, s * 0.16).rotation.x = s * 0.4;
  }
  const legs = [];
  for (const [x, z] of [[0.45, 0.22], [0.45, -0.22], [-0.45, 0.22], [-0.45, -0.22]]) {
    const p = new THREE.Group();
    p.position.set(x, -0.25, z);
    add(p, box(0.13, 0.4, 0.13), dark, 0, -0.18, 0);
    body.add(p);
    legs.push(p);
  }
  return { root, body, head, legs };
}

/** @param {ReturnType<typeof buildBoar>} rig */
export function animateBoar(rig, phase, amount, fallen) {
  const sw = Math.sin(phase) * 0.8 * amount;
  rig.legs[0].rotation.z = sw; rig.legs[3].rotation.z = sw;
  rig.legs[1].rotation.z = -sw; rig.legs[2].rotation.z = -sw;
  rig.body.rotation.x = fallen ? Math.PI / 2 : 0;
  rig.body.position.y = fallen ? 0.45 : 0.55 + Math.abs(Math.cos(phase)) * 0.04 * amount;
  rig.head.rotation.z = amount > 0.8 ? -0.25 : 0; // head down when charging
}
