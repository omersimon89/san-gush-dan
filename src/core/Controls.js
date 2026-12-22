// @ts-check
import { PadReader } from './PadReader.js';
import { PAD, TOUCH } from '../data/controls.js';
import { TouchControls } from '../ui/TouchControls.js';
import { isTouchDevice } from '../ui/appShell.js';
import { CONTROLS_HE } from '../ui/strings.controls.he.js';

/**
 * Everything that isn't the keyboard: reads the controller each frame, owns the touch controls, and tells the HUD
 * which device's hints and layout to show (the one used last).
 */
export class Controls {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    this.pad = new PadReader();
    /** @type {number} index of the pad in use, -1 = none */ this.index = -1;
    this.coarse = isTouchDevice();
    if (this.coarse) game.input.mode = 'touch';
    this.touch = new TouchControls(document.getElementById('hud'), game.input);
    this.shown = '';
    window.addEventListener('gamepaddisconnected', (e) => {
      if (e.gamepad.index !== this.index) return;
      this.index = -1;
      game.input.setSource('pad', new Set());
      if (game.input.mode !== 'pad') return;
      game.input.mode = this.coarse ? 'touch' : 'keys';
      if (!game.paused && !game.shop.open) game.setPaused(true); // the player just lost the wheel
      game.hud.toast(CONTROLS_HE.padGone, 4000);
    });
    const mine = (body) => { const p = game.crew.active; return body === p.body || body === p.vehicle?.body; };
    const at = (d) => { const b = game.crew.active.body; return Math.hypot(d.x - b.x, d.z - b.z) < 25; };
    game.bus.on('vehicle:crash', (d) => { if (mine(d?.body)) this.rumble('crash', Math.min(1, (d.impact ?? 8) / 16)); });
    game.bus.on('player:damaged', (d) => { if (d.player === game.crew.active) this.rumble('hurt'); });
    game.bus.on('weapon:fire', (d) => { if (at(d)) this.rumble('fire'); });
    game.bus.on('weapon:boom', (d) => { if (at(d)) this.rumble('boom'); });
  }

  /** @returns {import('../data/controls.js').ControlContext} */
  get context() {
    const g = this.game, v = g.crew.active.vehicle;
    return g.paused || g.shop.open ? 'menu' : !v ? 'foot' : v.plane ? 'plane' : 'vehicle';
  }

  /** Once per frame, before the logic steps. @param {number} dt */
  update(dt) {
    const { input } = this.game, ctx = this.context;
    const pad = this.#findPad();
    if (pad) {
      const r = this.pad.read(pad, ctx, dt);
      if (r.active) input.mode = 'pad';
      input.setSource('pad', r.held, r.axes);
      for (const a of r.pressed) input.press(a);
      if (r.look.x || r.look.y) input.look(r.look.x, r.look.y);
    }
    this.#show(input.mode);
    this.touch.update(ctx, this.game);
  }

  /** The pad in use, or the first one somebody touches. */
  #findPad() {
    const pads = navigator.getGamepads?.() ?? [];
    const cur = pads[this.index];
    if (cur?.connected) return cur;
    for (const p of pads) if (p?.connected && p.buttons.some((b) => b.pressed)) { this.index = p.index; return p; }
    return null;
  }

  /** @param {'keys'|'pad'|'touch'} mode */
  #show(mode) {
    const small = mode === 'touch' || this.coarse || window.innerHeight < TOUCH.compactHeight;
    const key = mode + small;
    if (key === this.shown) return;
    const first = !this.shown;
    this.shown = key;
    const g = this.game;
    g.hud.setControls(mode, small);
    g.shop.setMode(mode);
    g.minimap.setSize(small ? TOUCH.minimap : 0);
    if (mode === 'pad' && !first) g.hud.toast(CONTROLS_HE.welcome.pad, 5000);
  }

  /** @param {keyof typeof PAD.rumble} kind @param {number} [k] strength 0..1 */
  rumble(kind, k = 1) {
    if (this.game.input.mode !== 'pad') return;
    const [strongMagnitude, weakMagnitude, duration] = PAD.rumble[kind];
    const act = /** @type {any} */ (navigator.getGamepads?.()[this.index])?.vibrationActuator;
    act?.playEffect?.('dual-rumble', { duration, strongMagnitude: strongMagnitude * k, weakMagnitude: weakMagnitude * k })?.catch?.(() => {});
  }
}
