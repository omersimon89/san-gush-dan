// @ts-check
/**
 * Saving to localStorage: Kombina, unlocks, finished missions, who you were playing, sound on/off.
 * Positions are not saved: you always wake up at the crew's usual spots. Saves on mission complete,
 * on purchases, and every minute.
 */
const KEY = 'sanGushDan.save.v1';
const CONFIG = { every: 60 };

/** @typedef {{v:1, kombina:{points:number, lifetime:number}, unlocks:string[], missions:{done:string[]}, active:string, muted:boolean, arsenal?:any, extra?:Record<string, any>}} SaveData */

export class Save {
  /** @param {any} game @param {Storage|null} [storage] */
  constructor(game, storage = safeStorage()) {
    this.game = game;
    this.storage = storage;
    this.t = CONFIG.every;
    const later = () => this.write();
    game.bus.on('mission:done', later);
    game.bus.on('unlock:bought', later);
    game.bus.on('save:now', later); // store purchases, finished jobs, resting at a safehouse
  }

  /** @returns {SaveData|null} */
  read() {
    try {
      const raw = this.storage?.getItem(KEY);
      const d = raw ? JSON.parse(raw) : null;
      return d && d.v === 1 ? d : null;
    } catch { return null; }
  }

  /** Put the saved state into the game. Returns whether there was a save. */
  load() {
    const d = this.read(), g = this.game;
    if (!d) return false;
    g.kombina.points = Math.max(0, d.kombina?.points ?? g.kombina.points);
    g.kombina.lifetime = Math.max(g.kombina.points, d.kombina?.lifetime ?? 0);
    for (const id of d.unlocks ?? []) g.unlocks.restore(id);
    g.missions.load(d.missions ?? {});
    g.weapons?.arsenal.load(d.arsenal);
    if (d.active && d.active !== g.crew.active.id) g.crew.setActive?.(d.active);
    g.sound?.setMuted(!!d.muted);
    // Later systems (wallet, wardrobe, garage, safehouses…) save themselves under their own key.
    for (const [k, s] of Object.entries(g.saveables ?? {})) s.load(d.extra?.[k]);
    return true;
  }

  write() {
    const g = this.game;
    /** @type {SaveData} */
    const d = {
      v: 1,
      kombina: { points: Math.floor(g.kombina.points), lifetime: Math.floor(g.kombina.lifetime) },
      unlocks: [...g.unlocks.owned],
      missions: g.missions.save(),
      active: g.crew.active.id,
      arsenal: g.weapons?.arsenal.toJSON(),
      muted: !!g.sound?.muted,
      extra: Object.fromEntries(Object.entries(g.saveables ?? {}).map(([k, s]) => [k, s.toJSON()])),
    };
    try { this.storage?.setItem(KEY, JSON.stringify(d)); } catch { /* private mode, quota: play on */ }
  }

  /** Delete the save (new game). */
  wipe() { try { this.storage?.removeItem(KEY); } catch { /* ignore */ } }

  /** @param {number} dt */
  update(dt) { if ((this.t -= dt) <= 0) { this.t = CONFIG.every; this.write(); } }
}

function safeStorage() { try { return window.localStorage; } catch { return null; } }
