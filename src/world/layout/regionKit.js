// @ts-check
import { makeRoad, crossingsOf } from './streets.js';

/**
 * Small pure helpers the region builders share: roads with explicit extents, sidewalks along them,
 * seas, clearing an area of earlier props, cutting a road out of desert pads, and buildings on hills.
 */

const overlaps = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const inRect = (r, x, z) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;

/** The road's asphalt rectangle. */
export function roadRect(r) {
  const h = r.width / 2;
  return r.axis === 'z' ? { minX: r.c - h, maxX: r.c + h, minZ: r.min, maxZ: r.max } : { minX: r.min, maxX: r.max, minZ: r.c - h, maxZ: r.c + h };
}

/** Add a road. spec: {key, x|z, min, max, width?, lane?, highway?, dashes?, noClose?} @param {'x'|'z'} axis */
export function addRoad(ctx, spec, axis) {
  const r = /** @type {any} */ (makeRoad(spec, axis, ctx.L));
  if (spec.noClose) r.noClose = true;
  ctx.out.roads.push(r);
  return r;
}

/** Sidewalk pads (with curbs) on both sides of a road, stopping at the roads that cross it. */
export function addSidewalks(ctx, r, width = ctx.L.sidewalk) {
  const { out, L } = ctx;
  const cuts = crossingsOf(r, out.roads).map((c) => [c.at - c.half, c.at + c.half]).sort((a, b) => a[0] - b[0]);
  const spans = [];
  let a = r.min;
  for (const [c0, c1] of cuts) { if (c0 - a > 2) spans.push([a, c0]); a = Math.max(a, c1); }
  if (r.max - a > 2) spans.push([a, r.max]);
  const hw = r.width / 2;
  for (const side of [-1, 1]) {
    const near = r.c + side * hw, far = near + side * width;
    for (const [t0, t1] of spans) {
      const pad = r.axis === 'z'
        ? { minX: Math.min(near, far), maxX: Math.max(near, far), minZ: t0, maxZ: t1 }
        : { minX: t0, maxX: t1, minZ: Math.min(near, far), maxZ: Math.max(near, far) };
      out.pads.push({ ...pad, y: L.curbH, surface: 'sidewalk' });
      out.curbs.push(r.axis === 'z' ? { x1: near, z1: t0, x2: near, z2: t1, red: L.redCurb } : { x1: t0, z1: near, x2: t1, z2: near, red: L.redCurb });
    }
  }
}

/**
 * A sea: a sunken seabed (override pad), the water body, and how far it is drawn past the map edge.
 * @param {{key:string, minX:number, maxX:number, minZ:number, maxZ:number}} rect @param {any} view drawn rectangle
 */
export function addSea(ctx, rect, view, opts = {}) {
  const { out } = ctx;
  const bedY = opts.bedY ?? -2.5;
  out.pads.push({ ...rect, key: undefined, y: bedY, surface: opts.bed ?? 'seabed', override: true });
  out.water.push({ ...rect, level: opts.level ?? -0.15, salty: !!opts.salty, look: opts.look ?? 'sea', view, bedY });
}

/** Remove earlier props, buildings, colliders and hazards inside a rectangle (to make room for a landmark). */
export function clearArea(out, rect, keepTags = ['barrier']) {
  const keepPoint = (it) => !inRect(rect, it.x, it.z);
  out.buildings = out.buildings.filter((b) => !overlaps(b, rect));
  out.colliders = out.colliders.filter((c) => keepTags.includes(c.tag) || !overlaps(c, rect));
  for (const k of Object.keys(out.props)) out.props[k] = out.props[k].filter(keepPoint);
  out.sinkholes = out.sinkholes.filter((s) => !overlaps({ minX: s.x - s.r, maxX: s.x + s.r, minZ: s.z - s.r, maxZ: s.z + s.r }, rect));
}

/** Cut a rectangle (a road) out of every pad of the given surfaces. */
export function cutPads(out, rect, surfaces) {
  const next = [];
  for (const p of out.pads) {
    if (!surfaces.includes(p.surface) || p.override || !overlaps(p, rect)) { next.push(p); continue; }
    const parts = [
      { minX: p.minX, maxX: p.maxX, minZ: p.minZ, maxZ: Math.max(p.minZ, rect.minZ) },
      { minX: p.minX, maxX: p.maxX, minZ: Math.min(p.maxZ, rect.maxZ), maxZ: p.maxZ },
      { minX: p.minX, maxX: Math.max(p.minX, rect.minX), minZ: Math.max(p.minZ, rect.minZ), maxZ: Math.min(p.maxZ, rect.maxZ) },
      { minX: Math.min(p.maxX, rect.maxX), maxX: p.maxX, minZ: Math.max(p.minZ, rect.minZ), maxZ: Math.min(p.maxZ, rect.maxZ) },
    ];
    for (const q of parts) if (q.maxX - q.minX > 0.01 && q.maxZ - q.minZ > 0.01) next.push({ ...p, ...q });
  }
  out.pads = next;
}

/** Lowest and highest terrain under a rectangle (corners + center). @param {(x:number, z:number) => number} T */
export function terrainRange(T, r) {
  const hs = [[r.minX, r.minZ], [r.maxX, r.minZ], [r.minX, r.maxZ], [r.maxX, r.maxZ], [(r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2]].map(([x, z]) => T(x, z));
  return { lo: Math.min(...hs), hi: Math.max(...hs) };
}

/**
 * A building standing on the terrain: its base sinks to the lowest corner, its collider top is absolute.
 * @param {any} ctx @param {any} b {minX..maxZ, floors, color} @param {(x:number, z:number) => number} T
 */
export function addBuilding(ctx, b, T, facing = '+x') {
  const { out, L } = ctx;
  const { lo, hi } = terrainRange(T, b);
  const h = b.floors * L.floorH + (hi - lo) + L.curbH;
  const top = lo + h;
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  const roof = b.noRoof ? [] : [{ type: 'solar', x: cx - 1.2, y: top, z: cz }, { type: 'ac', x: cx + 1.5, y: top, z: cz + 1 }];
  out.buildings.push({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, base: lo, h, floors: b.floors, color: b.color, facing, balconies: !!b.balconies, roof });
  out.colliders.push({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, height: top, tag: 'building', abs: true });
}

/**
 * A row of town buildings along one side of a road (behind its sidewalk), on a paved strip, skipping the cross streets.
 * side: −1 = the −x / −z side. opts: {from, to, depth, lot, gap, floors:[a, b], balconies, every?:(x, z) => boolean}
 * @param {any} ctx @param {any} r road @param {number} side @param {any} o @param {(x:number, z:number) => number} T
 */
export function townRow(ctx, r, side, o, T) {
  const { out, L, rng, RI } = ctx;
  const hw = r.width / 2, front = r.c + side * (hw + L.sidewalk + 0.6), back = front + side * o.depth;
  const cross = crossingsOf(r, out.roads);
  const placed = [];
  for (let t = o.from; t + o.lot <= o.to; t += o.lot + o.gap) {
    if (cross.some((c) => c.road !== r && t + o.lot > c.at - c.half - 4 && t < c.at + c.half + 4)) continue;
    const lo = Math.min(front, back), hi = Math.max(front, back);
    const b = r.axis === 'x' ? { minX: t, maxX: t + o.lot, minZ: lo, maxZ: hi } : { minX: lo, maxX: hi, minZ: t, maxZ: t + o.lot };
    if (o.skip?.(b)) continue;
    out.pads.push({ ...b, minX: b.minX - 0.6, maxX: b.maxX + 0.6, minZ: b.minZ - 0.6, maxZ: b.maxZ + 0.6, y: L.curbH, surface: 'sidewalk' });
    const facing = r.axis === 'x' ? (side < 0 ? '+z' : '-z') : (side < 0 ? '+x' : '-x');
    addBuilding(ctx, { ...b, floors: RI(o.floors[0], o.floors[1]), color: Math.floor(rng() * L.buildingColors), balconies: rng() < (o.balconies ?? 0.5) }, T, facing);
    placed.push(b);
  }
  return placed;
}

/** After everything is placed: make collider tops absolute on hills (lamps, trees, signs…). */
export function liftColliders(out, T) {
  for (const c of out.colliders) {
    if (c.abs) continue;
    const { hi } = terrainRange(T, c);
    if (hi > 0.01) { c.height += hi; c.abs = true; }
  }
}
