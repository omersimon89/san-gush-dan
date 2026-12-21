// @ts-check
import * as THREE from 'three';
import { lam, mesh, sign } from './newRegionModels.js';
import { boxMesh } from '../render/boxMerge.js';
import { instanceModel, mergeParts, local } from '../render/instancing.js';
import { cloneSurface } from '../render/pbrSurfaces.js';
import { SURFACES } from '../data/surfaces.js';
import { hash2 } from '../core/Random.js';
import { HE } from '../ui/strings.he.js';

/**
 * The Western Wall and its plaza (layout/jerusalemSouth.js), respectfully and plainly: courses of huge pale ashlar
 * (the lower ones tall, with drafted margins: each block a slightly sunk frame around a raised boss), smaller courses
 * up high, hyssop tufts in the upper joints, folded notes in the lower ones; the stone platform behind it with a few
 * trees; the plaza's steps, a low partition, lamps and a name sign. Blocks are one merged, vertex-tinted mesh (one draw call).
 */
const CONFIG = {
  courses: [1.25, 1.2, 1.2, 1.15, 1.15, 1.1, 1.1, 1.05, 1.05, 1.0, 0.75, 0.7, 0.7, 0.65, 0.65, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6],
  block: [2.2, 5.4], draft: 0.14, boss: 0.06, tints: ['#f3ead6', '#e8dcc0', '#ddcfae', '#efe3c6', '#d6c7a4'],
  hyssopFrom: 10, hyssop: 30, notesBelow: 2.4, notes: 140, platformTrees: 6,
};

/** @param {any} layout @param {any} M @param {any} chunks @param {(x:number, z:number) => number} ground */
export function buildWesternWallModels(layout, M, chunks, ground) {
  const W = layout.westernWall;
  if (!W) return;
  const A = W.wall, P = W.plaza, Mt = W.mount, base = W.base, T = SURFACES.jerusalemStone?.tile ?? 2;
  const g = chunks.get((A.minX + A.maxX) / 2, (A.minZ + A.maxZ) / 2);
  const mat = M.jerusalemStone ? cloneSurface(M.jerusalemStone) : lam({ color: '#e3d3b0' });
  mat.vertexColors = true;
  const C = (h) => new THREE.Color(h), boxes = [];
  const add = (minX, maxX, minY, maxY, minZ, maxZ, color) => boxes.push({ minX, maxX, minY, maxY, minZ, maxZ, color });
  // The wall's core, then the blocks proud of its west face, course by course (no random stream: a hash per block).
  const face = A.minX;
  add(face + 0.2, A.maxX, base - 0.5, base + A.h, A.minZ, A.maxZ, C('#cdbf9f'));
  let y = base, row = 0;
  for (const h of CONFIG.courses) {
    if (y + h > base + A.h + 0.01) break;
    let z = A.minZ + (row % 2) * 1.3;
    if (row % 2) add(face, face + 0.2, y, y + h, A.minZ, z, C(CONFIG.tints[0]));
    while (z < A.maxZ - 0.01) {
      const r = hash2(row * 31 + 7, Math.round(z * 10)), len = Math.min(A.maxZ - z, CONFIG.block[0] + r * (CONFIG.block[1] - CONFIG.block[0]) * (h > 0.9 ? 1 : 0.55));
      const tint = C(CONFIG.tints[Math.floor(hash2(row, Math.round(z * 3)) * CONFIG.tints.length)]).multiplyScalar(0.94 + 0.1 * r);
      const d = CONFIG.draft, big = h > 0.9;
      // The drafted margin (a thin frame), then the boss standing out of it.
      add(face - (big ? 0.02 : 0), face + 0.2, y + 0.02, y + h - 0.02, z + 0.02, z + len - 0.02, tint);
      if (big) add(face - CONFIG.boss - 0.02, face, y + d, y + h - d, z + d, z + len - d, tint.clone().multiplyScalar(1.03));
      z += len;
    }
    y += h; row++;
  }
  add(face - 0.1, A.maxX, base + A.h - 0.3, base + A.h, A.minZ, A.maxZ, C('#e9dfc7')); // the top course's coping
  // The platform behind it: a plain stone mass a little lower than the wall's top.
  const top = base + A.h - Mt.below;
  add(Mt.minX, Mt.maxX, base - 0.5, top, Mt.minZ, Mt.maxZ, C('#d9cbaa'));
  add(Mt.minX, Mt.maxX, top, top + 0.06, Mt.minZ, Mt.maxZ, C('#c9b893'));
  // The plaza's steps down from the street side, and the partition's stone footing.
  // (The same steps are pads in the layout, so you walk on them; these boxes sit a hair above the terrain mesh.)
  for (const s of W.steps) add(s.minX, s.maxX, base - 0.2, base + s.rise + 0.02, s.minZ, s.maxZ, C(CONFIG.tints[s.k % 2 ? 1 : 3]));
  const Q = W.partition;
  add(Q.x[0], Q.x[1], base, base + 0.4, Q.z - 0.25, Q.z + 0.25, C(CONFIG.tints[2]));
  const m = boxMesh(boxes, mat, { colors: true, uSize: T, vSize: T, topSize: T });
  if (m) g.add(m);

  // The partition's screen (wooden lattice + cloth), on the footing.
  const screen = mesh(g, new THREE.BoxGeometry(Q.x[1] - Q.x[0], Q.h - 0.4, 0.08), lam({ color: '#7a5a3a', transparent: true, opacity: 0.85 }), (Q.x[0] + Q.x[1]) / 2, base + 0.4 + (Q.h - 0.4) / 2, Q.z);
  screen.castShadow = false;
  // Hyssop tufts in the upper joints, folded paper notes in the lower ones (both instanced, no random stream).
  const tufts = [], notes = [];
  for (let k = 0; k < CONFIG.hyssop; k++) tufts.push({ x: face - 0.04, y: base + CONFIG.hyssopFrom + hash2(k, 11) * (A.h - CONFIG.hyssopFrom - 1), z: A.minZ + 1 + hash2(k, 23) * (A.maxZ - A.minZ - 2), s: 0.35 + hash2(k, 5) * 0.35, sy: 0.3 + hash2(k, 7) * 0.2 });
  for (let k = 0; k < CONFIG.notes; k++) notes.push({ x: face - 0.04, y: base + 0.5 + hash2(k, 41) * CONFIG.notesBelow, z: A.minZ + 2 + hash2(k, 43) * (A.maxZ - A.minZ - 4), angle: hash2(k, 47) * 0.6 });
  instanceModel(g, [{ geo: new THREE.IcosahedronGeometry(0.35, 0), mat: lam({ color: '#5f7d3a', flatShading: true }), cast: false }], tufts);
  instanceModel(g, [{ geo: new THREE.BoxGeometry(0.08, 0.06, 0.05), mat: lam({ color: '#fbfaf5' }), cast: false }], notes);
  // A few trees on the platform (olive-gray crowns, cypress-dark ones).
  const tree = mergeParts([
    { geo: new THREE.CylinderGeometry(0.18, 0.28, 2.2, 6), mat: lam({ color: '#6b5541' }), local: local(0, 1.1, 0) },
    { geo: new THREE.IcosahedronGeometry(1.8, 0), mat: lam({ color: '#6f8452', flatShading: true }), local: local(0, 3.1, 0) },
  ]);
  const trees = [];
  for (let k = 0; k < CONFIG.platformTrees; k++) trees.push({ x: Mt.minX + 4 + hash2(k, 61) * (Mt.maxX - Mt.minX - 7), y: top, z: Mt.minZ + 6 + (k / CONFIG.platformTrees) * (Mt.maxZ - Mt.minZ - 10), s: 0.85 + hash2(k, 67) * 0.4 });
  instanceModel(g, tree, trees);
  // Lamps around the plaza (tall, plain) and the name sign at the steps.
  const lampMat = lam({ color: '#3a3a3a' }), glow = lam({ color: '#fff4d6', emissive: '#ffe2a8', emissiveIntensity: 1.4 });
  for (let z = P.minZ + 4; z < P.maxZ; z += 12) {
    mesh(g, new THREE.CylinderGeometry(0.1, 0.14, 6, 6), lampMat, P.steps + 1, base + 3, z);
    mesh(g, new THREE.SphereGeometry(0.3, 8, 6), glow, P.steps + 1, base + 6.2, z).castShadow = false;
  }
  const [title, sub] = HE.world.westernWallSign;
  sign(g, title, P.minX + 0.4, base + 2.6, P.minZ + 6, 6, 1.4, Math.PI, '#e9dfc7', '#3b2a1e', sub);
  void ground;
}
