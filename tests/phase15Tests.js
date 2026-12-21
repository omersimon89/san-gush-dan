// @ts-check
// Phase 10: no road ends in the middle of nowhere (every end is a junction, a destination, the border, a closed
// road or a signed dead end), no invisible barriers; the vehicle designs and the traffic mix; Yom Kippur's cyclists
// and taking their bikes.
import { buildMap } from '../src/world/mapLayout.js';
import { roadEndKind, ROAD_ENDS } from '../src/world/layout/roadEnds.js';
import { RoadGraph } from '../src/ai/RoadGraph.js';
import { VEHICLES } from '../src/data/vehicles.js';
import { DESIGNS, TRAFFIC_MIX, JAM_SKIP, pickTraffic } from '../src/data/vehicleDesigns.js';
import { CYCLISTS, nearestBike, takeBike, stepFleeing, stepStopped } from '../src/systems/events/cyclists.js';
import { HE } from '../src/ui/strings.he.js';

/** @param {(name:string, fn:() => void) => void} test @param {(c:any, m:string) => void} assert */
export function phase15Tests(test, assert) {
  const L = buildMap();

  test('roads: every road end is a junction, a destination, the border, closed or a signed dead end', () => {
    const ok = ['junction', 'destination', 'border', 'closed', 'deadEnd'], counts = {};
    for (const r of L.roads) for (const side of ['min', 'max']) {
      const k = roadEndKind(L, r, side);
      counts[k] = (counts[k] ?? 0) + 1;
      assert(ok.includes(k), `${r.key} ${side} end is ${k}`);
    }
    assert(counts.junction > 50, `most ends are junctions (${counts.junction})`);
  });

  test('roads: every dead end has a board and an "אין מוצא" sign, and is solid', () => {
    const ends = L.props.deadEnds ?? [], signs = L.props.deadEndSigns ?? [];
    assert(ends.length > 0, 'some dead ends exist');
    assert(signs.length === ends.length, `one sign per dead end (${signs.length} / ${ends.length})`);
    for (const e of ends) {
      assert(signs.some((s) => Math.hypot(s.x - e.x, s.z - e.z) < 12), `sign near the dead end at ${e.x.toFixed(0)}, ${e.z.toFixed(0)}`);
      assert(L.colliders.some((c) => c.tag === 'deadEnd' && e.x >= c.minX - 0.5 && e.x <= c.maxX + 0.5 && e.z >= c.minZ - 0.5 && e.z <= c.maxZ + 0.5), 'the board is solid');
    }
    assert(HE.world.deadEnd === 'אין מוצא', 'Hebrew sign text');
  });

  test('roads: no invisible barriers (every barrier collider has a drawn barrier)', () => {
    const drawn = L.props.barriers ?? [];
    for (const c of L.colliders.filter((q) => q.tag === 'barrier')) {
      const cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2;
      assert(drawn.some((b) => Math.hypot(b.x - cx, b.z - cz) < ROAD_ENDS.reach + 2), `barrier at ${cx.toFixed(0)}, ${cz.toFixed(0)} is drawn`);
    }
  });

  test('roads: the new links join the network (Kfar Saba link, Be\'er Sheva ring)', () => {
    const g = new RoadGraph(L), id = (n) => n.id ?? g.nodes.indexOf(n);
    const tlv = id(g.nearestNode(0, 0));
    for (const [x, z, name] of [[135, -320, 'Kfar Saba link'], [140, 480, 'ring north-west'], [300, 680, 'ring south-east'], [20, -530, 'Route 4 north end']]) {
      const n = g.nearestNode(x, z);
      assert(Math.hypot(n.x - x, n.z - z) < 3, `${name}: a junction`);
      assert(g.path(tlv, id(n)).length > 1, `${name}: reachable from Tel Aviv`);
    }
  });

  test('vehicles: every design is in proportion and every vehicle spec matches its design', () => {
    for (const [id, D] of Object.entries(DESIGNS)) {
      assert(D.L > D.W && D.H > D.gc && D.wr > 0.2, `${id}: sane size`);
      assert(D.axle + D.wb / 2 + D.wr < D.L / 2 && D.axle - D.wb / 2 - D.wr > -D.L / 2, `${id}: wheels inside the body`);
      assert(D.belt < D.H && D.hood <= D.belt + 0.01 && D.nose <= D.hood + 0.01, `${id}: hood below the windows below the roof`);
      if (D.kind === 'car') assert(D.ws > D.rf && D.rf > D.rr && D.rr > D.rg && D.rg >= -D.L / 2, `${id}: windshield → roof → rear glass in order`);
      assert(D.cab > 0.6 && D.cab <= 1, `${id}: cabin narrower than the body`);
    }
    for (const s of Object.values(VEHICLES)) {
      if (!s.design) continue;
      const D = DESIGNS[s.design];
      assert(D, `${s.id}: design ${s.design} exists`);
      assert(s.length === D.L && s.width === D.W && s.wheelRadius === D.wr, `${s.id}: physics size = model size`);
      assert(HE.vehicles[s.id], `${s.id}: Hebrew name`);
    }
    assert(VEHICLES.police.livery === 'police' && VEHICLES.taxi.livery === 'taxi' && VEHICLES.bus.livery === 'bus', 'liveries');
    assert(VEHICLES.bus.mass > VEHICLES.suv.mass && VEHICLES.sports.maxSpeed > VEHICLES.sedan.maxSpeed, 'a heavy bus, a fast coupe');
  });

  test('vehicles: the traffic mix only spawns real specs, and the jam never gets a bus', () => {
    for (const id of Object.keys(TRAFFIC_MIX)) assert(VEHICLES[id], `traffic spec ${id}`);
    const seen = new Set(), jam = new Set();
    for (let i = 0; i < 400; i++) { seen.add(pickTraffic(i / 400)); jam.add(pickTraffic(i / 400, true)); }
    assert(Object.keys(TRAFFIC_MIX).every((k) => seen.has(k)), 'every kind shows up');
    assert(JAM_SKIP.every((k) => !jam.has(k)), 'no bus / scooter in the jam');
    assert(pickTraffic(0.999999) && pickTraffic(0), 'edges pick something');
  });

  test('yom kippur: riders can be robbed; the kid runs away, the bike becomes yours', () => {
    assert(VEHICLES.bicycle && VEHICLES.bicycle.maxSpeed < VEHICLES.ebike.maxSpeed, 'a pedal bicycle, slower than the e-bike');
    const riders = [
      { x: 0, z: 0, angle: 0, state: 'ride', bike: true, color: '#e63946' },
      { x: 10, z: 0, angle: Math.PI, state: 'parked', bike: true, color: '#1d70b8', t: 1 },
      { x: 1, z: 0, angle: 0, state: 'flee', bike: false },
    ];
    assert(nearestBike(riders, 1.2, 0.5) === 0, 'the nearest rider with a bike (not the one already fleeing)');
    assert(nearestBike(riders, 30, 0) === -1, 'nothing in reach');
    const bike = takeBike(riders[0], 1.2, 0.5);
    assert(bike.x === 0 && bike.z === 0 && bike.color === '#e63946' && bike.wasRiding, 'the bike stays where it was, in its color');
    assert(riders[0].state === 'flee' && !riders[0].bike, 'the kid lost the bike');
    const d0 = Math.hypot(riders[0].x - 1.2, riders[0].z - 0.5);
    let gone = false;
    for (let i = 0; i < 60 * CYCLISTS.fleeTime + 2 && !gone; i++) gone = stepFleeing(riders[0], 1 / 60);
    assert(Math.hypot(riders[0].x - 1.2, riders[0].z - 0.5) > d0 + 10, 'runs away from the thief');
    assert(gone, 'and is recycled after a while');
    assert(nearestBike(riders, 10, 0.5) === 1, 'a parked bike can be taken too');
    assert(!stepStopped(riders[1], 0.5) && stepStopped(riders[1], 0.6) && riders[1].state === 'ride', 'a parked kid rides off after a while');
    assert(HE.events.yomKippur.robbed.length && HE.events.yomKippur.stole.length && HE.events.yomKippur.stealPrompt, 'Hebrew lines');
  });
}
