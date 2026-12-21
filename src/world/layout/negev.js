// @ts-check
import { clearArea } from './regionKit.js';
import { bowlRect } from '../terrain.js';

/**
 * The western Negev (pure data), off the roads west of Be'er Sheva and Ramon:
 * - a desert hospitality camp: big tents, camels, a fire pit, palms; a dirt track from Route 25's west end;
 * - rocky wadis: long dry riverbeds cut into the plain (terrain bowls painted with banded rock);
 * - an observatory on a hill near Ramon (a dirt track up from Route 40);
 * - sand-dune jump lines: kickers that launch you, landings, and dunes around them.
 */
export const NEGEV = {
  camp: { minX: -62, maxX: 12, minZ: 556, maxZ: 612 },
  tents: [{ x: -44, z: 568, w: 14, d: 9 }, { x: -20, z: 568, w: 12, d: 8 }, { x: -48, z: 596, w: 10, d: 8 }, { x: -6, z: 598, w: 16, d: 9 }],
  camels: [[-30, 586, 0.4, false], [-26, 590, 2.1, true], [-58, 584, 1.2, false], [2, 582, -0.6, true], [-35, 604, 2.8, false], [6, 570, 1.7, false]],
  fire: { x: -26, z: 582 },
  campTrack: { minX: 10, maxX: 100, minZ: 576, maxZ: 584 },
  wadis: [
    { kind: 'bowl', depth: 5, x: -170, z: 660, rx: 95, rz: 11, floor: 0.35, lip: 0.6 },
    { kind: 'bowl', depth: 5, x: -20, z: 1000, rx: 11, rz: 85, floor: 0.35, lip: 0.6 },
    { kind: 'bowl', depth: 4, x: -160, z: 1190, rx: 80, rz: 11, floor: 0.35, lip: 0.5 },
  ],
  observatory: {
    hill: { kind: 'peak', h: 14, x: 40, z: 810, r: 58, pow: 1.5, minX: -18, maxX: 98, minZ: 752, maxZ: 868, paint: 'desertHill' },
    top: { minX: 31, maxX: 49, minZ: 801, maxZ: 819 }, dome: { x: 40, z: 810, r: 4.5 },
    tracks: [{ minX: 40, maxX: 244, minZ: 697, maxZ: 703 }, { minX: 37, maxX: 43, minZ: 700, maxZ: 801 }],
  },
  jumps: [
    { axis: 'x', a: [-222, -212], b: [-198, -188], c: [752, 759], h: 1.8 },
    { axis: 'x', a: [-172, -162], b: [-148, -138], c: [772, 779], h: 2.2 },
    { axis: 'z', a: [786, 796], b: [812, 822], c: [-212, -205], h: 2.6 },
  ],
  dunes: [[-240, 735, 3.5, 20], [-112, 742, 3, 16], [-245, 818, 4, 22], [-108, 822, 3.5, 18], [-180, 842, 3, 16]],
  jumpArea: { minX: -230, maxX: -130, minZ: 745, maxZ: 828 },
};

/** @param {any} ctx @param {(x:number, z:number) => number} T */
export function buildNegev(ctx, T) {
  const { out, L, solid } = ctx, N = NEGEV;
  out.negev = { tents: N.tents, camels: [], fire: N.fire };
  // The camp.
  clearArea(out, N.camp);
  out.pads.push({ ...N.camp, y: 0.02, surface: 'dirt' }, { ...N.campTrack, y: 0.02, surface: 'dirt' });
  for (const t of N.tents) solid(t.x - t.w / 2, t.x + t.w / 2, t.z - t.d / 2, t.z + t.d / 2, 3.4, 'tent');
  for (const [x, z, angle, sit] of N.camels) { out.negev.camels.push({ x, z, angle, sit }); solid(x - 0.6, x + 0.6, z - 0.6, z + 0.6, sit ? 1.2 : 2.2, 'camel'); }
  solid(N.fire.x - 1, N.fire.x + 1, N.fire.z - 1, N.fire.z + 1, 0.4, 'firePit');
  for (const [x, z] of [[-60, 560], [8, 560], [-60, 610], [10, 608]]) { out.props.palms.push({ x, z, s: 0.95 }); solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 7, 'palm'); }
  out.areas.unshift({ key: 'desertCamp', ...N.camp });
  // Wadis.
  for (const w of N.wadis) {
    const r = { ...w, ...bowlRect(w) };
    out.terrain.push(r);
    out.areas.push({ key: 'wadi', minX: w.x - w.rx, maxX: w.x + w.rx, minZ: w.z - w.rz, maxZ: w.z + w.rz });
  }
  // The observatory hill.
  const O = N.observatory;
  out.terrain.push(O.hill);
  clearArea(out, { minX: O.hill.minX, maxX: O.hill.maxX, minZ: O.hill.minZ, maxZ: O.hill.maxZ });
  for (const t of O.tracks) { clearArea(out, t); out.pads.push({ ...t, y: 0.02, surface: 'dirt' }); }
  out.pads.push({ ...O.top, y: L.curbH, surface: 'plaza' });
  const D = O.dome;
  out.colliders.push({ minX: D.x - D.r, maxX: D.x + D.r, minZ: D.z - D.r, maxZ: D.z + D.r, height: T(D.x, D.z) + 9, tag: 'observatory', abs: true });
  out.negev.observatory = { ...O, base: T(D.x, D.z) };
  out.areas.unshift({ key: 'observatory', ...O.top });
  // Dune jump lines (kickers launch you), with dunes round the edge.
  clearArea(out, N.jumpArea);
  out.negev.jumps = [];
  for (const j of N.jumps) {
    const [c0, c1] = j.c, rect = (a0, a1) => (j.axis === 'x' ? { minX: a0, maxX: a1, minZ: c0, maxZ: c1 } : { minX: c0, maxX: c1, minZ: a0, maxZ: a1 });
    const kick = { ...rect(...j.a), y: 0, surface: 'sand', launch: true, slope: { axis: j.axis, from: j.a[0], to: j.a[1], y0: 0, y1: j.h } };
    const land = { ...rect(...j.b), y: 0, surface: 'sand', slope: { axis: j.axis, from: j.b[0], to: j.b[1], y0: j.h * 0.85, y1: 0 } };
    out.pads.push(kick, land);
    out.negev.jumps.push({ kick, land });
  }
  for (const [x, z, h, r] of N.dunes) out.terrain.push({ kind: 'peak', h, x, z, r, pow: 1.3, minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, paint: 'dune', mound: true });
  out.areas.unshift({ key: 'dunesJump', ...N.jumpArea });
}
