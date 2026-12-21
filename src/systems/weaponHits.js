// @ts-check
/**
 * What weapons can hit, and what happens to it. Nobody dies: people are knocked down, stunned or blinded and
 * get back up; cars take damage and get shoved; drones drop; the helicopter backs off; boars fall over.
 * Emits 'combat:hit' { by, target, obj, weapon } like thrown chairs do (crimes, rage, missions listen).
 */

/** @typedef {{kind:string, obj:any, x:number, y:number, z:number, r:number, h:number}} WTarget */

/** Everything a shot from `shooter` could hit. @param {any} g @returns {WTarget[]} */
export function collectTargets(g, shooter) {
  /** @type {WTarget[]} */
  const T = [];
  for (const p of g.pedestrians.peds) if (p.mode !== 'down') T.push({ kind: 'ped', obj: p, x: p.x, y: p.y, z: p.z, r: 0.4, h: 1.8 });
  for (const o of g.police.officers) T.push({ kind: 'cop', obj: o, x: o.x, y: o.y ?? o.body?.y ?? 0, z: o.z, r: 0.45, h: 1.8 });
  for (const d of g.drones) if (d.alive) T.push({ kind: 'drone', obj: d, x: d.x, y: d.y - 0.4, z: d.z, r: 0.8, h: 0.8 });
  for (const v of g.vehicles) {
    if (v === shooter.vehicle || !v.body.alive) continue;
    T.push({ kind: 'vehicle', obj: v, x: v.body.x, y: v.body.y, z: v.body.z, r: Math.max(0.8, v.spec.length * 0.35), h: v.spec.height });
  }
  const gu = g.guard;
  if (gu && !gu.stunned) T.push({ kind: 'guard', obj: gu, x: gu.x, y: gu.y ?? 0, z: gu.z, r: 0.45, h: 1.9 });
  for (const b of g.boars?.list ?? []) if (b.mode !== 'stun' && b.rig.root.visible) T.push({ kind: 'boar', obj: b, x: b.x, y: b.y, z: b.z, r: 0.8, h: 1.1 });
  for (const c of g.censored?.targets() ?? []) T.push(c); // Petah Tikva's dinosaurs and aliens
  if (g.events?.active?.key === 'pastry') for (const q of g.events.active.targets()) T.push(q); // the pastry queue
  const h = g.police.heli;
  if (h?.active && !h.leaving) T.push({ kind: 'heli', obj: h, x: h.x, y: h.y - 1.5, z: h.z, r: 4, h: 3.5 });
  return T;
}

/**
 * Apply one weapon's effect to one target.
 * @param {any} g @param {WTarget} t @param {any} spec weapon spec
 * @param {{x:number, z:number}} dir unit push direction (horizontal) @param {any} by the shooter (a Player)
 * @param {number} [falloff] 0..1 for blasts
 */
export function applyHit(g, t, spec, dir, by, falloff = 1) {
  const push = (spec.push ?? 0) * falloff, vx = dir.x * push, vz = dir.z * push;
  const blind = !!spec.blind, bus = g.bus;
  const emit = (target) => bus.emit('combat:hit', { by, target, obj: t.obj, weapon: spec.id });
  switch (t.kind) {
    case 'ped':
      if (blind) g.pedestrians.panic(t.x, t.z, 4);
      else g.pedestrians.weaponHit(t.obj, vx * 2.2, vz * 2.2);
      emit('ped');
      break;
    case 'cop': {
      const o = t.obj;
      if (push > 5) o.knock(vx * 1.5, vz * 1.5); else o.stun();
      emit('cop');
      break;
    }
    case 'drone': t.obj.hit(); emit('drone'); break;
    case 'vehicle': {
      const b = t.obj.body;
      b.health = Math.max(0, b.health - (spec.carDamage ?? 0) * falloff);
      const cp = (spec.carPush ?? push * 0.6) * falloff;
      b.vx += dir.x * cp; b.vz += dir.z * cp;
      if (blind) b.slickT = Math.max(b.slickT ?? 0, 3);
      emit('vehicle');
      break;
    }
    case 'guard': t.obj.stun(blind ? 4 : 6); emit('guard'); break;
    case 'boar': g.boars.hitArea(t.x, t.z, 0.1, { push: push * 0.3, scare: blind }); emit('boar'); break;
    case 'heli': t.obj.leave(); emit('heli'); break;
    case 'creature': g.censored.hit(t.obj, push); emit('creature'); break;
    case 'queuer': g.events.list.pastry.hit(t.obj, dir, push, blind); emit('ped'); break;
    default: break;
  }
}

/** Everything within `r` of (x, y, z), with falloff, pushed away from the center. Returns how many. */
export function blast(g, x, y, z, r, spec, by) {
  let n = 0;
  for (const t of collectTargets(g, { vehicle: null })) {
    const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz);
    const dy = y < t.y ? t.y - y : y > t.y + t.h ? y - (t.y + t.h) : 0;
    const reach = Math.hypot(Math.max(0, d - t.r), dy);
    if (!(reach < r)) continue;
    const k = d > 1e-3 ? 1 / d : 0;
    applyHit(g, t, spec, { x: dx * k || 1, z: dz * k }, by, 1 - (reach / r) * 0.6);
    n++;
  }
  // The shooter, if they stood too close (on foot only).
  for (const p of g.crew.players) {
    if (p.vehicle || p.down) continue;
    const d = Math.hypot(p.body.x - x, p.body.z - z);
    if (spec.explosive && d < r * 0.5) p.damage(g.weaponsCfg?.selfBlast ?? 20, g.bus);
  }
  g.pedestrians.panic(x, z, r * 4);
  return n;
}
