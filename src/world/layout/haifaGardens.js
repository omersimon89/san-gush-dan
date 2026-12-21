// @ts-check
import { clearArea } from './regionKit.js';

/**
 * Haifa's Bahá'í Gardens (pure data + layout): thirteen terraces up the Carmel's west slope above the port, on the axis
 * of Hanamal Street (z −850), with a straight central stair, symmetrical lawns and flower beds, cypresses along the
 * flanks, and the golden-domed shrine on the wide middle terrace. The steps are the terrain itself (a `terraces` part of
 * the Carmel ridge, world/terrain.js), so they're flat and walkable; the retaining walls are solid. No random stream.
 */
export const GARDENS = {
  rect: { minX: -132, maxX: -44, minZ: -878, maxZ: -822 },
  axisZ: -850,
  /**
   * The terrain part. Edges sit on the Carmel mesh's 2 m grid, so every riser falls on a grid line.
   * Six terraces below (6 m), the shrine's terrace (16 m, `whole`: no stair through it), six above.
   */
  terraces: {
    kind: /** @type {'terraces'} */ ('terraces'), minX: -132, maxX: -44, minZ: -878, maxZ: -822,
    edges: [-132, -126, -120, -114, -108, -102, -96, -80, -74, -68, -62, -56, -50, -44], whole: 6, stair: /** @type {[number, number]} */ ([-854, -846]),
  },
  /** The retaining wall's depth on the low side of each riser (it covers the mesh cell that slopes across it). */
  riser: 2,
  /** The shrine: a square arcaded base, a drum and a golden dome (meters). */
  shrine: { x: -88, z: -850, base: 11, baseH: 6.5, drumR: 3.6, drumH: 4.6, domeR: 3.4 },
  /** Cypresses every few meters along both flanks, and two palms at the gate. */
  cypressEvery: 6,
  gate: { x: -134, posts: [-858, -842] },
};

/** Build the gardens (after the Carmel's pines, so it can clear its own ground). @param {any} ctx @param {(x:number, z:number) => number} T */
export function buildGardens(ctx, T) {
  const { out } = ctx, G = GARDENS, R = G.rect, P = G.terraces, E = P.edges;
  clearArea(out, { minX: R.minX - 4, maxX: R.maxX + 2, minZ: R.minZ - 4, maxZ: R.maxZ + 4 });
  out.boarSpawns = out.boarSpawns.filter((b) => !(b.x > R.minX - 4 && b.x < R.maxX + 2 && b.z > R.minZ - 4 && b.z < R.maxZ + 4));
  // Each step's level (the terrain part decides it; read it back so the drawing matches the ground exactly).
  const levels = E.slice(0, -1).map((e, k) => T((e + E[k + 1]) / 2, R.minZ + 3));
  const solid = (minX, maxX, minZ, maxZ, top, tag) => out.colliders.push({ minX, maxX, minZ, maxZ, height: top, tag, abs: true });
  // Retaining walls with a low parapet: solid, except where the stair runs (the stair is the way up).
  for (let k = 1; k < E.length - 1; k++) {
    const x1 = E[k], x0 = x1 - G.riser, top = levels[k] + 0.75;
    solid(x0, x1, R.minZ, P.stair[0], top, 'wall');
    solid(x0, x1, P.stair[1], R.maxZ, top, 'wall');
  }
  const S = G.shrine, sh = S.base / 2, ground = levels[P.whole];
  solid(S.x - sh, S.x + sh, S.z - sh, S.z + sh, ground + S.baseH + S.drumH + S.domeR, 'shrine');
  const cypresses = [];
  for (let x = R.minX + 3; x < R.maxX - 1; x += G.cypressEvery) for (const z of [R.minZ + 1.2, R.maxZ - 1.2]) {
    if (E.some((e) => x > e - G.riser - 0.6 && x < e + 0.6)) continue; // not on a retaining wall
    cypresses.push({ x, z, y: T(x, z) });
    solid(x - 0.35, x + 0.35, z - 0.35, z + 0.35, T(x, z) + 7, 'tree');
  }
  for (const z of G.gate.posts) out.props.palms.push({ x: G.gate.x - 1, z: z + Math.sign(z - G.axisZ) * 3 });
  for (const z of G.gate.posts) solid(G.gate.x - 0.5, G.gate.x + 0.5, z - 0.5, z + 0.5, T(G.gate.x, z) + 3.2, 'gatepost');
  out.haifaGardens = { rect: R, axisZ: G.axisZ, edges: E, levels, stair: P.stair, whole: P.whole, riser: G.riser, shrine: { ...S, y: ground }, cypresses, gate: G.gate };
  out.areas.unshift({ key: 'bahaiShrine', minX: S.x - sh - 2, maxX: S.x + sh + 2, minZ: S.z - sh - 2, maxZ: S.z + sh + 2 }, { key: 'bahaiGardens', ...R });
}
