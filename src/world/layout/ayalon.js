// @ts-check
/**
 * The sunken Ayalon (pure data). The highway drops into a concrete trench between Arlozorov and Gordon; those
 * cross streets (and Frishman) pass over it on bridges. Ramps at both ends bring it back to street level: in the
 * north it meets the airport road, which runs west to Highway 2 and Haifa (sweeping corners, green signs); in the
 * south it ends at grade at Rothschild.
 *
 * How the two levels work: the trench floor and ramps are override pads below 0; each bridge is a `deck` pad
 * (ground only for movers already near its height, see Colliders) and its railings are boxes with a `base`, so
 * trench traffic passes underneath. The road graph skips bridged crossings (`road.bridges`).
 * Called at the end of buildMap, once every road, lamp and median exists.
 */

export const AYALON = {
  key: 'ayalon', depth: 5, north: [-150, -106], south: [100, 150], steps: 20,
  bridges: ['arlozorov', 'frishman', 'gordon'],
  wall: 0.45, parapetH: 1.1, deckThick: 0.8, junctionGap: 3, lampEvery: 32,
  /** Median lamps stay this far from a bridge (a 9 m lamp on the floor would poke through the deck); dashes on a ramp sit this much higher. */
  lampClear: 10, rampDashLift: 0.17,
};

/** Trench floor height at z along the Ayalon (0 = street level): straight slopes on the ramps (sloped pads). */
export function ayalonY(z) {
  const A = AYALON, [n0, n1] = A.north, [s0, s1] = A.south;
  if (z <= n0 || z >= s1) return 0;
  if (z < n1) return (-A.depth * (z - n0)) / (n1 - n0);
  if (z <= s0) return -A.depth;
  return (-A.depth * (s1 - z)) / (s1 - s0);
}

/** @param {any} ctx */
export function buildAyalon(ctx) {
  const { out, solid } = ctx, A = AYALON;
  const road = out.roads.find((r) => r.key === A.key);
  if (!road) return;
  const hw = road.width / 2, x0 = road.c - hw, x1 = road.c + hw, [n0, n1] = A.north, [s0, s1] = A.south;
  road.bridges = A.bridges;
  road.cut = [[n0, s1]]; // drawn as pads instead of the flat strip
  const bridges = out.roads.filter((r) => A.bridges.includes(r.key)).map((r) => ({ key: r.key, z0: r.c - r.width / 2, z1: r.c + r.width / 2 }));
  const underBridge = (a, b) => bridges.some((g) => a < g.z1 && b > g.z0);

  // Ramps and floor.
  const pad = (minZ, maxZ, y) => out.pads.push({ minX: x0, maxX: x1, minZ, maxZ, y, surface: 'road', override: true });
  // Median pieces and pads share the same cuts: one per ramp step, ~10 m on the flat.
  const cutsAlong = [];
  const run = (a, b, n) => { for (let k = 0; k < n; k++) cutsAlong.push([a + ((b - a) * k) / n, a + ((b - a) * (k + 1)) / n]); };
  run(road.min, n0, Math.max(1, Math.round((n0 - road.min) / 10)));
  run(n0, n1, A.steps);
  run(n1, s0, Math.round((s0 - n1) / 10));
  run(s0, s1, A.steps);
  run(s1, road.max, Math.max(1, Math.round((road.max - s1) / 10)));
  for (const [a, b] of cutsAlong) if (a >= n1 - 0.01 && b <= s0 + 0.01) pad(a, b, -A.depth);
  // The ramps: one smooth slope each (no stair steps to bump over).
  for (const [from, to] of [[n0, n1], [s1, s0]]) {
    out.pads.push({ minX: x0, maxX: x1, minZ: Math.min(from, to), maxZ: Math.max(from, to), y: -A.depth, surface: 'road', override: true,
      slope: { axis: 'z', from, to, y0: 0, y1: -A.depth }, base: -A.depth });
  }
  // Bridge decks: street-level ground across the trench, only for movers up there.
  for (const g of bridges) out.pads.push({ minX: x0, maxX: x1, minZ: g.z0, maxZ: g.z1, y: 0, base: -A.deckThick, surface: 'road', override: true, deck: true });

  // Walls along both edges: full parapets in the open, trench-only walls (top at street level) under the bridges.
  const walls = [];
  const cuts = [n0, ...bridges.flatMap((g) => [g.z0, g.z1]), s1].sort((a, b) => a - b);
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i], b = cuts[i + 1], under = underBridge(a + 0.01, b - 0.01);
    for (const [wx0, wx1] of [[x0, x0 + A.wall], [x1 - A.wall, x1]]) {
      solid(wx0, wx1, a, b, under ? 0 : A.parapetH, under ? 'trenchWall' : 'parapet');
      walls.push({ minX: wx0, maxX: wx1, minZ: a, maxZ: b, under });
    }
  }
  // Bridge railings: they stop cars on the bridge, trench traffic drives under them.
  const rails = [];
  for (const g of bridges) for (const [z0, z1] of [[g.z0, g.z0 + 0.4], [g.z1 - 0.4, g.z1]]) {
    out.colliders.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, height: A.parapetH, base: 0, tag: 'bridgeRail' });
    rails.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 });
  }

  // The median: replace the street-level jersey with one that follows the floor (continuous under the bridges).
  const isOld = (b) => b.minX > road.c - 1 && b.maxX < road.c + 1 && b.maxZ > road.min - 1 && b.minZ < road.max + 1;
  out.jersey = out.jersey.filter((b) => !isOld(b));
  out.colliders = out.colliders.filter((b) => !(b.tag === 'jersey' && isOld(b)));
  const atGrade = out.roads.filter((o) => o.axis !== road.axis && o.c >= road.min - 1 && o.c <= road.max + 1 && !A.bridges.includes(o.key) && o.min <= road.c && o.max >= road.c);
  const gaps = atGrade.map((o) => [o.c - o.width / 2 - A.junctionGap, o.c + o.width / 2 + A.junctionGap]);
  const inGap = (z) => gaps.some(([a, b]) => z > a && z < b);
  for (const [a, b] of cutsAlong) {
    const mid = (a + b) / 2;
    if (inGap(mid)) continue;
    const y = ayalonY(mid), j = { minX: road.c - 0.4, maxX: road.c + 0.4, minZ: a, maxZ: b, y };
    solid(j.minX, j.maxX, j.minZ, j.maxZ, y + 1, 'jersey');
    out.jersey.push(j);
  }
  // Tall median lamps: on the floor, never under a bridge or in a junction.
  out.props.lamps = out.props.lamps.filter((l) => !(l.tall && Math.abs(l.x - road.c) < 0.5));
  for (let z = road.min + 15; z < road.max - 10; z += A.lampEvery) {
    if (!inGap(z) && !underBridge(z - A.lampClear, z + A.lampClear)) out.props.lamps.push({ x: road.c, z, angle: 0, tall: true });
  }
  // Lane dashes follow the floor.
  const onRamp = (z) => (z > n0 && z < n1) || (z > s0 && z < s1);
  for (const d of out.dashes) if (!d.alongX && d.x > x0 && d.x < x1 && d.z > n0 - 1.5 && d.z < s1 + 1.5) d.y = ayalonY(d.z) + (onRamp(d.z) ? A.rampDashLift : 0);

  out.ayalon = { x0, x1, north: A.north, south: A.south, depth: A.depth, bridges, walls, rails };
  northJunction(ctx, road);
}

/** Sweeping corners from the Ayalon onto the airport road and from it onto Highway 2, plus green signs to Haifa. */
function northJunction(ctx, ayalon) {
  const { out, solid } = ctx;
  const link = out.roads.find((r) => r.key === 'airportRoad'), hw2 = out.roads.find((r) => r.key === 'highway2');
  if (!link || !hw2) return;
  const clear = (r) => !out.colliders.some((b) => b.minX < r.maxX && b.maxX > r.minX && b.minZ < r.maxZ && b.maxZ > r.minZ);
  /** A chamfer of stacked strips inside a corner: (cx, cz) is the corner, (sx, sz) the direction into the inner side. */
  const fillet = (cx, cz, sx, sz, size = 14, n = 4) => {
    for (let k = 0; k < n; k++) {
      const a = (size * (n - k)) / n, b = (size * (k + 1)) / n; // long thin strips → a stepped diagonal
      const r = { minX: Math.min(cx, cx + sx * a), maxX: Math.max(cx, cx + sx * a), minZ: Math.min(cz + sz * (b - size / n), cz + sz * b), maxZ: Math.max(cz + sz * (b - size / n), cz + sz * b) };
      if (clear(r)) out.pads.push({ ...r, y: 0, surface: 'road' });
    }
  };
  // Ayalon (north-bound) → airport road (west-bound): the inner corner is south-west of the junction.
  fillet(ayalon.c - ayalon.width / 2, link.c + link.width / 2, -1, 1);
  // Airport road (west-bound) → Highway 2 (north-bound): the inner corner is north-east of that junction.
  fillet(hw2.c + hw2.width / 2, link.c - link.width / 2, 1, -1);
  const signs = [
    { x: ayalon.c + ayalon.width / 2 + 3, z: link.c + 40, angle: -Math.PI / 2, text: 'haifaSign' },
    { x: hw2.c + 60, z: link.c - link.width / 2 - 3, angle: Math.PI, text: 'haifaSign2' },
  ];
  for (const s of signs) {
    out.highwaySigns.push(s);
    const nx = -Math.sin(s.angle), nz = Math.cos(s.angle);
    for (const o of [-2.6, 2.6]) solid(s.x + nx * o - 0.15, s.x + nx * o + 0.15, s.z + nz * o - 0.15, s.z + nz * o + 0.15, 5, 'sign');
  }
}
