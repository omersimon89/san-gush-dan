// @ts-check
/**
 * The crew's safehouses (enterable: they're interiors with style 'house'). Each room is 16 × 12 m; furniture is
 * placed in room coordinates (u east 0..16, v south 0..12; the entrance is the middle of the south wall, so keep
 * u 6..10 × v 8..12 clear). a = the way the furniture's front faces (0 = south / toward the door, π = north,
 * π/2 = west, −π/2 = east). Perks: bed (rest: full health, save, wake up here), wardrobe (change clothes),
 * locker (restock ammo and chairs, once per CONFIG.lockerEvery), phone (call the owner over: switch to them).
 */

/** Footprint (w along the furniture's width, d front-to-back) and height, in meters; shared by layout and models. */
export const FURNITURE = {
  bedDouble: [2.0, 2.3, 0.9], bedSingle: [1.1, 2.1, 0.75], mattress: [1.6, 2.1, 0.35], cot: [0.9, 2.0, 0.6],
  nightstand: [0.5, 0.45, 0.55], wardrobe: [1.8, 0.65, 2.2], clothesRack: [1.4, 0.55, 1.7], locker: [0.9, 0.6, 1.9],
  safe: [0.8, 0.8, 1.1], sofa: [2.4, 0.95, 0.9], armchair: [1.0, 0.95, 0.9], coffeeTable: [1.3, 0.7, 0.42],
  tv: [1.9, 0.5, 1.5], rug: [3.0, 2.2, 0.02], diningTable: [1.8, 1.0, 0.78], deskDj: [2.2, 0.8, 1.05],
  speaker: [0.6, 0.5, 1.3], beanbag: [1.0, 1.0, 0.6], fridge: [0.7, 0.7, 1.8], kitchen: [3.0, 0.65, 0.95],
  bookshelf: [1.6, 0.4, 2.0], plant: [0.6, 0.6, 1.4], lamp: [0.45, 0.45, 1.6], bar: [1.6, 0.6, 1.1],
  blueprintTable: [2.0, 1.2, 0.95], hardHats: [1.4, 0.35, 1.7], cementBags: [1.4, 1.0, 0.7], aquarium: [1.6, 0.5, 1.4],
  dogBed: [0.9, 0.7, 0.25], bagsPile: [1.2, 1.0, 1.2], bikeRack: [1.9, 0.7, 1.2], toolChest: [1.0, 0.55, 1.0],
  planeSeats: [2.1, 0.85, 1.15], propeller: [2.6, 0.3, 2.6], simCockpit: [2.2, 1.4, 1.3], chairStack: [0.7, 0.7, 2.2],
  mapTable: [1.8, 1.2, 0.85], kettle: [1.6, 0.6, 0.95], jerrycans: [1.2, 0.5, 0.5], poster: [1.2, 0.05, 1.6],
};

/** Wall-mounted pieces: drawn, but no collider. */
export const WALL_ITEMS = new Set(['propeller', 'poster', 'rug']);

export const HOUSE = { w: 16, d: 12, h: 3.4, wall: 0.2, lockerEvery: 120 };

/**
 * @typedef {{type:string, u:number, v:number, a?:number, color?:string, perk?:'bed'|'wardrobe'|'locker'|'phone'}} Furn
 * @typedef {{u0:number, u1:number, v0:number, v1:number}} Partition
 * @type {Record<string, {furniture: Furn[], partitions: Partition[]}>}
 */
export const HOUSES = {
  // Avi: the penthouse of a TAMA 38 project he never finished. Marble, gold, blueprints and cement bags.
  avi: {
    partitions: [{ u0: 0, u1: 3.5, v0: 4.9, v1: 5.1 }, { u0: 5, u1: 9, v0: 4.9, v1: 5.1 }, { u0: 8.9, u1: 9.1, v0: 0, v1: 5 }],
    furniture: [
      { type: 'bedDouble', u: 2.4, v: 1.35, a: 0, color: '#8c1c13', perk: 'bed' },
      { type: 'nightstand', u: 0.6, v: 0.45 }, { type: 'lamp', u: 4.0, v: 0.45 },
      { type: 'wardrobe', u: 7.4, v: 0.45, a: 0, perk: 'wardrobe' },
      { type: 'rug', u: 12.5, v: 4.5, color: '#b08d57' },
      { type: 'tv', u: 12.5, v: 0.4, a: 0 }, { type: 'sofa', u: 12.5, v: 6.6, a: Math.PI, color: '#3b2f2f' },
      { type: 'armchair', u: 10.2, v: 4.4, a: -Math.PI / 2, color: '#3b2f2f' }, { type: 'coffeeTable', u: 12.5, v: 4.5 },
      { type: 'bar', u: 15.55, v: 3.0, a: Math.PI / 2 }, { type: 'aquarium', u: 15.6, v: 7.4, a: Math.PI / 2 },
      { type: 'safe', u: 15.45, v: 10.6, a: Math.PI / 2, perk: 'locker' },
      { type: 'blueprintTable', u: 2.6, v: 8.2, a: 0, perk: 'phone' },
      { type: 'hardHats', u: 0.3, v: 6.4, a: -Math.PI / 2 }, { type: 'cementBags', u: 1.2, v: 11.1 },
      { type: 'plant', u: 5.0, v: 11.3 }, { type: 'plant', u: 11.2, v: 11.3 }, { type: 'poster', u: 12.5, v: 11.95, a: Math.PI, color: '#ffb703' },
    ],
  },
  // Daniel: a rooftop studio. Mattress on the floor, DJ decks, delivery bags everywhere, a bed for Chop.
  daniel: {
    partitions: [{ u0: 10, u1: 10.2, v0: 0, v1: 2.6 }],
    furniture: [
      { type: 'mattress', u: 2.0, v: 1.4, a: 0, color: '#2a9d8f', perk: 'bed' }, { type: 'dogBed', u: 4.3, v: 0.8 },
      { type: 'deskDj', u: 7.0, v: 0.55, a: 0, perk: 'phone' }, { type: 'speaker', u: 5.3, v: 0.4 }, { type: 'speaker', u: 8.7, v: 0.4 },
      { type: 'beanbag', u: 7.0, v: 2.7, color: '#e76f51' }, { type: 'rug', u: 7.0, v: 2.6, color: '#264653' },
      { type: 'fridge', u: 11.0, v: 0.45 }, { type: 'kitchen', u: 13.8, v: 0.45, a: 0 },
      { type: 'diningTable', u: 13.4, v: 4.2 }, { type: 'clothesRack', u: 0.4, v: 5.6, a: -Math.PI / 2, perk: 'wardrobe' },
      { type: 'bagsPile', u: 15.1, v: 7.0 }, { type: 'bikeRack', u: 15.4, v: 10.0, a: Math.PI / 2 },
      { type: 'toolChest', u: 0.9, v: 10.9, a: Math.PI, perk: 'locker' }, { type: 'bookshelf', u: 3.4, v: 11.7, a: Math.PI },
      { type: 'plant', u: 11.3, v: 11.3 }, { type: 'poster', u: 4.0, v: 0.05, a: 0, color: '#8338ec' }, { type: 'poster', u: 13.0, v: 11.95, a: Math.PI, color: '#ff006e' },
    ],
  },
  // Hezi: a caravan by the airport fence that is somehow bigger inside. Airline seats, a propeller, a flight sim.
  hezi: {
    partitions: [{ u0: 0, u1: 4.5, v0: 3.4, v1: 3.6 }],
    furniture: [
      { type: 'cot', u: 1.0, v: 1.6, a: 0, color: '#606c38', perk: 'bed' }, { type: 'jerrycans', u: 3.4, v: 0.4 },
      { type: 'propeller', u: 8.0, v: 0.2, a: 0 }, { type: 'kettle', u: 8.0, v: 0.45, a: 0 },
      { type: 'simCockpit', u: 13.4, v: 1.0, a: 0, perk: 'phone' },
      { type: 'planeSeats', u: 4.0, v: 6.4, a: Math.PI / 2, color: '#1d3557' }, { type: 'mapTable', u: 11.6, v: 6.0 },
      { type: 'chairStack', u: 15.4, v: 5.2 }, { type: 'chairStack', u: 15.4, v: 6.2 }, { type: 'chairStack', u: 14.5, v: 5.7 },
      { type: 'locker', u: 0.45, v: 9.4, a: -Math.PI / 2, perk: 'locker' }, { type: 'clothesRack', u: 15.6, v: 9.8, a: Math.PI / 2, perk: 'wardrobe' },
      { type: 'jerrycans', u: 1.2, v: 11.6 }, { type: 'poster', u: 4.5, v: 11.95, a: Math.PI, color: '#e63946' },
    ],
  },
};
