// @ts-check
// Phase 3 tests: wanted level, road graph, AI driving, vehicle contacts, unlocks, sidewalks.
import { Colliders } from '../src/physics/Colliders.js';
import { VehicleBody } from '../src/physics/VehicleBody.js';
import { resolveVehicleContacts } from '../src/physics/VehicleContacts.js';
import { EventBus } from '../src/core/EventBus.js';
import { VEHICLES } from '../src/data/vehicles.js';
import { WANTED, TRAFFIC, PEDESTRIANS } from '../src/data/police.js';
import { buildMap } from '../src/world/mapLayout.js';
import { RoadGraph } from '../src/ai/RoadGraph.js';
import { AiDriver, clearAhead } from '../src/ai/AiDriver.js';
import { Sidewalks } from '../src/ai/Sidewalks.js';
import { Wanted } from '../src/systems/Wanted.js';
import { Kombina } from '../src/systems/Kombina.js';
import { Unlocks } from '../src/systems/Unlocks.js';
import { UNLOCKS } from '../src/data/unlocks.js';

const DT = 1 / 60;
const steps = (seconds, fn) => { for (let i = 0; i < Math.round(seconds / DT); i++) fn(); };

/** @param {(name:string, fn:() => void) => void} test @param {(c:any, m:string) => void} assert */
export function phase3Tests(test, assert) {
  const layout = buildMap();
  const world = () => {
    const w = new Colliders();
    layout.colliders.forEach((c) => w.addBox(c));
    layout.pads.forEach((p) => w.addPad(p));
    const B = layout.bounds;
    w.setBounds(B.minX, B.maxX, B.minZ, B.maxZ);
    return w;
  };
  const graph = new RoadGraph(layout, TRAFFIC.laneOffset);

  test('wanted: witnesses, a warning first, one crime per bump, one star at a time', () => {
    const bus = new EventBus(), w = new Wanted(bus);
    let changed = 0, warned = 0;
    bus.on('wanted:changed', () => changed++); bus.on('wanted:warning', () => warned++);
    w.crime('recklessCrash', false);
    assert(w.heat === 0, 'unwitnessed reckless crash should not count');
    w.crime('pedHit', true);
    assert(w.stars === 0 && warned === 1 && w.heat < WANTED.thresholds[0], `first minor crime = a warning (stars ${w.stars})`);
    w.crime('pedHit', true);
    assert(w.stars === 0, 'the same bump a moment later is the same crime');
    steps(WANTED.repeatCooldown + 0.1, () => w.update(DT, false));
    w.crime('pedHit', true);
    assert(w.stars === 1 && changed === 1, `second offence = one star, got ${w.stars}`);
    w.heat = WANTED.thresholds[3] - 1;
    w.crime('copHit', true);
    assert(w.stars === 1, `no instant jump, got ${w.stars}`);
    steps(WANTED.starUpEvery + 0.1, () => w.update(DT, true));
    assert(w.stars === 2, `then one star at a time, got ${w.stars}`);
  });

  test('wanted: holds while seen, decays when unseen, pays for the escape', () => {
    const bus = new EventBus(), w = new Wanted(bus);
    let escaped = 0; bus.on('wanted:escaped', ({ stars }) => (escaped = stars));
    w.crime('copHit', true); w.crime('copHit', true);
    const stars = w.stars, heat = w.heat;
    steps(20, () => w.update(DT, true));
    assert(w.stars === stars && w.heat === heat, 'should hold while seen');
    steps(30, () => w.update(DT, false));
    assert(w.stars === 0 && escaped === stars, `should escape: stars ${w.stars}, escaped ${escaped}`);
  });

  test('road graph: every intersection and road end is a node, all reachable', () => {
    assert(graph.nodes.length >= 30, `nodes: ${graph.nodes.length}`);
    for (const n of graph.nodes) assert(graph.path(0, n.id).length > 0, `node ${n.id} unreachable`);
  });

  test('road graph: right-hand lanes are clear of buildings and curbs', () => {
    const w = world();
    for (const s of graph.samples(5, 10)) {
      const feet = w.groundHeight(s.x, s.z, s.edge.road === 'ayalon' ? -Infinity : Infinity); // the Ayalon runs in its trench
      assert(!w.resolveCircle(s.x, s.z, 1.2, feet).hit, `lane point (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) hits a collider`);
      assert(['road', 'ice'].includes(w.surfaceAt(s.x, s.z)), `lane point (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) is not on the road`);
    }
  });

  test('AI cruise: a traffic car drives around the block without crashing', () => {
    const w = world(), bus = new EventBus();
    const s = graph.samples(10, 12)[3];
    const b = new VehicleBody(VEHICLES.sedan, s.x, s.z, s.angle);
    const ai = new AiDriver(b, graph, { cruise: TRAFFIC.cruise, rnd: () => 0.3 });
    ai.attach();
    let crashes = 0; bus.on('vehicle:crash', () => crashes++);
    let dist = 0;
    steps(40, () => { const x = b.x, z = b.z; ai.update(DT); b.step(DT, w, bus); dist += Math.hypot(b.x - x, b.z - z); });
    assert(dist > 200, `drove only ${dist.toFixed(0)} m`);
    assert(crashes === 0, `${crashes} crashes`);
  });

  test('AI pursue: a patrol car reaches a target across the map', () => {
    const w = world();
    const b = new VehicleBody(VEHICLES.police, -90 - 3, 100, -Math.PI / 2);
    const ai = new AiDriver(b, graph, { mode: 'pursue', cruise: 25 });
    const target = { x: 90, z: -60 };
    let best = Infinity;
    steps(40, () => { ai.update(DT, target); b.step(DT, w); best = Math.min(best, Math.hypot(b.x - target.x, b.z - target.z)); });
    assert(best < 8, `closest approach ${best.toFixed(1)} m`);
  });

  test('clearAhead sees the car in front and ignores its own circles', () => {
    const a = new VehicleBody(VEHICLES.sedan, 0, 0, 0), c = new VehicleBody(VEHICLES.sedan, 10, 0, 0);
    const things = [...a.circles().map((p) => ({ ...p, owner: a })), ...c.circles().map((p) => ({ ...p, owner: c }))];
    const d = clearAhead(a, things, 30, 2);
    assert(d > 5 && d < 12, `distance ${d}`);
    assert(clearAhead(c, things, 30, 2) === 30, 'nothing ahead of the lead car');
  });

  test('vehicle contacts: cars push apart, heavier car moves less, both take damage', () => {
    const bus = new EventBus();
    const light = new VehicleBody(VEHICLES.ebike, 0, 0, 0), heavy = new VehicleBody(VEHICLES.van, 1.5, 0, Math.PI);
    light.vx = 15; heavy.vx = -2;
    let hits = 0; bus.on('vehicle:hit', () => hits++);
    const lx = light.x, hx = heavy.x;
    resolveVehicleContacts([light, heavy], bus);
    assert(hits === 1, 'expected a hit event');
    assert(Math.abs(light.x - lx) > Math.abs(heavy.x - hx), 'the light one should move more');
    assert(light.vx < 15 && light.health < VEHICLES.ebike.maxHealth, 'the light one should bounce and take damage');
  });

  test('unlocks: tier and points gate purchases', () => {
    const bus = new EventBus(), k = new Kombina(bus), u = new Unlocks(k, bus);
    const t0 = UNLOCKS.find((x) => x.tier === 0), t2 = UNLOCKS.find((x) => x.tier === 2);
    k.points = 0;
    assert(u.buy(t0.id) === 'points', 'should need points');
    k.earn(t0.cost);
    assert(u.buy(t0.id) === 'ok' && u.has(t0.id) && k.points === 0, 'should buy');
    assert(u.buy(t0.id) === 'owned', 'already owned');
    k.points = 1000;
    assert(u.check(t2.id) === (k.tier >= 2 ? 'ok' : 'tier'), 'tier gate');
  });

  test('sidewalks: walkers stay on the sidewalk as they go around corners', () => {
    const w = world(), sw = new Sidewalks(layout, PEDESTRIANS.curbOffset);
    let r = 1; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 6; i++) {
      const walker = sw.random(rnd);
      for (let s = 0; s < 400; s++) {
        sw.advance(walker, 1, 0.4, rnd);
        const p = sw.pos(walker), surf = w.surfaceAt(p.x, p.z);
        const near = (axis, v) => layout.roads.some((rd) => rd.axis === axis && Math.abs(v - rd.c) < rd.width / 2 + 5);
        // On the road only at a crossing, or rounding a dead end.
        const end = layout.roads.some((rd) => { const a = rd.axis === 'z' ? p.z : p.x, c = rd.axis === 'z' ? p.x : p.z; return Math.abs(c - rd.c) < rd.width / 2 + 5 && Math.min(Math.abs(a - rd.min), Math.abs(a - rd.max)) < rd.width / 2 + 5; });
        // (this world has no background, so bare ground off the pads also reads as 'road': check the road itself)
        const onRoad = surf === 'road' && layout.roads.some((rd) => { const a = rd.axis === 'z' ? p.z : p.x, c = rd.axis === 'z' ? p.x : p.z; return Math.abs(c - rd.c) < rd.width / 2 && a > rd.min && a < rd.max; });
        assert(!onRoad || end || near('z', p.x) && near('x', p.z), `walker on the road mid-block at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
        assert(!w.resolveCircle(p.x, p.z, 0.3).hit, `walker inside a collider at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
      }
    }
  });
}
