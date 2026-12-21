// @ts-check
import { EventBus } from './EventBus.js';
import { Input } from './Input.js';
import { lerp, clamp, keepPrev, drawPose } from './math.js';
import { wireGameEvents } from './gameEvents.js';
import { Renderer } from '../render/Renderer.js';
import { CameraRig } from '../render/CameraRig.js';
import { ColliderDebug } from '../render/debugDraw.js';
import { resolveVehicleContacts } from '../physics/VehicleContacts.js';
import { setupWorld } from './worldSetup.js';
import { tuneAnisotropy, loadTextureOverrides } from '../render/pbrSurfaces.js';
import { Vehicle } from '../entities/Vehicle.js';
import { Chop } from '../entities/Chop.js';
import { Guard } from '../entities/Guard.js';
import { Drone } from '../entities/Drone.js';
import { VEHICLES } from '../data/vehicles.js';
import { createAbility } from '../characters/abilities/types.js';
import { Crew } from '../systems/Crew.js';
import { Kombina } from '../systems/Kombina.js';
import { Combat } from '../systems/Combat.js';
import { Roadworks } from '../systems/Roadworks.js';
import { Pickups } from '../systems/Pickups.js';
import { Encounters } from '../systems/Encounters.js';
import { Wanted } from '../systems/Wanted.js';
import { Unlocks } from '../systems/Unlocks.js';
import { Traffic } from '../systems/Traffic.js';
import { Pedestrians } from '../systems/Pedestrians.js';
import { Police } from '../systems/Police.js';
import { Shop } from '../ui/Shop.js';
import { Minimap } from '../ui/Minimap.js';
import { WorldEvents } from '../systems/WorldEvents.js';
import { Hazards } from '../systems/Hazards.js';
import { Missions } from '../systems/Missions.js';
import { Weapons } from '../systems/Weapons.js';
import { Boars } from '../systems/Boars.js';
import { KingEncounter } from '../systems/KingEncounter.js';
import { Interiors } from '../systems/Interiors.js';
import { Expansion } from './expansion.js';
import { debugKeys } from './debugKeys.js';
import { WeaponHud, weaponView } from '../ui/WeaponHud.js';
import { Sound } from '../audio/Sound.js';
import { Save } from './Save.js';
import { abilityContext, interact, sitInJam, nanWatchdog } from './playerActions.js';
import { buildViewModel } from '../ui/viewModel.js';
import { HE } from '../ui/strings.he.js';

const STEP = 1 / 60;
const BUY_KEYS = /** @type {const} */ (['buy1', 'buy2', 'buy3', 'buy4', 'buy5', 'buy6', 'buy7', 'buy8', 'buy9']);

/** Owns the world, entities and systems, and runs the fixed-timestep loop. */
export class Game {
  /** @param {HTMLCanvasElement} canvas @param {import('../ui/Hud.js').Hud} hud */
  constructor(canvas, hud) {
    this.hud = hud;
    this.bus = new EventBus();
    this.input = new Input(canvas);
    this.renderer = new Renderer(canvas);
    const scene = this.renderer.scene;

    const W = setupWorld(scene);
    // Shared surface textures: sharpest filtering the GPU allows, then any local images listed in assets/textures/manifest.json.
    tuneAnisotropy(this.renderer.gl);
    loadTextureOverrides(this.renderer.gl).then((n) => { if (n) console.info(`texture overrides: ${n} map(s) from assets/textures/`); });
    this.layout = W.layout; this.colliders = W.colliders; this.water = W.water; this.world = W.world; this.roads = W.roads;
    const spots = W.spots;

    this.kombina = new Kombina(this.bus);
    this.wanted = new Wanted(this.bus);
    this.unlocks = new Unlocks(this.kombina, this.bus);
    this.crew = new Crew(this.layout.spawns.crew, scene, this.colliders, this.bus);
    this.focus = { x: this.crew.active.body.x, z: this.crew.active.body.z };
    this.abilities = new Map(this.crew.players.map((p) => [p.id, createAbility(p.character.ability)]));
    /** @type {Vehicle[]} every vehicle in the world: crew, traffic, police */
    this.vehicles = [...this.layout.spawns.vehicles, ...(this.layout.extraVehicles ?? [])].map((v) => new Vehicle(VEHICLES[v.type], v, scene));
    this.chop = new Chop(/** @type {any} */ (this.crew.get('daniel')), scene);
    this.guard = new Guard(spots.guard, scene, this.colliders);
    /** @type {Drone[]} municipal + police drones */
    this.drones = spots.drones.map((d) => new Drone(/** @type {any} */ (d), scene, this.colliders));
    this.combat = new Combat(this);
    this.roadworks = new Roadworks(this);
    this.pickups = new Pickups(this, /** @type {any} */ (spots.pickups));
    this.encounters = new Encounters(this);
    this.pedestrians = new Pedestrians(this);
    this.police = new Police(this);
    this.traffic = new Traffic(this);
    this.hazards = new Hazards(this);
    this.boars = new Boars(this);
    this.king = new KingEncounter(this);
    this.weapons = new Weapons(this);
    this.weaponHud = new WeaponHud();
    this.events = new WorldEvents(this);
    this.minimap = new Minimap(/** @type {HTMLCanvasElement} */ (hud.el.minimap), this.layout);
    this.shop = new Shop(hud.el.shop, this.unlocks, this.kombina);
    this.cameraRig = new CameraRig(this.renderer.camera, this.colliders, this.crew.active.body.angle);
    this.interiors = new Interiors(this);
    this.colliderDebug = new ColliderDebug(scene, this.colliders);
    this.sound = new Sound(this.bus);
    this.missions = new Missions(this);
    this.ext = new Expansion(this); // wallet, planes, stores, jobs, safehouses
    this.save = new Save(this);

    this.time = 0; this.acc = 0; this.fps = 60; this.last = 0;
    /** Render interpolation: how far the screen is between the last two logic steps (0..1). */
    this.alpha = 1;
    this._cam = { x: 0, y: 0, z: 0, angle: 0 };
    this.paused = false; this.debug = false; this.jamToastCd = 0;
    this._obs = []; this._obsTime = -1;
    wireGameEvents(this);
    this.loaded = this.save.load();
    this.newGameArmed = false;
    this.frame = this.frame.bind(this);
  }

  start() {
    this.hud.toast(this.loaded ? HE.toasts.welcomeBack : HE.toasts.welcome, 6000);
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  /** @param {number} now */
  frame(now) {
    // Never negative: rAF timestamps can run behind performance.now() (the first frame, throttled background pages),
    // and a negative dt makes every `approach` run the wrong way (the mood once climbed past 1: a cyan fog).
    const dt = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    if (dt > 0) this.fps = lerp(this.fps, 1 / dt, 0.05);
    const input = this.input;
    if (this.shop.open) {
      // Menus (K shop, stores, job boards) pause the game. 1–9 picks, K / Esc / F closes.
      BUY_KEYS.forEach((k, i) => { if (this.shop.open && input.wasPressed(k)) { const msg = this.shop.buy(i); if (msg) this.hud.toast(msg); } });
      if (input.wasPressed('shop') || input.wasPressed('pause') || input.wasPressed('interact')) this.shop.setOpen(false);
      input.endStep();
    } else {
      if (input.wasPressed('pause')) { this.paused = !this.paused; this.newGameArmed = false; this.hud.setPaused(this.paused); input.consume('pause'); }
      if (this.paused && input.wasPressed('newGame')) this.#newGame();
      if (input.wasPressed('shop') && !this.paused) { this.shop.setOpen(true); input.endStep(); }
    }
    if (input.wasPressed('debug')) { this.debug = !this.debug; this.colliderDebug.visible = this.debug; input.consume('debug'); }
    const frozen = this.paused || this.shop.open;
    if (!frozen) {
      this.acc += dt;
      let n = 0;
      while (this.acc >= STEP && n < 5) { this.update(STEP); input.endStep(); this.acc -= STEP; n++; }
      if (n === 5) this.acc = 0;
      this.alpha = clamp(this.acc / STEP, 0, 1);
    } else {
      input.endStep();
    }
    this.render(frozen ? 0 : dt);
    requestAnimationFrame(this.frame);
  }

  /** Everything cars should not drive into (cached per step). Circles carry their `owner` body. */
  obstacles() {
    if (this._obsTime === this.time) return this._obs;
    const out = [];
    for (const v of this.vehicles) for (const c of v.body.circles()) out.push({ x: c.x, z: c.z, y: v.body.y, owner: v.body });
    for (const p of this.crew.players) if (!p.vehicle && !p.down) out.push({ x: p.body.x, z: p.body.z, y: p.body.y });
    this.pedestrians.forEachStanding((x, z) => out.push({ x, z }));
    for (const o of this.police.officers) out.push({ x: o.x, z: o.z });
    this.events.obstacles(out);
    this.censored?.obstacles(out);
    this._obs = out; this._obsTime = this.time;
    return out;
  }

  /** Fixed-step game logic. @param {number} dt */
  update(dt) {
    const { input, crew, colliders } = this;
    this.time += dt;
    for (const pl of crew.players) keepPrev(pl.body);
    for (const v of this.vehicles) keepPrev(v.body);
    this.bus.emit('tick', { dt });
    const p = crew.active;
    const src = p.vehicle ? p.vehicle.body : p.body;
    this.focus.x = src.x; this.focus.z = src.z;
    const control = !crew.switching && !p.down;

    if (input.wasPressed('help')) this.hud.toggleHelp();
    if (input.wasPressed('map')) this.minimap.toggle();
    if (input.wasPressed('mute')) this.hud.toast(this.sound.toggle() ? HE.toasts.soundOff : HE.toasts.soundOn);
    if (input.wasPressed('quality')) this.hud.toast(HE.toasts.quality[this.renderer.cycleQuality()]);
    let fFree = false;
    if (this.debug) debugKeys(this);
    if (control) {
      if (input.wasPressed('switchChar')) {
        if (this.wanted.stars > 0) this.hud.toast(HE.toasts.noSwitchWanted);
        else if (p.vehicle?.plane && !p.vehicle.body.onGround) this.hud.toast(HE.planes.noSwitch);
        else if (p.vehicle?.cable) this.hud.toast(HE.cableCar.noExit[0]);
        else crew.requestSwitch();
      } else if (input.wasPressed('interact')) fFree = !interact(this) && !p.vehicle;
      else if (input.wasPressed('reset')) this.encounters.tow();
      else if (input.wasPressed('ability')) this.abilities.get(p.id)?.trigger(abilityContext(this, p));
    }
    for (const pl of crew.players) this.abilities.get(pl.id)?.update(dt, /** @type {any} */ (abilityContext(this, pl)));

    // AI sets its own controls; then every vehicle steps and they collide with each other.
    this.traffic.update(dt);
    this.police.update(dt);
    for (const v of this.vehicles) {
      const b = v.body;
      if (!v.ai) {
        const driving = !!v.driver && v.driver === p && control;
        b.occupied = !!v.driver;
        b.throttle = driving ? input.axis('down', 'up') : 0;
        b.steer = driving ? input.axis('left', 'right') : 0;
        b.handbrake = driving && input.isDown('handbrake');
        if (v.driver && !driving) b.throttle = -Math.sign(b.forwardSpeed) * Math.min(1, Math.abs(b.forwardSpeed)); // idle driver brakes
      }
      b.step(dt, colliders, this.bus);
    }
    resolveVehicleContacts(this.vehicles.map((v) => v.body), this.bus);
    this.ext.update(dt, control); // planes step here, before riders are moved with their vehicle

    for (const pl of crew.players) {
      if (pl.vehicle) {
        const b = pl.vehicle.body;
        pl.body.x = b.x; pl.body.z = b.z; pl.body.y = b.y; pl.body.angle = b.angle;
        continue;
      }
      if (pl.down) continue;
      let move = { x: 0, z: 0 }, sprint = false, jump = false;
      if (pl === p && control) {
        // Camera-relative movement: W walks away from the camera.
        const ax = input.axis('left', 'right'), ay = input.axis('down', 'up');
        const fx = Math.cos(this.cameraRig.yaw), fz = Math.sin(this.cameraRig.yaw);
        move = { x: fx * ay - fz * ax, z: fz * ay + fx * ax };
        sprint = input.isDown('sprint');
        jump = input.wasPressed('jump');
      }
      pl.body.step(dt, move, sprint, jump, colliders, pl.speedMul);
      this.pedestrians.pushOut(pl.body);
    }

    this.weapons.update(dt, control, fFree);
    this.boars.update(dt);
    this.encounters.update(dt);
    this.pedestrians.update(dt);
    this.king.update(dt);
    this.interiors.update(dt);
    const threats = [...this.drones.filter((d) => d.alive), ...(this.guard.blocking ? [this.guard] : []), ...this.police.officers];
    this.chop.update(dt, colliders, threats, p.id === 'daniel', this.bus);
    this.guard.update(dt, {
      player: p,
      bodies: [...crew.players.filter((m) => !m.vehicle && !m.down).map((m) => m.body), ...this.vehicles.map((v) => ({ x: v.body.x, z: v.body.z, radius: v.spec.length / 2 }))],
      kombina: this.kombina,
      toast: (s) => this.hud.toast(s),
    });
    const target = p.down ? null : { x: src.x, y: src.y, z: src.z, stealth: p.stealth };
    for (const d of this.drones) if (!d.police) d.update(dt, target, () => this.encounters.ticket());
    for (const s of [this.combat, this.roadworks, this.pickups, this.hazards, this.events, this.missions, this.save]) s.update(dt);
    crew.update(dt);
    sitInJam(this, dt);
    nanWatchdog(this);
  }

  /** @param {number} dt real frame time (0 while paused) */
  render(dt) {
    const t = this.alpha;
    for (const v of this.vehicles) v.sync(dt, t);
    for (const p of this.crew.players) p.sync(dt, t);
    for (const s of [this.chop, this.guard, ...this.drones, this.combat, this.weapons, this.boars, this.roadworks, this.pickups,
      this.traffic, this.pedestrians, this.king, this.police, this.events, this.missions]) s.sync(dt);
    this.world.update(dt);
    this.ext.sync(dt, t);
    if (this.debug) this.colliderDebug.refresh();

    const p = this.crew.active, v = p.vehicle;
    const src = drawPose(v ? v.body : p.body, t, this._cam);
    const speed = v ? v.body.forwardSpeed : p.body.speed;
    this.cameraRig.update(dt, {
      x: src.x, y: src.y, z: src.z, heading: src.angle, speed, inVehicle: !!v, reversing: speed < -0.5, plane: v?.plane ? v.body : null, cable: !!v?.cable,
    }, this.paused || this.shop.open ? { x: 0, y: 0 } : this.input.takeMouse());
    this.renderer.followSun(src.x, src.z);
    const cam = this.renderer.camera.position;
    this.world.cull(cam.x, cam.z);
    this.renderer.render(dt);
    this.hud.update(buildViewModel(this));
    this.weaponHud.update(weaponView(this));
    this.minimap.draw(this);
    let siren = Infinity;
    if (this.wanted.stars > 0) for (const u of this.police.units) siren = Math.min(siren, Math.hypot(u.body.x - src.x, u.body.z - src.z));
    this.sound.update({ x: src.x, z: src.z, vehicle: v ? { id: v.spec.id, speed: v.body.forwardSpeed } : null, siren, rain: this.events.mood.rain, paused: dt === 0 });
  }

  /** Pause menu: Delete twice wipes the save and starts over. */
  #newGame() {
    if (!this.newGameArmed) { this.newGameArmed = true; this.hud.toast(HE.toasts.newGameConfirm, 4000); return; }
    this.save.wipe();
    this.save.write = () => {}; // don't write the old state back on the way out
    location.reload();
  }
}
