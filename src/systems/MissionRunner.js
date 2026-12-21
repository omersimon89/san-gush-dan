// @ts-check
/**
 * Runs one mission's steps (see data/missions.js). Pure logic: the game feeds it a snapshot of the world every step
 * and applies the actions it asks for (play a dialogue, raise the wanted level, start a world event).
 */

/**
 * @typedef {{x:number, z:number, onFoot:boolean, vehicle:string|null, stars:number, keepHealth:number|null, car?:boolean}} WorldView
 *   car: in something with four wheels and seats for a passenger (jobs' taxi steps: `car: true`)
 * @typedef {{type:'talk', lines:string} | {type:'wanted', stars:number} | {type:'event', start:string}} Action
 * @typedef {'running'|'done'|'failed'} State
 */

export class MissionRunner {
  /** @param {any} mission @param {Record<string, {x:number, z:number}>} places */
  constructor(mission, places) {
    this.mission = mission;
    this.places = places;
    this.i = -1;
    /** @type {State} */
    this.state = 'running';
    /** @type {string|null} */
    this.failReason = null;
    /** @type {number|null} seconds left on the current step */
    this.timer = null;
    this.waitT = 0;
    this.countN = 0;
    this.talkDone = false;
    /** @type {Action[]} */
    this.actions = [];
    this.#next();
  }

  get step() { return this.mission.steps[this.i]; }

  /** Where the current step wants you (or null). */
  target() {
    const s = this.step;
    return s && (s.type === 'goto' || s.type === 'wait') ? this.places[s.at] ?? null : null;
  }

  /** A bus event happened (for count steps). @param {string} name @param {any} data */
  notify(name, data) {
    const s = this.step;
    if (this.state === 'running' && s?.type === 'count' && s.event === name && (!s.target || data?.target === s.target)) this.countN++;
  }

  /** The dialogue of a talk step has finished. */
  talkFinished() { if (this.step?.type === 'talk') this.talkDone = true; }

  /** @param {string} reason */
  fail(reason) {
    if (this.state !== 'running') return;
    this.state = 'failed';
    this.failReason = reason;
  }

  /** Actions requested since the last call. */
  takeActions() { const a = this.actions; this.actions = []; return a; }

  #next() {
    this.i++;
    const s = this.step;
    if (!s) { this.state = 'done'; return; }
    this.timer = s.time ?? null;
    this.waitT = 0; this.countN = 0; this.talkDone = false;
    if (s.type === 'talk') this.actions.push({ type: 'talk', lines: s.lines });
    if (s.type === 'wanted') this.actions.push({ type: 'wanted', stars: s.stars });
    if (s.type === 'event') this.actions.push({ type: 'event', start: s.start });
  }

  /** @param {number} dt @param {WorldView} w */
  update(dt, w) {
    if (this.state !== 'running') return;
    const keep = this.mission.keep;
    if (keep && w.keepHealth !== null && w.keepHealth < keep.minHealth) { this.fail('vehicle'); return; }
    if (this.timer !== null && (this.timer -= dt) <= 0) { this.timer = 0; this.fail('time'); return; }
    const s = this.step, t = this.target();
    const inside = t ? Math.hypot(w.x - t.x, w.z - t.z) <= (s.r ?? 4) : false;
    const how = (!s.foot || w.onFoot) && (!s.vehicle || w.vehicle === s.vehicle) && (!s.car || !!w.car);
    let done = false;
    switch (s.type) {
      case 'talk': done = this.talkDone; break;
      case 'goto': done = inside && how; break;
      case 'wait':
        this.waitT = inside && (!s.car || !!w.car) ? this.waitT + dt : 0;
        done = this.waitT >= s.seconds;
        break;
      case 'mount': done = w.vehicle === s.vehicle; break;
      case 'wanted': done = w.stars >= s.stars; break;
      case 'escape': done = w.stars === 0; break;
      case 'count': done = this.countN >= s.n; break;
      case 'event': done = true; break;
    }
    if (done) this.#next();
  }
}
