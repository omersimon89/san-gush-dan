// @ts-check
import { Colliders } from '../physics/Colliders.js';
import { Water } from '../physics/Water.js';
import { RoadGraph } from '../ai/RoadGraph.js';
import { buildMap } from '../world/mapLayout.js';
import { terrainHeight } from '../world/terrain.js';
import { makeBackground } from '../world/regions.js';
import { buildWorld } from '../world/WorldBuilder.js';
import { gameplaySpots } from '../data/spots.js';
import { TRAFFIC } from '../data/police.js';

/**
 * Generate the map and everything derived from it: collision world (with water), meshes, road graph, spots.
 * @param {import('three').Scene} scene
 */
export function setupWorld(scene) {
  const layout = buildMap();
  const colliders = new Colliders();
  for (const b of layout.colliders) colliders.addBox(b);
  for (const p of layout.pads) colliders.addPad(p);
  const B = layout.bounds;
  colliders.setBounds(B.minX, B.maxX, B.minZ, B.maxZ);
  const water = new Water(layout);
  colliders.water = water;
  colliders.terrain = (x, z) => terrainHeight(layout.terrain, x, z);
  colliders.background = makeBackground(layout.roads, colliders.terrain);
  const world = buildWorld(scene, layout, colliders);
  const roads = new RoadGraph(layout, TRAFFIC.laneOffset);
  return { layout, colliders, water, world, roads, spots: gameplaySpots(layout) };
}
