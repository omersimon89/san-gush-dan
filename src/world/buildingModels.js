// @ts-check
import * as THREE from 'three';
import { boxMesh } from '../render/boxMerge.js';
import { instanceModel, local, mergeParts } from '../render/instancing.js';
import { facadeMaterial, FACADE } from '../render/facades.js';
import { makeCanvas, toTex, grain } from '../render/textures.js';
import { registerDusk } from '../render/dusk.js';
import { HEBREW_FONT } from '../render/materials.js';
import { styleFor, penthouseRect, BUILDING_STYLE } from './buildingStyles.js';
import { LAYOUT } from './mapLayout.js';
import { HE } from '../ui/strings.he.js';
import { GRAPHICS } from '../data/graphics.js';
import { SURFACES } from '../data/surfaces.js';

/**
 * Meshes for every layout building, by style (world/buildingStyles.js): facade walls merged per chunk and style,
 * setback penthouses, roof parapets, Bauhaus balconies (solid parapets, rounded corners), enclosed 70s balconies,
 * iron rails, pilotis columns + front-garden hedges, Be'er Sheva arcades and pergolas, ground-floor shops (glass,
 * a lit Hebrew sign, an awning), red tile roofs, water tanks and TV antennas. Footprints never change (colliders).
 */

const CONFIG = {
  slab: 0.2, parapet: 1.0, parapetT: 0.14, depth: 1.3, share: 0.62, rim: 0.25, rimH: 0.5,
  shopH: 2.7, signH: 0.7, shopShare: 0.86, column: 0.34, colGap: 3.6, hedge: { off: 0.75, w: 0.5, h: 0.75 },
  pergola: { size: 4.2, h: 2.4, slats: 7 }, roofPitch: 1.7, tank: { r: 0.5, h: 1.1 }, antenna: 2.6,
  colors: { iron: '#2d2f33', hedge: '#3f7a35', wood: '#8a5a32', column: '#f4f1ea', sill: '#e8e2d6' },
};
const C = (c) => new THREE.Color(c);
const FACING_ANGLE = { '+x': 0, '-x': Math.PI, '+z': Math.PI / 2, '-z': -Math.PI / 2 };

let plainMat = null, signMat = null;
function plain() {
  if (plainMat) return plainMat;
  const { c, g } = makeCanvas(128, 128);
  g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, 128, 128); grain(g, 128, 128, 14, 5);
  plainMat = new THREE.MeshStandardMaterial({ map: toTex(c), vertexColors: true, roughness: 0.92, metalness: 0, envMapIntensity: GRAPHICS.env.facade });
  return plainMat;
}
/** The shop-sign atlas: one row per generic shop, lit at dusk. */
function signs() {
  if (signMat) return signMat;
  const N = BUILDING_STYLE.signs, { c, g } = makeCanvas(512, 64 * N), bgs = ['#1d4f91', '#b3261e', '#205e3b', '#3b3b3b', '#7a1f5c', '#c45a00', '#0f6e7a', '#5a3d1e'];
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
  for (let i = 0; i < N; i++) {
    g.fillStyle = bgs[i % bgs.length]; g.fillRect(0, i * 64, 512, 64);
    g.fillStyle = '#ffffff'; g.font = `800 40px ${HEBREW_FONT}`;
    g.fillText(HE.world.shopSigns[i % HE.world.shopSigns.length], 256, i * 64 + 34);
  }
  const map = toTex(c);
  signMat = new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map });
  registerDusk(signMat, 0.05, 0.9);
  return signMat;
}

/** Quads facing out of a wall, each with its own UV rect (merged per chunk). */
function quadMesh(list, mat) {
  if (!list.length) return null;
  const pos = [], uv = [], nor = [];
  for (const q of list) {
    const tx = q.nz, tz = -q.nx, hw = q.w / 2; // tangent along the wall: the viewer's right, looking at the wall from outside
    const p = [[q.x - tx * hw, q.y - q.h / 2, q.z - tz * hw], [q.x + tx * hw, q.y - q.h / 2, q.z + tz * hw], [q.x + tx * hw, q.y + q.h / 2, q.z + tz * hw], [q.x - tx * hw, q.y + q.h / 2, q.z - tz * hw]];
    const t = [[q.u0, q.v0], [q.u1, q.v0], [q.u1, q.v1], [q.u0, q.v1]];
    for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); uv.push(...t[i]); nor.push(q.nx, 0, q.nz); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return new THREE.Mesh(geo, mat);
}

/** Facing face of a rect: outward normal, the face coordinate, and the along-axis span. */
function faceOf(r, facing) {
  const alongZ = facing === '-x' || facing === '+x', sign = facing[0] === '-' ? -1 : 1;
  const face = alongZ ? (sign < 0 ? r.minX : r.maxX) : (sign < 0 ? r.minZ : r.maxZ);
  const [a0, a1] = alongZ ? [r.minZ, r.maxZ] : [r.minX, r.maxX];
  return { alongZ, sign, face, a0, a1, len: a1 - a0, mid: (a0 + a1) / 2, nx: alongZ ? sign : 0, nz: alongZ ? 0 : sign };
}
/** A box sticking out of face F: `out0..out1` meters out from the wall, `a0..a1` along it, `y0..y1` up. */
function outBox(F, out0, out1, a0, a1, y0, y1, color) {
  const o0 = F.face + F.sign * out0, o1 = F.face + F.sign * out1;
  const [p0, p1] = [Math.min(o0, o1), Math.max(o0, o1)];
  return F.alongZ ? { minX: p0, maxX: p1, minZ: a0, maxZ: a1, minY: y0, maxY: y1, color } : { minX: a0, maxX: a1, minZ: p0, maxZ: p1, minY: y0, maxY: y1, color };
}

/** Prism (ridge along z, width 1 along x, height 1) for tile roofs; arch piece (3 m bay) for arcades. */
function shapes() {
  const tri = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
  const prism = new THREE.ExtrudeGeometry(tri, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
  const arch = new THREE.Shape();
  arch.moveTo(-1.5, 0); arch.lineTo(-1.1, 0); arch.absarc(0, 0, 1.1, Math.PI, 0, true); arch.lineTo(1.5, 0); arch.lineTo(1.5, 1.5); arch.lineTo(-1.5, 1.5); arch.closePath();
  const archGeo = new THREE.ExtrudeGeometry(arch, { depth: 0.4, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.2).rotateY(Math.PI / 2);
  return { prism, arch: archGeo };
}

/**
 * @param {import('../render/Chunks.js').Chunks} chunks @param {any} layout @param {any} M
 * @returns {{solar:any[], ac:any[]}} roof items for the instanced props
 */
export function buildBuildings(chunks, layout, M) {
  const fH = LAYOUT.floorH, K = CONFIG;
  /** @type {Map<string, any[]>} */ const walls = new Map();
  const roofs = [], plainB = [], glassB = [], signQ = [], corners = [], awnings = [], arches = [], pitched = [], tanks = [], antennas = [], solar = [], ac = [];
  const iron = C(K.colors.iron), hedge = C(K.colors.hedge), wood = C(K.colors.wood), column = C(K.colors.column), sill = C(K.colors.sill);
  for (const b of layout.buildings) {
    if (b.swap) continue; // Petah Tikva's volcano lots: drawn (and hidden) by censoredModels.js
    const s = styleFor(b, fH), tint = C(s.tint), base = b.base ?? 0, top = base + b.h;
    const pent = penthouseRect(b, s), mainTop = pent ? top - fH : top;
    const facing = b.facing ?? '+z', F = faceOf(b, facing);
    const list = walls.get(s.style) ?? walls.set(s.style, []).get(s.style);
    const W = (r, y0, y1) => list.push({ minX: r.minX, maxX: r.maxX, minZ: r.minZ, maxZ: r.maxZ, minY: y0, maxY: y1, color: tint, u0: s.uShift, v0: s.vShift * fH });
    const P = (box) => plainB.push(box);
    const floor0 = base + s.slope;
    if (s.pilotis || s.arcade) {
      const I = s.pilotis ? BUILDING_STYLE.pilotisInset : BUILDING_STYLE.arcadeInset;
      const core = s.pilotis ? { minX: b.minX + I, maxX: b.maxX - I, minZ: b.minZ + I, maxZ: b.maxZ - I } : { ...b };
      if (s.arcade) { if (facing === '-x') core.minX += I; else if (facing === '+x') core.maxX -= I; else if (facing === '-z') core.minZ += I; else core.maxZ -= I; }
      W(core, base, floor0 + fH);
      list.push({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, minY: floor0 + fH, maxY: mainTop, color: tint, u0: s.uShift, v0: s.vShift * fH, soffit: true });
      if (s.pilotis) pilotisColumns(b, floor0, fH, column, P);
      else arcadeFront(F, floor0, fH, s.style === 'jerusalemStone' ? C(SURFACES.jerusalemStone.palette?.base ?? s.tint) : tint, P, arches, facing);
      if (s.garden) { const g0 = F.a0 + 0.6, g1 = F.a1 - 0.6, mid = F.mid; for (const [a, z] of [[g0, mid - 1.1], [mid + 1.1, g1]]) if (z - a > 1) P(outBox(F, K.hedge.off, K.hedge.off + K.hedge.w, a, z, base, base + K.hedge.h, hedge)); }
    } else W(b, base, mainTop);
    if (pent) W(pent, mainTop, top);
    roofs.push({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, minY: mainTop, maxY: mainTop });
    if (pent) roofs.push({ ...pent, minY: top, maxY: top });
    if (s.pitched) {
      const w = b.maxX - b.minX, d = b.maxZ - b.minZ, alongX = w > d;
      pitched.push({ x: (b.minX + b.maxX) / 2, y: mainTop, z: (b.minZ + b.maxZ) / 2, angle: alongX ? Math.PI / 2 : 0, sx: (alongX ? d : w) + 0.6, sy: K.roofPitch, sz: (alongX ? w : d) + 0.6 });
    } else {
      const t = K.rim, y0 = mainTop, y1 = mainTop + K.rimH;
      P({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.minZ + t, minY: y0, maxY: y1, color: tint });
      P({ minX: b.minX, maxX: b.maxX, minZ: b.maxZ - t, maxZ: b.maxZ, minY: y0, maxY: y1, color: tint });
      P({ minX: b.minX, maxX: b.minX + t, minZ: b.minZ, maxZ: b.maxZ, minY: y0, maxY: y1, color: tint });
      P({ minX: b.maxX - t, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, minY: y0, maxY: y1, color: tint });
      roofGear(b, s, pent, mainTop, tanks, antennas);
      if (s.pergola) pergola(b, mainTop, wood, P);
    }
    for (const it of b.roof ?? []) {
      if (s.pitched) continue;
      const inPent = pent && it.x > pent.minX && it.x < pent.maxX && it.z > pent.minZ && it.z < pent.maxZ;
      const y = pent && !inPent ? it.y - (top - mainTop) : it.y;
      (it.type === 'solar' ? solar : ac).push({ x: it.x, y, z: it.z, angle: it.type === 'solar' ? Math.PI / 2 : 0 });
    }
    if (s.shop) shopFront(F, floor0, s, b, P, glassB, signQ, awnings, facing, sill);
    if (s.balcony !== 'none') balconies(b, s, F, pent, fH, tint, iron, P, glassB, corners);
  }

  const center = (r) => ({ x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 });
  const vSize = fH * FACADE.floors;
  for (const [style, list] of walls) {
    chunks.each(list, center, 'far', (g, batch) => {
      const m = boxMesh(batch, facadeMaterial(style), { top: false, uSize: FACADE.u, vSize, colors: true });
      if (m) g.add(m);
      const soffits = batch.filter((x) => x.soffit).map((x) => ({ ...x, maxY: x.minY + 0.01 }));
      const sm = boxMesh(soffits, plain(), { top: false, sides: false, bottom: true, colors: true }, { cast: false, receive: true });
      if (sm) g.add(sm);
    });
  }
  chunks.each(roofs, center, 'far', (g, batch) => { const m = boxMesh(batch, M.roof, { sides: false, topSize: 4 }); if (m) g.add(m); });
  chunks.each(plainB, center, 'near', (g, batch) => { const m = boxMesh(batch, plain(), { uSize: 2, vSize: 2, topSize: 2, colors: true, bottom: true }); if (m) g.add(m); });
  chunks.each(glassB, center, 'near', (g, batch) => { const m = boxMesh(batch, M.glass, { uSize: 2, vSize: 2 }, { cast: false, receive: true }); if (m) g.add(m); });
  chunks.each(signQ, (q) => q, 'near', (g, batch) => { const m = quadMesh(batch, signs()); if (m) g.add(m); });
  const S = shapes(), inst = (parts, items, layer = 'near') => { const m = mergeParts(parts); chunks.each(items, (it) => it, layer, (g, batch) => instanceModel(g, m, batch)); };
  const stucco = plain().clone();
  stucco.vertexColors = false; // instanced pieces are tinted by instance color instead
  inst([{ geo: new THREE.CylinderGeometry(1, 1, 1, 20).translate(0, 0.5, 0), mat: stucco, colorOf: (it) => it.color }], corners);
  inst([{ geo: new THREE.BoxGeometry(1.4, 0.05, 1).translate(0.7, 0, 0), mat: new THREE.MeshLambertMaterial({ color: '#ffffff' }), local: local(0, 0, 0, 0, 0, -0.32), colorOf: (it) => it.color }], awnings);
  inst([{ geo: S.arch, mat: stucco, colorOf: (it) => it.color }], arches);
  inst([{ geo: S.prism, mat: new THREE.MeshLambertMaterial({ color: '#b5532f', flatShading: true }) }], pitched, 'far');
  inst([
    { geo: new THREE.CylinderGeometry(K.tank.r, K.tank.r, K.tank.h, 10), mat: M.black, local: local(0, 0.45 + K.tank.h / 2, 0) },
    { geo: new THREE.BoxGeometry(1.1, 0.45, 1.1), mat: M.metal, local: local(0, 0.22, 0), cast: false },
  ], tanks);
  inst([
    { geo: new THREE.CylinderGeometry(0.03, 0.03, K.antenna, 4), mat: M.darkMetal, local: local(0, K.antenna / 2, 0), cast: false },
    { geo: new THREE.BoxGeometry(1.2, 0.03, 0.03), mat: M.darkMetal, local: local(0, K.antenna - 0.2, 0), cast: false },
    { geo: new THREE.BoxGeometry(0.8, 0.03, 0.03), mat: M.darkMetal, local: local(0, K.antenna - 0.6, 0), cast: false },
  ], antennas);
  return { solar, ac };
}

/** Round-ish columns (boxes) along the outer line of a pilotis ground floor. */
function pilotisColumns(b, y0, fH, color, P) {
  const c = CONFIG.column / 2, pts = [];
  for (const [a0, a1, fixed, alongX] of [[b.minX, b.maxX, b.minZ, true], [b.minX, b.maxX, b.maxZ, true], [b.minZ, b.maxZ, b.minX, false], [b.minZ, b.maxZ, b.maxX, false]]) {
    const n = Math.max(1, Math.round((a1 - a0) / CONFIG.colGap));
    for (let k = 0; k <= n; k++) { const a = a0 + c + ((a1 - a0 - 2 * c) * k) / n; pts.push(alongX ? [a, fixed] : [fixed, a]); }
  }
  for (const [x, z] of pts) {
    const cx = Math.min(Math.max(x, b.minX + c), b.maxX - c), cz = Math.min(Math.max(z, b.minZ + c), b.maxZ - c);
    P({ minX: cx - c, maxX: cx + c, minZ: cz - c, maxZ: cz + c, minY: y0, maxY: y0 + fH, color });
  }
}

/** Be'er Sheva colonnade: piers every 3 m along the facing side, arches between them. */
function arcadeFront(F, y0, fH, tint, P, arches, facing) {
  const n = Math.max(1, Math.floor(F.len / 3)), bay = F.len / n, spring = fH - 1.5, w = 0.4;
  for (let k = 0; k <= n; k++) {
    const a = F.a0 + k * bay, a0 = Math.max(F.a0, a - w / 2), a1 = Math.min(F.a1, a + w / 2);
    P(outBox(F, -0.4, 0, a0, a1, y0, y0 + spring, tint));
  }
  for (let k = 0; k < n; k++) {
    const a = F.a0 + (k + 0.5) * bay, px = F.alongZ ? F.face - F.sign * 0.2 : a, pz = F.alongZ ? a : F.face - F.sign * 0.2;
    arches.push({ x: px, y: y0 + spring, z: pz, angle: FACING_ANGLE[facing], sz: bay / 3, color: tint });
  }
}

/** Ground-floor shop: glass front, a lit sign band, and (mostly) an awning. */
function shopFront(F, y0, s, b, P, glassB, signQ, awnings, facing, sill) {
  const K = CONFIG, half = (F.len * K.shopShare) / 2, a0 = F.mid - half, a1 = F.mid + half;
  glassB.push(outBox(F, 0, 0.1, a0, a1, y0 + 0.2, y0 + K.shopH));
  P(outBox(F, 0, 0.14, a0 - 0.15, a1 + 0.15, y0, y0 + 0.2, sill));
  P(outBox(F, 0, 0.18, a0, a1, y0 + K.shopH, y0 + K.shopH + K.signH, C('#2a2a2a')));
  const N = BUILDING_STYLE.signs, v1 = 1 - s.sign / N, v0 = v1 - 1 / N, sw = Math.min(a1 - a0 - 0.4, 7);
  const out = 0.19, cx = F.alongZ ? F.face + F.sign * out : F.mid, cz = F.alongZ ? F.mid : F.face + F.sign * out;
  signQ.push({ x: cx, y: y0 + K.shopH + K.signH / 2, z: cz, w: sw, h: K.signH * 0.86, nx: F.nx, nz: F.nz, u0: 0, u1: 1, v0, v1 });
  if (s.sign % 3 !== 0) {
    const ax = F.alongZ ? F.face : F.mid, az = F.alongZ ? F.mid : F.face;
    awnings.push({ x: ax, y: y0 + K.shopH - 0.05, z: az, angle: FACING_ANGLE[facing], sz: a1 - a0, color: C(s.awning) });
  }
}

/** Balconies on the facing side, floor 1 up (not on a penthouse floor). */
function balconies(b, s, F, pent, fH, tint, iron, P, glassB, corners) {
  const K = CONFIG, base = b.base ?? 0, y0 = b.base !== undefined ? base + (b.h - b.floors * fH) : base;
  const top = b.floors - (pent ? 1 : 0), D = K.depth;
  const L = F.len * K.share, curved = s.balcony === 'curved';
  const mid = curved ? F.mid + s.corner * (F.len - L) / 2 : F.mid, a0 = mid - L / 2, a1 = mid + L / 2;
  for (let f = 1; f < top; f++) {
    const y = y0 + f * fH;
    P(outBox(F, 0, D, a0, a1, y - K.slab, y, tint));                                         // slab
    if (s.balcony === 'iron') {
      P(outBox(F, D - 0.05, D, a0, a1, y + 0.95, y + 1.0, iron));
      for (let a = a0 + 0.1; a < a1; a += 0.5) P(outBox(F, D - 0.05, D, a, a + 0.04, y, y + 0.95, iron));
    } else if (s.balcony === 'enclosed') {
      P(outBox(F, 0, D, a0, a1, y, y + K.parapet, tint));
      glassB.push(outBox(F, 0.05, D - 0.05, a0 + 0.05, a1 - 0.05, y + K.parapet, y + fH - K.slab - 0.05));
      P(outBox(F, 0, D, a0, a1, y + fH - K.slab - 0.08, y + fH - K.slab, tint));
    } else {
      P(outBox(F, D - K.parapetT, D, a0, a1, y, y + K.parapet, tint));                        // solid Bauhaus parapet
      P(outBox(F, 0, D, a0, a0 + K.parapetT, y, y + K.parapet, tint));
      P(outBox(F, 0, D, a1 - K.parapetT, a1, y, y + K.parapet, tint));
    }
    if (curved) {
      const end = s.corner > 0 ? F.a1 : F.a0, cx = F.alongZ ? F.face : end, cz = F.alongZ ? end : F.face;
      corners.push({ x: cx, y: y - K.slab, z: cz, sx: D, sz: D, sy: K.parapet + K.slab, color: tint });
    }
  }
}

/** Water tanks and TV antennas on the open roof (not on the penthouse). */
function roofGear(b, s, pent, y, tanks, antennas) {
  const w = b.maxX - b.minX, d = b.maxZ - b.minZ;
  if (w < 5 || d < 5) return;
  const spot = (k) => {
    const t = ((k * 0.618 + s.uShift * 0.13 + s.vShift * 0.29) % 1), u = ((k * 0.382 + s.sign * 0.17) % 1);
    const x = b.minX + 1.4 + t * (w - 2.8), z = b.minZ + 1.4 + u * (d - 2.8);
    return pent && x > pent.minX - 0.8 && x < pent.maxX + 0.8 && z > pent.minZ - 0.8 && z < pent.maxZ + 0.8 ? null : { x, y, z };
  };
  for (let k = 0; k < s.tanks; k++) { const p = spot(k + 1); if (p) tanks.push(p); }
  if (s.antenna) { const p = spot(7); if (p) antennas.push({ ...p, angle: s.corner * 0.6 }); }
}

/** A wooden pergola on a roof corner (Be'er Sheva shade). */
function pergola(b, y, wood, P) {
  const K = CONFIG.pergola, x0 = b.minX + 0.6, z0 = b.minZ + 0.6, s = Math.min(K.size, b.maxX - b.minX - 1.5, b.maxZ - b.minZ - 1.5);
  if (s < 2.5) return;
  for (const [x, z] of [[x0, z0], [x0 + s, z0], [x0, z0 + s], [x0 + s, z0 + s]]) P({ minX: x - 0.08, maxX: x + 0.08, minZ: z - 0.08, maxZ: z + 0.08, minY: y, maxY: y + K.h, color: wood });
  for (let k = 0; k < K.slats; k++) { const z = z0 + (k * s) / (K.slats - 1); P({ minX: x0 - 0.2, maxX: x0 + s + 0.2, minZ: z - 0.05, maxZ: z + 0.05, minY: y + K.h, maxY: y + K.h + 0.12, color: wood }); }
}
