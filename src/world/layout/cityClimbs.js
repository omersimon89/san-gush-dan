// @ts-check
import { addRoad, addSidewalks, clearArea, cutPads, roadRect } from './regionKit.js';
import { crossingsOf } from './streets.js';
import { ELEVATION } from './elevation.js';

/**
 * Haifa and Jerusalem up on their mountains (pure data + layout, no random stream). Each city stands on a plateau
 * (Haifa 100 m on the Carmel, Jerusalem 88 m), and the ways up are graded road corridors (terrain `grades`): the road
 * band is the road's own ramp, cut into the flank or built up as an embankment, blending back into the hill beside it.
 * - Haifa: דרך הים climbs from Highway 2 along the Carmel's south shoulder, turns north as שדרות הנשיא into the city.
 *   Route 70 runs at sea level south of the mountain (on from Hadera's road) to the Hermon road, which runs on south to
 *   it; the Kinneret keeps its lakeside road. The old Route 70 line on top is the city's avenue (שדרות הכרמל).
 * - Jerusalem: Highway 1 reaches the mountain's foot and turns south, climbing the west face (העלייה לירושלים) to
 *   שדרות הרצל, which leads into Hebron Road. Highway 1 itself bypasses the city at the north foot to the Dead Sea.
 *   On top, רחוב המלך ג'ורג' crosses Jaffa Road under the string bridge.
 * The roads are changed late (in buildNorth / buildJerusalem), so the street furniture placed with the main random
 * stream earlier stays put; whatever sat on a dropped stretch goes.
 */
const HY = ELEVATION.haifa, JY = ELEVATION.jerusalem.plateau;
const HWY = { width: 12, lane: 3.5, highway: true };
const H1 = { width: 16, lane: 4, highway: true };

export const HAIFA_CLIMB = {
  /** The plateau's profile (x: west face over the gardens, east face to the Kinneret valley; z: north on to the crest). */
  ridge: { x: [-138, -46, 64, 100], z: [-1000, -960, -652, -612], rect: { minX: -150, maxX: 102, minZ: -940, maxZ: -536 } },
  /** The south shoulder that דרך הים climbs along (lower in the west by the coast, up to 54 m by the hairpin). */
  shoulder: { kind: 'ridge', h: 54, x: [-134, 62, 68, 100], z: [-660, -640, -590, -546] },
  grades: [
    // Each ramp reaches its top where the other corridor's blend starts, so the two never pull the hairpin different ways.
    { key: 'derechHaYam', axis: 'x', c: -600, from: -150, to: 70, a: -136, b: 43, y0: 0, y1: 54, half: 9, fall: [18, 14] },
    { key: 'hanassi', axis: 'z', c: 60, from: -790, to: -590, a: -770, b: -606, y0: HY, y1: 54, half: 9, fall: [8, 14] },
  ],
  roads: [
    { key: 'derechHaYam', z: -600, min: -142, max: 66, ...HWY, axis: 'x' },
    { key: 'hanassi', x: 60, min: -786, max: -594, ...HWY, axis: 'z' },
    { key: 'kinneretRd', z: -780, min: 104, max: 330, ...HWY, width: 14, axis: 'x', keepDashes: true },
    { key: 'route70', z: -530, min: 20, max: 330, ...HWY, width: 14, axis: 'x' },
  ],
  carmelAve: [-46, 66], haifaUp: [-46, -15], hermonRoadMax: -524,
  /** Stretches of the old streets that would climb the faces: dropped with whatever stood on them. */
  dropped: [
    { minX: -134, maxX: -46, minZ: -790, maxZ: -770 }, { minX: 66, maxX: 104, minZ: -790, maxZ: -770 },
    { minX: -134, maxX: -46, minZ: -730, maxZ: -710 },
  ],
  /** The old 30 m Carmel: only so the pines draw from the random stream exactly as before (nothing after them moves). */
  legacy: { kind: 'ridge', h: 30, minX: -150, maxX: 80, minZ: -940, maxZ: -640, x: [-140, -30, 0, 70], z: [-935, -890, -700, -650] },
};

export const JERUSALEM_CLIMB = {
  ridge: { x: [356, 386, 477, 494], z: [-112, -86, 350, 385] },
  grades: [
    // The climb tops out where שדרות הרצל's blend starts (z 308); the west fall ends at the shape's edge (x 340).
    { key: 'highway1Up', axis: 'z', c: 368, from: -136, to: 340, a: 12, b: 308, y0: 0, y1: JY, half: 11, fall: [17, 8] },
    { key: 'herzlBlvd', axis: 'x', c: 324, from: 352, to: 430, a: 352, b: 430, y0: JY, y1: JY, half: 10, fall: [6, 14] },
  ],
  highway1Max: 376,
  /** Route 6 now ends at the bypass at the mountain's north foot (it used to run on to Highway 1 across the plateau). */
  route6: { max: -112, dropped: { minX: 470, maxX: 490, minZ: -112, maxZ: 9 } },
  roads: [
    { key: 'highway1Up', x: 368, min: -128, max: 332, ...H1, axis: 'z' },
    { key: 'highway1North', z: -120, min: 360, max: 528, ...H1, axis: 'x' },
    { key: 'highway1Link', x: 520, min: -128, max: 8, ...H1, axis: 'z' },
    { key: 'highway1East', z: 0, min: 512, max: 556, ...H1, axis: 'x' },
    { key: 'herzlBlvd', z: 324, min: 360, max: 422, axis: 'x', city: true },
    { key: 'kingGeorge', z: 0, min: 390, max: 474, axis: 'x', city: true },
  ],
  /** Highway 1's old way across: sand again, and its paint goes. */
  oldStrip: { minX: 376, maxX: 512, minZ: -9, maxZ: 9 },
  /** The Dead Sea's sinkholes stay on the shore flats east of the plateau. */
  shore: { x: 506, step: 7, z: [24, 120] },
  /** Desert signs that stood on the old Highway 1 across the city: moved onto the new road. */
  sinkholeSign: { from: { x: 470, z: 12 }, to: { x: 530, z: 12 } },
  lampsEvery: 18,
};

/** The Carmel's ridge (the city's plateau, its shoulder, the gardens' terraces, the climbing corridors). */
export function carmelShape(terraces) {
  const H = HAIFA_CLIMB;
  return { kind: 'ridge', key: 'carmel', h: HY, ...H.ridge.rect, x: H.ridge.x, z: H.ridge.z, parts: [terraces, H.shoulder], grades: H.grades };
}

/** Jerusalem's plateau with the hills beyond it, and its corridors. */
export function jerusalemShape() {
  const J = JERUSALEM_CLIMB, E = ELEVATION.jerusalem;
  return { kind: 'ridge', key: 'jerusalem', paint: 'jerusalem', h: JY, ...E.rect, x: J.ridge.x, z: J.ridge.z, parts: E.hills, grades: J.grades };
}

/** Move a road's ends (keeps its derived center fields in step). */
export function resizeRoad(r, min, max) {
  r.min = min; r.max = max; r.length = max - min;
  if (r.axis === 'z') r.z = (min + max) / 2; else r.x = (min + max) / 2;
}

const inRect = (b, x, z) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
const grow = (b, m) => ({ minX: b.minX - m, maxX: b.maxX + m, minZ: b.minZ - m, maxZ: b.maxZ + m });

/** Clear a dropped stretch: buildings, props, colliders, paint. */
function dropStrip(out, rect) {
  clearArea(out, rect);
  const keep = (p) => !inRect(rect, p.x, p.z);
  out.dashes = out.dashes.filter(keep);
  out.crosswalks = out.crosswalks.filter(keep);
}

/** Center dashes along a road between t0 and t1, kept off the crossings. */
export function addDashes(out, r, t0 = r.min, t1 = r.max) {
  const cross = crossingsOf(r, out.roads);
  for (let t = t0 + 4; t < t1 - 4; t += 6) {
    const tt = t + 1.5;
    if (cross.some((c) => Math.abs(tt - c.at) < c.half + 4.6)) continue;
    for (const o of r.dashes) out.dashes.push({ ...(r.axis === 'z' ? { x: r.c + o, z: tt } : { x: tt, z: r.c + o }), alongX: r.axis === 'x' });
  }
}

/** Lay the new roads: clear their ground, cut the desert pads, paint dashes on the highways. */
function layRoads(ctx, specs) {
  const { out } = ctx;
  const made = specs.map((s) => addRoad(ctx, s, s.axis));
  for (const r of made) {
    cutPads(out, roadRect(r), ['sand', 'salt', 'dirt', 'grass']);
    clearArea(out, grow(roadRect(r), 3));
  }
  made.forEach((r, k) => { if (r.highway && !specs[k].keepDashes) addDashes(out, r); });
  return made;
}

/** Haifa's roads (start of buildNorth, before the sidewalks and houses). @param {any} ctx */
export function haifaRoads(ctx) {
  const { out } = ctx, H = HAIFA_CLIMB, road = (k) => out.roads.find((r) => r.key === k);
  const ave = road('route70');
  ave.key = 'carmelAve';
  resizeRoad(ave, ...H.carmelAve);
  resizeRoad(road('haifaUp'), ...H.haifaUp);
  const hr = road('hermonRoad'), oldMax = hr.max;
  resizeRoad(hr, hr.min, H.hermonRoadMax);
  for (const rect of H.dropped) dropStrip(out, rect);
  out.crosswalks = out.crosswalks.filter((c) => !(Math.abs(c.z - -720) < 8 && c.x < -46));
  layRoads(ctx, H.roads);
  cutPads(out, roadRect(hr), ['sand', 'grass']);
  addDashes(out, hr, oldMax, hr.max);
}

/** Jerusalem's roads (start of buildJerusalem, before Jaffa Road's sidewalks). @param {any} ctx */
export function jerusalemRoads(ctx) {
  const { out, solid } = ctx, J = JERUSALEM_CLIMB;
  const hw =out.roads.find((r) => r.key === 'highway1');
  resizeRoad(hw, hw.min, J.highway1Max);
  const r6 = out.roads.find((r) => r.key === 'route6');
  resizeRoad(r6, r6.min, J.route6.max);
  dropStrip(out, J.route6.dropped);
  out.pads.push({ ...J.route6.dropped, y: 0, surface: 'sand' });
  const S = J.oldStrip;
  out.dashes = out.dashes.filter((d) => !inRect(S, d.x, d.z));
  out.crosswalks = out.crosswalks.filter((c) => !(Math.abs(c.x - 416) < 9 && Math.abs(c.z) < 12));
  out.pads.push({ minX: S.minX, maxX: S.maxX, minZ: -hw.width / 2, maxZ: hw.width / 2, y: 0, surface: 'sand' });
  const made = layRoads(ctx, J.roads);
  // The desert's sinkhole sign stood on the old crossing: it moves out onto the road to the Dead Sea.
  const M = J.sinkholeSign, sg = out.highwaySigns.find((s) => s.text === 'sinkholeSign');
  if (sg) {
    out.colliders = out.colliders.filter((c) => !(c.tag === 'sign' && Math.abs((c.minX + c.maxX) / 2 - M.from.x) < 1 && Math.abs((c.minZ + c.maxZ) / 2 - M.from.z) < 4));
    sg.x = M.to.x; sg.z = M.to.z;
    for (const o of [-2.6, 2.6]) solid(sg.x - 0.15, sg.x + 0.15, sg.z + o - 0.15, sg.z + o + 0.15, 5, 'sign');
  }
  for (const [k, r] of made.entries()) if (J.roads[k].city) addSidewalks(ctx, r);
  // City crosswalks where King George crosses Jaffa Road (the furniture pass ran before this street existed).
  const jaffa = out.roads.find((r) => r.key === 'jaffaRoad'), kg = made.find((r) => r.key === 'kingGeorge');
  for (const s of [-1, 1]) {
    out.crosswalks.push({ x: jaffa.c, z: kg.c + s * (kg.width / 2 + 2.2), across: 'x', len: jaffa.width - 1 });
    out.crosswalks.push({ x: jaffa.c + s * (jaffa.width / 2 + 2.2), z: kg.c, across: 'z', len: kg.width - 1 });
  }
}

/** Lamps along Jerusalem's new city streets (after the southern streets clear their ground). @param {any} ctx */
export function jerusalemLamps(ctx) {
  const { out, solid } = ctx, J = JERUSALEM_CLIMB;
  for (const s of J.roads.filter((q) => q.city)) {
    const r = out.roads.find((q) => q.key === s.key), cross = crossingsOf(r, out.roads);
    for (const side of [-1, 1]) for (let t = r.min + 8; t < r.max - 4; t += J.lampsEvery) {
      if (cross.some((c) => Math.abs(t - c.at) < c.half + 4)) continue;
      const o = side * (r.width / 2 + 0.9), p = r.axis === 'z' ? { x: r.c + o, z: t } : { x: t, z: r.c + o };
      out.props.lamps.push({ ...p, angle: r.axis === 'z' ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2) });
      solid(p.x - 0.14, p.x + 0.14, p.z - 0.14, p.z + 0.14, 6, 'lamp');
    }
  }
}

/** Sinkholes the plateau caught go out onto the shore flats east of it (and the shore keeps `min` of them). */
export function shoreSinkholes(out, rect, min) {
  const S = JERUSALEM_CLIMB.shore, onRoad = (s) => out.roads.some((r) => inRect(grow(roadRect(r), s.r + 1), s.x, s.z));
  const span = S.z[1] - S.z[0];
  out.sinkholes.forEach((s, k) => {
    const caught = s.x > rect.minX - s.r && s.x < rect.maxX + s.r && s.z > rect.minZ - s.r && s.z < rect.maxZ + s.r;
    if (caught || onRoad(s)) { s.x = S.x + (k % 3) * S.step; s.z = S.z[0] + ((k * 37) % span); }
  });
  while (out.sinkholes.length < min) { const k = out.sinkholes.length; out.sinkholes.push({ x: S.x + (k % 3) * S.step, z: S.z[0] + ((k * 37) % span), r: 3.2 }); }
}
