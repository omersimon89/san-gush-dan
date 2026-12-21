// @ts-check
/**
 * Vehicle designs: the shapes of the everyday cars on Israeli roads, as proportions (meters; x forward from the car's
 * center, y up from the ground). Generic look-alikes: no makes, badges or logos. render/models/vehicleKit.js builds
 * them; data/vehicles.js says which spec drives which design.
 *
 * Car fields: L W H length / width / height · wr wheel radius · wb wheelbase · axle where the wheelbase's middle sits ·
 * gc body bottom · belt window line · hood hood height at the windshield's foot → nose at the front face ·
 * deck trunk height · tail rear face top · ws windshield foot · rf / rr roof front / rear · rg rear glass foot ·
 * cab glasshouse width (× W) · head / tail light style · grille · extras.
 */

/** @typedef {{kind:'car'|'van'|'bus', L:number, W:number, H:number, wr:number, wb:number, axle:number, gc:number,
 *  belt:number, hood:number, nose:number, deck:number, tail:number, ws:number, rf:number, rr:number, rg:number, cab:number,
 *  head:'slim'|'square'|'round', tailLight:'wide'|'vertical'|'strip', grille:'wide'|'slot'|'tall', spoiler?:boolean,
 *  rails?:boolean, label:string}} Design */

/** @type {Record<string, Design>} */
export const DESIGNS = {
  /** The crew's tired 2008 Mazda 3 sedan: round, a little droopy. */
  mazda: { kind: 'car', L: 4.5, W: 1.75, H: 1.47, wr: 0.31, wb: 2.64, axle: 0.05, gc: 0.2, belt: 0.95, hood: 0.86, nose: 0.68, deck: 0.98, tail: 0.88,
    ws: 0.72, rf: 0.0, rr: -0.92, rg: -1.45, cab: 0.84, head: 'slim', tailLight: 'wide', grille: 'slot', label: 'compact sedan' },
  /** The country's most common family sedan (Corolla-like). */
  sedan: { kind: 'car', L: 4.62, W: 1.78, H: 1.45, wr: 0.32, wb: 2.7, axle: 0.02, gc: 0.19, belt: 0.95, hood: 0.86, nose: 0.66, deck: 0.98, tail: 0.88,
    ws: 0.78, rf: 0.04, rr: -0.98, rg: -1.56, cab: 0.86, head: 'slim', tailLight: 'wide', grille: 'wide', label: 'family sedan' },
  /** A small five-door hatch (the leasing-company favorite). */
  hatch: { kind: 'car', L: 4.05, W: 1.74, H: 1.49, wr: 0.31, wb: 2.56, axle: 0.06, gc: 0.19, belt: 0.97, hood: 0.88, nose: 0.68, deck: 1.0, tail: 0.98,
    ws: 0.66, rf: -0.02, rr: -1.62, rg: -1.92, cab: 0.86, head: 'slim', tailLight: 'vertical', grille: 'slot', spoiler: true, label: 'hatchback' },
  /** The compact crossover everyone's uncle drives (Tucson / Sportage-like). */
  suv: { kind: 'car', L: 4.52, W: 1.86, H: 1.66, wr: 0.37, wb: 2.68, axle: 0.04, gc: 0.3, belt: 1.12, hood: 1.02, nose: 0.92, deck: 1.12, tail: 1.06,
    ws: 0.82, rf: 0.22, rr: -1.78, rg: -2.04, cab: 0.86, head: 'slim', tailLight: 'strip', grille: 'tall', rails: true, spoiler: true, label: 'compact SUV' },
  /** The police liftback cruiser (Octavia-like): long fastback, white with the blue stripe. */
  cruiser: { kind: 'car', L: 4.7, W: 1.81, H: 1.47, wr: 0.32, wb: 2.69, axle: 0.0, gc: 0.19, belt: 0.96, hood: 0.87, nose: 0.68, deck: 1.0, tail: 0.92,
    ws: 0.82, rf: 0.08, rr: -0.82, rg: -1.82, cab: 0.86, head: 'square', tailLight: 'wide', grille: 'wide', label: 'liftback' },
  /** The big executive sedan the taxi stations swear by. */
  taxi: { kind: 'car', L: 4.86, W: 1.84, H: 1.48, wr: 0.33, wb: 2.84, axle: 0.0, gc: 0.19, belt: 0.97, hood: 0.88, nose: 0.68, deck: 1.0, tail: 0.9,
    ws: 0.86, rf: 0.1, rr: -1.06, rg: -1.7, cab: 0.86, head: 'square', tailLight: 'wide', grille: 'wide', label: 'executive sedan' },
  /** A low two-door coupe for the guy revving at the light. */
  sports: { kind: 'car', L: 4.42, W: 1.9, H: 1.26, wr: 0.34, wb: 2.52, axle: -0.05, gc: 0.13, belt: 0.82, hood: 0.7, nose: 0.52, deck: 0.86, tail: 0.8,
    ws: 0.52, rf: -0.38, rr: -1.02, rg: -1.78, cab: 0.8, head: 'slim', tailLight: 'strip', grille: 'slot', spoiler: true, label: 'coupe' },
  /** A white delivery van with a high roof. */
  van: { kind: 'van', L: 5.5, W: 2.0, H: 2.45, wr: 0.36, wb: 3.3, axle: 0.1, gc: 0.25, belt: 1.18, hood: 1.08, nose: 0.92, deck: 2.4, tail: 2.4,
    ws: 1.92, rf: 1.42, rr: -2.7, rg: -2.75, cab: 0.96, head: 'tall', tailLight: 'vertical', grille: 'wide', label: 'delivery van' },
  /** The green-and-white city bus. */
  bus: { kind: 'bus', L: 11.2, W: 2.5, H: 3.05, wr: 0.5, wb: 5.8, axle: -0.35, gc: 0.3, belt: 1.2, hood: 1.0, nose: 1.0, deck: 3.0, tail: 3.0,
    ws: 5.5, rf: 5.4, rr: -5.5, rg: -5.55, cab: 0.98, head: 'square', tailLight: 'vertical', grille: 'wide', label: 'city bus' },
};

/** Paint / livery for the special designs. */
export const LIVERY = {
  police: { body: '#f4f6f8', stripe: '#1d4fa0', stripe2: '#e9c46a' },
  policeVan: { body: '#2c3440', stripe: '#1d4fa0' },
  taxi: { body: '#f1f1ee', sign: '#f5cc16' },
  bus: { body: '#f3f4f1', skirt: '#1f7a3a', stripe: '#2fa84f' },
  van: { body: '#f4f4f2' },
};

/** What the ambient traffic is made of: spec id → weight. The jam (cars 8 m apart) skips the long ones. */
export const TRAFFIC_MIX = { sedan: 30, hatch: 22, suv: 20, taxi: 8, sports: 5, delivery: 7, bus: 3, scooter: 5 };
export const JAM_SKIP = ['bus', 'scooter'];

/** Which traffic spec a random number in [0, 1) picks. @param {number} u @param {boolean} [jam] */
export function pickTraffic(u, jam = false) {
  const list = Object.entries(TRAFFIC_MIX).filter(([k]) => !jam || !JAM_SKIP.includes(k));
  let t = u * list.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of list) { if ((t -= w) < 0) return k; }
  return list[list.length - 1][0];
}
