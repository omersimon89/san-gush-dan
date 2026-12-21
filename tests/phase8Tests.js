// @ts-check
// Money, stores, jobs, safehouses, Ben Gurion + Be'er Sheva, flyable planes.
import { Colliders } from '../src/physics/Colliders.js';
import { PlaneBody } from '../src/physics/PlaneBody.js';
import { PLANES } from '../src/data/vehicles.js';
import { buildMap, locationAt } from '../src/world/mapLayout.js';
import { buildInteriors } from '../src/world/layout/interiors.js';
import { Wallet } from '../src/systems/Wallet.js';
import { MONEY, ITEMS, STORES, jobBoards } from '../src/data/economy.js';
import { HOUSES, FURNITURE } from '../src/data/houses.js';
import { REGIONS } from '../src/world/regions.js';
import { EventBus } from '../src/core/EventBus.js';
import { HE } from '../src/ui/strings.he.js';

const DT = 1 / 60;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** @param {(name:string, fn:() => void) => void} test @param {(c:any, m:string) => void} assert */
export function phase8Tests(test, assert) {
  const map = buildMap(), list = buildInteriors();
  const world = () => {
    const w = new Colliders();
    map.colliders.forEach((c) => w.addBox(c));
    map.pads.forEach((p) => w.addPad(p));
    const B = map.bounds;
    w.setBounds(B.minX, B.maxX, B.minZ, B.maxZ);
    for (const L of list) { L.solids.forEach((s) => w.addBox(s)); L.pads.forEach((p) => w.addPad(p)); w.addFreeZone({ minX: L.rect.minX - 2, maxX: L.rect.maxX + 2, minZ: L.rect.minZ - 2, maxZ: L.rect.maxZ + 2 }); }
    return w;
  };
  const W = world();

  test('wallet: earn, spend refuses when short, fines take what there is, save round-trip', () => {
    const bus = new EventBus(), seen = [];
    bus.on('money:change', (d) => seen.push(d.n));
    const w = new Wallet(bus, 100);
    w.earn(50);
    assert(w.money === 150 && w.lifetime === 50, 'earn adds');
    assert(!w.spend(500) && w.money === 150, 'spend refuses when short');
    assert(w.spend(100) && w.money === 50, 'spend takes');
    assert(w.fine(80) === 50 && w.money === 0, 'a fine takes only what you have');
    const w2 = new Wallet(null, 0); w2.load(JSON.parse(JSON.stringify({ ...w.toJSON(), money: 1234 })));
    assert(w2.money === 1234 && w2.lifetime === 50, 'load restores');
    assert(seen.join(',') === '50,-100,-50', `events: ${seen}`);
    assert(MONEY.king > 0 && MONEY.cashPickup > 0 && MONEY.droneTicket > 0, 'rewards and fines are set');
  });

  test('stores: every item has a price, Hebrew name and a store; store counters and garages are reachable', () => {
    for (const [id, it] of Object.entries(ITEMS)) {
      assert(it.price >= 0 && HE.shops.items[id]?.name, `${id}: price + Hebrew name`);
      assert(Object.values(STORES).some((s) => /** @type {any} */ (s).items?.includes(id)), `${id} is sold somewhere`);
    }
    for (const L of list) {
      for (const s of L.spec.stores ?? []) {
        const sh = L.shops[s.shop];
        assert(sh, `${L.key}: store ${s.kind} needs shop #${s.shop}`);
        const x = sh.x + Math.cos(sh.angle) * 1.3, z = sh.z + Math.sin(sh.angle) * 1.3;
        assert(!W.resolveCircle(x, z, 0.35, sh.y0).hit, `${L.key}: the ${s.kind} counter spot is blocked`);
        assert(HE.shops.titles[s.kind], `${s.kind} needs a title`);
      }
    }
    assert(map.garages.length >= 3, 'garages in Tel Aviv, at the airport and in Be\'er Sheva');
    for (const G of map.garages) assert(!W.resolveCircle(G.x, G.z, 1.2, 0.2).hit, `garage at ${G.x},${G.z}: the bay is blocked`);
  });

  test('jobs: boards stand on open ground in every region', () => {
    const boards = jobBoards(map);
    for (const kind of ['courier', 'taxi', 'shift']) assert(boards.some((b) => b.kind === kind), `a ${kind} board exists`);
    for (const b of boards) {
      const y = W.groundHeight(b.x, b.z);
      assert(!W.resolveCircle(b.x, b.z, 0.4, y).hit, `board ${b.key} is inside something`);
      assert(HE.jobs.titles[b.kind] && HE.jobs.obj[b.kind].length, `${b.kind} has Hebrew text`);
    }
  });

  test('safehouses: three furnished homes, every perk spot reachable from the door', () => {
    const homes = list.filter((L) => L.spec.house);
    assert(homes.length === 3 && ['avi', 'daniel', 'hezi'].every((id) => homes.some((L) => L.spec.house === id)), 'one house each');
    for (const L of homes) {
      const H = HOUSES[L.spec.house];
      assert(H.furniture.length >= 12 && H.furniture.every((f) => FURNITURE[f.type]), `${L.key}: furnished with known pieces`);
      const perks = /** @type {any} */ (L).perks;
      for (const kind of ['bed', 'wardrobe', 'locker', 'phone']) assert(perks.some((p) => p.kind === kind), `${L.key} has a ${kind}`);
      // Flood fill on a 0.5 m grid from the inside spawn: every perk spot must be reachable.
      const step = 0.5, seen = new Set(), q = [[L.inside.x, L.inside.z]], key = (x, z) => `${Math.round(x / step)},${Math.round(z / step)}`;
      seen.add(key(L.inside.x, L.inside.z));
      while (q.length) {
        const [x, z] = /** @type {number[]} */ (q.pop());
        for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
          const nx = x + dx, nz = z + dz, k = key(nx, nz);
          if (seen.has(k) || nx < L.rect.minX || nx > L.rect.maxX || nz < L.rect.minZ || nz > L.rect.maxZ) continue;
          if (W.resolveCircle(nx, nz, 0.35, 0).hit) continue;
          seen.add(k); q.push([nx, nz]);
        }
      }
      for (const p of perks) assert(seen.has(key(p.x, p.z)) || [[step, 0], [-step, 0], [0, step], [0, -step]].some(([dx, dz]) => seen.has(key(p.x + dx, p.z + dz))), `${L.key}: can't reach the ${p.kind}`);
    }
  });

  test('new regions: airport and Be\'er Sheva have names, teleports, roads and their landmarks', () => {
    assert(map.airport && map.beersheva, 'both regions are built');
    for (const key of ['airport', 'beersheva']) assert(REGIONS.some((r) => r.key === key) && HE.regions[key], `${key}: teleport + label`);
    for (const k of ['airportRoad', 'route6', 'route25', 'tuviyahu', 'rager', 'hanesiim', 'kkl', 'herzlBs']) assert(map.roads.some((r) => r.key === k) && HE.streets[k], `road ${k}`);
    const at = (x, z) => locationAt(map, x, z).key;
    assert(['benGurion', 'airside'].includes(at(400, -380)), `the runway is named (${at(400, -380)})`);
    assert(at(200, 650) === 'beersheva' || at(180, 620) === 'bguCampus', 'Be\'er Sheva is named');
    const A = map.airport;
    assert(W.surfaceAt(400, -385) === 'road', 'the runway is asphalt');
    for (const p of A.planes) assert(!W.resolveCircle(p.x, p.z, 2, 0).hit, `plane spot ${p.x},${p.z} is clear`);
  });

  /** Fly a scripted pattern. @param {any} spec */
  const fly = (spec, b, w, seconds, ctl) => { for (let i = 0; i < seconds / DT; i++) { ctl(b, i * DT); b.step(DT, w); } };
  /** Approach at 90 % of full-lift speed, shallow descent; below 6 m cut the power and hold the nose up a little. */
  const land = (s, b, w) => {
    let landed = false;
    const pitchTo = (b, t) => clamp((t - b.pitch) * 4, -1, 1);
    fly(s, b, w, 90, (b) => {
      if (b.lastEvent === 'landed') landed = true;
      if (b.onGround) { b.throttleIn = -1; b.brake = true; b.pitchIn = 0; return; }
      if (b.y > 6) { b.throttleIn = clamp((s.vFull * 0.9 - b.speed) * 0.5, -1, 1); b.pitchIn = pitchTo(b, -0.08); }
      else { b.throttleIn = -1; b.pitchIn = pitchTo(b, 0.04); }
    });
    return landed && b.onGround;
  };

  test('planes: take off, climb, bank right turns right, land gently on the runway', () => {
    const w = new Colliders(); w.setBounds(-2000, 2000, -2000, 2000);
    const s = PLANES.cessna, b = new PlaneBody(s, 0, 0, 0);
    let took = -1;
    const pitchTo = (b, t) => clamp((t - b.pitch) * 4, -1, 1);
    fly(s, b, w, 30, (b, t) => {
      b.throttleIn = 1;
      if (b.onGround) b.pitchIn = b.speed > s.vStall ? 1 : 0;
      else { if (took < 0) took = t; b.pitchIn = pitchTo(b, b.y < 60 ? 0.18 : 0); }
    });
    assert(took > 0 && took < 8, `should leave the ground within 8 s (${took.toFixed(1)})`);
    assert(b.y > 50 && b.alive, `should climb past 50 m (${b.y.toFixed(1)})`);
    const a0 = b.angle;
    fly(s, b, w, 3, (b) => { b.rollIn = 1; b.pitchIn = pitchTo(b, 0.05); });
    b.rollIn = 0;
    assert(b.angle > a0 + 0.2, `bank right should turn right (Δ ${(b.angle - a0).toFixed(2)})`);
    fly(s, b, w, 4, (b) => { b.pitchIn = pitchTo(b, 0.02); });
    assert(Math.abs(b.roll) < 0.1, 'wings roll back level');
    assert(land(s, b, w), 'the Cessna lands');
    assert(b.health === s.maxHealth, `a gentle landing does no damage (${b.health})`);
    assert(b.speed < 1, 'brakes stop it on the runway');
    const j = PLANES.jet, jb = new PlaneBody(j, 0, 0, 0);
    jb.onGround = false; jb.y = 60; jb.speed = j.vFull * 0.9; jb.throttle = 0.5;
    assert(land(j, jb, w) && jb.health === j.maxHealth, `the jet lands too (hp ${jb.health.toFixed(0)})`);
  });

  test('planes: a nose-down dive into the ground is a crash; the edge of the map turns you back', () => {
    const w = new Colliders(); w.setBounds(-500, 500, -500, 500);
    const s = PLANES.jet, b = new PlaneBody(s, 0, 0, 0);
    b.onGround = false; b.y = 40; b.speed = 60; b.pitch = -0.5;
    let crashed = false;
    fly(s, b, w, 5, (b) => { b.pitchIn = -1; crashed = crashed || b.lastEvent === 'crash'; });
    assert(crashed && b.health < s.maxHealth, 'diving into the ground hurts');
    const c = new PlaneBody(s, 400, 0, 0);
    c.onGround = false; c.y = 100; c.speed = 70; c.throttle = 0.8;
    fly(s, c, w, 12, (b) => { b.throttleIn = 0; b.pitchIn = clamp((0.02 - b.pitch) * 4, -1, 1); });
    assert(c.x < 500 && Math.abs(c.x) < 500 && Math.abs(c.z) < 500, `stays inside the map (${c.x.toFixed(0)}, ${c.z.toFixed(0)})`);
  });
}
