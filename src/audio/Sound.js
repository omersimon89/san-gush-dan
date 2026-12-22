// @ts-check
/**
 * All sound is synthesized with the Web Audio API (no files): engine hum, e-bike whine, sirens, rain,
 * and one-shots (horn, crash, chair whoosh, thud, pickup, cash, chat pop, bark, mission jingles).
 * The audio context starts on the first key press or click (browsers require a gesture). N mutes.
 */
const CONFIG = {
  master: 0.5,
  engine: { base: 42, perMs: 3.2, gain: 0.07, bikeBase: 420, bikePerMs: 28, bikeGain: 0.025 },
  siren: { lo: 640, hi: 940, rate: 1.6, gain: 0.05, range: 90 },
  rain: 0.22,
  hearRange: 45,       // one-shots farther than this from the player are silent
};

export class Sound {
  /** @param {import('../core/EventBus.js').EventBus} bus */
  constructor(bus) {
    /** @type {AudioContext|null} */
    this.ctx = null;
    this.muted = false;
    this.listener = { x: 0, z: 0 };
    const start = () => this.#init();
    window.addEventListener('keydown', start, { once: true });
    for (const type of ['pointerdown', 'pointerup', 'click']) window.addEventListener(type, start); // phones: sound may only start on finger-up
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.ctx?.suspend(); else this.ctx?.resume(); });
    const at = (name, vol = 1) => (d) => this.play(name, vol, d?.x, d?.z);
    bus.on('vehicle:crash', (d) => this.play('crash', Math.min(1, (d?.impact ?? 8) / 20), d?.body?.x, d?.body?.z));
    bus.on('vehicle:hit', at('crash', 0.6));
    bus.on('combat:throw', at('throw'));
    bus.on('combat:hit', at('hit'));
    bus.on('pickup', () => this.play('pickup'));
    this.cashT = 0;
    bus.on('kombina:earn', ({ n }) => { const now = performance.now(); if (n >= 3 && now - this.cashT > 400) { this.cashT = now; this.play('cash', 0.6); } });
    bus.on('chop:bark', () => this.play('bark'));
    bus.on('horn', at('horn', 0.7));
    bus.on('mission:done', () => this.play('success'));
    bus.on('mission:failed', () => this.play('fail'));
    bus.on('busted', () => this.play('fail'));
    bus.on('ped:hit', at('hit'));
    bus.on('weapon:fire', (d) => this.play('w_' + d.id, 0.8, d.x, d.z));
    bus.on('weapon:boom', (d) => this.play(d.big ? 'boom' : 'pop', 1, d.x, d.z));
    bus.on('weapon:switch', () => this.play('click', 0.5));
    bus.on('hazard:opened', at('crash', 0.9));
    bus.on('boar:charge', at('grunt'));
    bus.on('boar:hit', at('grunt'));
  }

  #init() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume(); return; }
    const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : CONFIG.master; this.out.connect(c.destination);
    // Noise buffer, shared by rain and one-shots.
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    // Continuous voices.
    const voice = (type, freq, filter) => {
      const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = type; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = filter; g.gain.value = 0;
      o.connect(f).connect(g).connect(/** @type {GainNode} */ (this.out)); o.start();
      return { o, g, f };
    };
    this.engine = voice('sawtooth', 50, 400);
    this.bike = voice('sine', 400, 3000);
    this.siren = voice('square', 700, 1800);
    const rs = c.createBufferSource(); rs.buffer = buf; rs.loop = true;
    const rf = c.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 900;
    this.rainGain = c.createGain(); this.rainGain.gain.value = 0;
    rs.connect(rf).connect(this.rainGain).connect(this.out); rs.start();
  }

  /** @param {boolean} m */
  setMuted(m) {
    this.muted = m;
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(m ? 0 : CONFIG.master, this.ctx.currentTime, 0.05);
  }
  toggle() { this.setMuted(!this.muted); return this.muted; }

  /**
   * A one-shot. @param {string} name @param {number} [vol] @param {number} [x] @param {number} [z]
   */
  play(name, vol = 1, x, z) {
    const c = this.ctx;
    if (!c || this.muted) return;
    if (x !== undefined && z !== undefined) {
      const d = Math.hypot(x - this.listener.x, z - this.listener.z);
      if (d > CONFIG.hearRange) return;
      vol *= 1 - d / CONFIG.hearRange;
    }
    const t = c.currentTime, out = /** @type {GainNode} */ (this.out);
    const tone = (type, f0, f1, start, dur, gain) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t + start); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + start + dur);
      g.gain.setValueAtTime(0.0001, t + start); g.gain.exponentialRampToValueAtTime(gain * vol, t + start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + start + dur);
      o.connect(g).connect(out); o.start(t + start); o.stop(t + start + dur + 0.02);
    };
    const hiss = (filter, f0, f1, start, dur, gain) => {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = /** @type {AudioBuffer} */ (this.noise); f.type = filter; f.Q.value = 1.2;
      f.frequency.setValueAtTime(f0, t + start); f.frequency.exponentialRampToValueAtTime(f1, t + start + dur);
      g.gain.setValueAtTime(gain * vol, t + start); g.gain.exponentialRampToValueAtTime(0.0001, t + start + dur);
      s.connect(f).connect(g).connect(out); s.start(t + start, Math.random()); s.stop(t + start + dur + 0.02);
    };
    switch (name) {
      case 'horn': tone('square', 415, 410, 0, 0.32, 0.08); tone('square', 520, 515, 0, 0.32, 0.06); break;
      case 'crash': hiss('lowpass', 1800, 120, 0, 0.45, 0.5); tone('sine', 110, 40, 0, 0.3, 0.3); break;
      case 'throw': hiss('bandpass', 600, 2400, 0, 0.28, 0.25); break;
      case 'hit': tone('sine', 160, 50, 0, 0.18, 0.4); hiss('lowpass', 900, 200, 0, 0.12, 0.2); break;
      case 'pickup': [660, 880, 1320].forEach((f, i) => tone('triangle', f, f, i * 0.07, 0.12, 0.15)); break;
      case 'cash': tone('square', 1400, 1400, 0, 0.06, 0.05); tone('square', 2100, 2100, 0.07, 0.12, 0.05); break;
      case 'msg': tone('sine', 880, 1320, 0, 0.09, 0.12); break;
      case 'bark': for (const s of [0, 0.16]) { tone('square', 620, 280, s, 0.1, 0.07); hiss('bandpass', 1200, 600, s, 0.08, 0.15); } break;
      case 'success': [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, i * 0.11, 0.22, 0.16)); break;
      case 'fail': [392, 330, 262].forEach((f, i) => tone('sawtooth', f, f * 0.97, i * 0.16, 0.24, 0.08)); break;
      case 'splash': hiss('lowpass', 2500, 300, 0, 0.6, 0.35); break;
      case 'w_pistol': hiss('lowpass', 4000, 400, 0, 0.12, 0.5); tone('square', 220, 60, 0, 0.08, 0.2); break;
      case 'w_rifle': hiss('lowpass', 3200, 500, 0, 0.07, 0.35); tone('square', 180, 70, 0, 0.05, 0.12); break;
      case 'w_rpg': hiss('bandpass', 500, 2500, 0, 0.5, 0.4); tone('sawtooth', 90, 40, 0, 0.3, 0.2); break;
      case 'w_fists': case 'w_chair': hiss('bandpass', 900, 300, 0, 0.12, 0.25); break;
      case 'w_amba': hiss('lowpass', 700, 200, 0, 0.1, 0.25); tone('sine', 300, 120, 0, 0.08, 0.1); break;
      case 'w_shakshuka': tone('sine', 140, 90, 0, 0.15, 0.3); hiss('bandpass', 1500, 600, 0, 0.1, 0.12); break;
      case 'w_boxa': [0, 0.11, 0.22].forEach((s) => tone('sawtooth', 55, 45, s, 0.1, 0.45)); tone('sine', 70, 40, 0, 0.5, 0.45); break;
      case 'boom': hiss('lowpass', 1200, 60, 0, 1.1, 0.8); tone('sine', 70, 25, 0, 0.9, 0.6); break;
      case 'pop': hiss('lowpass', 1500, 150, 0, 0.45, 0.5); tone('sine', 120, 45, 0, 0.3, 0.35); break;
      case 'click': tone('square', 1800, 1700, 0, 0.03, 0.06); break;
      case 'grunt': tone('sawtooth', 130, 70, 0, 0.3, 0.2); hiss('lowpass', 600, 200, 0, 0.25, 0.15); break;
    }
  }

  /**
   * Continuous sounds, every frame.
   * @param {{x:number, z:number, vehicle:{id:string, speed:number}|null, siren:number, rain:number, paused:boolean}} s
   * siren: distance to the nearest police unit with lights on (Infinity = none)
   */
  update(s) {
    this.listener.x = s.x; this.listener.z = s.z;
    const c = this.ctx;
    if (!c || !this.engine || !this.bike || !this.siren || !this.rainGain) return;
    const t = c.currentTime, E = CONFIG.engine, S = CONFIG.siren, set = (p, v) => p.setTargetAtTime(v, t, 0.08);
    const v = s.paused ? null : s.vehicle, bike = v?.id === 'ebike', quiet = v?.id === 'kayak' || v?.id === 'cableCar';
    const sp = Math.abs(v?.speed ?? 0);
    set(this.engine.g.gain, v && !bike && !quiet ? E.gain * (0.55 + Math.min(1, sp / 25) * 0.45) : 0);
    set(this.engine.o.frequency, E.base + sp * E.perMs);
    set(this.engine.f.frequency, 300 + sp * 40);
    set(this.bike.g.gain, bike && sp > 0.5 ? E.bikeGain : 0);
    set(this.bike.o.frequency, E.bikeBase + sp * E.bikePerMs);
    const sg = s.paused || !isFinite(s.siren) ? 0 : S.gain * Math.max(0, 1 - s.siren / S.range);
    set(this.siren.g.gain, sg);
    this.siren.o.frequency.setValueAtTime(Math.floor(t * S.rate) % 2 ? S.hi : S.lo, t);
    set(this.rainGain.gain, s.paused ? 0 : s.rain * CONFIG.rain);
  }
}
