// @ts-check
import { intersections, crossingsOf } from './streets.js';

/**
 * Street details (pure data), added after everything else and WITHOUT the random streams (positions come from the
 * street grid), so earlier layout stays byte-for-byte the same: traffic lights on two corners of every flat city
 * crossing, bus-stop shelters mid-block on long streets, and bollards flanking the crosswalk ramps.
 * Each piece gets a thin collider and is skipped where it would overlap an existing one.
 */
export const STREET_DETAILS = {
  light: { corner: 0.75, h: 5.2, r: 0.14 },
  busStop: { minSpan: 24, clear: 14, len: 3.8, back: 3.3, wall: 0.16, h: 2.5 },
  bollard: { off: 0.35, along: [0.9, 3.9], r: 0.1, h: 0.9 },
};

const overlaps = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

/** @param {any} ctx @param {(x:number, z:number) => number} T terrain height */
export function buildStreetDetails(ctx, T) {
  const { out, solid } = ctx, D = STREET_DETAILS;
  const lights = [], stops = [], bollards = [];
  const free = (r) => !out.colliders.some((c) => overlaps(c, r));
  const onSidewalk = (x, z) => out.pads.some((p) => p.surface === 'sidewalk' && x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ);
  const flat = (x, z) => Math.abs(T(x, z)) < 0.05;
  const post = (x, z, r, h, tag) => {
    const box = { minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r };
    if (!free(box) || !onSidewalk(x, z)) return false;
    solid(box.minX, box.maxX, box.minZ, box.maxZ, h, tag);
    return true;
  };

  for (const i of intersections(out.roads)) {
    if (i.ns.highway || i.ew.highway || !flat(i.x, i.z)) continue;
    const hx = i.ns.width / 2 + D.light.corner, hz = i.ew.width / 2 + D.light.corner;
    // NE pole: arm west over the street, faces southbound traffic; SW pole: arm east, faces northbound.
    for (const [sx, sz, angle] of [[1, -1, Math.PI], [-1, 1, 0]]) {
      const x = i.x + sx * hx, z = i.z + sz * hz;
      if (post(x, z, D.light.r, D.light.h, 'trafficLight')) lights.push({ x, z, angle, arm: Math.min(4.5, i.ns.width / 2) });
    }
    // Bollards on each corner, both sides of the crosswalk ramp.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const a of D.bollard.along) {
      const cx = i.x + sx * (i.ns.width / 2 + D.bollard.off), cz = i.z + sz * (i.ew.width / 2 + a);       // along the north–south curb
      if (post(cx, cz, D.bollard.r, D.bollard.h, 'bollard')) bollards.push({ x: cx, z: cz });
      const ex = i.x + sx * (i.ns.width / 2 + a), ez = i.z + sz * (i.ew.width / 2 + D.bollard.off);       // along the east–west curb
      if (post(ex, ez, D.bollard.r, D.bollard.h, 'bollard')) bollards.push({ x: ex, z: ez });
    }
  }

  // Bus stops: the middle of every long enough block, alternating sides.
  const B = D.busStop;
  let n = 0;
  for (const r of out.roads) {
    if (r.highway) continue;
    const cuts = crossingsOf(r, out.roads).map((c) => [c.at - c.half, c.at + c.half]).sort((a, b) => a[0] - b[0]);
    let a = r.min;
    const spans = [];
    for (const [c0, c1] of cuts) { spans.push([a, c0]); a = Math.max(a, c1); }
    spans.push([a, r.max]);
    for (const [s0, s1] of spans) {
      if (s1 - s0 < B.minSpan + 2 * B.clear) continue;
      const t = (s0 + s1) / 2 + 3, side = n++ % 2 ? 1 : -1, off = side * (r.width / 2 + B.back);
      const x = r.axis === 'z' ? r.c + off : t, z = r.axis === 'z' ? t : r.c + off;
      if (!flat(x, z) || !onSidewalk(x, z)) continue;
      const half = B.len / 2, w = B.wall / 2;
      const wall = r.axis === 'z' ? { minX: x - w, maxX: x + w, minZ: z - half, maxZ: z + half } : { minX: x - half, maxX: x + half, minZ: z - w, maxZ: z + w };
      const room = r.axis === 'z' ? { minX: x - 1.0, maxX: x + 1.0, minZ: z - half - 0.5, maxZ: z + half + 0.5 } : { minX: x - half - 0.5, maxX: x + half + 0.5, minZ: z - 1.0, maxZ: z + 1.0 };
      if (!free(room)) continue;
      solid(wall.minX, wall.maxX, wall.minZ, wall.maxZ, B.h, 'busStop');
      // The shelter faces the street: angle points from the back wall toward the road.
      const angle = r.axis === 'z' ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      stops.push({ x, z, angle, road: r.key });
    }
  }
  out.props.trafficLights = lights;
  out.props.busStops = stops;
  out.props.bollards = bollards;
}
