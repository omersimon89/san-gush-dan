// @ts-check
import { HOUSE } from '../data/houses.js';
import { ITEMS } from '../data/economy.js';
import { HE, fill } from '../ui/strings.he.js';

/**
 * The crew's homes (Avi's penthouse, Daniel's studio, Hezi's caravan): interiors with furniture, entered by their
 * door like any other interior. Inside, F at a piece of furniture:
 * - bed: rest — full health, the game saves, and that crew member wakes up here after the hospital;
 * - wardrobe: change into any clothes you've bought;
 * - locker: restock ammo and the chair stash (every HOUSE.lockerEvery seconds);
 * - phone: call the house's owner over (switch to them; they walk in the door).
 */
const CONFIG = { range: 1.5, arriveStep: 1.2 };

export class Safehouses {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    /** @type {{kind:string, x:number, z:number, owner:string, house:any}[]} */
    this.perks = [];
    for (const L of game.interiors.list) for (const p of /** @type {any} */ (L).perks ?? []) this.perks.push({ ...p, house: L });
    /** Crew id → the house they wake up in (after the hospital). */
    /** @type {Record<string, string>} */ this.home = {};
    /** @type {Record<string, number>} house → seconds until the locker is full again */ this.lockerT = {};
  }

  #near() {
    const p = this.game.crew.active;
    if (p.vehicle || p.down) return null;
    return this.perks.find((k) => Math.hypot(k.x - p.body.x, k.z - p.body.z) < CONFIG.range) ?? null;
  }

  prompt() {
    const k = this.#near();
    if (!k) return '';
    return fill(HE.houses.prompt[k.kind], { name: HE.characters[k.kind === 'phone' ? this.#callee(k) : k.owner].short });
  }

  /** Who the house phone calls: the owner, or (when the owner is the one calling) the next crew member. */
  #callee(k) {
    const crew = this.game.crew, me = crew.active;
    if (me.id !== k.owner) return k.owner;
    const i = crew.players.indexOf(me);
    return crew.players[(i + 1) % crew.players.length].id;
  }

  tryUse() {
    const k = this.#near();
    if (!k) return false;
    const g = this.game, p = g.crew.active, hud = g.hud;
    if (k.kind === 'bed') {
      p.health = p.character.maxHealth;
      this.home[p.id] = k.owner;
      this.#setSpawn(p, k.house);
      g.bus.emit('save:now');
      hud.setFade(0.6); setTimeout(() => hud.setFade(0), 700);
      hud.toast(fill(HE.houses.rested, { name: HE.characters[p.id].short }), 3500);
    } else if (k.kind === 'wardrobe') {
      g.shop.setOpen(true, this.#wardrobe());
    } else if (k.kind === 'locker') {
      const t = this.lockerT[k.owner] ?? 0;
      if (t > 0) { hud.toast(fill(HE.houses.lockerEmpty, { s: Math.ceil(t) })); return true; }
      g.weapons.arsenal.restock();
      g.crew.chairs = g.crew.maxChairs;
      this.lockerT[k.owner] = HOUSE.lockerEvery;
      hud.toast(HE.houses.restocked, 3000);
    } else if (k.kind === 'phone') {
      if (g.wanted.stars > 0) { hud.toast(HE.toasts.noSwitchWanted); return true; }
      const id = this.#callee(k), friend = g.crew.get(id);
      if (friend.vehicle) g.crew.getOff(friend, true);
      const at = k.house.inside;
      friend.body.place(at.x, at.z - CONFIG.arriveStep, at.angle);
      friend.body.y = g.colliders.groundHeight(at.x, at.z);
      g.crew.requestSwitch(id);
      hud.toast(fill(HE.houses.called, { name: HE.characters[id].short }), 3000);
    }
    return true;
  }

  /** Wake up in this house: the hospital respawn point becomes the house's entrance. */
  #setSpawn(p, L) {
    p.homeSpawn ??= { ...p.spawn };
    p.spawn = { x: L.inside.x, z: L.inside.z, angle: L.inside.angle };
  }

  /** Owned clothes as a menu. @returns {import('../ui/Shop.js').MenuProvider} */
  #wardrobe() {
    const g = this.game, st = g.stores, ids = Object.keys(ITEMS).filter((id) => ITEMS[id].kind === 'outfit' && st.outfits.has(id));
    return {
      title: HE.houses.wardrobe, hint: HE.houses.wardrobeHint, closeOnPick: true,
      balance: () => HE.characters[g.crew.active.id].short,
      lines: () => ids.map((id) => {
        const on = (st.worn[g.crew.active.id] ?? 'ownClothes') === id;
        return { name: HE.shops.items[id].name, desc: HE.shops.items[id].desc, status: on ? HE.shops.wearing : HE.shops.wear, state: on ? 'owned' : 'ok' };
      }),
      pick: (i) => { st.wear(g.crew.active, ids[i]); g.bus.emit('save:now'); return fill(HE.shops.wore, { name: HE.shops.items[ids[i]].name }); },
    };
  }

  /** @param {number} dt */
  update(dt) { for (const k of Object.keys(this.lockerT)) this.lockerT[k] = Math.max(0, this.lockerT[k] - dt); }

  /** Mini-map: the three front doors. */
  mapIcons() {
    return this.game.interiors.list.filter((L) => L.spec.house).map((L) => ({ x: L.door.x, z: L.door.z, icon: '🏠', target: false }));
  }

  toJSON() { return { home: this.home }; }

  load(d) {
    if (!d) return;
    for (const [id, owner] of Object.entries(d.home ?? {})) {
      const p = this.game.crew.get(id), L = this.game.interiors.list.find((I) => I.spec.house === owner);
      if (p && L) { this.home[id] = owner; this.#setSpawn(p, L); }
    }
  }
}
