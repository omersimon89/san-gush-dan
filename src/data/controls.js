// @ts-check
/**
 * Controller (PlayStation layout) and touch tuning. Pure data: used by core/PadReader.js, core/Controls.js and ui/TouchControls.js.
 * @typedef {'foot'|'vehicle'|'plane'|'menu'} ControlContext
 */

/** Button numbers of the Gamepad API's "standard" mapping, by their PlayStation names. */
export const PAD_BUTTONS = {
  cross: 0, circle: 1, square: 2, triangle: 3, L1: 4, R1: 5, L2: 6, R2: 7, create: 8, options: 9, L3: 10, R3: 11,
  up: 12, down: 13, left: 14, right: 15, touchpad: 17,
};

export const PAD = {
  deadzone: 0.16,        // stick: ignored below this, rescaled above it
  trigger: 0.12,         // L2 / R2 count as pressed above this
  lookX: 1050, lookY: 640, lookCurve: 1.7, // camera speed at full stick, in mouse pixels per second
  menuStick: 0.6, menuFirst: 0.38, menuRepeat: 0.13, // moving through menus with the stick / D-pad (seconds)
  sprintRelease: 0.35,   // L3 toggles running; letting the stick go below this stops it
  rumble: { crash: [0.9, 0.5, 220], hurt: [0.4, 0.7, 140], fire: [0.15, 0.5, 70], boom: [1, 1, 350] }, // strong, weak, ms
};

const COMMON = { triangle: 'interact', circle: 'ability', up: 'switchChar', down: 'shop', left: 'skip', right: 'reset', create: 'map', touchpad: 'map', options: 'pause' };

/** Button → action (core/Input.js BINDINGS) per context. L3 = running (toggle), the triggers drive. @type {Record<ControlContext, Record<string, string>>} */
export const PAD_MAP = {
  foot: { ...COMMON, cross: 'jump', square: 'altFire', R2: 'fire', L2: 'aim', L1: 'prevWeapon', R1: 'nextWeapon' },
  vehicle: { ...COMMON, cross: 'handbrake', R1: 'handbrake' },
  plane: { ...COMMON, cross: 'handbrake', R1: 'handbrake' },
  menu: { cross: 'menuOk', circle: 'menuBack', options: 'menuBack', up: 'menuUp', down: 'menuDown' },
};

export const TOUCH = {
  stickRadius: 54,       // CSS px from the center to a full push
  runAt: 1.3,            // pull the thumb this many radii out: run
  deadzone: 0.14,
  look: 2.3,             // finger px → mouse px
  minimap: 104,          // CSS px on a phone
  compactHeight: 480,    // windows lower than this get the small HUD
};

/** On-screen buttons. `in`: contexts they show in; `hold`: stays down while touched. Places are in styles/touch.css (data-btn). */
export const TOUCH_BUTTONS = [
  { id: 'fire', action: 'fire', icon: '👊', in: ['foot'], look: true },
  { id: 'jump', action: 'jump', icon: '⤒', in: ['foot'] },
  { id: 'throw', action: 'altFire', icon: '🪑', in: ['foot'] },
  { id: 'gas', action: 'up', icon: '▲', in: ['vehicle'] },
  { id: 'brake', action: 'down', icon: '▼', in: ['vehicle'] },
  { id: 'gas', action: 'throttleUp', icon: '▲', in: ['plane'] },
  { id: 'brake', action: 'throttleDown', icon: '▼', in: ['plane'] },
  { id: 'hand', action: 'handbrake', icon: 'P', in: ['vehicle', 'plane'] },
  { id: 'tow', action: 'reset', icon: '🛻', in: ['vehicle', 'plane'] },
  { id: 'ability', action: 'ability', icon: '⚡', in: ['foot', 'vehicle'] },
  { id: 'interact', action: 'interact', icon: '✋', in: ['foot', 'vehicle', 'plane'] },
  { id: 'pause', action: 'pause', icon: '⏸', in: ['foot', 'vehicle', 'plane'] },
];

/** HUD pieces that act as buttons on a touch screen: element id → action. */
export const TOUCH_TAPS = { prompt: 'interact', crew: 'switchChar', minimap: 'map', kombina: 'shop', 'weapon-panel': 'nextWeapon', chat: 'skip', help: 'help' };
