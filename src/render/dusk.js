// @ts-check
/**
 * Night-time emissives: lit windows, street lamps, headlights, traffic lights. Each registered material gets
 * its emissiveIntensity blended from `noon` to `dusk` as the mood darkens (sunset, rain, Petah Tikva).
 */

/** @type {{mat: {emissiveIntensity:number}, noon:number, dusk:number}[]} */
const LIST = [];
let level = 0;

/** @param {{emissiveIntensity:number}} mat @param {number} noon @param {number} dusk */
export function registerDusk(mat, noon, dusk) {
  LIST.push({ mat, noon, dusk });
  mat.emissiveIntensity = noon + (dusk - noon) * level;
  return mat;
}

/** @param {number} t 0 noon .. 1 full dusk */
export function setDusk(t) {
  level = t;
  for (const e of LIST) e.mat.emissiveIntensity = e.noon + (e.dusk - e.noon) * t;
}

export const duskNow = () => level;
