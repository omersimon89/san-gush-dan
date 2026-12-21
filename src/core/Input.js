// @ts-check
/**
 * Keyboard + pointer-lock mouse.
 * Bindings use KeyboardEvent.code (physical keys) so they keep working on a Hebrew keyboard layout.
 */
export const BINDINGS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  jump: ['Space'],
  handbrake: ['Space'],
  interact: ['KeyF'],
  ability: ['KeyE'],
  fire: ['Mouse0'],
  altFire: ['Mouse2', 'KeyV'],
  nextWeapon: ['KeyQ'],
  w1: ['Digit1'], w2: ['Digit2'], w3: ['Digit3'], w4: ['Digit4'], w5: ['Digit5'], w6: ['Digit6'], w7: ['Digit7'], w8: ['Digit8'],
  reset: ['KeyR'],
  switchChar: ['KeyC'],
  help: ['KeyH'],
  shop: ['KeyK'],
  buy1: ['Digit1', 'Numpad1'], buy2: ['Digit2', 'Numpad2'], buy3: ['Digit3', 'Numpad3'],
  buy4: ['Digit4', 'Numpad4'], buy5: ['Digit5', 'Numpad5'], buy6: ['Digit6', 'Numpad6'],
  buy7: ['Digit7', 'Numpad7'], buy8: ['Digit8', 'Numpad8'], buy9: ['Digit9', 'Numpad9'],
  // Flying: W / S throttle, ↑ / ↓ pitch (↑ climbs), A / D or ← / → bank (steer on the ground), Space brakes.
  pitchUp: ['ArrowUp'], pitchDown: ['ArrowDown'], throttleUp: ['KeyW'], throttleDown: ['KeyS'],
  pause: ['Escape', 'KeyP'],
  debug: ['Backquote'],
  map: ['KeyM'],
  skip: ['Enter', 'NumpadEnter'],
  mute: ['KeyN'],
  quality: ['KeyO'],
  newGame: ['Delete'],
  // Debug overlay on: teleport to the next region (Shift = previous), all weapons, next world event.
  debugTeleport: ['KeyT'], debugGive: ['KeyG'], debugEvent: ['KeyY'],
};

/** @typedef {keyof typeof BINDINGS} Action */

const PREVENT_DEFAULT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

export class Input {
  /** @param {HTMLElement} lockTarget element that grabs the mouse on click */
  constructor(lockTarget) {
    /** @type {Set<string>} */ this.down = new Set();
    /** @type {Set<string>} pressed since the last logic step */ this.pressed = new Set();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.locked = false;

    window.addEventListener('keydown', (e) => {
      if (PREVENT_DEFAULT.has(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());

    lockTarget.addEventListener('click', () => {
      if (!this.locked) Promise.resolve(lockTarget.requestPointerLock?.()).catch(() => {}); // refused in embedded frames: fine
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === lockTarget;
    });
    // Mouse buttons count as keys ("Mouse0" = left) but only while the pointer is locked,
    // so the click that grabs the mouse doesn't also fire an ability.
    document.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      this.pressed.add('Mouse' + e.button);
      this.down.add('Mouse' + e.button);
    });
    document.addEventListener('mouseup', (e) => this.down.delete('Mouse' + e.button));
    document.addEventListener('contextmenu', (e) => { if (this.locked) e.preventDefault(); }); // right click = alt fire
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    });
  }

  /** @param {Action} action */
  isDown(action) {
    return BINDINGS[action].some((c) => this.down.has(c));
  }

  /** True once per key press (until the next logic step). @param {Action} action */
  wasPressed(action) {
    return BINDINGS[action].some((c) => this.pressed.has(c));
  }

  /** Swallow a press so nothing else reacts to it this step. @param {Action} action */
  consume(action) {
    for (const c of BINDINGS[action]) this.pressed.delete(c);
  }

  /** -1..1 from two opposite actions. @param {Action} neg @param {Action} pos */
  axis(neg, pos) {
    return (this.isDown(pos) ? 1 : 0) - (this.isDown(neg) ? 1 : 0);
  }

  /** Mouse movement accumulated since the last call. */
  takeMouse() {
    const d = { x: this.mouseDX, y: this.mouseDY };
    this.mouseDX = this.mouseDY = 0;
    return d;
  }

  /** Call after every fixed logic step. */
  endStep() {
    this.pressed.clear();
  }
}
