// @ts-check
import { YomKippur } from './events/YomKippur.js';
import { RainFlood } from './events/RainFlood.js';
import { PastryQueue } from './events/PastryQueue.js';
import { Weather } from '../render/Weather.js';
import { EVENTS } from '../data/events.js';
import { approach } from '../core/math.js';
import { HE, t } from '../ui/strings.he.js';

/**
 * Dynamic world events, one at a time: Viral Pastry Queue, Rain Flood, Yom Kippur Mode.
 * Starts them on a timer (or now, from the debug keys 7 / 8 / 9), ends them, blends the sky, tells the HUD.
 * Emits 'event:start' / 'event:end' { key }.
 */
export class WorldEvents {
  /** @param {any} game */
  constructor(game) {
    this.game = game;
    this.list = { yomKippur: new YomKippur(game), flood: new RainFlood(game), pastry: new PastryQueue(game) };
    this.weather = new Weather(game.renderer.scene, game.water, (x, z) => game.colliders.groundHeight(x, z, -Infinity), game.layout);
    /** @type {any} */
    this.active = null;
    this.t = 0;
    this.nextIn = EVENTS.firstDelay;
    this.orderI = 0;
    this.mood = { sunset: 0, rain: 0 };
    /** Kayaks left over after a flood, waiting for nobody to sit in them. */
    this.leftovers = false;
  }

  /** @param {'yomKippur'|'flood'|'pastry'} key */
  start(key) {
    if (this.active) this.end();
    const e = this.list[key];
    if (!e) return;
    this.active = e;
    this.t = 0;
    e.start();
    this.game.bus.emit('event:start', { key });
  }

  end() {
    const e = this.active;
    if (!e) return;
    e.end();
    if (e.key === 'flood') { this.game.water.setFlood(0); this.leftovers = true; }
    this.active = null;
    const [a, b] = EVENTS.gap;
    this.nextIn = a + Math.random() * (b - a);
    this.game.bus.emit('event:end', { key: e.key });
  }

  get duration() { return this.active ? EVENTS[this.active.key].duration : 0; }

  /** Hidden from the police by an event (blending into the queue)? Returns a heat-decay multiplier or 0. */
  hiding(target) {
    return this.active?.key === 'pastry' && this.active.hides(target) ? EVENTS.pastry.hideDecay : 0;
  }

  /** @param {{x:number, z:number}[]} out */
  obstacles(out) { if (this.active?.obstacles) this.active.obstacles(out); }

  /** @param {number} dt */
  update(dt) {
    const g = this.game, I = g.input;
    if (g.debug && I.wasPressed('debugEvent')) { // debug overlay on: Y starts the next event in the order
      this.debugI = ((this.debugI ?? -1) + 1) % EVENTS.order.length;
      const next = /** @type {any} */ (EVENTS.order[this.debugI]);
      this.start(next);
    }
    if (this.leftovers && !this.active) this.leftovers = !this.list.flood.cleanup();
    if (!this.active) {
      // Don't interrupt a chase: wait until the stars are gone.
      if ((this.nextIn -= dt) <= 0 && g.wanted.stars === 0) {
        const key = EVENTS.order[this.orderI++ % EVENTS.order.length];
        this.start(/** @type {any} */ (key));
      }
      return;
    }
    this.t += dt;
    this.active.update(dt, this.t, this.duration);
    if (this.t >= this.duration) this.end();
  }

  /** @param {number} dt */
  sync(dt) {
    const g = this.game;
    const want = this.active ? this.active.mood(this.t / this.duration) : { sunset: 0, rain: 0 };
    this.mood.sunset = approach(this.mood.sunset, want.sunset, dt * 0.25);
    this.mood.rain = approach(this.mood.rain, want.rain, dt * 0.4);
    // Petah Tikva's toxic sky and acid rain follow the zone's reveal (already eased, 0 outside).
    const toxic = g.censored?.reveal ?? 0;
    g.renderer.setMood(this.mood.sunset, this.mood.rain, toxic);
    this.weather.rain = this.mood.rain;
    this.weather.acid = toxic;
    this.weather.update(dt, g.renderer.camera.position);
    for (const e of Object.values(this.list)) e.sync(dt);
  }

  /** For the HUD: name, time left and the event's meter (or null). */
  view() {
    const e = this.active;
    if (!e) return null;
    const m = e.hudMeter();
    return { key: e.key, name: HE.events[e.key].name, left: t('events.remaining', { s: Math.ceil(this.duration - this.t) }), label: m.label, value: m.value };
  }
}
