// @ts-check
import * as THREE from 'three';
import { lam, box, mesh, block, sign } from './newRegionModels.js';
import { instanceModel } from '../render/instancing.js';
import { HE } from '../ui/strings.he.js';
import { setBoxWorldUV } from '../render/materials.js';
import { cloneSurface } from '../render/pbrSurfaces.js';
import { SURFACES } from '../data/surfaces.js';

/**
 * Static meshes for the highways and the newer regions: gas stations (shop, canopy, pumps, price board), speed-camera
 * poles, the checkpoints' booths, Jerusalem (old wall + towers + gate, the white string bridge), the crater overlook
 * (binoculars, sign), the Kinneret pier's rails, and Ben Gurion's perimeter fence with the service gate's booth.
 * Things that move or switch (camera flashes, the manned checkpoints, the boom barrier) belong to systems/Highway.js.
 */
const STONE = '#e3d3b0', STONE_DARK = '#c9b48a';
const CONFIG_STONE = { towerTint: '#d9c7a2' }; // multiplies the limestone: the towers read older and darker

/** @param {any} L layout @param {any} M materials @param {any} chunks @param {(x:number, z:number) => number} Y ground height */
export function buildRoadModels(L, M, chunks, Y) {
  const white = lam({ color: '#f4f4f2' }), red = lam({ color: '#d62828' }), yellow = lam({ color: '#ffc300' }), gray = lam({ color: '#6c757d' });
  for (const s of L.stops ?? []) gasStation(chunks.get((s.rect.minX + s.rect.maxX) / 2, (s.rect.minZ + s.rect.maxZ) / 2), s, Y, { white, red, yellow, gray, M });
  for (const c of L.speedCameras ?? []) {
    const g = chunks.get(c.x, c.z, 'near'), y = Y(c.x, c.z);
    mesh(g, new THREE.CylinderGeometry(0.1, 0.12, 4.5, 8), gray, c.x, y + 2.25, c.z);
    const head = mesh(g, box(0.7, 0.45, 0.45), lam({ color: '#cfd4da' }), c.x, y + 4.4, c.z);
    head.rotation.y = -c.angle;
  }
  for (const cp of L.checkpoints ?? []) {
    const g = chunks.get(cp.booth.x, cp.booth.z), y = Y(cp.booth.x, cp.booth.z);
    block(g, { minX: cp.booth.x - 1.1, maxX: cp.booth.x + 1.1, minZ: cp.booth.z - 1.1, maxZ: cp.booth.z + 1.1 }, 2.6, white, y);
    block(g, { minX: cp.booth.x - 1.2, maxX: cp.booth.x + 1.2, minZ: cp.booth.z - 1.2, maxZ: cp.booth.z + 1.2 }, 0.25, lam({ color: '#1d4e89' }), y + 2.6);
  }
  if (L.jerusalem) jerusalem(chunks, L.jerusalem, Y, M);
  if (L.ramon) overlook(chunks, L.ramon, Y);
  if (L.galilee) pierRails(chunks.get(L.galilee.pier.minX, L.galilee.pier.minZ), L.galilee.pier, M);
  if (L.airport?.fence) airportFence(chunks, L.airport, M, Y);
}

function gasStation(g, s, Y, { white, red, yellow, gray, M }) {
  const S = s.shop, base = Y((S.minX + S.maxX) / 2, (S.minZ + S.maxZ) / 2);
  block(g, S, S.h, white, base);
  block(g, { minX: S.minX - 0.05, maxX: S.maxX + 0.05, minZ: S.minZ - 0.05, maxZ: S.maxZ + 0.05 }, 0.6, red, base + S.h - 0.9);
  const cx = (S.minX + S.maxX) / 2, cz = (S.minZ + S.maxZ) / 2, fa = S.face;
  const fx = cx + Math.cos(fa) * ((S.maxX - S.minX) / 2 + 0.06), fz = cz + Math.sin(fa) * ((S.maxZ - S.minZ) / 2 + 0.06);
  sign(g, HE.world.gasSign, fx, base + S.h - 0.6, fz, 6, 0.9, fa, '#d62828', '#ffffff');
  // The canopy: a flat roof on four posts with a red edge, and the pumps under it.
  const C = s.canopy, top = Y((C.minX + C.maxX) / 2, (C.minZ + C.maxZ) / 2) + 5.2;
  block(g, C, 0.5, white, top - 0.5);
  block(g, { minX: C.minX - 0.05, maxX: C.maxX + 0.05, minZ: C.minZ - 0.05, maxZ: C.maxZ + 0.05 }, 0.35, red, top - 0.55);
  for (const [x, z] of [[C.minX + 0.4, C.minZ + 0.4], [C.maxX - 0.4, C.minZ + 0.4], [C.minX + 0.4, C.maxZ - 0.4], [C.maxX - 0.4, C.maxZ - 0.4]]) mesh(g, box(0.36, 5.2, 0.36), gray, x, top - 2.6, z);
  const light = lam({ color: '#ffffff', emissive: '#fffbe0', emissiveIntensity: 0.8 });
  block(g, { minX: C.minX + 1, maxX: C.maxX - 1, minZ: C.minZ + 1, maxZ: C.maxZ - 1 }, 0.04, light, top - 0.55);
  for (const p of s.pumps) {
    const y = Y(p.x, p.z), w = p.alongZ ? [0.9, 3.2] : [3.2, 0.9];
    mesh(g, box(w[0], 0.2, w[1]), lam({ color: '#adb5bd' }), p.x, y + 0.1, p.z);
    for (const o of [-0.8, 0.8]) {
      const px = p.alongZ ? p.x : p.x + o, pz = p.alongZ ? p.z + o : p.z;
      mesh(g, box(0.6, 1.5, 0.45), red, px, y + 0.95, pz);
      mesh(g, box(0.45, 0.3, 0.47), lam({ color: '#212529', emissive: '#2a9d8f', emissiveIntensity: 0.6 }), px, y + 1.45, pz);
    }
  }
  // The price board on a tall pole at the road edge of the forecourt.
  const alongZ = s.pumps[0]?.alongZ ?? true;
  const bx = alongZ ? (C.minX + C.maxX) / 2 : C.maxX + 3, bz = alongZ ? C.maxZ + 3 : (C.minZ + C.maxZ) / 2, by = Y(bx, bz);
  mesh(g, box(0.25, 6, 0.25), gray, bx, by + 3, bz);
  sign(g, HE.world.gasPrice, bx, by + 6.4, bz, 3.4, 1.4, fa + Math.PI, '#ffc300', '#1b1b1b');
  sign(g, HE.world.gasPrice, bx, by + 6.4, bz, 3.4, 1.4, fa, '#ffc300', '#1b1b1b');
  void M; void yellow;
}

function jerusalem(chunks, J, Y, M) {
  // Jerusalem stone (shared PBR limestone, render/pbrSurfaces.js); the towers are a darker, older tint of it.
  const stone = M.jerusalemStone ?? lam({ color: STONE });
  const dark = M.jerusalemStone ? cloneSurface(M.jerusalemStone) : lam({ color: STONE_DARK });
  if (M.jerusalemStone) dark.color.set(CONFIG_STONE.towerTint);
  const T = SURFACES.jerusalemStone.tile;
  /** A stone block whose texture tiles in meters (blocks keep their real size on any wall). */
  const stoneBlock = (g, r, h, mat, y0) => {
    const m = block(g, r, h, mat, y0);
    setBoxWorldUV(m.geometry, r.maxX - r.minX, h, r.maxZ - r.minZ, T, T);
    return m;
  };
  for (const w of J.wall) {
    const g = chunks.get((w.minX + w.maxX) / 2, (w.minZ + w.maxZ) / 2), base = Math.min(Y(w.minX, w.minZ), Y(w.maxX, w.maxZ)) - 0.3;
    const top = Y((w.minX + w.maxX) / 2, w.minZ) + J.gate.h;
    stoneBlock(g, w, top - base, stone, base);
    // Crenellations along the top (one shared, world-UV'd geometry).
    const cd = w.maxZ - w.minZ, cren = setBoxWorldUV(box(0.8, 0.8, cd), 0.8, 0.8, cd, T, T);
    for (let x = w.minX + 0.6; x < w.maxX - 0.4; x += 1.6) mesh(g, cren, stone, x, top + 0.4, (w.minZ + w.maxZ) / 2);
  }
  for (const x of J.towers) {
    const r = { minX: x, maxX: x + 5, minZ: J.gate.z[0] - 1, maxZ: J.gate.z[1] + 1 }, g = chunks.get(x + 2.5, r.minZ);
    const base = Y(x + 2.5, r.minZ) - 0.3;
    stoneBlock(g, r, J.gate.h + 3.3, dark, base);
  }
  // The gate: an arch block over Jaffa Road (traffic passes under), with its name.
  const G = J.gate, g = chunks.get((G.minX + G.maxX) / 2, G.z[0]), gy = Y((G.minX + G.maxX) / 2, G.z[0]);
  stoneBlock(g, { minX: G.minX, maxX: G.maxX, minZ: G.z[0], maxZ: G.z[1] }, 2, stone, gy + G.h - 1.2);
  sign(g, HE.world.wallGate, (G.minX + G.maxX) / 2, gy + G.h - 0.2, G.z[1] + 0.05, 5, 0.9, Math.PI / 2, STONE_DARK, '#3b2a1e');
  // The string bridge: a leaning white pylon, a slim deck over the highway, cables fanning down to it.
  const B = J.bridge, bg = chunks.get(B.x, 0), by = Y(B.x, 0), white = lam({ color: '#f8f9fa' });
  const py = Y(B.x, B.pylonZ);
  const pylon = mesh(bg, new THREE.CylinderGeometry(0.35, 0.8, B.h, 10), white, B.x, py + B.h / 2, B.pylonZ);
  pylon.rotation.x = 0.12;
  mesh(bg, box(3.6, 0.6, B.z[1] - B.z[0]), white, B.x, by + B.deckY + 0.3, (B.z[0] + B.z[1]) / 2);
  const top = new THREE.Vector3(B.x, py + B.h - 1, B.pylonZ + Math.sin(0.12) * B.h / 2), pts = [];
  for (let k = 0; k <= 8; k++) for (const sx of [-1.6, 1.6]) pts.push(top.clone(), new THREE.Vector3(B.x + sx, by + B.deckY + 0.6, B.z[0] + (k / 8) * (B.z[1] - B.z[0])));
  const cables = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#dee2e6' }));
  bg.add(cables);
  void M;
}

function overlook(chunks, R, Y) {
  const O = R.overlook, g = chunks.get((O.minX + O.maxX) / 2, O.minZ), metal = lam({ color: '#495057' });
  // Railing posts and a top bar along the crater edge.
  for (let x = O.minX + 0.5; x < O.maxX; x += 2) mesh(g, box(0.08, 1.1, 0.08), metal, x, Y(x, O.maxZ - 0.15) + 0.7, O.maxZ - 0.15);
  for (let x = O.minX; x < O.maxX - 0.1; x += 8) { const x1 = Math.min(O.maxX, x + 8), y = (Y(x, O.maxZ) + Y(x1, O.maxZ)) / 2; mesh(g, box(x1 - x, 0.06, 0.06), metal, (x + x1) / 2, y + 1.25, O.maxZ - 0.15); }
  for (const b of R.binoculars) {
    const y = Y(b.x, b.z);
    mesh(g, box(0.12, 1.2, 0.12), metal, b.x, y + 0.75, b.z);
    const head = mesh(g, box(0.5, 0.22, 0.3), lam({ color: '#2a9d8f' }), b.x, y + 1.45, b.z + 0.1);
    head.rotation.x = -0.25;
  }
  sign(g, HE.world.overlookSign, O.minX + 3, Y(O.minX + 3, O.minZ + 1) + 2.2, O.minZ + 1, 3.6, 0.7, -Math.PI / 2, '#7a4b2a', '#ffffff');
}

function pierRails(g, P, M) {
  const wood = M.wood ?? lam({ color: '#9c6b3e' });
  for (const x of [P.minX + 0.07, P.maxX - 0.08]) mesh(g, box(0.15, 0.12, P.maxZ - P.minZ - 3), wood, x, P.y + 1, (P.minZ + P.maxZ - 3) / 2);
  mesh(g, box(P.maxX - P.minX, 0.12, 0.15), wood, (P.minX + P.maxX) / 2, P.y + 1, P.minZ + 0.07);
  for (let z = P.minZ + 1; z < P.maxZ; z += 3) for (const x of [P.minX + 0.2, P.maxX - 0.2]) mesh(g, new THREE.CylinderGeometry(0.12, 0.12, 2.6, 6), wood, x, P.y - 0.8, z);
}

/** Chain-link panels on posts every 4 m, a wire on top; the service gate's booth and sign. */
function airportFence(chunks, A, M, Y) {
  const panel = lam({ color: '#9aa3a8', transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
  const posts = [];
  for (const s of A.fence) {
    const g = chunks.get((s.minX + s.maxX) / 2, (s.minZ + s.maxZ) / 2), alongX = s.maxX - s.minX > s.maxZ - s.minZ;
    const len = alongX ? s.maxX - s.minX : s.maxZ - s.minZ;
    for (let o = 0; o < len; o += 40) {
      const l = Math.min(40, len - o), cx = alongX ? s.minX + o + l / 2 : (s.minX + s.maxX) / 2, cz = alongX ? (s.minZ + s.maxZ) / 2 : s.minZ + o + l / 2;
      const p = mesh(g, new THREE.PlaneGeometry(l, 3), panel, cx, 1.6, cz);
      p.castShadow = false;
      if (!alongX) p.rotation.y = Math.PI / 2;
      mesh(g, alongX ? box(l, 0.05, 0.05) : box(0.05, 0.05, l), M.metal, cx, 3.2, cz).castShadow = false;
    }
    for (let o = 0; o <= len; o += 4) posts.push(alongX ? { x: s.minX + o, z: (s.minZ + s.maxZ) / 2 } : { x: (s.minX + s.maxX) / 2, z: s.minZ + o });
  }
  const postGeo = new THREE.CylinderGeometry(0.06, 0.06, 3.3, 6).translate(0, 1.65, 0);
  chunks.each(posts, (p) => p, 'near', (g, list) => instanceModel(g, [{ geo: postGeo, mat: M.metal, cast: false }], list));
  const G = A.gate, g = chunks.get(G.x, G.z), y = Y(G.booth.x, G.booth.z);
  block(g, { minX: G.booth.x - 1.25, maxX: G.booth.x + 1.25, minZ: G.booth.z - 1.25, maxZ: G.booth.z + 1.25 }, 2.6, lam({ color: '#f1f3f5' }), y);
  block(g, { minX: G.booth.x - 1.4, maxX: G.booth.x + 1.4, minZ: G.booth.z - 1.4, maxZ: G.booth.z + 1.4 }, 0.25, lam({ color: '#c1121f' }), y + 2.6);
  sign(g, HE.world.airportGateSign, G.x, 3.6, G.z + 0.3, 6, 0.8, Math.PI / 2, '#c1121f', '#ffffff');
  for (const x of [G.minX - 0.2, G.maxX + 0.2]) mesh(g, box(0.25, 3.8, 0.25), M.metal, x, 1.9, G.z);
}
