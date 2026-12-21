// @ts-check
import { mulberry32 } from '../../core/Random.js';
import { addRoad, addSidewalks, clearArea, cutPads, townRow } from './regionKit.js';

/**
 * Jerusalem's southern expansion (pure data + layout), on the plateau the old city's ridge now carries south
 * (layout/elevation.js): Hebron Road (דרך חברון) on from Jaffa Road to the top of Highway 1's climb, rows of stone
 * houses on both sides, and the Western Wall (הכותל המערבי): a tall wall of huge pale ashlar courses facing west over
 * an open prayer plaza (stone paving, steps, lamps, a partition, white plastic chairs), with the plain stone platform
 * it holds up behind it. Its own random stream, so the Kinneret and the highway stops after it don't move.
 */
export const JERUSALEM_SOUTH = {
  seed: 7311,
  /** Runs on south to שדרות הרצל, the top of Highway 1's climb (layout/cityClimbs.js). */
  road: { key: 'hebronRoad', x: 416, min: 78, max: 330 },
  area: { minX: 376, maxX: 478, minZ: 80, maxZ: 316 },
  /** The prayer plaza in front of the wall (west of it), with steps down from the street side at `steps`. */
  plaza: { minX: 425.5, maxX: 454, minZ: 86, maxZ: 142, steps: 432 },
  /** The steps: `n` strips of `run` m, each `rise` m above the next, highest at the street. */
  steps: { n: 4, run: 0.8, rise: 0.15 },
  wall: { minX: 454, maxX: 458, minZ: 84, maxZ: 144, h: 19 },
  /** The platform behind the wall: plain stone, a few trees on top (nothing else). */
  mount: { minX: 458, maxX: 477, minZ: 84, maxZ: 144, below: 0.6 },
  /** The partition: a low screen from the plaza out to the wall. */
  partition: { x: [441, 454], z: 124, h: 1.8 },
  /** Rows of houses: west of the road the whole way, east of it past the plaza. */
  rows: [{ side: -1, from: 84, to: 172 }, { side: 1, from: 148, to: 172 }, { side: -1, from: 186, to: 308 }, { side: 1, from: 186, to: 308 }],
  chairs: 12,
  lampsEvery: 16,
};

/** @param {any} ctx @param {(x:number, z:number) => number} T */
export function buildJerusalemSouth(ctx, T) {
  const { out, L } = ctx, J = JERUSALEM_SOUTH;
  const rng = mulberry32(J.seed), R = (a, b) => a + (b - a) * rng();
  const jctx = { ...ctx, rng, R, RI: (a, b) => Math.floor(R(a, b + 1)) };
  const all = J.area;
  clearArea(out, all);
  cutPads(out, all, ['sand', 'salt', 'dirt', 'mud']); // the desert's ground pads stop where the city starts
  const road = addRoad(jctx, J.road, 'z');
  addSidewalks(jctx, road);
  for (const row of J.rows) townRow(jctx, road, row.side, { from: row.from, to: row.to, depth: 14, lot: 11, gap: 2, floors: [3, 5], balconies: 0.35 }, T);
  // Lamps along the street (no random stream).
  for (const side of [-1, 1]) for (let z = J.road.min + 8; z < J.road.max - 4; z += J.lampsEvery) {
    const x = J.road.x + side * (road.width / 2 + 0.9);
    out.props.lamps.push({ x, z, angle: side > 0 ? Math.PI : 0 });
    out.colliders.push({ minX: x - 0.14, maxX: x + 0.14, minZ: z - 0.14, maxZ: z + 0.14, height: 6, tag: 'lamp' });
  }
  // The plaza and the wall. Heights are absolute: the plateau is 88 m up.
  const P = J.plaza, W = J.wall, M = J.mount, base = T((W.minX + W.maxX) / 2, (W.minZ + W.maxZ) / 2) + L.curbH;
  out.pads.push({ minX: P.minX, maxX: P.maxX, minZ: P.minZ, maxZ: P.maxZ, y: L.curbH, surface: 'plaza' });
  // Steps from the street side down to the plaza: each strip a little higher toward the street (walkers step up them).
  const steps = [];
  for (let k = 0; k < J.steps.n; k++) {
    const s = { k, minX: P.minX, maxX: P.steps - k * J.steps.run, minZ: P.minZ, maxZ: P.maxZ, rise: (k + 1) * J.steps.rise };
    steps.push(s);
    out.pads.push({ minX: s.minX, maxX: s.maxX, minZ: s.minZ, maxZ: s.maxZ, y: L.curbH + s.rise, surface: 'plaza' });
  }
  out.colliders.push({ ...rect(W), height: base + W.h, tag: 'westernWall', abs: true });
  out.colliders.push({ ...rect(M), height: base + W.h - M.below, tag: 'platform', abs: true });
  const Q = J.partition;
  out.colliders.push({ minX: Q.x[0], maxX: Q.x[1], minZ: Q.z - 0.1, maxZ: Q.z + 0.1, height: base + Q.h, tag: 'partition', abs: true });
  // White plastic chairs scattered in front of the wall (the same chairs as everywhere else in the country).
  for (let k = 0; k < J.chairs; k++) {
    const x = R(P.steps + 6, W.minX - 2), z = R(P.minZ + 3, P.maxZ - 3);
    if (Math.abs(z - Q.z) < 1.5) continue;
    out.props.chairs.push({ x, z, angle: Math.PI + R(-0.6, 0.6) });
  }
  out.westernWall = { plaza: P, wall: W, mount: M, partition: Q, base, steps };
  out.areas.unshift({ key: 'westernWallPlaza', ...rect(P) }, { key: 'westernWall', minX: P.minX, maxX: M.maxX, minZ: W.minZ, maxZ: W.maxZ });
  out.areas.push({ key: 'mountZion', minX: 378, maxX: 462, minZ: 82, maxZ: 190 });
}

const rect = (r) => ({ minX: r.minX, maxX: r.maxX, minZ: r.minZ, maxZ: r.maxZ });
