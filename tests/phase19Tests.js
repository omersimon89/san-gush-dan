// @ts-check
// Controller, touch and app: pad → actions per context, dead zones, menu repeat, Sony's raw button order, injected input
// next to the keyboard, hint rewriting, and the web-app manifest with its icons.
import { PadReader, stick, normalizePad } from '../src/core/PadReader.js';
import { Input, BINDINGS } from '../src/core/Input.js';
import { PAD, PAD_BUTTONS as B, PAD_MAP, TOUCH_BUTTONS, TOUCH_TAPS } from '../src/data/controls.js';
import { hintText } from '../src/ui/controlHints.js';

const pad = (/** @type {Record<string, number>} */ on = {}, axes = [0, 0, 0, 0]) => ({
  mapping: 'standard', axes,
  buttons: Array.from({ length: 18 }, (_, i) => { const n = Object.keys(B).find((k) => B[k] === i); const v = n ? on[n] ?? 0 : 0; return { pressed: v > 0, value: v }; }),
});

/** @param {(name:string, fn:() => any) => void} test @param {(c:any, m:string) => void} assert */
export function phase19Tests(test, assert) {
  test('Controller: every mapped button and touch button is a real action', () => {
    const all = [...Object.values(PAD_MAP).flatMap((m) => Object.values(m)), ...TOUCH_BUTTONS.map((b) => b.action), ...Object.values(TOUCH_TAPS)];
    for (const a of all) assert(a in BINDINGS, `unknown action ${a}`);
    for (const m of Object.values(PAD_MAP)) for (const n of Object.keys(m)) assert(n in B, `unknown button ${n}`);
  });

  test('Controller: on foot, in a car and in a plane', () => {
    const r = new PadReader();
    let o = r.read(pad({ cross: 1, R2: 1 }, [0, -1, 0, 0]), 'foot', 1 / 60);
    assert(o.pressed.includes('jump') && o.held.has('fire') && o.axes['down|up'] > 0.99, 'foot: jump, fire, walk forward');
    o = r.read(pad({ cross: 1 }), 'foot', 1 / 60);
    assert(!o.pressed.includes('jump'), 'a held button is one press');
    o = r.read(pad({ R2: 0.6 }, [0.5, 0, 0, 0]), 'vehicle', 1 / 60);
    assert(Math.abs(o.axes['down|up'] - 0.6) < 1e-9 && o.axes['left|right'] > 0.3 && o.axes['left|right'] < 0.5, 'analog gas and steering');
    o = r.read(pad({ L2: 1 }), 'vehicle', 1 / 60);
    assert(o.axes['down|up'] === -1, 'L2 brakes');
    o = r.read(pad({ R2: 1 }, [0, 1, 0, 0]), 'plane', 1 / 60);
    assert(o.axes['throttleDown|throttleUp'] === 1 && o.axes['pitchDown|pitchUp'] > 0.99, 'plane: pull back climbs');
  });

  test('Controller: L3 toggles running until the stick is let go; dead zone; camera', () => {
    const r = new PadReader(), fwd = [0, -1, 0, 0];
    assert(r.read(pad({ L3: 1 }, fwd), 'foot', 0.016).held.has('sprint'), 'L3 runs');
    assert(r.read(pad({}, fwd), 'foot', 0.016).held.has('sprint'), 'keeps running');
    assert(!r.read(pad(), 'foot', 0.016).held.has('sprint') && !r.read(pad({}, fwd), 'foot', 0.016).held.has('sprint'), 'stops');
    assert(stick(0.1, 0.1).m === 0 && Math.abs(stick(1, 0).x - 1) < 1e-9 && stick(0.9, 0.9).m === 1, 'dead zone and full range');
    const idle = r.read(pad({}, [0.05, 0, -0.08, 0.05]), 'foot', 0.016);
    assert(!idle.active && idle.look.x === 0, 'a drifting stick is ignored');
    assert(Math.abs(r.read(pad({}, [0, 0, 1, 0]), 'foot', 1).look.x - PAD.lookX) < 1e-6, 'full stick = full camera speed');
  });

  test('Controller: menus move one line, then repeat; the closing button does not leak into the game', () => {
    const r = new PadReader();
    const hits = (n) => { let c = 0; for (let i = 0; i < n; i++) c += r.read(pad({ down: 1 }), 'menu', 1 / 60).pressed.length; return c; };
    assert(hits(10) === 1, 'one step at first');
    assert(hits(60) > 3, 'then repeats');
    r.read(pad(), 'menu', 0.016);
    assert(r.read(pad({ cross: 1 }), 'menu', 0.016).pressed[0] === 'menuOk', '✕ picks');
    assert(!r.read(pad({ cross: 1 }), 'foot', 0.016).pressed.includes('jump'), 'no jump after closing the menu');
  });

  test("Controller: Sony's raw order (browsers without a mapping)", () => {
    const raw = (/** @type {number[]} */ on, hat = 1.28, axes = {}) => ({
      id: 'Wireless Controller (Vendor: 054c Product: 0ce6)', mapping: '',
      axes: Object.assign([0, 0, 0, -1, -1, 0, 0, 0, 0, hat], axes), buttons: Array.from({ length: 14 }, (_, i) => ({ pressed: on.includes(i), value: on.includes(i) ? 1 : 0 })),
    });
    const r = (p, ctx = 'foot') => new PadReader().read(p, /** @type {any} */ (ctx), 0.016);
    assert(r(raw([1])).pressed[0] === 'jump' && r(raw([3])).pressed[0] === 'interact', '✕ and △');
    assert(r(raw([], -1)).pressed[0] === 'switchChar' && r(raw([], 1 / 7)).pressed[0] === 'shop' && r(raw([])).pressed.length === 0, 'D-pad hat');
    assert(r(raw([7], 1.28, { 4: 1 }), 'vehicle').axes['down|up'] === 1, 'R2');
    const std = pad(); assert(normalizePad(std) === std, 'standard pads pass through');
  });

  test('Input: a pad next to the keyboard, presses consumed once, keys win over the stick', () => {
    const I = new Input(document.createElement('div'));
    I.setSource('pad', new Set(['sprint']), { 'left|right': 0.4 });
    assert(I.isDown('sprint') && I.axis('left', 'right') === 0.4, 'held + analog');
    I.down.add('KeyA'); assert(I.axis('left', 'right') === -1, 'keyboard wins'); I.down.clear();
    I.press('jump'); assert(I.wasPressed('jump') && !I.wasPressed('handbrake'), 'only the action pressed');
    I.consume('jump'); assert(!I.wasPressed('jump'), 'consumed');
    I.press('map'); I.endStep(); assert(!I.wasPressed('map'), 'cleared after a step');
    I.setSource('pad', new Set()); assert(!I.isDown('sprint') && I.axis('left', 'right') === 0, 'released');
  });

  test('Hints name the right button per device', () => {
    const s = 'F — לעלות על מאזדה 3 (2008)';
    assert(hintText(s, 'keys') === s, 'keyboard unchanged');
    assert(hintText(s, 'pad') === '△ — לעלות על מאזדה 3 (2008)', 'pad');
    assert(hintText(s, 'touch') === 'לעלות על מאזדה 3 (2008)', 'touch: the prompt is the button');
    assert(hintText('לכו להגיד שלום (F).', 'pad') === 'לכו להגיד שלום (△).', 'in brackets');
    assert(!/ R /.test(hintText('הרכב מת. שוב. (R — להזמין גרר)', 'touch')), 'tow');
    assert(hintText('באגי RZR', 'pad') === 'באגי RZR', 'letters inside words stay');
  });

  test('App: the manifest is relative (works under /san-gush-dan/) and its pictures exist', async () => {
    const at = new URL('../manifest.webmanifest', import.meta.url), m = await (await fetch(at)).json();
    assert(m.start_url === './' && m.scope === './' && ['fullscreen', 'standalone'].includes(m.display), 'relative, app-like');
    assert(m.icons.some((i) => i.sizes === '192x192') && m.icons.some((i) => i.purpose === 'maskable'), 'icon sizes');
    for (const pic of [...m.icons, ...m.screenshots]) {
      const img = new Image(); img.src = new URL(pic.src, at).href; await img.decode();
      assert(`${img.naturalWidth}x${img.naturalHeight}` === pic.sizes, `${pic.src} is ${img.naturalWidth}x${img.naturalHeight}`);
    }
    assert((await fetch(new URL('../sw.js', import.meta.url))).ok, 'service worker');
  });
}
