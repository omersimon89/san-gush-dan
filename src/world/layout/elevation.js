// @ts-check
/**
 * The mountains' height hierarchy (pure data), measured against Tel Aviv's skyline (layout.towers):
 * - Tel Aviv: the Azrieli round tower tops out at 182 m (a 14 m podium + 168 m), the triangle at 170 m, the square at 156 m;
 *   the Ayalon's glass towers run 76–164 m. Everything else in the city is under 60 m.
 * - Mount Hermon: a 285 m summit, clearly above the tallest tower, north-east of the ski area (the lodge, the lift and the
 *   sled run stay on the old 75 m shoulder below it). Its east side runs on past the map edge.
 * - Haifa itself: a 100 m plateau on the Carmel (the streets, Carmel Center, the Bahá'í Gardens down its west face), with
 *   the 125 m Carmel crest north of it on the same high ground.
 * - Jerusalem itself: an 88 m plateau (the old city, Jaffa and Hebron Roads, the Western Wall), the 122 m hills beyond it.
 * The ways up are graded road corridors (terrain `grades`, layout/cityClimbs.js) at most ~0.3; tests/phase17Tests.js checks them.
 */
export const ELEVATION = {
  /** What "tall" means in Tel Aviv: towers at least this high count toward the range the hills are compared with. */
  tallTower: 70,
  hermon: {
    // The summit and a second top behind it; one more spur toward the ski area.
    parts: [
      { kind: 'peak', h: 285, x: 605, z: -1300, r: 245, rz: 230, pow: 1.45 },
      { kind: 'peak', h: 235, x: 690, z: -1420, r: 150, rz: 125, pow: 1.3 },
      { kind: 'peak', h: 120, x: 545, z: -1205, r: 120, pow: 1.3 },
    ],
    rect: { minX: 140, maxX: 850, minZ: -1545, maxZ: -800 },
  },
  /** Haifa's city plateau on the Carmel (layout/cityClimbs.js shapes it and its roads). */
  haifa: 100,
  /**
   * The Carmel crest: its own shape north of the city, painted like the Carmel. It shares its south edge (z −940) with the
   * city's ridge, and its first part carries the city's plateau on north, so the land between stays high (no saddle).
   */
  carmelCrest: {
    kind: 'peak', key: 'carmelCrest', paint: 'carmel', h: 125, x: -10, z: -1165, r: 133, rz: 220, pow: 1.2, cell: 2,
    minX: -148, maxX: 138, minZ: -1440, maxZ: -940,
    parts: [
      { kind: 'ridge', h: 100, x: [-138, -46, 64, 100], z: [-1080, -1010, -900, -880] },
      { kind: 'peak', h: 92, x: 62, z: -1335, r: 76, rz: 104, pow: 1.2 },
      { kind: 'peak', h: 58, x: -92, z: -1040, r: 50, rz: 92, pow: 1.15 },
    ],
  },
  jerusalem: {
    /** The city's plateau: the old city, Jaffa Road, Hebron Road, the Western Wall and the new streets all stand on it. */
    plateau: 88,
    /** The plateau's shape (one shape for the city and the hills south of it, so the meshes never overlap). */
    rect: { minX: 340, maxX: 526, minZ: -130, maxZ: 560 },
    /** The hills beyond the city, rising above the plateau (parts of the same shape). */
    hills: [
      { kind: 'peak', h: 122, x: 432, z: 430, r: 92, rz: 118, pow: 1.15 },
      { kind: 'peak', h: 102, x: 376, z: 470, r: 36, rz: 60, pow: 1.1 },
      { kind: 'peak', h: 104, x: 490, z: 500, r: 34, rz: 56, pow: 1.1 },
    ],
  },
};
