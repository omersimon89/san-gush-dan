// @ts-check
import { crossingsOf, intersections } from './streets.js';
import { terrainSlope } from '../terrain.js';
import { lotHash } from '../buildingStyles.js';

/**
 * Road dressing (pure data), added after everything else and WITHOUT the random streams, like the street details:
 * - edge (shoulder) lines along the highways and stop lines before the city crosswalks (paint only);
 * - guardrails along highway stretches on the hills and the crater where the ground falls away or the road climbs
 *   (thin colliders, with gaps wherever something sits beside the road);
 * - talus: boulders and scree at the foot of the steeper slopes (the big ones are solid).
 */
export const ROAD_DRESSING = {
  edge: { inset: 0.45, w: 0.15, gap: 1.5 },
  stop: { w: 0.45, gap: 0.9, inset: 0.3 },
  rail: { step: 2, off: 0.75, drop: 0.8, dropAt: 5, grade: 0.06, slope: 0.12, band: 5, minRun: 10, piece: 4, h: 0.8, thick: 0.24 },
  talus: { step: 6, near: 0.26, up: 7, upSlope: 0.26, rise: 0.12, keep: 0.45, size: [0.35, 1.5], solid: 1.0, clear: 3,
    outcrop: 0.32, outcropKeep: 0.06 },
};

/** Pads that are just ground (sand, grass…): rails and rocks may sit on them. */
const NATURAL = new Set(['sand', 'salt', 'dirt', 'grass', 'field', 'snow', 'ice', 'mud', 'seabed']);
const overlaps = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const inRect = (r, x, z) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
/** Point at distance t along road r, offset o sideways. */
const at = (r, t, o) => (r.axis === 'z' ? { x: r.c + o, z: t } : { x: t, z: r.c + o });
/** Rectangle along road r from t0 to t1, laterally from l0 to l1 (offsets from the center line). */
const band = (r, t0, t1, l0, l1) => {
  const a = Math.min(t0, t1), b = Math.max(t0, t1), lo = r.c + Math.min(l0, l1), hi = r.c + Math.max(l0, l1);
  return r.axis === 'z' ? { minX: lo, maxX: hi, minZ: a, maxZ: b } : { minX: a, maxX: b, minZ: lo, maxZ: hi };
};

/** Spans of road r with the crossings (and its sunken cut) taken out, each end pulled in by `gap`. */
function openSpans(r, roads, gap) {
  const cuts = crossingsOf(r, roads).map((c) => [c.at - c.half - gap, c.at + c.half + gap]);
  for (const [a, b] of r.cut ?? []) cuts.push([a - gap, b + gap]);
  cuts.sort((a, b) => a[0] - b[0]);
  const out = [];
  let a = r.min;
  for (const [c0, c1] of cuts) { if (c0 - a > 2) out.push([a, c0]); a = Math.max(a, c1); }
  if (r.max - a > 2) out.push([a, r.max]);
  return out;
}

/** @param {any} ctx @param {(x:number, z:number) => number} T terrain height */
export function buildRoadDressing(ctx, T) {
  const { out } = ctx;
  const zones = out.terrain ?? [];
  const inHills = (x, z) => zones.some((s) => inRect(s, x, z));
  const flat = (x, z) => Math.abs(T(x, z)) < 0.05;
  out.roadLines = { edges: edgeLines(out), stops: stopLines(out, flat) };
  out.props.guardrails = guardrails(ctx, T, inHills);
  out.props.talus = talus(ctx, T);
}

/** Solid shoulder lines along both edges of every highway. */
function edgeLines(out) {
  const E = ROAD_DRESSING.edge, lines = [];
  for (const r of out.roads) {
    if (!r.highway) continue;
    const o = r.width / 2 - E.inset;
    for (const [a, b] of openSpans(r, out.roads, E.gap)) for (const s of [-1, 1]) lines.push({ axis: r.axis, c: r.c + s * o, a, b, w: E.w });
  }
  return lines;
}

/** A stop line across the approaching half of each city arm, just before its crosswalk (traffic keeps right). */
function stopLines(out, flat) {
  const S = ROAD_DRESSING.stop, lines = [];
  for (const i of intersections(out.roads)) {
    if (!flat(i.x, i.z)) continue;
    const { ns, ew } = i;
    // North–south arm, side s (+1 = south): northbound traffic comes from the south on the east half.
    // Only arms that exist (a road may start at the crossing) and lie on the flat.
    const arm = (r, t, x, z) => t > r.min && t < r.max && flat(x, z);
    if (!ns.highway) for (const s of [-1, 1]) {
      const z = i.z + s * (ew.width / 2 + 2.2 + 1.5 + S.gap), hw = ns.width / 2 - S.inset;
      if (!arm(ns, z, ns.c + s * hw, z)) continue;
      const x0 = ns.c, x1 = ns.c + s * hw;
      lines.push({ x: (x0 + x1) / 2, z, sx: Math.abs(x1 - x0), sz: S.w });
    }
    // East–west arm, side s (+1 = east): westbound traffic comes from the east on the north half.
    if (!ew.highway) for (const s of [-1, 1]) {
      const x = i.x + s * (ns.width / 2 + 2.2 + 1.5 + S.gap), hw = ew.width / 2 - S.inset;
      if (!arm(ew, x, x, ew.c - s * hw)) continue;
      const z0 = ew.c, z1 = ew.c - s * hw;
      lines.push({ x, z: (z0 + z1) / 2, sx: S.w, sz: Math.abs(z1 - z0) });
    }
  }
  return lines;
}

/** Guardrails on the hills: where the shoulder drops away, or the road climbs a slope. */
function guardrails(ctx, T, inHills) {
  const { out } = ctx, G = ROAD_DRESSING.rail, rails = [];
  const hills = (out.terrain ?? []).map((s) => ({ minX: s.minX, maxX: s.maxX, minZ: s.minZ, maxZ: s.maxZ }));
  for (const r of out.roads) {
    if (!r.highway) continue;
    const hw = r.width / 2, near = grow(roadBox(r), G.band + 1);
    if (!hills.some((h) => overlaps(h, near))) continue;
    // Only what sits beside this road can open a gap (keeps the scan cheap).
    const pads = out.pads.filter((p) => !NATURAL.has(p.surface) && overlaps(p, near)), cols = out.colliders.filter((c) => overlaps(c, near));
    const others = out.roads.filter((o) => o !== r).map(roadBox).filter((b) => overlaps(b, near));
    const busy = (q) => pads.some((p) => overlaps(p, q)) || cols.some((c) => overlaps(c, q)) || others.some((b) => overlaps(b, q));
    for (const [s0, s1] of openSpans(r, out.roads, 3)) for (const side of [-1, 1]) {
      const o = side * (hw + G.off);
      let run = null;
      const close = (end) => { if (run && end - run.a >= G.minRun) rails.push({ axis: r.axis, c: r.c + o, a: run.a, b: end, side, road: r.key }); run = null; };
      for (let t = s0; t <= s1; t += G.step) {
        const p = at(r, t, o), q = at(r, t, o + side * G.dropAt);
        let ok = inHills(p.x, p.z);
        if (ok) {
          const drop = T(p.x, p.z) - T(q.x, q.z);
          const f = at(r, t + 2, o), b = at(r, t - 2, o);
          const grade = Math.abs(T(f.x, f.z) - T(b.x, b.z)) / 4;
          ok = drop > G.drop || (grade > G.grade && terrainSlope(out.terrain, p.x, p.z) > G.slope);
        }
        const room = band(r, t - G.step / 2, t + G.step / 2, side * (hw + 0.1), side * (hw + G.band));
        if (ok && busy(room)) ok = false;
        if (ok && !run) run = { a: t };
        if (!ok) close(t - G.step);
      }
      close(s1);
    }
  }
  // Thin colliders, piece by piece so each follows the slope (absolute heights: the hills and the crater).
  for (const g of rails) {
    const n = Math.max(1, Math.ceil((g.b - g.a) / G.piece));
    for (let k = 0; k < n; k++) {
      const a = g.a + ((g.b - g.a) * k) / n, b = g.a + ((g.b - g.a) * (k + 1)) / n;
      const box = g.axis === 'z' ? { minX: g.c - G.thick / 2, maxX: g.c + G.thick / 2, minZ: a, maxZ: b } : { minX: a, maxX: b, minZ: g.c - G.thick / 2, maxZ: g.c + G.thick / 2 };
      const hs = [T(box.minX, box.minZ), T(box.maxX, box.maxZ)];
      out.colliders.push({ ...box, height: Math.max(...hs) + G.h, base: Math.min(...hs) - 1, tag: 'guardrail', abs: true });
    }
  }
  return rails;
}

const grow = (r, m) => ({ minX: r.minX - m, maxX: r.maxX + m, minZ: r.minZ - m, maxZ: r.maxZ + m });
const roadBox = (r) => { const h = r.width / 2; return r.axis === 'z' ? { minX: r.c - h, maxX: r.c + h, minZ: r.min, maxZ: r.max } : { minX: r.min, maxX: r.max, minZ: r.c - h, maxZ: r.c + h }; };

/** Boulders and scree where a steeper face meets gentler ground (cliff bases, crater walls, hill feet). */
function talus(ctx, T) {
  const { out, solid } = ctx, K = ROAD_DRESSING.talus, rocks = [];
  for (const zone of out.terrain ?? []) {
    // What could be in the way, filtered to this zone once.
    const z0 = grow(zone, K.clear + 2);
    const hard = [...out.roads.map(roadBox), ...out.water, ...out.pads.filter((p) => !NATURAL.has(p.surface) || p.slope)].filter((b) => overlaps(b, z0));
    const cols = out.colliders.filter((c) => overlaps(c, z0));
    const blocked = (x, z, s) => {
      const r = { minX: x - s - K.clear, maxX: x + s + K.clear, minZ: z - s - K.clear, maxZ: z + s + K.clear };
      const tight = { minX: x - s, maxX: x + s, minZ: z - s, maxZ: z + s };
      return hard.some((b) => overlaps(b, r)) || cols.some((c) => overlaps(c, tight));
    };
    for (let x = zone.minX + K.step / 2; x < zone.maxX; x += K.step) for (let z = zone.minZ + K.step / 2; z < zone.maxZ; z += K.step) {
      const h = lotHash(x, z, 11), px = x + (lotHash(x, z, 12) - 0.5) * K.step, pz = z + (lotHash(x, z, 13) - 0.5) * K.step;
      if (h > K.keep) continue;
      const s0 = terrainSlope(out.terrain, px, pz);
      // Uphill direction: the steeper face this point sits under.
      const gx = T(px + 1, pz) - T(px - 1, pz), gz = T(px, pz + 1) - T(px, pz - 1), gl = Math.hypot(gx, gz);
      if (gl < 1e-3) continue;
      // Either an outcrop on a steep face (rare) or talus at the foot of a steeper one.
      const outcrop = s0 >= K.outcrop && h < K.outcropKeep;
      if (!outcrop) {
        if (s0 > K.near) continue;
        const ux = px + (gx / gl) * K.up, uz = pz + (gz / gl) * K.up, s1 = terrainSlope(out.terrain, ux, uz);
        if (s1 < K.upSlope || s1 < s0 + K.rise) continue;
      }
      const s = (K.size[0] + (K.size[1] - K.size[0]) * lotHash(px, pz, 14) ** 2) * (outcrop ? 1.4 : 1);
      if (blocked(px, pz, s)) continue;
      rocks.push({ x: px, z: pz, s, angle: lotHash(px, pz, 15) * 6.28, zone: zone.kind, tint: lotHash(px, pz, 16) });
      if (s >= K.solid) solid(px - s * 0.7, px + s * 0.7, pz - s * 0.7, pz + s * 0.7, s * 0.9, 'rock');
      // A little scree fan downhill of the bigger ones.
      if (s >= 0.8) for (let k = 0; k < 3; k++) {
        const a = Math.atan2(-gz, -gx) + (lotHash(px, pz, 20 + k) - 0.5) * 1.6, d = s + 0.6 + lotHash(px, pz, 30 + k) * 2.2;
        const sx = px + Math.cos(a) * d, sz = pz + Math.sin(a) * d, ss = 0.18 + lotHash(px, pz, 40 + k) * 0.3;
        if (inRect(zone, sx, sz) && !blocked(sx, sz, ss)) rocks.push({ x: sx, z: sz, s: ss, angle: k * 2.1, zone: zone.kind, tint: lotHash(sx, sz, 16) });
      }
    }
  }
  return rocks;
}
