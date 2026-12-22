// @ts-check
import { HE } from './strings.he.js';
import { hintText } from './controlHints.js';

/**
 * HTML/CSS overlay on top of the WebGL canvas (RTL Hebrew).
 * update() is called every frame but only touches the DOM when a value changes.
 */
export class Hud {
  /** @param {HTMLElement} root */
  constructor(root) {
    this.root = root;
    /** @type {'keys'|'pad'|'touch'} the device whose buttons the hints name */ this.mode = 'keys';
    this.hasPrompt = false;
    const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (root.querySelector('#' + id));
    this.el = {
      portrait: $('portrait'), name: $('char-name'), tagline: $('char-tagline'), health: $('health-fill'),
      wanted: $('wanted'), location: $('location'), speedo: $('speedo'), kmh: $('kmh-value'), carHealth: $('car-health-fill'),
      prompt: $('prompt'), kombinaFill: $('kombina-fill'), kombinaTier: $('kombina-tier'),
      toasts: $('toasts'), help: $('help'), pause: $('pause'), debug: $('debug'), loading: $('loading'),
      crew: $('crew'), typing: $('typing'), vignette: $('vignette'), kombinaPoints: $('kombina-points'), kombinaPop: $('kombina-pop'),
      ability: $('ability'), abilityName: $('ability-name'), abilityFill: $('ability-fill'), abilityExtra: $('ability-extra'),
      banner: $('banner'), bannerTitle: $('banner-title'), bannerSub: $('banner-sub'), shop: $('shop'),
      event: $('event'), evName: $('ev-name'), evLeft: $('ev-left'), evLabel: $('ev-label'), evFill: $('ev-fill'), minimap: $('minimap'),
      chat: $('chat'), objective: $('objective'), objTitle: $('obj-title'), objText: $('obj-text'), objExtra: $('obj-extra'),
    };
    this.bannerTimer = 0;
    /** @type {{root:HTMLElement, fill:HTMLElement}[]} */
    this.crewEls = [];
    this.flashUntil = 0;
    this.vignetteBase = '';
    $('kmh-label').textContent = HE.hud.kmh;
    $('kombina-label').textContent = HE.hud.kombina;
    $('help-title').textContent = HE.help.title;
    $('pause-title').textContent = HE.hud.paused;
    $('pause-hint').textContent = HE.hud.pausedHint;
    this.#fillHelp();
    this.el.wanted.replaceChildren(...Array.from({ length: 5 }, () => {
      const s = document.createElement('span'); s.className = 'star'; s.textContent = '★'; return s;
    }));
    /** @type {Map<string, unknown>} */ this.cache = new Map();
    this.helpTimer = 0;
  }

  /** Name the right buttons and pick the layout. @param {'keys'|'pad'|'touch'} mode @param {boolean} compact small panels (phones) */
  setControls(mode, compact) {
    this.mode = mode;
    this.root.dataset.mode = mode;
    this.root.classList.toggle('compact', compact);
    this.cache.delete('prompt');
    /** @type {HTMLElement} */ (this.root.querySelector('.ability-key')).textContent = hintText('E — ', mode).split(' ')[0];
    /** @type {HTMLElement} */ (document.getElementById('pause-hint')).textContent = mode === 'keys' ? HE.hud.pausedHint : HE.controls.menuHint[mode].split(' · ').slice(0, mode === 'pad' ? 3 : 0).join(' · ');
    this.#fillHelp();
  }

  #fillHelp() {
    const list = /** @type {HTMLElement} */ (document.getElementById('help-list')), hint = /** @type {HTMLElement} */ (document.getElementById('help-hint'));
    list.replaceChildren(...(this.mode === 'keys' ? HE.help.controls : HE.controls.help[this.mode]).flatMap(([key, desc]) => {
      const dt = document.createElement('dt'); dt.textContent = key;
      const dd = document.createElement('dd'); dd.textContent = desc;
      return [dt, dd];
    }));
    hint.textContent = this.mode === 'keys' ? `${HE.help.hint} · ${HE.hud.mouseHint}` : HE.controls.helpHint[this.mode];
  }

  /** @param {string} key @param {unknown} value @param {(v: any) => void} apply */
  #set(key, value, apply) {
    if (this.cache.get(key) === value) return;
    this.cache.set(key, value);
    apply(value);
  }

  /** @param {string | null} text */
  setLoading(text) {
    this.el.loading.hidden = !text;
    if (text) this.el.loading.textContent = text;
    else this.helpTimer = window.setTimeout(() => this.setHelp(false), 15000); // counted from when you can see it
  }

  /** @param {string} text */
  fatal(text) {
    this.el.loading.hidden = false;
    this.el.loading.classList.add('error');
    this.el.loading.textContent = text;
  }

  /** @param {any} vm view model built by Game */
  update(vm) {
    const e = this.el;
    this.#set('name', vm.characterName, (v) => (e.name.textContent = v));
    this.#set('tagline', vm.tagline, (v) => (e.tagline.textContent = v));
    this.#set('portrait', vm.portrait, (v) => (e.portrait.textContent = v));
    this.#set('health', Math.round(vm.health * 100), (v) => (e.health.style.width = v + '%'));
    this.#set('location', vm.location, (v) => (e.location.textContent = v));
    this.#set('censored', vm.censored, (v) => { e.location.classList.toggle('censored', !!v); e.location.dataset.stamp = HE.world.classified; });
    this.#set('prompt', vm.prompt, (v) => { e.prompt.textContent = hintText(v, this.mode).replace(/<\/?bdi>/g, ''); e.prompt.hidden = !v; this.hasPrompt = !!v; });
    this.#set('speedoOn', !!vm.vehicle, (v) => (e.speedo.hidden = !v));
    if (vm.vehicle) {
      this.#set('kmh', vm.vehicle.kmh, (v) => (e.kmh.textContent = String(v)));
      this.#set('carHealth', Math.round(vm.vehicle.health * 100), (v) => {
        e.carHealth.style.width = v + '%';
        e.carHealth.classList.toggle('low', v < 35);
      });
    }
    // Flying: altitude, throttle and a stall warning under the speedometer.
    const f = vm.flight, P = HE.planes.hud;
    this.#set('flight', f ? `${P.alt} ${f.alt} ${P.m} · ${P.throttle} ${f.throttle}%${f.stall ? ` · ${P.stall}` : ''}` : '', (v) => {
      const el = /** @type {HTMLElement} */ (this.flightEl ??= document.getElementById('flight'));
      el.textContent = v; el.hidden = !v; el.classList.toggle('stall', !!f?.stall);
    });
    this.#set('wanted', vm.wanted, (v) => [...e.wanted.children].forEach((s, i) => s.classList.toggle('on', i < v)));
    this.#set('searching', vm.searching, (v) => e.wanted.classList.toggle('searching', v));
    this.#set('alarm', vm.alarm, (v) => e.prompt.classList.toggle('alarm', v));
    this.#set('kombina', Math.round(vm.kombina * 100), (v) => (e.kombinaFill.style.width = v + '%'));
    this.#set('tier', vm.kombinaTier, (v) => (e.kombinaTier.textContent = v));
    this.#set('kombinaPoints', vm.kombinaPoints, (v) => (e.kombinaPoints.textContent = String(v)));
    this.#set('money', vm.money, (v) => { (this.moneyEl ??= /** @type {HTMLElement} */ (document.getElementById('money-value'))).textContent = v.toLocaleString('en-US'); });
    this.#set('debug', vm.debug, (v) => { e.debug.hidden = !v; e.debug.textContent = v; });
    this.#set('typing', vm.typing, (v) => { e.typing.hidden = !v; e.typing.textContent = v; });
    this.#updateCrew(vm.crew);
    const ob = vm.objective;
    this.#set('objOn', !!(ob && ob.text), (v) => (e.objective.hidden = !v));
    if (ob && ob.text) {
      this.#set('objTitle', ob.title, (v) => (e.objTitle.textContent = v));
      this.#set('objText', ob.text, (v) => (e.objText.textContent = hintText(v, this.mode)));
      this.#set('objExtra', ob.extra, (v) => (e.objExtra.textContent = v));
      this.#set('objUrgent', !!ob.urgent, (v) => e.objective.classList.toggle('urgent', v));
    }
    const ev = vm.event;
    this.#set('eventOn', ev ? ev.key : '', (v) => { e.event.hidden = !v; e.event.className = 'event-panel ' + v; });
    if (ev) {
      this.#set('evName', ev.name, (v) => (e.evName.textContent = v));
      this.#set('evLeft', ev.left, (v) => (e.evLeft.textContent = v));
      this.#set('evLabel', ev.label, (v) => (e.evLabel.textContent = v));
      this.#set('evFill', Math.round(ev.value * 100), (v) => (e.evFill.style.width = v + '%'));
    }
    const a = vm.ability;
    this.#set('abilityName', a.name, (v) => (e.abilityName.textContent = v));
    this.#set('abilityFill', Math.round(a.fill * 100), (v) => (e.abilityFill.style.width = v + '%'));
    this.#set('abilityExtra', a.extra, (v) => (e.abilityExtra.textContent = v));
    this.#set('abilityState', `${a.ready}|${a.active}`, () => {
      e.ability.classList.toggle('ready', a.ready);
      e.ability.classList.toggle('active', a.active);
    });
    this.vignetteBase = vm.vignette;
    const vig = performance.now() < this.flashUntil ? 'hurt' : vm.vignette;
    this.#set('vignette', vig, (v) => (e.vignette.className = 'vignette ' + v));
  }

  /** @param {{id:string, portrait:string, health:number, active:boolean, down:boolean}[]} crew */
  #updateCrew(crew) {
    if (this.crewEls.length !== crew.length) {
      this.crewEls = crew.map((m) => {
        const root = document.createElement('div'); root.className = 'member';
        const face = document.createElement('div'); face.className = 'face'; face.textContent = m.portrait;
        const bar = document.createElement('div'); bar.className = 'bar';
        const fill = document.createElement('div'); fill.className = 'fill';
        bar.append(fill); root.append(face, bar);
        return { root, fill };
      });
      this.el.crew.replaceChildren(...this.crewEls.map((c) => c.root));
    }
    crew.forEach((m, i) => {
      const el = this.crewEls[i];
      this.#set('crew' + i, `${m.active}|${m.down}|${Math.round(m.health * 100)}`, () => {
        el.root.classList.toggle('active', m.active);
        el.root.classList.toggle('down', m.down);
        el.fill.style.width = Math.round(m.health * 100) + '%';
      });
    });
  }

  /** Big center message (BUSTED). @param {string} title @param {string} sub @param {number} ms */
  banner(title, sub, ms) {
    const e = this.el;
    e.bannerTitle.textContent = title;
    e.bannerSub.textContent = sub;
    e.banner.hidden = false;
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => (e.banner.hidden = true), ms);
  }

  /** Brief red flash at the screen edges. @param {'hurt'} _kind */
  flash(_kind) { this.flashUntil = performance.now() + 220; }

  /** Screen fade to black (0..1), for doors. @param {number} a */
  setFade(a) { this.#set('fade', Math.round(a * 50) / 50, (v) => { (this.fadeEl ??= /** @type {HTMLElement} */ (document.getElementById('fade'))).style.opacity = String(v); }); }

  /** Half a second of screen glitch (crossing Petah Tikva's boundary). */
  glitch() {
    const el = /** @type {HTMLElement} */ (this.glitchEl ??= document.getElementById('glitch'));
    el.classList.remove('on');
    void el.offsetWidth; // restart the animation
    el.classList.add('on');
  }

  /** A green splash at the screen edges (an acid-rain burn). */
  acidSplash() {
    const el = /** @type {HTMLElement} */ (this.acidEl ??= document.getElementById('acid'));
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
  }

  /** "+150" / "-120" next to the cash. @param {number} n */
  moneyPop(n) {
    const el = /** @type {HTMLElement} */ (document.getElementById('money-pop'));
    el.textContent = `${n > 0 ? '+' : '−'}${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
    el.classList.toggle('minus', n < 0);
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  /** "+N" floating over the Kombina meter. @param {number} n */
  kombinaPop(n) {
    const el = this.el.kombinaPop;
    el.textContent = `+${Math.round(n)}`;
    el.classList.remove('show');
    void el.offsetWidth; // restart the animation
    el.classList.add('show');
  }

  /** @param {string} text @param {number} [ms] */
  toast(text, ms = 2800) {
    const d = document.createElement('div');
    d.className = 'toast';
    d.textContent = hintText(text, this.mode).replace(/<\/?bdi>/g, ''); // some strings mark numbers with <bdi>; toasts are plain text
    this.el.toasts.prepend(d);
    while (this.el.toasts.children.length > 3) this.el.toasts.lastElementChild?.remove();
    setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 400); }, ms);
  }

  /** @param {boolean} on */
  setPaused(on) { this.el.pause.hidden = !on; }

  /** @param {boolean} on */
  setHelp(on) {
    clearTimeout(this.helpTimer);
    this.el.help.classList.toggle('hidden', !on);
  }

  toggleHelp() { this.setHelp(this.el.help.classList.contains('hidden')); }
}
