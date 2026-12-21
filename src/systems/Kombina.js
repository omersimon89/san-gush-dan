// @ts-check
/**
 * The crew's Kombina: a spendable meter (0..max) plus lifetime earnings that decide the tier title.
 * Pure logic. Emits 'kombina:earn' and 'kombina:tier' on the bus if one is given.
 */
export const KOMBINA = {
  max: 100,
  start: 40,
  tiers: [0, 150, 400, 900], // lifetime thresholds → HE.kombinaTiers
};

export class Kombina {
  /** @param {import('../core/EventBus.js').EventBus} [bus] */
  constructor(bus) {
    this.bus = bus;
    this.points = KOMBINA.start;
    this.lifetime = 0;
  }

  get fraction() { return this.points / KOMBINA.max; }

  get tier() {
    let t = 0;
    KOMBINA.tiers.forEach((th, i) => { if (this.lifetime >= th) t = i; });
    return t;
  }

  /** @param {number} n @param {string} [reason] */
  earn(n, reason = '') {
    if (n <= 0) return;
    const before = this.tier;
    this.points = Math.min(KOMBINA.max, this.points + n);
    this.lifetime += n;
    this.bus?.emit('kombina:earn', { n, reason });
    if (this.tier > before) this.bus?.emit('kombina:tier', { tier: this.tier });
  }

  /** @param {number} n @returns {boolean} whether it could be paid */
  spend(n) {
    if (this.points < n) return false;
    this.points -= n;
    return true;
  }
}
