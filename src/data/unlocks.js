// @ts-check
/**
 * Kombina shop: spend Kombina on upgrades. `tier` is the minimum Kombina tier (lifetime earnings).
 * Names/descriptions live in ui/strings.he.js under shop.items.<id>.
 * @typedef {{ id:string, cost:number, tier:number }} UnlockDef
 */

/** @type {UnlockDef[]} */
export const UNLOCKS = [
  { id: 'lawyer', cost: 25, tier: 0 },       // busted fines halved
  { id: 'chairStack', cost: 25, tier: 0 },   // +10 chairs now, +20 max
  { id: 'bumper', cost: 40, tier: 1 },       // Mazda: ×1.6 health
  { id: 'battery', cost: 35, tier: 1 },      // e-bike: +25% top speed
  { id: 'protekzia', cost: 60, tier: 2 },    // stars cool twice as fast
  { id: 'subcontractor', cost: 70, tier: 2 },// Kombina Call costs 10
];

export const UNLOCK_EFFECTS = {
  lawyerFineMul: 0.5,
  chairStack: { now: 10, max: 20 },
  bumperHealthMul: 1.6,
  batterySpeedMul: 1.25,
  protekziaDecayMul: 2,
  subcontractorCost: 10,
};
