// @ts-check
/** Protagonist data. Names/taglines live in ui/strings.he.js under characters.<id>; spawns in the world layout. */

/**
 * @typedef {{ skin:string, hair:string, shirt:string, pants:string, shoes:string, accent:string, sunglasses:boolean, belly:number, bag?:boolean, chain?:boolean, sleeves?:boolean, mustache?:boolean, cap?:boolean, headphones?:boolean, hairStyle?:'short'|'curly'|'bald'|'buzz' }} Look
 * @typedef {{
 *   id:string, portrait:string, ability:'kombinaCall'|'courierStealth'|'flightRage',
 *   look:Look, move:import('../physics/CharacterBody.js').MoveSpec, maxHealth:number
 * }} Protagonist
 */

const BASE_MOVE = { walkSpeed: 4.2, sprintSpeed: 7.5, accel: 35, airAccel: 8, turnRate: 14, jumpSpeed: 6.5, radius: 0.35, stepDown: 0.35 };

/** Switch order for the C key. */
export const CREW_ORDER = ['avi', 'daniel', 'hezi'];

/** @type {Record<string, Protagonist>} */
export const PROTAGONISTS = {
  avi: {
    id: 'avi', portrait: '🦈', maxHealth: 100, ability: 'kombinaCall',
    look: { skin: '#c58c5c', hair: '#1d1a17', shirt: '#f5f3ee', pants: '#3b5a85', shoes: '#2a2a2a', accent: '#e0b43a', sunglasses: true, belly: 0.06, chain: true, hairStyle: 'short' },
    move: { ...BASE_MOVE },
  },
  daniel: {
    id: 'daniel', portrait: '🛵', maxHealth: 90, ability: 'courierStealth',
    look: { skin: '#e2b48c', hair: '#5a3a22', shirt: '#00c2e8', pants: '#24313a', shoes: '#f4f4f4', accent: '#00c2e8', sunglasses: false, belly: 0, bag: true, sleeves: true, hairStyle: 'curly', headphones: true },
    move: { ...BASE_MOVE, sprintSpeed: 8.2 },
  },
  hezi: {
    id: 'hezi', portrait: '✈️', maxHealth: 120, ability: 'flightRage',
    look: { skin: '#d9a679', hair: '#c8c8c3', shirt: '#6b7a3c', pants: '#4a4a3a', shoes: '#3a2a1a', accent: '#c0392b', sunglasses: true, belly: 0.08, sleeves: true, mustache: true, hairStyle: 'short' },
    move: { ...BASE_MOVE, sprintSpeed: 8.5 },
  },
};

/** Non-player characters that reuse the people model. @type {Record<string, Look>} */
export const NPC_LOOKS = {
  guard: { skin: '#b9835a', hair: '#111111', shirt: '#1c1f24', pants: '#1c1f24', shoes: '#0d0d0d', accent: '#d0d0d0', sunglasses: true, belly: 0.08, sleeves: true },
  /** Municipal inspector (פקח): hi-vis vest, clipboard energy. */
  inspector: { skin: '#d7a77a', hair: '#3a2a1a', shirt: '#f2c200', pants: '#2f3b52', shoes: '#1a1a1a', accent: '#2f3b52', sunglasses: false, belly: 0.1, sleeves: true, cap: true },
  /** Police officer: light-blue shirt, navy trousers and cap. */
  officer: { skin: '#c99a6e', hair: '#1b1b1b', shirt: '#7fa7d6', pants: '#1c2a48', shoes: '#0d0d0d', accent: '#1c2a48', sunglasses: true, belly: 0.02, sleeves: true, cap: true },
  /** Riot unit: dark gray, black helmet. */
  riot: { skin: '#b9835a', hair: '#111111', shirt: '#3a3f47', pants: '#2a2e35', shoes: '#0d0d0d', accent: '#111111', sunglasses: true, belly: 0, sleeves: true, cap: true },
};
