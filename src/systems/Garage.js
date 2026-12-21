// @ts-check
import { ITEMS, UPGRADES, PAINTS } from '../data/economy.js';
import { VEHICLES } from '../data/vehicles.js';
import { Vehicle } from '../entities/Vehicle.js';
import { HE } from '../ui/strings.he.js';

/**
 * The garage's work (Stores opens its menu): repairs for whatever you drove in, and for the crew's own vehicles
 * engine / tires / armor upgrades and a paint job, plus a car of your own (one per crew member), parked at the
 * garage where you bought it. Upgrades and paint are saved per owner and re-applied on load.
 */
const CONFIG = { reach: 14 };

export class Garage {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    /** @type {Record<string, string[]>} upgrades per owner (crew id) */
    this.upgrades = {};
    /** @type {Record<string, string>} paint per owner */
    this.paint = {};
    /** @type {Record<string, {x:number, z:number, angle:number}>} bought cars per owner: where they're parked */
    this.cars = {};
  }

  /** The vehicle to work on: the one you're in, else your own one parked nearby. */
  target() {
    const g = this.game, p = g.crew.active;
    if (p.vehicle && !p.vehicle.plane) return p.vehicle;
    // A crew car parked nearby: your own first, else any of the crew's (they share everything else too).
    const near = g.vehicles.filter((v) => v.owner && v.role === 'crew' && !v.driver && Math.hypot(v.body.x - p.body.x, v.body.z - p.body.z) < CONFIG.reach);
    return near.find((v) => v.owner === p.id) ?? near[0] ?? null;
  }

  /** Menu status for already-installed upgrades (null = show the price). @param {string} id */
  status(id) {
    const it = ITEMS[id];
    if (it?.kind !== 'garage') return null;
    const v = this.target();
    if (it.upgrade && v?.owner && this.upgrades[v.owner]?.includes(it.upgrade)) return HE.shops.installed;
    if (it.car && this.cars[this.game.crew.active.id]) return HE.shops.haveCar;
    return null;
  }

  /** Why this can't be bought right now ('' = it can). @param {string} id */
  check(id) {
    const it = ITEMS[id], v = this.target();
    if (it.car) return this.cars[this.game.crew.active.id] ? HE.shops.haveCar : '';
    if (!v) return HE.shops.noCar;
    if (it.repair && v.body.health >= v.spec.maxHealth) return HE.shops.noDamage;
    if ((it.upgrade || it.paint) && !v.owner) return HE.shops.ownOnly;
    if (it.upgrade && this.upgrades[v.owner]?.includes(it.upgrade)) return HE.shops.installed;
    return '';
  }

  /** @param {string} id @param {{x:number, z:number, angle:number}} spot the garage */
  apply(id, spot) {
    const it = ITEMS[id], v = this.target(), p = this.game.crew.active;
    if (it.repair && v) v.body.health = v.spec.maxHealth;
    if (it.upgrade && v) { (this.upgrades[v.owner] ??= []).push(it.upgrade); this.#upgrade(v, it.upgrade); }
    if (it.paint && v) {
      const now = this.paint[v.owner], i = (PAINTS.indexOf(now) + 1) % PAINTS.length;
      this.paint[v.owner] = PAINTS[i];
      v.baseColor.set(PAINTS[i]);
    }
    if (it.car) {
      const at = { x: spot.x, z: spot.z, angle: spot.angle ?? 0 };
      this.cars[p.id] = at;
      this.#spawnCar(p.id, at);
    }
  }

  #upgrade(v, key) {
    const s = v.spec;
    for (const [k, mul] of Object.entries(UPGRADES[key])) if (typeof s[k] === 'number') s[k] *= mul;
    if (key === 'armor') v.body.health = s.maxHealth;
  }

  #spawnCar(owner, at) {
    const g = this.game;
    const v = new Vehicle(VEHICLES.sedan, { x: at.x, z: at.z, angle: at.angle, owner, color: this.paint[`car:${owner}`] }, g.renderer.scene);
    v.bought = true;
    g.vehicles.push(v);
    return v;
  }

  toJSON() { return { upgrades: this.upgrades, paint: this.paint, cars: this.cars }; }

  load(d) {
    if (!d) return;
    const g = this.game;
    this.paint = d.paint ?? {};
    this.cars = d.cars ?? {};
    for (const [owner, at] of Object.entries(this.cars)) this.#spawnCar(owner, at);
    this.upgrades = {};
    for (const [owner, list] of Object.entries(d.upgrades ?? {})) {
      for (const key of list) {
        if (!UPGRADES[key]) continue;
        (this.upgrades[owner] ??= []).push(key);
        for (const v of g.vehicles) if (v.owner === owner && v.role === 'crew') this.#upgrade(v, key);
      }
    }
    for (const v of g.vehicles) if (v.owner && this.paint[v.owner] && v.role === 'crew') v.baseColor.set(this.paint[v.owner]);
  }
}
