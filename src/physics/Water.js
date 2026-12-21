// @ts-check
/**
 * Water levels: permanent bodies (the Dead Sea) and flood zones that fill up during the Rain Flood.
 * levelAt() is the water surface height at a point (−Infinity where there is no water). Pure: no three.js.
 */

/** @typedef {{minX:number, maxX:number, minZ:number, maxZ:number}} Rect */

export const WATER = {
  /** Depths (m) that matter to things in the water. */
  wade: 0.35,        // cars slow down, people wade
  stall: 0.85,       // car engines drown
  float: 0.3,        // a kayak needs at least this much
  swim: 1.15,        // people float with their head this far above... well, roughly
};

export class Water {
  /** @param {{water: (Rect & {level:number, key:string, salty?:boolean})[], floodZones: (Rect & {depth:number, key:string})[]}} layout */
  constructor(layout) {
    this.bodies = layout.water.map((w) => ({ ...w }));
    this.zones = layout.floodZones.map((z) => ({ ...z }));
    /** 0 = dry, 1 = fully flooded. */
    this.flood = 0;
  }

  /** @param {number} f 0..1 */
  setFlood(f) { this.flood = Math.max(0, Math.min(1, f)); }

  /** Water surface height at (x, z). */
  levelAt(x, z) {
    let level = -Infinity;
    for (const b of this.bodies) if (inside(b, x, z)) level = Math.max(level, b.level);
    if (this.flood > 0.01) for (const zn of this.zones) if (inside(zn, x, z)) level = Math.max(level, zoneLevel(zn, this.flood));
    return level;
  }

  /** The permanent body at (x, z), if any (for jokes about floating in the Dead Sea). */
  bodyAt(x, z) { return this.bodies.find((b) => inside(b, x, z)) ?? null; }

  /** The flood zone at (x, z) while it holds water, or null. */
  floodZoneAt(x, z) {
    if (this.flood <= 0.01) return null;
    return this.zones.find((zn) => inside(zn, x, z)) ?? null;
  }

  /**
   * Flood current at (x, z) (m/s, x and z): the zone's `flow`, growing with the water (a trickle when it starts
   * filling, full strength at full depth). Zero outside the flood. Permanent bodies are still water.
   */
  currentAt(x, z) {
    const zn = this.floodZoneAt(x, z);
    if (!zn?.flow) return { x: 0, z: 0 };
    const k = Math.min(1, this.flood * FLOOD.flowRamp);
    return { x: zn.flow.x * k, z: zn.flow.z * k };
  }

  /** Current water surface rectangles (for rendering): permanent bodies + flood zones while flooding. */
  surfaces() {
    const out = this.bodies.map((b) => ({ ...b }));
    if (this.flood > 0.01) for (const z of this.zones) out.push({ ...z, level: zoneLevel(z, this.flood) });
    return out;
  }
}

/** A flood zone's surface: its floor (`base`, e.g. the sunken Ayalon) plus the flood depth. */
export const zoneLevel = (zn, flood) => (zn.base ?? 0) + zn.depth * flood;

/** Flood water's motion: how fast the current builds up, wave shape (meters, seconds), how floating things ride it. */
export const FLOOD = {
  flowRamp: 1.6,
  waves: [{ kx: 0.55, kz: 0.18, w: 1.7, a: 0.07 }, { kx: -0.21, kz: 0.47, w: 2.3, a: 0.06 }, { kx: 0.9, kz: -0.8, w: 3.1, a: 0.025 }],
  /** A floating thing sits this deep and leans this much per meter of wave slope. */
  draft: 0.12, lean: 0.9,
};

/** Wave height above the still surface at (x, z), time t (scaled by `calm`: 0 = flat, 1 = full waves). */
export function floodWave(x, z, t, calm = 1) {
  let h = 0;
  for (const w of FLOOD.waves) h += w.a * Math.sin(w.kx * x + w.kz * z - w.w * t);
  return h * calm;
}

/**
 * Where something floating sits: the surface plus the wave, minus its draft, and how it tilts (radians, from the
 * wave's slope along x and z). Pure, so the debris, the kayaks and the tests agree.
 */
export function floatPose(level, x, z, t, calm = 1) {
  const e = 0.25, y = floodWave(x, z, t, calm);
  const sx = (floodWave(x + e, z, t, calm) - floodWave(x - e, z, t, calm)) / (2 * e);
  const sz = (floodWave(x, z + e, t, calm) - floodWave(x, z - e, t, calm)) / (2 * e);
  return { y: level + y - FLOOD.draft, pitch: -sx * FLOOD.lean, roll: sz * FLOOD.lean };
}

/** @param {Rect} r */
function inside(r, x, z) { return x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ; }
