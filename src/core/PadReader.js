// @ts-check
import { PAD, PAD_BUTTONS, PAD_MAP } from '../data/controls.js';
import { clamp } from './math.js';

/**
 * PURE: turns one gamepad snapshot into game actions (no navigator, no DOM; tested in /tests).
 * Presses are found per physical button, so a button that closed a menu doesn't also jump.
 *
 * @typedef {{id?:string, mapping?:string, axes:readonly number[], buttons:readonly {pressed:boolean, value:number}[]}} PadLike
 * @typedef {{held:Set<string>, pressed:string[], axes:Record<string, number>, look:{x:number, y:number}, active:boolean}} PadResult
 *   axes: keyed "neg|pos" like Input.axis(neg, pos); look: camera movement in mouse pixels
 */
export class PadReader {
  constructor() {
    /** @type {Set<string>} buttons down at the last read */ this.was = new Set();
    this.sprint = false;
    this.menuDir = 0;
    this.menuT = 0;
  }

  /** @param {PadLike} raw @param {import('../data/controls.js').ControlContext} ctx @param {number} dt @returns {PadResult} */
  read(raw, ctx, dt) {
    const pad = normalizePad(raw);
    const down = new Set(Object.keys(PAD_BUTTONS).filter((n) => isOn(pad.buttons[PAD_BUTTONS[n]])));
    const fresh = [...down].filter((n) => !this.was.has(n));
    this.was = down;
    const left = stick(pad.axes[0], pad.axes[1]), right = stick(pad.axes[2], pad.axes[3]);
    const out = /** @type {PadResult} */ ({ held: new Set(), pressed: [], axes: {}, look: { x: 0, y: 0 }, active: down.size > 0 || left.m > 0 || right.m > 0 });
    const map = PAD_MAP[ctx];

    if (ctx === 'menu') {
      this.sprint = false;
      for (const n of fresh) if (map[n] && n !== 'up' && n !== 'down') out.pressed.push(map[n]);
      const dir = down.has('up') || left.y < -PAD.menuStick ? -1 : down.has('down') || left.y > PAD.menuStick ? 1 : 0;
      this.menuT -= dt;
      if (dir && (dir !== this.menuDir || this.menuT <= 0)) {
        this.menuT = dir !== this.menuDir ? PAD.menuFirst : PAD.menuRepeat;
        out.pressed.push(dir < 0 ? 'menuUp' : 'menuDown');
      }
      this.menuDir = dir;
      return out;
    }
    this.menuDir = 0;

    for (const n of down) if (map[n]) out.held.add(map[n]);
    for (const n of fresh) if (map[n]) out.pressed.push(map[n]);
    const curve = Math.pow(right.m, PAD.lookCurve) / (right.m || 1);
    out.look = { x: right.x * curve * PAD.lookX * dt, y: right.y * curve * PAD.lookY * dt };
    out.axes['left|right'] = left.x;
    const drive = value(pad.buttons[PAD_BUTTONS.R2]) - value(pad.buttons[PAD_BUTTONS.L2]);
    if (ctx === 'foot') {
      out.axes['down|up'] = -left.y;
      if (fresh.includes('L3')) this.sprint = !this.sprint;
      if (left.m < PAD.sprintRelease) this.sprint = false;
      if (this.sprint) out.held.add('sprint');
    } else {
      this.sprint = false;
      if (ctx === 'vehicle') out.axes['down|up'] = drive;
      else { out.axes['throttleDown|throttleUp'] = drive; out.axes['pitchDown|pitchUp'] = left.y; } // pull back = climb
    }
    return out;
  }
}

const value = (b) => { const v = b ? b.value || (b.pressed ? 1 : 0) : 0; return v > PAD.trigger ? v : 0; };
/** Triggers report `pressed` from a hair's touch in some browsers: go by the value when there is one. */
const isOn = (b) => !!b && (b.value > 0 ? b.value > PAD.trigger : b.pressed);

/** Round dead zone, rescaled so movement starts from 0. m = magnitude 0..1. */
export function stick(x = 0, y = 0, dead = PAD.deadzone) {
  const m = Math.hypot(x, y);
  if (!(m > dead)) return { x: 0, y: 0, m: 0 };
  const k = clamp((m - dead) / (1 - dead), 0, 1);
  return { x: x / m * k, y: y / m * k, m: k };
}

/**
 * Browsers that don't know the pad (mapping "") hand over Sony's raw order: □ ✕ ○ △ first, right stick on axes 2 + 5,
 * triggers on 3 + 4, the D-pad as a hat on axis 9. Put those in the standard order; everything else passes through.
 * @param {PadLike} p @returns {PadLike}
 */
export function normalizePad(p) {
  if (p.mapping === 'standard' || !/054c|dualsense|dualshock|wireless controller/i.test(p.id ?? '') || p.axes.length < 6) return p;
  const b = p.buttons, off = { pressed: false, value: 0 }, on = { pressed: true, value: 1 };
  const trig = (axis, btn) => (btn?.pressed ? { pressed: true, value: clamp((axis + 1) / 2, 0.5, 1) } : off);
  // Hat: -1 = up, then clockwise in steps of 2/7; above 1 = centered.
  const h = p.axes[9], dir = !h || h > 1.01 || h < -1.01 ? -1 : Math.round((h + 1) * 3.5);
  const hat = (...dirs) => (dirs.includes(dir) ? on : off);
  return {
    mapping: 'standard', id: p.id,
    axes: [p.axes[0], p.axes[1], p.axes[2], p.axes[5]],
    buttons: [b[1], b[2], b[0], b[3], b[4], b[5], trig(p.axes[3], b[6]), trig(p.axes[4], b[7]), b[8], b[9], b[10], b[11],
      hat(7, 0, 1), hat(3, 4, 5), hat(5, 6, 7), hat(1, 2, 3), b[12], b[13]].map((x) => x ?? off),
  };
}
