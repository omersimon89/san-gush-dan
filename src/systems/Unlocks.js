// @ts-check
import { UNLOCKS } from '../data/unlocks.js';

/**
 * Kombina shop purchases. Pure: what's owned and whether something can be bought.
 * Effects are applied by whoever listens to 'unlock:bought' { id }.
 */
export class Unlocks {
  /** @param {import('./Kombina.js').Kombina} kombina @param {import('../core/EventBus.js').EventBus} [bus] */
  constructor(kombina, bus) {
    this.kombina = kombina;
    this.bus = bus;
    /** @type {Set<string>} */
    this.owned = new Set();
    this.list = UNLOCKS;
  }

  /** @param {string} id */
  has(id) { return this.owned.has(id); }

  /** @param {string} id @returns {'ok'|'owned'|'tier'|'points'|'unknown'} */
  check(id) {
    const u = this.list.find((x) => x.id === id);
    if (!u) return 'unknown';
    if (this.owned.has(id)) return 'owned';
    if (this.kombina.tier < u.tier) return 'tier';
    if (this.kombina.points < u.cost) return 'points';
    return 'ok';
  }

  /** Owned from a saved game: no cost; effects re-applied via 'unlock:restored' { id }. @param {string} id */
  restore(id) {
    if (this.owned.has(id) || !this.list.some((x) => x.id === id)) return;
    this.owned.add(id);
    this.bus?.emit('unlock:restored', { id });
  }

  /** @param {string} id */
  buy(id) {
    const r = this.check(id);
    if (r !== 'ok') return r;
    const u = /** @type {import('../data/unlocks.js').UnlockDef} */ (this.list.find((x) => x.id === id));
    this.kombina.spend(u.cost);
    this.owned.add(id);
    this.bus?.emit('unlock:bought', { id });
    return 'ok';
  }
}
