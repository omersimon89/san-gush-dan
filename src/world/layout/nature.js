// @ts-check
import { BACKGROUND } from '../regions.js';
import { mulberry32 } from '../../core/Random.js';

/**
 * No bare ground (pure data, its own random stream, built last): the open land between the towns and the roads gets
 * - small rolling mounds as terrain shapes (meadow hills in the green north and center, dunes and rocky desert hills
 *   in the Negev), merged into a few meshes by render/TerrainMesh.js;
 * - natural props by biome (drawn instanced by render/natureModels.js): Mediterranean trees in clusters, bushes,
 *   prickly pear (sabra) patches, boulders and olive groves up north; pines in the Upper Galilee and on the Hermon's foot;
 *   desert scrub, rocks, cacti and acacias in the south; eucalyptus at Hadera and citrus rows at Rehovot.
 * An occupancy grid keeps everything off roads, pads, buildings, colliders, water, landmark areas, spawns and the airside.
 */
export const NATURE = {
  cell: 4, seed: 6000,
  keep: { road: 8, pad: 3, collider: 2.5, building: 4, water: 5, area: 3, spawn: 12, sinkhole: 6 },
  /** Whole zones left alone (busy places, the airport, Petah Tikva): x0, x1, z0, z1. */
  skip: [[-130, 330, -130, 250], [140, 650, -440, -180], [100, 380, 470, 690]],
  mounds: { step: 46, jitter: 15, chance: 0.75, r: [13, 28], h: { meadow: [1.3, 3.4], dune: [1.8, 4.4], desertHill: [1.5, 3.8] }, clear: 5 },
  props: { step: 6, jitter: 2.6 },
  groves: { olive: 7, oliveSize: [44, 64], rowStep: 6, citrusStep: 4.5, eucalyptusStep: 6.5 },
};

const NATURAL = new Set(['sand', 'salt', 'field', 'snow']);

/** @param {any} ctx @param {(x:number, z:number) => number} T */
export function buildNature(ctx, T) {
  const { out } = ctx, N = NATURE, B = out.bounds;
  const rng = mulberry32((ctx.seed ?? 38) + N.seed), R = (a, b) => a + (b - a) * rng();
  const W = Math.ceil((B.maxX - B.minX) / N.cell), H = Math.ceil((B.maxZ - B.minZ) / N.cell);
  const grid = new Uint8Array(W * H); // 1 = keep clear
  const mark = (r, m) => {
    const i0 = Math.max(0, Math.floor((r.minX - m - B.minX) / N.cell)), i1 = Math.min(W - 1, Math.floor((r.maxX + m - B.minX) / N.cell));
    const j0 = Math.max(0, Math.floor((r.minZ - m - B.minZ) / N.cell)), j1 = Math.min(H - 1, Math.floor((r.maxZ + m - B.minZ) / N.cell));
    for (let j = j0; j <= j1; j++) grid.fill(1, j * W + i0, j * W + i1 + 1);
  };
  const free = (x, z) => {
    const i = Math.floor((x - B.minX) / N.cell), j = Math.floor((z - B.minZ) / N.cell);
    return i >= 1 && j >= 1 && i < W - 1 && j < H - 1 && !grid[j * W + i];
  };
  const K = N.keep;
  for (const r of out.roads) { const h = r.width / 2; mark(r.axis === 'z' ? { minX: r.c - h, maxX: r.c + h, minZ: r.min, maxZ: r.max } : { minX: r.min, maxX: r.max, minZ: r.c - h, maxZ: r.c + h }, K.road); }
  for (const p of out.pads) if (!NATURAL.has(p.surface) || p.slope || p.y > 0.05) mark(p, K.pad);
  for (const c of out.colliders) mark(c, K.collider);
  for (const b of out.buildings) mark(b, K.building);
  for (const w of out.water) mark(w, K.water);
  for (const a of out.areas) mark(a, K.area);
  for (const s of [...out.sinkholes, ...out.suddenSinkholes]) mark({ minX: s.x, maxX: s.x, minZ: s.z, maxZ: s.z }, (s.r ?? 4) + K.sinkhole);
  const spawnPts = [...Object.values(out.spawns.crew), ...out.spawns.vehicles, ...(out.extraVehicles ?? [])];
  for (const s of spawnPts) mark({ minX: s.x, maxX: s.x, minZ: s.z, maxZ: s.z }, K.spawn);
  for (const f of out.floodZones) mark(f, 2);
  for (const b of out.bases ?? []) mark(b.rect, 6);
  if (out.petahTikva) mark(out.petahTikva.rect, 10);
  for (const [x0, x1, z0, z1] of N.skip) mark({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 }, 0);
  for (const g of out.groves ?? []) mark(g, 2);
  for (const t of out.terrain) if (t.kind === 'bowl') mark(t, 2); // the crater and the wadis keep their own rocks

  const big = out.terrain.filter((t) => !t.mound);
  const inBig = (x, z, m) => big.some((t) => x > t.minX - m && x < t.maxX + m && z > t.minZ - m && z < t.maxZ + m);
  const biome = (x, z) => {
    if (big.some((t) => t.key === 'jerusalem' && x > t.minX && x < t.maxX && z > t.minZ && z < t.maxZ)) return 'med'; // the Jerusalem hills
    const bg = BACKGROUND.find((b) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ);
    if (!bg) return 'desert';
    if (bg.surface === 'snowy') return 'mountain';
    if (bg.key === 'sharonBeach') return 'beach';
    return bg.surface === 'field' ? 'med' : 'desert';
  };
  const noise = (x, z, s) => vnoise(x / s, z / s);

  // 1. Mounds.
  const M = N.mounds, mounds = [];
  for (let z = B.minZ + M.step / 2; z < B.maxZ; z += M.step) for (let x = B.minX + M.step / 2; x < B.maxX; x += M.step) {
    if (rng() > M.chance) continue;
    const cx = x + R(-M.jitter, M.jitter), cz = z + R(-M.jitter, M.jitter), bio = biome(cx, cz);
    if (bio === 'mountain') continue;
    const paint = bio === 'med' ? 'meadow' : bio === 'beach' || (cx < 120 && cz > 470) ? 'dune' : 'desertHill';
    const r = R(M.r[0], M.r[1]) * (bio === 'beach' ? 0.6 : 1), h = R(M.h[paint][0], M.h[paint][1]) * (bio === 'beach' ? 0.55 : 1);
    if (cx - r < B.minX + 4 || cx + r > B.maxX - 4 || cz - r < B.minZ + 4 || cz + r > B.maxZ - 4 || inBig(cx, cz, r)) continue;
    if (!discFree(free, cx, cz, r + M.clear, N.cell)) continue;
    const m = { kind: 'peak', h, x: cx, z: cz, r, pow: paint === 'dune' ? 1.25 : 1.05, minX: cx - r, maxX: cx + r, minZ: cz - r, maxZ: cz + r, paint, mound: true };
    out.terrain.push(m); mounds.push(m);
  }

  // 2. Groves: olive groves on open green land, plus the towns' own (Hadera's eucalyptus, Rehovot's citrus).
  const nat = { tree: [], pine: [], olive: [], eucalyptus: [], citrus: [], bush: [], sabra: [], scrub: [], cactus: [], acacia: [], boulder: [] };
  const solid = (x, z, hw, h, tag) => out.colliders.push({ minX: x - hw, maxX: x + hw, minZ: z - hw, maxZ: z + hw, height: T(x, z) + h, tag, abs: true });
  const G = N.groves, groves = [...(out.groves ?? [])];
  const onRoad = (x, z) => out.roads.some((r) => {
    const h = r.width / 2 + N.keep.road, a = r.axis === 'z' ? z : x, c = r.axis === 'z' ? x : z;
    return Math.abs(c - r.c) < h && a > r.min - h && a < r.max + h;
  });
  for (let tries = 0; tries < 400 && groves.filter((g) => g.kind === 'olive').length < G.olive; tries++) {
    const x = R(B.minX + 40, B.maxX - 40), z = R(-1250, 460), w = R(G.oliveSize[0], G.oliveSize[1]), d = R(G.oliveSize[0], G.oliveSize[1]) * 0.7;
    const g = { kind: 'olive', minX: x, maxX: x + w, minZ: z, maxZ: z + d };
    if (biome(x, z) !== 'med' || inBig(x + w / 2, z + d / 2, 10) || !rectFree(free, g, N.cell)) continue;
    groves.push(g); mark(g, 3);
  }
  for (const g of groves) {
    const step = g.kind === 'citrus' ? G.citrusStep : g.kind === 'eucalyptus' ? G.eucalyptusStep : G.rowStep;
    for (let z = g.minZ + step / 2; z < g.maxZ; z += step) for (let x = g.minX + step / 2; x < g.maxX; x += step) {
      const jx = g.kind === 'eucalyptus' ? R(-2, 2) : 0, jz = g.kind === 'eucalyptus' ? R(-2, 2) : 0;
      const tree = { x: x + jx, z: z + jz, s: R(0.85, 1.15), angle: rng() * 6.28, tint: R(0.85, 1.1) };
      if (onRoad(tree.x, tree.z)) continue; // a road through the grove (Route 70 through Hadera's eucalyptus)
      nat[g.kind].push(tree);
      solid(x + jx, z + jz, 0.3, g.kind === 'eucalyptus' ? 12 : 3, 'tree');
    }
  }
  out.areas.push(...groves.filter((g) => g.kind === 'olive').map((g) => ({ key: 'oliveGrove', ...g })));

  // 3. Scatter by biome.
  const P = N.props;
  for (let z = B.minZ + P.step / 2; z < B.maxZ; z += P.step) for (let x = B.minX + P.step / 2; x < B.maxX; x += P.step) {
    const px = x + R(-P.jitter, P.jitter), pz = z + R(-P.jitter, P.jitter);
    if (!free(px, pz)) continue;
    const bio = biome(px, pz), n = noise(px, pz, 55), r = rng(), s = R(0.75, 1.3), angle = rng() * 6.28, tint = R(0.82, 1.12);
    const put = (k, hw, h, tag) => { nat[k].push({ x: px, z: pz, s, angle, tint }); if (hw) solid(px, pz, hw * s, h * s, tag); };
    if (bio === 'med') {
      const forest = n > 0.62, north = pz < -1000;
      if (forest && r < 0.5) put(north ? 'pine' : 'tree', 0.3, 4, 'tree');
      else if (forest && r < 0.75) put('bush');
      else if (r < 0.09) put('bush');
      else if (r < 0.11) put('sabra', 0.7, 1.4, 'cactus');
      else if (r < 0.125) { if (s > 1.05) put('boulder', 0.7, 1.1, 'rock'); else put('boulder'); }
      else if (r < 0.15) put(north ? 'pine' : 'tree', 0.3, 4, 'tree');
    } else if (bio === 'desert') {
      const rocky = noise(px, pz, 80) > 0.6;
      if (r < 0.1) put('scrub');
      else if (r < (rocky ? 0.17 : 0.125)) { if (s > 1.05) put('boulder', 0.7, 1.1, 'rock'); else put('boulder'); }
      else if (r < (rocky ? 0.18 : 0.135)) put('cactus', 0.4, 2, 'cactus');
      else if (r < (rocky ? 0.19 : 0.145)) put('acacia', 0.3, 4, 'tree');
    } else if (bio === 'beach') {
      if (r < 0.05) put('scrub'); else if (r < 0.065) put('bush');
    } else if (T(px, pz) < 10) {
      if (r < 0.06) put('pine', 0.3, 5, 'tree'); else if (r < 0.08) put('boulder', 0.7, 1.1, 'rock');
    } else if (r < 0.012) put('boulder', 0.7, 1.1, 'rock');
  }
  out.nature = nat;
  out.groves = groves;
}

/** Is every grid cell of a disc free? */
function discFree(free, x, z, r, cell) {
  for (let dz = -r; dz <= r; dz += cell) for (let dx = -r; dx <= r; dx += cell) if (dx * dx + dz * dz <= r * r && !free(x + dx, z + dz)) return false;
  return true;
}
function rectFree(free, g, cell) {
  for (let z = g.minZ; z <= g.maxZ; z += cell) for (let x = g.minX; x <= g.maxX; x += cell) if (!free(x, z)) return false;
  return true;
}

/** Smooth value noise in [0, 1] (pure; matches the painter's). */
function hash(i, j) { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
