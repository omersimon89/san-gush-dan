// @ts-check
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lam, box, mesh, block, sign } from './newRegionModels.js';
import { instanceModel } from '../render/instancing.js';
import { parkedParts } from '../render/models/vehicleBuild.js';
import { HE } from '../ui/strings.he.js';

/**
 * The Shfela's and the western Negev's landmarks (layout/shfela.js, layout/negev.js): Rishon's Cinema City (a lit
 * multiplex with posters and a parking lot of parked cars), Rehovot's science campus (the accelerator tower with its
 * ball, the dome), the Pundak and its trucks; the desert camp (tents, camels, a fire), the observatory on its hill.
 * @param {THREE.Object3D} root @param {any} layout @param {any} M @param {any} chunks @param {(x:number, z:number) => number} ground
 */
export function buildSouthModels(root, layout, M, chunks, ground) {
  const S = layout.shfela, N = layout.negev, fires = [];
  const white = lam({ color: '#f4f4f0' }), concrete = lam({ color: '#d9d6cf' });
  if (S?.cinema) {
    const C = S.cinema, g = chunks.get((C.minX + C.maxX) / 2, C.minZ);
    block(g, C, C.h, lam({ color: '#2b2f3a' }));
    block(g, { ...C, minX: C.minX + 1, maxX: C.maxX - 1, maxZ: C.minZ + 1 }, 3.4, lam({ color: '#99c7e8', emissive: '#6fa8d0', emissiveIntensity: 0.25 }), 0.1);
    block(g, { minX: C.minX + 6, maxX: C.maxX - 6, minZ: C.minZ - 5, maxZ: C.minZ }, 0.4, concrete, 4.2); // the entrance canopy
    const glow = sign(g, HE.world.cinemaSign, (C.minX + C.maxX) / 2, C.h - 3, C.minZ - 0.12, 30, 4.6, -Math.PI / 2, '#b71c1c', '#ffffff');
    /** @type {any} */ (glow.material).emissiveIntensity = 1.4;
    const posters = ['#f9a825', '#6a1b9a', '#00838f', '#d84315'];
    posters.forEach((col, i) => mesh(g, box(6, 8, 0.15), lam({ color: col, emissive: col, emissiveIntensity: 0.35 }), C.minX + 6 + i * 13, 7.5, C.minZ - 0.1).castShadow = false);
    // A full parking lot of the everyday designs: one instanced paint body (colored per car) + one baked rest per design.
    const paints = ['#c62828', '#eceff1', '#263238', '#1565c0', '#9e9e9e', '#f9a825', '#2e7d32'].map((c) => new THREE.Color(c));
    const designs = ['sedan', 'hatch', 'suv', 'sedan', 'hatch', 'sports', 'suv'];
    const paintMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.38, metalness: 0.4 }), restMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 });
    for (const id of new Set(designs)) {
      const cars = S.cars.filter((c, i) => designs[(c.color + i) % designs.length] === id).map((c) => ({ ...c, y: 0.02 }));
      if (!cars.length) continue;
      const P = parkedParts(id);
      instanceModel(g, [{ geo: P.paint, mat: paintMat, colorOf: (c) => paints[c.color % paints.length] }, { geo: P.rest, mat: restMat }], cars);
    }
  }
  if (S?.campus) {
    const C = S.campus, t = C.tower, d = C.dome, g = chunks.get(t.x, t.z);
    mesh(g, new THREE.CylinderGeometry(t.r * 0.8, t.r, t.h - 4, 12), concrete, t.x, (t.h - 4) / 2, t.z);
    mesh(g, new THREE.SphereGeometry(4.2, 16, 12), white, t.x, t.h - 1.5, t.z);
    mesh(g, new THREE.CylinderGeometry(d.r, d.r, 2.2, 20), concrete, d.x, 1.1, d.z);
    mesh(g, new THREE.SphereGeometry(d.r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), white, d.x, 2.2, d.z);
    sign(g, HE.world.scienceSign, C.minX + 1, 2.2, C.minZ - 0.5, 8, 1.3, -Math.PI / 2, '#0d47a1', '#ffffff');
  }
  if (S?.pundak) {
    const P = S.pundak, g = chunks.get(P.minX, P.minZ);
    block(g, P, P.h, lam({ color: '#efe4cf' }));
    block(g, { minX: P.minX - 3, maxX: P.minX, minZ: P.minZ, maxZ: P.maxZ }, 0.3, lam({ color: '#c0392b' }), 3.4);
    sign(g, HE.world.pundakSign, P.minX - 0.2, P.h + 1.4, (P.minZ + P.maxZ) / 2, 12, 2, Math.PI, '#c0392b', '#ffffff');
    const cabG = new THREE.BoxGeometry(2.6, 3, 2.6).translate(0, 1.8, -4.6), trailer = new THREE.BoxGeometry(2.6, 3.4, 8.4).translate(0, 2.2, 1.4);
    const wheels = mergeGeometries([-5, -1, 3, 5].flatMap((z) => [-1.2, 1.2].map((x) => new THREE.CylinderGeometry(0.5, 0.5, 0.4, 10).rotateZ(Math.PI / 2).translate(x, 0.5, z))));
    const trucks = S.trucks.map((t) => ({ ...t, angle: 0 }));
    instanceModel(g, [{ geo: cabG, mat: lam({ color: '#1e88e5' }) }, { geo: trailer, mat: lam({ color: '#eceff1' }) }, { geo: /** @type {THREE.BufferGeometry} */ (wheels), mat: lam({ color: '#212121' }) }], trucks);
  }
  // The desert camp: tents (dark goat-hair roofs on poles), camels, a fire pit.
  if (N) {
    const tentMat = lam({ color: '#4e3b2c', flatShading: true }), side = lam({ color: '#c9a77a' });
    for (const t of N.tents) {
      const g = chunks.get(t.x, t.z);
      block(g, { minX: t.x - t.w / 2, maxX: t.x + t.w / 2, minZ: t.z - t.d / 2, maxZ: t.z + t.d / 2 }, 1.8, side);
      const roof = mesh(g, new THREE.ConeGeometry(1, 1, 4, 1), tentMat, t.x, 2.4, t.z);
      roof.rotation.y = Math.PI / 4; roof.scale.set(t.w * 0.74, 1.6, t.d * 0.74);
    }
    const camel = [
      { geo: new THREE.SphereGeometry(1, 8, 6).scale(1.1, 0.55, 0.45).translate(0, 1.7, 0), mat: lam({ color: '#c49a6c', flatShading: true }) },
      { geo: new THREE.SphereGeometry(0.45, 7, 5).translate(0, 2.25, 0), mat: lam({ color: '#b98c5e', flatShading: true }) },
      { geo: new THREE.CylinderGeometry(0.16, 0.22, 1.2, 6).rotateZ(-0.7).translate(1.35, 2.1, 0), mat: lam({ color: '#c49a6c' }) },
      { geo: new THREE.BoxGeometry(0.7, 0.32, 0.3).translate(1.85, 2.6, 0), mat: lam({ color: '#b98c5e' }) },
      { geo: mergeGeometries([[0.6, 0.25], [0.6, -0.25], [-0.6, 0.25], [-0.6, -0.25]].map(([x, z]) => new THREE.CylinderGeometry(0.1, 0.09, 1.3, 5).translate(x, 0.65, z))), mat: lam({ color: '#a97f55' }) },
    ];
    const g = chunks.get(N.fire.x, N.fire.z);
    instanceModel(g, camel, N.camels.map((c) => ({ ...c, y: c.sit ? -0.9 : 0 })));
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; mesh(g, new THREE.DodecahedronGeometry(0.25), lam({ color: '#6d6458' }), N.fire.x + Math.cos(a) * 0.9, 0.15, N.fire.z + Math.sin(a) * 0.9); }
    const fire = mesh(g, new THREE.ConeGeometry(0.5, 1.2, 7), lam({ color: '#ff9800', emissive: '#ff6d00', emissiveIntensity: 2.5 }), N.fire.x, 0.6, N.fire.z);
    fire.castShadow = false; fires.push(fire);
    sign(g, HE.world.campSign, 14, 2, 574, 6, 1.2, 0, '#6d4c41', '#ffffff');
    const O = N.observatory;
    if (O) {
      const D = O.dome, y0 = O.base, og = chunks.get(D.x, D.z);
      mesh(og, new THREE.CylinderGeometry(D.r, D.r, 4, 18), white, D.x, y0 + 2, D.z);
      mesh(og, new THREE.SphereGeometry(D.r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), lam({ color: '#e8edf2' }), D.x, y0 + 4, D.z);
      mesh(og, box(0.6, D.r * 0.9, 1.2), lam({ color: '#263238' }), D.x + D.r * 0.55, y0 + 4 + D.r * 0.45, D.z).rotation.z = 0.6;
      sign(og, HE.world.observatorySign, 120, ground(120, 694) + 2, 694, 7, 1.3, -Math.PI / 2, '#283593', '#ffffff');
    }
  }
  let t = 0;
  return { update: (/** @type {number} */ dt) => { t += dt; for (const f of fires) f.scale.set(1 + 0.15 * Math.sin(t * 11), 0.85 + 0.25 * Math.sin(t * 7.3), 1 + 0.15 * Math.cos(t * 9)); } };
}
