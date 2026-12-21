// @ts-check
/**
 * Placing names on the big map (pure: no DOM). Each label is a box (center x, z; width w, height h, in map units).
 * In order (first = most important): keep it inside the bounds (minus a margin), and if it overlaps one already
 * placed, try nudging it up / down / sideways step by step; failing that it keeps its clamped spot.
 *
 * @typedef {{x:number, z:number, w:number, h:number}} LabelBox
 * @typedef {{minX:number, maxX:number, minZ:number, maxZ:number}} Bounds
 */
const clampTo = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));

/** Keep a label's whole box inside the bounds. @param {LabelBox} l @param {Bounds} B */
export function clampLabel(l, B, margin = 0) {
  return { ...l, x: clampTo(l.x, B.minX + margin + l.w / 2, B.maxX - margin - l.w / 2), z: clampTo(l.z, B.minZ + margin + l.h / 2, B.maxZ - margin - l.h / 2) };
}

/** Do two label boxes overlap (with a gap)? @param {LabelBox} a @param {LabelBox} b */
export function labelsOverlap(a, b, gap = 0) {
  return Math.abs(a.x - b.x) * 2 < a.w + b.w + gap * 2 && Math.abs(a.z - b.z) * 2 < a.h + b.h + gap * 2;
}

/**
 * @param {LabelBox[]} labels @param {Bounds} B @param {{margin?:number, gap?:number, tries?:number}} [o]
 * @returns {LabelBox[]} placed boxes, same order
 */
export function layoutLabels(labels, B, o = {}) {
  const margin = o.margin ?? 0, gap = o.gap ?? 0, tries = o.tries ?? 8;
  /** @type {LabelBox[]} */ const placed = [];
  for (const l of labels) {
    const first = clampLabel(l, B, margin);
    let best = first;
    if (placed.some((p) => labelsOverlap(first, p, gap))) {
      const cands = [];
      for (let k = 1; k <= tries; k++) {
        const dz = l.h * 0.6 * k, dx = l.w * 0.35 * k;
        cands.push({ ...l, z: l.z - dz }, { ...l, z: l.z + dz }, { ...l, x: l.x - dx }, { ...l, x: l.x + dx }, { ...l, x: l.x - dx, z: l.z - dz }, { ...l, x: l.x + dx, z: l.z + dz });
      }
      const ok = cands.map((c) => clampLabel(c, B, margin)).find((c) => !placed.some((p) => labelsOverlap(c, p, gap)));
      if (ok) best = ok;
    }
    placed.push(best);
  }
  return placed;
}
