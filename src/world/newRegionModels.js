// @ts-check
import * as THREE from 'three';
import { textTexture } from '../render/materials.js';
import { HE } from '../ui/strings.he.js';

/**
 * Set pieces of Ben Gurion Airport (terminal, control tower, hangar, windsock, runway lights) and Be'er Sheva
 * (the Heat Mall, the Turkish station and its locomotive, the water tower, the rail track), plus the garage lots.
 * The parked airliners and the flyable planes are drawn by systems/Planes.js.
 */
export const lam = (o) => new THREE.MeshLambertMaterial(o);
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
/** A rect as a box mesh standing on the ground. */
export const block = (parent, r, h, mat, y0 = 0) => mesh(parent, box(r.maxX - r.minX, h, r.maxZ - r.minZ), mat, (r.minX + r.maxX) / 2, y0 + h / 2, (r.minZ + r.maxZ) / 2);
/** A sign facing `angle` (0 = +x, π/2 = +z). */
export function sign(parent, text, x, y, z, w, h, angle, bg = '#1b1b1b', fg = '#ffffff', sub = '') {
  const lines = sub ? [{ text, size: 90, y: 0.4 }, { text: sub, size: 52, y: 0.8 }] : [{ text, size: Math.min(110, ((1024 * h) / w) * 0.6), y: 0.55 }];
  const tex = textTexture({ w: 1024, h: Math.round((1024 * h) / w), bg, fg, lines });
  const m = mesh(parent, new THREE.PlaneGeometry(w, h), lam({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.2 }), x, y, z);
  m.rotation.y = Math.PI / 2 - angle;
  m.castShadow = false;
  return m;
}

/** @param {any} L layout @param {any} M materials @param {any} chunks */
export function buildNewRegionModels(L, M, chunks) {
  const glass = lam({ color: '#7fb3d5', emissive: '#16354a' }), white = lam({ color: '#f1f3f5' }), concrete = lam({ color: '#b9b4aa' });
  const A = L.airport;
  if (A) {
    const T = A.terminal, g = chunks.get((T.minX + T.maxX) / 2, T.maxZ);
    block(g, T, T.h, white);
    block(g, { minX: T.minX + 2, maxX: T.maxX - 2, minZ: T.maxZ - 0.2, maxZ: T.maxZ + 0.05 }, T.h - 4, glass, 1.5);
    // The wavy canopy over the curb.
    for (let x = T.minX; x < T.maxX; x += 16) {
      mesh(g, box(16, 0.4, 10), white, x + 8, 7 + Math.sin(x * 0.05) * 0.6, T.maxZ + 5);
      mesh(g, box(0.5, 7, 0.5), concrete, x + 8, 3.5, T.maxZ + 9.4);
    }
    sign(g, HE.world.terminalSign, (T.minX + T.maxX) / 2, T.h - 1.6, T.maxZ + 0.2, 34, 3.2, Math.PI / 2, '#1d70b8', '#ffffff', HE.world.terminalSub);
    const W = A.tower, tg = chunks.get(W.x, W.z);
    mesh(tg, new THREE.CylinderGeometry(W.r * 0.7, W.r, W.h, 10), concrete, W.x, W.h / 2, W.z);
    mesh(tg, new THREE.CylinderGeometry(W.r * 1.5, W.r * 1.2, 4, 10), glass, W.x, W.h + 2, W.z);
    mesh(tg, new THREE.CylinderGeometry(W.r * 1.6, W.r * 1.6, 0.6, 10), white, W.x, W.h + 4.3, W.z);
    sign(tg, HE.world.towerSign, W.x, 6, W.z + W.r + 0.1, 6, 1.2, Math.PI / 2);
    const H = A.hangar, hg = chunks.get(H.minX, H.minZ);
    block(hg, H, H.h, lam({ color: '#8d99ae' }));
    mesh(hg, new THREE.CylinderGeometry((H.maxZ - H.minZ) / 2, (H.maxZ - H.minZ) / 2, H.maxX - H.minX, 16, 1, false, 0, Math.PI), lam({ color: '#6c7a89' }), (H.minX + H.maxX) / 2, H.h, (H.minZ + H.maxZ) / 2).rotation.set(0, 0, Math.PI / 2);
    block(hg, { minX: H.minX + 6, maxX: H.maxX - 6, minZ: H.minZ - 0.15, maxZ: H.minZ + 0.1 }, H.h - 2, lam({ color: '#4a5562' }));
    sign(hg, HE.world.hangarSign, (H.minX + H.maxX) / 2, H.h - 1, H.minZ - 0.2, 12, 1.6, -Math.PI / 2);
    // Runway edge lights and a windsock.
    const R = A.runway, lightGeo = box(0.4, 0.3, 0.4), lightMat = lam({ color: '#ffd166', emissive: '#ffb703' });
    for (let x = R.minX + 5; x < R.maxX; x += 25) for (const z of [R.minZ + 1, R.maxZ - 1]) mesh(chunks.get(x, z), lightGeo, lightMat, x, 0.15, z).castShadow = false;
    const sg = chunks.get(R.minX + 30, R.minZ - 8);
    mesh(sg, box(0.2, 6, 0.2), M.darkMetal ?? concrete, R.minX + 30, 3, R.minZ - 8);
    mesh(sg, new THREE.ConeGeometry(0.6, 3, 8, 1, true), lam({ color: '#f77f00', side: THREE.DoubleSide }), R.minX + 31.5, 5.6, R.minZ - 8).rotation.z = Math.PI / 2;
    // The airside line: a red-and-white stripe along the apron's edge, with warning signs.
    const Z = A.airside, red = lam({ color: '#d62828' });
    if (Z) {
      for (let x = Z.minX; x < Z.maxX; x += 4) mesh(chunks.get(x, Z.maxZ), box(2, 0.03, 0.5), red, x + 1, 0.025, Z.maxZ).castShadow = false;
      for (const s of A.airsideSigns ?? []) {
        const g = chunks.get(s.x, s.z);
        mesh(g, box(0.12, 2.6, 0.12), concrete, s.x, 1.3, s.z);
        sign(g, HE.world.airsideSign, s.x, 2.3, s.z + 0.08, 2.8, 0.9, Math.PI / 2, '#d62828', '#ffffff', HE.world.airsideSub);
      }
    }
    const C = A.caravan, cg = chunks.get(C.minX, C.minZ);
    for (const x of [C.minX + 2, C.maxX - 2]) mesh(cg, new THREE.CylinderGeometry(0.45, 0.45, 0.3, 12).rotateX(Math.PI / 2), M.tire ?? lam({ color: '#1b1b1b' }), x, 0.45, C.maxZ + 0.1);
  }
  const B = L.beersheva;
  if (B) {
    const m = B.mall, g = chunks.get(m.minX, m.minZ);
    block(g, m, m.h, lam({ color: '#e9d8b4' }));
    block(g, { minX: m.minX + 4, maxX: m.maxX - 4, minZ: m.maxZ - 0.1, maxZ: m.maxZ + 0.08 }, 4, glass, 0.4);
    sign(g, HE.world.heatMallSign, (m.minX + m.maxX) / 2, m.h - 2, m.maxZ + 0.15, 22, 3, Math.PI / 2, '#d97706', '#ffffff', HE.world.heatMallSub);
    const St = B.station, sg = chunks.get(St.minX, St.minZ);
    for (let x = St.minX + 2; x < St.maxX - 1; x += 4) mesh(sg, box(1.6, 2.6, 0.12), lam({ color: '#3a2a1a' }), x + 1, 1.8, St.minZ - 0.07);
    sign(sg, HE.world.stationSign, (St.minX + St.maxX) / 2, St.h + 0.9, St.minZ - 0.2, 10, 1.4, -Math.PI / 2, '#5c4033', '#fff3d6');
    const T = B.tracks, sleeper = box(0.3, 0.12, 2.4), wood = lam({ color: '#5b4332' }), rail = lam({ color: '#6b6b6b' });
    for (let x = T.minX; x < T.maxX; x += 1.2) mesh(sg, sleeper, wood, x, 0.06, (T.minZ + T.maxZ) / 2).castShadow = false;
    for (const dz of [-0.7, 0.7]) mesh(sg, box(T.maxX - T.minX, 0.15, 0.1), rail, (T.minX + T.maxX) / 2, 0.18, (T.minZ + T.maxZ) / 2 + dz);
    const Lo = B.loco, black = lam({ color: '#232323' }), red = lam({ color: '#9b2226' }), lz = (Lo.minZ + Lo.maxZ) / 2;
    mesh(sg, new THREE.CylinderGeometry(1.1, 1.1, 9, 12).rotateZ(Math.PI / 2), black, Lo.minX + 7, 2.0, lz);
    block(sg, { minX: Lo.maxX - 5, maxX: Lo.maxX, minZ: Lo.minZ, maxZ: Lo.maxZ }, 3.4, black, 0.4);
    mesh(sg, new THREE.CylinderGeometry(0.35, 0.45, 1.4, 8), black, Lo.minX + 3, 3.6, lz);
    mesh(sg, box(Lo.maxX - Lo.minX, 0.4, 3.2), red, (Lo.minX + Lo.maxX) / 2, 0.8, lz);
    for (let x = Lo.minX + 2; x < Lo.maxX - 1; x += 3) for (const dz of [-1.6, 1.6]) mesh(sg, new THREE.CylinderGeometry(0.75, 0.75, 0.2, 14).rotateX(Math.PI / 2), red, x, 0.75, lz + dz);
    const W = B.waterTower, wg = chunks.get(W.x, W.z);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) mesh(wg, box(0.5, W.h, 0.5), concrete, W.x + dx * W.r * 0.6, W.h / 2, W.z + dz * W.r * 0.6);
    mesh(wg, new THREE.CylinderGeometry(W.r * 1.2, W.r * 0.9, 6, 12), lam({ color: '#d6ccc2' }), W.x, W.h + 3, W.z);
    sign(wg, HE.world.waterTowerSign, W.x, W.h + 3, W.z + W.r * 1.15, 6, 1.2, Math.PI / 2, '#0e7490', '#ffffff');
  }
  for (const G of L.garages ?? []) buildGarage(chunks.get(G.x, G.z), G, concrete);
}

/** A garage bay: back wall, a roof on posts, tire stacks, a sign. */
function buildGarage(parent, G, concrete) {
  const w = G.wall, tin = lam({ color: '#c8553d' }), tire = lam({ color: '#1b1b1b' });
  block(parent, w, 4.2, concrete);
  const alongX = Math.abs(Math.cos(G.angle)) > 0.5;
  const roof = { minX: G.x - G.hw, maxX: G.x + G.hw, minZ: G.z - G.hd, maxZ: G.z + G.hd };
  mesh(parent, box(roof.maxX - roof.minX, 0.25, roof.maxZ - roof.minZ), tin, G.x, 4.3, G.z).castShadow = true;
  const fx = Math.round(Math.cos(G.angle)), fz = Math.round(Math.sin(G.angle));
  for (const s of [-1, 1]) {
    const px = alongX ? G.x - fx * (G.hw - 0.4) : G.x + s * (G.hw - 0.4), pz = alongX ? G.z + s * (G.hd - 0.4) : G.z - fz * (G.hd - 0.4);
    mesh(parent, box(0.3, 4.2, 0.3), concrete, px, 2.1, pz);
  }
  for (const t of G.tires) for (let k = 0; k < 4; k++) mesh(parent, new THREE.TorusGeometry(0.36, 0.13, 6, 12).rotateX(Math.PI / 2), tire, t.x, 0.14 + k * 0.27, t.z);
  const sx = (w.minX + w.maxX) / 2 - fx * 0.32, sz = (w.minZ + w.maxZ) / 2 - fz * 0.32;
  sign(parent, HE.shops.titles.garage, sx, 3.3, sz, 7, 1.1, G.angle + Math.PI, '#c8553d', '#ffffff');
}
