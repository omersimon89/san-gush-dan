// @ts-check
/**
 * The cable car's two cabins as a jig-back tramway (pure, no three): cabin 0 runs on track 0 and cabin 1 on track 1,
 * always opposite each other, so when they rest one is at each station. They rest `wait` seconds, then cross in
 * `duration(L)` seconds on a trapezoid speed profile (gentle start and stop). Boarding a resting cabin sends both at once.
 * `u` is cabin 0's place along its track (0 = lower station … 1 = summit); cabin 1 is at 1 − u.
 */
export const SHUTTLE = { speed: 12, ease: 4, wait: 14 };

export class Shuttle {
  /** @param {number} length the track's length (m) @param {Partial<typeof SHUTTLE>} [cfg] */
  constructor(length, cfg = {}) {
    this.cfg = { ...SHUTTLE, ...cfg };
    this.length = length;
    this.u = 0;
    this.prevU = 0;
    /** @type {'rest'|'move'} */ this.state = 'rest';
    this.t = 0;
    this.from = 0;
    /** Set for one step when the cabins arrive. */
    this.arrived = false;
  }

  /** Seconds for one crossing. */
  get duration() { return this.length / this.cfg.speed + this.cfg.ease; }

  /** Which cabin rests at a station ('lower' | 'upper'), or -1 while they move. @param {'lower'|'upper'} at */
  cabinAt(at) {
    if (this.state !== 'rest') return -1;
    const c0Low = this.u < 0.5;
    return at === 'lower' ? (c0Low ? 0 : 1) : (c0Low ? 1 : 0);
  }

  /** Where a cabin is along its track (0 lower … 1 summit). @param {0|1} c */
  posOf(c, u = this.u) { return c === 0 ? u : 1 - u; }

  /** Seconds until the cabins next stand at the stations (0 when they're there now). */
  eta() {
    return this.state === 'rest' ? 0 : Math.max(0, this.duration - this.t);
  }

  /** Board: a resting shuttle leaves now. @returns {boolean} whether it left */
  depart() {
    if (this.state !== 'rest') return false;
    this.state = 'move';
    this.t = 0;
    this.from = this.u;
    return true;
  }

  /** @param {number} dt */
  step(dt) {
    this.prevU = this.u;
    this.arrived = false;
    this.t += dt;
    if (this.state === 'rest') {
      if (this.t >= this.cfg.wait) this.depart();
      return;
    }
    const D = this.duration, f = travelled(this.t, D, this.cfg.ease) / (D - this.cfg.ease); // 0..1
    const to = this.from < 0.5 ? 1 : 0;
    this.u = this.from + (to - this.from) * Math.min(1, f);
    if (this.t >= D) { this.u = to; this.state = 'rest'; this.t = 0; this.arrived = true; }
  }

  /** Cabin speed (m/s) right now. */
  speed() {
    if (this.state !== 'move') return 0;
    const { ease, speed } = this.cfg, D = this.duration, t = this.t;
    return speed * Math.min(1, t / ease, Math.max(0, D - t) / ease);
  }
}

/**
 * Distance covered (in units of "seconds at full speed") after t of a crossing that takes D, with `ease`-second
 * linear speed ramps at both ends (so the total is D − ease).
 */
function travelled(t, D, ease) {
  const t1 = Math.min(t, D);
  if (t1 <= ease) return (t1 * t1) / (2 * ease);
  if (t1 <= D - ease) return ease / 2 + (t1 - ease);
  const r = D - t1;
  return D - ease - (r * r) / (2 * ease);
}
