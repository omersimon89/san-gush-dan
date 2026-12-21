// @ts-check
/**
 * Streets (pure data): road records, intersections, curbs, lamps and trees, street signs,
 * road-end barriers, crosswalks and lane dashes. Roads have their own extent, width and lane offset.
 */

/**
 * @typedef {{ key:string, axis:'x'|'z', c:number, x:number, z:number, min:number, max:number, length:number,
 *   width:number, lane:number, highway:boolean, median:number, dashes:number[] }} Road
 *   axis 'z' = runs north–south at x = c; axis 'x' = runs east–west at z = c.
 */

/** @param {any} spec street entry from LAYOUT @param {'x'|'z'} axis @param {any} L */
export function makeRoad(spec, axis, L) {
  const C = L.city, c = axis === 'z' ? spec.x : spec.z;
  const min = spec.min ?? (axis === 'z' ? C.minZ : C.minX), max = spec.max ?? (axis === 'z' ? C.maxZ : C.maxX);
  const width = spec.width ?? L.road;
  return /** @type {Road} */ ({
    key: spec.key, axis, c, min, max, length: max - min, width,
    x: axis === 'z' ? c : (min + max) / 2, z: axis === 'x' ? c : (min + max) / 2,
    lane: spec.lane ?? 3, highway: !!spec.highway, median: spec.median ?? 0, dashes: spec.dashes ?? [0],
  });
}

/** Does road `a` cross road `b` (perpendicular, within both extents)? @param {Road} a @param {Road} b */
export function crosses(a, b) {
  return a.axis !== b.axis && b.c >= a.min && b.c <= a.max && a.c >= b.min && a.c <= b.max;
}

/** Every crossing of a north–south and an east–west road. @param {Road[]} roads */
export function intersections(roads) {
  const out = [];
  for (const ns of roads.filter((r) => r.axis === 'z')) for (const ew of roads.filter((r) => r.axis === 'x')) {
    if (crosses(ns, ew)) out.push({ x: ns.c, z: ew.c, ns, ew });
  }
  return out;
}

/** Positions along `r` where other roads cross it, with their half-widths. @param {Road} r @param {Road[]} roads */
export function crossingsOf(r, roads) {
  return roads.filter((o) => crosses(r, o)).map((o) => ({ at: o.c, half: o.width / 2, road: o }));
}

/** Curb segments on every pad side that faces a road. */
export function addCurbs(out, p, road, L) {
  const sides = [];
  if (road.w) sides.push([p.minX, p.minZ, p.minX, p.maxZ]);
  if (road.e) sides.push([p.maxX, p.minZ, p.maxX, p.maxZ]);
  if (road.n) sides.push([p.minX, p.minZ, p.maxX, p.minZ]);
  if (road.s) sides.push([p.minX, p.maxZ, p.maxX, p.maxZ]);
  for (const [x1, z1, x2, z2] of sides) out.curbs.push({ x1, z1, x2, z2, red: L.redCurb });
}

/** Point at distance `t` along road `r`, offset `o` sideways. @param {Road} r */
const at = (r, t, o) => (r.axis === 'z' ? { x: r.c + o, z: t } : { x: t, z: r.c + o });

/** Lamps and ficus trees along city streets, signs at corners, barriers where roads end. @param {any} ctx */
export function buildStreetFurniture(ctx) {
  const { out, L, R, solid } = ctx;
  /** @type {Road[]} */ const roads = out.roads;
  const zc = L.cafeZone;
  const inCafe = (x, z) => x > zc.minX - 0.5 && x < zc.maxX + 0.5 && z > zc.minZ - 1 && z < zc.maxZ + 1;
  const lamp = (x, z, angle) => { if (inCafe(x, z)) return; out.props.lamps.push({ x, z, angle }); solid(x - 0.14, x + 0.14, z - 0.14, z + 0.14, 6, 'lamp'); };
  const tree = (x, z) => { if (inCafe(x, z)) return; out.props.trees.push({ x, z, s: R(0.9, 1.25) }); solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 4, 'tree'); };

  for (const r of roads) {
    const cross = crossingsOf(r, roads);
    const clear = (t, m) => cross.every((c) => Math.abs(t - c.at) >= c.half + m);
    if (r.highway) {
      // Tall lamps on the median of the Ayalon; Highway 1 into the desert stays dark.
      if (r.median) for (let t = r.min + 15; t < r.max - 10; t += 32) if (clear(t, 6)) { const p = at(r, t, 0); out.props.lamps.push({ ...p, angle: 0, tall: true }); }
      continue;
    }
    const hr = r.width / 2;
    for (const side of [-1, 1]) {
      const o = side * (hr + 0.9);
      const lampAngle = r.axis === 'z' ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      for (let t = r.min + 10; t < r.max - 6; t += 16) {
        if (clear(t, 4)) { const p = at(r, t, o); lamp(p.x, p.z, lampAngle); }
        if (clear(t + 8, 5) && t + 8 < r.max - 6) { const p = at(r, t + 8, o); tree(p.x, p.z); }
      }
    }
  }
  // Street-name signs on the south-east corner of every city intersection.
  for (const i of intersections(roads)) {
    if (i.ns.highway || i.ew.highway) continue;
    const x = i.x + i.ns.width / 2 + 1.1, z = i.z + i.ew.width / 2 + 1.1;
    out.props.signs.push({ x, z, ns: i.ns.key, ew: i.ew.key });
    solid(x - 0.1, x + 0.1, z - 0.1, z + 0.1, 3, 'sign');
  }
  // Every road that runs into nothing ends in roadworks. Of course it does.
  for (const r of roads) {
    const cross = crossingsOf(r, roads);
    for (const [end, dir] of [[r.min, 1], [r.max, -1]]) {
      if (/** @type {any} */ (r).noClose && end === r.max) continue; // ends at a border crossing instead
      if (cross.some((c) => Math.abs(c.at - end) < 1)) continue; // ends at a T-junction
      closeRoad(ctx, r, end + dir, r.axis === 'z' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI));
    }
  }
}

/** A barrier across the road, a "road closed" sign and cones. */
function closeRoad(ctx, r, t, normalAngle) {
  const { out, solid } = ctx;
  const hr = r.width / 2, alongX = r.axis === 'z';
  const { x, z } = at(r, t, 0);
  out.props.barriers.push({ x, z, alongX, len: r.width });
  if (alongX) solid(x - hr, x + hr, z - 0.45, z + 0.45, 1, 'barrier');
  else solid(x - 0.45, x + 0.45, z - hr, z + hr, 1, 'barrier');
  out.props.roadClosedSigns.push({ x, z, angle: normalAngle });
  const nx = Math.cos(normalAngle), nz = Math.sin(normalAngle);
  for (const k of [-4, -1.5, 1.5, 4]) {
    const ox = alongX ? k : 0, oz = alongX ? 0 : k;
    out.props.cones.push({ x: x + ox + nx * 3, z: z + oz + nz * 3 });
  }
}

/** Crosswalks on the city arms of every intersection, lane dashes along every road. @param {any} ctx */
export function buildMarkings(ctx) {
  const { out } = ctx;
  /** @type {Road[]} */ const roads = out.roads;
  for (const i of intersections(roads)) {
    if (!i.ns.highway) for (const s of [-1, 1]) out.crosswalks.push({ x: i.x, z: i.z + s * (i.ew.width / 2 + 2.2), across: 'x', len: i.ns.width - 1 });
    if (!i.ew.highway) for (const s of [-1, 1]) out.crosswalks.push({ x: i.x + s * (i.ns.width / 2 + 2.2), z: i.z, across: 'z', len: i.ew.width - 1 });
  }
  for (const r of roads) {
    const cross = crossingsOf(r, roads);
    for (let t = r.min + 4; t < r.max - 4; t += 6) {
      const tt = t + 1.5;
      if (cross.some((c) => Math.abs(tt - c.at) < c.half + 4.6)) continue;
      for (const o of r.dashes) { const p = at(r, tt, o); out.dashes.push({ ...p, alongX: r.axis === 'x' }); }
    }
  }
}
