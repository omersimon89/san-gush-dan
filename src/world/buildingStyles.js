// @ts-check
/**
 * Israeli building styles (PURE: no three, no DOM). Each building gets an architecture from where it stands and a
 * hash of its lot, so no random stream is touched and the layout stays byte-for-byte the same:
 *  Tel Aviv  – White City Bauhaus (curved / strip balconies with solid parapets, ribbon windows, pilotis
 *              ground floors (קומת עמודים) with a small front garden), 1970s–80s blocks (shutters, enclosed
 *              "sukkah" balconies, shops on the ground floor, a setback penthouse), and 1990s+ towers.
 *  Haifa     – Carmel: pale-stone houses with stepped (setback) roofs and iron-railed balconies;
 *              the port and lower town: brick warehouses and stone houses, some under red tile roofs.
 *  Be'er Sheva – ochre limestone with deep windows, arcades (קולונדה) and roof pergolas in the old city;
 *              Brutalist concrete on the campus and the housing blocks (the campus on pilotis).
 *  Elsewhere – 1970s blocks (Petah Tikva, the bases, the spa), resort hotels in Eilat.
 * Every number here is tuning; buildingModels.js turns the descriptor into meshes.
 */

export const BUILDING_STYLE = {
  /** Where each regional style applies (building center), first match wins. */
  regions: [
    { key: 'jerusalem', minX: 345, maxX: 478, minZ: -130, maxZ: 330 }, // the stone city on the ridge + its southern streets (Jerusalem law: stone facades)
    { key: 'haifaLower', minX: -330, maxX: -149, minZ: -940, maxZ: -640 },
    { key: 'carmel', minX: -149, maxX: 102, minZ: -940, maxZ: -640 },
    { key: 'beersheva', minX: 100, maxX: 380, minZ: 470, maxZ: 690 },
    { key: 'eilat', minX: 380, maxX: 700, minZ: 1000, maxZ: 1250 },
    { key: 'telAviv', minX: -330, maxX: 330, minZ: -130, maxZ: 250 },
    // The Sharon and Shfela towns: the same mix of Bauhaus, 70s blocks and modern towers as Gush Dan.
    { key: 'telAviv', minX: -330, maxX: 140, minZ: -645, maxZ: -198 },
    { key: 'telAviv', minX: -330, maxX: 200, minZ: 250, maxZ: 470 },
  ],
  /** Wall tints per style (vertex colors over a near-white texture). */
  palettes: {
    bauhaus: ['#fbf8f1', '#f6efe2', '#f3ead8', '#fffdf7', '#f1e6d2', '#f8f1e4'],
    block70s: ['#efe9dc', '#e8e1d2', '#f2ede4', '#e3dccb', '#ebe3d6'],
    modern: ['#ffffff', '#f4f2ee', '#efece6', '#f6f1e8'],
    haifaStone: ['#ffffff', '#f7f1e6', '#efe6d6', '#fbf5ea'],
    brick: ['#ffffff', '#f0e6e0', '#e8ddd6'],
    ochre: ['#ffffff', '#fbf2e2', '#f3e6cc', '#f8ead2'],
    brutalist: ['#ffffff', '#f1efea', '#e8e6e0'],
    jerusalemStone: ['#ffffff', '#fbf3e4', '#f5ead4', '#fff8ec'],
  },
  awnings: ['#c0392b', '#1d6fa5', '#2e8b57', '#e67e22', '#7d3c98', '#d4ac0d', '#3b4a5a'],
  signs: 8,
  pilotisInset: 0.9, arcadeInset: 2.0, penthouseInset: 2.4, slopeLimit: 1.0,
};

/** Deterministic 0..1 from a position and a salt (no random stream). */
export function lotHash(x, z, salt = 0) {
  let h = Math.imul((Math.round(x * 10) | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(((Math.round(z * 10) | 0) + salt * 7919) | 0, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** The regional key for a point. */
export function styleRegion(x, z) {
  for (const r of BUILDING_STYLE.regions) if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return r.key;
  return 'other';
}

/** Pick from weighted options with a 0..1 roll. @param {[string, number][]} opts @param {number} t */
function pick(opts, t) {
  const sum = opts.reduce((s, o) => s + o[1], 0);
  let a = t * sum;
  for (const [k, w] of opts) { if (a < w) return k; a -= w; }
  return opts[opts.length - 1][0];
}

/**
 * @typedef {{ style:string, region:string, tint:string, pilotis:boolean, arcade:boolean, shop:boolean, sign:number, awning:string,
 *   balcony:'curved'|'strip'|'iron'|'enclosed'|'none', corner:number, penthouse:boolean, pitched:boolean, pergola:boolean,
 *   tanks:number, antenna:boolean, garden:boolean, uShift:number, vShift:number, slope:number }} BuildingStyle
 */

/**
 * The style descriptor for one layout building.
 * @param {{minX:number, maxX:number, minZ:number, maxZ:number, h:number, floors:number, base?:number, color?:number,
 *   balconies?:boolean, cafe?:boolean, military?:string, roof?:any[]}} b @param {number} floorH
 * @returns {BuildingStyle}
 */
export function styleFor(b, floorH) {
  const S = BUILDING_STYLE, x = (b.minX + b.maxX) / 2, z = (b.minZ + b.maxZ) / 2;
  const H = (salt) => lotHash(b.minX, b.minZ, salt);
  const region = styleRegion(x, z);
  const slope = Math.max(0, b.h - b.floors * floorH - 0.5);
  const flat = slope < S.slopeLimit;
  const f = b.floors;
  let style;
  if (b.military) style = 'block70s';
  else if (region === 'jerusalem') style = 'jerusalemStone';
  else if (region === 'haifaLower') style = pick([['brick', 0.45], ['haifaStone', 0.55]], H(1));
  else if (region === 'carmel') style = pick([['haifaStone', 0.8], ['block70s', 0.2]], H(1));
  else if (region === 'beersheva') style = b.color === 6 || b.color === 5 ? 'brutalist' : 'ochre';
  else if (region === 'eilat') style = pick([['modern', 0.6], ['block70s', 0.4]], H(1));
  else if (region === 'telAviv') {
    const rothschild = x > -130 && x < 175 && z > 96;
    if (f >= 8) style = pick([['modern', 0.75], ['block70s', 0.25]], H(1));
    else if (rothschild || f <= 4) style = pick([['bauhaus', rothschild ? 0.88 : 0.7], ['block70s', rothschild ? 0.12 : 0.3]], H(1));
    else style = pick([['bauhaus', 0.35], ['block70s', 0.5], ['modern', 0.15]], H(1));
  } else style = f >= 9 ? 'modern' : 'block70s';

  const pal = S.palettes[style];
  const plain = !!b.cafe || !!b.military;
  const d = {
    style, region, tint: pal[Math.floor(H(2) * pal.length)], slope,
    pilotis: false, arcade: false, shop: false, sign: Math.floor(H(3) * S.signs), awning: S.awnings[Math.floor(H(4) * S.awnings.length)],
    balcony: /** @type {BuildingStyle['balcony']} */ ('none'), corner: H(5) < 0.5 ? -1 : 1, penthouse: false, pitched: false, pergola: false,
    tanks: Math.floor(H(6) * 3), antenna: H(7) < 0.45, garden: false,
    uShift: Math.floor(H(8) * 4) * 3, vShift: Math.floor(H(9) * 4), // whole bays (3 m) and whole floors
  };
  if (plain) return d;
  const groundOk = flat && f >= 2;
  const bal = b.balconies !== false && f <= 7;
  if (style === 'bauhaus') {
    d.pilotis = groundOk && f >= 3 && H(10) < 0.55;
    d.shop = groundOk && !d.pilotis && H(11) < 0.35;
    d.garden = d.pilotis;
    d.balcony = bal ? (H(12) < 0.6 ? 'curved' : 'strip') : 'none';
  } else if (style === 'block70s') {
    d.shop = groundOk && H(11) < 0.45;
    d.balcony = bal ? (H(12) < 0.45 ? 'enclosed' : 'strip') : 'none';
    d.penthouse = f >= 4 && H(13) < 0.35;
  } else if (style === 'modern') {
    d.shop = groundOk && H(11) < 0.3;
    d.penthouse = f >= 5 && H(13) < 0.6;
  } else if (style === 'haifaStone') {
    d.pitched = region === 'haifaLower' && f <= 3 && H(14) < 0.4;
    d.penthouse = !d.pitched && f >= 3 && H(13) < 0.55;               // the Carmel's stepped roofs
    d.balcony = bal ? 'iron' : 'none';
  } else if (style === 'brick') {
    d.shop = groundOk && H(11) < 0.5;
    d.pitched = f <= 3 && H(14) < 0.2;
  } else if (style === 'ochre') {
    d.arcade = groundOk && H(15) < 0.6;
    d.pergola = H(16) < 0.55;
    d.shop = groundOk && !d.arcade && H(11) < 0.4;
  } else if (style === 'jerusalemStone') {
    d.arcade = groundOk && H(15) < 0.35;                               // vaulted shop arcades on Jaffa Road
    d.shop = groundOk && !d.arcade && H(11) < 0.5;
    d.balcony = bal && H(12) < 0.5 ? 'iron' : 'none';
    d.pergola = H(16) < 0.3;
  } else if (style === 'brutalist') {
    d.pilotis = groundOk && b.color === 6 && H(10) < 0.6;
    d.balcony = b.color === 5 && bal ? 'strip' : 'none';
  }
  if (d.pitched) { d.tanks = 0; d.antenna = false; }
  return d;
}

/**
 * The footprint of a setback penthouse (top floor) on a building, or null.
 * @param {{minX:number, maxX:number, minZ:number, maxZ:number, facing?:string}} b @param {BuildingStyle} s
 */
export function penthouseRect(b, s) {
  if (!s.penthouse) return null;
  const I = BUILDING_STYLE.penthouseInset, side = 1.0;
  const r = { minX: b.minX + side, maxX: b.maxX - side, minZ: b.minZ + side, maxZ: b.maxZ - side };
  const f = b.facing ?? '+z';
  if (f === '-x') r.minX = b.minX + I; else if (f === '+x') r.maxX = b.maxX - I; else if (f === '-z') r.minZ = b.minZ + I; else r.maxZ = b.maxZ - I;
  return r.maxX - r.minX > 3 && r.maxZ - r.minZ > 3 ? r : null;
}
