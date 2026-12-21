// @ts-check
/**
 * A queue (pure: no three, no DOM, tested in /tests). Members are ids in order, front first. Every `serveEvery`
 * seconds the front one is served and leaves; everyone behind moves up a slot. Anyone can join at the back, or drop
 * out (knocked over: they lose their place). Slots are laid out in pairs along a line.
 */
export class QueueLine {
  /** @param {{serveEvery:number, rows:number, spacing:number, rowStep:number}} cfg */
  constructor(cfg) {
    this.cfg = cfg;
    /** @type {number[]} */ this.members = [];
    this.t = 0;
  }

  get length() { return this.members.length; }

  /** @param {number} id */
  join(id) { if (!this.members.includes(id)) this.members.push(id); return this.members.length - 1; }

  /** @param {number} id */
  remove(id) { const i = this.members.indexOf(id); if (i >= 0) this.members.splice(i, 1); return i >= 0; }

  /** Slot index of a member (0 = front), or -1. @param {number} id */
  slotOf(id) { return this.members.indexOf(id); }

  /** Advance the clock; returns the id served this step (they've left the line), or null. @param {number} dt */
  update(dt) {
    this.t += dt;
    if (this.t < this.cfg.serveEvery || !this.members.length) return null;
    this.t = 0;
    return /** @type {number} */ (this.members.shift());
  }

  /**
   * Where slot `i` is, in queue coordinates: `along` from the door (meters, growing away from it) and `across`
   * (meters from the first row, growing toward the street).
   * @param {number} i
   */
  slot(i) {
    const C = this.cfg;
    return { along: 1 + Math.floor(i / C.rows) * C.spacing, across: (i % C.rows) * C.rowStep };
  }

  /** How long the line is (meters along) for n people. @param {number} n */
  span(n) { return 1 + Math.ceil(n / this.cfg.rows) * this.cfg.spacing; }
}
