// @ts-check
// Phase 6 tests: the whole-country map (regions, hills, ice, Dead Sea floating), the arsenal, and ballistics.
import { Colliders } from '../src/physics/Colliders.js';
import { VehicleBody } from '../src/physics/VehicleBody.js';
import { CharacterBody } from '../src/physics/CharacterBody.js';
import { Water } from '../src/physics/Water.js';
import { aimAssist, bulletEnd, Flyer } from '../src/physics/Shot.js';
import { VEHICLES } from '../src/data/vehicles.js';
import { PROTAGONISTS } from '../src/characters/protagonists.js';
import { WEAPONS } from '../src/data/weapons.js';
import { Arsenal } from '../src/systems/Arsenal.js';
import { buildMap, locationAt } from '../src/world/mapLayout.js';
import { terrainHeight } from '../src/world/terrain.js';
import { REGIONS, makeBackground } from '../src/world/regions.js';
import { HE } from '../src/ui/strings.he.js';
import { keepPrev, drawPose } from '../src/core/math.js';
import { PERSON_ANIM, NPC_MODELS, WOMEN_MODELS } from '../src/data/assets.js';

const DT = 1 / 60;
const steps = (seconds, fn) => { for (let i = 0; i < Math.round(seconds / DT); i++) fn(); };

/** @param {(name:string, fn:() => void) => void} test @param {(c:any, m:string) => void} assert */
export function phase6Tests(test, assert) {
  const L = buildMap();
  const world = () => {
    const w = new Colliders();
    L.colliders.forEach((c) => w.addBox(c));
    L.pads.forEach((p) => w.addPad(p));
    const B = L.bounds;
    w.setBounds(B.minX, B.maxX, B.minZ, B.maxZ);
    w.water = new Water(L);
    w.terrain = (x, z) => terrainHeight(L.terrain, x, z);
    w.background = makeBackground(L.roads, w.terrain);
    return w;
  };
  const W = world();

  test('regions: every teleport spot is on a clear road inside the map, with a Hebrew name', () => {
    const B = L.bounds;
    for (const r of REGIONS) {
      const { x, z } = r.tp;
      assert(x > B.minX && x < B.maxX && z > B.minZ && z < B.maxZ, `${r.key} inside`);
      const res = W.resolveCircle(x, z, 0.5, W.groundHeight(x, z));
      assert(Math.hypot(res.x - x, res.z - z) < 0.01, `${r.key} spot is blocked`);
      assert(typeof HE.regions[r.key] === 'string' && HE.regions[r.key].length > 1, `${r.key} label`);
      assert(locationAt(L, x, z), `${r.key} has a location`);
    }
  });

  test('regions: landmarks exist (hotels, Dizengoff Center, port, ski lift, spa, mall, Taba)', () => {
    assert(L.hotelSigns.length >= 5, `hotels ${L.hotelSigns.length}`);
    assert(L.dizCenter && L.dizCenter.wings.length === 2, 'Dizengoff Center wings');
    const haifa = (p) => p.z < -800; // Ashdod's port (Shfela) shares the lists
    assert(L.containers.filter(haifa).length > 20 && L.cranes.filter(haifa).length === 2, `port ${L.containers.length}`);
    assert(L.cranes.length === 4, `Haifa + Ashdod cranes ${L.cranes.length}`);
    assert(L.skiLift && L.lodge, 'Hermon lift + lodge');
    assert(L.spa && L.water.some((w) => w.look === 'mud'), 'mud spa');
    assert(L.eilatMall && L.taba, 'Eilat mall + Taba');
    assert(L.water.some((w) => w.key === 'redSea') && L.water.some((w) => w.key === 'deadSea'), 'seas');
    assert(L.suddenSinkholes.length >= 4 && L.boarSpawns.length >= 4, 'sinkholes + boars');
  });

  test('Carmel: the Mazda climbs דרך הים up the mountain toward Haifa', () => {
    const b = new VehicleBody(VEHICLES.mazda3, -132, -601.75, 0); // the eastbound lane, from Highway 2
    b.occupied = true; b.throttle = 1;
    b.y = W.groundHeight(b.x, b.z);
    steps(6, () => b.step(DT, W));
    assert(b.y > 20 && Math.abs(b.y - W.groundHeight(b.x, b.z)) < 0.5, `only reached y=${b.y.toFixed(1)} at x=${b.x.toFixed(0)}`);
  });

  test('Hermon: ice makes a turning car slide far more than asphalt', () => {
    const slide = (x, z) => {
      const b = new VehicleBody(VEHICLES.mazda3, x, z, -Math.PI / 2);
      b.occupied = true; b.y = W.groundHeight(x, z);
      b.vz = -16; // already moving north
      b.steer = 1; b.throttle = 1;
      let lat = 0;
      steps(1, () => { b.step(DT, W); lat = Math.max(lat, Math.abs(-b.vx * Math.sin(b.angle) + b.vz * Math.cos(b.angle))); });
      return lat;
    };
    const P = L.pads.find((p) => p.surface === 'ice' && p.maxZ < -1000 && p.minX > 320);
    assert(P, 'an ice patch on the Hermon road');
    assert(W.surfaceAt(330, (P.minZ + P.maxZ) / 2) === 'ice', 'surface is ice');
    const onIce = slide(330, P.maxZ - 1), onRoad = slide(330, -830);
    assert(onIce > onRoad * 1.5, `ice ${onIce.toFixed(1)} vs road ${onRoad.toFixed(1)}`);
  });

  test('Dead Sea: you float on your back; in the Mediterranean you just swim', () => {
    const float = (x, z) => {
      const b = new CharacterBody(PROTAGONISTS.hezi.move);
      b.x = x; b.z = z; b.y = 0;
      steps(2, () => b.step(DT, { x: 0, z: 0 }, false, false, W));
      return b.floatingBack;
    };
    assert(float(620, 60) === true, 'Dead Sea');
    assert(float(-290, 0) === false, 'Mediterranean');
    // Separate, named water bodies: the Mediterranean (salt-free swimming), the Dead Sea, the Red Sea.
    const where = (x, z) => locationAt(L, x, z).key;
    assert(where(-290, 0) === 'med', `Mediterranean name: ${where(-290, 0)}`);
    assert(where(-290, -950) === 'med', `Haifa Bay is the Mediterranean: ${where(-290, -950)}`);
    assert(where(620, 60) === 'deadSea', `Dead Sea name: ${where(620, 60)}`);
    assert(where(560, 1230) === 'redSea', `Red Sea name: ${where(560, 1230)}`);
    const med = L.water.find((w) => w.key === 'med'), dead = L.water.find((w) => w.key === 'deadSea');
    assert(med && dead && !med.salty && dead.salty, 'two different water bodies');
  });

  test('arsenal: start, cycle, select, fire, cooldown, empty, restock, save', () => {
    const A = new Arsenal();
    assert(A.list().join() === 'fists,pistol,chair', `start ${A.list()}`);
    assert(A.select(2) === null && A.current === 'fists', 'cannot pick the RPG yet');
    A.cycle(1); assert(A.current === 'pistol', 'Q → pistol');
    const n = A.ammo.pistol;
    assert(A.fire() && A.ammo.pistol === n - 1, 'a shot spends a bullet');
    assert(!A.fire(), 'cooldown blocks the next shot');
    A.update(1); A.ammo.pistol = 0;
    assert(A.ready() === 'empty', 'empty');
    A.restock();
    assert(A.ammo.pistol === WEAPONS.pistol.pickup && A.owned.has('rpg') && A.ammo.rpg === WEAPONS.rpg.pickup, 'pickup refills and adds');
    assert(A.owned.has('boxa') && A.owned.has('amba') && A.owned.has('shakshuka'), 'pickup hands out the Israeli arsenal');
    A.select(7); A.update(5);
    let blasts = 0; while (A.fire()) { blasts++; A.cooldown = 0; }
    assert(blasts === Math.floor(WEAPONS.boxa.battery / WEAPONS.boxa.cost), `speaker battery ${blasts}`);
    const B = new Arsenal(); B.load(JSON.parse(JSON.stringify(A.toJSON())));
    assert(B.owned.has('shakshuka') && B.ammo.rpg === A.ammo.rpg && B.current === 'boxa', 'save round-trip');
    for (const id of WEAPONS.order) assert(HE.weapons[id], `name for ${id}`);
  });

  test('ballistics: aim assist, bullets stop at walls, lobbed cans land', () => {
    const o = { x: 0, y: 1.4, z: 0 }, dir = { x: 1, y: 0, z: 0 };
    const t1 = { x: 20, y: 0, z: 1.5, r: 0.4, h: 1.8 }, t2 = { x: 20, y: 0, z: 12, r: 0.4, h: 1.8 };
    assert(aimAssist(o, dir, [t1, t2], WEAPONS.assist, 60)?.t === t1, 'picks the one near the crosshair');
    assert(aimAssist(o, dir, [t2], WEAPONS.assist, 60) === null, 'ignores far off-axis');
    assert(aimAssist(o, dir, [t1], WEAPONS.assist, 60, () => false) === null, 'needs line of sight');
    const w = new Colliders();
    w.addBox({ minX: 10, maxX: 12, minZ: -5, maxZ: 5, height: 6 });
    const end = bulletEnd(w, o, dir, 50);
    assert(end.wall && end.x > 9 && end.x < 10.5, `bullet stopped at x=${end.x.toFixed(2)}`);
    const f = new Flyer(0, 1.4, 0, 10, 6, 0, 16, 6);
    steps(3, () => f.step(DT, w));
    assert(!f.alive && f.stop === 'ground' && f.x > 3 && f.x < 10, `can landed at x=${f.x.toFixed(1)} (${f.stop})`);
  });

  test('characters: render interpolation, stride-matched gaits, NPC models + the King', () => {
    const b = { x: 0, y: 0, z: 0, angle: 3.1 };
    keepPrev(b);
    b.x = 1; b.angle = -3.1; // a small turn across ±π
    const at = drawPose(b, 0.5, { x: 0, y: 0, z: 0, angle: 0 });
    assert(Math.abs(at.x - 0.5) < 1e-9, 'halfway between steps');
    assert(Math.abs(Math.abs(at.angle) - Math.PI) < 0.05, `turns the short way (${at.angle.toFixed(2)})`);
    b.x = 100; assert(drawPose(b, 0.5, at).x === 100, 'teleports snap');
    const A = PERSON_ANIM, walk = PROTAGONISTS.avi.move.walkSpeed;
    assert(A.runOn > A.runOff && A.moveOn > A.moveOff, 'hysteresis on both switch points');
    assert(Math.abs(walk - A.runOn) > 0.3 && Math.abs(walk - A.runOff) > 0.3, 'walking top speed is not on a switch point');
    assert(A.runStride * A.maxRate >= PROTAGONISTS.hezi.move.sprintSpeed * 0.95, 'the run clip keeps up with a sprint');
    for (const role of ['pedestrians', 'officer', 'inspector', 'guard']) assert(NPC_MODELS[role].length > 0, role);
    assert(NPC_MODELS.officer.includes('Swat') && NPC_MODELS.officer.includes('Soldier') && NPC_MODELS.king === 'King', 'police + King models');
    assert(NPC_MODELS.pedestrians.some((n) => WOMEN_MODELS.has(n)) && NPC_MODELS.pedestrians.some((n) => !WOMEN_MODELS.has(n)), 'men and women');
    assert(HE.king.lines.length > 2 && HE.king.prompt && HE.toasts2.kingAppears.includes('שרשר המלך'), 'the King speaks Hebrew');
  });
}
