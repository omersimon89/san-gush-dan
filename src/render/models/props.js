// @ts-check
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { local } from '../instancing.js';

/**
 * Part lists for instanced street furniture. Every model is built facing +X, origin on the ground.
 * @param {any} M shared materials
 * @returns {Record<string, import('../instancing.js').Part[]>}
 */
export function propParts(M) {
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (rt, rb, h, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg);
  const ico = (r) => new THREE.IcosahedronGeometry(r, 0);

  // Washingtonia palm: ringed trunk, a skirt of dry fronds, two tiers of drooping green fronds (merged per material).
  const frond = new THREE.ConeGeometry(0.42, 3, 4, 1).rotateZ(-Math.PI / 2).scale(1, 0.18, 1).translate(1.5, 0, 0);
  const tier = (upper) => mergeGeometries(Array.from({ length: 6 }, (_, k) => {
    const a = (k / 6) * Math.PI * 2 + (upper ? 0 : 0.52);
    return frond.clone().applyMatrix4(local(0, upper ? 6.75 : 6.55, 0, 0, -a, upper ? 0.18 : -0.42));
  }));
  const palmTrunk = mergeGeometries([cyl(0.2, 0.3, 6.5, 7).translate(0, 3.25, 0), ...[0.9, 2, 3.1, 4.2, 5.3].map((y) => cyl(0.27, 0.27, 0.12, 7).translate(0, y, 0))]);
  return {
    tree: [
      { geo: cyl(0.17, 0.26, 3.2, 6), mat: M.trunk, local: local(0, 1.6, 0) },
      { geo: ico(1.9), mat: M.leaf, local: local(0, 4.1, 0, 0, 0, 0, 1, 0.85, 1) },
      { geo: ico(1.25), mat: M.leaf2, local: local(0.7, 4.8, 0.4) },
    ],
    palm: [
      { geo: palmTrunk, mat: M.trunk },
      { geo: cyl(0.55, 0.32, 1.1, 8), mat: M.dirt, local: local(0, 6.0, 0) },   // dry-frond skirt
      { geo: ico(0.4), mat: M.trunk, local: local(0, 6.6, 0) },
      { geo: tier(true), mat: M.palmLeaf },
      { geo: tier(false), mat: M.leaf },
    ],
    lamp: [
      { geo: cyl(0.07, 0.1, 6, 6), mat: M.darkMetal, local: local(0, 3, 0) },
      { geo: box(1.7, 0.08, 0.08), mat: M.darkMetal, local: local(0.85, 5.95, 0) },
      { geo: box(0.6, 0.14, 0.32), mat: M.lampHead, local: local(1.55, 5.88, 0) },
    ],
    bench: [
      { geo: box(0.5, 0.07, 1.8), mat: M.wood, local: local(0, 0.45, 0) },
      { geo: box(0.07, 0.42, 1.8), mat: M.wood, local: local(-0.26, 0.74, 0, 0, 0, 0.15) },
      { geo: box(0.45, 0.45, 0.07), mat: M.darkMetal, local: local(0, 0.22, 0.8) },
      { geo: box(0.45, 0.45, 0.07), mat: M.darkMetal, local: local(0, 0.22, -0.8) },
    ],
    // The national furniture: a white plastic garden chair.
    chair: [
      { geo: box(0.44, 0.05, 0.44), mat: M.plastic, local: local(0, 0.45, 0) },
      { geo: box(0.05, 0.46, 0.44), mat: M.plastic, local: local(-0.23, 0.69, 0, 0, 0, 0.16) },
      { geo: box(0.4, 0.04, 0.04), mat: M.plastic, local: local(-0.02, 0.62, 0.22) },
      { geo: box(0.4, 0.04, 0.04), mat: M.plastic, local: local(-0.02, 0.62, -0.22) },
      ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => ({ geo: box(0.05, 0.46, 0.05), mat: M.plastic, local: local(a * 0.19, 0.22, b * 0.19) })),
    ],
    table: [
      { geo: cyl(0.45, 0.45, 0.04, 12), mat: M.plastic, local: local(0, 0.74, 0) },
      { geo: cyl(0.04, 0.05, 0.74, 6), mat: M.metal, local: local(0, 0.37, 0) },
    ],
    umbrella: [
      { geo: cyl(0.03, 0.03, 2.4, 5), mat: M.metal, local: local(0, 1.2, 0) },
      { geo: new THREE.ConeGeometry(1.45, 0.5, 8), mat: M.umbrella, local: local(0, 2.35, 0) },
    ],
    cone: [
      { geo: new THREE.ConeGeometry(0.17, 0.6, 8), mat: M.orange, local: local(0, 0.33, 0) },
      { geo: cyl(0.105, 0.13, 0.09, 8), mat: M.white, local: local(0, 0.36, 0) },
      { geo: box(0.4, 0.04, 0.4), mat: M.black, local: local(0, 0.02, 0) },
    ],
    solar: [
      { geo: box(1.9, 0.05, 1.0), mat: M.solarPanel, local: local(0.1, 0.75, 0, 0, 0, -0.5) },
      { geo: cyl(0.28, 0.28, 1.3, 8), mat: M.white, local: local(-0.85, 1.3, 0, Math.PI / 2) },
      { geo: box(0.05, 1.05, 0.05), mat: M.metal, local: local(-0.85, 0.52, 0.45) },
      { geo: box(0.05, 1.05, 0.05), mat: M.metal, local: local(-0.85, 0.52, -0.45) },
    ],
    ac: [
      { geo: box(0.8, 0.55, 0.5), mat: M.white, local: local(0, 0.28, 0) },
      { geo: cyl(0.19, 0.19, 0.02, 10), mat: M.darkMetal, local: local(0.41, 0.28, 0, 0, 0, Math.PI / 2) },
    ],
  };
}
