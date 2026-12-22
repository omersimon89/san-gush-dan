// @ts-check
import { TOUCH, TOUCH_BUTTONS, TOUCH_TAPS } from '../data/controls.js';
import { stick } from '../core/PadReader.js';
import { CONTROLS_HE } from './strings.controls.he.js';

/**
 * On-screen controls: a stick that appears under the left thumb, camera drag on the right half, and buttons that change
 * with what you're doing. Feeds core/Input.js through setSource / press / look. Styles: styles/touch.css.
 */
export class TouchControls {
  /** @param {any} hud the #hud element @param {import('../core/Input.js').Input} input */
  constructor(hud, input) {
    this.input = input;
    /** @type {Map<number, {kind:'stick'|'look'|'button', x:number, y:number, action?:string, el?:HTMLElement, look?:boolean}>} fingers down */
    this.fingers = new Map();
    this.move = { x: 0, y: 0, run: false };
    this.ctx = '';
    this.root = document.createElement('div');
    this.root.id = 'touch';
    this.stickEl = document.createElement('div'); this.stickEl.className = 't-stick'; this.stickEl.hidden = true;
    this.knob = document.createElement('i'); this.stickEl.append(this.knob);
    this.root.append(this.stickEl);
    this.buttons = TOUCH_BUTTONS.map((b) => {
      const el = document.createElement('button');
      el.type = 'button'; el.tabIndex = -1; el.className = 't-btn'; el.dataset.btn = b.id; el.textContent = b.icon;
      this.root.append(el);
      return { ...b, el };
    });
    hud.prepend(this.root); // under every HUD panel

    // The first touch anywhere switches to touch controls (laptops with a touch screen).
    window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') input.mode = 'touch'; }, true);
    this.root.addEventListener('pointerdown', (e) => this.#down(e));
    window.addEventListener('pointermove', (e) => this.#moved(e));
    for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => this.#up(/** @type {PointerEvent} */ (e).pointerId));
    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
    // Safari's pinch zoom ignores touch-action.
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    for (const [id, action] of Object.entries(TOUCH_TAPS)) {
      document.getElementById(id)?.addEventListener('click', () => { if (input.mode === 'touch') input.press(action); });
    }
    const rotate = document.createElement('div');
    rotate.id = 'rotate';
    const h = document.createElement('h2'), p = document.createElement('p');
    h.textContent = CONTROLS_HE.rotate.title; p.textContent = CONTROLS_HE.rotate.sub;
    rotate.append(h, p);
    rotate.addEventListener('click', () => rotate.remove());
    hud.append(rotate);
  }

  /** @param {PointerEvent} e */
  #down(e) {
    e.preventDefault();
    const el = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('.t-btn'));
    const b = el && this.buttons.find((x) => x.el === el);
    const f = { x: e.clientX, y: e.clientY };
    if (b) {
      this.fingers.set(e.pointerId, { ...f, kind: 'button', action: b.action, el: b.el, look: b.look });
      b.el.classList.add('on');
      this.input.press(b.action);
    } else if (e.clientX < window.innerWidth / 2 && ![...this.fingers.values()].some((x) => x.kind === 'stick')) {
      this.fingers.set(e.pointerId, { ...f, kind: 'stick' });
      this.stickEl.hidden = false;
      this.stickEl.style.left = f.x + 'px'; this.stickEl.style.top = f.y + 'px';
      this.#steer(0, 0);
    } else this.fingers.set(e.pointerId, { ...f, kind: 'look' });
    this.#send();
  }

  /** @param {PointerEvent} e */
  #moved(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    if (f.kind === 'stick') { this.#steer(e.clientX - f.x, e.clientY - f.y); this.#send(); return; }
    if (f.kind === 'look' || f.look) this.input.look((e.clientX - f.x) * TOUCH.look, (e.clientY - f.y) * TOUCH.look);
    f.x = e.clientX; f.y = e.clientY;
  }

  /** @param {number} id */
  #up(id) {
    const f = this.fingers.get(id);
    if (!f) return;
    this.fingers.delete(id);
    f.el?.classList.remove('on');
    if (f.kind === 'stick') { this.stickEl.hidden = true; this.#steer(0, 0); }
    this.#send();
  }

  releaseAll() { for (const id of [...this.fingers.keys()]) this.#up(id); }

  /** @param {number} dx @param {number} dy px from where the thumb landed */
  #steer(dx, dy) {
    const R = TOUCH.stickRadius, m = Math.hypot(dx, dy), k = m > R ? R / m : 1;
    const s = stick(dx * k / R, dy * k / R, TOUCH.deadzone);
    this.move = { x: s.x, y: s.y, run: m > R * TOUCH.runAt };
    this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    this.stickEl.classList.toggle('run', this.move.run && this.ctx === 'foot');
  }

  #send() {
    const held = new Set();
    for (const f of this.fingers.values()) if (f.action) held.add(f.action);
    const { x, y, run } = this.move;
    /** @type {Record<string, number>} */ const axes = { 'left|right': x };
    if (this.ctx === 'foot') { axes['down|up'] = -y; if (run) held.add('sprint'); }
    if (this.ctx === 'plane') axes['pitchDown|pitchUp'] = -y; // thumb up = climb, like ↑
    this.input.setSource('touch', held, axes);
  }

  /** @param {string} ctx @param {any} g the Game */
  update(ctx, g) {
    if (ctx !== this.ctx) {
      this.ctx = ctx;
      this.root.dataset.ctx = ctx;
      for (const b of this.buttons) b.el.hidden = !b.in.includes(/** @type {any} */ (ctx));
      for (const [id, f] of [...this.fingers]) if (ctx === 'menu' || f.el?.hidden) this.#up(id);
      this.#send();
    }
    if (ctx === 'menu' || this.input.mode !== 'touch') return;
    for (const b of this.buttons) {
      if (b.id === 'interact') b.el.classList.toggle('off', !g.hud.hasPrompt);
      else if (b.id === 'throw') b.el.classList.toggle('off', g.weapons.arsenal.current !== 'chair');
    }
  }
}
