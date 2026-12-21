// @ts-check
import { MissionRunner } from './MissionRunner.js';
import { MissionMarkers } from '../render/MissionMarkers.js';
import { Dialogue } from '../ui/Dialogue.js';
import { MISSIONS, missionPlaces } from '../data/missions.js';
import { MONEY } from '../data/economy.js';
import { MISSIONS_HE, MISSION_UI, SPEAKERS } from '../ui/strings.missions.he.js';

/**
 * The story: start markers around the map, one active mission at a time, objectives on the HUD,
 * dialogue in the phone chat. Emits 'mission:start' / 'mission:done' / 'mission:failed' { id }.
 */
const CONFIG = { startRange: 2.6, bannerMs: 3200 };
const LOOK = {
  avi: { color: '#ffb703', icon: '🦈' }, daniel: { color: '#2a9d8f', icon: '🛵' }, hezi: { color: '#e63946', icon: '✈️' },
  ni: { color: '#1d70b8', icon: '✉️' }, target: { color: '#8bd450', icon: '📍' },
};
const ITEMS = { folder: '📁', bag: '🛍️', form: '📄' };
const fill = (s, p) => s.replace(/\{(\w+)\}/g, (_, k) => String(p[k] ?? ''));

export class Missions {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    this.places = missionPlaces(game.layout);
    /** @type {Set<string>} */
    this.done = new Set();
    /** @type {MissionRunner|null} */
    this.runner = null;
    this.markers = new MissionMarkers(game.renderer.scene);
    this.dialogue = new Dialogue(game.hud.el.chat);
    const bus = game.bus;
    bus.on('combat:hit', (d) => this.runner?.notify('combat:hit', d));
    bus.on('player:down', ({ player }) => { if (player === game.crew.active) this.#fail('down'); });
    bus.on('busted', () => this.#fail('busted'));
  }

  get active() { return this.runner?.mission ?? null; }

  /** Missions you could start now. */
  available() {
    return MISSIONS.filter((m) => !this.done.has(m.id) && m.after.every((id) => this.done.has(id)));
  }

  /** The available mission whose marker you're standing on. */
  #nearby() {
    if (this.runner) return null;
    const p = this.game.crew.active, b = p.vehicle ? p.vehicle.body : p.body;
    return this.available().find((m) => { const s = this.places[m.at]; return Math.hypot(s.x - b.x, s.z - b.z) < CONFIG.startRange + (p.vehicle ? 2 : 0); }) ?? null;
  }

  /** HUD prompt while standing on a start marker. */
  prompt() {
    const m = this.#nearby();
    if (!m) return '';
    const p = this.game.crew.active;
    if (m.who !== 'any' && m.who !== p.id) return fill(MISSION_UI.wrongChar, { name: SPEAKERS[m.who].name });
    if (this.game.wanted.stars > 0) return MISSION_UI.notWanted;
    return fill(MISSION_UI.start, { title: MISSIONS_HE[m.id].title });
  }

  /** F on a marker. @returns {boolean} whether F was used */
  tryStart() {
    const m = this.#nearby(), g = this.game;
    if (!m || (m.who !== 'any' && m.who !== g.crew.active.id) || g.wanted.stars > 0 || g.jobs?.active) return false;
    this.runner = new MissionRunner(m, this.places);
    g.hud.banner(MISSIONS_HE[m.id].title, '', CONFIG.bannerMs);
    g.bus.emit('mission:start', { id: m.id });
    return true;
  }

  #fail(reason) {
    const r = this.runner;
    if (!r || r.state !== 'running') return;
    r.fail(reason);
  }

  /** @param {number} dt */
  update(dt) {
    const g = this.game, r = this.runner;
    if (g.input.wasPressed('skip')) this.dialogue.skip();
    if (!r) return;
    const p = g.crew.active, v = p.vehicle, b = v ? v.body : p.body;
    const keep = r.mission.keep;
    const kv = keep ? g.vehicles.find((x) => x.spec.id === keep.vehicle && x.owner) : null;
    r.update(dt, {
      x: b.x, z: b.z, onFoot: !v, vehicle: v ? v.spec.id : null, stars: g.wanted.stars,
      keepHealth: kv ? kv.body.health / kv.spec.maxHealth : null,
    });
    for (const a of r.takeActions()) {
      if (a.type === 'talk') {
        g.hud.setHelp(false); // the help card sits where the chat goes
        this.dialogue.play(MISSIONS_HE[r.mission.id].talk[a.lines], () => r.talkFinished());
      }
      else if (a.type === 'wanted') g.wanted.raiseTo(a.stars);
      else if (a.type === 'event' && g.events.active?.key !== a.start) g.events.start(a.start);
    }
    if (r.state === 'done') this.#complete(r.mission);
    else if (r.state === 'failed') {
      this.dialogue.stop();
      g.hud.banner(MISSION_UI.failed, MISSION_UI.fail[r.failReason ?? 'abandoned'], CONFIG.bannerMs);
      g.bus.emit('mission:failed', { id: r.mission.id });
      this.runner = null;
    }
  }

  #complete(m) {
    const g = this.game;
    this.runner = null;
    this.done.add(m.id);
    g.kombina.earn(m.reward);
    const cash = m.reward * MONEY.missionPerKombina;
    g.wallet.earn(cash, 'mission');
    g.hud.banner(MISSION_UI.complete, fill(MISSION_UI.completeSub, { n: m.reward, m: cash }), CONFIG.bannerMs);
    g.bus.emit('mission:done', { id: m.id });
    if (m.finale) setTimeout(() => g.hud.banner(MISSION_UI.storyDone, MISSION_UI.storyDoneSub, 6000), CONFIG.bannerMs + 400);
  }

  /** Dialogue timing, markers. @param {number} dt real frame time */
  sync(dt) {
    const col = this.game.colliders;
    this.dialogue.update(dt);
    this.markers.begin(dt);
    if (!this.runner) {
      for (const m of this.available()) {
        const s = this.places[m.at], look = m.ni ? LOOK.ni : LOOK[m.who];
        this.markers.add(s.x, col.groundHeight(s.x, s.z), s.z, { ...look, r: CONFIG.startRange * 0.6 });
      }
    } else {
      const tg = this.runner.target(), step = this.runner.step;
      if (tg) this.markers.add(tg.x, col.groundHeight(tg.x, tg.z), tg.z, { color: LOOK.target.color, icon: ITEMS[step.item] ?? LOOK.target.icon, r: Math.min(step.r ?? 3, 5) });
    }
    this.markers.end();
  }

  /** Mission markers for the mini-map: {x, z, icon}. */
  mapIcons() {
    if (this.runner) { const tg = this.runner.target(); return tg ? [{ ...tg, icon: ITEMS[this.runner.step.item] ?? '📍', target: true }] : []; }
    return this.available().map((m) => ({ ...this.places[m.at], icon: m.ni ? LOOK.ni.icon : LOOK[m.who].icon, target: false }));
  }

  /** For the HUD objective panel. */
  view() {
    const r = this.runner;
    if (!r) return null;
    const he = MISSIONS_HE[r.mission.id], s = r.step;
    let text = he.obj[r.i] ?? '';
    if (!text) return { title: he.title, text: '', extra: '' };
    const g = this.game, p = g.crew.active, b = p.vehicle ? p.vehicle.body : p.body, tg = r.target();
    const bits = [];
    if (s.vehicle && (p.vehicle?.spec.id !== s.vehicle)) text += ` (${MISSION_UI.needVehicle[s.vehicle] ?? ''})`;
    if (tg) bits.push(fill(MISSION_UI.dist, { m: Math.round(Math.hypot(tg.x - b.x, tg.z - b.z)) }));
    if (s.type === 'wait') bits.push(fill(MISSION_UI.wait, { s: Math.ceil(s.seconds - r.waitT) }));
    if (s.type === 'count') bits.push(fill(MISSION_UI.count, { n: r.countN, of: s.n }));
    if (r.timer !== null) bits.push(fill(MISSION_UI.timer, { s: Math.ceil(r.timer) }));
    return { title: he.title, text, extra: bits.join(' · '), urgent: r.timer !== null && r.timer < 15 };
  }

  /** For saving. */
  save() { return { done: [...this.done] }; }
  /** @param {{done?:string[]}} s */
  load(s) { this.done = new Set((s.done ?? []).filter((id) => MISSIONS.some((m) => m.id === id))); }
}
