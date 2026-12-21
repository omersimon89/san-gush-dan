// @ts-check
// Phase 4 tests: full map, crater (override pads), water / flood / kayak, desert surfaces, map locations.
import { Colliders } from '../src/physics/Colliders.js';
import { VehicleBody } from '../src/physics/VehicleBody.js';
import { CharacterBody } from '../src/physics/CharacterBody.js';
import { Water, WATER } from '../src/physics/Water.js';
import { VEHICLES } from '../src/data/vehicles.js';
import { PROTAGONISTS } from '../src/characters/protagonists.js';
import { buildMap, locationAt, districtAt } from '../src/world/mapLayout.js';

const DT = 1 / 60;
const steps = (seconds, fn) => { for (let i = 0; i < Math.round(seconds / DT); i++) fn(); };

/** @param {(name:string, fn:() => void) => void} test @param {(c:any, m:string) => void} assert */
export function phase4Tests(test, assert) {
  const L = buildMap();
  const world = () => {
    const w = new Colliders();
    L.colliders.forEach((c) => w.addBox(c));
    L.pads.forEach((p) => w.addPad(p));
    const B = L.bounds;
    w.setBounds(B.minX, B.maxX, B.minZ, B.maxZ);
    w.water = new Water(L);
    return w;
  };
  const drive = (spec, w, x, z, angle, seconds) => {
    const b = new VehicleBody(spec, x, z, angle);
    b.occupied = true; b.throttle = 1;
    steps(seconds, () => b.step(DT, w));
    return b;
  };

  test('map: every district has landmarks (towers, crater, Rothschild median, desert, sea)', () => {
    assert(L.towers.filter((t) => t.style === 'glass' && !t.canyon).length === 3, 'three Azrieli towers');
    assert(L.towers.filter((t) => t.canyon).length >= 12, 'glass towers line the Ayalon');
    assert(L.towers.filter((t) => t.style === 'blueGlass' && !t.canyon).length === 4, 'four Diamond Exchange towers');
    assert(L.crater && L.hideouts.some((h) => h.key === 'bursaCrater'), 'crater + hideout');
    assert(L.kiosks.length >= 4 && L.sinkholes.length >= 6, `kiosks ${L.kiosks.length}, sinkholes ${L.sinkholes.length}`);
    assert(L.water.some((b) => b.key === 'deadSea'), 'Dead Sea');
  });

  test('crater: the pit floor is below street level and the ramp climbs out', () => {
    const w = world(), c = L.crater, p = c.pit;
    assert(w.groundHeight((p.minX + p.maxX) / 2, p.minZ + 8) === c.floorY, 'pit floor');
    const rx = (c.ramp.minX + c.ramp.maxX) / 2;
    const low = w.groundHeight(rx, c.ramp.bottom + 0.5), high = w.groundHeight(rx, c.ramp.top - 0.5);
    assert(low < -2 && high > -0.5 && high > low, `ramp ${low.toFixed(2)} → ${high.toFixed(2)}`);
  });

  test('crater: a character walks down the ramp to the floor', () => {
    const w = world(), c = L.crater, rx = (c.ramp.minX + c.ramp.maxX) / 2;
    const b = new CharacterBody(PROTAGONISTS.avi.move);
    b.x = rx; b.z = c.ramp.top + 4; b.y = 0.15;
    steps(10, () => b.step(DT, { x: 0, z: -1 }, false, false, w));
    assert(b.y < c.floorY + 0.5, `still at y=${b.y.toFixed(2)}, z=${b.z.toFixed(1)}`);
  });

  test('water: the flood fills zones; a car stalls in deep water', () => {
    const w = world(), water = /** @type {Water} */ (w.water), z = water.zones.find((q) => q.key === 'ayalon');
    const x = (z.minX + z.maxX) / 2 - 6, zz = 40; // in the sunken stretch, clear of the bridges
    assert(w.waterDepth(x, zz) <= 0, 'dry before the flood');
    water.setFlood(1);
    assert(w.waterDepth(x, zz) > WATER.stall, 'deep after the flood');
    const b = drive(VEHICLES.mazda3, w, x, 60, -Math.PI / 2, 4);
    assert(b.stalled, 'engine should drown');
  });

  test('kayak: fast on water, nearly stuck on land', () => {
    const w = world(), water = /** @type {Water} */ (w.water), z = water.zones.find((q) => q.key === 'ayalon');
    water.setFlood(1);
    const x = (z.minX + z.maxX) / 2 - 6;
    const wet = drive(VEHICLES.kayak, w, x, 100, -Math.PI / 2, 4);
    water.setFlood(0);
    const dry = drive(VEHICLES.kayak, w, x, 100, -Math.PI / 2, 4);
    assert(Math.abs(wet.forwardSpeed) > 8, `on water ${wet.forwardSpeed.toFixed(1)}`);
    assert(Math.abs(dry.forwardSpeed) < 2, `on land ${dry.forwardSpeed.toFixed(1)}`);
  });

  test('desert: the RZR beats the Mazda on sand', () => {
    const w = world(), rzr = L.spawns.vehicles.find((v) => v.type === 'rzr');
    const x = 340, zz = 100; // open sand below the Jerusalem plateau's west face (driving south)
    assert(w.surfaceAt(x, zz) === 'sand', `surface ${w.surfaceAt(x, zz)}`);
    const a = drive(VEHICLES.rzr, w, x, zz, Math.PI / 2, 3).forwardSpeed, b = drive(VEHICLES.mazda3, w, x, zz, Math.PI / 2, 3).forwardSpeed;
    assert(a > b * 1.4, `rzr ${a.toFixed(1)} vs mazda ${b.toFixed(1)}`);
    assert(rzr && w.surfaceAt(rzr.x, rzr.z) !== 'road', 'RZR waits at the rest stop');
  });

  test('locations: districts and areas across the map', () => {
    const az = L.areas.find((a) => a.key === 'azrieli');
    assert(locationAt(L, (az.minX + az.maxX) / 2, (az.minZ + az.maxZ) / 2).key === 'azrieli', 'Azrieli');
    assert(locationAt(L, 190, 40).key === 'ayalon', 'Ayalon');
    assert(locationAt(L, 590, 0).key === 'deadSea', 'Dead Sea');
    assert(districtAt(L, 495, -40) === 'desert', 'desert district');
    assert(districtAt(L, 416, 0) === 'jerusalemHills', 'Jerusalem on its ridge');
  });
}
