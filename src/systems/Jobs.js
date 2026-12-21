// @ts-check
import { MissionRunner } from './MissionRunner.js';
import { MissionMarkers } from '../render/MissionMarkers.js';
import { JOBS, jobBoards } from '../data/economy.js';
import { HE, fill, pick } from '../ui/strings.he.js';

/**
 * Paid work from job boards (F): courier runs (pick up, deliver against the clock), taxi fares (in any car:
 * pick the passenger up, drive them), and falafel shifts (stand at the stall, F serves each customer in time).
 * A job is a small generated mission run by MissionRunner; it pays cash (plus a tip for time left).
 * Not during a story mission (and a story mission can't start during a job).
 */
const LOOK = { courier: { color: '#f4a261', icon: '📦' }, taxi: { color: '#ffd23f', icon: '🚕' }, shift: { color: '#e76f51', icon: '🧆' }, target: { color: '#8bd450', icon: '📍' } };
const CAR_SPECS = new Set(['mazda3', 'sedan', 'police', 'van', 'rzr']);

export class Jobs {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    this.boards = jobBoards(game.layout);
    /** Sidewalk pads (outside the interiors) to pick pickups and drop-offs from. */
    this.walks = game.layout.pads.filter((p) => p.surface === 'sidewalk' && p.maxX < 700 && (p.maxX - p.minX) * (p.maxZ - p.minZ) > 12);
    /** @type {MissionRunner|null} */ this.runner = null;
    /** @type {{kind:string, pay:number, dist:number, board:any}|null} */ this.job = null;
    this.markers = new MissionMarkers(game.renderer.scene);
    this.cd = 0;
    /** Shift: the customer at the counter (seconds left to serve) and when the next one comes. */
    this.customer = null; this.nextCustomer = 0;
    game.bus.on('player:down', ({ player }) => { if (player === game.crew.active) this.runner?.fail('down'); });
    game.bus.on('busted', () => this.runner?.fail('busted'));
  }

  get active() { return !!this.runner; }

  #pos() { const p = this.game.crew.active; return p.vehicle ? p.vehicle.body : p.body; }

  #nearBoard() {
    if (this.runner) return null;
    const b = this.#pos(), extra = this.game.crew.active.vehicle ? 3 : 0;
    return this.boards.find((j) => Math.hypot(j.x - b.x, j.z - b.z) < JOBS.boardRange + extra) ?? null;
  }

  /** At the stall with a customer waiting? */
  #canServe() {
    const r = this.runner, s = r?.step;
    if (!r || s?.type !== 'count' || !this.customer) return false;
    const b = this.#pos(), at = this.job?.board;
    return !this.game.crew.active.vehicle && Math.hypot(at.x - b.x, at.z - b.z) < JOBS.shift.radius;
  }

  prompt() {
    if (this.#canServe()) return fill(HE.jobs.serve, { order: this.customer.order });
    const j = this.#nearBoard();
    if (!j) return '';
    if (this.game.missions.active) return HE.jobs.busy;
    return fill(HE.jobs.prompt, { name: HE.jobs.titles[j.kind] });
  }

  tryUse() {
    const g = this.game;
    if (this.#canServe()) {
      this.runner?.notify('job:serve', null);
      g.hud.toast(pick(HE.jobs.served), 1400);
      this.customer = null;
      return true;
    }
    const j = this.#nearBoard();
    if (!j) return false;
    if (g.missions.active) { g.hud.toast(HE.jobs.busy); return true; }
    if (g.wanted.stars > 0) { g.hud.toast(HE.jobs.wanted); return true; }
    if (this.cd > 0) { g.hud.toast(HE.jobs.wait); return true; }
    this.#start(j);
    return true;
  }

  /** A random point on a sidewalk between min and max meters from (x, z). */
  #spot(x, z, min, max) {
    for (let k = 0; k < 60; k++) {
      const p = this.walks[Math.floor(Math.random() * this.walks.length)];
      const along = p.maxX - p.minX > p.maxZ - p.minZ;
      const px = along ? p.minX + Math.random() * (p.maxX - p.minX) : (p.minX + p.maxX) / 2;
      const pz = along ? (p.minZ + p.maxZ) / 2 : p.minZ + Math.random() * (p.maxZ - p.minZ);
      const d = Math.hypot(px - x, pz - z);
      if (d >= min && d <= max && !this.game.colliders.resolveCircle(px, pz, 0.6, p.y).hit) return { x: px, z: pz };
    }
    return null;
  }

  #start(board) {
    const g = this.game, C = JOBS[board.kind];
    let steps, places = {}, dist = 0;
    if (board.kind === 'shift') {
      places = { stall: { x: board.x, z: board.z } };
      steps = [{ type: 'goto', at: 'stall', r: C.radius, foot: true }, { type: 'count', event: 'job:serve', n: C.serves, time: C.time }];
      this.nextCustomer = 1.5;
    } else {
      const a = board.kind === 'taxi' ? this.#spot(board.x, board.z, 20, C.pickupMax) : this.#spot(board.x, board.z, 30, 160);
      const b = a && this.#spot(a.x, a.z, C.minTrip, C.maxTrip);
      if (!a || !b) { g.hud.toast(HE.jobs.none); return; }
      places = { pick: a, drop: b };
      dist = Math.hypot(b.x - a.x, b.z - a.z);
      const time = Math.round(Math.max(C.minTime, dist * C.secondsPerMeter) + (board.kind === 'taxi' ? 10 : 0));
      steps = board.kind === 'taxi'
        ? [{ type: 'goto', at: 'pick', r: C.radius, car: true }, { type: 'wait', at: 'pick', r: C.radius, seconds: 1.5, car: true },
          { type: 'goto', at: 'drop', r: C.radius, car: true, time }]
        : [{ type: 'goto', at: 'pick', r: C.radius, item: 'bag' }, { type: 'goto', at: 'drop', r: C.radius, time, item: 'bag' }];
    }
    const pay = board.kind === 'shift' ? C.perServe * C.serves : Math.round(C.base + C.perMeter * dist);
    this.runner = new MissionRunner({ id: `job:${board.kind}`, steps }, places);
    this.job = { kind: board.kind, pay, dist, board };
    g.hud.banner(HE.jobs.titles[board.kind], fill(HE.jobs.offer, { n: pay }), 2600);
  }

  /** @param {number} dt */
  update(dt) {
    const g = this.game, r = this.runner;
    this.cd -= dt;
    if (!r) return;
    const p = g.crew.active, v = p.vehicle, b = this.#pos();
    r.update(dt, { x: b.x, z: b.z, onFoot: !v, vehicle: v ? v.spec.id : null, stars: g.wanted.stars, keepHealth: null, car: !!v && CAR_SPECS.has(v.spec.id) });
    if (r.step?.type === 'count') this.#customers(dt);
    if (r.state === 'done') this.#finish(true);
    else if (r.state === 'failed') this.#finish(false);
  }

  /** Shift work: customers come to the counter one at a time and leave if nobody serves them. */
  #customers(dt) {
    const C = JOBS.shift, hud = this.game.hud;
    if (this.customer) {
      if ((this.customer.t -= dt) <= 0) { this.customer = null; hud.toast(pick(HE.jobs.leftAngry), 1600); }
      return;
    }
    if ((this.nextCustomer -= dt) > 0) return;
    this.customer = { t: C.window, order: pick(HE.jobs.orders) };
    this.nextCustomer = C.every[0] + Math.random() * (C.every[1] - C.every[0]);
    hud.toast(fill(HE.jobs.order, { order: this.customer.order }), 1800);
  }

  #finish(ok) {
    const g = this.game, r = /** @type {MissionRunner} */ (this.runner), job = /** @type {any} */ (this.job);
    this.runner = null; this.job = null; this.customer = null; this.cd = JOBS.cooldown;
    if (!ok) { g.hud.banner(HE.jobs.failed, HE.jobs.fail[r.failReason ?? 'time'] ?? '', 2600); return; }
    const C = JOBS[job.kind], tip = C.tip && r.timer ? Math.round(r.timer * C.tip) : 0;
    g.wallet.earn(job.pay + tip, 'job');
    g.kombina.earn(1, 'job');
    g.hud.banner(HE.jobs.done, fill(tip ? HE.jobs.paidTip : HE.jobs.paid, { n: job.pay, t: tip }), 3000);
    g.bus.emit('job:done', { kind: job.kind });
    g.bus.emit('save:now');
  }

  sync(dt) {
    const col = this.game.colliders;
    this.markers.begin(dt);
    if (!this.runner) {
      for (const j of this.boards) this.markers.add(j.x, col.groundHeight(j.x, j.z), j.z, { ...LOOK[j.kind], r: 1.4 });
    } else {
      const tg = this.runner.target();
      if (tg) this.markers.add(tg.x, col.groundHeight(tg.x, tg.z), tg.z, { color: LOOK.target.color, icon: this.job?.kind === 'taxi' ? '🧍' : LOOK.target.icon, r: 3 });
      else if (this.job?.kind === 'shift') { const s = this.job.board; this.markers.add(s.x, col.groundHeight(s.x, s.z), s.z, { ...LOOK.shift, r: 1.6 }); }
    }
    this.markers.end();
  }

  /** Mini-map icons: the boards, or the current target. */
  mapIcons() {
    if (this.runner) { const tg = this.runner.target(); return tg ? [{ ...tg, icon: '📍', target: true }] : []; }
    return this.boards.map((j) => ({ x: j.x, z: j.z, icon: LOOK[j.kind].icon, target: false }));
  }

  /** The HUD objective while working. */
  view() {
    const r = this.runner, job = this.job;
    if (!r || !job) return null;
    const s = r.step, tg = r.target(), b = this.#pos(), bits = [];
    let text = HE.jobs.obj[job.kind][r.i] ?? '';
    if (s.car && !(this.game.crew.active.vehicle && CAR_SPECS.has(this.game.crew.active.vehicle.spec.id))) text += ` (${HE.jobs.needCar})`;
    if (tg) bits.push(fill(HE.jobs.dist, { m: Math.round(Math.hypot(tg.x - b.x, tg.z - b.z)) }));
    if (s.type === 'count') bits.push(fill(HE.jobs.count, { n: r.countN, of: s.n }));
    if (r.timer !== null) bits.push(fill(HE.jobs.timer, { s: Math.ceil(r.timer) }));
    bits.push(fill(HE.jobs.payLine, { n: job.pay }));
    return { title: HE.jobs.titles[job.kind], text, extra: bits.join(' · '), urgent: r.timer !== null && r.timer < 10 };
  }
}
