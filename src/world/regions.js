// @ts-check
/**
 * The map's big regions (pure data + lookups): what the ground is made of away from roads and pads,
 * where each region is for the mini-map and the debug teleport, and the district names for the HUD.
 * The map is a stylized, squeezed Israel: Haifa and the Hermon up north (−z), Eilat down south (+z).
 */

/**
 * Playable area. Widened north (past the Hermon summit: the Upper Galilee forests) and south (the Eilat mountains and
 * more Red Sea) in the expansion; every older coordinate stayed where it was.
 */
export const BOUNDS = { minX: -330, maxX: 700, minZ: -1450, maxZ: 1450 };

/** Ground away from roads and pads, first match wins. 'snowy' = snow above `snowAbove` m of terrain. */
export const BACKGROUND = [
  { key: 'hermonSnow', minX: 140, maxX: 700, minZ: -1450, maxZ: -800, surface: 'snowy', snowAbove: 14 },
  { key: 'sharonBeach', minX: -250, maxX: -158, minZ: -640, maxZ: -198, surface: 'sand' }, // the coast north of Tel Aviv
  { key: 'northFields', minX: -330, maxX: 700, minZ: -1450, maxZ: -130, surface: 'field' },
  { key: 'shfelaFields', minX: -150, maxX: 330, minZ: 250, maxZ: 448, surface: 'field' }, // green Shfela south of Tel Aviv
  { key: 'southDesert', minX: -330, maxX: 700, minZ: -130, maxZ: 1450, surface: 'sand' },
];

/** Regions for the mini-map labels and the debug teleport (T / Shift+T). tp = a spot on a road. */
export const REGIONS = [
  { key: 'tlvCenter', tp: { x: -3, z: 45, angle: -Math.PI / 2 }, label: { x: 100, z: 60 } },
  { key: 'tlvBeach', tp: { x: -184, z: 30, angle: -Math.PI / 2 }, label: { x: -215, z: 60 } },
  { key: 'dizengoffCenter', tp: { x: -3, z: -96, angle: -Math.PI / 2 }, label: { x: 0, z: -112 } },
  { key: 'bursa', tp: { x: 287, z: 70, angle: -Math.PI / 2 }, label: { x: 245, z: 45 } },
  { key: 'airport', tp: { x: 300, z: -186, angle: Math.PI }, label: { x: 400, z: -440 } },
  { key: 'petahTikva', tp: { x: 312, z: -154, angle: 0 }, label: { x: 385, z: -125 } },
  { key: 'haifa', tp: { x: -30, z: -720, angle: 0 }, label: { x: -110, z: -800 } },
  { key: 'galilee', tp: { x: 150, z: -776.5, angle: 0 }, label: { x: 180, z: -880 } },
  { key: 'hermon', tp: { x: 327, z: -900, angle: -Math.PI / 2 }, label: { x: 560, z: -1250 } },
  { key: 'hermonBase', tp: { x: 318, z: -978, angle: Math.PI }, label: { x: 246, z: -1030 } },
  { key: 'jerusalem', tp: { x: 413, z: 40, angle: Math.PI / 2 }, label: { x: 416, z: -105 } },
  { key: 'deadSea', tp: { x: 537, z: 150, angle: Math.PI / 2 }, label: { x: 600, z: 60 } },
  { key: 'beersheva', tp: { x: 263, z: 584, angle: Math.PI }, label: { x: 230, z: 455 } },
  { key: 'ramon', tp: { x: 246.5, z: 725, angle: Math.PI / 2 }, label: { x: 250, z: 845 } },
  { key: 'negevBase', tp: { x: 445, z: 588, angle: Math.PI / 2 }, label: { x: 442, z: 710 } },
  { key: 'eilat', tp: { x: 520, z: 1077, angle: 0 }, label: { x: 540, z: 1130 } },
  { key: 'eilatPier', tp: { x: 596, z: 1176, angle: Math.PI / 2 }, label: { x: 640, z: 1240 } },
  // The expansion (minor: a smaller big-map name). Teleports: T / Shift+T walks this list in order.
  { key: 'herzliya', minor: true, tp: { x: -100, z: -240, angle: Math.PI }, label: { x: -175, z: -250 } },
  { key: 'kfarSaba', minor: true, tp: { x: 110, z: -233, angle: 0 }, label: { x: 85, z: -215 } },
  { key: 'raanana', minor: true, tp: { x: 80, z: -320, angle: 0 }, label: { x: 80, z: -365 } },
  { key: 'netanya', minor: true, tp: { x: -90, z: -440, angle: Math.PI }, label: { x: -175, z: -440 } },
  { key: 'hadera', minor: true, tp: { x: -60, z: -530, angle: Math.PI }, label: { x: -60, z: -515 } },
  { key: 'caesarea', minor: true, tp: { x: -165, z: -590, angle: Math.PI }, label: { x: -200, z: -610 } },
  { key: 'route90North', minor: true, tp: { x: 672, z: -500, angle: -Math.PI / 2 }, label: { x: 640, z: -620 } },
  { key: 'rishon', minor: true, tp: { x: -100, z: 330, angle: 0 }, label: { x: -80, z: 290 } },
  { key: 'rehovot', minor: true, tp: { x: 100, z: 400, angle: Math.PI / 2 }, label: { x: 120, z: 380 } },
  { key: 'ashdod', minor: true, tp: { x: -142, z: 380, angle: Math.PI / 2 }, label: { x: -215, z: 400 } },
  { key: 'pundak', minor: true, tp: { x: 190, z: 390, angle: Math.PI / 2 }, label: { x: 250, z: 400 } },
  { key: 'desertCamp', minor: true, tp: { x: 60, z: 580, angle: Math.PI }, label: { x: -20, z: 620 } },
  { key: 'dunes', minor: true, tp: { x: -150, z: 760, angle: Math.PI / 2 }, label: { x: -180, z: 830 } },
  { key: 'observatory', minor: true, tp: { x: 120, z: 700, angle: Math.PI }, label: { x: 40, z: 760 } },
  // The landmarks of the elevation pass: the gardens on the Carmel (on Highway 2 at their gate), the Western Wall (Hebron Road).
  { key: 'bahaiGardens', minor: true, tp: { x: -142, z: -862, angle: -Math.PI / 2 }, label: { x: -90, z: -905 } },
  { key: 'westernWall', minor: true, tp: { x: 416, z: 128, angle: Math.PI / 2 }, label: { x: 470, z: 150 } },
  // The Hermon cable car: its lower station's door (layout/cableCar.js board.lower) and the summit deck (board.upper).
  { key: 'hermonCableCar', minor: true, tp: { x: 366, z: -1246, angle: 0 }, label: { x: 470, z: -1290 } },
  { key: 'hermonPeak', minor: true, tp: { x: 605, z: -1301, angle: 0 }, label: { x: 640, z: -1345 } },
];

/**
 * The seas by name: which water bodies (by key) belong to which sea, and where the big map writes the name.
 * The Mediterranean (incl. Haifa Bay) and the Red Sea are their own seas; the Dead Sea is a lake with its own area.
 */
export const SEAS = [
  { key: 'med', water: ['med', 'haifaBay'], label: { x: -255, z: -380 } },
  { key: 'redSea', water: ['redSea'], label: { x: 610, z: 1215 } },
];

/** District names for the HUD (checked in order, after landmark areas and streets). */
export const NEW_DISTRICTS = [
  // The expansion's towns (checked before the wide regions below).
  { key: 'herzliya', minX: -250, maxX: 14, minZ: -300, maxZ: -198 },
  { key: 'kfarSaba', minX: 14, maxX: 140, minZ: -290, maxZ: -198 },
  { key: 'raanana', minX: 14, maxX: 140, minZ: -405, maxZ: -290 },
  { key: 'netanya', minX: -250, maxX: 14, minZ: -495, maxZ: -390 },
  { key: 'hadera', minX: -250, maxX: 140, minZ: -568, maxZ: -495 },
  { key: 'caesarea', minX: -250, maxX: 14, minZ: -645, maxZ: -568 },
  { key: 'jordanValley', minX: 650, maxX: 700, minZ: -860, maxZ: -140 },
  { key: 'ashdod', minX: -330, maxX: -150, minZ: 250, maxZ: 470 },
  { key: 'rishon', minX: -150, maxX: -20, minZ: 250, maxZ: 448 },
  { key: 'rehovot', minX: -20, maxX: 183, minZ: 250, maxZ: 448 },
  { key: 'shfela', minX: -330, maxX: 330, minZ: 250, maxZ: 470 },
  { key: 'kinneret', minX: 100, maxX: 262, minZ: -940, maxZ: -788 },
  { key: 'ramonDistrict', minX: 120, maxX: 380, minZ: 730, maxZ: 960 },
  { key: 'jerusalemHills', minX: 345, maxX: 478, minZ: -130, maxZ: 232 },
  { key: 'jerusalemHills', minX: 340, maxX: 526, minZ: 232, maxZ: 560 }, // the hills south of the city (layout/elevation.js)
  { key: 'carmelCrest', minX: -150, maxX: 138, minZ: -1440, maxZ: -941 },
  { key: 'benGurionAirport', minX: 140, maxX: 650, minZ: -430, maxZ: -180 },
  { key: 'beersheva', minX: 100, maxX: 380, minZ: 470, maxZ: 690 },
  { key: 'eilat', minX: 380, maxX: 700, minZ: 1000, maxZ: 1450 },
  { key: 'arava', minX: 330, maxX: 700, minZ: 250, maxZ: 1000 },
  { key: 'negev', minX: -330, maxX: 700, minZ: 250, maxZ: 1450 },
  { key: 'hermon', minX: 140, maxX: 700, minZ: -1450, maxZ: -800 },
  { key: 'haifa', minX: -330, maxX: 102, minZ: -935, maxZ: -640 },
  { key: 'galilee', minX: -330, maxX: 700, minZ: -1450, maxZ: -640 },
  { key: 'sharon', minX: -330, maxX: 700, minZ: -640, maxZ: -130 },
  { key: 'telAvivBeach', minX: -330, maxX: -130, minZ: -130, maxZ: 250 },
];

const inside = (r, x, z) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;

/**
 * Surface away from pads: 'road' on a road, else the background region's ('field', 'sand', 'snow').
 * @param {any[]} roads @param {(x:number, z:number) => number} terrain
 */
export function makeBackground(roads, terrain) {
  const rects = roads.map((r) => {
    const h = r.width / 2;
    return r.axis === 'z' ? { minX: r.c - h, maxX: r.c + h, minZ: r.min, maxZ: r.max } : { minX: r.min, maxX: r.max, minZ: r.c - h, maxZ: r.c + h };
  });
  return (/** @type {number} */ x, /** @type {number} */ z) => {
    for (const r of rects) if (inside(r, x, z)) return 'road';
    for (const b of BACKGROUND) {
      if (!inside(b, x, z)) continue;
      if (b.surface === 'snowy') return terrain(x, z) > (b.snowAbove ?? 0) ? 'snow' : 'field';
      return b.surface;
    }
    return 'road';
  };
}

/** The region (REGIONS entry) nearest to a point, by its label. */
export function nearestRegion(x, z) {
  let best = REGIONS[0], bd = Infinity;
  for (const r of REGIONS) { const d = Math.hypot(r.label.x - x, r.label.z - z); if (d < bd) { bd = d; best = r; } }
  return best;
}
