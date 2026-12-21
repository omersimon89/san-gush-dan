// @ts-check
/**
 * The story: missions as data. Pure — no three.js, no DOM. Text lives in ui/strings.missions.he.js (same ids).
 *
 * Step types:
 *   talk   {lines}                      play a phone-chat dialogue (MISSIONS_HE[id].talk[lines])
 *   goto   {at, r?, foot?, vehicle?, time?, item?}  reach a place (on foot / in a vehicle type), optionally within `time` s
 *   wait   {at, r?, seconds}            stay inside a place for that long (leaving resets the clock)
 *   mount  {vehicle}                    get into a vehicle of that type
 *   wanted {stars}                      the police notice you: wanted level jumps to at least `stars`
 *   escape {}                           lose the police
 *   count  {event, target, n}           bus events (e.g. chairs hitting drones)
 *   event  {start}                      start a world event (Yom Kippur, flood)
 * Mission fields: who ('avi'|'daniel'|'hezi'|'any'), at (start place), after (ids), reward, ni (a National Insurance
 * letter: envelope marker), keep ({vehicle, minHealth}: fail if that vehicle drops below the health fraction).
 */

export const MISSIONS = [
  {
    id: 'tamaComeback', who: 'avi', at: 'aviBase', after: [], reward: 40,
    steps: [
      { type: 'talk', lines: 'intro' },
      { type: 'goto', at: 'tamaGate', r: 7 },
      { type: 'goto', at: 'tamaPermit', r: 2.2, foot: true, item: 'folder' },
      { type: 'wanted', stars: 1 },
      { type: 'escape' },
      { type: 'talk', lines: 'outro' },
    ],
  },
  {
    id: 'firstDelivery', who: 'daniel', at: 'danielBase', after: [], reward: 40,
    steps: [
      { type: 'talk', lines: 'intro' },
      { type: 'goto', at: 'squareKiosk', r: 3.5, item: 'bag' },
      { type: 'goto', at: 'azrieliPlaza', r: 5, time: 110 },
      { type: 'talk', lines: 'mid' },
      { type: 'goto', at: 'diamondDoor', r: 5, time: 75 },
      { type: 'talk', lines: 'outro' },
    ],
  },
  {
    id: 'flightMode', who: 'hezi', at: 'heziBase', after: [], reward: 45,
    steps: [
      { type: 'talk', lines: 'intro' },
      { type: 'count', event: 'combat:hit', target: 'drone', n: 2 },
      { type: 'wanted', stars: 2 },
      { type: 'goto', at: 'craterFloor', r: 9 },
      { type: 'escape' },
      { type: 'talk', lines: 'outro' },
    ],
  },
  {
    id: 'niLetter1', who: 'any', at: 'mailbox', after: ['tamaComeback'], reward: 60, ni: true,
    steps: [
      { type: 'talk', lines: 'intro' },
      { type: 'goto', at: 'niBranch', r: 3.5, time: 120 },
      { type: 'wait', at: 'niBranch', r: 4, seconds: 15 },
      { type: 'talk', lines: 'clerk' },
      { type: 'goto', at: 'rothKiosk', r: 4, time: 110, item: 'form' },
      { type: 'goto', at: 'niBranch', r: 3.5, time: 110 },
      { type: 'talk', lines: 'outro' },
    ],
  },
  {
    id: 'chairsToCrater', who: 'avi', at: 'aviBase', after: ['tamaComeback', 'niLetter1'], reward: 60,
    keep: { vehicle: 'mazda3', minHealth: 0.3 },
    steps: [
      { type: 'talk', lines: 'intro' },
      { type: 'goto', at: 'restStop', r: 8, vehicle: 'mazda3' },
      { type: 'goto', at: 'craterFloor', r: 10, vehicle: 'mazda3' },
      { type: 'talk', lines: 'outro' },
    ],
  },
  {
    id: 'kippurDelivery', who: 'daniel', at: 'danielBase', after: ['firstDelivery', 'niLetter1'], reward: 60,
    steps: [
      { type: 'talk', lines: 'intro' },
      { type: 'event', start: 'yomKippur' },
      { type: 'goto', at: 'rothKiosk', r: 4, item: 'bag' },
      { type: 'goto', at: 'azrieliPlaza', r: 5, vehicle: 'ebike', time: 140 },
      { type: 'talk', lines: 'outro' },
    ],
  },
  {
    id: 'kayakRescue', who: 'hezi', at: 'heziBase', after: ['flightMode', 'niLetter1'], reward: 70,
    steps: [
      { type: 'talk', lines: 'intro' },
      { type: 'event', start: 'flood' },
      { type: 'mount', vehicle: 'kayak' },
      { type: 'goto', at: 'ayalonNorth', r: 7, vehicle: 'kayak' },
      { type: 'goto', at: 'ayalonSouth', r: 8, vehicle: 'kayak', time: 90 },
      { type: 'talk', lines: 'outro' },
    ],
  },
  {
    id: 'niFinal', who: 'any', at: 'mailbox', after: ['chairsToCrater', 'kippurDelivery', 'kayakRescue'], reward: 150, ni: true, finale: true,
    steps: [
      { type: 'talk', lines: 'intro' },
      { type: 'wanted', stars: 3 },
      { type: 'goto', at: 'lastKiosk', r: 10 },
      { type: 'escape' },
      { type: 'goto', at: 'deadSeaShore', r: 12, foot: true },
      { type: 'talk', lines: 'outro' },
    ],
  },
];

/** Extra wait between a talk line and the next, per character of text (seconds). */
export const DIALOGUE = { typing: 0.9, perChar: 0.045, min: 1.6, max: 5.5 };

/**
 * Named places the missions use, computed from the layout. Each is nudged to the nearest spot clear of colliders.
 * @param {any} L layout
 * @returns {Record<string, {x:number, z:number}>}
 */
export function missionPlaces(L) {
  const area = (key) => L.areas.find((a) => a.key === key);
  const mid = (a) => ({ x: (a.minX + a.maxX) / 2, z: (a.minZ + a.maxZ) / 2 });
  const road = (key) => L.roads.find((r) => r.key === key);
  const sq = area('dizengoffSquare'), az = area('azrieli'), de = area('diamondExchange'), rs = area('restStop');
  const squareKiosk = L.kiosks.find((k) => k.x > sq.minX && k.x < sq.maxX && k.z > sq.minZ && k.z < sq.maxZ);
  const rothKiosk = L.kiosks.filter((k) => !k.sign && k.z > 150).sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0];
  const lastKiosk = L.kiosks.find((k) => k.sign === 'lastKiosk');
  const c = L.construction, pit = c.pit, crater = L.crater, ay = road('ayalon'), jab = road('jabotinsky');
  const crew = L.spawns.crew;
  const raw = {
    aviBase: { x: crew.avi.x + 2.5, z: crew.avi.z + 2 },
    danielBase: { x: crew.daniel.x - 1.5, z: crew.daniel.z - 3 },
    heziBase: { x: crew.hezi.x + 3, z: crew.hezi.z + 2 },
    mailbox: { x: squareKiosk.x + 4, z: squareKiosk.z + 0.5 },
    tamaGate: { x: c.guardPost.x + 4, z: c.guardPost.z },
    tamaPermit: { x: (pit.minX + pit.maxX) / 2, z: (pit.minZ + pit.maxZ) / 2 },
    squareKiosk: { x: squareKiosk.x + 2.6, z: squareKiosk.z + 2.6 },
    rothKiosk: { x: rothKiosk.x + 3.4, z: rothKiosk.z },
    azrieliPlaza: { x: mid(az).x, z: az.maxZ - 12 },
    diamondDoor: mid(de),
    craterFloor: { x: (crater.pit.minX + crater.pit.maxX) / 2, z: (crater.pit.minZ + crater.pit.maxZ) / 2 },
    niBranch: { x: jab.c + jab.width / 2 + 2.3, z: -45 },
    restStop: { x: mid(rs).x + 6, z: rs.minZ + 4 },
    lastKiosk: { x: lastKiosk.x + 4, z: lastKiosk.z - 3 },
    ayalonNorth: { x: ay.c - 7, z: -70 }, // both on the trench floor, where the flood is
    ayalonSouth: { x: ay.c + 7, z: 70 },
    deadSeaShore: { x: L.water.find((w) => w.key === 'deadSea').minX + 14, z: 40 },
  };
  const out = {};
  for (const [k, p] of Object.entries(raw)) out[k] = clearSpot(L, p.x, p.z);
  return out;
}

/** The nearest point (spiral search) not inside a solid collider. */
function clearSpot(L, x, z, r = 0.8) {
  const blocked = (px, pz) => L.colliders.some((b) => b.height > 0.25 && !b.only && px > b.minX - r && px < b.maxX + r && pz > b.minZ - r && pz < b.maxZ + r);
  if (!blocked(x, z)) return { x, z };
  for (let d = 1; d <= 12; d += 1) {
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (!blocked(px, pz)) return { x: px, z: pz };
    }
  }
  return { x, z };
}
