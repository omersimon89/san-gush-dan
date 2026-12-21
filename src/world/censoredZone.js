// @ts-check
/**
 * Petah Tikva's two faces (pure: no three, no DOM). From outside it's an ordinary city; crossing its boundary
 * (on foot, driving, or flying low) reveals the hidden layer. Leaving needs a few meters past the edge
 * (hysteresis), so standing on the line doesn't flicker. `reveal` eases 0 → 1 on the way in and back on the way out:
 * volcanoes rise as the facades they replace sink, UFOs come down; at 0 only the normal city is drawn,
 * at 1 only the hidden one.
 */
export const ZONE = {
  exitMargin: 6,   // meters past the boundary before it counts as leaving
  ceiling: 40,     // flying higher than this above the ground = overhead, not inside
  exitCeiling: 55, // and once inside, you're out above this
  revealTime: 1.2, hideTime: 0.8,
};

/** @typedef {{minX:number, maxX:number, minZ:number, maxZ:number}} Rect */
/** @typedef {{x:number, z:number, height?:number, indoor?:boolean}} Where height = meters above the ground */

/** Is (x, z) at `height` inside the zone, given whether it was inside a moment ago? @param {Rect} r @param {Where} w @param {boolean} was */
export function insideZone(r, w, was) {
  if (w.indoor) return false;
  const m = was ? ZONE.exitMargin : 0, ceil = was ? ZONE.exitCeiling : ZONE.ceiling;
  return (w.height ?? 0) < ceil && w.x >= r.minX - m && w.x <= r.maxX + m && w.z >= r.minZ - m && w.z <= r.maxZ + m;
}

export class ZoneState {
  /** @param {Rect} rect */
  constructor(rect) {
    this.rect = rect;
    this.inside = false;
    this.reveal = 0;
  }

  /**
   * One logic step. Returns 'enter' / 'leave' on the step the boundary is crossed, else null.
   * @param {number} dt @param {Where} w
   * @returns {'enter'|'leave'|null}
   */
  update(dt, w) {
    const now = insideZone(this.rect, w, this.inside);
    const ev = now === this.inside ? null : now ? 'enter' : 'leave';
    this.inside = now;
    const r = now ? this.reveal + dt / ZONE.revealTime : this.reveal - dt / ZONE.hideTime;
    this.reveal = r > 0.999 ? 1 : r < 0.001 ? 0 : r; // land exactly on 0 / 1 (float steps never quite do)
    return ev;
  }

  /** Smoothstepped reveal for scaling things. */
  get ease() { const r = this.reveal; return r * r * (3 - 2 * r); }
}

/** Acid rain inside the zone: a light burn every few seconds for anyone out in the open. */
export const ACID = { first: 2, every: 2.5, damage: 3 };

/**
 * The acid-rain damage clock. Only ticks while inside and exposed (not in a vehicle, not indoors); taking
 * shelter resets it, so stepping back out gives a short grace before the next burn.
 */
export class AcidRain {
  constructor() { this.t = ACID.first; }

  /** @param {number} dt @param {boolean} inside fully in the zone @param {boolean} exposed out in the open @returns {number} damage this step */
  update(dt, inside, exposed) {
    if (!inside || !exposed) { this.t = ACID.first; return 0; }
    this.t -= dt;
    if (this.t > 0) return 0;
    this.t += ACID.every;
    return ACID.damage;
  }
}

/**
 * Show / hide the two layers for a reveal amount (works on any objects with `visible` / `scale`).
 * @param {{normal:{visible:boolean}, hidden:{visible:boolean}, facades?:{scale:{y:number}}[], rising?:{scale:{y:number}}[]}} view
 * @param {number} reveal 0..1
 */
export function applyZoneVisibility(view, reveal) {
  const e = reveal * reveal * (3 - 2 * reveal);
  view.hidden.visible = reveal > 0;
  view.normal.visible = reveal < 1;
  for (const f of view.facades ?? []) f.scale.y = Math.max(1e-3, 1 - e);
  for (const v of view.rising ?? []) v.scale.y = Math.max(1e-3, e);
}
