// @ts-check
import * as THREE from 'three';

/**
 * Hand-held weapons, built along +X (the barrel / business end) with the grip at the origin.
 * The character's hand turns them to point down the arm, so they hang by your side and swing up when you aim.
 * Chunky on purpose: they must read clearly from the chase camera.
 */
const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...o });
const M = {
  gun: lam('#22252a'), grip: lam('#5a3b24'), steel: lam('#8d949c'), olive: lam('#4b5320'), tip: lam('#2b2b2b'),
  white: lam('#f4f4f0'), yellow: lam('#f2b705'), red: lam('#c0392b'), tin: lam('#cfd3d6'), black: lam('#161616'),
  cone: lam('#3a3a3a'), led: lam('#00e5ff', { emissive: '#00a5b8' }),
};
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r1, r2, h, s = 10) => new THREE.CylinderGeometry(r1, r2, h, s);

/** @param {THREE.Object3D} g */
function add(g, geo, mat, x = 0, y = 0, z = 0, rz = 0, rx = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, 0, rz);
  m.castShadow = true;
  g.add(m);
  return m;
}

const BUILD = {
  pistol(g) {
    add(g, box(0.28, 0.09, 0.06), M.gun, 0.1, 0.06, 0);
    add(g, box(0.07, 0.15, 0.055), M.grip, -0.01, -0.03, 0, 0.25);
    add(g, cyl(0.018, 0.018, 0.06, 6), M.steel, 0.26, 0.07, 0, Math.PI / 2);
  },
  rifle(g) {
    add(g, box(0.62, 0.1, 0.07), M.gun, 0.18, 0.05, 0);
    add(g, box(0.28, 0.12, 0.065), M.gun, -0.25, 0.02, 0, -0.08);       // stock
    add(g, cyl(0.022, 0.022, 0.3, 6), M.steel, 0.62, 0.06, 0, Math.PI / 2);
    add(g, box(0.06, 0.18, 0.05), M.gun, 0.16, -0.08, 0, 0.18);         // magazine
    add(g, box(0.06, 0.13, 0.05), M.grip, -0.01, -0.04, 0, 0.3);
    add(g, box(0.16, 0.05, 0.05), M.black, 0.12, 0.13, 0);              // sight
  },
  rpg(g) {
    add(g, cyl(0.07, 0.07, 1.0, 10), M.olive, 0.15, 0.1, 0, Math.PI / 2);
    add(g, cyl(0.12, 0.07, 0.3, 10), M.olive, 0.75, 0.1, 0, Math.PI / 2); // warhead
    add(g, new THREE.ConeGeometry(0.12, 0.25, 10), M.tip, 1.02, 0.1, 0, -Math.PI / 2);
    add(g, cyl(0.09, 0.07, 0.16, 10), M.black, -0.42, 0.1, 0, Math.PI / 2);
    add(g, box(0.06, 0.14, 0.05), M.grip, 0, -0.02, 0, 0.2);
  },
  chair(g) {
    // A white plastic garden chair, held by the backrest, seat forward.
    const c = new THREE.Group();
    add(c, box(0.42, 0.05, 0.44), M.white, 0.2, 0, 0);
    add(c, box(0.05, 0.45, 0.44), M.white, -0.01, 0.22, 0);
    for (const [x, z] of [[0.38, 0.19], [0.38, -0.19], [0.02, 0.19], [0.02, -0.19]]) add(c, cyl(0.022, 0.03, 0.42, 6), M.white, x, -0.21, z);
    c.position.set(0.05, -0.15, 0);
    g.add(c);
  },
  amba(g) {
    add(g, cyl(0.11, 0.11, 0.36, 10), M.yellow, -0.05, 0.16, 0, 0, Math.PI / 2); // the tank, across the back of the hand
    add(g, box(0.34, 0.07, 0.07), M.steel, 0.17, 0.04, 0);
    add(g, cyl(0.025, 0.04, 0.22, 8), M.yellow, 0.43, 0.04, 0, Math.PI / 2);
    add(g, box(0.06, 0.13, 0.05), M.grip, 0, -0.04, 0, 0.25);
  },
  shakshuka(g) {
    add(g, cyl(0.1, 0.1, 0.7, 10), M.steel, 0.15, 0.1, 0, Math.PI / 2);
    add(g, cyl(0.13, 0.13, 0.16, 10), M.red, 0.55, 0.1, 0, Math.PI / 2);   // a can loaded at the mouth
    add(g, cyl(0.135, 0.135, 0.02, 10), M.tin, 0.63, 0.1, 0, Math.PI / 2);
    add(g, box(0.06, 0.14, 0.05), M.grip, 0, -0.02, 0, 0.2);
    add(g, new THREE.TorusGeometry(0.1, 0.02, 4, 10), M.red, -0.18, 0.1, 0, 0, Math.PI / 2); // a stripe, for style
  },
  boxa(g) {
    // The beach speaker, carried by its handle, cones facing forward.
    const s = new THREE.Group();
    add(s, box(0.24, 0.3, 0.5), M.black, 0.08, -0.22, 0);
    for (const z of [-0.12, 0.12]) {
      add(s, cyl(0.09, 0.09, 0.03, 12), M.cone, 0.21, -0.22, z, Math.PI / 2);
      add(s, new THREE.TorusGeometry(0.1, 0.012, 4, 14), M.led, 0.22, -0.22, z, 0, Math.PI / 2).rotation.y = Math.PI / 2;
    }
    add(s, box(0.04, 0.04, 0.3), M.steel, 0.02, 0, 0);
    g.add(s);
  },
};

/** Two-handed weapons raise the left arm too. */
export const TWO_HANDED = new Set(['rifle', 'rpg', 'amba', 'shakshuka']);
/** Weapons that point at the target when aiming (melee and the speaker swing instead). */
export const AIMED = new Set(['pistol', 'rifle', 'rpg', 'amba', 'shakshuka']);

/** @param {string} id @returns {THREE.Group | null} */
export function buildWeaponModel(id) {
  const make = BUILD[id];
  if (!make) return null;
  const g = new THREE.Group();
  make(g);
  return g;
}
