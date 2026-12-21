// @ts-check
import * as THREE from 'three';
import { propParts } from './props.js';

/** Pickup icons (falafel, chair, cash) and the throwable chair. */

const lam = (opts) => new THREE.MeshLambertMaterial(opts);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** @type {any} */ let chairParts = null;

/** A full white plastic chair as a normal (non-instanced) group, origin at its feet. Geometry is shared. @param {any} M */
export function buildChair(M) {
  chairParts ??= propParts(M).chair;
  const g = new THREE.Group();
  for (const p of chairParts) {
    const m = new THREE.Mesh(p.geo, p.mat);
    if (p.local) m.applyMatrix4(p.local);
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

const RING_COLORS = { falafel: '#ff9f1c', chair: '#e9f5ff', cash: '#4cd964' };

/**
 * Floating, spinning pickup with a glowing ring on the ground.
 * @param {'falafel'|'chair'|'cash'} type @param {any} M
 */
export function buildPickup(type, M) {
  const root = new THREE.Group();
  const icon = new THREE.Group();
  icon.position.y = 0.9;
  root.add(icon);
  if (type === 'falafel') {
    icon.add(new THREE.Mesh(box(0.5, 0.32, 0.16), lam({ color: '#e9c98b' })));
    const ball = new THREE.IcosahedronGeometry(0.09, 0), brown = lam({ color: '#6b4226', flatShading: true });
    for (const x of [-0.13, 0, 0.13]) { const b = new THREE.Mesh(ball, brown); b.position.set(x, 0.2, 0); icon.add(b); }
    const salad = new THREE.Mesh(box(0.44, 0.05, 0.12), lam({ color: '#4caf50' }));
    salad.position.y = 0.16;
    icon.add(salad);
  } else if (type === 'chair') {
    const c = buildChair(M);
    c.position.y = -0.45;
    icon.add(c);
  } else {
    const green = lam({ color: '#3d8b40' }), band = lam({ color: '#f0e6c8' });
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(box(0.42, 0.08, 0.22), green);
      s.position.set((i - 1) * 0.03, i * 0.085, 0);
      icon.add(s);
    }
    const b = new THREE.Mesh(box(0.08, 0.27, 0.23), band);
    b.position.y = 0.085;
    icon.add(b);
  }
  icon.traverse((o) => { o.castShadow = true; });
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.78, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: RING_COLORS[type], transparent: true, opacity: 0.7, depthWrite: false }),
  );
  ring.position.y = 0.03;
  root.add(ring);
  return { root, icon, ring };
}
