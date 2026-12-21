// @ts-check
import { WANTED } from '../data/police.js';

/**
 * Heat and wanted stars. Crimes add heat; stars follow the heat thresholds.
 * While the police can see you the heat holds; once they lose you for a while it cools,
 * star by star. Pure logic. Emits 'wanted:changed' {stars, prev}, 'wanted:escaped' {stars}
 * and 'wanted:warning' {type}.
 *
 * Fairness rules (data/police.js):
 *  - a minor crime with no stars gets a warning first; only a second one within `warnWindow` counts;
 *  - the same crime can't count twice within `repeatCooldown` (one bump = one crime, not one per frame);
 *  - one crime raises you at most one star, and stars go up at most once per `starUpEvery` seconds.
 */
export class Wanted {
  /** @param {import('../core/EventBus.js').EventBus} [bus] @param {typeof WANTED} [cfg] */
  constructor(bus, cfg = WANTED) {
    this.bus = bus;
    this.cfg = cfg;
    this.heat = 0;
    this.stars = 0;
    this.unseenT = 0;
    this.peak = 0;       // highest stars in the current chase
    this.decayMul = 1;   // the Protekzia unlock doubles it
    this.time = 0;
    this.warnedAt = -Infinity;
    this.upAt = -Infinity;
    /** @type {Record<string, number>} when each crime type last counted */
    this.lastAt = {};
  }

  /** Searching = they lost sight of you and the stars are flashing. */
  get searching() { return this.stars > 0 && this.unseenT > 0.5; }

  /** Seconds unseen before the heat starts to cool. */
  get searchDelay() { return this.cfg.searchDelay + this.stars * this.cfg.searchPerStar; }

  /**
   * @param {keyof typeof WANTED.crimes} type @param {boolean} [witnessed] seen by police
   * @returns {boolean} whether it counted (a warning doesn't)
   */
  crime(type, witnessed = false) {
    const c = /** @type {{heat:number, needsWitness?:boolean, minor?:boolean}} */ (this.cfg.crimes[type]);
    if (!c || (c.needsWitness && !witnessed)) return false;
    if (this.time - (this.lastAt[type] ?? -Infinity) < this.cfg.repeatCooldown) return false;
    this.lastAt[type] = this.time;
    const th = this.cfg.thresholds;
    if (c.minor && this.stars === 0 && this.time - this.warnedAt > this.cfg.warnWindow) {
      // First offence: a warning. Some heat, never a star.
      this.warnedAt = this.time;
      this.heat = Math.min(this.heat + c.heat, th[0] * this.cfg.warnCap);
      this.bus?.emit('wanted:warning', { type });
      return false;
    }
    // At most one star per crime: the heat stops just past the next threshold.
    const cap = th[Math.min(this.stars, th.length - 1)] + this.cfg.overshoot;
    this.heat = Math.min(this.cfg.max, Math.max(this.heat, Math.min(this.heat + c.heat, cap)));
    this.unseenT = 0;
    this.#restar();
    this.bus?.emit('crime', { type });
    return true;
  }

  /** @param {number} dt @param {boolean} seen any police unit can see you */
  update(dt, seen, boost = 1) {
    this.time += dt;
    if (this.stars === 0) {
      this.heat = Math.max(0, this.heat - this.cfg.calmDecay * dt);
      this.unseenT = 0;
      this.#restar(); // a star held back by the escalation cooldown arrives now
      return;
    }
    if (seen) { this.unseenT = 0; this.#restar(); return; }
    this.unseenT += dt;
    if (this.unseenT > this.searchDelay) this.heat = Math.max(0, this.heat - this.cfg.decay * this.decayMul * boost * dt);
    this.#restar();
  }

  /**
   * Story beats: the police notice you, whatever you did. Wanted level goes to at least `stars`: one star now
   * (skipping the escalation cooldown) and the rest as usual, or all of them at once with `instant`
   * (trespassing on the airport's airside).
   */
  raiseTo(stars, instant = false) {
    const th = this.cfg.thresholds[Math.min(stars, this.cfg.thresholds.length) - 1];
    if (th === undefined || this.heat >= th) return;
    this.heat = th + 1;
    this.unseenT = 0;
    this.upAt = -Infinity;
    if (!instant) { this.#restar(); return; }
    const s = Math.min(stars, this.cfg.thresholds.length);
    this.upAt = this.time;
    this.peak = Math.max(this.peak, s);
    if (s > this.stars) this.#setStars(s);
  }

  /** Busted, hospital, or a fresh start: no reward. */
  clear() {
    this.heat = 0;
    this.peak = 0;
    this.unseenT = 0;
    this.#setStars(0);
  }

  #restar() {
    let s = 0;
    this.cfg.thresholds.forEach((th, i) => { if (this.heat >= th) s = i + 1; });
    const prev = this.stars;
    if (s === prev) return;
    if (s > prev) {
      // Escalation: one star at a time, with a breather in between.
      if (this.time - this.upAt < this.cfg.starUpEvery) return;
      s = prev + 1;
      this.upAt = this.time;
    }
    this.peak = Math.max(this.peak, s);
    this.#setStars(s);
    if (s === 0 && prev > 0) {
      this.bus?.emit('wanted:escaped', { stars: this.peak });
      this.peak = 0;
    }
  }

  /** @param {number} s */
  #setStars(s) {
    const prev = this.stars;
    this.stars = s;
    if (s !== prev) this.bus?.emit('wanted:changed', { stars: s, prev });
  }
}
