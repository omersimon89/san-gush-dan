// @ts-check
import { addRoad, addSidewalks, addSea, addBuilding, clearArea, cutPads, roadRect } from './regionKit.js';
import { bowlRect } from '../terrain.js';
import { ELEVATION } from './elevation.js';
import { buildJerusalemSouth } from './jerusalemSouth.js';
import { jerusalemShape, jerusalemRoads, jerusalemLamps, shoreSinkholes } from './cityClimbs.js';

/**
 * Three more regions (pure data), each on a road that already leads there:
 * - Makhtesh Ramon: Route 40 runs south from Be'er Sheva, drops into the crater and climbs out again, then Route 12
 *   joins Route 90 above Eilat. A scenic overlook with a kiosk sits on the rim; jump lines (kickers + landings) on the floor.
 * - Jerusalem: a stone city on an 88 m plateau — Jaffa Road, an old wall with a gate, a white string bridge over King
 *   George Street — reached by Highway 1's climb up the west face; Highway 1 itself runs round the north foot to the Dead Sea.
 * - The Sea of Galilee: a lake north of Route 70 on the way to the Hermon, with a beach, a promenade, a wooden pier,
 *   boats, a jet-ski and a kayak to ride, and a scenic stop with a fish kiosk.
 */
export const RAMON = {
  route40: { key: 'route40', x: 250, min: 660, max: 1000, width: 12, lane: 3.5, highway: true },
  route12: { key: 'route12', z: 1000, min: 244, max: 540, width: 12, lane: 3.5, highway: true },
  crater: { kind: 'bowl', depth: 16, x: 250, z: 845, rx: 120, rz: 95, floor: 0.45, lip: 3 },
  overlook: { minX: 260, maxX: 300, minZ: 738, maxZ: 752 },
  /** Jump lines on the crater floor: a kicker (launch) and a landing ramp; axis, from → to, height. */
  jumps: [
    { axis: 'x', a: [198, 208], b: [222, 232], c: [829, 836], h: 1.6 },
    { axis: 'x', a: [268, 278], b: [292, 302], c: [858, 865], h: 1.8 },
    { axis: 'z', a: [806, 816], b: [832, 842], c: [214, 221], h: 2.4 },
  ],
};

export const JERUSALEM = {
  // The 88 m plateau (old city, Hebron Road, the Western Wall, the new streets) with the hills beyond it, and the
  // corridors Highway 1 climbs (layout/cityClimbs.js).
  ridge: jerusalemShape(),
  jaffa: { key: 'jaffaRoad', x: 416, min: -78, max: 78 },
  city: { minX: 392, maxX: 440, minZ: -82, maxZ: 82 },
  blocks: [[393, 405], [427, 439]], rows: [[-76, -14], [14, 76]],
  wall: { z: [-84, -80.5], x: [392, 440], gate: [408, 424], h: 7 },
  bridge: { x: 398, z: [-10, 10], pylonZ: -14, deckY: 7.5, h: 26 },
  /** The shore keeps at least this many sinkholes once the ridge has pushed some off it. */
  sinkholes: 6,
  signs: [{ x: 352, z: 11, angle: 0, text: 'jerusalemSign' }, { x: 500, z: -109, angle: Math.PI, text: 'jerusalemSign2' }, { x: 384, z: -109, angle: 0, text: 'deadSeaDown' }],
};

export const GALILEE = {
  lake: { minX: 105, maxX: 255, minZ: -935, maxZ: -818 },
  beach: { minX: 105, maxX: 255, minZ: -818, maxZ: -803 },
  promenade: { minX: 112, maxX: 248, minZ: -803, maxZ: -791 },
  pier: { minX: 180, maxX: 184, minZ: -852, maxZ: -818, y: 0.6 },
  scenic: { x: 228, z: -797, angle: -Math.PI / 2 },
  boats: [[140, -872, 0.4, 'sail'], [214, -888, -0.2, 'motor'], [238, -858, 0.9, 'sail'], [160, -905, 1.4, 'motor']],
  rides: [{ type: 'jetski', x: 175, z: -826, angle: -Math.PI / 2 }, { type: 'kayak', x: 189, z: -828, angle: -Math.PI / 2 }],
};

/** The new regions' roads, added with the others (so they get street furniture and markings). @param {any} ctx */
export function newRegionRoads(ctx) {
  addRoad(ctx, RAMON.route40, 'z');
  addRoad(ctx, RAMON.route12, 'x');
  addRoad(ctx, JERUSALEM.jaffa, 'z');
}

/** @param {any} ctx @param {(x:number, z:number) => number} T */
export function buildNewRegions(ctx, T) {
  const { out } = ctx;
  const cr = { ...RAMON.crater, ...bowlRect(RAMON.crater) };
  out.terrain.push(cr, JERUSALEM.ridge);
  buildRamon(ctx, T, cr);
  buildJerusalem(ctx, T);
  buildGalilee(ctx, T);
}

function buildRamon(ctx, T, cr) {
  const { out, R, rng, solid } = ctx, Rm = RAMON;
  const road = (k) => out.roads.find((r) => r.key === k);
  for (const k of ['route40', 'route12']) {
    const r = roadRect(road(k));
    cutPads(out, r, ['sand', 'salt']);
    clearArea(out, { minX: r.minX - 4, maxX: r.maxX + 4, minZ: r.minZ + (k === 'route40' ? 6 : 0), maxZ: r.maxZ });
  }
  clearArea(out, cr);
  // The overlook on the north rim: a plaza with a railing on the crater side, benches, binoculars and a kiosk.
  const O = Rm.overlook;
  out.pads.push({ ...O, y: ctx.L.curbH, surface: 'plaza' });
  solid(O.minX, O.maxX, O.maxZ - 0.3, O.maxZ, 1.1, 'railing');
  out.kiosks.push({ x: O.maxX - 4, z: O.minZ + 3, angle: Math.PI / 2, y: T(O.maxX - 4, O.minZ + 3) + ctx.L.curbH, sign: 'ramonKiosk' });
  solid(O.maxX - 5.7, O.maxX - 2.3, O.minZ + 1.3, O.minZ + 4.7, 3.2, 'kiosk');
  for (const x of [O.minX + 6, O.minX + 14, O.minX + 22]) out.props.benches.push({ x, z: O.maxZ - 1.6, angle: Math.PI / 2 });
  out.ramon = { crater: cr, overlook: O, binoculars: [{ x: O.minX + 10, z: O.maxZ - 0.8 }, { x: O.minX + 26, z: O.maxZ - 0.8 }], jumps: [] };
  // Jump lines: a kicker that launches (Colliders `launch`) and a landing that slopes back down.
  for (const j of Rm.jumps) {
    const [c0, c1] = j.c, rect = (a0, a1) => (j.axis === 'x' ? { minX: a0, maxX: a1, minZ: c0, maxZ: c1 } : { minX: c0, maxX: c1, minZ: a0, maxZ: a1 });
    const kick = { ...rect(...j.a), y: 0, surface: 'dirt', launch: true, slope: { axis: j.axis, from: j.a[0], to: j.a[1], y0: 0, y1: j.h } };
    const land = { ...rect(...j.b), y: 0, surface: 'dirt', slope: { axis: j.axis, from: j.b[0], to: j.b[1], y0: j.h * 0.85, y1: 0 } };
    out.pads.push(kick, land);
    out.ramon.jumps.push({ kick, land });
  }
  // Rocks on the walls and the floor, acacias down below.
  for (let k = 0; k < 70; k++) {
    const a = rng() * Math.PI * 2, d = R(0.2, 1.0), x = cr.x + Math.cos(a) * cr.rx * d, z = cr.z + Math.sin(a) * cr.rz * d;
    if (Math.abs(x - Rm.route40.x) < 12 || out.pads.some((p) => p.slope && x > p.minX - 4 && x < p.maxX + 4 && z > p.minZ - 4 && z < p.maxZ + 4)) continue;
    // y: drawn on the crater's slope, not at rim level (colliders keep their old shape).
    if (d > 0.5 || rng() < 0.55) { const s = R(0.8, 2.6); out.props.rocks.push({ x, z, y: T(x, z), s, angle: rng() * 6 }); solid(x - s * 0.75, x + s * 0.75, z - s * 0.75, z + s * 0.75, s * 1.2, 'rock'); }
    else { out.props.acacias.push({ x, z, y: T(x, z), s: R(0.9, 1.3), angle: rng() * 6 }); solid(x - 0.25, x + 0.25, z - 0.25, z + 0.25, 4, 'tree'); }
  }
  const sg = { x: Rm.route40.x - 9, z: 676, angle: Math.PI / 2, text: 'ramonSign' };
  out.highwaySigns.push(sg);
  for (const o of [-2.6, 2.6]) solid(sg.x - o - 0.15, sg.x - o + 0.15, sg.z - 0.15, sg.z + 0.15, 5, 'sign');
  const floor = { minX: cr.x - cr.rx * cr.floor, maxX: cr.x + cr.rx * cr.floor, minZ: cr.z - cr.rz * cr.floor, maxZ: cr.z + cr.rz * cr.floor };
  out.areas.unshift({ key: 'ramonOverlook', ...O }, { key: 'ramonFloor', ...floor });
  out.areas.push({ key: 'ramonCrater', minX: cr.x - cr.rx, maxX: cr.x + cr.rx, minZ: cr.z - cr.rz, maxZ: cr.z + cr.rz });
}

function buildJerusalem(ctx, T) {
  const { out, L, RI, rng, solid } = ctx, J = JERUSALEM, C = J.city;
  const jaffa = out.roads.find((r) => r.key === 'jaffaRoad');
  jerusalemRoads(ctx); // Highway 1's climb, the bypass to the Dead Sea, the new city streets
  clearArea(out, { minX: C.minX - 4, maxX: C.maxX + 4, minZ: C.minZ - 6, maxZ: C.maxZ + 4 });
  // The Dead Sea's sinkholes belong on the shore flats, not up on the mountain or on a road.
  shoreSinkholes(out, ELEVATION.jerusalem.rect, J.sinkholes);
  cutPads(out, roadRect(jaffa), ['sand', 'salt']);
  addSidewalks(ctx, jaffa);
  // Stone houses in two rows of blocks on either side of Jaffa Road, off the highway.
  for (const [x0, x1] of J.blocks) for (const [z0, z1] of J.rows) {
    out.pads.push({ minX: x0 - 1, maxX: x1 + 1, minZ: z0 - 1, maxZ: z1 + 1, y: L.curbH, surface: 'plaza' });
    for (let z = z0; z < z1 - 8; z += 15) {
      if (rng() < 0.12) continue;
      addBuilding(ctx, { minX: x0, maxX: x1, minZ: z, maxZ: z + Math.min(12, z1 - z), floors: RI(3, 5), color: rng() < 0.5 ? 3 : 5, balconies: rng() < 0.3 }, T, x0 < jaffa.c ? '+x' : '-x');
    }
  }
  // The old wall across the north end, a gate over Jaffa Road, a tower at each end.
  const W = J.wall, wall = [];
  for (const [a, b] of [[W.x[0], W.gate[0]], [W.gate[1], W.x[1]]]) { solid(a, b, W.z[0], W.z[1], W.h, 'wall'); wall.push({ minX: a, maxX: b, minZ: W.z[0], maxZ: W.z[1] }); }
  for (const x of [W.x[0], W.x[1] - 5]) solid(x, x + 5, W.z[0] - 1, W.z[1] + 1, W.h + 3, 'wall');
  // The string bridge: one tall pylon by the road, a deck high over Highway 1 (traffic passes under it).
  const B = J.bridge;
  solid(B.x - 0.8, B.x + 0.8, B.pylonZ - 0.8, B.pylonZ + 0.8, B.h, 'pylon');
  const deckBase = T(B.x, 0) + B.deckY; // absolute: the hill is under it
  out.colliders.push({ minX: B.x - 2, maxX: B.x + 2, minZ: B.z[0], maxZ: B.z[1], height: deckBase + 0.8, base: deckBase, tag: 'bridgeDeck', abs: true });
  for (const s of J.signs) {
    out.highwaySigns.push(s);
    const nx = -Math.sin(s.angle), nz = Math.cos(s.angle);
    for (const o of [-2.6, 2.6]) solid(s.x + nx * o - 0.15, s.x + nx * o + 0.15, s.z + nz * o - 0.15, s.z + nz * o + 0.15, 5, 'sign');
  }
  out.jerusalem = { city: C, wall, gate: { minX: W.gate[0], maxX: W.gate[1], z: W.z, h: W.h }, towers: [W.x[0], W.x[1] - 5], bridge: B, base: T(B.x, 0) };
  out.areas.unshift({ key: 'jerusalemWall', minX: W.x[0], maxX: W.x[1], minZ: W.z[0] - 3, maxZ: W.z[1] + 3 });
  out.areas.push({ key: 'jerusalem', ...C });
  buildJerusalemSouth(ctx, T); // its own random stream
  jerusalemLamps(ctx);
}

function buildGalilee(ctx, T) {
  const { out, L, solid } = ctx, G = GALILEE;
  clearArea(out, { minX: G.lake.minX - 2, maxX: G.lake.maxX + 2, minZ: G.lake.minZ - 2, maxZ: G.promenade.maxZ });
  addSea(ctx, { key: 'kinneret', ...G.lake }, { ...G.lake }, { bedY: -2.2 });
  out.pads.push({ ...G.beach, y: 0, surface: 'sand' }, { ...G.promenade, y: L.curbH, surface: 'plaza' });
  const P = G.pier;
  out.pads.push({ ...P, base: -1.5, surface: 'pier', override: true });
  for (const x of [P.minX, P.maxX - 0.15]) solid(x, x + 0.15, P.minZ, P.maxZ - 3, P.y + 1, 'pierRail');
  solid(P.minX, P.maxX, P.minZ, P.minZ + 0.15, P.y + 1, 'pierRail');
  for (const [x, z, angle, type] of G.boats) { out.resort.boats.push({ x, z, angle, type }); solid(x - 3.2, x + 3.2, z - 1.4, z + 1.4, 1.6, 'boat'); }
  out.extraVehicles = (out.extraVehicles ?? []).concat(G.rides);
  // The promenade: palms and benches facing the water; the scenic stop's fish kiosk.
  for (let x = G.promenade.minX + 8; x < G.promenade.maxX - 6; x += 16) {
    if (x > P.minX - 4 && x < P.maxX + 4) continue;
    out.props.palms.push({ x, z: G.promenade.maxZ - 2, s: 1.05 });
    solid(x - 0.3, x + 0.3, G.promenade.maxZ - 2.3, G.promenade.maxZ - 1.7, 7, 'palm');
    out.props.benches.push({ x: x + 5, z: G.promenade.minZ + 1.2, angle: -Math.PI / 2 });
  }
  const S = G.scenic;
  out.kiosks.push({ x: S.x, z: S.z, angle: S.angle, y: L.curbH, sign: 'fishKiosk' });
  solid(S.x - 1.7, S.x + 1.7, S.z - 1.7, S.z + 1.7, 3.2, 'kiosk');
  out.galilee = { lake: G.lake, pier: P, scenic: S };
  out.areas.unshift({ key: 'kinneretPier', ...P });
  out.areas.push({ key: 'kinneretShore', minX: G.beach.minX, maxX: G.beach.maxX, minZ: G.beach.minZ, maxZ: G.promenade.maxZ });
}
