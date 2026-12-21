// @ts-check
import { ITEMS, STORES } from '../data/economy.js';
import { Garage } from './Garage.js';
import { HE, fill } from '../ui/strings.he.js';

/**
 * Where money is spent: food at every kiosk on the map (and the Thursday market's stalls), clothes and gear at
 * counters inside the malls (data/interiors.js `stores`), garages on the street (layout `garages`).
 * F at a counter opens the menu overlay (the game pauses; 1–9 buys). Clothes recolor the active character and
 * are kept (bought once, worn any time); gear goes to the crew's arsenal; food heals or speeds you up.
 *
 * @typedef {{kind:string, x:number, z:number, y:number, r:number, garage?:any}} StoreSpot
 */
const CONFIG = { yTolerance: 1.6, round: 5 };

export class Stores {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    /** @type {StoreSpot[]} */
    this.spots = [];
    for (const k of game.layout.kiosks) this.spots.push({ kind: k.z > 1000 ? 'foodNoVat' : 'food', x: k.x, z: k.z, y: k.y ?? 0, r: STORES.range + 1.2 });
    for (const L of game.interiors.list) {
      for (const s of L.spec.stores ?? []) {
        const sh = L.shops[s.shop];
        if (sh) this.spots.push({ kind: s.kind, x: sh.x + Math.cos(sh.angle) * 1.3, z: sh.z + Math.sin(sh.angle) * 1.3, y: sh.y0, r: STORES.range });
      }
      // Carts in the atrium and the kiosk booths (world/layout/interiorDecor.js).
      for (const c of /** @type {any} */ (L).counters ?? []) this.spots.push({ kind: c.kind, x: c.x, z: c.z, y: 0, r: STORES.range + 0.4 });
    }
    this.garage = new Garage(game);
    for (const gz of game.layout.garages ?? []) this.spots.push({ kind: 'garage', x: gz.x, z: gz.z, y: 0, r: STORES.garageRange, garage: gz });
    /** Clothes the crew owns, and what each one wears (null = their own clothes). */
    this.outfits = new Set(['ownClothes']);
    /** @type {Record<string, string|null>} */
    this.worn = {};
  }

  /** The counter the active player can use now, or null. */
  #near() {
    const p = this.game.crew.active, v = p.vehicle;
    // On foot only: F in a car means "get out"; the garage serves your own car parked nearby (Garage.target).
    if (p.down || v) return null;
    const b = p.body;
    let best = null, bestD = Infinity;
    for (const s of this.spots) {
      const d = Math.hypot(b.x - s.x, b.z - s.z);
      if (d < s.r && d < bestD && Math.abs(b.y - s.y) < CONFIG.yTolerance) { best = s; bestD = d; }
    }
    return best;
  }

  prompt() {
    const s = this.#near();
    return s ? fill(HE.shops.prompt, { name: HE.shops.titles[s.kind] }) : '';
  }

  /** F: open the store's menu. */
  tryUse() {
    const s = this.#near();
    if (!s) return false;
    if (s.kind === 'garage' && !this.garage.target()) { this.game.hud.toast(HE.shops.noCar); return true; }
    this.game.shop.setOpen(true, this.#menu(s));
    return true;
  }

  /** Price at this store (Eilat: no VAT). */
  #price(id, kind) { return Math.round((ITEMS[id].price * STORES[kind].factor) / CONFIG.round) * CONFIG.round; }

  /** @param {StoreSpot} s @returns {import('../ui/Shop.js').MenuProvider} */
  #menu(s) {
    const g = this.game, ids = STORES[s.kind].items;
    return {
      title: HE.shops.titles[s.kind],
      hint: HE.shops.hint,
      balance: () => `<bdi>${g.wallet.money.toLocaleString('en-US')}</bdi> ₪`,
      lines: () => ids.map((id) => {
        const price = this.#price(id, s.kind), txt = HE.shops.items[id];
        const owned = ITEMS[id].kind === 'outfit' && this.outfits.has(id);
        const wearing = owned && (this.worn[g.crew.active.id] ?? 'ownClothes') === id;
        const status = wearing ? HE.shops.wearing : owned ? HE.shops.wear : this.garage.status(id) ?? fill(HE.shops.price, { n: price });
        const state = wearing || this.garage.status(id) ? 'owned' : owned || g.wallet.money >= price ? 'ok' : 'short';
        return { name: txt.name, desc: txt.desc, status, state };
      }),
      pick: (i) => this.#buy(ids[i], this.#price(ids[i], s.kind), s),
    };
  }

  /** @returns {string} the toast */
  #buy(id, price, s) {
    const g = this.game, it = ITEMS[id], p = g.crew.active, name = HE.shops.items[id].name;
    if (it.kind === 'outfit' && this.outfits.has(id)) { this.wear(p, id); return fill(HE.shops.wore, { name }); }
    if (it.kind === 'garage') {
      const why = this.garage.check(id);
      if (why) return why;
    }
    if (it.kind === 'food' && it.heal && p.health >= p.character.maxHealth && !it.boost) return HE.shops.full;
    if (!g.wallet.spend(price, id)) return HE.shops.short;
    if (it.kind === 'outfit') { this.outfits.add(id); this.wear(p, id); }
    else if (it.kind === 'gear') this.#gear(it, p);
    else if (it.kind === 'food') this.#eat(it, p);
    else this.garage.apply(id, s.garage);
    g.bus.emit('save:now');
    return fill(HE.shops.bought, { name, n: price });
  }

  #gear(it, p) {
    const g = this.game;
    if (it.weapon) g.weapons.arsenal.give(it.weapon, it.amount);
    if (it.chairs) g.crew.chairs = Math.min(g.crew.maxChairs, g.crew.chairs + it.chairs);
    if (it.armor) p.armor = Math.max(p.armor, it.armor);
  }

  #eat(it, p) {
    if (it.heal) p.health = Math.min(p.character.maxHealth, p.health + it.heal);
    if (it.boost) { p.coffeeT = it.boost.seconds; p.coffeeMul = it.boost.speed; }
  }

  /** Dress a crew member in an owned outfit ('ownClothes' = their own). */
  wear(p, id) {
    this.worn[p.id] = id === 'ownClothes' ? null : id;
    p.rig?.setOutfit?.(id === 'ownClothes' ? null : ITEMS[id].outfit);
  }

  /** @param {number} dt */
  update(dt) {
    for (const p of this.game.crew.players) {
      if (p.coffeeT <= 0) continue;
      p.coffeeT -= dt;
      p.speedMul = p.coffeeT > 0 ? Math.max(p.speedMul, p.coffeeMul ?? 1) : 1;
    }
  }

  sync() { /* counters are drawn by the world (kiosks, shopfronts, garage signs) */ }

  /** For the mini-map: one icon per store kind and place. */
  mapIcons() { return this.spots.filter((s) => s.kind !== 'food' && s.kind !== 'foodNoVat').map((s) => ({ x: s.x, z: s.z, kind: s.kind })); }

  toJSON() { return { outfits: [...this.outfits], worn: this.worn, garage: this.garage.toJSON() }; }

  load(d) {
    if (!d) return;
    for (const id of d.outfits ?? []) if (ITEMS[id]?.kind === 'outfit') this.outfits.add(id);
    for (const p of this.game.crew.players) { const id = d.worn?.[p.id]; if (id && this.outfits.has(id)) this.wear(p, id); }
    this.garage.load(d.garage);
  }
}
