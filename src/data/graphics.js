// @ts-check
/**
 * Graphics settings: quality levels (O cycles them, saved in localStorage), tone mapping, fog, sky, bloom and
 * the dusk lights. Everything the renderer, sky, post-processing and procedural textures tune lives here.
 */

/**
 * @typedef {{ pixelRatio:number, shadowMap:number, shadowSize:number, bloom:boolean, msaa:number, envMap:boolean, clouds:boolean }} QualityLevel
 */

export const GRAPHICS = {
  storageKey: 'sgd.quality',
  defaultQuality: 'medium',
  phoneQuality: 'low', // the default on phones and tablets
  levels: /** @type {const} */ (['low', 'medium', 'high']),
  /** @type {Record<string, QualityLevel>} pixelRatio is a cap (never above the screen's own); it is the most expensive knob. */
  quality: {
    low: { pixelRatio: 1, shadowMap: 1024, shadowSize: 48, bloom: false, msaa: 0, envMap: true, clouds: false },
    medium: { pixelRatio: 1, shadowMap: 2048, shadowSize: 64, bloom: true, msaa: 2, envMap: true, clouds: true },
    high: { pixelRatio: 1.5, shadowMap: 4096, shadowSize: 84, bloom: true, msaa: 4, envMap: true, clouds: true },
  },
  /** ACES filmic, balanced for the bright Israeli noon. */
  exposure: 1.0,
  /** Shadow box: pushed this share of its half-size ahead of the camera, so what you look at gets the texels. */
  shadowAhead: 0.45, shadowFar: 320, sunDistance: 140,
  /** UnrealBloomPass: only HDR-bright pixels (lamps, neon, lava, UFOs, the sun disc) glow. resolution = screen × scale. */
  bloom: { strength: 0.42, radius: 0.55, threshold: 1.05, scale: 0.5 },
  /** FogExp2 density at noon (rain and Petah Tikva thicken it). */
  fog: { color: '#d3eaf4', density: 0.0026 },
  sky: {
    top: '#3f97dc', horizon: '#cfe8f4', ground: '#b8b0a0', sunColor: '#fff0d2', sunDisc: 0.9994,
    cloudCover: 0.42, cloudColor: '#ffffff', cloudSpeed: 0.006,
    /** Regenerate the environment map from the sky at most this often while the mood changes (seconds). */
    envEvery: 0.6,
  },
  /** How strongly the environment map lights PBR materials (the hemisphere light does the rest). */
  env: { facade: 0.35, glass: 1.1, water: 0.7, car: 0.9, road: 0.08 },
  /** Emissive "night" share at each mood: windows, street lamps, headlights. 0 at noon. */
  dusk: { sunset: 1, rain: 0.55, toxic: 0.8, windows: 1.25, lamps: 3.2, lampsNoon: 0.25, headlights: 2.4, headlightsNoon: 0.5 },
};

/** The saved quality level (or this device's default). */
export function loadQuality() {
  try {
    const q = localStorage.getItem(GRAPHICS.storageKey);
    if (q && q in GRAPHICS.quality) return q;
  } catch { /* storage blocked */ }
  return globalThis.matchMedia?.('(pointer: coarse)').matches ? GRAPHICS.phoneQuality : GRAPHICS.defaultQuality;
}

/** @param {string} q */
export function saveQuality(q) {
  try { localStorage.setItem(GRAPHICS.storageKey, q); } catch { /* storage blocked */ }
}

/** The next level after `q` (wraps). @param {string} q */
export function nextQuality(q) {
  const L = GRAPHICS.levels, i = L.indexOf(/** @type {any} */ (q));
  return L[(i + 1) % L.length];
}

/**
 * How lit the night-time emissives are for a mood (0 noon .. 1 full dusk).
 * @param {number} sunset @param {number} rain @param {number} toxic
 */
export function duskLevel(sunset, rain, toxic) {
  const D = GRAPHICS.dusk;
  return Math.min(1, Math.max(sunset * D.sunset, rain * D.rain, toxic * D.toxic));
}
