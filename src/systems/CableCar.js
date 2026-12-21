// @ts-check
import { Shuttle } from './cableShuttle.js';
import { trackPoint, trackLengths } from '../world/layout/cableCar.js';
import { buildCableCarModels, buildCabin } from '../world/cableCarModels.js';
import { keepPrev, lerp } from '../core/math.js';
import { HE, fill, pick } from '../ui/strings.he.js';

/**
 * The Hermon cable car at run time: two cabins shuttling between the station by the ski lodge and the summit station
 * (layout/cableCar.js, systems/cableShuttle.js). F at a station door boards the cabin waiting there (on foot, not while
 * wanted) and sends both cabins off; the rider is the cabin's `driver`, like a vehicle (so the crew code carries them and
 * the chase camera follows), hidden inside. On arrival they step out onto the deck at the top (or the plaza below).
 * F mid-air does nothing but a toast. With nobody near either station the cabins also cross on their own, as scenery.
 */
const CONFIG = { holdNear: 25, floorLift: 0.15 };

export class CableCar {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    const C = (this.C = game.layout.cableCar);
    if (!C) return;
    buildCableCarModels(game.renderer.scene, game.layout, (x, z) => game.colliders.groundHeight(x, z));
    this.shuttle = new Shuttle(trackLengths(C.tracks[0]).at(-1));
    this._p = { x: 0, y: 0, z: 0, angle: 0 };
    this.cabins = [0, 1].map((i) => {
      const root = buildCabin(C.hang, C.cabin);
      game.renderer.scene.add(root);
      return {
        cable: true, index: i, role: 'cable', reach: 0, driver: null, view: {}, root,
        spec: { id: 'cableCar', riderVisible: false, maxHealth: 100, width: C.cabin.w, length: C.cabin.d },
        body: { x: 0, y: 0, z: 0, angle: 0, vx: 0, vz: 0, forwardSpeed: 0, lateralSpeed: 0, yawRate: 0, health: 100, alive: true, speed: 0, circles: () => [] },
        respawn: () => {},
      };
    });
    this.#place(1);
    for (const c of this.cabins) keepPrev(c.body);
  }

  /** The station whose door the active player stands at ('lower' | 'upper'), or null. */
  #stationNear() {
    const C = this.C, b = this.game.crew.active.body;
    for (const at of /** @type {const} */ (['lower', 'upper'])) {
      const s = C.board[at];
      if (Math.hypot(b.x - s.x, b.z - s.z) < C.reach) return at;
    }
    return null;
  }

  /** F: on board (nothing but a toast) or at a station door. Returns true when it handled F. */
  interact() {
    if (!this.C) return false;
    const g = this.game, p = g.crew.active, hud = g.hud, H = HE.cableCar;
    if (p.vehicle?.cable) { hud.toast(pick(H.noExit)); return true; }
    const at = this.#stationNear();
    if (!at) return false;
    if (p.vehicle) { hud.toast(H.inVehicle); return true; }
    if (g.wanted.stars > 0) { hud.toast(H.wanted); return true; }
    const c = this.shuttle.cabinAt(at);
    if (c < 0) { hud.toast(fill(H.promptWait, { n: Math.ceil(this.shuttle.eta()) })); return true; }
    g.crew.getOn(p, this.cabins[c]);
    this.shuttle.depart();
    hud.toast(pick(at === 'lower' ? H.boardUp : H.boardDown), 4500);
    return true;
  }

  /** The HUD prompt ('' when none). */
  prompt() {
    if (!this.C) return '';
    const p = this.game.crew.active, H = HE.cableCar;
    if (p.vehicle?.cable) return fill(H.promptRide, { h: Math.round(p.vehicle.body.y), n: Math.ceil(this.shuttle.eta()) });
    if (p.vehicle || p.down) return '';
    const at = this.#stationNear();
    if (!at) return '';
    if (this.shuttle.cabinAt(at) < 0) return fill(H.promptWait, { n: Math.ceil(this.shuttle.eta()) });
    return at === 'lower' ? H.promptUp : H.promptDown;
  }

  /** @param {number} dt */
  update(dt) {
    if (!this.C) return;
    const g = this.game, S = this.shuttle;
    // Someone at a station (or riding) and the cabins resting: hold them there, so nobody waits for a scenery run.
    const riding = this.cabins.some((c) => c.driver);
    if (S.state === 'rest' && !riding && this.#anyoneNear()) S.t = 0;
    S.step(dt);
    for (const c of this.cabins) keepPrev(c.body);
    this.#place(1);
    if (!S.arrived) return;
    for (const c of this.cabins) {
      const p = c.driver;
      if (!p) continue;
      const top = S.posOf(c.index) > 0.5, spot = this.C.board[top ? 'upper' : 'lower'];
      p.vehicle = null;
      c.driver = null;
      p.body.place(spot.x, spot.z, top ? 0 : Math.PI); // facing the view at the top, the lodge below
      p.body.y = g.colliders.groundHeight(spot.x, spot.z);
      if (p === g.crew.active) {
        g.hud.toast(top ? HE.cableCar.arriveTop : HE.cableCar.arriveBottom, 6000);
        if (top) g.kombina.earn(1, 'summit');
      }
    }
  }

  /** Any crew member within `holdNear` of a station (on foot). */
  #anyoneNear() {
    const C = this.C;
    return this.game.crew.players.some((p) => !p.vehicle && Object.values(C.board).some((s) => Math.hypot(p.body.x - s.x, p.body.z - s.z) < CONFIG.holdNear));
  }

  /** Put both cabins (bodies and models) on their tracks, `t` of the way from the last step to this one. */
  #place(t) {
    const C = this.C, S = this.shuttle, u = lerp(S.prevU, S.u, t), p = this._p;
    for (const c of this.cabins) {
      trackPoint(C.tracks[c.index], S.posOf(c.index, u), p);
      const up = S.state === 'move' && S.posOf(c.index, S.from) < 0.5; // this cabin is climbing
      c.root.position.set(p.x, p.y, p.z);
      c.root.rotation.y = -p.angle;
      if (t !== 1) continue; // drawing only: the bodies move once per logic step
      const b = c.body;
      b.vx = (p.x - b.x) * 60; b.vz = (p.z - b.z) * 60; // per logic step (1/60 s)
      b.x = p.x; b.z = p.z; b.y = p.y - C.hang - C.cabin.h + CONFIG.floorLift;
      b.angle = up || S.state === 'rest' ? p.angle : p.angle + Math.PI;
      b.forwardSpeed = b.speed = S.speed();
    }
  }

  /** @param {number} dt @param {number} t render interpolation */
  sync(dt, t) { if (this.C) this.#place(t); }
}
