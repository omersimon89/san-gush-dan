// @ts-check
/**
 * Weapons: classic guns and the absurd Israeli arsenal. Units: meters, seconds.
 * kind: 'melee' (hits in an arc in front), 'hitscan' (instant bullet), 'rocket' (straight, explodes),
 * 'blob' (lobbed amba, blinds + puddles), 'lob' (shakshuka can: explodes + leaves a sauce hazard), 'wave' (sonic ring).
 * ammo: max carried (Infinity = never runs out); start: ammo on a new game; pickup: added by a weapons pickup
 * (for an Infinity weapon any pickup > 0 just means a pickup can give it to you).
 * People are never killed: they get knocked down, stunned, blinded or blown off their feet, and get up angry.
 */
export const WEAPONS = {
  order: ['fists', 'pistol', 'rifle', 'rpg', 'chair', 'amba', 'shakshuka', 'boxa'],
  /** Everyone starts with these. */
  starting: ['fists', 'pistol', 'chair'],
  /** Aim assist: targets within this angle (radians) of the crosshair count as aimed at. */
  assist: 0.17,
  /** Heat: shooting is loud. */
  crimes: { gunfire: 'gunfire', explosion: 'explosion' },

  fists:     { kind: 'melee', icon: '👊', cooldown: 0.4, range: 1.7, arc: 1.0, push: 4, stun: 1.5, carDamage: 1, ammo: Infinity, start: Infinity, pickup: 0 },
  pistol:    { kind: 'hitscan', icon: '🔫', cooldown: 0.3, range: 60, spread: 0.015, push: 6, stun: 3, carDamage: 6, droneDamage: 1, ammo: 90, start: 36, pickup: 24, loud: true },
  rifle:     { kind: 'hitscan', icon: '🪖', auto: true, cooldown: 0.085, range: 80, spread: 0.04, push: 5, stun: 2.5, carDamage: 3, droneDamage: 1, ammo: 300, start: 0, pickup: 90, loud: true },
  rpg:       { kind: 'rocket', icon: '🚀', cooldown: 1.3, speed: 42, range: 150, radius: 7, push: 16, stun: 5, carDamage: 70, ammo: 10, start: 0, pickup: 3, loud: true, explosive: true },
  chair:     { kind: 'melee', icon: '🪑', cooldown: 0.55, range: 2.4, arc: 1.3, push: 9, stun: 3, carDamage: 4, ammo: Infinity, start: Infinity, pickup: 0, throws: true },
  amba:      { kind: 'blob', icon: '🟡', auto: true, cooldown: 0.11, speed: 21, lift: 3, gravity: 14, radius: 1.1, blind: 4, slow: 3, push: 0, carDamage: 0,
               puddle: { r: 2.4, time: 25, slick: 1.5, slow: 2 }, ammo: 240, start: 0, pickup: 60 },
  shakshuka: { kind: 'lob', icon: '🥫', cooldown: 0.75, speed: 19, lift: 7, gravity: 16, radius: 4.5, push: 10, stun: 4, carDamage: 25,
               puddle: { r: 3.2, time: 30, burn: 8, slow: 1.5 }, ammo: 24, start: 0, pickup: 6, loud: true, explosive: true },
  boxa:      { kind: 'wave', icon: '🔊', cooldown: 2, radius: 15, push: 18, carPush: 12, stun: 2, carDamage: 2, ammo: Infinity, start: Infinity, pickup: 1, battery: 100, cost: 34, recharge: 9 },
};

/** Effects in the world. */
export const WEAPON_FX = {
  tracerTime: 0.06, explosionTime: 0.7, waveTime: 0.55, maxProjectiles: 60, maxPuddles: 24,
  /** Damage to the shooter standing inside their own blast. */
  selfBlast: 20,
};
