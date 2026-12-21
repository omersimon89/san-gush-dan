// @ts-check
import { WEAPONS } from '../data/weapons.js';

/**
 * PURE: the crew's shared weapons — what you own, ammo, the selected weapon, cooldowns, the Beach Speaker's battery.
 * No three, no DOM: testable in /tests.
 */
export class Arsenal {
  constructor(weapons = WEAPONS) {
    this.W = weapons;
    /** @type {Set<string>} */
    this.owned = new Set(weapons.starting);
    /** @type {Record<string, number>} */
    this.ammo = {};
    for (const id of weapons.order) this.ammo[id] = this.owned.has(id) ? weapons[id].start : 0;
    this.current = 'fists';
    this.cooldown = 0;
    this.battery = weapons.boxa.battery;
  }

  get spec() { return this.W[this.current]; }

  /** Owned weapons in wheel order. */
  list() { return this.W.order.filter((id) => this.owned.has(id)); }

  /** Q / Shift+Q. @param {1|-1} dir */
  cycle(dir = 1) {
    const l = this.list(), i = l.indexOf(this.current);
    this.current = l[(i + dir + l.length) % l.length];
    return this.current;
  }

  /** Number keys: slot n (0-based) in the full order; ignored if you don't own it. */
  select(n) {
    const id = this.W.order[n];
    if (!id || !this.owned.has(id)) return null;
    this.current = id;
    return id;
  }

  /** @param {number} dt */
  update(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const B = this.W.boxa;
    this.battery = Math.min(B.battery, this.battery + B.recharge * dt);
  }

  /** Can the current weapon fire right now? 'ok' | 'cooldown' | 'empty' */
  ready() {
    if (this.cooldown > 0) return 'cooldown';
    const s = this.spec;
    if (this.current === 'boxa') return this.battery >= s.cost ? 'ok' : 'empty';
    return this.ammo[this.current] > 0 ? 'ok' : 'empty';
  }

  /** Spend one shot. Returns false (and spends nothing) if not ready. */
  fire() {
    if (this.ready() !== 'ok') return false;
    const s = this.spec;
    this.cooldown = s.cooldown;
    if (this.current === 'boxa') this.battery -= s.cost;
    else if (Number.isFinite(this.ammo[this.current])) this.ammo[this.current]--;
    return true;
  }

  /** A weapons pickup: you own the weapon and get its pickup ammo (capped). */
  give(id, amount = this.W[id].pickup) {
    const s = this.W[id];
    if (!this.owned.has(id)) { this.owned.add(id); if (!Number.isFinite(s.ammo)) this.ammo[id] = Infinity; }
    if (Number.isFinite(s.ammo)) this.ammo[id] = Math.min(s.ammo, (this.ammo[id] || 0) + amount);
  }

  /** The chair pickup in the world: a bit of everything you could use. Returns the ids that got ammo. */
  restock() {
    const got = [];
    for (const id of this.W.order) {
      const s = this.W[id];
      if (!s.pickup) continue;
      const before = this.ammo[id];
      this.give(id, s.pickup);
      if (this.ammo[id] !== before) got.push(id);
    }
    return got;
  }

  /** Debug: everything, full. */
  giveAll() {
    for (const id of this.W.order) { this.owned.add(id); this.ammo[id] = this.W[id].ammo; }
    this.battery = this.W.boxa.battery;
  }

  toJSON() {
    const ammo = {};
    for (const id of this.list()) if (Number.isFinite(this.ammo[id])) ammo[id] = this.ammo[id];
    return { owned: this.list(), ammo, current: this.current };
  }

  /** @param {any} d */
  load(d) {
    if (!d || !Array.isArray(d.owned)) return;
    for (const id of d.owned) if (this.W[id]) this.owned.add(id);
    for (const [id, n] of Object.entries(d.ammo ?? {})) if (this.W[id] && Number.isFinite(n)) this.ammo[id] = Math.min(this.W[id].ammo, n);
    if (this.owned.has(d.current)) this.current = d.current;
  }
}
