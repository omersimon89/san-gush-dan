// @ts-check
/**
 * Enterable interiors: malls and a café. Each one is a walled-in space built off the map (east of it), entered
 * through a door on the real building's facade (F), with a short fade. Units: meters, seconds.
 *
 * door: the point on the building's facade; `out` = the heading that points out to the street
 * (forward = (cos, sin)). Inside, the entrance is always the south wall.
 */
export const INTERIOR = {
  /** Interiors sit side by side along z, starting here (outside the map's x range, which ends at 700). */
  origin: { x: 1000, z: -400 }, gap: 30,
  enterRange: 2.4, exitRange: 2.6, outStep: 1.6, fade: 0.35,
  /** Mall kit. */
  shopDepth: 6, shopWidth: 8, shopFrontH: 3.6, entranceClear: 8,
  galleryY: 4.5, galleryDepth: 10, upperShopDepth: 4.5, railH: 1.1,
  escalator: { len: 14, steps: 14, w: 2.4, side: 0.25 },
  /** Interior groups are drawn only when the camera focus is this close. */
  showRange: 140,
};

/**
 * stores: counters at shopfronts (index into the layout's `shops`, ground floor), selling data/economy.js STORES[kind].
 * house: a crew member's safehouse (furniture from data/houses.js; 16 × 12 m).
 * @typedef {{key:string, door:{x:number, z:number, out:number}, w:number, d:number, h:number, gallery:boolean,
 *   style:string, shoppers:number, centerpiece:'fountain'|'foodCourt'|'kiosks'|'cafe'|'terminal'|'house',
 *   stores?:{kind:string, shop:number}[], house?:string, gate?:{shop:number, door:{x:number, z:number, out:number}}}} InteriorSpec
 * @type {InteriorSpec[]}
 */
export const INTERIORS = [
  // The west wing of Dizengoff Center, from its south face (the street side).
  { key: 'dizengoffCenter', door: { x: -20, z: -102, out: Math.PI / 2 }, w: 60, d: 42, h: 11, gallery: true, style: 'diz', shoppers: 22, centerpiece: 'fountain',
    stores: [{ kind: 'clothes', shop: 0 }, { kind: 'gear', shop: 3 }] },
  // The Azrieli-style mall podium, from the tower plaza.
  { key: 'azrieliMall', door: { x: 135.5, z: -47.5, out: Math.PI / 2 }, w: 68, d: 44, h: 12, gallery: true, style: 'azrieli', shoppers: 24, centerpiece: 'foodCourt',
    stores: [{ kind: 'clothes', shop: 1 }, { kind: 'food', shop: 2 }, { kind: 'gear', shop: 5 }] },
  // Eilat's No-VAT Mall, under its big red sign.
  { key: 'noVatMall', door: { x: 465, z: 1098, out: -Math.PI / 2 }, w: 56, d: 36, h: 10, gallery: false, style: 'eilat', shoppers: 18, centerpiece: 'kiosks',
    stores: [{ kind: 'clothesNoVat', shop: 1 }, { kind: 'foodNoVat', shop: 3 }] },
  // Café "The White Chair" on Dizengoff (Avi's starting point).
  { key: 'whiteChairCafe', door: { x: 11.35, z: -18, out: Math.PI }, w: 14, d: 11, h: 4.2, gallery: false, style: 'cafe', shoppers: 3, centerpiece: 'cafe',
    stores: [{ kind: 'food', shop: 0 }] },
  // Ben Gurion's Terminal 3: check-in, security, baggage claim, duty-free along the north wall.
  { key: 'airportTerminal', door: { x: 310, z: -212, out: Math.PI / 2 }, w: 70, d: 40, h: 12, gallery: false, style: 'terminal', shoppers: 26, centerpiece: 'terminal',
    stores: [{ kind: 'dutyFree', shop: 0 }, { kind: 'coffeeShop', shop: 1 }, { kind: 'travelGear', shop: 5 }],
    // The boarding gate replaces north-wall shop 3: F there walks you out onto the apron (airside: ★★★★★), F back at that door.
    gate: { shop: 3, door: { x: 318, z: -244, out: -Math.PI / 2 } } },
  // Be'er Sheva's Heat Mall (the air conditioning is the attraction).
  { key: 'heatMall', door: { x: 261, z: 548, out: Math.PI / 2 }, w: 52, d: 34, h: 10, gallery: false, style: 'negev', shoppers: 18, centerpiece: 'kiosks',
    stores: [{ kind: 'clothes', shop: 0 }, { kind: 'gear', shop: 2 }, { kind: 'food', shop: 4 }] },
  // The crew's safehouses.
  // Avi: the top floor of a tower on Gordon, near the Bursa. Daniel: a walk-up on Rothschild. Hezi: his caravan at the airport.
  { key: 'aviHouse', house: 'avi', door: { x: 230.1, z: 101.2, out: -Math.PI / 2 }, w: 16, d: 12, h: 3.4, gallery: false, style: 'houseAvi', shoppers: 0, centerpiece: 'house' },
  { key: 'danielHouse', house: 'daniel', door: { x: 18.4, z: 151.3, out: Math.PI / 2 }, w: 16, d: 12, h: 3.4, gallery: false, style: 'houseDaniel', shoppers: 0, centerpiece: 'house' },
  { key: 'heziHouse', house: 'hezi', door: { x: 620, z: -228, out: Math.PI / 2 }, w: 16, d: 12, h: 3.4, gallery: false, style: 'houseHezi', shoppers: 0, centerpiece: 'house' },
];

/**
 * Decorations (world/layout/interiorDecor.js): displays in front of the shops (meters out from the shopfront), where
 * shoppers stop to look, each display's footprint, which displays each mall uses, carts (counters) in the atrium and
 * the kiosk booths' counters. Kinds are data/economy.js STORES.
 */
export const DECOR = {
  out: 1.3, browse: 2.6, browsePause: [3, 8], browseChance: 0.45,
  size: { rack: 0.5, mannequin: 0.35, bin: 0.55, board: 0.3, counter: 0.6, plant: 0.4 },
  displays: {
    default: ['rack', 'mannequin', 'bin', 'board', 'plant'],
    azrieli: ['mannequin', 'rack', 'board', 'plant', 'mannequin'],
    eilat: ['bin', 'board', 'rack', 'plant', 'bin'],
    terminal: ['board', 'bin', 'plant', 'mannequin'],
    negev: ['bin', 'rack', 'board', 'plant'],
  },
  carts: { diz: ['coffeeShop', 'food'], azrieli: ['coffeeShop'], terminal: ['coffeeShop'] },
  cartGap: 8, cartAhead: 6,
  kioskKinds: { default: ['food', 'coffeeShop', 'gear'], eilat: ['foodNoVat', 'coffeeShop', 'clothesNoVat'] },
};

/** Colors per style (floor, walls, accent). */
export const INTERIOR_STYLES = {
  diz: { floor: '#d9cbb0', wall: '#efe6d6', accent: '#e94f37', shop: ['#3d7ea6', '#e94f37', '#f2a541', '#4f9d69', '#8e5ea2'] },
  azrieli: { floor: '#e8e8ea', wall: '#f7f7f9', accent: '#2a9df4', shop: ['#2a9df4', '#1b1b1b', '#c7a17a', '#d64161', '#58b368'] },
  eilat: { floor: '#f3e2c0', wall: '#fff8ea', accent: '#e63946', shop: ['#e63946', '#f4a261', '#2a9d8f', '#264653', '#e9c46a'] },
  cafe: { floor: '#b98b5e', wall: '#f4efe6', accent: '#2f6b4f', shop: ['#2f6b4f'] },
  terminal: { floor: '#d7dde3', wall: '#f4f6f8', accent: '#1d70b8', shop: ['#1d70b8', '#0b2545', '#c1121f', '#2a9d8f', '#8d99ae'] },
  negev: { floor: '#ead7b7', wall: '#fbf3e4', accent: '#d97706', shop: ['#d97706', '#92400e', '#0e7490', '#4d7c0f', '#be123c'] },
  houseAvi: { floor: '#e8e2d6', wall: '#f6efe0', accent: '#b08d57', shop: ['#b08d57'] },
  houseDaniel: { floor: '#a47551', wall: '#cfe8e4', accent: '#2a9d8f', shop: ['#2a9d8f'] },
  houseHezi: { floor: '#8d9196', wall: '#c5c9a4', accent: '#606c38', shop: ['#606c38'] },
};
