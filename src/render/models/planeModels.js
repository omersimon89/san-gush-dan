// @ts-check
import * as THREE from 'three';

/**
 * Low-poly planes, built facing +X with the wheels on y = 0: the flyable prop plane and business jet, and the
 * big parked airliners at the terminal. Every part is a box / cylinder; a few shared materials per plane.
 */
const lam = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
const DARK = lam('#2b2d31'), GLASS = lam('#5f88a8'), TIRE = lam('#1b1b1b'), METAL = lam('#9aa1a8');

/** @param {THREE.Object3D} g @param {THREE.BufferGeometry} geo @param {THREE.Material} mat @param {number} x @param {number} y @param {number} z */
function part(g, geo, mat, x, y, z, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  g.add(m);
  return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
/** A cylinder lying along X. */
function tube(r1, r2, len, seg = 8) { const g = new THREE.CylinderGeometry(r1, r2, len, seg); g.rotateZ(-Math.PI / 2); return g; }

/** Three wheels: nose and two mains. */
function gear(g, front, back, track, h) {
  const wheel = tube(0.32, 0.32, 0.22, 10).rotateY(Math.PI / 2);
  for (const [x, z] of [[front, 0], [back, -track / 2], [back, track / 2]]) {
    part(g, wheel, TIRE, x, 0.32, z);
    part(g, box(0.12, h, 0.12), METAL, x, 0.32 + h / 2, z, false);
  }
}

/** The little high-wing prop plane. @param {any} spec @returns {{root:THREE.Group, prop:THREE.Object3D}} */
export function buildPropPlane(spec) {
  const root = new THREE.Group(), body = lam(spec.color), stripe = lam(spec.stripe);
  const L = spec.length, y0 = 1.35;
  part(root, tube(0.75, 0.4, L * 0.62), body, 0.3, y0, 0);               // fuselage
  part(root, tube(0.4, 0.18, L * 0.38), body, -L * 0.42, y0 + 0.15, 0);  // tail cone
  part(root, box(L * 0.62, 0.18, 1.52), stripe, 0.3, y0 - 0.1, 0, false);
  part(root, box(1.4, 0.55, 1.3), GLASS, 1.0, y0 + 0.55, 0, false);      // cabin windows
  part(root, box(1.7, 0.14, spec.span), body, 0.8, y0 + 0.95, 0);        // high wing
  part(root, box(1.7, 0.15, 0.5), stripe, 0.8, y0 + 0.96, spec.span / 2 - 0.25, false);
  part(root, box(1.7, 0.15, 0.5), stripe, 0.8, y0 + 0.96, -spec.span / 2 + 0.25, false);
  for (const s of [-1, 1]) part(root, box(0.1, 1.0, 0.1), METAL, 0.6, y0 + 0.4, s * 1.6, false).rotation.x = s * 0.45; // struts
  part(root, box(1.0, 0.1, 3.6), body, -L * 0.55, y0 + 0.25, 0);          // tailplane
  part(root, box(1.1, 1.4, 0.1), stripe, -L * 0.56, y0 + 0.9, 0);          // fin
  part(root, tube(0.42, 0.55, 0.5), DARK, L * 0.3 + 0.25, y0, 0);          // cowling
  const prop = new THREE.Group();
  prop.position.set(L * 0.3 + 0.55, y0, 0);
  part(prop, box(0.08, 2.0, 0.18), DARK, 0, 0, 0, false);
  part(prop, box(0.25, 0.25, 0.25), stripe, 0.1, 0, 0, false);
  root.add(prop);
  gear(root, L * 0.3, -0.2, 2.2, 0.6);
  return { root, prop };
}

/** The business jet: low wing, T-tail, two engines at the back. @param {any} spec */
export function buildJet(spec) {
  const root = new THREE.Group(), body = lam(spec.color), stripe = lam(spec.stripe);
  const L = spec.length, y0 = 1.7;
  part(root, tube(0.95, 0.95, L * 0.6), body, 0.6, y0, 0);
  part(root, tube(0.5, 0.95, L * 0.18), body, L * 0.39, y0, 0);             // nose
  part(root, tube(0.95, 0.35, L * 0.25), body, -L * 0.4, y0 + 0.15, 0);     // tail cone
  part(root, box(L * 0.75, 0.2, 1.95), stripe, 0, y0 - 0.15, 0, false);
  part(root, box(1.0, 0.35, 1.5), GLASS, L * 0.42, y0 + 0.45, 0, false);   // cockpit
  for (let i = 0; i < 6; i++) part(root, box(0.45, 0.3, 1.94), GLASS, L * 0.28 - i * 1.0, y0 + 0.35, 0, false);
  const wing = part(root, box(2.4, 0.18, spec.span), body, -0.4, y0 - 0.55, 0);
  wing.rotation.y = 0.12;
  part(root, box(1.4, 2.2, 0.15), body, -L * 0.48, y0 + 1.3, 0);           // fin
  part(root, box(1.1, 0.12, 4.4), stripe, -L * 0.52, y0 + 2.35, 0);        // T-tail
  for (const s of [-1, 1]) part(root, tube(0.45, 0.45, 2.2, 10), METAL, -L * 0.28, y0 + 0.5, s * 1.45);
  gear(root, L * 0.36, -0.6, 2.6, 0.9);
  return { root, prop: null };
}

/** The big parked airliner (decoration). @param {{length:number, span:number, body:number, height:number}} S @param {string} tail */
export function buildAirliner(S, tail) {
  const root = new THREE.Group(), white = lam('#f2f2f0'), tailMat = lam(tail), y0 = S.body / 2 + 1.0;
  part(root, tube(S.body / 2, S.body / 2, S.length * 0.7, 10), white, 1, y0, 0);
  part(root, tube(S.body / 4, S.body / 2, S.length * 0.15, 10), white, S.length * 0.42, y0, 0);
  part(root, tube(S.body / 2, S.body / 5, S.length * 0.2, 10), white, -S.length * 0.43, y0 + 0.4, 0);
  part(root, box(S.length * 0.7, 0.5, S.body * 0.95), tailMat, 1, y0 - 0.2, 0, false);
  part(root, box(1.2, 0.6, S.body * 0.8), GLASS, S.length * 0.47, y0 + 0.6, 0, false);
  const wing = part(root, box(4.5, 0.4, S.span), white, -1, y0 - 1.2, 0);
  wing.rotation.y = 0.18;
  for (const s of [-1, 1]) part(root, tube(1.1, 1.1, 3.6, 10), METAL, 0.8, y0 - 2.1, s * S.span * 0.27);
  part(root, box(3.4, S.height - y0, 0.4), tailMat, -S.length * 0.47, (S.height + y0) / 2 + 0.4, 0);
  part(root, box(2.2, 0.3, 10), white, -S.length * 0.48, y0 + 0.6, 0);
  for (const [x, z] of [[S.length * 0.35, 0], [-1, -2.4], [-1, 2.4]]) {
    part(root, box(0.3, y0 - 1, 0.3), METAL, x, (y0 - 1) / 2 + 0.5, z, false);
    part(root, tube(0.55, 0.55, 0.5, 10).rotateY(Math.PI / 2), TIRE, x, 0.55, z);
  }
  return root;
}

/** Point a plane: heading, then pitch (nose up = +), then bank (right wing down = +). */
export function posePlane(obj, x, y, z, angle, pitch, roll) {
  obj.position.set(x, y, z);
  obj.rotation.order = 'YZX';
  obj.rotation.set(roll, -angle, pitch);
}
