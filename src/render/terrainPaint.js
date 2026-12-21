// @ts-check
import * as THREE from 'three';

/**
 * How each hill is painted, vertex by vertex, from its height, slope and a little noise:
 * - Mount Hermon: dry earth and scrub at the foot, a noisy snow line, bare gray rock on the steep faces (snow dusting the gentler ones).
 * - The Carmel: green fields at the foot, Mediterranean scrub (maquis) and red soil on the mid-slopes, scrub-rock on steep faces.
 * - The Jerusalem hills: pale limestone in terrace bands, terra rossa soil and olive-green scrub between them.
 * - Makhtesh Ramon: sand on the rim, banded walls (red / ochre / purple strata, warped a little), talus where the walls meet
 *   the floor, and a mottled pale floor.
 */
export const TERRAIN_PAINT = {
  hermon: {
    earth: '#8d7a5c', scrub: '#6f7d4b', rock: '#8f8b84', rockDark: '#6f6b66', snow: '#f1f5f9', snowLine: 13, snowSoft: 5, snowNoise: 7, steep: [0.3, 0.55],
    // The high mountain (layout/elevation.js): layered dark rock ribs show through the snow on the faces above `alpine`;
    // a solid snow cap above `cap` (noisy), bright even on the steep faces; a blue-white shade in the gullies.
    alpine: 85, ribEvery: 9, ribDark: '#4f4c4a', cap: 185, capNoise: 22, capSnow: '#fbfdff', gully: '#d6e2ee',
  },
  carmel: { scrub: '#5e7639', soil: '#94704a', rock: '#8a8370', rockDark: '#6d6656', mid: [0.12, 0.35], steep: [0.42, 0.75] },
  jerusalem: { soil: '#a6744c', scrub: '#7d8a4e', stone: '#d6c8a6', stoneDark: '#b8a67f', terrace: 1.6, mid: [0.1, 0.3], steep: [0.3, 0.55] },
  crater: {
    band: 2.6, warp: 1.4, rock: ['#b4643c', '#d9a35f', '#8e5a78', '#c98a4e', '#a8553a'], talus: '#a98a68', talusH: 3.5,
    floor: '#d1aa70', floorDark: '#b98d5a', floorPale: '#e2c690', below: -0.6, rimSand: '#d9bc85',
  },
  /** The small rolling mounds of the countryside (layout/nature.js), the dunes, and rocky desert hills. */
  meadow: { green: '#86b456', dry: '#b9b56a', scrub: '#5f7a3c', soil: '#9a7a52', mid: [0.08, 0.25] },
  dune: { crest: '#ecd6a2', sand: '#e0c48c', lee: '#cfae74', ripple: 0.08 },
  desertHill: { sand: '#dcbf88', rock: '#b08356', rockDark: '#8c6646', band: 1.7, steep: [0.18, 0.5] },
  /** Foot of every hill: blend into the flat ground around it over this many meters of height. */
  foot: 1.2,
  /** Small mounds blend in over less height (they're only 1.5–4 m tall). */
  footSmall: 0.5,
};

const C = (h) => new THREE.Color(h);
const P = (() => {
  const o = {};
  for (const [k, v] of Object.entries(TERRAIN_PAINT)) {
    if (typeof v !== 'object') continue;
    o[k] = {};
    for (const [n, c] of Object.entries(v)) o[k][n] = Array.isArray(c) && typeof c[0] === 'string' ? c.map(C) : typeof c === 'string' ? C(c) : c;
  }
  return /** @type {any} */ (o);
})();

/** Smooth value noise in [0, 1]. */
function hash(i, j) { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); }
export function vnoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** Two octaves: broad patches with some detail. */
const fbm = (x, z) => vnoise(x / 23, z / 23) * 0.65 + vnoise(x / 7, z / 7) * 0.35;
const ramp = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const tmp = new THREE.Color(), tmp2 = new THREE.Color();

/**
 * Paint natural ground. `c` holds the surface color (field, snow, sand…) on the way in, the final color on the way out.
 * @param {THREE.Color} c @param {string} kind hermon | carmel | jerusalem | crater | meadow | dune | desertHill
 * @param {number} x @param {number} z @param {number} h terrain height @param {number} slope m per m @param {any} s the shape
 */
export function paintNatural(c, kind, x, z, h, slope, s) {
  const n = fbm(x, z), n2 = vnoise(x / 3.1, z / 3.1);
  if (kind === 'hermon') {
    const H = P.hermon, line = H.snowLine + (n - 0.5) * H.snowNoise * 2;
    tmp.copy(H.earth).lerp(H.scrub, ramp(0.35, 0.7, n));
    const snow = ramp(line - H.snowSoft / 2, line + H.snowSoft / 2, h);
    tmp.lerp(H.snow, snow);
    const rock = ramp(H.steep[0], H.steep[1], slope + (n2 - 0.5) * 0.12);
    tmp2.copy(H.rock).lerp(H.rockDark, n2 * 0.6);
    if (snow > 0.5) tmp2.lerp(H.snow, 0.35 * (1 - ramp(0.45, 0.8, slope))); // snow dusting on the gentler rock
    if (h > H.alpine) { // the high faces: rock ribs in layers (strata), dark where the bands are
      const up = ramp(H.alpine, H.alpine + 30, h), rib = strata(h, H.ribEvery, n * 3 + n2);
      tmp2.lerp(H.ribDark, rib * 0.55 * up);
    }
    tmp.lerp(tmp2, rock * (h > H.alpine ? 0.6 + 0.4 * ramp(0.4, 0.75, n2) : 1)); // ribs, with snow between them
    if (h > H.alpine) tmp.lerp(H.gully, ramp(0.55, 0.85, n) * (1 - rock) * 0.5); // shaded snow in the hollows
    const cap = ramp(H.cap - H.capNoise, H.cap + H.capNoise, h + (n - 0.5) * H.capNoise * 2);
    tmp.lerp(H.capSnow, cap * (1 - 0.35 * ramp(1.1, 1.8, slope) * n2)); // the summit's cap; only the sheerest rock pokes through
    return foot(c, tmp, h, kind);
  }
  if (kind === 'carmel') {
    const K = P.carmel;
    tmp.copy(c);
    tmp2.copy(K.scrub).lerp(K.soil, ramp(0.55, 0.8, n) * 0.7);
    tmp.lerp(tmp2, ramp(K.mid[0], K.mid[1], slope + (n - 0.5) * 0.15));
    tmp2.copy(K.rock).lerp(K.rockDark, strata(h, 1.9, n2));
    tmp.lerp(tmp2, ramp(K.steep[0], K.steep[1], slope));
    return foot(c, tmp, h, kind);
  }
  if (kind === 'jerusalem') {
    const J = P.jerusalem;
    tmp.copy(c);
    tmp2.copy(J.soil).lerp(J.scrub, ramp(0.4, 0.65, n));
    // Mid-slopes, and patches of scrub up on the hilltops too.
    tmp.lerp(tmp2, Math.max(ramp(J.mid[0], J.mid[1], slope + (n - 0.5) * 0.12), ramp(2, 6, h) * ramp(0.35, 0.6, n) * 0.7));
    tmp.lerp(J.stone, ramp(0.72, 0.88, n2) * ramp(3, 6, h) * 0.55); // limestone outcrops
    // Terraces: a pale stone retaining band every `terrace` m of height on the slopes.
    const band = Math.abs(((h / J.terrace) % 1) - 0.5) * 2; // 1 at a band edge, 0 mid-terrace
    tmp2.copy(J.stone).lerp(J.stoneDark, n2 * 0.7);
    tmp.lerp(tmp2, Math.max(ramp(J.steep[0], J.steep[1], slope), ramp(0.7, 0.95, band) * ramp(0.12, 0.25, slope) * 0.8));
    return foot(c, tmp, h, kind);
  }
  if (kind === 'meadow') {
    const K = P.meadow;
    tmp.copy(K.green).lerp(K.dry, ramp(0.45, 0.8, n) * 0.8).lerp(K.dry, ramp(1.5, 3.5, h) * 0.35); // drier on the tops
    tmp.lerp(K.scrub, ramp(0.6, 0.85, n2) * 0.45);
    tmp.lerp(K.soil, ramp(K.mid[0], K.mid[1], slope + (n2 - 0.5) * 0.1) * 0.45);
    return foot(c, tmp, h, kind, true);
  }
  if (kind === 'dune') {
    const K = P.dune, rip = Math.sin((x * 0.8 + z * 0.35 + n * 6) * 2.2) * K.ripple;
    tmp.copy(K.sand).lerp(K.crest, ramp(0.4, 1, h / Math.max(0.5, s.h ?? 3))).lerp(K.lee, ramp(0.1, 0.35, slope) * 0.5);
    tmp.multiplyScalar(1 + rip);
    return foot(c, tmp, h, kind, true);
  }
  if (kind === 'desertHill') {
    const K = P.desertHill;
    tmp2.copy(K.rock).lerp(K.rockDark, strata(h, K.band, n2));
    tmp.copy(K.sand).lerp(tmp2, ramp(K.steep[0], K.steep[1], slope + (n - 0.5) * 0.15));
    return foot(c, tmp, h, kind, true);
  }
  return crater(c, x, z, h, slope, s, n, n2);
}

/** Horizontal rock bands: 0..1 by height (warped by noise so they don't look ruled). */
function strata(h, every, n) { return 0.5 + 0.5 * Math.sin(((h + n * 0.8) / every) * Math.PI * 2); }

/** Blend back into the flat ground color at the very foot of the hill. */
function foot(c, painted, h, kind, small = false) {
  const f = small ? TERRAIN_PAINT.footSmall : TERRAIN_PAINT.foot;
  if (h >= f) return c.copy(painted);
  return c.lerp(painted, Math.max(0, h) / f);
}

function crater(c, x, z, h, slope, s, n, n2) {
  const K = P.crater, T = TERRAIN_PAINT.crater;
  if (h > T.below) return c.lerp(K.rimSand, 0.5);
  const floorY = -s.depth;
  if (h < floorY + 0.4) { // the floor: pale, with darker and paler patches
    c.copy(K.floor).lerp(K.floorDark, ramp(0.6, 0.85, n) * 0.8).lerp(K.floorPale, ramp(0.55, 0.85, n2) * 0.4);
    return c;
  }
  // Walls: strata by depth, warped, smoothly blended between bands.
  const d = (-h + (n - 0.5) * T.warp * 2) / T.band, i = Math.floor(d), f = ramp(0.75, 1, d - i);
  const R = K.rock, a = R[((i % R.length) + R.length) % R.length], b = R[(((i + 1) % R.length) + R.length) % R.length];
  c.copy(a).lerp(b, f).multiplyScalar(0.92 + n2 * 0.16);
  // Talus: loose rubble at the foot of the walls.
  c.lerp(K.talus, (1 - ramp(0, T.talusH, h - floorY)) * 0.75);
  return c;
}
