// @ts-check
// Sunken Ayalon + bridges, airside five stars, Petah Tikva, army bases, Hermon / Eilat extras, walking against walls.
import { Colliders } from '../src/physics/Colliders.js';
import { CharacterBody } from '../src/physics/CharacterBody.js';
import { buildMap, locationAt } from '../src/world/mapLayout.js';
import { RoadGraph } from '../src/ai/RoadGraph.js';
import { Wanted } from '../src/systems/Wanted.js';
import { Airside, AIRSIDE } from '../src/systems/Airside.js';
import { REGIONS } from '../src/world/regions.js';
import { PROTAGONISTS } from '../src/characters/protagonists.js';
import { AYALON } from '../src/world/layout/ayalon.js';
import { EventBus } from '../src/core/EventBus.js';
import { HE } from '../src/ui/strings.he.js';

const DT = 1 / 60;

/** @param {(name:string, fn:() => void) => void} test @param {(c:any, m:string) => void} assert */
export function phase9Tests(test, assert) {
  const map = buildMap();
  const world = () => {
    const w = new Colliders();
    map.colliders.forEach((c) => w.addBox(c));
    map.pads.forEach((p) => w.addPad(p));
    w.setBounds(map.bounds.minX, map.bounds.maxX, map.bounds.minZ, map.bounds.maxZ);
    return w;
  };
  const W = world(), graph = new RoadGraph(map);
  const ay = map.roads.find((r) => r.key === 'ayalon');

  test('Ayalon: a trench under the bridges; street level on the deck, the floor below it', () => {
    const lane = ay.c - ay.lane;
    assert(Math.abs(W.groundHeight(lane, 40) + AYALON.depth) < 0.01, `trench floor at ${W.groundHeight(lane, 40)}`);
    assert(W.groundHeight(lane, 0) === 0, 'on the Frishman bridge from above');
    assert(Math.abs(W.groundHeight(lane, 0, -AYALON.depth) + AYALON.depth) < 0.01, 'under the bridge from the trench');
    assert(W.groundHeight(lane, -170) === 0 && W.groundHeight(lane, 200) === 0, 'at grade past both ramps');
    // The ramps step down by at most a curb, so cars and people roll down them.
    let prev = 0;
    for (let z = -160; z < 160; z += 0.5) { const y = W.groundHeight(lane, z, prev + 0.5); assert(Math.abs(y - prev) <= 0.26, `step of ${(y - prev).toFixed(2)} at z ${z}`); prev = y; }
    // A car down there drives under the bridge railings; one on the bridge is stopped by them.
    assert(!W.resolveCircle(lane, -90, 1.2, -AYALON.depth).hit, 'trench traffic passes under Arlozorov');
    assert(map.towers.filter((t) => t.canyon).length >= 12, 'glass towers line the Ayalon');
  });

  test('roads: bridged crossings are not intersections; the Ayalon runs on to Highway 2 and Haifa', () => {
    const at = (x, z) => graph.nodes.find((n) => Math.abs(n.x - x) < 0.5 && Math.abs(n.z - z) < 0.5);
    for (const k of AYALON.bridges) { const r = map.roads.find((q) => q.key === k); assert(!at(ay.c, r.c), `${k} meets the Ayalon at grade`); }
    const north = at(ay.c, -190), hw2 = map.roads.find((r) => r.key === 'highway2'), haifa = graph.nearestNode(hw2.c, -840);
    assert(north, 'the Ayalon ends at the airport road (T-junction)');
    assert(graph.path(graph.nearestNode(ay.c, 50).id, haifa.id).length > 0, 'a route from the Ayalon to Haifa');
    assert(map.highwaySigns.some((s) => s.text === 'haifaSign') && HE.world.haifaSign.length === 2, 'green signs to Haifa');
  });

  test('airside: stepping onto the apron = five stars at once, one toast per cooldown, pilots exempt', () => {
    const bus = new EventBus(), wanted = new Wanted(bus), toasts = [];
    const A = map.airport.airside, p = { body: { x: A.minX - 20, z: A.maxZ + 30 }, vehicle: null };
    const game = { layout: map, wanted, bus, crew: { active: p }, hud: { toast: (t) => toasts.push(t) }, interiors: { inside: null } };
    const air = new Airside(game);
    air.update(DT);
    assert(wanted.stars === 0, 'outside: nothing');
    p.body.x = (A.minX + A.maxX) / 2; p.body.z = (A.minZ + A.maxZ) / 2;
    air.update(DT);
    assert(wanted.stars === AIRSIDE.stars, `stars ${wanted.stars}`);
    for (let i = 0; i < 120; i++) air.update(DT);
    assert(toasts.filter((t) => t === HE.toasts2.airside).length === 1, 'one toast, not every frame');
    wanted.clear();
    const plane = { body: { x: p.body.x, z: p.body.z }, plane: true };
    game.crew.active = { body: p.body, vehicle: plane };
    const air2 = new Airside(game);
    air2.update(DT);
    assert(wanted.stars === 0, 'flying a plane over the runway is not trespassing');
    assert(locationAt(map, p.body.x, p.body.z).key === 'airside', 'the HUD names the zone');
  });

  test('Petah Tikva: censored buildings, signs, its own streets joined to the network', () => {
    const P = map.petahTikva;
    assert(P && P.bars.length >= 6 && P.signs.length >= 3, 'redaction bars and [censored] signs');
    assert(map.buildings.some((b) => b.censored), 'censored buildings');
    const n = graph.nearestNode(P.main.min + 5, P.main.c), r6 = graph.nearestNode(480, P.main.c);
    assert(graph.path(n.id, r6.id).length > 0, 'the main street reaches Route 6');
    assert(locationAt(map, 400, -140).key === 'petahTikva' || locationAt(map, 400, -140).type === 'street', 'a named place');
    assert(REGIONS.some((r) => r.key === 'petahTikva') && HE.regions.petahTikva, 'teleport + map label');
  });

  test('army bases: fenced, a gate on the access road, reachable by road, on the map', () => {
    assert(map.bases.length === 2, 'Negev + Hermon');
    for (const b of map.bases) {
      const road = map.roads.find((r) => r.key === `${b.key}Road`);
      assert(road, `${b.key}: access road`);
      const end = road.axis === 'z' ? graph.nearestNode(road.c, road.max) : graph.nearestNode(road.min, road.c);
      assert(graph.path(graph.nearestNode(0, 0).id, end.id).length > 0, `${b.key}: reachable from Tel Aviv`);
      // The gate gap is open: the access road's centre line enters the base without hitting the fence.
      const gx = b.gate.x - Math.cos(b.gate.angle) * 3, gz = b.gate.z - Math.sin(b.gate.angle) * 3;
      assert(!W.resolveCircle(gx, gz, 1.5, W.groundHeight(gx, gz)).hit, `${b.key}: gate is open at (${gx.toFixed(0)}, ${gz.toFixed(0)})`);
      assert(b.fences.length >= 5 && b.towers.length === 4 && b.vehicles.length >= 3, `${b.key}: fence, towers, vehicles`);
      assert(HE.areas[b.key] && REGIONS.some((r) => r.key === b.key), `${b.key}: named + teleport`);
    }
  });

  test('resorts: Hermon sled run + snowmen + cocoa; Eilat pier, jet-skis on the water, loungers, stalls', () => {
    const R = map.resort;
    assert(R.snowmen.length >= 4 && R.sleds.length && R.skiRacks.length, 'Hermon props');
    assert(W.surfaceAt(420, -1218) === 'ice', 'the sled run is icy');
    assert(map.kiosks.some((k) => k.sign === 'cocoaSign'), 'a cocoa kiosk');
    const sea = map.water.find((w) => w.key === 'redSea');
    // Eilat's jet-skis (the Kinneret has its own, tested in phase 11).
    for (const j of map.extraVehicles.filter((v) => v.type === 'jetski' && v.z > 0)) {
      assert(j.x > sea.minX && j.x < sea.maxX && j.z > sea.minZ + 3 && j.z < sea.maxZ, `jet-ski at ${j.x},${j.z} is in the Red Sea`);
      assert(sea.level - W.groundHeight(j.x, j.z) > 0.5, 'deep enough to float');
    }
    assert(R.loungers.length >= 8 && R.stalls.length >= 2 && R.boats.length >= 2, 'Eilat props');
    assert(W.groundHeight(603, 1210) > 0.3, 'the pier deck stands over the water');
  });

  test('walking into a wall: no running in place; sliding along it at the real speed', () => {
    const w = new Colliders();
    w.addBox({ minX: 5, maxX: 6, minZ: -50, maxZ: 50, height: 3 });
    const b = new CharacterBody(PROTAGONISTS.avi.move, 3, 0, 0);
    for (let i = 0; i < 90; i++) b.step(DT, { x: 1, z: 0 }, false, false, w);
    assert(b.speed < 0.2, `speed against the wall ${b.speed.toFixed(2)}`);
    const s = new CharacterBody(PROTAGONISTS.avi.move, 3, 0, 0);
    for (let i = 0; i < 120; i++) s.step(DT, { x: Math.SQRT1_2, z: Math.SQRT1_2 }, false, false, w);
    const along = PROTAGONISTS.avi.move.walkSpeed * Math.SQRT1_2;
    assert(Math.abs(s.speed - along) < 0.4, `sliding along the wall at ${s.speed.toFixed(2)} (≈${along.toFixed(2)})`);
  });

  test('regions: every teleport spot is clear and on the ground', () => {
    for (const r of REGIONS) {
      const hit = W.resolveCircle(r.tp.x, r.tp.z, 1.2, W.groundHeight(r.tp.x, r.tp.z)).hit;
      assert(!hit, `${r.key} teleport spot is inside something`);
    }
  });
}
