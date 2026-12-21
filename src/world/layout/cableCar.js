// @ts-check
/**
 * The Hermon cable car (רכבל), pure layout, no random stream: a two-cabin aerial tramway from a lower station beside the
 * ski lodge (~44 m) up the steep face to a summit station by the 285 m peak (layout/elevation.js), with a viewing deck.
 * Pylons stand on the ground along the line; their heights are solved so a hanging cabin keeps `clearance` above the
 * slope everywhere between them (the mountain is convex: a straight cable from bottom to top would cut into it).
 * The cable is stored as a dense polyline per track (`tracks[0]` and `[1]`, side by side), for drawing and riding.
 */
export const CABLE_CAR = {
  lower: { minX: 372, maxX: 386, minZ: -1252, maxZ: -1240, h: 7.5 },
  upper: { minX: 586, maxX: 598, minZ: -1299, maxZ: -1289, h: 7 },
  /** The plaza around each station (keeps the countryside's boulders away; you walk on it). */
  apron: 4,
  /** The summit's viewing deck east of the upper station, with a railing on its far sides. */
  deck: { minX: 599, maxX: 613, minZ: -1309, maxZ: -1293 },
  /** Where you get on (F within `reach`) and where you step off, per station. */
  board: { lower: { x: 369, z: -1246 }, upper: { x: 603, z: -1297 } },
  reach: 4.5,
  /** A docked cabin's floor is `dockFloor` above the ground at the station face; it hangs `hang` below the cable; the roof clears the cable by `roofOver`. */
  dockFloor: 1.2, hang: 3.2, roofOver: 1.6, aboveUphill: 3.5, cabin: { w: 2.6, h: 2.5, d: 3.2 },
  /** Half the gap between the two tracks. */
  track: 2.6,
  pylons: 7, minPylon: 10, clearance: 4, dock: 14, sag: 0.012, step: 2,
};

const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Lay out the cable car. @param {any} ctx map build context @param {(x:number, z:number) => number} T terrain height
 */
export function buildCableCar(ctx, T) {
  const { out } = ctx, C = CABLE_CAR;
  const base = (r) => Math.min(T(r.minX, r.minZ), T(r.maxX, r.minZ), T(r.minX, r.maxZ), T(r.maxX, r.maxZ));
  // Anchors: the middle of each station's face toward the other one, high enough that a docked cabin's floor sits
  // `dockFloor` above the ground there. Each station stands from its lowest corner (on a slope) up past its anchor.
  const anchor = (x, z) => ({ x, z, y: T(x, z) + C.dockFloor + C.cabin.h + C.hang });
  const A = anchor(C.lower.maxX, (C.lower.minZ + C.lower.maxZ) / 2), B = anchor(C.upper.minX, (C.upper.minZ + C.upper.maxZ) / 2);
  const top = (r) => Math.max(T(r.minX, r.minZ), T(r.maxX, r.minZ), T(r.minX, r.maxZ), T(r.maxX, r.maxZ));
  // Tall enough for the cable to enter under the roof, and to stand `aboveUphill` clear of the slope's high side.
  const station = (r, an) => { const b = base(r); return { ...r, base: b, h: Math.max(r.h, an.y - b + C.roofOver, top(r) - b + C.aboveUphill) }; };
  const lo = station(C.lower, A), up = station(C.upper, B);
  const dx = B.x - A.x, dz = B.z - A.z, span = Math.hypot(dx, dz), ux = dx / span, uz = dz / span;
  // Supports: the two anchors and the pylons between them (evenly spaced along the ground line).
  const sup = [{ ...A, fixed: true }];
  for (let k = 1; k <= C.pylons; k++) {
    const t = k / (C.pylons + 1), x = A.x + dx * t, z = A.z + dz * t, g = T(x, z);
    sup.push({ x, z, y: g + C.minPylon, ground: g, fixed: false });
  }
  sup.push({ ...B, fixed: true });
  // The cabins hang on two tracks either side of the line: solve against the higher ground under either of them.
  const px = -uz, pz = ux; // perpendicular (left of the line, looking up it)
  const under = (x, z) => Math.max(T(x + px * C.track, z + pz * C.track), T(x - px * C.track, z - pz * C.track), T(x, z));
  solvePylons(sup, C, under);
  // The cable curve (with sag) as a dense polyline, then the two tracks side by side.
  const center = [];
  for (let i = 0; i < sup.length - 1; i++) {
    const a = sup[i], b = sup[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(2, Math.ceil(len / C.step));
    for (let j = i === 0 ? 0 : 1; j <= n; j++) {
      const t = j / n;
      center.push({ x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), y: lerp(a.y, b.y, t) - C.sag * len * 4 * t * (1 - t) });
    }
  }
  const tracks = [-1, 1].map((s) => center.map((p) => ({ x: p.x + px * C.track * s, y: p.y, z: p.z + pz * C.track * s })));
  // Solid: the stations, the pylons' feet, the deck's railing; walkable plazas around the stations and the deck.
  const solid = (minX, maxX, minZ, maxZ, top, tag) => out.colliders.push({ minX, maxX, minZ, maxZ, height: top, tag, abs: true });
  for (const s of [lo, up]) {
    solid(s.minX, s.maxX, s.minZ, s.maxZ, s.base + s.h, 'cableStation');
    out.pads.push({ minX: s.minX - C.apron, maxX: s.maxX + C.apron, minZ: s.minZ - C.apron, maxZ: s.maxZ + C.apron, y: 0.05, surface: 'plaza' });
  }
  const D = C.deck;
  out.pads.push({ ...D, y: 0.05, surface: 'plaza' });
  for (const [a, b, c, d] of [[D.maxX - 0.2, D.maxX, D.minZ, D.maxZ], [D.minX, D.maxX, D.minZ, D.minZ + 0.2], [D.minX, D.maxX, D.maxZ - 0.2, D.maxZ]]) {
    solid(a, b, c, d, Math.max(T(a, c), T(b, d)) + 1.1, 'railing');
  }
  const pylons = sup.slice(1, -1).map((p) => ({ x: p.x, z: p.z, ground: p.ground, top: p.y, h: p.y - p.ground }));
  for (const p of pylons) solid(p.x - 0.9, p.x + 0.9, p.z - 0.9, p.z + 0.9, p.top, 'pylon');
  const heading = Math.atan2(uz, ux);
  out.cableCar = { lower: lo, upper: up, anchors: [A, B], pylons, tracks, heading, board: C.board, reach: C.reach, deck: D, hang: C.hang, cabin: C.cabin };
  out.areas.unshift(
    { key: 'cableCarBase', minX: lo.minX - C.apron - 4, maxX: lo.maxX + C.apron, minZ: lo.minZ - C.apron, maxZ: lo.maxZ + C.apron },
    { key: 'cableCarTop', minX: up.minX - C.apron, maxX: D.maxX, minZ: Math.min(up.minZ, D.minZ) - C.apron, maxZ: Math.max(up.maxZ, D.maxZ) + C.apron },
  );
}

/**
 * Raise pylons until a hanging cabin clears the ground by `clearance` along every span (less near the stations,
 * where it comes down to dock). @param {any[]} sup @param {typeof CABLE_CAR} C @param {(x:number, z:number) => number} T
 */
function solvePylons(sup, C, T) {
  const total = Math.hypot(sup[sup.length - 1].x - sup[0].x, sup[sup.length - 1].z - sup[0].z);
  for (let iter = 0; iter < 40; iter++) {
    let worst = 0;
    for (let i = 0; i < sup.length - 1; i++) {
      const a = sup[i], b = sup[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(len);
      // Raising an end by r lifts the cable at t by r·(1−t) (end a) or r·t (end b): raise only what the worst point needs.
      let ra = 0, rb = 0, need = 0;
      for (let j = 1; j < n; j++) {
        const t = j / n, x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t);
        const fromEnd = Math.min(Math.hypot(x - sup[0].x, z - sup[0].z), total - Math.hypot(x - sup[0].x, z - sup[0].z));
        const clear = C.clearance * Math.min(1, fromEnd / C.dock);
        const cable = lerp(a.y, b.y, t) - C.sag * len * 4 * t * (1 - t);
        const d = T(x, z) + clear + C.hang + C.cabin.h - cable;
        if (d <= 0) continue;
        need = Math.max(need, d);
        if (a.fixed) rb = Math.max(rb, d / t);
        else if (b.fixed) ra = Math.max(ra, d / (1 - t));
        else { ra = Math.max(ra, d); rb = Math.max(rb, d); }
      }
      if (need > 0.01) { a.y += ra; b.y += rb; worst = Math.max(worst, need); }
    }
    if (worst < 0.01) break;
  }
}

/** A point along a track's polyline: `u` 0 = lower station … 1 = summit. @param {{x:number, y:number, z:number}[]} pts */
export function trackPoint(pts, u, out = { x: 0, y: 0, z: 0, angle: 0 }) {
  const lens = trackLengths(pts), L = lens[lens.length - 1], s = Math.min(1, Math.max(0, u)) * L;
  let i = 1;
  while (i < lens.length - 1 && lens[i] < s) i++;
  const a = pts[i - 1], b = pts[i], f = (s - lens[i - 1]) / Math.max(1e-6, lens[i] - lens[i - 1]);
  out.x = lerp(a.x, b.x, f); out.y = lerp(a.y, b.y, f); out.z = lerp(a.z, b.z, f);
  out.angle = Math.atan2(b.z - a.z, b.x - a.x);
  return out;
}

const LENS = new WeakMap();
/** Cumulative 3D lengths along a polyline (cached). @param {{x:number, y:number, z:number}[]} pts @returns {number[]} */
export function trackLengths(pts) {
  let l = LENS.get(pts);
  if (l) return l;
  l = [0];
  for (let i = 1; i < pts.length; i++) l.push(l[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z));
  LENS.set(pts, l);
  return l;
}
