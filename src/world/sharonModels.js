// @ts-check
import * as THREE from 'three';
import { lam, box, mesh, block, sign } from './newRegionModels.js';
import { HE } from '../ui/strings.he.js';

/**
 * The Sharon's landmarks (layout/sharon.js): Herzliya marina's docks and lighthouse, Ra'anana's lake jet, Netanya's
 * fountain and cliff railing, Hadera's power plant with its four striped chimneys (always drawn: they're seen from far
 * away), Caesarea's aqueduct, theater, broken columns and golf flags.
 * @param {THREE.Object3D} root @param {any} layout @param {any} M @param {any} chunks @param {(x:number, z:number) => number} ground
 */
export function buildSharonModels(root, layout, M, chunks, ground) {
  const S = layout.sharon;
  if (!S) return { update: () => {} };
  const stone = lam({ color: '#d8c7a0', flatShading: true }), white = lam({ color: '#f4f4f0' }), red = lam({ color: '#c62828' });
  const water = lam({ color: '#bfe6f5', transparent: true, opacity: 0.75 });
  const jets = [];

  // Herzliya marina: dock posts, a lighthouse at the end of the breakwater.
  const Ma = S.marina;
  if (Ma) {
    const g = chunks.get(-280, -250);
    for (const d of Ma.docks) for (let x = d.minX + 2; x < d.maxX; x += 5) for (const z of [d.minZ + 0.2, d.maxZ - 0.2]) mesh(g, box(0.25, 2.4, 0.25), M.wood, x, -0.3, z);
    mesh(g, new THREE.CylinderGeometry(1.1, 1.4, 8, 10), white, -305.5, 5.2, -212.5);
    mesh(g, new THREE.CylinderGeometry(1.2, 1.2, 1.4, 10), red, -305.5, 9.9, -212.5);
    mesh(g, new THREE.ConeGeometry(1.3, 1.2, 10), red, -305.5, 11.2, -212.5);
    sign(g, HE.world.marinaSign, -214, 4.2, -283, 9, 1.6, Math.PI / 2, '#0b3d66', '#ffffff');
  }
  // Ra'anana Park: a fountain jet in the middle of the lake.
  if (S.raanana) { const J = S.raanana.jet, g = chunks.get(J.x, J.z); jets.push(mesh(g, new THREE.CylinderGeometry(0.15, 0.5, 6, 8), water, J.x, 2.9, J.z)); sign(g, HE.world.raananaParkSign, S.raanana.park.minX + 2, 2.4, S.raanana.park.minZ - 1, 7, 1.3, -Math.PI / 2, '#2e7d32', '#ffffff'); }

  // Netanya: the fountain in Independence Square, the railing along the cliff edge.
  const N = S.netanya;
  if (N) {
    const F = N.fountain, y0 = ground(F.x, F.z), g = chunks.get(F.x, F.z);
    mesh(g, new THREE.CylinderGeometry(F.r, F.r + 0.2, 0.8, 24), stone, F.x, y0 + 0.4, F.z);
    mesh(g, new THREE.CylinderGeometry(F.r - 0.35, F.r - 0.35, 0.1, 24), lam({ color: '#5fb8d6' }), F.x, y0 + 0.72, F.z);
    mesh(g, new THREE.CylinderGeometry(0.5, 0.8, 2.6, 10), stone, F.x, y0 + 1.6, F.z);
    jets.push(mesh(g, new THREE.CylinderGeometry(0.1, 0.6, 3.2, 8), water, F.x, y0 + 4.3, F.z));
    sign(g, HE.world.independenceSign, N.square.minX + 1, y0 + 2.2, N.square.maxZ - 6, 8, 1.3, 0, '#1d3557', '#ffffff');
    const P = N.promenade, x = P.minX - 0.2;
    for (let z = P.minZ; z <= P.maxZ; z += 3) mesh(g, box(0.12, 1.1, 0.12), M.metal ?? white, x, ground(x + 0.5, z) + 0.7, z);
    for (let z = P.minZ; z < P.maxZ; z += 6) { const m = mesh(g, box(0.08, 0.08, 6), M.metal ?? white, x, ground(x + 0.5, z + 3) + 1.25, z + 3); m.castShadow = false; }
  }

  // Hadera: the plant (halls, fence), the coal pier on stilts, and the chimneys (in the root group: never chunk-culled).
  const H = S.hadera;
  if (H) {
    const g = chunks.get(-210, -530), P = H.plant, gray = lam({ color: '#b9bcc0' }), pale = lam({ color: '#e5e2da' });
    block(g, H.halls[0], H.halls[0].h, pale);
    block(g, H.halls[1], H.halls[1].h, gray);
    for (const [a, b, z0, z1] of [[P.minX, P.maxX, P.minZ, P.minZ + 0.2], [P.minX, P.maxX, P.maxZ - 0.2, P.maxZ], [P.minX, P.minX + 0.2, P.minZ, P.maxZ], [P.maxX - 0.2, P.maxX, P.minZ, H.gate[0]], [P.maxX - 0.2, P.maxX, H.gate[1], P.maxZ]]) {
      const m = block(g, { minX: a, maxX: b, minZ: z0, maxZ: z1 }, 3, lam({ color: '#8d9399', transparent: true, opacity: 0.55 }));
      m.castShadow = false;
    }
    const Pi = H.pier;
    block(g, { ...Pi, minZ: Pi.minZ + 1.5, maxZ: Pi.maxZ - 1.5 }, 2, gray, 6);
    for (let x = Pi.minX + 3; x < Pi.maxX; x += 9) mesh(g, box(0.6, 9, 0.6), gray, x, 3, (Pi.minZ + Pi.maxZ) / 2);
    sign(g, HE.world.haderaSign, P.maxX + 0.2, 3.6, H.gate[0] - 3, 7, 1.2, 0, '#37474f', '#ffffff');
    for (const c of H.chimneys) {
      const ch = new THREE.Group();
      ch.position.set(c.x, 0, c.z);
      root.add(ch);
      mesh(ch, new THREE.CylinderGeometry(c.r * 0.72, c.r, c.h, 14), white, 0, c.h / 2, 0);
      for (const t of [0.78, 0.88]) mesh(ch, new THREE.CylinderGeometry(c.r * 0.76, c.r * 0.78, c.h * 0.05, 14), red, 0, c.h * t, 0);
      mesh(ch, new THREE.CylinderGeometry(c.r * 0.74, c.r * 0.74, 0.8, 14), lam({ color: '#2b2b2b' }), 0, c.h + 0.2, 0);
      const light = mesh(ch, new THREE.SphereGeometry(0.45, 8, 6), lam({ color: '#ff3b30', emissive: '#ff2a1a', emissiveIntensity: 2.2 }), c.r * 0.75, c.h - 1, 0);
      light.castShadow = false;
    }
  }

  // Caesarea: the aqueduct (piers, arches, the water channel on top), the theater, fallen columns, golf flags.
  const C = S.caesarea;
  if (C) {
    const A = C.aqueduct, g = chunks.get(A.x, (A.z0 + A.z1) / 2);
    const deck = A.h - 2.2, R = (A.bay - 1.6) / 2;
    for (let z = A.z0; z <= A.z1 + 0.01; z += A.bay) mesh(g, box(A.w, deck, 1.6), stone, A.x, deck / 2, z);
    block(g, { minX: A.x - A.w / 2, maxX: A.x + A.w / 2, minZ: A.z0 - 0.8, maxZ: A.z1 + 0.8 }, 2.2, stone, deck);
    for (let z = A.z0; z < A.z1 - 0.01; z += A.bay) {
      const arch = mesh(g, new THREE.TorusGeometry(R, 0.55, 4, 10, Math.PI), stone, A.x, deck - R, z + A.bay / 2);
      arch.rotation.y = Math.PI / 2;
    }
    const Th = C.theater, tg = chunks.get(Th.x, Th.z), seats = lam({ color: '#d8c7a0', flatShading: true, side: THREE.DoubleSide });
    for (let k = 0; k < Th.tiers; k++) {
      const r0 = Th.r0 + ((Th.r1 - Th.r0) * k) / Th.tiers, r1 = Th.r0 + ((Th.r1 - Th.r0) * (k + 1)) / Th.tiers, h = 0.8 * (k + 1);
      const pts = [new THREE.Vector2(r0, 0), new THREE.Vector2(r0, h), new THREE.Vector2(r1, h), new THREE.Vector2(r1, 0)];
      mesh(tg, new THREE.LatheGeometry(pts, 18, 0, Math.PI), seats, Th.x, 0, Th.z);
    }
    for (let z = Th.z - 6; z <= Th.z + 6; z += 3) mesh(tg, new THREE.CylinderGeometry(0.35, 0.4, 5, 8), stone, Th.x - 6.5, 2.6, z);
    block(tg, { minX: Th.x - 7.2, maxX: Th.x - 5.8, minZ: Th.z - 7, maxZ: Th.z + 7 }, 0.6, stone, 5);
    sign(tg, HE.world.caesareaSign, -199, 2.2, -579, 7, 1.3, -Math.PI / 2, '#5d4037', '#ffffff');
    for (const [x, z, a] of C.columns) { const m = mesh(g, new THREE.CylinderGeometry(0.45, 0.45, 4, 10), stone, x, 0.45, z); m.rotation.set(0, -a, Math.PI / 2); }
    const G = C.golf;
    for (const [x, z] of [[G.minX + 14, G.minZ + 10], [G.minX + 44, G.maxZ - 12], [G.maxX - 10, G.minZ + 16]]) {
      const fg = chunks.get(x, z);
      mesh(fg, new THREE.CylinderGeometry(0.04, 0.04, 2.2, 5), white, x, 1.1, z);
      mesh(fg, box(0.02, 0.4, 0.6), red, x, 1.95, z + 0.3);
    }
  }
  let t = 0;
  return { update: (/** @type {number} */ dt) => { t += dt; for (const [i, j] of jets.entries()) j.scale.y = 0.85 + 0.15 * Math.sin(t * 3 + i); } };
}
