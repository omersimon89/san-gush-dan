// @ts-check
// Interiors (malls + café) and the police / fines rebalance.
import { Colliders } from '../src/physics/Colliders.js';
import { CharacterBody } from '../src/physics/CharacterBody.js';
import { buildMap } from '../src/world/mapLayout.js';
import { buildInteriors, interiorAt } from '../src/world/layout/interiors.js';
import { INTERIOR } from '../src/data/interiors.js';
import { PROTAGONISTS } from '../src/characters/protagonists.js';
import { EventBus } from '../src/core/EventBus.js';
import { Wanted } from '../src/systems/Wanted.js';
import { WANTED, POLICE, DRONES } from '../src/data/police.js';
import { HE } from '../src/ui/strings.he.js';

const DT = 1 / 60;
const steps = (seconds, fn) => { for (let i = 0; i < Math.round(seconds / DT); i++) fn(); };

/** @param {(name:string, fn:() => void) => void} test @param {(c:any, m:string) => void} assert */
export function phase7Tests(test, assert) {
  const map = buildMap(), list = buildInteriors();
  const world = () => {
    const w = new Colliders();
    map.colliders.forEach((c) => w.addBox(c));
    map.pads.forEach((p) => w.addPad(p));
    const B = map.bounds;
    w.setBounds(B.minX, B.maxX, B.minZ, B.maxZ);
    for (const L of list) {
      L.solids.forEach((s) => w.addBox(s));
      L.pads.forEach((p) => w.addPad(p));
      w.addFreeZone({ minX: L.rect.minX - 2, maxX: L.rect.maxX + 2, minZ: L.rect.minZ - 2, maxZ: L.rect.maxZ + 2 });
    }
    return w;
  };
  const W = world();

  test('interiors: off the map, apart, with clear spawns, exits, walking points and a door on a real wall', () => {
    for (const L of list) {
      assert(L.rect.minX > map.bounds.maxX, `${L.key} should be off the map`);
      assert(HE.interiors.names[L.key], `${L.key} needs a Hebrew name`);
      const s = W.resolveCircle(L.inside.x, L.inside.z, 0.35, 0);
      assert(!s.hit && interiorAt(list, s.x, s.z) === L, `${L.key}: the inside spawn is blocked`);
      assert(Math.hypot(L.exit.x - L.inside.x, L.exit.z - L.inside.z) < INTERIOR.exitRange, `${L.key}: exit too far from the spawn`);
      if (L.spec.shoppers > 0) assert(L.walk[0].length >= 4, `${L.key}: too few walking points (${L.walk[0].length})`); // houses have no shoppers
      for (const p of L.walk[0]) assert(!W.resolveCircle(p.x, p.z, 0.3, 0).hit, `${L.key}: walking point in a wall at ${p.x},${p.z}`);
      // The door: just behind it is building, just in front is open ground.
      const d = L.door, c = Math.cos(d.out), n = Math.sin(d.out);
      assert(W.resolveCircle(d.x - c * 0.5, d.z - n * 0.5, 0.1, 0).hit, `${L.key}: no building behind the door`);
      const o = W.resolveCircle(d.x + c * INTERIOR.outStep, d.z + n * INTERIOR.outStep, 0.35, W.groundHeight(d.x, d.z));
      assert(!o.hit, `${L.key}: the street side of the door is blocked`);
    }
    for (let i = 1; i < list.length; i++) assert(list[i].rect.minZ > list[i - 1].rect.maxZ, 'interiors overlap');
  });

  test('interiors: bounds don\'t clamp inside; walls do; the escalator climbs to the gallery', () => {
    const L = list[0];
    assert(L.gallery, 'Dizengoff Center has a gallery');
    const b = new CharacterBody(PROTAGONISTS.avi.move, L.inside.x, L.inside.z, -Math.PI / 2);
    const walk = (s) => steps(s, () => b.step(DT, { x: 0, z: -1 }, false, false, W));
    walk(1);
    assert(b.x > map.bounds.maxX, 'the map bounds pulled the player out of the mall');
    const ex = L.cx - L.spec.w * 0.22, gal = /** @type {any} */ (L.gallery);
    b.place(ex, gal.maxZ + INTERIOR.escalator.len + 0.6, -Math.PI / 2); b.y = 0;
    walk(7);
    assert(Math.abs(b.y - gal.y) < 0.05 && b.z < gal.maxZ, `should reach the gallery: y ${b.y.toFixed(2)} z ${b.z.toFixed(1)}`);
    walk(20);
    assert(b.z > L.rect.minZ, 'walked through the north wall');
  });

  test('police: warnings, cooldowns and slower responders', () => {
    const bus = new EventBus(), w = new Wanted(bus);
    w.crime('recklessCrash', true);
    assert(w.stars === 0, 'a single witnessed fender-bender is only a warning');
    steps(WANTED.warnWindow + 1, () => w.update(DT, false));
    w.crime('recklessCrash', true);
    assert(w.stars === 0, 'a warning long ago means the next bump is a warning again');
    assert(WANTED.thresholds[0] * WANTED.warnCap < WANTED.thresholds[0], 'warning heat stays under ★1');
    assert(POLICE.officerMove.sprintSpeed < PROTAGONISTS.avi.move.sprintSpeed, 'officers sprint slower than Avi');
    assert(POLICE.responseDelay[1] > 0 && POLICE.spawnEvery >= 2, 'responders need a moment');
    assert(DRONES.municipal.warnTime > 0 && DRONES.ticketGap > 0 && DRONES.municipal.maxTickets <= 3, 'drones warn first and give up');
  });
}
