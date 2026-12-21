// @ts-check
/**
 * Hills as pure functions of (x, z): Mount Carmel above Haifa (a ridge) and Mount Hermon (a peak).
 * Ground height everywhere = pads (sidewalks, pits) + terrain. Pure: no three.js.
 */

/** @typedef {{kind:'ridge', h:number, minX:number, maxX:number, minZ:number, maxZ:number, x:number[], z:number[]}} Ridge
 *  x / z: [rise start, rise end, fall start, fall end] along that axis. */
/** @typedef {{kind:'peak', h:number, x:number, z:number, r:number, pow:number, minX:number, maxX:number, minZ:number, maxZ:number}} Peak */
/** @typedef {{kind:'bowl', depth:number, x:number, z:number, rx:number, rz:number, floor:number, lip:number,
 *   minX:number, maxX:number, minZ:number, maxZ:number}} Bowl
 *  An erosion crater (Makhtesh Ramon): an elliptic pit, flat floor inside `floor` (0..1 of the radius), walls out to 1,
 *  and a raised lip `lip` m high just outside the edge. The only shape that goes below 0. */
/** @typedef {{kind:'terraces', minX:number, maxX:number, minZ:number, maxZ:number, edges:number[], stair:[number, number], whole?:number, levels?:number[]}} Terraces
 *  Flat steps up a slope that rises toward +x (the Bahá'í Gardens): step k spans edges[k]..edges[k+1] at the parent's
 *  height at its uphill edge (so it only ever fills); the central stair band (z in `stair`) is a straight flight instead. */
/** @typedef {(Ridge | Peak | Bowl) & {parts?:(Ridge | Peak | Terraces)[], grades?:any[], rz?:number, cell?:number, paint?:string, key?:string}} TerrainShape
 *  `parts`: more peaks / ridges / terraces inside the same rectangle, so one mountain stays one mesh (no overlapping surfaces).
 *  A peak's `rz` makes it elliptic (r across x, rz across z). */

/** The bowl's rectangle around its ellipse (lip included). */
export const bowlRect = (b) => ({ minX: b.x - b.rx * 1.2, maxX: b.x + b.rx * 1.2, minZ: b.z - b.rz * 1.2, maxZ: b.z + b.rz * 1.2 });

/** Smoothstep from 0 (at a) to 1 (at b). */
export const smoothstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Rises over [r0, r1], stays up, falls over [f0, f1]. */
const plateau = (v, [r0, r1, f0, f1]) => smoothstep(r0, r1, v) * (1 - smoothstep(f0, f1, v));

/**
 * Shapes bucketed into a coarse grid, so the hundreds of small mounds (layout/nature.js) don't slow every ground lookup.
 * Rebuilt whenever the list grows (the layout pushes shapes while it's being built).
 */
const INDEX = new WeakMap(), CELL = 100;
function candidates(shapes, x, z) {
  if (shapes.length < 12) return shapes;
  let ix = INDEX.get(shapes);
  if (!ix || ix.n !== shapes.length) {
    ix = { n: shapes.length, grid: new Map() };
    for (const s of shapes) {
      for (let i = Math.floor(s.minX / CELL); i <= Math.floor(s.maxX / CELL); i++) for (let j = Math.floor(s.minZ / CELL); j <= Math.floor(s.maxZ / CELL); j++) {
        const k = i * 100003 + j;
        if (!ix.grid.has(k)) ix.grid.set(k, []);
        ix.grid.get(k).push(s);
      }
    }
    INDEX.set(shapes, ix);
  }
  return ix.grid.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL)) ?? [];
}

/** A ridge's or a peak's own height at (x, z) (0 outside it). */
function hillAt(s, x, z) {
  if (s.kind === 'ridge') return s.h * plateau(x, s.x) * plateau(z, s.z);
  const d = Math.hypot((x - s.x) / s.r, (z - s.z) / (s.rz ?? s.r));
  return d < 1 ? s.h * Math.pow(smoothstep(0, 1, 1 - d), s.pow ?? 1) : 0;
}

/**
 * A terraces part: the step's level (0 outside it). On the stair band the ground is a straight flight instead:
 * from the bottom edge up to the `whole` step (kept full width: the shrine's terrace), and from it on to the top.
 */
function terraceAt(t, parent, x, z) {
  const E = t.edges, n = E.length - 1;
  if (x < E[0] || x >= E[n] || z < t.minZ || z > t.maxZ) return 0;
  const L = (t.levels ??= E.slice(1).map((e) => hillAt(parent, e, (t.minZ + t.maxZ) / 2)));
  let k = 0;
  while (x >= E[k + 1]) k++;
  if (k === t.whole || z <= t.stair[0] || z >= t.stair[1]) return L[k];
  return stairAt(t, parent, x);
}

/** The stair's height along the terraces' axis. */
export function stairAt(t, parent, x) {
  const E = t.edges, n = E.length - 1, L = t.levels ?? [], w = t.whole ?? -1;
  const y0 = hillAt(parent, E[0], (t.minZ + t.maxZ) / 2), lin = (xa, ya, xb, yb) => ya + ((yb - ya) * (x - xa)) / (xb - xa);
  if (w < 0) return lin(E[0], y0, E[n], L[n - 1]);
  return x < E[w] ? lin(E[0], y0, E[w], L[w]) : lin(E[w + 1], L[w], E[n], L[n - 1]);
}

/** Terrain height at (x, z). @param {TerrainShape[]} shapes */
export function terrainHeight(shapes, x, z) {
  let h = 0, dip = 0;
  for (const s of candidates(shapes, x, z)) {
    if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
    if (s.kind === 'bowl') {
      const d = Math.hypot((x - s.x) / s.rx, (z - s.z) / s.rz);
      if (d < 1) dip = Math.min(dip, -s.depth * (1 - smoothstep(s.floor, 1, d)));
      const l = 1 - Math.abs(d - 1.06) / 0.12; // the lip: a low ridge just past the edge
      if (l > 0) h = Math.max(h, s.lip * smoothstep(0, 1, l));
      if (s.parts) for (const p of s.parts) h = Math.max(h, p.kind === 'terraces' ? terraceAt(p, s, x, z) : hillAt(p, x, z));
      continue;
    }
    let hs = hillAt(s, x, z);
    if (s.parts) for (const p of s.parts) hs = Math.max(hs, p.kind === 'terraces' ? terraceAt(p, s, x, z) : hillAt(p, x, z));
    if (s.grades) for (const g of s.grades) hs = gradeAt(g, x, z, hs);
    h = Math.max(h, hs);
  }
  return h + dip;
}

/**
 * A graded road corridor: inside `half` of its center line the ground is the road's own ramp (y0 at `a` → y1 at `b`,
 * held flat past them; the corridor runs `from`..`to`), and it blends back into the hill over `fall` m on each side
 * ([−side, +side]) and past its ends. Cuts into a flank or builds an embankment, so a road can climb a steep face.
 * @param {{axis:'x'|'z', c:number, from:number, to:number, a:number, b:number, y0:number, y1:number, half:number, fall:[number, number]}} g
 */
export function gradeAt(g, x, z, h) {
  const along = g.axis === 'x' ? x : z, across = (g.axis === 'x' ? z : x) - g.c;
  const f = across < 0 ? g.fall[0] : g.fall[1];
  const d = Math.max(0, Math.abs(across) - g.half), e = Math.max(0, g.from - along, along - g.to);
  const dist = Math.hypot(d, e);
  if (dist >= f) return h;
  const t = Math.min(1, Math.max(0, (along - g.a) / (g.b - g.a)));
  const y = g.y0 + (g.y1 - g.y0) * t;
  return h + (y - h) * (1 - smoothstep(0, f, dist));
}

/** The road height a corridor sets at `along` (its ramp). */
export const gradeY = (g, along) => g.y0 + (g.y1 - g.y0) * Math.min(1, Math.max(0, (along - g.a) / (g.b - g.a)));

/** The highest point of a shape (its parts included), sampled on a grid. @param {TerrainShape} s */
export function shapeTop(s, step = 4) {
  let best = { h: 0, x: 0, z: 0 };
  for (let x = s.minX; x <= s.maxX; x += step) for (let z = s.minZ; z <= s.maxZ; z += step) {
    const h = terrainHeight([s], x, z);
    if (h > best.h) best = { h, x, z };
  }
  return best;
}

/** Steepest rise around a point (for tests and tuning): meters per meter. @param {TerrainShape[]} shapes */
export function terrainSlope(shapes, x, z, d = 1) {
  const hx = (terrainHeight(shapes, x + d, z) - terrainHeight(shapes, x - d, z)) / (2 * d);
  const hz = (terrainHeight(shapes, x, z + d) - terrainHeight(shapes, x, z - d)) / (2 * d);
  return Math.hypot(hx, hz);
}
