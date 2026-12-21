// @ts-check
import * as THREE from 'three';
import { lam, mesh, sign } from './newRegionModels.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxMesh } from '../render/boxMerge.js';
import { instanceModel, mergeParts, local } from '../render/instancing.js';
import { HE } from '../ui/strings.he.js';

/**
 * The Bahá'í Gardens on the Carmel (layout/haifaGardens.js), drawn with few draw calls:
 * - every retaining wall, lawn, flower bed, hedge, path and the stair treads → ONE vertex-colored merged mesh;
 * - the cypresses → one instanced model;
 * - the shrine (white arcaded base, drum with tall windows, golden ribbed dome, finial) → a group in the root, never
 *   chunk-culled, so the golden dome shows from the city, the port and Route 70 / Highway 2 below.
 */
const COLORS = {
  wall: '#e9e1cf', parapet: '#f6f1e6', lawn: '#4f9a3c', lawnDark: '#3f8331', path: '#e4cf9f', hedge: '#2f6b2a',
  beds: ['#d94a3d', '#f2b134', '#c2417a', '#f4f0e6'], stair: '#efe6d3', urn: '#d8cfba',
  shrine: '#f6f4ee', column: '#fbfaf6', drum: '#efeae0', gold: '#f0b628', goldEmissive: '#8a5a00',
};
const CONFIG = { lawnLift: 0.06, bedLift: 0.18, hedgeH: 0.9, parapetH: 0.75, ribs: 18, windows: 12 };

/** Replace a group's child meshes with one merged mesh per material (their local transforms baked in). @param {THREE.Group} group */
function bakeByMaterial(group) {
  const byMat = new Map();
  for (const c of [...group.children]) {
    if (!(c instanceof THREE.Mesh)) continue;
    c.updateMatrix();
    const geo = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    geo.applyMatrix4(c.matrix);
    if (!byMat.has(c.material)) byMat.set(c.material, []);
    byMat.get(c.material).push(geo);
    group.remove(c);
  }
  for (const [mat, geos] of byMat) mesh(group, mergeGeometries(geos), mat);
}

/** @param {THREE.Object3D} root @param {any} layout @param {any} chunks @param {(x:number, z:number) => number} ground */
export function buildGardenModels(root, layout, chunks, ground) {
  const G = layout.haifaGardens;
  if (!G) return;
  const R = G.rect, E = G.edges, Lv = G.levels, [s0, s1] = G.stair, boxes = [], C = (h) => new THREE.Color(h);
  const add = (minX, maxX, minY, maxY, minZ, maxZ, color) => boxes.push({ minX, maxX, minY, maxY, minZ, maxZ, color: C(color) });
  const mid = (R.minZ + R.maxZ) / 2;
  for (let k = 0; k < Lv.length; k++) {
    const x0 = E[k], x1 = E[k + 1], y = Lv[k];
    // The terrace's retaining wall (on its low side, k > 0) with a parapet; both halves leave the stair open.
    if (k > 0) for (const [z0, z1] of [[R.minZ, s0], [s1, R.maxZ]]) {
      add(x0 - G.riser, x0, Lv[k - 1] - 0.3, y, z0, z1, COLORS.wall);
      add(x0 - 0.35, x0, y, y + CONFIG.parapetH, z0, z1, COLORS.parapet);
    }
    if (k === G.whole) continue; // the shrine's terrace is paved (drawn below)
    // A gravel path beside the stair, then lawn out to the flanks, with symmetrical beds and hedges.
    const a = x0 + (k > 0 ? 0.3 : 0), b = x1 - G.riser - 0.1;
    if (b - a < 1) continue;
    for (const side of [-1, 1]) {
      const zIn = side < 0 ? s0 : s1, zOut = side < 0 ? R.minZ : R.maxZ, zp = zIn + side * 2, lo = Math.min(zp, zOut), hi = Math.max(zp, zOut);
      add(a, b, y, y + 0.03, Math.min(zIn, zp), Math.max(zIn, zp), COLORS.path);
      add(a, b, y, y + CONFIG.lawnLift, lo, hi, k % 2 ? COLORS.lawn : COLORS.lawnDark);
      // Two beds per side: star-like diamonds of color, mirrored across the axis.
      const bedC = COLORS.beds[k % COLORS.beds.length], zc = zIn + side * 9, w = Math.min(1.4, (b - a) / 3);
      for (const dz of [-3.2, 3.2]) add((a + b) / 2 - w, (a + b) / 2 + w, y, y + CONFIG.bedLift, zc + dz - 1.2, zc + dz + 1.2, bedC);
      add(a + 0.4, b - 0.4, y, y + 0.3, zc - 0.25, zc + 0.25, COLORS.beds[(k + 2) % COLORS.beds.length]);
      // Low clipped hedge along the outer flank.
      add(a, b, y, y + CONFIG.hedgeH, side < 0 ? zOut : zOut - 1, side < 0 ? zOut + 1 : zOut, COLORS.hedge);
    }
  }
  // The shrine terrace: pale paving, lawns in front and behind, a path ring around the shrine.
  const w = G.whole, yw = Lv[w], S = G.shrine;
  add(E[w] + 0.3, E[w + 1] - G.riser - 0.1, yw, yw + 0.04, R.minZ + 1, R.maxZ - 1, COLORS.path);
  for (const [z0, z1] of [[R.minZ + 2, S.z - S.base / 2 - 3], [S.z + S.base / 2 + 3, R.maxZ - 2]]) add(E[w] + 1, E[w + 1] - 3, yw, yw + CONFIG.lawnLift, z0, z1, COLORS.lawn);
  // Stair treads: one every 0.32 m of rise, over the straight flights (the terrain is the slope under them).
  for (let x = E[0]; x < E[E.length - 1] - 0.3; x += 0.6) {
    if (x >= E[w] && x < E[w + 1]) continue;
    const y = ground(x + 0.3, G.axisZ);
    add(x, x + 0.6, y - 0.4, y + 0.08, s0 + 0.2, s1 - 0.2, COLORS.stair);
    // Cheek walls along both sides of the flight, up to whichever is higher: the stair or the terrace beside it.
    let k = 0;
    while (x >= E[k + 1]) k++;
    const hi = Math.max(y, Lv[k]) + 0.7, lo = Math.min(y, Lv[k]) - 0.4;
    add(x, x + 0.6, lo, hi, s0 - 0.1, s0 + 0.3, COLORS.parapet);
    add(x, x + 0.6, lo, hi, s1 - 0.3, s1 + 0.1, COLORS.parapet);
  }
  const mat = lam({ vertexColors: true });
  const g = chunks.get((R.minX + R.maxX) / 2, mid), m = boxMesh(boxes, mat, { colors: true, bottom: false });
  if (m) g.add(m);

  // Cypresses: a dark slim cone on a short trunk.
  const cyp = mergeParts([
    { geo: new THREE.CylinderGeometry(0.12, 0.16, 1.2, 6), mat: lam({ color: '#5b4632' }), local: local(0, 0.6, 0) },
    { geo: new THREE.ConeGeometry(0.75, 6.4, 8), mat: lam({ color: '#2c5a2a', flatShading: true }), local: local(0, 4, 0) },
  ]);
  instanceModel(g, cyp, G.cypresses.map((c) => ({ x: c.x, y: c.y, z: c.z, s: 0.9 + ((c.x * 7 + c.z) % 3) * 0.06 })));

  // The shrine: in the root group (not chunk-culled) so the dome can be seen from far.
  const sh = new THREE.Group();
  sh.position.set(S.x, S.y, S.z);
  root.add(sh);
  const white = lam({ color: COLORS.shrine }), col = lam({ color: COLORS.column }), drum = lam({ color: COLORS.drum });
  // Gilded tiles: only half metallic (a fully metallic dome just mirrors the blue sky), with a warm glow so it reads gold from afar.
  const gold = new THREE.MeshStandardMaterial({ color: COLORS.gold, metalness: 0.45, roughness: 0.32, emissive: COLORS.goldEmissive, emissiveIntensity: 0.9 });
  const b = S.base;
  mesh(sh, new THREE.BoxGeometry(b + 1.2, 0.6, b + 1.2), white, 0, 0.3, 0); // the podium
  mesh(sh, new THREE.BoxGeometry(b - 2.2, S.baseH - 0.6, b - 2.2), white, 0, 0.6 + (S.baseH - 0.6) / 2, 0); // the inner hall
  // The arcade: slim columns all round, a cornice on top, a low balustrade with pinnacles at the corners.
  const colGeo = new THREE.CylinderGeometry(0.22, 0.26, S.baseH - 1.6, 8);
  for (let k = 0; k <= 6; k++) {
    const t = -b / 2 + 0.5 + (k / 6) * (b - 1);
    for (const [x, z] of [[t, -b / 2 + 0.5], [t, b / 2 - 0.5], [-b / 2 + 0.5, t], [b / 2 - 0.5, t]]) mesh(sh, colGeo, col, x, 0.6 + (S.baseH - 1.6) / 2, z).castShadow = false;
  }
  mesh(sh, new THREE.BoxGeometry(b, 1, b), white, 0, S.baseH - 0.5, 0);
  mesh(sh, new THREE.BoxGeometry(b + 0.3, 0.5, b + 0.3), col, 0, S.baseH + 0.25, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    mesh(sh, new THREE.CylinderGeometry(0.25, 0.35, 1.6, 8), col, sx * (b / 2 - 0.2), S.baseH + 1.3, sz * (b / 2 - 0.2));
    mesh(sh, new THREE.SphereGeometry(0.28, 8, 6), gold, sx * (b / 2 - 0.2), S.baseH + 2.25, sz * (b / 2 - 0.2)).castShadow = false;
  }
  // The octagonal clerestory, then the drum with tall windows.
  const y1 = S.baseH + 0.5;
  mesh(sh, new THREE.CylinderGeometry(S.drumR + 0.9, S.drumR + 1.1, 1.8, 8), white, 0, y1 + 0.9, 0);
  const yd = y1 + 1.8;
  mesh(sh, new THREE.CylinderGeometry(S.drumR, S.drumR, S.drumH, 24), drum, 0, yd + S.drumH / 2, 0);
  const win = lam({ color: '#4a6b7d', emissive: '#203a48' }), wGeo = new THREE.BoxGeometry(0.12, S.drumH * 0.6, 0.55);
  for (let k = 0; k < CONFIG.windows; k++) {
    const a = (k / CONFIG.windows) * Math.PI * 2, wm = mesh(sh, wGeo, win, Math.cos(a) * S.drumR, yd + S.drumH / 2, Math.sin(a) * S.drumR);
    wm.rotation.y = -a; wm.castShadow = false;
  }
  mesh(sh, new THREE.CylinderGeometry(S.drumR + 0.25, S.drumR + 0.25, 0.4, 24), col, 0, yd + S.drumH + 0.2, 0);
  // The golden dome (a little taller than a half sphere), ribs, a lantern and a finial.
  const yb = yd + S.drumH + 0.4, dome = mesh(sh, new THREE.SphereGeometry(S.domeR, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), gold, 0, yb, 0);
  dome.scale.y = 1.25;
  const rib = new THREE.TorusGeometry(S.domeR + 0.02, 0.07, 4, 24, Math.PI / 2), ribMat = lam({ color: '#b8892a' });
  for (let k = 0; k < CONFIG.ribs; k++) {
    // A quarter circle from the dome's rim (+x) up to its top (+y), turned around the axis.
    const r = mesh(sh, rib, ribMat, 0, yb, 0);
    r.scale.y = 1.25; r.rotation.y = (k / CONFIG.ribs) * Math.PI * 2; r.castShadow = false;
  }
  const yt = yb + S.domeR * 1.25;
  mesh(sh, new THREE.CylinderGeometry(0.45, 0.6, 1, 8), white, 0, yt + 0.4, 0);
  mesh(sh, new THREE.ConeGeometry(0.35, 1.1, 8), gold, 0, yt + 1.45, 0);
  bakeByMaterial(sh); // ~80 parts → one mesh per material (6 draw calls; it's never culled)
  // The gate on Hanamal / Highway 2: two stone posts, an iron arch, the name sign.
  const gg = chunks.get(G.gate.x, G.axisZ), gy = ground(G.gate.x, G.axisZ);
  for (const z of G.gate.posts) mesh(gg, new THREE.BoxGeometry(1, 3.2, 1), white, G.gate.x, ground(G.gate.x, z) + 1.6, z);
  mesh(gg, new THREE.BoxGeometry(0.3, 0.3, G.gate.posts[1] - G.gate.posts[0] + 1), lam({ color: '#2b2b2b' }), G.gate.x, gy + 3.6, G.axisZ);
  sign(gg, HE.world.gardensSign, G.gate.x - 0.55, gy + 4.4, G.axisZ, 7, 1.1, Math.PI, '#1f4d2b', '#f6e7b0');
}
