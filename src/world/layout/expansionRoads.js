// @ts-check
import { addRoad, addSidewalks, clearArea, cutPads, roadRect } from './regionKit.js';
import { crossingsOf, intersections } from './streets.js';
import { ROAD_DRESSING } from './roadDressing.js';

/**
 * The expansion's roads (pure data), added after every older region so nothing earlier moves:
 * - Route 90 carries on north of the Dead Sea (a short link, east along the airport's back fence, then up the
 *   Jordan Valley on the map's east edge) to Route 99, which climbs west onto the Hermon road.
 * - Highway 2 carries on south of Tel Aviv past Ashdod; the Ayalon carries on as Route 40 to Be'er Sheva.
 * - Town streets in the Sharon (Herzliya, Kfar Saba, Ra'anana, Netanya, Hadera, Caesarea) and the Shfela
 *   (Rishon LeZion, Rehovot, Ashdod), with Route 4 running inland up the Sharon.
 * A road that carries straight on from another (same line, touching ends) shares its end node in the road graph.
 */
const HWY = { width: 12, lane: 3.5, highway: true, dashes: [0] };
const HWY14 = { width: 14, lane: 3.5, highway: true, dashes: [0] };
export const EXPANSION_ROADS = {
  z: [ // north–south
    { key: 'route90Link', x: 540, min: -150, max: -120, ...HWY },
    { key: 'route90N', x: 672, min: -860, max: -150, ...HWY },
    { key: 'route4', x: 20, min: -530, max: -190 },
    /** Kfar Saba's link: Weizmann and Ahuza run into it, it runs on to the airport road. */
    { key: 'kfarSabaLink', x: 135, min: -320, max: -190 },
    { key: 'highway2S', x: -142, min: 250, max: 455, ...HWY14 },
    { key: 'route40N', x: 190, min: 250, max: 500, ...HWY14 },
    { key: 'rishonHerzl', x: -60, min: 262, max: 330 },
    { key: 'rehovotHerzl', x: 100, min: 330, max: 455 },
  ],
  x: [ // east–west
    { key: 'route90Conn', z: -150, min: 540, max: 672, ...HWY },
    { key: 'route99', z: -860, min: 330, max: 672, ...HWY },
    { key: 'sokolov', z: -240, min: -142, max: 20 },
    { key: 'weizmannKs', z: -240, min: 20, max: 135, width: 24, lane: 7, median: 8, dashes: [-8, 8] },
    { key: 'ahuza', z: -320, min: 20, max: 135 },
    { key: 'netanyaHerzl', z: -440, min: -142, max: 20 },
    { key: 'netanyaBeach', z: -470, min: -205, max: -142 },
    { key: 'haderaRd', z: -530, min: -168, max: 20 },
    { key: 'caesareaRd', z: -590, min: -200, max: -142 },
    { key: 'shfelaAve', z: 330, min: -142, max: 190 },
    { key: 'route35', z: 455, min: -142, max: 190, ...HWY },
    { key: 'ashdodRd', z: 420, min: -165, max: -142 },
    /** Be'er Sheva's ring: its north–south streets used to stop 20 m out in the desert. */
    { key: 'bsRingN', z: 480, min: 140, max: 300, bare: true },
    { key: 'bsRingS', z: 680, min: 140, max: 300, bare: true },
  ],
  /** L-corners whose outer square neither road covers. */
  corners: [[540, -150, 6], [672, -150, 6], [672, -860, 6], [20, -530, 6], [135, -320, 6], [140, 480, 6], [300, 480, 6], [140, 680, 6], [300, 680, 6]],
  /** Older road ends that now carry on (their "road closed" barriers go). */
  opened: [{ minX: 532, maxX: 548, minZ: -126, maxZ: -112 }, { minX: -151, maxX: -133, minZ: 243, maxZ: 257 }, { minX: 173, maxX: 207, minZ: 243, maxZ: 257 }],
  /** Sidewalks: whole streets, or [key, from, to]. */
  sidewalks: ['sokolov', 'weizmannKs', 'ahuza', 'kfarSabaLink', 'netanyaHerzl', 'rishonHerzl', 'rehovotHerzl', 'shfelaAve', ['route4', -330, -190], ['haderaRd', -135, 20]],
  /** Streets that end in roadworks (the rest end at a plaza, a port or a gate). */
  closedEnds: ['rishonHerzl'],
  signs: [
    { x: 549, z: -132, angle: -Math.PI / 2, text: 'route90NorthSign' },
    { x: 682, z: -230, angle: -Math.PI / 2, text: 'route90NorthSign' },
    { x: 682, z: -820, angle: -Math.PI / 2, text: 'hermon99Sign' },
    { x: -129, z: -265, angle: -Math.PI / 2, text: 'sharonSign' },
    { x: -129, z: 272, angle: Math.PI / 2, text: 'shfelaSign' },
    { x: 202, z: 272, angle: Math.PI / 2, text: 'route40Sign' },
  ],
  /** A guardrail along the Jordan Valley stretch, on the border side. */
  rail: { road: 'route90N', side: 1, from: -852, to: -160 },
};

/** Add the expansion's roads (before the highway stops, so stops and cameras can stand on them). @param {any} ctx */
export function expansionRoads(ctx) {
  const { out } = ctx, E = EXPANSION_ROADS;
  for (const r of E.opened) clearArea(out, r, []);
  const mine = [];
  for (const s of E.z) mine.push(addRoad(ctx, s, 'z'));
  for (const s of E.x) mine.push(addRoad(ctx, s, 'x'));
  for (const r of mine) if (E.x.concat(E.z).find((s) => s.key === r.key)?.bare) r.bare = true;
  for (const r of mine) {
    const rect = roadRect(r);
    clearArea(out, { minX: rect.minX - 2, maxX: rect.maxX + 2, minZ: rect.minZ - 2, maxZ: rect.maxZ + 2 }, []);
    cutPads(out, rect, ['sand', 'salt', 'sidewalk', 'grass', 'plaza']);
    out.curbs = out.curbs.flatMap((c) => cutCurb(c, rect));
  }
  for (const [x, z, h] of E.corners) out.pads.push({ minX: x - h, maxX: x + h, minZ: z - h, maxZ: z + h, y: 0.01, surface: 'road' });
  out.expansionRoads = mine.map((r) => r.key);
}

/** Markings, sidewalks, lamps and trees, street-name signs, the boulevard median and highway signs. @param {any} ctx */
export function dressRoads(ctx) {
  const { out, L, R, solid } = ctx, E = EXPANSION_ROADS;
  const mine = out.roads.filter((r) => out.expansionRoads.includes(r.key));
  const at = (r, t, o) => (r.axis === 'z' ? { x: r.c + o, z: t } : { x: t, z: r.c + o });
  for (const s of E.sidewalks) {
    const [key, a, b] = Array.isArray(s) ? s : [s];
    const r = mine.find((q) => q.key === key);
    if (r) addSidewalks(ctx, a === undefined ? r : { ...r, min: a, max: b });
  }
  for (const r of mine) {
    const cross = crossingsOf(r, out.roads);
    // Dashes, kept off the crossings.
    for (let t = r.min + 4; t < r.max - 4; t += 6) {
      const tt = t + 1.5;
      if (cross.some((c) => Math.abs(tt - c.at) < c.half + 4.6)) continue;
      for (const o of r.dashes) out.dashes.push({ ...at(r, tt, o), alongX: r.axis === 'x' });
    }
    if (r.median) median(ctx, r, cross);
    if (r.highway || r.bare) continue;
    // Lamps and ficus trees along the town streets.
    const hr = r.width / 2, clear = (t, m) => cross.every((c) => Math.abs(t - c.at) >= c.half + m);
    for (const side of [-1, 1]) {
      const o = side * (hr + 0.9), ang = r.axis === 'z' ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      for (let t = r.min + 10; t < r.max - 6; t += 16) {
        if (clear(t, 4)) { const p = at(r, t, o); out.props.lamps.push({ ...p, angle: ang }); solid(p.x - 0.14, p.x + 0.14, p.z - 0.14, p.z + 0.14, 6, 'lamp'); }
        if (clear(t + 8, 5) && t + 8 < r.max - 6) { const p = at(r, t + 8, o); out.props.trees.push({ ...p, s: R(0.9, 1.25) }); solid(p.x - 0.3, p.x + 0.3, p.z - 0.3, p.z + 0.3, 4, 'tree'); }
      }
    }
  }
  // Crosswalks and street-name signs where a new town street meets another street.
  for (const i of intersections(out.roads)) {
    if (!mine.includes(i.ns) && !mine.includes(i.ew)) continue;
    if (!i.ns.highway) for (const s of [-1, 1]) { const z = i.z + s * (i.ew.width / 2 + 2.2); if (z > i.ns.min && z < i.ns.max) out.crosswalks.push({ x: i.x, z, across: 'x', len: i.ns.width - 1 }); }
    if (!i.ew.highway) for (const s of [-1, 1]) { const x = i.x + s * (i.ns.width / 2 + 2.2); if (x > i.ew.min && x < i.ew.max) out.crosswalks.push({ x, z: i.z, across: 'z', len: i.ew.width - 1 }); }
    if (i.ns.highway || i.ew.highway) continue;
    // The first corner that is off every road (a street that ends here may meet a wider one that goes on).
    const onRoad = (x, z) => out.roads.some((r) => { const h = r.width / 2 + 0.6; return r.axis === 'z' ? Math.abs(x - r.c) < h && z > r.min - 0.6 && z < r.max + 0.6 : Math.abs(z - r.c) < h && x > r.min - 0.6 && x < r.max + 0.6; });
    const corner = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sz]) => ({ x: i.x + sx * (i.ns.width / 2 + 1.1), z: i.z + sz * (i.ew.width / 2 + 1.1) })).find((p) => !onRoad(p.x, p.z));
    if (!corner) continue;
    const { x, z } = corner;
    out.props.signs.push({ x, z, ns: i.ns.key, ew: i.ew.key });
    solid(x - 0.1, x + 0.1, z - 0.1, z + 0.1, 3, 'sign');
  }
  // Roadworks where a street runs into nothing (Rishon's Herzl stops short of Tel Aviv: of course it does).
  for (const key of E.closedEnds) {
    const r = mine.find((q) => q.key === key);
    if (!r) continue;
    const x = r.axis === 'z' ? r.c : r.min + 1, z = r.axis === 'z' ? r.min + 1 : r.c, alongX = r.axis === 'z';
    out.props.barriers.push({ x, z, alongX, len: r.width });
    solid(x - (alongX ? r.width / 2 : 0.45), x + (alongX ? r.width / 2 : 0.45), z - (alongX ? 0.45 : r.width / 2), z + (alongX ? 0.45 : r.width / 2), 1, 'barrier');
    out.props.roadClosedSigns.push({ x, z, angle: alongX ? Math.PI / 2 : 0 });
  }
  for (const s of E.signs) {
    out.highwaySigns.push(s);
    const nx = -Math.sin(s.angle), nz = Math.cos(s.angle);
    for (const o of [-2.6, 2.6]) solid(s.x + nx * o - 0.15, s.x + nx * o + 0.15, s.z + nz * o - 0.15, s.z + nz * o + 0.15, 5, 'sign');
  }
}

/** Kfar Saba's green boulevard: a raised lawn median with a paved path, ficus trees and benches. */
function median(ctx, r, cross) {
  const { out, L, R, solid } = ctx, hm = r.median / 2;
  const cuts = cross.map((c) => [c.at - c.half, c.at + c.half]).sort((a, b) => a[0] - b[0]);
  let a = r.min;
  const spans = [];
  for (const [c0, c1] of cuts) { if (c0 - a > 4) spans.push([a, c0]); a = Math.max(a, c1); }
  if (r.max - a > 4) spans.push([a, r.max - 2]);
  for (const [s0, s1] of spans) {
    const pad = { minX: s0 + 1, maxX: s1, minZ: r.c - hm, maxZ: r.c + hm };
    out.pads.push({ ...pad, y: L.curbH, surface: 'grass' }, { minX: pad.minX, maxX: pad.maxX, minZ: r.c - 1.2, maxZ: r.c + 1.2, y: L.curbH, surface: 'plaza' });
    out.curbs.push({ x1: pad.minX, z1: pad.minZ, x2: pad.maxX, z2: pad.minZ, red: 0 }, { x1: pad.minX, z1: pad.maxZ, x2: pad.maxX, z2: pad.maxZ, red: 0 });
    for (let x = pad.minX + 6; x < pad.maxX - 3; x += 9) for (const s of [-1, 1]) {
      const z = r.c + s * 2.8;
      out.props.trees.push({ x, z, s: R(1.1, 1.45) });
      solid(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 4, 'tree');
    }
    for (let x = pad.minX + 10; x < pad.maxX - 3; x += 18) out.props.benches.push({ x, z: r.c + 1.9, angle: -Math.PI / 2 });
    out.areas.push({ key: 'kfarSabaBlvd', ...pad });
  }
}

/** The Jordan Valley guardrail (after the road dressing, which rebuilds the guardrail list). @param {any} ctx @param {(x:number, z:number) => number} T */
export function jordanRail(ctx, T) {
  const { out } = ctx, E = EXPANSION_ROADS.rail, G = ROAD_DRESSING.rail;
  const r = out.roads.find((q) => q.key === E.road);
  if (!r) return;
  const c = r.c + E.side * (r.width / 2 + G.off);
  out.props.guardrails.push({ axis: r.axis, c, a: E.from, b: E.to, side: E.side, road: r.key, border: true });
  for (let a = E.from; a < E.to; a += G.piece) {
    const b = Math.min(E.to, a + G.piece), box = { minX: c - G.thick / 2, maxX: c + G.thick / 2, minZ: a, maxZ: b };
    const hs = [T(box.minX, a), T(box.maxX, b)];
    out.colliders.push({ ...box, height: Math.max(...hs) + G.h, base: Math.min(...hs) - 1, tag: 'guardrail', abs: true });
  }
}

/** A straight curb with the part inside a rectangle (a new road crossing it) taken out. */
function cutCurb(c, r) {
  const alongX = c.z1 === c.z2;
  const lineIn = alongX ? c.z1 > r.minZ && c.z1 < r.maxZ : c.x1 > r.minX && c.x1 < r.maxX;
  if (!lineIn) return [c];
  const a = alongX ? Math.min(c.x1, c.x2) : Math.min(c.z1, c.z2), b = alongX ? Math.max(c.x1, c.x2) : Math.max(c.z1, c.z2);
  const lo = alongX ? r.minX : r.minZ, hi = alongX ? r.maxX : r.maxZ;
  if (b <= lo || a >= hi) return [c];
  const seg = (s0, s1) => (alongX ? { ...c, x1: s0, x2: s1 } : { ...c, z1: s0, z2: s1 });
  return [...(lo - a > 0.5 ? [seg(a, lo)] : []), ...(b - hi > 0.5 ? [seg(hi, b)] : [])];
}
