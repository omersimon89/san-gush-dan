// @ts-check
import { crossingsOf } from './streets.js';

/**
 * District set pieces (pure data): the Azrieli-style triple towers, the Diamond Exchange towers,
 * the Bursa crater (a pit that has been "about to become a tower" since forever),
 * Rothschild's tree-lined median and the Ayalon's concrete median.
 */

/** @typedef {import('./cityBlocks.js').Ctx} Ctx @typedef {import('./cityBlocks.js').Rect} Rect */

const CONFIG = {
  azrieli: { podiumH: 14, round: { r: 12, h: 168 }, tri: { r: 15, h: 156 }, square: { w: 23, h: 142 } },
  diamond: { size: 21, heights: [96, 132, 78, 150] },
  crater: { depth: 4, inset: 6, rampW: 8, rampLen: 22, steps: 16, rim: 0.6 },
  boulevard: { treeStep: 7, kioskEvery: 1 },
};

/** Round, triangular and square towers on a mall podium. @param {Ctx} ctx @param {Rect} inner */
export function buildAzrieli(ctx, inner) {
  const { out, L, solid } = ctx;
  const A = CONFIG.azrieli;
  out.pads.push({ ...inner, y: L.curbH, surface: 'plaza' });
  const pod = { minX: inner.minX + 2, maxX: inner.maxX - 2, minZ: inner.minZ + 3, maxZ: inner.minZ + 3 + 30 };
  out.towers.push({ kind: 'box', style: 'mall', ...pod, y0: 0, h: A.podiumH });
  solid(pod.minX, pod.maxX, pod.minZ, pod.maxZ, A.podiumH, 'mall');
  const cz = (pod.minZ + pod.maxZ) / 2, w = pod.maxX - pod.minX;
  const xs = [pod.minX + w * 0.18, pod.minX + w * 0.5, pod.minX + w * 0.82];
  const y0 = A.podiumH;
  out.towers.push({ kind: 'cyl', style: 'glass', x: xs[0], z: cz, r: A.round.r, y0, h: A.round.h, crown: 'helipad' });
  out.towers.push({ kind: 'tri', style: 'glass', x: xs[1], z: cz, r: A.tri.r, y0, h: A.tri.h, angle: -Math.PI / 2 });
  out.towers.push({ kind: 'box', style: 'glass', minX: xs[2] - A.square.w / 2, maxX: xs[2] + A.square.w / 2, minZ: cz - A.square.w / 2, maxZ: cz + A.square.w / 2, y0, h: A.square.h });
  for (const [x, r, h] of [[xs[0], A.round.r, A.round.h], [xs[1], A.tri.r * 0.8, A.tri.h], [xs[2], A.square.w / 2, A.square.h]]) {
    solid(x - r, x + r, cz - r, cz + r, y0 + h, 'tower'); // for camera / line of sight
  }
  out.helipad = { x: xs[0], z: cz, y: y0 + A.round.h };
  // Fountains of benches and palms on the front plaza.
  for (let k = 0; k < 6; k++) {
    const x = inner.minX + 8 + k * ((inner.maxX - inner.minX - 16) / 5), z = inner.maxZ - 8;
    out.props.palms.push({ x, z, s: 1 });
    solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 7, 'palm');
    out.props.benches.push({ x: x + 3, z, angle: -Math.PI / 2 });
  }
  out.areas.push({ key: 'azrieli', ...inner });
}

/** Four blue-glass towers, one with a diamond on top (subtle). @param {Ctx} ctx @param {Rect} inner */
export function buildDiamondExchange(ctx, inner) {
  const { out, L, solid } = ctx;
  const D = CONFIG.diamond;
  out.pads.push({ ...inner, y: L.curbH, surface: 'plaza' });
  const cx = (inner.minX + inner.maxX) / 2, cz = (inner.minZ + inner.maxZ) / 2, o = 17;
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => {
    const x = cx + sx * o, z = cz + sz * o, h = D.heights[i], s = D.size / 2;
    out.towers.push({ kind: 'box', style: 'blueGlass', minX: x - s, maxX: x + s, minZ: z - s, maxZ: z + s, y0: 0, h, crown: i === 3 ? 'diamond' : null });
    solid(x - s, x + s, z - s, z + s, h, 'tower');
  });
  out.props.palms.push({ x: cx, z: cz, s: 1.2 });
  solid(cx - 0.3, cx + 0.3, cz - 0.3, cz + 0.3, 7, 'palm');
  out.areas.push({ key: 'diamondExchange', ...inner });
}

/**
 * The Bursa crater: a deep fenced pit with a dirt ramp, cones, a "coming soon" billboard.
 * The block's sidewalk pad gets a hole; the pit floor and ramp are override pads (they win over the sidewalk).
 * Low rim walls keep whoever is down there from popping back up anywhere but the ramp.
 * @param {Ctx} ctx @param {Rect} inner @returns {{hole: Rect}}
 */
export function buildBursa(ctx, inner) {
  const { out, solid } = ctx;
  const C = CONFIG.crater, y = -C.depth;
  const pit = { minX: inner.minX + C.inset, maxX: inner.maxX - C.inset, minZ: inner.minZ + C.inset, maxZ: inner.maxZ - C.inset - 8 };
  const cx = (pit.minX + pit.maxX) / 2;
  const ramp = { minX: cx - C.rampW / 2, maxX: cx + C.rampW / 2, top: pit.maxZ, bottom: pit.maxZ - C.rampLen };
  out.pads.push({ ...pit, y, surface: 'dirt', override: true });
  const step = C.rampLen / C.steps;
  for (let k = 0; k < C.steps; k++) {
    const t = (k + 1) / C.steps; // k = 0 is the top step
    out.pads.push({ minX: ramp.minX, maxX: ramp.maxX, minZ: ramp.top - (k + 1) * step, maxZ: ramp.top - k * step, y: 0.15 + (y - 0.15) * t, base: y, surface: 'dirt', override: true });
  }
  // Rim walls (only block things below street level) around the pit and along the ramp sides.
  const r = C.rim, rimH = 0.2;
  solid(pit.minX, pit.maxX, pit.minZ, pit.minZ + r, rimH, 'rim');
  solid(pit.minX, pit.minX + r, pit.minZ, pit.maxZ, rimH, 'rim');
  solid(pit.maxX - r, pit.maxX, pit.minZ, pit.maxZ, rimH, 'rim');
  solid(pit.minX, ramp.minX, pit.maxZ - r, pit.maxZ, rimH, 'rim');
  solid(ramp.maxX, pit.maxX, pit.maxZ - r, pit.maxZ, rimH, 'rim');
  solid(ramp.minX - r, ramp.minX, ramp.bottom, pit.maxZ, rimH, 'rim');
  solid(ramp.maxX, ramp.maxX + r, ramp.bottom, pit.maxZ, rimH, 'rim');
  // The endless fence, with a convenient gap at the ramp.
  const f = { minX: pit.minX - 1.2, maxX: pit.maxX + 1.2, minZ: pit.minZ - 1.2, maxZ: pit.maxZ + 1.2 };
  const fences = [
    { x1: f.minX, z1: f.minZ, x2: f.maxX, z2: f.minZ }, { x1: f.minX, z1: f.minZ, x2: f.minX, z2: f.maxZ },
    { x1: f.maxX, z1: f.minZ, x2: f.maxX, z2: f.maxZ },
    { x1: f.minX, z1: f.maxZ, x2: ramp.minX - 1, z2: f.maxZ }, { x1: ramp.maxX + 1, z1: f.maxZ, x2: f.maxX, z2: f.maxZ },
  ];
  for (const s of fences) solid(Math.min(s.x1, s.x2) - 0.1, Math.max(s.x1, s.x2) + 0.1, Math.min(s.z1, s.z2) - 0.1, Math.max(s.z1, s.z2) + 0.1, 2.4, 'fence');
  for (let x = f.minX + 3; x < f.maxX; x += 6) if (x < ramp.minX - 2 || x > ramp.maxX + 2) out.props.cones.push({ x, z: f.maxZ + 1.2 });
  for (const s of [-1, 1]) out.props.cones.push({ x: cx + s * (C.rampW / 2 + 1.6), z: f.maxZ + 1.4 });
  const billboard = { x: pit.minX + 10, z: f.maxZ + 3.2 };
  solid(billboard.x - 3, billboard.x + 3, billboard.z - 0.2, billboard.z + 0.2, 7, 'billboard');
  out.crater = { pit, floorY: y, ramp, fences, billboard, puddle: { x: cx + 9, z: pit.minZ + 12, r: 5 } };
  out.hideouts.push({ key: 'bursaCrater', ...pit, belowY: -1 });
  out.areas.push({ key: 'bursaCrater', ...f });
  return { hole: pit };
}

/** Tree-lined boulevard median with kiosks between every pair of crossings. @param {Ctx} ctx @param {import('./streets.js').Road} r */
export function buildBoulevardMedian(ctx, r) {
  const { out, L, R, solid } = ctx;
  const hm = r.median / 2;
  for (const seg of segments(r, out.roads, 2)) {
    const pad = { minX: seg.a, maxX: seg.b, minZ: r.c - hm, maxZ: r.c + hm }; // Rothschild runs east–west
    out.pads.push({ ...pad, y: L.curbH, surface: 'grass' });
    out.pads.push({ minX: seg.a, maxX: seg.b, minZ: r.c - 2, maxZ: r.c + 2, y: L.curbH, surface: 'plaza' });
    out.curbs.push({ x1: pad.minX, z1: pad.minZ, x2: pad.maxX, z2: pad.minZ, red: 0 }, { x1: pad.minX, z1: pad.maxZ, x2: pad.maxX, z2: pad.maxZ, red: 0 });
    out.curbs.push({ x1: pad.minX, z1: pad.minZ, x2: pad.minX, z2: pad.maxZ, red: 0 }, { x1: pad.maxX, z1: pad.minZ, x2: pad.maxX, z2: pad.maxZ, red: 0 });
    for (let x = seg.a + 9; x < seg.b - 3; x += CONFIG.boulevard.treeStep) {
      for (const s of [-1, 1]) {
        const z = r.c + s * 3.4;
        out.props.trees.push({ x, z, s: R(1.15, 1.5) });
        solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 4, 'tree');
      }
      if (Math.round(x) % 3 === 0) out.props.benches.push({ x, z: r.c + 2.6, angle: -Math.PI / 2 });
    }
    if (seg.b - seg.a > 30) {
      const kx = seg.a + 4.5, kz = r.c;
      out.kiosks.push({ x: kx, z: kz, angle: Math.PI, y: L.curbH });
      solid(kx - 1.7, kx + 1.7, kz - 1.7, kz + 1.7, 3.2, 'kiosk');
    }
    out.areas.push({ key: 'rothschildBlvd', ...pad });
  }
}

/** Jersey barriers down the middle of a highway (with gaps at crossings) and its lamps. @param {Ctx} ctx @param {import('./streets.js').Road} r */
export function buildHighwayMedian(ctx, r) {
  const { out, solid } = ctx;
  for (const seg of segments(r, out.roads, 3)) {
    const along = r.axis === 'z';
    const b = along ? { minX: r.c - 0.4, maxX: r.c + 0.4, minZ: seg.a, maxZ: seg.b } : { minX: seg.a, maxX: seg.b, minZ: r.c - 0.4, maxZ: r.c + 0.4 };
    solid(b.minX, b.maxX, b.minZ, b.maxZ, 1.0, 'jersey');
    out.jersey.push(b);
  }
}

/** Stretches of a road between crossings (shortened by the crossing half-width + margin). */
function segments(r, roads, margin) {
  const cuts = crossingsOf(r, roads).sort((a, b) => a.at - b.at);
  const out = [];
  let a = r.min;
  for (const c of cuts) {
    const b = c.at - c.half - margin;
    if (b - a > 4) out.push({ a, b });
    a = c.at + c.half + margin;
  }
  if (r.max - a > 4) out.push({ a, b: r.max });
  return out;
}
