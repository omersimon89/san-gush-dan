// @ts-check
import { RAGE } from '../characters/abilities/FlightRage.js';
import { WANTED } from '../data/police.js';
import { UNLOCK_EFFECTS } from '../data/unlocks.js';
import { MONEY } from '../data/economy.js';
import { HE, fill, pick } from '../ui/strings.he.js';

/**
 * Game-wide reactions to bus events: crimes → wanted level, damage → rage, rewards, toasts, unlocks.
 * Kept out of Game.js so systems stay decoupled: they emit, this decides what it means.
 */
const CONFIG = { crashToastImpact: 9, crashToastCooldown: 3, chopToastCooldown: 25, policeRamImpact: 7, recklessImpact: 9 };

/** @param {any} g the Game */
export function wireGameEvents(g) {
  const bus = g.bus, hud = g.hud;
  let crashCd = 0, chopCd = 0;
  bus.on('tick', ({ dt }) => { crashCd -= dt; chopCd -= dt; });
  bus.on('toast', (text) => hud.toast(text, 3500));
  bus.on('crew:hospital', ({ player }) => {
    const n = g.wallet.fine(MONEY.hospitalBill, 'hospital');
    hud.toast(fill(HE.toasts.hospital, { name: HE.characters[player.id].short, n }), 3500);
  });
  bus.on('money:change', ({ n }) => hud.moneyPop(n));

  // ---- Vehicles ----
  bus.on('vehicle:crash', ({ body, impact }) => {
    const v = body.vehicle, driver = v?.driver;
    if (!v || !driver) return;
    if (impact > v.spec.driverDamageThreshold) driver.damage((impact - v.spec.driverDamageThreshold) * v.spec.driverDamageScale, bus);
    if (driver !== g.crew.active) return;
    g.cameraRig.addShake(Math.min(0.45, impact * 0.025));
    if (impact > CONFIG.crashToastImpact && crashCd <= 0) { hud.toast(pick(HE.toasts.crash)); crashCd = CONFIG.crashToastCooldown; }
  });
  bus.on('vehicle:destroyed', ({ body }) => {
    if (body === g.crew.active.vehicle?.body) hud.toast(HE.toasts.carDead, 4000);
  });
  bus.on('vehicle:hit', ({ a, b, impact }) => {
    for (const [mine, other] of [[a.vehicle, b.vehicle], [b.vehicle, a.vehicle]]) {
      if (!mine?.driver || !other) continue;
      if (other.role === 'police' && impact > CONFIG.policeRamImpact) g.wanted.crime('policeCarHit', true);
      else if (other.role === 'traffic' && impact > CONFIG.recklessImpact) g.wanted.crime('recklessCrash', g.police.seen);
    }
  });

  // ---- People ----
  bus.on('player:damaged', ({ player, n }) => {
    const a = g.abilities.get(player.id);
    if (a && 'addRage' in a) a.addRage(player, n * RAGE.perDamage);
    if (player === g.crew.active) hud.flash('hurt');
  });
  bus.on('player:down', ({ player }) => {
    g.crew.sendToHospital(player);
    if (player === g.crew.active) { g.wanted.clear(); g.police.clearAll(); }
  });
  bus.on('ped:hit', ({ by, vehicle }) => {
    if (by === 'chair' || by === 'weapon' || vehicle?.driver) g.wanted.crime('pedHit', true);
  });

  // ---- Chairs ----
  bus.on('combat:hit', ({ by, target, obj }) => {
    const a = by && g.abilities.get(by.id);
    if (a && 'addRage' in a && target !== 'player') a.addRage(by, RAGE.perHit);
    if (target === 'drone') { g.encounters.droneDown(); g.wanted.crime(obj?.police ? 'policeDroneDown' : 'droneDown', true); }
    else if (target === 'guard') { hud.toast(HE.toasts.guardStunned); g.wanted.crime('guardStun', true); }
    else if (target === 'cop') g.wanted.crime('copHit', true);
    else if (target === 'vehicle' && obj?.role === 'police') g.wanted.crime('policeCarHit', true);
    else if (target === 'player') hud.toast(HE.toasts.chairHitFriend, 1800);
    else if (target === 'heli') { hud.toast(HE.toasts2.heliHit, 2500); g.wanted.crime('heliHit', true); }
  });

  // ---- Wanted ----
  bus.on('crime', () => {
    const f = g.focus;
    g.pedestrians.panic(f.x, f.z, 22);
  });
  bus.on('wanted:warning', () => hud.toast(pick(HE.toasts2.policeWarning), 3500));
  bus.on('wanted:changed', ({ stars, prev }) => {
    if (stars > prev) hud.toast(HE.toasts.starsUp[stars - 1], 2500);
  });
  bus.on('wanted:escaped', ({ stars }) => {
    const n = stars * WANTED.escapeReward;
    g.kombina.earn(n, 'escape');
    hud.toast(fill(HE.toasts.escaped, { n }), 3500);
  });

  // ---- Progression ----
  bus.on('kombina:earn', ({ n }) => hud.kombinaPop(n));
  bus.on('kombina:tier', ({ tier }) => hud.toast(fill(HE.toasts.tierUp, { tier: HE.kombinaTiers[tier] }), 4000));
  bus.on('unlock:bought', ({ id }) => applyUnlock(g, id));
  bus.on('unlock:restored', ({ id }) => applyUnlock(g, id));

  // ---- Crew ----
  bus.on('chop:bark', () => {
    if (chopCd > 0) return;
    chopCd = CONFIG.chopToastCooldown;
    hud.toast(HE.toasts.chopBark, 2200);
  });
  bus.on('crew:switch', ({ player, duration }) => {
    g.cameraRig.startTransition(duration, (player.vehicle ?? player).body.angle);
  });
}

/** @param {any} g @param {string} id */
function applyUnlock(g, id) {
  const E = UNLOCK_EFFECTS;
  const own = (owner) => g.vehicles.find((v) => v.owner === owner);
  if (id === 'chairStack') { g.crew.maxChairs += E.chairStack.max; g.crew.chairs += E.chairStack.now; }
  else if (id === 'bumper') { const v = own('avi'); if (v) { v.spec.maxHealth *= E.bumperHealthMul; v.body.health *= E.bumperHealthMul; } }
  else if (id === 'battery') { const v = own('daniel'); if (v) v.spec.maxSpeed *= E.batterySpeedMul; }
  else if (id === 'protekzia') g.wanted.decayMul = E.protekziaDecayMul;
  else if (id === 'subcontractor') { const a = g.abilities.get('avi'); if (a) a.cost = E.subcontractorCost; }
}
