// @ts-check
/**
 * Money (₪): what comes in, what goes out, the shops' price lists and the jobs' pay.
 * Kombina stays street cred (abilities, bribes, the K shop); everything here is cash.
 */
export const MONEY = {
  start: 600, max: 9_999_999,
  /** Income. */
  cashPickup: 150,          // the cash envelopes on the street (they also give a little Kombina)
  king: 300,                // שרשר המלך's blessing (plus his Kombina)
  missionPerKombina: 25,    // a story mission pays its Kombina reward × this in shekels
  droneDown: 60,
  /** Fines. */
  droneTicket: 120, policeTicket: 150,
  bustShare: 0.15, bustMin: 250, // busted: this share of your cash (at least bustMin, if you have it)
  hospitalBill: 200,
};

/**
 * Everything the shops sell. kind: outfit (colors on the protagonist), gear (weapons / ammo / chairs / vest),
 * food (health, buffs), garage (repairs, upgrades for the crew's vehicles, a car of your own).
 * Names and descriptions are in strings.shops.he.js under the same id.
 */
export const ITEMS = {
  // Clothing (top / bottoms / shoes / hat tint the model's outfit parts; 'own' = back to the character's own clothes).
  ownClothes: { kind: 'outfit', price: 0, outfit: null },
  tracksuit: { kind: 'outfit', price: 180, outfit: { top: '#1d3557', bottoms: '#1d3557', shoes: '#f1f1f1' } },
  hawaiian: { kind: 'outfit', price: 150, outfit: { top: '#ff7f50', bottoms: '#efe3c8', shoes: '#8b5a2b' } },
  suit: { kind: 'outfit', price: 650, outfit: { top: '#23252b', bottoms: '#23252b', shoes: '#111111' } },
  workwear: { kind: 'outfit', price: 220, outfit: { top: '#5b6b2f', bottoms: '#4a4a3a', shoes: '#3b2b1b' } },
  beachwear: { kind: 'outfit', price: 120, outfit: { top: '#00b4d8', bottoms: '#ffd166', shoes: '#ffffff' } },
  // Gear.
  pistolAmmo: { kind: 'gear', price: 120, weapon: 'pistol', amount: 24 },
  rifle: { kind: 'gear', price: 950, weapon: 'rifle', amount: 60 },
  rpg: { kind: 'gear', price: 2400, weapon: 'rpg', amount: 3 },
  amba: { kind: 'gear', price: 600, weapon: 'amba', amount: 80 },
  shakshuka: { kind: 'gear', price: 1200, weapon: 'shakshuka', amount: 6 },
  boxa: { kind: 'gear', price: 800, weapon: 'boxa', amount: 1 },
  chairs: { kind: 'gear', price: 90, chairs: 10 },
  vest: { kind: 'gear', price: 450, armor: 60 },
  // Food.
  falafel: { kind: 'food', price: 25, heal: 40 },
  sabich: { kind: 'food', price: 40, heal: 70 },
  shakshukaPan: { kind: 'food', price: 60, heal: 999 },
  coffee: { kind: 'food', price: 15, boost: { speed: 1.15, seconds: 60 } },
  // Garage.
  repair: { kind: 'garage', price: 150, repair: true },
  engine: { kind: 'garage', price: 1500, upgrade: 'engine' },
  tires: { kind: 'garage', price: 900, upgrade: 'tires' },
  armorPlates: { kind: 'garage', price: 1200, upgrade: 'armor' },
  paint: { kind: 'garage', price: 200, paint: true },
  ownCar: { kind: 'garage', price: 6000, car: 'sedan' },
  // Terminal 3 and the malls' carts.
  pilotJacket: { kind: 'outfit', price: 380, outfit: { top: '#1d3557', bottoms: '#2b2d42', shoes: '#111111' } },
  neckPillow: { kind: 'gear', price: 140, armor: 25 },
  bureka: { kind: 'food', price: 20, heal: 30 },
  icedCoffee: { kind: 'food', price: 22, boost: { speed: 1.1, seconds: 90 } },
};

/** What a crew vehicle upgrade does (multipliers on its spec). Owned upgrades are saved. */
export const UPGRADES = {
  engine: { maxSpeed: 1.12, accel: 1.18 },
  tires: { grip: 1.18, driftGrip: 1.12 },
  armor: { maxHealth: 1.4 },
};

/** Paint colors the garage picks from. */
export const PAINTS = ['#c0392b', '#1d70b8', '#f1c40f', '#2ecc71', '#ecf0f1', '#8e44ad', '#e67e22', '#222831'];

/**
 * Shops: which items each kind sells, and a price factor (Eilat has no VAT).
 * Where they are: data/interiors.js (counters inside) and world/layout (kiosks, garages) list their ids.
 */
export const STORES = {
  clothes: { items: ['ownClothes', 'tracksuit', 'hawaiian', 'suit', 'workwear', 'beachwear'], factor: 1 },
  clothesNoVat: { items: ['ownClothes', 'tracksuit', 'hawaiian', 'suit', 'workwear', 'beachwear'], factor: 0.83 },
  gear: { items: ['pistolAmmo', 'rifle', 'rpg', 'amba', 'shakshuka', 'boxa', 'chairs', 'vest'], factor: 1 },
  food: { items: ['falafel', 'sabich', 'shakshukaPan', 'coffee'], factor: 1 },
  foodNoVat: { items: ['falafel', 'sabich', 'shakshukaPan', 'coffee'], factor: 0.83 },
  garage: { items: ['repair', 'engine', 'tires', 'armorPlates', 'paint', 'ownCar'], factor: 1 },
  dutyFree: { items: ['ownClothes', 'suit', 'hawaiian', 'pilotJacket', 'beachwear', 'chairs', 'vest'], factor: 0.8 },
  coffeeShop: { items: ['coffee', 'icedCoffee', 'bureka', 'sabich'], factor: 1.2 },
  travelGear: { items: ['neckPillow', 'vest', 'chairs', 'pistolAmmo', 'beachwear'], factor: 1.1 },
  /** How close you must stand to a counter / kiosk / garage pad. */
  range: 2.6, garageRange: 7,
};

/**
 * Jobs (F at a job board). courier: pick a package up, deliver it before the clock runs out; taxi: in a car,
 * pick up a passenger and drive them; shift: stand behind the stall and serve customers (F) as they come.
 * pay = base + perMeter × the trip length (+ tip for time left). Destinations are picked on sidewalks
 * between minTrip and maxTrip meters away.
 */
export const JOBS = {
  courier: { base: 80, perMeter: 0.35, minTrip: 120, maxTrip: 420, secondsPerMeter: 0.16, minTime: 35, tip: 2, radius: 4 },
  taxi: { base: 120, perMeter: 0.45, minTrip: 200, maxTrip: 700, secondsPerMeter: 0.11, minTime: 40, tip: 3, radius: 6, pickupMax: 160 },
  shift: { perServe: 35, serves: 6, time: 70, every: [3, 6], window: 4, radius: 3.2 },
  /** Between two jobs from the same board. */
  cooldown: 4,
  boardRange: 2.8,
};

/**
 * Job boards: courier hubs (📦), taxi stands (🚕) and falafel stalls that need a shift worker (🧆).
 * Placed from the layout (kiosks, the airport curb, Be'er Sheva) plus fixed Tel Aviv spots on sidewalks.
 * @param {any} layout @returns {{kind:'courier'|'taxi'|'shift', x:number, z:number, key:string}[]}
 */
export function jobBoards(layout) {
  const out = [
    { kind: 'courier', key: 'tlvHub', x: 54, z: 12.5 },
    { kind: 'taxi', key: 'tlvStand', x: 126, z: -38 },
  ];
  const tlvKiosk = layout.kiosks.find((k) => k.x > -130 && k.x < 330 && k.z > -130 && k.z < 250);
  // Behind the counter: the worker stands at the kiosk's back.
  if (tlvKiosk) out.push({ kind: 'shift', key: 'tlvStall', x: tlvKiosk.x - Math.cos(tlvKiosk.angle) * 3.4, z: tlvKiosk.z - Math.sin(tlvKiosk.angle) * 3.4 });
  const A = layout.airport;
  if (A) out.push({ kind: 'taxi', key: 'airportStand', x: 330, z: (A.curb.minZ + A.curb.maxZ) / 2 + 3 });
  const B = layout.beersheva;
  if (B) {
    out.push({ kind: 'courier', key: 'bsHub', x: B.mallPlaza.minX + 4, z: B.mallPlaza.maxZ - 8 });
    out.push({ kind: 'taxi', key: 'bsStand', x: B.station.minX + 6, z: B.station.minZ - 5 });
    out.push({ kind: 'shift', key: 'bsStall', x: B.market.minX + 8, z: B.market.minZ + 8 + 2.6 }); // in front of the first stall
  }
  const eilat = layout.kiosks.find((k) => k.z > 1000);
  if (eilat) out.push({ kind: 'courier', key: 'eilatHub', x: eilat.x + 4, z: eilat.z + 2 });
  return out;
}
