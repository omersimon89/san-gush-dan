// @ts-check
/**
 * PURE: the main tones of a reference photo (k-means on its pixels) and a `palette` for a surface in data/surfaces.js.
 * Used by tools/sample-palette.html and the tests; no DOM, no three.
 */

/** Hex for an [r, g, b] (0..255). */
export const toHex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
/** Relative luminance-ish brightness (0..255). */
export const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/**
 * K-means over RGBA pixels (every `stride`-th pixel; transparent ones skipped). Deterministic seeding (spread by brightness).
 * @param {Uint8ClampedArray | number[]} rgba @param {number} k @param {number} [stride]
 * @returns {{color:number[], share:number}[]} clusters, biggest first
 */
export function dominantColors(rgba, k = 5, stride = 4) {
  const px = [];
  for (let i = 0; i + 3 < rgba.length; i += 4 * stride) if (rgba[i + 3] > 128) px.push([rgba[i], rgba[i + 1], rgba[i + 2]]);
  if (!px.length) return [];
  const sorted = [...px].sort((a, b) => lum(a) - lum(b));
  k = Math.min(k, px.length);
  let centers = Array.from({ length: k }, (_, j) => [...sorted[Math.floor(((j + 0.5) / k) * sorted.length)]]);
  const label = new Int32Array(px.length);
  for (let it = 0; it < 12; it++) {
    const sum = centers.map(() => [0, 0, 0, 0]);
    px.forEach((p, n) => {
      let best = 0, bd = Infinity;
      centers.forEach((c, j) => { const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (d < bd) { bd = d; best = j; } });
      label[n] = best; const s = sum[best]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
    });
    centers = centers.map((c, j) => (sum[j][3] ? [sum[j][0] / sum[j][3], sum[j][1] / sum[j][3], sum[j][2] / sum[j][3]] : c));
  }
  const count = new Array(k).fill(0);
  for (const l of label) count[l]++;
  return centers.map((color, j) => ({ color, share: count[j] / px.length })).filter((c) => c.share > 0).sort((a, b) => b.share - a.share);
}

/** Palette slots that take the lighter tones (the rest take the darker ones). */
const LIGHT_SLOTS = ['light', 'dry', 'dust'];

/**
 * A palette with the same keys as `template`: `base` = the most common tone, light-type slots (light / dry / dust) the brightest
 * of the rest, the other slots (dark, mortar, lush, soil, pebble…) the darkest of the rest.
 * @param {{color:number[], share:number}[]} clusters @param {Record<string, string>} template @returns {Record<string, string>}
 */
export function paletteFor(clusters, template) {
  if (!clusters.length) return { ...template };
  const out = {}, rest = clusters.slice(1).map((c) => c.color).sort((a, b) => lum(a) - lum(b));
  const base = clusters[0].color;
  for (const key of Object.keys(template)) {
    if (key === 'base') { out[key] = toHex(base); continue; }
    const light = LIGHT_SLOTS.includes(key);
    const pickC = rest.length ? (light ? rest.pop() : rest.shift()) : base.map((v) => v * (light ? 1.15 : 0.75));
    out[key] = toHex(pickC);
  }
  return out;
}
