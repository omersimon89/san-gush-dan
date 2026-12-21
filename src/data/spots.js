// @ts-check
/**
 * Where gameplay things live, derived from the generated layout: pickups, inspector drones, the guard.
 * Pure data, no three.js.
 */

export const PICKUP_TYPES = {
  falafel: { amount: 40, respawn: 30, radius: 1.3 },
  chair: { amount: 3, respawn: 25, radius: 1.3 },
  cash: { amount: 25, respawn: 60, radius: 1.3 },
};

/** @param {any} layout */
export function gameplaySpots(layout) {
  const f = layout.fountain, c = layout.construction;
  const park = layout.areas.find((a) => a.key === 'meirPark');
  const pc = { x: (park.minX + park.maxX) / 2, z: (park.minZ + park.maxZ) / 2 };
  const pit = c.pit, pitC = { x: (pit.minX + pit.maxX) / 2, z: (pit.minZ + pit.maxZ) / 2 };
  const sk = c.skeleton;
  const mid = (key) => { const a = layout.areas.find((x) => x.key === key); return a ? { x: (a.minX + a.maxX) / 2, z: (a.minZ + a.maxZ) / 2 } : null; };
  const az = mid('azrieli'), de = mid('diamondExchange'), rs = mid('restStop'), roth = layout.kiosks.find((k) => k.z > 150);
  const crater = layout.crater?.pit, cc = crater && { x: (crater.minX + crater.maxX) / 2, z: (crater.minZ + crater.maxZ) / 2 };
  const extra = [
    roth && { type: 'falafel', x: roth.x + 4, z: roth.z + 2.6 },       // Rothschild kiosk
    rs && { type: 'falafel', x: rs.x + 2, z: rs.z - 3 },               // the last kiosk before the desert
    rs && { type: 'chair', x: rs.x + 6, z: rs.z - 3 },
    az && { type: 'chair', x: az.x, z: az.z + 26 },                     // Azrieli plaza
    de && { type: 'cash', x: de.x + 4, z: de.z },                       // Diamond Exchange: someone dropped something
    cc && { type: 'cash', x: cc.x - 8, z: cc.z },                       // bottom of the crater
    cc && { type: 'falafel', x: cc.x + 8, z: cc.z - 6 },
  ].filter(Boolean);
  return {
    pickups: [
      ...extra,
      { type: 'falafel', x: f.x - 16, z: f.z - 20 },          // by the kiosk
      { type: 'falafel', x: pc.x + 6, z: pc.z },               // Meir Park path
      { type: 'falafel', x: pitC.x, z: pitC.z + 5 },           // inside the TAMA site
      { type: 'chair', x: 7.2, z: -27.4 },                     // the café, obviously
      { type: 'chair', x: f.x + 8, z: f.z - 12 },              // Dizengoff Square
      { type: 'chair', x: pc.x - 6, z: pc.z },                 // Meir Park path
      { type: 'chair', x: sk.minX + (sk.maxX - sk.minX) * 0.25, z: (sk.minZ + sk.maxZ) / 2 + 2 }, // TAMA skeleton
      { type: 'cash', x: pitC.x, z: pitC.z - 4 },              // TAMA site: the contractor's "petty cash"
    ],
    drones: [
      { kind: 'circle', cx: f.x, cz: f.z, r: 16, alt: 9 },
      { kind: 'line', x1: -60, z1: 0, x2: 60, z2: 0, alt: 10 },
      { kind: 'line', x1: -110, z1: 170, x2: 170, z2: 170, alt: 11 },   // Rothschild: checking bike lanes
      { kind: 'circle', cx: de ? de.x : 240, cz: de ? de.z : -45, r: 30, alt: 14 },
    ],
    guard: { post: c.guardPost, aside: c.guardAside, gate: c.gate },
  };
}
