// @ts-check
/**
 * Walking lines along every city sidewalk (both sides of every non-highway street), clear of lamps, trees and buildings.
 * Lines cross at street corners — on the crosswalks, so pedestrians step into traffic. Nobody walks across the Ayalon.
 * Pure: no three.js.
 */

/** @typedef {{ axis:'x'|'z', c:number, min:number, max:number, corners:number[] }} WalkLine */
/** @typedef {{ line:number, t:number, dir:number }} WalkState */

export class Sidewalks {
  /** @param {any} layout @param {number} curbOffset walking line distance from the curb @param {number} [endInset] */
  constructor(layout, curbOffset, endInset = 8) {
    const roads = layout.roads;
    const crossing = (r, o) => o.axis !== r.axis && o.c >= r.min && o.c <= r.max && r.c >= o.min && r.c <= o.max;
    /** @type {WalkLine[]} */
    this.lines = [];
    const walk = roads.filter((r) => !r.highway);
    const offsets = (r) => [r.c - r.width / 2 - curbOffset, r.c + r.width / 2 + curbOffset];
    for (const r of walk) {
      // Split the road's length at highways (no sidewalk across them).
      const cuts = roads.filter((o) => o.highway && crossing(r, o)).map((o) => [o.c - o.width / 2 - 1, o.c + o.width / 2 + 1]);
      let a = r.min + endInset;
      const spans = [];
      for (const [h0, h1] of cuts.sort((p, q) => p[0] - q[0])) { if (h0 - a > 4) spans.push([a, h0]); a = h1; }
      if (r.max - endInset - a > 4) spans.push([a, r.max - endInset]);
      const corners = walk.filter((o) => crossing(r, o)).flatMap(offsets);
      for (const c of offsets(r)) for (const [min, max] of spans) {
        this.lines.push({ axis: r.axis, c, min, max, corners: corners.filter((t) => t > min && t < max) });
      }
    }
  }

  /** World position of a walker. @param {WalkState} w */
  pos(w) {
    const L = this.lines[w.line];
    return L.axis === 'z' ? { x: L.c, z: w.t } : { x: w.t, z: L.c };
  }

  /** Heading of a walker (radians). @param {WalkState} w */
  heading(w) {
    const L = this.lines[w.line];
    return L.axis === 'z' ? (w.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (w.dir > 0 ? 0 : Math.PI);
  }

  /** A random walker state. @param {() => number} rnd */
  random(rnd) {
    const line = Math.floor(rnd() * this.lines.length), L = this.lines[line];
    return { line, t: L.min + rnd() * (L.max - L.min), dir: rnd() < 0.5 ? -1 : 1 };
  }

  /** A walker state at the sidewalk point nearest to (x, z) (within `maxDist`), or null. */
  near(x, z, maxDist = 20) {
    let best = null, bd = maxDist;
    this.lines.forEach((L, line) => {
      const along = L.axis === 'z' ? z : x, across = L.axis === 'z' ? x : z;
      const t = Math.max(L.min, Math.min(L.max, along));
      const d = Math.hypot(across - L.c, along - t);
      if (d < bd) { bd = d; best = { line, t, dir: 1 }; }
    });
    return best;
  }

  /**
   * Walk `dist` meters. At corners, maybe turn onto the crossing line; at line ends, turn back.
   * @param {WalkState} w @param {number} dist @param {number} turnChance @param {() => number} rnd
   */
  advance(w, dist, turnChance, rnd) {
    const L = this.lines[w.line];
    const t0 = w.t, t1 = w.t + w.dir * dist;
    for (const c of L.corners) {
      if ((c - t0) * (c - t1) > 0 || c === t0) continue; // not crossed this step
      if (rnd() >= turnChance) continue;
      const next = this.lines.findIndex((o) => o.axis !== L.axis && o.c === c && L.c >= o.min && L.c <= o.max);
      if (next < 0) continue;
      w.line = next;
      w.t = L.c;
      w.dir = rnd() < 0.5 ? -1 : 1;
      return;
    }
    w.t = t1;
    if (w.t > L.max) { w.t = L.max; w.dir = -1; }
    if (w.t < L.min) { w.t = L.min; w.dir = 1; }
  }
}
