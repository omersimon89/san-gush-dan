// @ts-check
// Phase 5 tests: mission runner steps, mission data and places, Hebrew text for every mission, saving.
import { MissionRunner } from '../src/systems/MissionRunner.js';
import { MISSIONS, missionPlaces } from '../src/data/missions.js';
import { MISSIONS_HE, SPEAKERS } from '../src/ui/strings.missions.he.js';
import { Save } from '../src/core/Save.js';
import { EventBus } from '../src/core/EventBus.js';
import { buildMap } from '../src/world/mapLayout.js';

const DT = 1 / 60;
/** A world snapshot for the runner. */
const view = (o = {}) => ({ x: 0, z: 0, onFoot: true, vehicle: null, stars: 0, keepHealth: null, ...o });

/** @param {(name:string, fn:() => void) => void} test @param {(c:any, m:string) => void} assert */
export function phase5Tests(test, assert) {
  const L = buildMap();
  const places = missionPlaces(L);

  test('mission runner: talk → goto (by vehicle) → wait → count → escape → done', () => {
    const m = { id: 't', steps: [
      { type: 'talk', lines: 'intro' },
      { type: 'goto', at: 'a', r: 3, vehicle: 'mazda3' },
      { type: 'wait', at: 'a', seconds: 1 },
      { type: 'count', event: 'combat:hit', target: 'drone', n: 2 },
      { type: 'wanted', stars: 2 },
      { type: 'escape' },
    ] };
    const r = new MissionRunner(m, { a: { x: 10, z: 0 } });
    assert(r.takeActions()[0]?.type === 'talk', 'talk action');
    r.update(DT, view()); assert(r.i === 0, 'waits for the dialogue');
    r.talkFinished(); r.update(DT, view()); assert(r.i === 1, 'talk done');
    r.update(DT, view({ x: 10 })); assert(r.i === 1, 'on foot does not count');
    r.update(DT, view({ x: 10, onFoot: false, vehicle: 'mazda3' })); assert(r.i === 2, 'arrived by car');
    for (let k = 0; k < 30; k++) r.update(DT, view({ x: 10 }));
    r.update(DT, view({ x: 30 })); assert(r.waitT === 0, 'leaving resets the wait');
    for (let k = 0; k < 62; k++) r.update(DT, view({ x: 10 }));
    assert(r.i === 3, 'waited a second');
    r.notify('combat:hit', { target: 'officer' }); r.notify('combat:hit', { target: 'drone' });
    r.update(DT, view()); assert(r.i === 3, 'only drone hits count');
    r.notify('combat:hit', { target: 'drone' }); r.update(DT, view()); assert(r.i === 4, 'two drones');
    assert(r.takeActions().some((a) => a.type === 'wanted' && a.stars === 2), 'asks for 2 stars');
    r.update(DT, view({ stars: 2 })); assert(r.i === 5, 'wanted reached');
    r.update(DT, view({ stars: 1 })); assert(r.state === 'running', 'still wanted');
    r.update(DT, view({ stars: 0 })); assert(r.state === 'done', 'escaped → done');
  });

  test('mission runner: timer and keep-vehicle failures', () => {
    const timed = new MissionRunner({ id: 't', steps: [{ type: 'goto', at: 'a', time: 1 }] }, { a: { x: 50, z: 0 } });
    for (let k = 0; k < 61; k++) timed.update(DT, view());
    assert(timed.state === 'failed' && timed.failReason === 'time', 'timed out');
    const kept = new MissionRunner({ id: 'k', keep: { vehicle: 'mazda3', minHealth: 0.3 }, steps: [{ type: 'escape' }, { type: 'escape' }] }, {});
    kept.update(DT, view({ stars: 1, keepHealth: 0.5 })); assert(kept.state === 'running', 'car fine');
    kept.update(DT, view({ stars: 1, keepHealth: 0.2 })); assert(kept.failReason === 'vehicle', 'car wrecked');
  });

  test('missions: places exist, are clear and on the map; every step names a known place', () => {
    const B = L.bounds;
    for (const [k, p] of Object.entries(places)) {
      assert(Number.isFinite(p.x) && Number.isFinite(p.z), `${k} finite`);
      assert(p.x > B.minX && p.x < B.maxX && p.z > B.minZ && p.z < B.maxZ, `${k} inside the map`);
      const hit = L.colliders.find((b) => b.height > 0.25 && !b.only && p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ);
      assert(!hit, `${k} not inside a collider`);
    }
    for (const m of MISSIONS) {
      assert(places[m.at], `${m.id} start place ${m.at}`);
      for (const s of m.steps) if (s.at) assert(places[s.at], `${m.id} step place ${s.at}`);
      for (const a of m.after ?? []) assert(MISSIONS.some((o) => o.id === a), `${m.id} after a real mission (${a})`);
    }
  });

  test('missions: Hebrew title, an objective per step and every dialogue line exist', () => {
    for (const m of MISSIONS) {
      const he = MISSIONS_HE[m.id];
      assert(he && he.title, `${m.id} title`);
      assert(SPEAKERS[m.who] || m.who === 'any', `${m.id} giver`);
      m.steps.forEach((s, i) => {
        if (s.type === 'talk') {
          const lines = he.talk[s.lines];
          assert(Array.isArray(lines) && lines.length, `${m.id} talk ${s.lines}`);
          for (const [who, text] of lines) assert(SPEAKERS[who] && text, `${m.id} ${s.lines} speaker ${who}`);
        } else if (s.type !== 'event' && s.type !== 'wanted') assert(he.obj[i], `${m.id} objective for step ${i}`);
      });
    }
  });

  test('save: write → load round-trips Kombina, unlocks, missions, crew and mute', () => {
    /** @type {Record<string,string>} */
    const mem = {};
    const storage = /** @type {any} */ ({ getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => { delete mem[k]; } });
    const fake = (/** @type {any} */ o = {}) => {
      const g = {
        bus: new EventBus(),
        kombina: { points: 0, lifetime: 0 },
        unlocks: { owned: new Set(), restore(id) { this.owned.add(id); } },
        missions: { done: new Set(), save() { return { done: [...this.done] }; }, load(d) { this.done = new Set(d.done ?? []); } },
        crew: { active: { id: 'avi' }, setActive(id) { this.active = { id }; } },
        sound: { muted: false, setMuted(m) { this.muted = m; } },
        ...o,
      };
      return g;
    };
    const a = fake();
    a.kombina.points = 123.7; a.kombina.lifetime = 400; a.unlocks.owned.add('discountBribes'); a.missions.done.add('tamaComeback');
    a.crew.active = { id: 'hezi' }; a.sound.muted = true;
    const sa = new Save(a, storage);
    sa.write();
    const b = fake(), sb = new Save(b, storage);
    assert(sb.load() === true, 'found the save');
    assert(b.kombina.points === 123 && b.kombina.lifetime === 400, 'kombina');
    assert(b.unlocks.owned.has('discountBribes'), 'unlocks');
    assert(b.missions.done.has('tamaComeback'), 'missions');
    assert(b.crew.active.id === 'hezi' && b.sound.muted, 'crew + mute');
    a.bus.emit('mission:done', {}); assert(Object.keys(mem).length === 1, 'writes on mission done');
    sb.wipe(); assert(new Save(fake(), storage).load() === false, 'wiped');
    mem['sanGushDan.save.v1'] = '{broken'; assert(new Save(fake(), storage).load() === false, 'corrupt save is ignored');
  });
}
