// @ts-check
import { KombinaCall } from './KombinaCall.js';
import { CourierStealth } from './CourierStealth.js';
import { FlightRage } from './FlightRage.js';

/**
 * What an ability can see and do. Game builds one per step; tests pass fakes.
 * @typedef {{
 *   player: { body: any, vehicle: any, stealth: boolean, rage: number, speedMul: number },
 *   kombina: { points: number, spend: (n:number) => boolean, earn: (n:number, reason?:string) => void },
 *   crew: { chairs: number },
 *   aimYaw: number,
 *   sprinting: boolean,
 *   toast: (text: string, ms?: number) => void,
 *   spawnRoadworks: (x:number, z:number, heading:number) => void,
 *   throwChair: (player:any, yaw:number) => void,
 * }} AbilityContext
 *
 * @typedef {{ fill:number, ready:boolean, active:boolean, extra:string }} AbilityStatus
 * @typedef {KombinaCall | CourierStealth | FlightRage} Ability
 */

/** @param {'kombinaCall'|'courierStealth'|'flightRage'} id @returns {Ability} */
export function createAbility(id) {
  switch (id) {
    case 'kombinaCall': return new KombinaCall();
    case 'courierStealth': return new CourierStealth();
    case 'flightRage': return new FlightRage();
  }
  throw new Error('unknown ability ' + id);
}
