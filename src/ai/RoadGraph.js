// @ts-check
/**
 * The street grid as a graph: nodes at intersections and road ends, edges along roads.
 * Used by traffic (lane following) and police (route planning). Pure: no three.js.
 * Israel drives on the right: a car heading θ keeps to the lane offset by `laneOffset` to its right,
 * and its right-hand side is (−sin θ, cos θ).
 */

/** @typedef {{ id:number, x:number, z:number, edges: Edge[] }} RoadNode */
/** @typedef {{ from:number, to:number, dx:number, dz:number, len:number, road:string, lane:number }} Edge */

export class RoadGraph {
  /**
   * @param {any} layout from buildMap (roads with c/min/max/lane)
   * @param {number} [laneOffset] default lane offset for roads without their own
   * @param {number} [endInset] how far before a dead end the road's last node sits
   */
  constructor(layout, laneOffset = 3, endInset = 8) {
    this.laneOffset = laneOffset;
    /** @type {RoadNode[]} */
    this.nodes = [];
    const key = new Map();
    const node = (x, z) => {
      const k = `${x},${z}`;
      if (!key.has(k)) { key.set(k, this.nodes.length); this.nodes.push({ id: this.nodes.length, x, z, edges: [] }); }
      return /** @type {number} */ (key.get(k));
    };
    // Grade-separated crossings (a street on a bridge over the sunken Ayalon) are not intersections.
    const bridged = (r, o) => !!(r.bridges?.includes(o.key) || o.bridges?.includes(r.key));
    const crossing = (r, o) => o.axis !== r.axis && o.c >= r.min && o.c <= r.max && r.c >= o.min && r.c <= o.max && !bridged(r, o);
    // A road that carries straight on from another one's end (Route 90 north of the Dead Sea, Highway 2 south of
    // Tel Aviv) shares that end node instead of stopping short of it.
    const continues = (r, end) => layout.roads.some((o) => o !== r && o.axis === r.axis && o.c === r.c && (o.min === end || o.max === end));
    for (const r of layout.roads) {
      const ts = layout.roads.filter((o) => crossing(r, o)).map((o) => o.c);
      for (const end of [r.min, r.max]) if (continues(r, end) && !ts.some((t) => Math.abs(t - end) < 1)) ts.push(end);
      if (!ts.some((t) => Math.abs(t - r.min) < 1)) ts.push(r.min + endInset);
      if (!ts.some((t) => Math.abs(t - r.max) < 1)) ts.push(r.max - endInset);
      ts.sort((a, b) => a - b);
      const ids = ts.map((t) => (r.axis === 'z' ? node(r.c, t) : node(t, r.c)));
      for (let i = 0; i < ids.length - 1; i++) this.#link(ids[i], ids[i + 1], r.key, r.lane ?? laneOffset);
    }
  }

  #link(a, b, road, lane) {
    const A = this.nodes[a], B = this.nodes[b];
    const len = Math.hypot(B.x - A.x, B.z - A.z), dx = (B.x - A.x) / len, dz = (B.z - A.z) / len;
    A.edges.push({ from: a, to: b, dx, dz, len, road, lane });
    B.edges.push({ from: b, to: a, dx: -dx, dz: -dz, len, road, lane });
  }

  /** @param {number} x @param {number} z */
  nearestNode(x, z) {
    let best = this.nodes[0], bd = Infinity;
    for (const n of this.nodes) { const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; best = n; } }
    return best;
  }

  /** Lane point at distance `s` along an edge (right-hand lane). @param {Edge} e */
  lanePoint(e, s) {
    const A = this.nodes[e.from], o = e.lane ?? this.laneOffset;
    return { x: A.x + e.dx * s - e.dz * o, z: A.z + e.dz * s + e.dx * o, angle: Math.atan2(e.dz, e.dx) };
  }

  /** Distance along an edge of the point closest to (x, z). @param {Edge} e */
  project(e, x, z) {
    const A = this.nodes[e.from];
    return Math.max(0, Math.min(e.len, (x - A.x) * e.dx + (z - A.z) * e.dz));
  }

  /**
   * The edge whose lane best matches a position and heading (for dropping a car onto the graph).
   * @returns {{edge: Edge, s: number, dist: number}}
   */
  edgeAt(x, z, heading) {
    const hx = Math.cos(heading), hz = Math.sin(heading);
    let best = null, bestScore = Infinity;
    for (const n of this.nodes) for (const e of n.edges) {
      const s = this.project(e, x, z), p = this.lanePoint(e, s);
      const d = Math.hypot(p.x - x, p.z - z), align = e.dx * hx + e.dz * hz;
      const score = d + (1 - align) * 20;
      if (score < bestScore) { bestScore = score; best = { edge: e, s, dist: d }; }
    }
    return /** @type {any} */ (best);
  }

  /**
   * Next edge out of the node an edge ends at: random turn, no U-turn unless it's a dead end.
   * @param {Edge} e @param {() => number} rnd
   */
  nextEdge(e, rnd) {
    const B = this.nodes[e.to];
    const options = B.edges.filter((o) => o.to !== e.from);
    if (!options.length) return B.edges[0];
    return options[Math.floor(rnd() * options.length)];
  }

  /** Shortest path (node ids) between two nodes (Dijkstra; the grid is tiny). */
  path(fromId, toId) {
    const n = this.nodes.length, dist = new Array(n).fill(Infinity), prev = new Array(n).fill(-1), done = new Array(n).fill(false);
    dist[fromId] = 0;
    for (let k = 0; k < n; k++) {
      let u = -1;
      for (let i = 0; i < n; i++) if (!done[i] && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0 || dist[u] === Infinity) break;
      done[u] = true;
      if (u === toId) break;
      for (const e of this.nodes[u].edges) if (dist[u] + e.len < dist[e.to]) { dist[e.to] = dist[u] + e.len; prev[e.to] = u; }
    }
    if (dist[toId] === Infinity) return [];
    const out = [];
    for (let u = toId; u >= 0; u = prev[u]) out.unshift(u);
    return out;
  }

  /** Lane sample points every `step` meters, skipping intersections (for spawning cars). */
  samples(step = 10, clear = 10) {
    const out = [];
    for (const n of this.nodes) for (const e of n.edges) {
      for (let s = clear; s <= e.len - clear; s += step) out.push({ ...this.lanePoint(e, s), edge: e, s });
    }
    return out;
  }
}
