// @ts-check
// The new regions (Ramon crater, Jerusalem, the Kinneret), highway stops / cameras / checkpoints, the airport fence,
// the smoothed Ayalon ramps and flood current, mini-map label layout, the malls' decor, Terminal 3, the pastry queue.
import { Colliders } from '../src/physics/Colliders.js';
import { VehicleBody } from '../src/physics/VehicleBody.js';
import { Water, FLOOD, floatPose } from '../src/physics/Water.js';
import { VEHICLES } from '../src/data/vehicles.js';
import { buildMap } from '../src/world/mapLayout.js';
import { terrainHeight } from '../src/world/terrain.js';
import { ELEVATION } from '../src/world/layout/elevation.js';
import { REGIONS, makeBackground } from '../src/world/regions.js';
import { buildInteriors } from '../src/world/layout/interiors.js';
import { INTERIORS } from '../src/data/interiors.js';
import { STORES, ITEMS } from '../src/data/economy.js';
import { ROAD_RULES, cameraCheck, speedFine, checkpointManned, checkpointVerdict, atRoadPoint } from '../src/systems/roadRules.js';
import { QueueLine } from '../src/systems/queueLine.js';
import { layoutLabels, labelsOverlap } from '../src/ui/labelLayout.js';
import { HE } from '../src/ui/strings.he.js';

const DT = 1 / 60;

/** @param {(name:string, fn:() => void) => void} test @param {(c:any, m:string) => void} assert */
export function phase11Tests(test, assert) {
  const L = buildMap();
  const W = new Colliders();
  L.colliders.forEach((c) => W.addBox(c));
  L.pads.forEach((p) => W.addPad(p));
  W.setBounds(L.bounds.minX, L.bounds.maxX, L.bounds.minZ, L.bounds.maxZ);
  W.terrain = (x, z) => terrainHeight(L.terrain, x, z);
  W.background = makeBackground(L.roads, W.terrain);
  W.water = new Water(L);
  const road = (key) => L.roads.find((r) => r.key === key);
  const onRoad = (x, z, pad = 0) => L.roads.some((r) => {
    const across = r.axis === 'z' ? x : z, along = r.axis === 'z' ? z : x;
    return Math.abs(across - r.c) < r.width / 2 - pad && along > r.min && along < r.max;
  });

  test('Ramon crater: a deep bowl with a raised rim; Jerusalem sits on a ridge; the Kinneret is water', () => {
    const C = L.ramon.crater;
    assert(terrainHeight(L.terrain, C.x, C.z) < -12, 'the crater floor is deep');
    assert(terrainHeight(L.terrain, C.x + C.rx * 1.02, C.z) > 1, 'the rim stands above the desert');
    const J = L.jerusalem.city;
    assert(Math.abs(W.groundHeight((J.minX + J.maxX) / 2, (J.minZ + J.maxZ) / 2) - ELEVATION.jerusalem.plateau) < 1.5, 'the old city is on the plateau');
    const K = L.galilee.lake;
    assert(W.water.surfaces().some((s) => s.minX <= K.minX + 1 && s.maxX >= K.maxX - 1), 'the Kinneret is a water body');
    const js = L.extraVehicles.find((v) => v.type === 'jetski' && v.z < 0);
    assert(js && js.x > K.minX && js.x < K.maxX && js.z > K.minZ && js.z < K.maxZ, 'a jet-ski waits on the Kinneret');
    for (const k of ['ramon', 'jerusalem', 'galilee']) assert(REGIONS.some((r) => r.key === k) && HE.regions[k], `region ${k} has a teleport and a name`);
  });

  test('new roads have no cliffs: Route 40 down into the crater, the climb to Jerusalem', () => {
    for (const key of ['route40', 'route12', 'jaffaRoad', 'highway1Up', 'herzlBlvd', 'hebronRoad', 'derechHaYam', 'hanassi']) {
      const r = road(key);
      assert(r, `${key} exists`);
      let worst = 0, prev = null;
      for (let a = r.min + 1; a < r.max - 1; a += 0.5) {
        const y = r.axis === 'z' ? W.groundHeight(r.c, a) : W.groundHeight(a, r.c);
        if (prev != null) worst = Math.max(worst, Math.abs(y - prev));
        prev = y;
      }
      assert(worst < 0.45, `${key}: the biggest step per half meter is ${worst.toFixed(2)} m`);
    }
  });

  test('crater jumps: a kicker is a slope pad, and a car driving up it leaves the ground', () => {
    const k = L.pads.find((p) => p.launch && p.slope);
    assert(k, 'there is a kicker');
    const S = k.slope, dir = Math.sign(S.to - S.from), alongZ = S.axis === 'z';
    const across = alongZ ? (k.minX + k.maxX) / 2 : (k.minZ + k.maxZ) / 2;
    const at = (a) => (alongZ ? W.groundHeight(across, a) : W.groundHeight(a, across));
    assert(at(S.to - dir * 0.3) - at(S.from + dir * 0.3) > 0.4, 'the kicker rises toward its end');
    const a0 = S.from - dir * 30, b = new VehicleBody(VEHICLES.rzr ?? VEHICLES.mazda, alongZ ? across : a0, alongZ ? a0 : across, alongZ ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI));
    b.occupied = true; b.throttle = 1;
    let air = 0;
    for (let i = 0; i < 6 / DT; i++) { b.step(DT, W); air = Math.max(air, b.y - W.groundHeight(b.x, b.z, b.y)); }
    assert(air > 0.3, `airborne off the kicker (${air.toFixed(2)} m)`);
  });

  test('stops, speed cameras and checkpoints stand off the lanes; the airport fence opens only at the gate', () => {
    assert(L.stops.length >= 3 && L.speedCameras.length >= 6 && L.checkpoints.length >= 3, 'highway furniture exists');
    for (const c of L.speedCameras) assert(!onRoad(c.x, c.z), `camera at ${c.x.toFixed(0)},${c.z.toFixed(0)} is off the road`);
    for (const c of L.checkpoints) assert(!onRoad(c.booth.x, c.booth.z), `booth ${c.key} is off the road`);
    for (const s of L.stops) for (const p of s.pumps) assert(!onRoad(p.x, p.z), `pump at ${s.key} is off the road`);
    const A = L.airport, Z = A.airside, G = A.gate, segs = A.fence;
    const fenced = (x) => segs.some((s) => x >= s.minX && x <= s.maxX && s.minZ < Z.maxZ + 1.5 && s.maxZ > Z.maxZ - 1.5);
    assert(!fenced(G.x), 'no fence across the service gate');
    const open = (x) => [A.terminal, A.hangar].some((r) => x > r.minX - 1 && x < r.maxX + 1) || (x > G.minX - 1 && x < G.maxX + 1);
    let gaps = 0;
    for (let x = Z.minX + 1; x < Z.maxX - 1; x += 1) if (!open(x) && !fenced(x)) gaps++;
    assert(gaps === 0, `the south fence has ${gaps} unexpected gaps`);
  });

  test('road rules: cameras fine once per pass, checkpoints come and go, verdicts', () => {
    const cam = { axis: 'z', c: 0, at: 100, half: 5 };
    assert(cameraCheck({ ...cam }, 0, 100, 80 / 3.6, DT) === null, 'under the limit: nothing');
    const c2 = { ...cam }, hit = cameraCheck(c2, 0, 100, 130 / 3.6, DT);
    assert(hit && hit.fine === speedFine(130, ROAD_RULES.camera.limitKmh), 'over the limit: a fine');
    assert(cameraCheck(c2, 0, 101, 130 / 3.6, DT) === null, 'not twice in one pass');
    assert(!atRoadPoint(cam, 30, 100, 7), 'a car on another road is not at the camera');
    assert(speedFine(150, 90) > speedFine(110, 90), 'faster = bigger fine');
    const on = [], C = ROAD_RULES.checkpoint;
    for (let t = 0; t < (C.on + C.off) * 2; t += 1) on.push(checkpointManned(0, t));
    assert(on.includes(true) && on.includes(false), 'a checkpoint is manned only part of the time');
    let differ = false;
    for (let t = 0; t < C.on + C.off; t += 1) differ = differ || checkpointManned(0, t) !== checkpointManned(1, t);
    assert(differ, 'staggered: two checkpoints never switch together');
    assert(checkpointVerdict(10, 2) === 'spotted' && checkpointVerdict(90 / 3.6, 0) === 'run' && checkpointVerdict(30 / 3.6, 0) === 'wave', 'verdicts');
  });

  test('Ayalon: the ramps are smooth slopes; the flood runs downstream and floats things on waves', () => {
    const ay = road('ayalon');
    let worst = 0, prev = null;
    for (let z = ay.min + 2; z < ay.max - 2; z += 0.5) { const y = W.groundHeight(ay.c + 3, z, prev ?? 0); if (prev != null) worst = Math.max(worst, Math.abs(y - prev)); prev = y; }
    assert(worst < 0.3, `no steps along the Ayalon (worst ${worst.toFixed(2)} m per half meter)`);
    const zn = L.floodZones.find((f) => f.key === 'ayalon');
    const x = (zn.minX + zn.maxX) / 2, z = (zn.minZ + zn.maxZ) / 2;
    W.water.setFlood(0);
    assert(Math.hypot(W.water.currentAt(x, z).x, W.water.currentAt(x, z).z) === 0, 'no current when dry');
    W.water.setFlood(1);
    const cur = W.water.currentAt(x, z);
    assert(cur.z < -0.5, 'full flood: the trench runs north');
    const lvl = W.water.levelAt(x, z), pose = floatPose(lvl, x, z, 3.2);
    assert(Math.abs(pose.y - (lvl - FLOOD.draft)) < 0.6 && Math.abs(pose.pitch) < 0.4 && Math.abs(pose.roll) < 0.4, 'floats ride the waves');
    W.water.setFlood(0);
  });

  test('mini-map labels stay inside the map and off each other', () => {
    const B = { minX: 0, maxX: 300, minZ: 0, maxZ: 600 };
    const labels = [{ x: 2, z: 300, w: 90, h: 18 }, { x: 298, z: 300, w: 80, h: 18 }, { x: 150, z: 150, w: 100, h: 18 }, { x: 155, z: 152, w: 120, h: 18 }, { x: 150, z: 598, w: 70, h: 18 }];
    const P = layoutLabels(labels, B, { margin: 4, gap: 2 });
    for (const p of P) assert(p.x - p.w / 2 >= 4 - 1e-6 && p.x + p.w / 2 <= 296 + 1e-6 && p.z - p.h / 2 >= 4 - 1e-6 && p.z + p.h / 2 <= 596 + 1e-6, 'inside');
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) assert(!labelsOverlap(P[i], P[j]), `labels ${i} and ${j} don't overlap`);
  });

  test('malls are dressed (displays, carts, browse spots); Terminal 3 has its shops and a boarding gate', () => {
    const list = buildInteriors();
    for (const I of list.filter((l) => !l.spec.house && l.spec.style !== 'cafe')) {
      assert(I.decor.length >= 10, `${I.key}: displays in front of the shops`);
      assert(I.browse[0].length >= 4, `${I.key}: places to stop and look`);
      for (const d of I.decor) assert(d.x > I.rect.minX && d.x < I.rect.maxX && d.z > I.rect.minZ && d.z < I.rect.maxZ, `${I.key}: decor inside`);
      for (const p of I.walk[0]) assert(!I.solids.some((s) => s.tag === 'decor' && p.x > s.minX && p.x < s.maxX && p.z > s.minZ && p.z < s.maxZ), `${I.key}: walking points avoid displays`);
    }
    const T = list.find((l) => l.key === 'airportTerminal');
    assert(T.gateExit && T.gateInside && T.carousel && T.boards.length >= 2 && T.stanchions.length > 6, 'terminal: gate, belt, boards, queue lines');
    const kinds = INTERIORS.find((s) => s.key === 'airportTerminal').stores.map((s) => s.kind);
    for (const k of ['dutyFree', 'coffeeShop', 'travelGear']) {
      assert(kinds.includes(k) && STORES[k] && HE.shops.titles[k], `terminal shop ${k}`);
      for (const id of STORES[k].items) assert(ITEMS[id] && HE.shops.items[id], `${k} sells ${id}`);
    }
    for (const I of list) for (const c of I.counters) assert(STORES[c.kind], `${I.key}: counter kind ${c.kind}`);
  });

  test('pastry queue: the front is served, everyone moves up, joiners go to the back', () => {
    const q = new QueueLine({ serveEvery: 5, rows: 2, spacing: 0.85, rowStep: 0.8 });
    for (let i = 0; i < 6; i++) q.join(i);
    assert(q.slotOf(3) === 3 && q.slot(3).along > q.slot(0).along && q.slot(1).across > q.slot(0).across, 'slots go back in pairs');
    let served = null;
    for (let t = 0; t < 4.9; t += 0.1) served = served ?? q.update(0.1);
    assert(served === null, 'not before its time');
    served = q.update(0.2);
    assert(served === 0 && q.slotOf(1) === 0 && q.length === 5, 'front served, the rest move up');
    q.join(0);
    assert(q.slotOf(0) === 5, 'back of the line');
    assert(q.remove(2) && q.slotOf(3) === 1, 'knocked out of line: the next one takes the place');
  });
}
