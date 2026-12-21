// @ts-check
import { clamp, wrapAngle } from '../core/math.js';
import { LEVELS } from '../physics/Colliders.js';

/**
 * Drives a VehicleBody by setting throttle/steer each step. Pure: no three.js.
 * Modes:
 *  - 'cruise': follow the right-hand lane, random turns at intersections (ambient traffic)
 *  - 'pursue': chase a target — straight at it when close and visible, otherwise along the road graph
 *  - 'park':   stay put (roadblocks, abandoned cars)
 */
const CONFIG = {
  steerGain: 2.4, stuckTime: 1.2, reverseTime: 1.3, waypointReach: 9, repath: 1,
  directRange: 32, leadTime: 0.45, threePointAngle: 1.9, onLeg: 7,
};

/** @typedef {import('./RoadGraph.js').RoadGraph} RoadGraph */
/** @typedef {import('./RoadGraph.js').Edge} Edge */
/** @typedef {import('../physics/VehicleBody.js').VehicleBody} VehicleBody */

export class AiDriver {
  /**
   * @param {VehicleBody} body @param {RoadGraph} graph
   * @param {{mode?:'cruise'|'pursue'|'park', cruise?:number, turnSpeed?:number, slowZone?:number, lookahead?:number, rnd?:() => number}} [opts]
   */
  constructor(body, graph, opts = {}) {
    this.body = body;
    this.graph = graph;
    this.mode = opts.mode ?? 'cruise';
    this.cruise = opts.cruise ?? 11;
    this.turnSpeed = opts.turnSpeed ?? 6;
    this.slowZone = opts.slowZone ?? 18;
    this.lookahead = opts.lookahead ?? 9;
    this.rnd = opts.rnd ?? Math.random;
    /** Never turn at intersections (the jam goes straight, forever). */
    this.straight = !!opts.straight;
    /** Cap from car-following / obstacles, set by the owner each step. */
    this.speedCap = Infinity;
    /** @type {Edge | null} */
    this.edge = null;
    this.nextE = null;
    /** @type {number[]} */
    this.route = [];
    this.repathT = 0;
    this.stuckT = 0;
    this.reverseT = 0;
    this.reverseSteer = 0;
    this.blockedT = 0; // how long we've been held up by something in front
  }

  /** Snap onto the lane that matches the current position/heading. */
  attach() {
    const b = this.body, hit = this.graph.edgeAt(b.x, b.z, b.angle);
    this.edge = hit.edge;
    this.nextE = this.#pickNext(this.edge);
  }

  /**
   * @param {number} dt
   * @param {{x:number, z:number, vx?:number, vz?:number} | null} [target] pursue target
   * @param {(ax:number, az:number, bx:number, bz:number) => boolean} [canSee] line of sight test
   */
  update(dt, target = null, canSee = () => true) {
    const b = this.body;
    b.occupied = this.mode !== 'park';
    b.handbrake = false;
    if (this.mode === 'park') { b.throttle = 0; b.steer = 0; return; }

    let goal, speed;
    if (this.mode === 'cruise' || !target) ({ goal, speed } = this.#cruiseGoal());
    else ({ goal, speed } = this.#pursueGoal(dt, target, canSee));
    speed = Math.min(speed, this.speedCap);
    this.blockedT = this.speedCap < 1 ? this.blockedT + dt : 0;
    this.#drive(dt, goal.x, goal.z, speed);
  }

  /** @param {Edge} e */
  #pickNext(e) {
    if (this.straight) {
      const s = this.graph.nodes[e.to].edges.find((o) => o.dx === e.dx && o.dz === e.dz);
      if (s) return s;
    }
    return this.graph.nextEdge(e, this.rnd);
  }

  #cruiseGoal() {
    const g = this.graph, b = this.body;
    if (!this.edge) this.attach();
    let e = /** @type {Edge} */ (this.edge);
    let s = g.project(e, b.x, b.z);
    if (e.len - s < this.lookahead * 0.6) {
      // Into the intersection: switch to the chosen exit.
      e = this.edge = this.nextE ?? this.#pickNext(e);
      this.nextE = this.#pickNext(e);
      s = g.project(e, b.x, b.z);
    }
    const ahead = s + this.lookahead;
    const goal = ahead <= e.len ? g.lanePoint(e, ahead) : g.lanePoint(/** @type {Edge} */ (this.nextE), Math.min(ahead - e.len, 4));
    const toEnd = e.len - s;
    const turning = this.nextE && (this.nextE.dx * e.dx + this.nextE.dz * e.dz) < 0.5;
    const speed = turning && toEnd < this.slowZone ? this.turnSpeed : this.cruise;
    return { goal, speed };
  }

  /** @param {number} dt @param {{x:number, z:number, vx?:number, vz?:number}} t @param {(ax:number, az:number, bx:number, bz:number) => boolean} canSee */
  #pursueGoal(dt, t, canSee) {
    const b = this.body, g = this.graph;
    const d = Math.hypot(t.x - b.x, t.z - b.z);
    if (d < CONFIG.directRange && canSee(b.x, b.z, t.x, t.z)) {
      this.route = [];
      const lead = Math.min(CONFIG.leadTime, d / 20);
      return { goal: { x: t.x + (t.vx ?? 0) * lead, z: t.z + (t.vz ?? 0) * lead }, speed: this.cruise };
    }
    this.repathT -= dt;
    if (this.repathT <= 0 || !this.route.length) {
      this.repathT = CONFIG.repath;
      const from = g.nearestNode(b.x, b.z), to = g.nearestNode(t.x, t.z);
      this.route = g.path(from.id, to.id);
      // Already past the first node, on the way to the second? Don't turn back for it.
      while (this.route.length > 1) {
        const a = g.nodes[this.route[0]], c = g.nodes[this.route[1]];
        const len = Math.hypot(c.x - a.x, c.z - a.z), ux = (c.x - a.x) / len, uz = (c.z - a.z) / len;
        const along = ux * (b.x - a.x) + uz * (b.z - a.z), side = Math.abs(-uz * (b.x - a.x) + ux * (b.z - a.z));
        if (along <= 0 || side > CONFIG.onLeg) break;
        this.route.shift();
      }
    }
    while (this.route.length) {
      const n = g.nodes[this.route[0]];
      const d = Math.hypot(n.x - b.x, n.z - b.z);
      if (d > CONFIG.waypointReach) {
        // Slow down before a corner.
        const nx = this.route.length > 1 ? g.nodes[this.route[1]] : t;
        const inX = n.x - b.x, inZ = n.z - b.z, outX = nx.x - n.x, outZ = nx.z - n.z;
        const cos = (inX * outX + inZ * outZ) / (Math.hypot(inX, inZ) * Math.hypot(outX, outZ) || 1);
        const corner = cos < 0.7 && d < this.slowZone + 6;
        return { goal: n, speed: corner ? this.turnSpeed + 3 : this.cruise };
      }
      this.route.shift();
    }
    return { goal: t, speed: this.cruise };
  }

  /** Steer toward a point at a wanted speed; back up and retry when stuck. */
  #drive(dt, gx, gz, speed) {
    const b = this.body;
    const fwd = b.forwardSpeed;
    const diff = wrapAngle(Math.atan2(gz - b.z, gx - b.x) - b.angle);
    if (this.reverseT > 0) {
      this.reverseT -= dt;
      b.throttle = -1; b.steer = this.reverseSteer;
      return;
    }
    // Facing away from the goal at low speed: back up while turning (three-point turn).
    if (Math.abs(diff) > CONFIG.threePointAngle && Math.abs(fwd) < 4 && this.mode === 'pursue') {
      this.#startReverse(-Math.sign(diff));
      return;
    }
    b.steer = clamp(diff * CONFIG.steerGain, -1, 1);
    const want = speed * clamp(1.2 - Math.abs(diff) * 0.6, 0.35, 1);
    if (speed < 0.5) b.throttle = fwd > 0.3 ? -1 : 0;
    else if (fwd < want - 0.5) b.throttle = 1;
    else if (fwd > want + 1.5) b.throttle = -0.7;
    else b.throttle = 0.15;
    // Stuck against something: reverse with opposite lock.
    if (b.throttle > 0.5 && Math.abs(fwd) < 0.4) this.stuckT += dt; else this.stuckT = 0;
    if (this.stuckT > CONFIG.stuckTime) this.#startReverse(-Math.sign(diff || 1));
  }

  #startReverse(steer) {
    this.stuckT = 0;
    this.reverseT = CONFIG.reverseTime;
    this.reverseSteer = steer;
  }
}

/**
 * How much room is in front of a car: the forward distance to the nearest thing in its lane.
 * Things whose `owner` is this body (its own collision circles) are ignored.
 * @param {VehicleBody} b @param {{x:number, z:number, owner?:any}[]} things @param {number} range @param {number} halfWidth
 */
export function clearAhead(b, things, range, halfWidth) {
  const fx = Math.cos(b.angle), fz = Math.sin(b.angle);
  let best = range;
  for (const t of things) {
    if (t.owner === b) continue;
    if (t.y !== undefined && Math.abs(t.y - b.y) > LEVELS.headroom) continue; // on the bridge above / in the trench below
    const dx = t.x - b.x, dz = t.z - b.z;
    const f = dx * fx + dz * fz;
    if (f <= 0.5 || f >= best) continue;
    if (Math.abs(-dx * fz + dz * fx) < halfWidth) best = f;
  }
  return best;
}
