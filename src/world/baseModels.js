// @ts-check
import * as THREE from 'three';
import { HE } from '../ui/strings.he.js';
import { terrainHeight } from './terrain.js';
import { lam, box, mesh, block, sign } from './newRegionModels.js';

/**
 * Meshes for the two army bases (fences, gate + booth, watchtowers, hangars, trucks / jeeps / APC, radar, antennas,
 * camouflage nets, sandbags, the flag) and the resort extras (Hermon: snowmen, sleds, ski racks, snow piles, signs;
 * Eilat: the pier, boats, a banana boat, loungers, stalls). Generic and fictional: no insignia, no unit names.
 */
const PAINT = { negev: '#b59a64', hermon: '#4b5a3a' };

/** @param {any} L layout @param {any} M materials @param {any} chunks */
export function buildBaseModels(L, M, chunks) {
  const T = (x, z) => terrainHeight(L.terrain ?? [], x, z);
  for (const B of L.bases ?? []) buildBase(B, L, M, chunks, T);
  if (L.resort) buildResort(L.resort, M, chunks, T);
}

function buildBase(B, L, M, chunks, T) {
  const paint = lam({ color: PAINT[B.kind] }), dark = lam({ color: '#2f3326' }), fenceMat = lam({ color: '#9aa0a6', transparent: true, opacity: 0.55 });
  const wire = lam({ color: '#5a5f64' }), sand = lam({ color: '#c8b48a' }), white = lam({ color: '#f1f3f5' });
  // Fences in 10 m pieces that follow the slope, with barbed wire on top.
  for (const [x0, x1, z0, z1] of B.fences) {
    const alongX = x1 - x0 > z1 - z0, len = alongX ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(len / 10));
    for (let i = 0; i < n; i++) {
      const r = alongX ? { minX: x0 + (len * i) / n, maxX: x0 + (len * (i + 1)) / n, minZ: z0, maxZ: z1 } : { minX: x0, maxX: x1, minZ: z0 + (len * i) / n, maxZ: z0 + (len * (i + 1)) / n };
      const cx = (r.minX + r.maxX) / 2, cz = (r.minZ + r.maxZ) / 2, y = T(cx, cz) - 0.4, g = chunks.get(cx, cz);
      block(g, { ...r, minX: r.minX + (alongX ? 0 : 0.05), maxX: r.maxX - (alongX ? 0 : 0.05) }, 3.0, fenceMat, y).castShadow = false;
      mesh(g, new THREE.CylinderGeometry(0.18, 0.18, alongX ? r.maxX - r.minX : r.maxZ - r.minZ, 6).rotateZ(alongX ? Math.PI / 2 : 0).rotateX(alongX ? 0 : Math.PI / 2), wire, cx, y + 3.15, cz);
      mesh(g, box(0.15, 3.2, 0.15), wire, r.minX, y + 1.6, r.minZ);
    }
  }
  // Gate: booth, a striped barrier arm (raised), the warning sign facing the road.
  const G = B.gate, gg = chunks.get(G.x, G.z), gy = T(G.x, G.z);
  const bo = G.booth;
  block(gg, { minX: bo.x - 1.3, maxX: bo.x + 1.3, minZ: bo.z - 1.3, maxZ: bo.z + 1.3 }, 2.6, white, T(bo.x, bo.z));
  block(gg, { minX: bo.x - 1.5, maxX: bo.x + 1.5, minZ: bo.z - 1.5, maxZ: bo.z + 1.5 }, 0.2, dark, T(bo.x, bo.z) + 2.6);
  const out = { x: -Math.cos(G.angle), z: -Math.sin(G.angle) }, side = { x: -out.z, z: out.x };
  // The barrier arm stands raised at the gate's edge: open (but the guard is watching).
  const ax = G.x + side.x * (G.w / 2 - 0.5), az = G.z + side.z * (G.w / 2 - 0.5);
  mesh(gg, box(0.5, 1.0, 0.5), white, ax, gy + 0.5, az);
  mesh(gg, box(0.18, 6, 0.18), lam({ color: '#d62828' }), ax, gy + 4, az);
  const sx = G.x + side.x * (G.w / 2 + 3) + out.x * 2, sz = G.z + side.z * (G.w / 2 + 3) + out.z * 2;
  for (const o of [-1.2, 1.2]) mesh(gg, box(0.12, 2.2, 0.12), wire, sx + side.x * o, T(sx, sz) + 1.1, sz + side.z * o);
  sign(gg, HE.world.baseGate, sx, T(sx, sz) + 2.4, sz, 3.4, 1.2, Math.atan2(out.z, out.x), '#b91c1c', '#ffffff', HE.world.baseGateSub);
  // Watchtowers.
  for (const t of B.towers) {
    const g = chunks.get(t.x, t.z), y = T(t.x, t.z);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) mesh(g, box(0.2, 6, 0.2), dark, t.x + dx * 1.1, y + 3, t.z + dz * 1.1);
    block(g, { minX: t.x - 1.4, maxX: t.x + 1.4, minZ: t.z - 1.4, maxZ: t.z + 1.4 }, 1.6, paint, y + 6);
    block(g, { minX: t.x - 1.7, maxX: t.x + 1.7, minZ: t.z - 1.7, maxZ: t.z + 1.7 }, 0.2, dark, y + 7.8);
  }
  // Hangars: walls and a half-cylinder roof.
  for (const H of B.hangars) {
    const g = chunks.get((H.minX + H.maxX) / 2, (H.minZ + H.maxZ) / 2), w = H.maxX - H.minX, d = H.maxZ - H.minZ;
    block(g, H, H.h * 0.55, paint, H.y);
    // Upper half of a cylinder lying along z (θ from π/2 to 3π/2 ends up on top after rotateX), flattened.
    const roof = mesh(g, new THREE.CylinderGeometry(w / 2, w / 2, d, 16, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), paint, (H.minX + H.maxX) / 2, H.y + H.h * 0.55, (H.minZ + H.maxZ) / 2);
    roof.scale.y = (H.h * 0.45) / (w / 2);
    block(g, { minX: H.minX + 4, maxX: H.maxX - 4, minZ: H.minZ - 0.12, maxZ: H.minZ + 0.1 }, H.h * 0.5, dark, H.y);
  }
  // Snow on the Hermon barracks' roofs.
  for (const b of L.buildings) if (b.military === 'hermon') block(chunks.get(b.minX, b.minZ), { minX: b.minX - 0.3, maxX: b.maxX + 0.3, minZ: b.minZ - 0.3, maxZ: b.maxZ + 0.3 }, 0.4, white, b.base + b.h);
  for (const v of B.vehicles) buildMilVehicle(chunks.get(v.x, v.z), v, paint, dark);
  for (const [x0, x1, z0, z1] of B.sandbags) block(chunks.get(x0, z0), { minX: x0, maxX: x1, minZ: z0, maxZ: z1 }, 1.1, sand, T(x0, z0));
  for (const [x0, x1, z0, z1] of B.nets) {
    const g = chunks.get(x0, z0), y = T(x0, z0);
    mesh(g, box(x1 - x0, 0.08, z1 - z0), lam({ color: B.kind === 'negev' ? '#a08a5a' : '#556b2f', transparent: true, opacity: 0.85 }), (x0 + x1) / 2, y + 3.6, (z0 + z1) / 2).castShadow = true;
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) mesh(g, box(0.12, 3.6, 0.12), dark, x, y + 1.8, z);
  }
  const F = B.flag, fg = chunks.get(F.x, F.z), fy = T(F.x, F.z);
  mesh(fg, box(0.15, 10, 0.15), M.metal, F.x, fy + 5, F.z);
  mesh(fg, box(0.05, 1.6, 2.4), white, F.x, fy + 9, F.z + 1.25);
  for (const dy of [-0.55, 0.55]) mesh(fg, box(0.06, 0.18, 2.4), lam({ color: '#1d4ed8' }), F.x, fy + 9 + dy, F.z + 1.25);
  if (B.radar) {
    const R = B.radar, g = chunks.get(R.x, R.z);
    mesh(g, new THREE.CylinderGeometry(R.r * 0.8, R.r * 0.9, 4, 12), white, R.x, R.y + 2, R.z);
    mesh(g, new THREE.SphereGeometry(R.r, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), white, R.x, R.y + 4, R.z);
  }
  for (const a of B.antennas) mesh(chunks.get(a.x, a.z), new THREE.CylinderGeometry(0.08, 0.2, 16, 6), M.metal, a.x, a.y + 8, a.z);
  if (B.helipad) {
    const H = B.helipad, g = chunks.get(H.x, H.z), y = T(H.x, H.z) + 0.14;
    for (const [w, d, dx] of [[0.6, 5, -1.5], [0.6, 5, 1.5], [3, 0.6, 0]]) mesh(g, box(w, 0.02, d), white, H.x + dx, y, H.z).castShadow = false;
  }
}

/** Truck / jeep / APC from boxes, olive or sand paint. */
function buildMilVehicle(parent, v, paint, dark) {
  const g = new THREE.Group();
  g.position.set(v.x, v.y, v.z);
  g.rotation.y = -v.angle;
  parent.add(g);
  const tire = lam({ color: '#1b1b1b' }), wheel = (x, z, r) => mesh(g, new THREE.CylinderGeometry(r, r, 0.35, 10).rotateX(Math.PI / 2), tire, x, r, z);
  if (v.type === 'truck') {
    mesh(g, box(2.0, 2.0, 2.3), paint, 2.4, 1.6, 0);
    mesh(g, box(4.8, 0.4, 2.4), dark, -1.0, 1.0, 0);
    mesh(g, box(4.6, 1.8, 2.3), paint, -1.0, 2.1, 0);
    for (const x of [2.4, -0.6, -2.4]) for (const z of [-1.1, 1.1]) wheel(x, z, 0.55);
  } else if (v.type === 'apc') {
    mesh(g, box(6.0, 1.6, 2.8), paint, 0, 1.3, 0);
    mesh(g, box(1.6, 0.7, 1.6), paint, -0.5, 2.45, 0);
    mesh(g, box(2.2, 0.15, 0.15), dark, 1.0, 2.55, 0);
    for (const z of [-1.3, 1.3]) mesh(g, box(6.2, 0.8, 0.5), dark, 0, 0.45, z);
  } else {
    mesh(g, box(4.0, 0.9, 1.9), paint, 0, 1.0, 0);
    mesh(g, box(1.8, 0.8, 1.8), paint, -0.6, 1.85, 0);
    mesh(g, box(0.1, 0.6, 1.7), lam({ color: '#334155' }), 0.35, 1.85, 0);
    for (const x of [1.3, -1.3]) for (const z of [-0.95, 0.95]) wheel(x, z, 0.45);
  }
}

function buildResort(R, M, chunks, T) {
  const snow = lam({ color: '#f8fafc' }), black = lam({ color: '#1b1b1b' }), carrot = lam({ color: '#f97316' }), red = lam({ color: '#dc2626' });
  for (const s of R.snowmen) {
    const g = chunks.get(s.x, s.z), k = s.s;
    mesh(g, new THREE.SphereGeometry(0.55 * k, 12, 8), snow, s.x, s.y + 0.5 * k, s.z);
    mesh(g, new THREE.SphereGeometry(0.4 * k, 12, 8), snow, s.x, s.y + 1.2 * k, s.z);
    mesh(g, new THREE.SphereGeometry(0.28 * k, 12, 8), snow, s.x, s.y + 1.72 * k, s.z);
    mesh(g, new THREE.ConeGeometry(0.06 * k, 0.35 * k, 6).rotateZ(-Math.PI / 2), carrot, s.x + 0.4 * k, s.y + 1.72 * k, s.z);
    mesh(g, new THREE.CylinderGeometry(0.18 * k, 0.18 * k, 0.3 * k, 10), black, s.x, s.y + 2.05 * k, s.z);
    mesh(g, box(0.06, 0.06, 0.9 * k), lam({ color: '#6b4423' }), s.x, s.y + 1.25 * k, s.z);
  }
  for (const s of R.sleds) {
    const g = chunks.get(s.x, s.z);
    mesh(g, box(1.2, 0.12, 0.55), red, s.x, s.y + 0.25, s.z);
    for (const dz of [-0.22, 0.22]) mesh(g, box(1.3, 0.06, 0.05), M.metal, s.x, s.y + 0.1, s.z + dz);
  }
  const skiCols = ['#2563eb', '#16a34a', '#f59e0b', '#db2777'].map((c) => lam({ color: c }));
  for (const r of R.skiRacks) {
    const g = chunks.get(r.x, r.z);
    mesh(g, box(0.15, 1.1, 2.4), lam({ color: '#6b4423' }), r.x, r.y + 0.55, r.z);
    for (let i = 0; i < 6; i++) mesh(g, box(0.05, 1.7, 0.08), skiCols[i % 4], r.x + 0.12, r.y + 0.85, r.z - 1 + i * 0.4).rotation.x = 0.1;
  }
  for (const p of R.snowPiles ?? []) mesh(chunks.get(p.x, p.z), new THREE.SphereGeometry(p.r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), snow, p.x, p.y, p.z);
  for (const s of R.signs ?? []) {
    const g = chunks.get(s.x, s.z);
    mesh(g, box(0.1, 2.4, 0.1), M.metal, s.x, s.y + 1.2, s.z);
    sign(g, HE.world[s.text], s.x, s.y + 2.3, s.z, 2.6, 0.8, s.angle, '#facc15', '#111111');
  }
  // Eilat: pier posts and rails, boats, the banana boat, loungers, stalls.
  const P = R.pier, wood = M.wood;
  if (P) {
    const g = chunks.get((P.minX + P.maxX) / 2, (P.minZ + P.maxZ) / 2);
    for (let z = P.minZ + 3; z < P.maxZ; z += 5) for (const x of [P.minX + 0.3, P.maxX - 0.3]) mesh(g, box(0.3, 2.6, 0.3), wood, x, P.y - 1.2, z);
    for (const x of [P.minX + 0.07, P.maxX - 0.07]) mesh(g, box(0.12, 0.1, P.maxZ - P.minZ - 2), wood, x, P.y + 1, (P.minZ + 2 + P.maxZ) / 2);
    sign(g, HE.world.pierSign, (P.minX + P.maxX) / 2, P.y + 3, P.minZ + 0.5, 5, 1, -Math.PI / 2, '#0ea5e9', '#ffffff');
    for (const x of [P.minX + 0.3, P.maxX - 0.3]) mesh(g, box(0.15, 2.4, 0.15), wood, x, P.y + 1.2, P.minZ + 0.5);
  }
  for (const b of R.boats) {
    const g = new THREE.Group();
    g.position.set(b.x, -0.15, b.z);
    g.rotation.y = -b.angle;
    chunks.get(b.x, b.z).add(g);
    mesh(g, box(6, 1.0, 2.4), lam({ color: '#f8fafc' }), 0, 0.3, 0);
    mesh(g, box(6.05, 0.2, 2.45), lam({ color: '#1d4ed8' }), 0, 0.7, 0);
    if (b.type === 'sail') {
      mesh(g, box(0.12, 7, 0.12), M.metal, 0.4, 4.2, 0);
      const sail = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(-2.6, 0), new THREE.Vector2(0, 6)])), lam({ color: '#ffffff', side: THREE.DoubleSide }));
      sail.position.set(0.3, 1.1, 0);
      g.add(sail);
    } else mesh(g, box(2.0, 1.1, 1.8), lam({ color: '#e2e8f0' }), -0.6, 1.3, 0);
  }
  if (R.bananaBoat) {
    const B = R.bananaBoat, g = chunks.get(B.x, B.z);
    const m = mesh(g, new THREE.CapsuleGeometry(0.45, 4, 4, 8).rotateZ(Math.PI / 2), lam({ color: '#facc15' }), B.x, 0.15, B.z);
    m.rotation.y = -B.angle;
  }
  const lounger = lam({ color: '#f5f5f2' });
  for (const l of R.loungers) {
    const g = chunks.get(l.x, l.z);
    mesh(g, box(0.65, 0.12, 1.5), lounger, l.x, 0.35, l.z + 0.15);
    mesh(g, box(0.65, 0.12, 0.7), lounger, l.x, 0.6, l.z - 0.75).rotation.x = -0.7;
    for (const dz of [-0.5, 0.7]) mesh(g, box(0.6, 0.3, 0.06), lounger, l.x, 0.15, l.z + dz);
  }
  const canopy = { smoothie: '#22c55e', souvenir: '#a855f7' };
  for (const s of R.stalls) {
    const g = chunks.get(s.x, s.z);
    block(g, { minX: s.x - 1.5, maxX: s.x + 1.5, minZ: s.z - 0.6, maxZ: s.z + 1 }, 1.1, wood, s.y);
    for (const dx of [-1.4, 1.4]) mesh(g, box(0.1, 2.4, 0.1), M.metal, s.x + dx, s.y + 1.2, s.z - 0.5);
    mesh(g, box(3.4, 0.12, 2.0), lam({ color: canopy[s.kind] }), s.x, s.y + 2.45, s.z + 0.2);
    sign(g, HE.world[s.kind], s.x, s.y + 2.05, s.z - 0.65, 2.8, 0.5, -Math.PI / 2, canopy[s.kind], '#ffffff');
  }
}
