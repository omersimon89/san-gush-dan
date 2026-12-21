// @ts-check
// Petah Tikva's two faces: an ordinary city from outside, the hidden layer (dinosaurs, aliens, UFOs, volcanoes) inside.
import { Colliders } from '../src/physics/Colliders.js';
import { buildMap } from '../src/world/mapLayout.js';
import { ZONE, ACID, AcidRain, ZoneState, insideZone, applyZoneVisibility } from '../src/world/censoredZone.js';
import { HE } from '../src/ui/strings.he.js';

const DT = 1 / 60;

/** @param {(name:string, fn:() => void) => void} test @param {(c:any, m:string) => void} assert */
export function phase10Tests(test, assert) {
  const map = buildMap(), P = map.petahTikva, R = P.rect;
  const cx = (R.minX + R.maxX) / 2, cz = (R.minZ + R.maxZ) / 2;
  const W = new Colliders();
  map.colliders.forEach((c) => W.addBox(c));
  map.pads.forEach((p) => W.addPad(p));
  W.setBounds(map.bounds.minX, map.bounds.maxX, map.bounds.minZ, map.bounds.maxZ);
  const inR = (x, z, m = 0) => x >= R.minX + m && x <= R.maxX - m && z >= R.minZ + m && z <= R.maxZ - m;

  test('Petah Tikva zone: outside / on the line / inside / overhead / indoors, with a few meters of hysteresis', () => {
    assert(!insideZone(R, { x: R.maxX + 20, z: cz }, false), 'on Route 6, outside');
    assert(insideZone(R, { x: R.maxX - 0.5, z: cz }, false), 'just over the line is inside');
    assert(!insideZone(R, { x: R.maxX + 2, z: cz }, false), '2 m outside is still outside on the way in');
    assert(insideZone(R, { x: R.maxX + 2, z: cz }, true), '…but not yet out on the way out');
    assert(!insideZone(R, { x: R.maxX + ZONE.exitMargin + 1, z: cz }, true), 'past the margin = out');
    assert(!insideZone(R, { x: cx, z: cz, height: ZONE.ceiling + 5 }, false), 'flying high overhead does not reveal it');
    assert(insideZone(R, { x: cx, z: cz, height: 15 }, false), 'flying low into the zone does');
    assert(insideZone(R, { x: cx, z: cz, height: ZONE.ceiling + 5 }, true) && !insideZone(R, { x: cx, z: cz, height: ZONE.exitCeiling + 1 }, true), 'climb out');
    assert(!insideZone(R, { x: cx, z: cz, indoor: true }, true), 'inside a building = out');
  });

  test('Petah Tikva zone: the visibility toggle (normal city outside, hidden layer inside, eased both ways)', () => {
    const S = new ZoneState(R);
    const view = { normal: { visible: true }, hidden: { visible: true }, facades: [{ scale: { y: 1 } }], rising: [{ scale: { y: 1 } }] };
    applyZoneVisibility(view, S.reveal);
    assert(view.normal.visible && !view.hidden.visible, 'at start: only the normal city');
    assert(view.facades[0].scale.y === 1 && view.rising[0].scale.y < 0.01, 'facades up, volcanoes down');
    // Drive in from Route 6 along the main street.
    const events = [];
    for (let x = R.maxX + 30; x > cx; x -= 0.3) { const e = S.update(DT, { x, z: P.mainZ }); if (e) events.push(e); applyZoneVisibility(view, S.reveal); }
    for (let i = 0; i < 120; i++) { S.update(DT, { x: cx, z: P.mainZ }); applyZoneVisibility(view, S.reveal); }
    assert(events.join() === 'enter', `one enter event (${events.join()})`);
    assert(S.inside && S.reveal === 1 && view.hidden.visible && !view.normal.visible, 'inside: only the hidden layer');
    assert(view.rising[0].scale.y === 1 && view.facades[0].scale.y < 0.01, 'volcanoes up, facades gone');
    // Mid-transition both layers are drawn, so nothing pops.
    const S2 = new ZoneState(R);
    S2.update(ZONE.revealTime / 2, { x: cx, z: cz });
    applyZoneVisibility(view, S2.reveal);
    assert(view.hidden.visible && view.normal.visible && view.rising[0].scale.y > 0.2 && view.rising[0].scale.y < 0.8, 'halfway: both, half-risen');
    // Walk out and stand still on the line: no flicker; then leave for real.
    events.length = 0;
    for (let i = 0; i < 200; i++) { const e = S.update(DT, { x: R.maxX + 1 + Math.sin(i) * 0.8, z: P.mainZ }); if (e) events.push(e); }
    assert(events.length === 0 && S.inside, 'standing on the boundary does not flicker');
    for (let i = 0; i < 120; i++) { const e = S.update(DT, { x: R.maxX + 20, z: P.mainZ }); if (e) events.push(e); applyZoneVisibility(view, S.reveal); }
    assert(events.join() === 'leave' && !S.inside && S.reveal === 0, `left (${events.join()})`);
    assert(view.normal.visible && !view.hidden.visible && view.facades[0].scale.y === 1, 'outside again: the ordinary city is back');
  });

  test('Petah Tikva hidden layer: everything stays inside the boundary, so nothing odd is visible or touchable from outside', () => {
    assert(P.volcanoes.length === 2 && P.dinos.length >= 4 && P.aliens > 0 && P.ufos.length > 0, 'volcanoes, dinosaurs, aliens, UFOs');
    for (const k of ['trex', 'raptor', 'longneck']) assert(P.dinos.some((d) => d.kind === k), `a ${k}`);
    for (const b of P.bars) assert(inR(b.x, b.z), `bar at ${b.x.toFixed(0)}`);
    for (const p of [...P.pixels, ...P.signs, P.billboard, P.gate, ...P.dinos, ...P.ufos]) assert(inR(p.x, p.z), `prop at ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
    for (const r of [...P.lava, ...P.roam]) assert(inR(r.minX, r.minZ) && inR(r.maxX, r.maxZ), 'lava / roaming area inside');
    for (const l of P.alienLines) assert(inR(l.x0, l.z) && inR(l.x1, l.z), 'alien walk inside');
    // Volcano lots are ordinary buildings from outside: in the building list (mini-map), with colliders, drawn by the zone.
    for (const v of P.volcanoes) {
      assert(v.lot.swap === 'volcano' && map.buildings.includes(v.lot) && P.facades.includes(v.lot), 'volcano lot = a swap building');
      assert(W.resolveCircle(v.x, v.z, 0.5).hit, 'the lot is solid');
      assert(inR(v.x - v.r, v.z - v.r) && inR(v.x + v.r, v.z + v.r), 'the cone stays inside');
      assert(!P.bars.some((b) => b.x >= v.lot.minX && b.x <= v.lot.maxX && (Math.abs(b.z - v.lot.maxZ) < 0.2 || Math.abs(b.z - v.lot.minZ) < 0.2)), 'no redaction bar floating on a volcano');
    }
    assert(P.lava.some((r) => P.volcanoes.some((v) => v.x > r.minX && v.x < r.maxX)), 'lava runs from the volcanoes');
  });

  test('Petah Tikva hidden layer: dinosaurs can roam, aliens can walk, the streets stay drivable', () => {
    for (const r of P.roam) for (let i = 0; i <= 8; i++) {
      const x = r.minX + ((r.maxX - r.minX) * i) / 8, z = (r.minZ + r.maxZ) / 2;
      assert(!W.resolveCircle(x, z, 0.5).hit, `roaming point ${x.toFixed(0)},${z.toFixed(0)} is clear`);
    }
    for (const l of P.alienLines) for (let x = l.x0; x <= l.x1; x += 2) {
      const hitV = P.volcanoes.some((v) => Math.hypot(v.x - x, v.z - l.z) < v.r + 0.3);
      assert(!hitV, `alien walk at ${x.toFixed(0)} clear of the volcanoes`);
    }
    for (const d of P.dinos) assert(!W.resolveCircle(d.x, d.z, 0.5).hit, `${d.kind} starts in the open`);
  });

  test('Petah Tikva acid rain: light burns in the open, none in a car, none outside, stops the moment you leave', () => {
    const run = (secs, inside, exposed) => { let n = 0; const A0 = A; for (let i = 0; i < secs * 60; i++) n += A0.update(DT, inside, exposed); return n; };
    let A = new AcidRain();
    const tenSec = run(10, true, true), expected = Math.floor((10 - ACID.first) / ACID.every + 1) * ACID.damage;
    assert(tenSec === expected && tenSec > 0 && tenSec <= 20, `10 s in the open: ${tenSec} damage (expected ${expected})`);
    A = new AcidRain();
    assert(run(10, true, false) === 0, 'in a vehicle: dry');
    assert(run(10, false, true) === 0, 'outside the zone (or indoors): dry');
    A = new AcidRain();
    run(ACID.first - 0.2, true, true);
    assert(run(0.5, false, true) === 0, 'leaving just before a tick: no burn');
    assert(run(ACID.first - 0.1, true, true) === 0, 'coming back gives the full grace period again');
    for (const k of ['acidRain']) assert(HE.toasts2[k], `toast ${k}`);
  });

  test('Petah Tikva text: an ordinary name outside, censored inside', () => {
    for (const k of ['petahTikva', 'petahTikvaOutside']) assert(HE.regions[k], `region label ${k}`);
    assert(!HE.regions.petahTikvaOutside.includes('מצונזר'), 'the outside name is ordinary');
    for (const k of ['ptStreet', 'ptAd', 'ptAdSub']) assert(HE.world[k] && !HE.world[k].includes('מצונזר'), `normal sign ${k}`);
    for (const k of ['censoredEnter', 'censoredLeave', 'trexRoar', 'dinoHit', 'raptorHit', 'lavaBurn']) assert(HE.toasts2[k], `toast ${k}`);
  });
}
