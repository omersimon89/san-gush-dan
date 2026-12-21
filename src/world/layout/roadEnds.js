// @ts-check
import { roadRect } from './regionKit.js';

/**
 * Every road end, sorted out (pure, no random stream; runs after every road exists, before the street details):
 * - a junction: it ends on another road (a T or an L corner);
 * - a destination: it runs on into a plaza, an apron, a dirt track, a pier or another road surface (a port, a plant gate,
 *   a camp track). Any barrier there goes;
 * - closed: it already ends in visible roadworks (the city's running gag);
 * - a dead end: a permanent red-white end board across it and an "אין מוצא" sign where you'd see it coming.
 * Also drops every barrier collider with no barrier drawn on it (older passes cleared the props and kept the box: invisible walls).
 */
export const ROAD_ENDS = {
  /** How far another road's edge may be from an end that meets it. */
  reach: 1.5,
  /** Look this far past an end for what it leads into. */
  ahead: 4,
  destinations: ['plaza', 'dirt', 'road', 'apron', 'pier'],
  /** The end board sits this far before the end; the sign this far out beside it. */
  boardInset: 1.2, signOut: 1.6,
};

/** @param {any} r @param {number} end */
const endPoint = (r, end) => (r.axis === 'z' ? { x: r.c, z: end } : { x: end, z: r.c });
const inRect = (b, x, z, m = 0) => x >= b.minX - m && x <= b.maxX + m && z >= b.minZ - m && z <= b.maxZ + m;

/**
 * What one end of a road is. @param {any} out the layout @param {any} r a road @param {'min'|'max'} side
 * @returns {'junction'|'destination'|'closed'|'border'|'deadEnd'|'open'}
 */
export function roadEndKind(out, r, side) {
  const C = ROAD_ENDS, end = side === 'min' ? r.min : r.max, dir = side === 'min' ? -1 : 1, p = endPoint(r, end);
  if (out.roads.some((o) => o !== r && inRect(roadRect(o), p.x, p.z, C.reach))) return 'junction';
  if (r.noClose && side === 'max') return 'border';
  const a = endPoint(r, end + dir * C.ahead);
  if (out.pads.some((q) => C.destinations.includes(q.surface) && inRect(q, a.x, a.z))) return 'destination';
  const near = (b) => Math.hypot(b.x - p.x, b.z - p.z) < r.width;
  if ((out.props.deadEnds ?? []).some(near)) return 'deadEnd';
  if (out.props.barriers.some(near)) return 'closed';
  return 'open';
}

/** Sort out every road end (see above). @param {any} ctx */
export function finishRoadEnds(ctx) {
  const { out, solid } = ctx, C = ROAD_ENDS;
  out.props.deadEnds ??= [];
  out.props.deadEndSigns ??= [];
  const isBar = (c) => c.tag === 'barrier';
  const drawn = (c) => out.props.barriers.some((b) => Math.hypot(b.x - (c.minX + c.maxX) / 2, b.z - (c.minZ + c.maxZ) / 2) < 1.5);
  out.colliders = out.colliders.filter((c) => !isBar(c) || drawn(c));
  for (const r of [...out.roads]) {
    for (const side of /** @type {const} */ (['min', 'max'])) {
      const kind = roadEndKind(out, r, side), end = side === 'min' ? r.min : r.max, dir = side === 'min' ? -1 : 1;
      const p = endPoint(r, end), hr = r.width / 2;
      if (kind === 'destination') {
        // It carries on into something: no barrier across the way in.
        const gone = (b) => Math.hypot(b.x - p.x, b.z - p.z) < r.width;
        out.props.barriers = out.props.barriers.filter((b) => !gone(b));
        out.props.roadClosedSigns = out.props.roadClosedSigns.filter((b) => !gone(b));
        out.colliders = out.colliders.filter((c) => !isBar(c) || !gone({ x: (c.minX + c.maxX) / 2, z: (c.minZ + c.maxZ) / 2 }));
        continue;
      }
      if (kind !== 'open') continue;
      const t = end - dir * C.boardInset, b = endPoint(r, t), angle = r.axis === 'z' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI);
      out.props.deadEnds.push({ x: b.x, z: b.z, angle, len: r.width });
      if (r.axis === 'z') solid(b.x - hr, b.x + hr, b.z - 0.3, b.z + 0.3, 1.2, 'deadEnd');
      else solid(b.x - 0.3, b.x + 0.3, b.z - hr, b.z + hr, 1.2, 'deadEnd');
      // The sign on the right-hand shoulder, facing whoever drives toward the end.
      const nx = Math.cos(angle), nz = Math.sin(angle), o = hr + C.signOut;
      const s = { x: b.x - nx * 6 - nz * o, z: b.z - nz * 6 + nx * o };
      out.props.deadEndSigns.push({ ...s, angle: angle + Math.PI });
      solid(s.x - 0.1, s.x + 0.1, s.z - 0.1, s.z + 0.1, 2.6, 'sign');
    }
  }
}
