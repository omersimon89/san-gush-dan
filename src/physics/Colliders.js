// @ts-check
import { clamp } from '../core/math.js';

/**
 * Static collision world in the ground plane (x, z).
 * Boxes are solid AABBs with a height; pads are raised walkable ground (sidewalks, plazas).
 * Pure logic: no three.js, no DOM.
 */

/**
 * @typedef {{minX:number, maxX:number, minZ:number, maxZ:number, height:number, base?:number, tag?:string, only?:string}} Box
 *   only: blocks just that kind of mover (e.g. 'vehicle'); base: the box's bottom (bridge railings): movers far below pass under it
 */
/**
 * @typedef {{minX:number, maxX:number, minZ:number, maxZ:number, y:number, surface:string, override?:boolean, deck?:boolean,
 *   slope?:Slope, launch?:boolean}} Pad
 *   override: wins over every normal pad (pits, the seabed); deck: a bridge: only ground for movers already near its height;
 *   slope: a ramp (its height runs from y0 to y1 along one axis; `y` is the lower end); launch: a jump kicker (cars keep their climb)
 */
/** @typedef {{axis:'x'|'z', from:number, to:number, y0:number, y1:number}} Slope */

/** A pad's top at (x, z): its `y`, or for a ramp the height along its slope. @param {Pad} p */
export function padTop(p, x, z) {
  const s = p.slope;
  if (!s) return p.y;
  const t = clamp(((s.axis === 'x' ? x : z) - s.from) / (s.to - s.from), 0, 1);
  return s.y0 + (s.y1 - s.y0) * t;
}
/** @typedef {{x:number, z:number, hit:boolean, nx:number, nz:number}} Resolve */

/** Higher wins when pads overlap (a park path on a park lawn on a sidewalk ring). */
const SURFACE_PRIORITY = { sand: 0.5, sidewalk: 1, salt: 1.5, ice: 1.8, grass: 2, plaza: 3 };
const rank = (p) => (p.override ? 100 + p.y : SURFACE_PRIORITY[p.surface] ?? 0);
/** Levels: a mover more than `deckReach` below a deck is under the bridge; one more than `headroom` below a box's base passes under it. */
export const LEVELS = { deckReach: 1.5, headroom: 2.5 };
/** Is this pad ground for a mover at height `fromY`? */
const counts = (p, fromY) => !p.deck || fromY >= p.y - LEVELS.deckReach;

export class Colliders {
  constructor(cellSize = 12) {
    this.cell = cellSize;
    /** @type {Map<string, Box[]>} */ this.boxGrid = new Map();
    /** @type {Map<string, Pad[]>} */ this.padGrid = new Map();
    /** @type {Box[]} */ this.boxes = [];
    /** @type {Pad[]} */ this.pads = [];
    this.bounds = { minX: -Infinity, maxX: Infinity, minZ: -Infinity, maxZ: Infinity };
    /** @type {{levelAt:(x:number, z:number) => number} | null} optional water (floods, the Dead Sea) */
    this.water = null;
    /** @type {((x:number, z:number) => number) | null} hills (Carmel, Hermon), added under every pad */
    this.terrain = null;
    /** @type {((x:number, z:number) => string) | null} surface where there is no pad (fields, desert, snow) */
    this.background = null;
  }

  /** @param {Box} b */
  addBox(b) {
    this.boxes.push(b);
    this.#insert(this.boxGrid, b);
    return b;
  }

  /** Remove a box added earlier (temporary barriers, guard checkpoints). @param {Box} b */
  removeBox(b) {
    const i = this.boxes.indexOf(b);
    if (i < 0) return;
    this.boxes.splice(i, 1);
    for (const list of this.boxGrid.values()) {
      const k = list.indexOf(b);
      if (k >= 0) list.splice(k, 1);
    }
  }

  /** @param {Box} b */
  hasBox(b) { return this.boxes.includes(b); }

  /** @param {Pad} p */
  addPad(p) {
    this.pads.push(p);
    this.#insert(this.padGrid, p);
    return p;
  }

  setBounds(minX, maxX, minZ, maxZ) {
    this.bounds = { minX, maxX, minZ, maxZ };
  }

  /**
   * A walled-in place outside the map bounds (building interiors): the bounds don't push you out of it.
   * Its own boxes keep everyone in. @param {{minX:number, maxX:number, minZ:number, maxZ:number}} r
   */
  addFreeZone(r) { (this.freeZones ??= []).push(r); }

  /** Inside a free zone? */
  inFreeZone(x, z) {
    return !!this.freeZones?.some((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ);
  }

  /** @template {{minX:number,maxX:number,minZ:number,maxZ:number}} T @param {Map<string, T[]>} grid @param {T} item */
  #insert(grid, item) {
    const c = this.cell;
    for (let cx = Math.floor(item.minX / c); cx <= Math.floor(item.maxX / c); cx++) {
      for (let cz = Math.floor(item.minZ / c); cz <= Math.floor(item.maxZ / c); cz++) {
        const k = cx + ',' + cz;
        let list = grid.get(k);
        if (!list) grid.set(k, (list = []));
        list.push(item);
      }
    }
  }

  /** @template T @param {Map<string, T[]>} grid @returns {Set<T>} */
  #query(grid, minX, maxX, minZ, maxZ) {
    const c = this.cell;
    /** @type {Set<T>} */ const found = new Set();
    for (let cx = Math.floor(minX / c); cx <= Math.floor(maxX / c); cx++) {
      for (let cz = Math.floor(minZ / c); cz <= Math.floor(maxZ / c); cz++) {
        const list = grid.get(cx + ',' + cz);
        if (list) for (const it of list) found.add(it);
      }
    }
    return found;
  }

  /** @returns {Pad | null} the top-priority pad under a point (for a mover at height fromY: bridges above it don't count) */
  padAt(x, z, fromY = Infinity) {
    /** @type {Pad | null} */ let best = null;
    for (const p of this.#query(this.padGrid, x, x, z, z)) {
      if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ || !counts(p, fromY)) continue;
      if (!best || rank(p) > rank(best)) best = p;
    }
    return best;
  }

  /**
   * Ground height (0 = road level; override pads such as pits can go below it), plus the hills.
   * Movers pass their own height as `fromY`, so the Ayalon under a bridge is the trench floor, not the deck.
   */
  groundHeight(x, z, fromY = Infinity) {
    return this.padHeight(x, z, fromY) + (this.terrain ? this.terrain(x, z) : 0);
  }

  /** Pad height alone (relative to the terrain). */
  padHeight(x, z, fromY = Infinity) {
    let h = 0, o = -Infinity;
    for (const p of this.#query(this.padGrid, x, x, z, z)) {
      if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ || !counts(p, fromY)) continue;
      const y = padTop(p, x, z);
      if (p.override) o = Math.max(o, y); else h = Math.max(h, y);
    }
    return o > -Infinity ? o : h;
  }

  /** Water depth above the ground at (x, z) (0 when dry). */
  waterDepth(x, z, fromY = Infinity) {
    if (!this.water) return 0;
    return Math.max(0, this.water.levelAt(x, z) - this.groundHeight(x, z, fromY));
  }

  /** 'road' | 'sidewalk' | 'grass' | 'plaza' */
  surfaceAt(x, z, fromY = Infinity) {
    return this.padAt(x, z, fromY)?.surface ?? this.background?.(x, z) ?? 'road';
  }

  /**
   * Push a circle (center x,z radius r) out of every box taller than `feetY`, and out of the world bounds.
   * @returns {Resolve}
   */
  resolveCircle(x, z, r, feetY = 0, mask = '') {
    let hit = false, nx = 0, nz = 0;
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const b of this.#query(this.boxGrid, x - r, x + r, z - r, z + r)) {
        if (b.height <= feetY + 0.05 || (b.only && b.only !== mask)) continue;
        if (b.base !== undefined && feetY + LEVELS.headroom <= b.base) continue; // under a bridge railing
        const px = clamp(x, b.minX, b.maxX), pz = clamp(z, b.minZ, b.maxZ);
        const dx = x - px, dz = z - pz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        let ox, oz, depth;
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2);
          ox = dx / d; oz = dz / d; depth = r - d;
        } else {
          // Center is inside the box: leave through the nearest face.
          const l = x - b.minX, rr = b.maxX - x, t = z - b.minZ, bt = b.maxZ - z;
          const m = Math.min(l, rr, t, bt);
          if (m === l) { ox = -1; oz = 0; } else if (m === rr) { ox = 1; oz = 0; } else if (m === t) { ox = 0; oz = -1; } else { ox = 0; oz = 1; }
          depth = m + r;
        }
        x += ox * depth; z += oz * depth; nx += ox; nz += oz;
        hit = moved = true;
      }
      if (!moved) break;
    }
    const B = this.bounds;
    if (!(this.freeZones && this.inFreeZone(x, z))) {
      if (x - r < B.minX) { x = B.minX + r; nx += 1; hit = true; }
      if (x + r > B.maxX) { x = B.maxX - r; nx -= 1; hit = true; }
      if (z - r < B.minZ) { z = B.minZ + r; nz += 1; hit = true; }
      if (z + r > B.maxZ) { z = B.maxZ - r; nz -= 1; hit = true; }
    }
    const len = Math.hypot(nx, nz);
    if (len > 0) { nx /= len; nz /= len; }
    return { x, z, hit, nx, nz };
  }

  /**
   * March a 3D segment from A to B; returns the fraction [0..1] of the way before it enters a box
   * (used to pull the camera in front of walls).
   */
  segmentClearFraction(ax, ay, az, bx, by, bz, step = 0.4) {
    const len = Math.hypot(bx - ax, by - ay, bz - az);
    const n = Math.max(1, Math.ceil(len / step));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
      for (const b of this.#query(this.boxGrid, x, x, z, z)) {
        if (!b.only && y < b.height && y >= (b.base ?? -Infinity) && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return (i - 1) / n;
      }
    }
    return 1;
  }
}
