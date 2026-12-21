// @ts-check
import { locationAt } from '../world/mapLayout.js';
import { abilityContext } from '../core/playerActions.js';
import { MS_TO_KMH } from '../data/vehicles.js';
import { HE, t } from './strings.he.js';

/** Builds the plain object the Hud renders each frame. @param {any} g the Game */
export function buildViewModel(g) {
  const crew = g.crew, p = crew.active, v = p.vehicle, c = p.character, b = p.body;
  const loc = locationAt(g.layout, b.x, b.z);
  const near = v || p.down ? null : crew.nearestVehicle(p, g.vehicles);
  let prompt = '';
  const alarm = g.police.arrest.bust > 0.05;
  if (alarm) prompt = HE.hud.bustPrompt;
  else if (crew.switching) prompt = '';
  else if (g.ext.prompt()) prompt = g.ext.prompt(); // planes, safehouse spots, store counters, job boards
  else if (!v && g.missions.prompt()) prompt = g.missions.prompt();
  else if (v?.plane) prompt = '';
  else if (v) prompt = t('prompts.exit', { vehicle: HE.vehicles[v.spec.id] });
  else if (g.king.canGreet()) prompt = HE.king.prompt;
  else if (g.interiors.prompt()) prompt = g.interiors.prompt();
  else if (g.encounters.canBribe()) prompt = t('prompts.bribe', { cost: g.encounters.bribeCost(p) });
  else if (near) prompt = t('prompts.enter', { vehicle: HE.vehicles[near.spec.id] });
  else if (!v && !p.down && g.events.active?.bikeNear?.(p)) prompt = HE.events.yomKippur.stealPrompt;

  const ability = g.abilities.get(p.id);
  const st = ability.status(abilityContext(g, p));
  const vignette = p.stealth ? 'stealth' : (ability.rageActive ? 'rage' : '');

  return {
    characterName: HE.characters[c.id].name,
    tagline: HE.characters[c.id].tagline,
    portrait: c.portrait,
    health: p.health / c.maxHealth,
    crew: crew.players.map((m) => ({ id: m.id, portrait: m.character.portrait, health: m.health / m.character.maxHealth, active: m === p, down: m.down })),
    ability: { name: HE.abilities[c.ability], fill: st.fill, ready: st.ready, active: st.active, extra: st.extra },
    typing: crew.switching ? t('hud.typing', { name: HE.characters[p.id].short }) : '',
    vignette,
    location: g.interiors.inside ? HE.interiors.names[g.interiors.inside.key] : (loc.type === 'street' ? HE.streets : HE.areas)[loc.key] ?? HE.areas.city,
    censored: !!g.censored?.inside, // only once the hidden layer is showing (world/censoredZone.js)
    prompt,
    vehicle: v ? { kmh: Math.round(Math.abs(v.body.forwardSpeed) * MS_TO_KMH), health: v.body.health / v.spec.maxHealth } : null,
    flight: g.planes.view(),
    wanted: g.wanted.stars,
    money: Math.floor(g.wallet.money),
    event: g.events.view(),
    objective: g.missions.view() ?? g.jobs.view(),
    searching: g.wanted.searching,
    alarm,
    kombina: g.kombina.fraction,
    kombinaPoints: Math.floor(g.kombina.points),
    kombinaTier: HE.kombinaTiers[g.kombina.tier],
    debug: g.debug ? debugText(g) : '',
  };
}

/** @param {any} g */
function debugText(g) {
  const p = g.crew.active, b = p.body, v = p.vehicle?.body;
  const info = g.renderer.gl.info.render;
  const lines = [
    `FPS ${g.fps.toFixed(0)}   draw calls ${info.calls}   tris ${(info.triangles / 1000).toFixed(0)}k`,
    `${p.id}  pos ${b.x.toFixed(1)}, ${b.y.toFixed(2)}, ${b.z.toFixed(1)}   ground ${g.colliders.groundHeight(b.x, b.z).toFixed(2)} (${g.colliders.surfaceAt(b.x, b.z)})`,
    `cam yaw ${g.cameraRig.yaw.toFixed(2)} pitch ${g.cameraRig.pitch.toFixed(2)} dist ${g.cameraRig.dist.toFixed(1)}`,
    `kombina ${g.kombina.points.toFixed(0)} (life ${g.kombina.lifetime.toFixed(0)})  chairs ${g.crew.chairs}  rage ${p.rage.toFixed(0)}  stealth ${p.stealth}`,
    `guard ${g.guard.open ? 'open' : 'closed'}  drones ${g.drones.map((d) => d.state).join(',')}  thrown ${g.combat.chairs.length}  roadworks ${g.roadworks.items.length}`,
    `heat ${g.wanted.heat.toFixed(0)} ★${g.wanted.stars} unseen ${g.wanted.unseenT.toFixed(1)}  seen ${g.police.seen}  bust ${g.police.arrest.bust.toFixed(2)}  units ${g.police.units.length} officers ${g.police.officers.length}  traffic ${g.traffic.cars.length}  vehicles ${g.vehicles.length}`,
  ];
  if (v?.plane) lines.push(`plane spd ${v.speed.toFixed(1)} alt ${v.y.toFixed(1)} pitch ${v.pitch.toFixed(2)} roll ${v.roll.toFixed(2)} thr ${v.throttle.toFixed(2)} ground ${v.onGround}  hp ${v.health.toFixed(0)}`);
  else if (v) lines.push(`veh fwd ${v.forwardSpeed.toFixed(1)} lat ${v.lateralSpeed.toFixed(1)} m/s   yaw ${v.yawRate.toFixed(2)}   hp ${v.health.toFixed(0)}`);
  return lines.join('\n');
}
