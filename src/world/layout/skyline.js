// @ts-check
/**
 * The Ayalon's urban canyon (pure data): the buildings in the first row on both sides of the highway become tall
 * glass towers. Same footprints (doors, spawns and lots don't move), new heights, drawn as glass towers instead of
 * plaster blocks. Heights come from a hash of the position, so no random stream is touched.
 */

export const SKYLINE = { band: 34, minH: 70, maxH: 165, minFootprint: 90, styles: ['glass', 'blueGlass', 'glass'] };

const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

/** @param {any} out the layout being built @param {{c:number, width:number, min:number, max:number}} road the Ayalon */
export function buildAyalonSkyline(out, road) {
  const S = SKYLINE, w0 = road.c - road.width / 2, w1 = road.c + road.width / 2;
  const near = (b) => (b.maxX <= w0 + 0.5 && b.maxX > w0 - S.band) || (b.minX >= w1 - 0.5 && b.minX < w1 + S.band);
  const keep = [];
  for (const b of out.buildings) {
    const area = (b.maxX - b.minX) * (b.maxZ - b.minZ);
    if (!near(b) || b.cafe || b.base || area < S.minFootprint || b.minZ < road.min || b.maxZ > road.max) { keep.push(b); continue; }
    const r = hash(b.minX, b.minZ), h = Math.round(S.minH + (S.maxH - S.minH) * r);
    // The building's collider grows with it.
    for (const c of out.colliders) if (c.minX === b.minX && c.maxX === b.maxX && c.minZ === b.minZ && c.maxZ === b.maxZ) c.height = Math.max(c.height, h);
    out.towers.push({ kind: 'box', minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, y0: 0, h, style: S.styles[Math.floor(r * 97) % S.styles.length], canyon: true });
  }
  const moved = out.buildings.length - keep.length;
  out.buildings = keep;
  return moved;
}
