# CLAUDE.md — San Gush Dan (סאן-גוש-דן)

A **3D low-poly**, third-person, open-world satirical crime/chaos game set in Israel's Gush Dan metro area, running in the browser.
Original IP: genre-inspired by classic third-person open-world crime games, but every character, map, model, sound and joke is our own. Never copy names, art, music, UI or missions from existing games.

---

## 1. Tech Stack (decided)

- **Three.js** (pinned version) loaded from a CDN through an **`<script type="importmap">`** in `index.html`. Game code does `import * as THREE from 'three'`.
- **Vanilla JavaScript ES Modules.** No bundler, no npm, no build step. JSDoc types + `// @ts-check` instead of TypeScript.
- **Rendering:** one WebGL `<canvas>` (Three.js `WebGLRenderer`). HUD, dialogue and menus are **HTML/CSS overlays** on top (RTL Hebrew).
- **Physics:** our own small **arcade physics** (no physics engine): 2D collision in the ground plane (XZ) against axis-aligned boxes (AABB), plus a ground-height function for curbs/sidewalks. Add an engine only if a later phase truly needs it.
- **Models:** imported low-poly packs where we have them (cars, the three protagonists, pedestrians, police, inspectors, the guard and the King from the Men / Women packs: `assets/models/*.glb`, loaded once at startup by `render/assets.js`), procedural Three.js primitives for everything else. Every builder falls back to its procedural model if a file is missing, so the game never depends on the assets. Source FBX packs live in `assets/models/_src/` and are converted once by `tools/convert-models.html` (bakes material colors into vertex colors: one draw call per car body / person; tags each person vertex with an outfit part so NPCs can be recolored).
- **Character animation:** `AssetRig` (render/models/assetPersonModel.js) drives every skinned person. Clip playback rate = ground speed ÷ the clip's measured stride speed (`PERSON_ANIM.walkStride` / `runStride`), so feet don't slide. Idle/walk/run switch with hysteresis (`moveOn/moveOff`, `runOn/runOff`), never at a protagonist's walking top speed. Walk ↔ run keeps the step phase. AssetRig blends clips itself (`#blend`): the playing clips' weights always add up to 1, because three.js fills any missing weight with the bind pose (that was the T-pose flash). Don't use `crossFadeTo` / `fadeIn` on these rigs. One-shots fade in and out the same way and never drop `current`. The mixer dt is clamped (`maxDt`). Bone overrides (sit, aim pitch) go on top *after* `mixer.update`. Men's-skeleton models play `people/anims.glb`, women's play `people/anims_w.glb` (`WOMEN_MODELS`).
- **Audio (later):** Web Audio API. **Saving (later):** `localStorage`.
- Needs internet on first load (Three.js comes from the CDN).

### Workspace root
The project lives in **`C:\GTA Israel`**: every game file, asset, test, tool and this `CLAUDE.md` is inside it, and all
new files and edits go there. Every path in the game is relative (ES module imports, `assets/models/…`, the test pages, the
dev server serves the folder it's started in), so the folder can be moved without changing code; only Three.js comes from the CDN.

### Run it
ES modules don't load over `file://`, so serve the folder. `tools/devserver.py` is a static server that sends no-cache headers, so edited modules always reload (`.claude/launch.json` uses it):
```powershell
py tools/devserver.py 8080
```
(Any static server works, e.g. `py -m http.server 8080`, but the browser may then keep stale modules.) Then open `http://localhost:8080`.

### Live site
The game is published with GitHub Pages from the `main` branch of the public repo `omersimon89/san-gush-dan`:
**https://omersimon89.github.io/san-gush-dan/** (tests: `/tests/`). To update it, commit and push to `main`; Pages rebuilds in about a minute.
Phones play it there too, and it installs as an app (pause menu → "להתקין כאפליקציה"); both need the HTTPS site.
`.gitignore` keeps the original FBX packs (`assets/models/_src/`), the reference photos and `.claude/` out of the repo; `.nojekyll` serves the files as they are.

---

## 2. Project Layout

```
/index.html               importmap (three), WebGL canvas, HUD overlay markup, loads src/main.js
/manifest.webmanifest     The installable app: name, icons, screenshots, full screen, landscape (every path relative: the site lives under /san-gush-dan/)
/sw.js                    Service worker (offline play): own code network-first, assets saved-first + refreshed, Three.js saved for good. Bump CACHE to drop old copies
/styles/main.css          HUD, dialogue, help, pause, debug; RTL rules; fonts
/styles/touch.css         On-screen controls, the compact phone HUD (#hud.compact), portrait hint, safe areas
/src/
  main.js                 Loads the imported models, then bootstraps Game
  core/
    Game.js               Owns everything; fixed-timestep loop (logic 60 Hz, render every rAF)
    playerActions.js      F interact (missions, bribe, get on/off, carjack; returns false → F fires), ability context, jam rage, NaN watchdog
    debugKeys.js          Debug overlay keys: T / Shift+T teleport between regions, G all weapons
    expansion.js          Creates + drives the money systems and the planes (Wallet, Planes, Stores, Jobs, Safehouses, Airside); F / prompt order
    worldSetup.js         Builds layout, colliders, water, world meshes, road graph, spots
    Save.js               localStorage save: Kombina, unlocks, finished missions, active crew, mute + `game.saveables` (wallet, stores, safehouses) under `extra`
    gameEvents.js         Bus reactions: crimes → wanted, rage, rewards, toasts, unlock effects
    Input.js              Keyboard (+ pointer-lock mouse) state; bindings use KeyboardEvent.code; other devices inject actions (setSource / press / look); `mode` = device used last
    PadReader.js          PURE: gamepad snapshot + context (foot / vehicle / plane / menu) → actions, analog axes, camera; dead zone, menu repeat, Sony's raw order
    Controls.js           Polls the controller, owns the touch controls, switches hints / layout by device, rumble, pauses when the pad drops
    menus.js              Shop overlay + pause menu input (1–9, ↑ / ↓ + Enter, pad, tap)
    EventBus.js           Tiny pub/sub; systems talk through it, never import each other
    math.js               clamp, approach, lerp, angle helpers (pure)
    Random.js             Seeded RNG + hash (reproducible world generation)
  physics/                PURE logic — must NOT import three (testable in /tests)
    Colliders.js          AABB world: spatial grid, circle-vs-box resolve, ground height, line-of-sight; two levels (deck pads,
                          boxes with a `base`) — movers pass their own y (`fromY`), see "Two levels" below
    VehicleBody.js        Arcade car model: throttle, brake, steering, grip/drift, impacts, damage
    CharacterBody.js      On-foot movement: walk/sprint, jump, gravity, curb stepping; `speed` = ground actually covered (walls eat velocity)
    PlaneBody.js          Arcade airplane: taxi, take off past stall speed, pitch / bank / throttle, ground effect, landing vs crash
    Water.js              Flood zones (level = zone `base` + depth × flood) and the seas / Dead Sea bodies; currentAt (a zone's `flow`), floodWave, floatPose
    Projectile.js         Thrown chairs: gravity, wall/ground bounce, rest
    KnockableProp.js      Cones that cars send flying
    VehicleContacts.js    Car-vs-car: mass-weighted push apart, bounce, damage, 'vehicle:hit'
    Shot.js               Weapon ballistics: aim assist cone, bullets vs walls/ground, Flyer (rockets, blobs, cans)
  ai/                     PURE logic (no three)
    RoadGraph.js          Intersections + road ends as a graph; right-hand lane points; Dijkstra; skips bridged crossings (`road.bridges`)
    AiDriver.js           Sets a VehicleBody's controls: cruise (lanes), pursue (route / direct), park
    Sidewalks.js          Walking lines along every sidewalk, corner turns
  world/
    mapLayout.js          PURE: the whole map (buildMap, bounds, locationAt, districtAt) from layout/*
    layout/               PURE generators: streets, cityBlocks, districts (Azrieli, Bursa crater, Ayalon), desert + Dead Sea,
                          coast (Highway 2, beach, hotel row, Dizengoff Center), north (Haifa, Route 70, Hermon),
                          south (Route 90, spa, sudden sinkholes, Eilat, Taba), regionKit (shared helpers),
                          interiors (mall / café rooms built east of the map: walls, shops, gallery, escalator steps, walking points),
                          houses (safehouse rooms + furniture + perk spots), garages, airport (Ben Gurion, airside zone), beersheva,
                          ayalon (the sunken trench, bridges, ramps, the link to Highway 2), skyline (glass towers along the Ayalon),
                          petahTikva (the Censored Zone + its hidden layer: volcano lots, lava, roaming areas, alien walks, UFOs), bases (Negev + Hermon army bases), resortExtras (Hermon + Eilat additions),
                          newRegions (Ramon crater bowl + overlook + jump lines, the Jerusalem ridge + old city + wall + string bridge, the Kinneret),
                          elevation (the mountains' heights vs Tel Aviv's towers: Hermon summit, Carmel crest, Haifa's + Jerusalem's plateaus, the hills),
                          cityClimbs (Haifa + Jerusalem raised: their terrain shapes, the grade corridors, the climbing roads / bypass / new streets; no random stream),
                          haifaGardens (the Bahá'í Gardens' terraces, walls, shrine; no random stream), jerusalemSouth (Hebron Road, new streets, the Western Wall + plaza),
                          cableCar (the Hermon cable car: stations, pylons solved against the slope, the two track polylines, the summit deck; no random stream),
                          highwayStops (gas stations, speed cameras, checkpoints, Ben Gurion's perimeter fence + service gate),
                          interiorDecor (shop displays, browse spots, carts / kiosk counters, banners; Terminal 3's ropes, boards, belt, boarding gate),
                          streetDetails (traffic lights, bus stops, bollards: placed from the street grid, no random stream, last before liftColliders),
                          roadDressing (edge / stop lines, guardrails on the hill highways, talus boulders: no random stream, right after streetDetails),
                          expansionRoads (Route 90 north along the border + Route 99, the Sharon / Shfela streets, Highway 2 south, Route 40 north + 35; sidewalks,
                          lamps, Kfar Saba's boulevard median, signs, the Jordan Valley guardrail), sharon (Herzliya marina, Kfar Saba / Ra'anana + park lake,
                          Netanya cliff + square, Hadera plant, Caesarea), shfela (Rishon + Cinema City, Rehovot campus + citrus, Ashdod port + promenade, the Pundak),
                          negev (desert camp, wadis, observatory hill, dune jump lines), roadEnds (after every road: classifies each road end —
                          junction / destination / border / closed / dead end — removes barrier colliders nobody drew, and closes every open end
                          with a striped board + an "אין מוצא" sign), nature (LAST before liftColliders: small hills + trees / olives / bushes /
                          cacti / scrub / boulders on every open patch, kept off a 4 m occupancy grid of roads, pads, colliders, water, spawns and landmarks);
                          regionKit.townRow (buildings along a street)
    terrain.js            PURE: hills as height shapes (Carmel plateau + crest, Hermon peak + summit, Jerusalem plateau + hills; Ramon's bowl is the one that dips), added under every pad;
                          a shape's `grades` are road corridors (gradeAt: the road's ramp inside, blending back into the hill);
                          a shape's `parts` (peaks, ridges, the gardens' `terraces`) stay in its one mesh; `shapeTop`
    haifaGardensModels.js The Bahá'í Gardens: terraces / lawns / beds / stair merged into one vertex-colored mesh, instanced cypresses, the golden-domed shrine
    westernWallModels.js  The Western Wall's ashlar courses (one merged mesh), the plaza's steps, partition, lamps, hyssop, notes, the platform's trees
    cableCarModels.js     The Hermon cable car: stations (plinth, glass hall, red roof, bullwheel), pylons, the two ropes, the draped summit deck + railing, signs; buildCabin() for the two moving cabins
    regions.js            PURE: map bounds, background surfaces (fields, desert, snow), REGIONS (teleport spots, labels)
    WorldBuilder.js       Turns a layout into merged / instanced meshes per 160 m chunk (near + far layers); curbs, roads, pads, props
    buildingStyles.js     PURE: each building's Israeli style from its region + a lot hash (no random stream): Bauhaus / 70s / modern, Haifa stone / brick,
                          Be'er Sheva ochre / Brutalist; pilotis, arcades, shops, balconies, penthouses, tile roofs, roof gear
    buildingModels.js     Building meshes by style: facades per chunk + style, penthouses, parapets, balconies, pilotis, arcades, shops (lit Hebrew signs, awnings), pergolas, tanks
    streetDetailModels.js Traffic lights (two-phase cycle), bus stops, bollards (instanced, parts merged per material)
    roadDressingModels.js Draped hill roads (asphalt, gravel shoulders, dashes, edge lines), flat edge / stop lines, wheel-wear tracks, guardrails, talus
    districtModels.js     Towers, helipad, crater, jersey barriers, highway signs, desert props, every sea
    regionModels.js       Dizengoff Center, hotel signs, beachgoers, port cranes, pines, ski lift, mall, Taba, sudden sinkholes
    landmarks.js          One-off set pieces: TAMA 38 site, fountain, kiosk, café front, street signs
    interiorModels.js     Interior meshes (shops with Hebrew signs, glass railings, escalators, furniture, ceiling lights) + the doors outside
    newRegionModels.js    Airport (terminal, tower, hangar, runway lights, the red airside line + warning signs), Be'er Sheva set pieces, garages;
                          exports the small mesh helpers (lam, box, mesh, block, sign) the newer model files share
    ayalonModels.js       The trench's retaining walls, bridge parapets + piers
    censoredZone.js       PURE: Petah Tikva inside / outside (boundary, ceiling, exit margin), the eased `reveal`, the acid-rain damage clock,
                          applyZoneVisibility (normal layer ↔ hidden layer)
    censoredModels.js     Petah Tikva's two layers: normal (street-name signs, an ordinary billboard, the facades over the volcano lots) and
                          hidden (redaction bars, mosaic blocks, [מצונזר] signs, scrambled billboard, arch, volcanoes, lava, smoke, embers)
    roadModels.js         Gas stations, speed-camera poles, checkpoint booths, the Jerusalem wall / gate / string bridge, Ramon's overlook, the Kinneret pier, the airport fence + gate booth
    interiorDecorModels.js  The interiors' decor meshes (racks, mannequins, sale bins, carts, banners, light strips; terminal boards, ropes, the moving baggage belt)
    baseModels.js         Army bases (fences, gate, watchtowers, hangars, trucks / jeeps / APC, radar, flag) + Hermon / Eilat extras (+ every moored boat, the marina's yachts too)
    sharonModels.js       Herzliya docks + lighthouse, Ra'anana's lake jet, Netanya's fountain + cliff railing, Hadera's halls / coal pier / four striped chimneys (never culled), Caesarea's aqueduct arches, theater, columns, golf flags
    roadEndModels.js      Dead-end boards (red-white stripes on posts) and the blue "אין מוצא" signs
    southModels.js        Rishon's Cinema City (lit sign, posters, parked cars), Rehovot's accelerator tower + dome, the Pundak + trucks, the desert camp (tents, camels, fire), the observatory dome
  render/
    Renderer.js           WebGLRenderer (ACES, sRGB), FogExp2, hemisphere + PCF-soft sun whose shadow box is fitted ahead of the camera and texel-snapped,
                          env map from the sky (PMREM), quality levels (setQuality / cycleQuality), optional bloom; setMood(sunset, rain, toxic) blends sky / light / fog / dusk lights
    Sky.js                Sky dome shader: gradient, horizon haze = fog color, sun disc + glow (HDR, blooms), fbm clouds; a copy feeds the env map
    PostFx.js             EffectComposer: RenderPass (half-float, MSAA) → UnrealBloomPass → OutputPass (tone mapping + sRGB)
    textures.js           Procedural canvas textures: asphalt (grain, patch, cracks, oil; + roughness / bump), pavers, plaza stone, roof, road paint,
                          grass, sand ripples, rock detail, tileable water normals (animated), car blob shadow; animate / tickTextures
    facades.js            Facade texture sets per building style (color + lit-window emissive + roughness + bump), glass curtain walls
    pbrSurfaces.js        One cached MeshStandardMaterial per core surface (surface / cloneSurface / tuneAnisotropy / surfaceStats) + local overrides from assets/textures/
    surfaceTextures.js    Procedural PBR sets drawn from each surface's palette: Jerusalem stone, grass, soil, sand, Negev gravel
    dusk.js               registerDusk / setDusk: windows, lamps, headlights, signs glow as the mood darkens
    Weather.js            Rain streaks around the camera (lime-green acid rain in Petah Tikva); owns FloodWater
    FloodWater.js         The flood: rippling wave surfaces per zone, foam along walls / ramps / piers, drifting debris, splashes
    slopeMesh.js          Sloped pads (the Ayalon's ramps, crater kickers and landings) drawn as wedges
    assets.js             Loads assets/models/*.glb (GLTFLoader) into ASSETS {cars, people, clips, clipsWomen}; hasPerson / clipsFor; never throws, ignores late files
    npcRig.js             NPC rigs from the packs: buildNpcRig(role) with a uniform outfit, randomOutfit, animateNpc / placeNpc for either rig kind
    PackCrowd.js          Pedestrians on pack models (same interface as Crowd): one AssetRig + own outfit material each, distance animation LOD
    CameraRig.js          Third-person chase camera, mouse orbit, auto-swing behind, collision pull-in
    materials.js          Shared materials + procedural textures (facades, asphalt, Hebrew sign text)
    instancing.js         instanceModel(): one InstancedMesh per model part; UNIT_BOX batches
    SpeechBubble.js       RTL comic bubble sprite over heads (guard, Chop, drones, cops, peds, horns)
    Crowd.js              Instanced low-poly crowds (one posed template rig → instance matrices): pastry queue, Yom Kippur riders, beachgoers, pedestrian fallback
    TerrainMesh.js        Heightfield meshes for the hills: smooth-shaded, vertex-colored by surface, natural ground painted by terrainPaint.js; sinks under roads;
                          the small `mound` hills are merged per 400 m tile; zoneLookup (a grid-indexed "on a hill?")
    natureModels.js       The countryside (layout.nature): one vertex-colored geometry per kind, one InstancedMesh per kind per 320 m tile; trees / rocks shown to 560 m, bushes / scrub / cacti to 270 m
    terrainPaint.js       TERRAIN_PAINT: per-region layers by height / slope / noise (Hermon snow line + rock, Carmel maquis, Jerusalem terraces, Ramon strata + talus)
    WeaponFx.js           Tracers, rockets + smoke trails, explosions, amba blobs, sauce/amba puddles, sonic rings
    debugDraw.js          Collider wireframes for the debug overlay
    models/
      characterModel.js   Rounded low-poly people (capsules/spheres; hair styles; sunglasses, chain, cap, headphones;
                          `hand` group for weapons; walk, sit, throw, aim, back-float)
      weaponModels.js     Held weapons: pistol, rifle, RPG, chair, amba sprayer, shakshuka launcher, beach speaker
      mazda3Model.js      The gray 2008 Mazda 3 (wheels steer/spin, brake lights)
      ebikeModel.js       Daniel's courier e-bike (leans; basket for Chop)
      creatureModels.js   Chop the pinscher, the inspector drone, Haifa's wild boar
      itemModels.js       Pickups (falafel, chair, cash) and the throwable chair
      props.js            Trees, lamps, solar water heaters, plastic chairs, cones, fences…
      vehicleKit.js       Builds a design (data/vehicleDesigns.js) once into geometry merged by material: an extruded side-profile body with real
                          wheel arches, a glasshouse with A/B/C pillars and roof, bumpers, grille, sills, door seams, handles, mirrors, roof rails,
                          spoilers, head / tail lenses, plates; van and bus bodies (window bands, doors, the bus's green skirt); tire + rim wheels
      vehicleBuild.js     buildVehicle(spec): the design's shared geometry + this car's clearcoat paint and brake-light material, wheels on pivots,
                          liveries (police stripes + light bar, the taxi's "מונית" sign, the bus's route display, the delivery decal, the Mazda's primer door);
                          parkedParts(id) for instanced parked cars (instance-colored paint + one baked rest)
      twoWheelModels.js   Motorcycle (riot unit / civilian scooter, rider included) and the plain bicycle (Yom Kippur)
      carModels.js        Older baked one-mesh cars (fallback), policeDressing(), beacon()
      assetCarModel.js    Imported cars (Mazda, traffic, police) scaled to the spec length; clearcoat paint recolor, wheels, brake strip, headlights
      carDressing.js      Contact shadow under every vehicle, headlight material (dusk), clearcoat paint
      assetPersonModel.js AssetRig: any imported skinned person; gaits with hysteresis + stride-matched rates, one-shots, fall (Death), gestures, weapon on WristR
      outfitMaterial.js   Per-NPC material clone: tints skin / hair / top / bottoms / shoes by the converter's `_part` vertex tag (one shared program)
      protagonistGear.js  Hezi's aviators + gray mustache (on the Head bone), Daniel's cyan courier box (the rig's bag, always on)
      offroadModels.js    RZR buggy, kayak, jet-ski
      planeModels.js      Flyable prop plane + business jet, parked airliners
      furnitureModels.js  Safehouse furniture from box recipes
  entities/
    Player.js             A protagonist: CharacterBody + model, health, riding pose, ability flags
    Vehicle.js            VehicleBody + model (model chosen by spec.model), roll/lean, lights, smoke
    Chop.js               Follows Daniel, rides in the basket, barks at threats
    Guard.js              TAMA 38 gate guard: checkpoint box, bribe / stun / courier pass
    Drone.js              Municipal / police drone: patrol, chase, tickets, shot down by chairs
    Officer.js            Inspector (tickets; hi-vis pack model) / police officer (arrests; Swat or Soldier model in navy) on foot
    Helicopter.js         ★5 helicopter with a ground spotlight (being lit = seen)
    Plane.js              A flyable plane: PlaneBody + model, shaped like a Vehicle for the crew code
  characters/
    protagonists.js       Avi, Daniel, Hezi (looks, movement, ability id); NPC looks
    abilities/            KombinaCall, CourierStealth, FlightRage (+ types.js: context, factory)
  systems/
    MissionRunner.js      PURE: runs one mission's steps (talk, goto, wait, mount, wanted, escape, count, event)
    Missions.js           Mission givers, start/fail/complete, markers, dialogue, rewards, save data
    WorldEvents.js        Schedules Yom Kippur / Rain Flood / Pastry Queue (events/*; events/cyclists.js = the riders' pure state: ride / parked / down / flee, taking a bike); mood + weather (incl. Petah Tikva's toxic mood / acid rain)
    CensoredZone.js       Petah Tikva at run time: reveal on entering (glitch, toasts), dinosaurs / aliens / UFOs / volcanoes, lava + acid-rain burns,
                          obstacles for traffic, weapon targets; nothing moves while you're outside
    Hazards.js            Sinkholes (incl. Route 90's that open in front of you), crater hiding, Dead Sea, ice, mud, Taba
    Weapons.js            Switching, firing on foot, projectiles, blasts, puddles; owns the Arsenal and WeaponFx
    weaponHits.js         What weapons can hit (peds, cops, drones, cars, guard, boars, heli) and the non-lethal effects
    Arsenal.js            PURE: owned weapons, ammo, selection, cooldown, speaker battery, save data
    Boars.js              Wild boars: wander the Carmel, charge people on foot, get knocked over
    KingEncounter.js      שרשר המלך: rare King NPC on a nearby sidewalk (not while wanted); F = blessing (+Kombina) and a wave; cars knock him over
    Interiors.js          Enterable malls + café: door prompts, F = fade in / out, colliders + free zones, camera ceiling, shoppers and staff
    Crew.js               Three protagonists: active, C-switch, get on/off, hospital
    Kombina.js            Kombina meter (pure): earn, spend, tiers
    Combat.js             Thrown chairs and what they hit
    Roadworks.js          Kombina Call barriers + cones (temporary colliders)
    Pickups.js            Falafel / chairs / cash, respawning
    Encounters.js         Run-overs, drift rewards, drone tickets, bribes, tow truck
    Wanted.js             Heat → stars (pure): crimes, witness rule, search delay, decay, escape
    Police.js             Responders per star, line of sight (seen?), spawning/culling, roadblocks, heli
    Arrest.js             Inspector tickets, the bust meter, busted (fine, respawn, clear)
    Traffic.js            Ambient AI cars, honking, car-following, the Ibn Gabirol jam, carjack release
    Pedestrians.js        Sidewalk walkers: stroll, flee, knocked down, get up angry
    Unlocks.js            Kombina shop purchases (pure): tier + points gates
    Wallet.js             The crew's shared shekels (pure): earn, spend, fines; 'money:change'
    Stores.js             Food at kiosks, clothes / gear at mall counters, garages: menu overlay (pauses; 1–9 buys); outfits are kept
    Garage.js             Repairs, upgrades (engine / tires / armor), paint, a car of your own per crew member
    Jobs.js               Job boards: courier runs, taxi fares, falafel shifts (small generated missions that pay cash)
    Safehouses.js         The crew's homes: bed (heal, save, wake up here), wardrobe, locker (ammo), phone (switch to the owner)
    Planes.js             Flyable planes at Ben Gurion: flight keys, stepping every plane, tow back (R)
    Highway.js            Fuel pumps (F: ₪60 = patch-up + a minute of extra speed), speed cameras (fines), checkpoints (manned in turns), the airport gate's boom
    roadRules.js          PURE: camera checks / fines, checkpoint cycles and verdicts
    queueLine.js          PURE: a queue (serve the front, move up, join at the back, drop out)
    CableCar.js           The Hermon cable car at run time: F at a station boards the waiting cabin (on foot, not while wanted), the rider is its driver
                          (a pseudo-vehicle, hidden inside), steps off on arrival; the cabins also shuttle on their own; drawn interpolated
    cableShuttle.js       PURE: the two-cabin jig-back shuttle (rest / move, eased speed profile, cabins always opposite, auto-departure)
    Airside.js            Ben Gurion's restricted aircraft zone → ★5 at once (not while flying); enter toasts for the bases and the sled run
  data/
    controls.js           PAD (dead zone, camera speed, rumble), PAD_MAP per context, TOUCH sizes, TOUCH_BUTTONS, TOUCH_TAPS
    vehicles.js           Vehicle specs (tunable numbers live here); a spec with a `design` takes length / width / height / wheel size from it
    vehicleDesigns.js     DESIGNS (each body's proportions: wheelbase, ground clearance, belt / hood / roof lines, glass, light and grille styles),
                          LIVERY colors, TRAFFIC_MIX (spec → weight) + pickTraffic
    spots.js              Pickup types and where pickups / drones / the guard are
    police.js             WANTED (heat, crimes, warnings, cooldowns), RESPONSE per star, POLICE (delays, speeds, bust), DRONES (warn, ticket gap), TRAFFIC, PEDESTRIANS
    interiors.js          INTERIOR (kit sizes, ranges, fade), INTERIORS (each mall: door, size, gallery, style), INTERIOR_STYLES (colors)
    unlocks.js            Shop items (cost, tier) and their effect numbers
    events.js             World-event and hazard tuning
    missions.js           MISSIONS (steps, givers, rewards), DIALOGUE timing, missionPlaces(layout)
    weapons.js            WEAPONS (kind, cooldown, damage/push/stun, ammo, pickups), WEAPON_FX limits
    graphics.js           GRAPHICS: quality levels, exposure, fog, sky, bloom, env-map strengths, dusk emissives; load / save / next quality
    surfaces.js           SURFACES (tile, roughness, bump, env, palette per PBR surface), BIOMES (gravel line), PALETTE_SOURCES, the texture manifest's parser
    assets.js             Imported model list, NPC_MODELS per role, WOMEN_MODELS, which vehicle / protagonist uses which model, PERSON_ANIM (clips, strides, hysteresis), OUTFIT (tints, uniforms, LOD),
                          PROTAGONIST_LOOKS (Daniel's courier cyan, Hezi's silver hair) + GEAR (aviators, mustache, courier box)
    economy.js            MONEY (income, fines), ITEMS (food, clothes, gear, garage work), STORES, jobBoards, job pay
    houses.js             HOUSES (each safehouse room: door, owner, style) + FURNITURE (sizes, perks)
  ui/
    Hud.js                Health, crew strip, ability panel, Kombina, speedometer, prompts, toasts, vignettes
    TouchControls.js      Floating stick (left), camera drag (right), context buttons, HUD pieces that are buttons, the "turn the phone" hint
    PauseMenu.js          Pause buttons: resume, controls, sound, graphics, full screen, install, new game
    appShell.js           Service worker start, install prompt (and where iPhone hides it), full screen + landscape lock
    controlHints.js       PURE: rewrites "F — …" hints for the controller (△ — …) or touch (the prompt is the button)
    strings.controls.he.js  Controller / touch help, menu, install text (HE.controls)
    viewModel.js          Game state → plain object the Hud renders
    Shop.js               Kombina shop overlay (K; pauses the game; 1–6 buys)
    strings.he.js         Player-facing text (Hebrew)
    strings.missions.he.js  Mission titles, objectives, phone-chat dialogue, speakers
    strings.world.he.js   Region / street / area names, weapon names, weapon + hazard + King + police-warning toasts, the King's lines,
                          interior names, prompts and shop signs; Haifa signs, [מצונזר] signs, base / airside / resort signs and toasts (merged into HE)
    strings.economy.he.js Money, stores, jobs, safehouses and planes (merged into HE)
    WeaponHud.js          Weapon panel (bottom-right on foot) and the crosshair projected from the aim ray
    Dialogue.js           Phone-chat overlay (typing dots, per-line timing, Enter skips)
    labelLayout.js        PURE: places the big map's names inside the canvas and off each other
    strings.roads.he.js   New regions, highway signs / toasts, the pastry queue's lines, Terminal 3's boards, mall banners (merged into HE)
    strings.expansion.he.js  The expansion's streets, areas, signs, kiosks and region labels (merged into HE)
    strings.cable.he.js   The cable car's prompts, toasts, signs, area / region / vehicle names (merged into HE; HE.cableCar)
  strings.graphics.he.js  Shop signs on ground floors, quality toasts, the O help line (merged into HE)
    Minimap.js            Rotating mini-map + big map (M); mission icons pinned to the rim; Petah Tikva redacted only while you're inside (🦖 👽 🛸 🌋 on top; its big-map label is "פתח תקווה" from outside), base outlines 🪖, the airside dashed red, jet-skis 🚤
  audio/
    Sound.js              Synthesized Web Audio: engine, e-bike, siren, rain, one-shots from bus events
/assets/models/           cars/*.glb (Quaternius, CC0), people/*.glb (protagonists; M_* men, W_* women, Swat, Soldier, King) + anims.glb / anims_w.glb; _src/ = the original FBX files
/tests/index.html         Browser test runner for physics + layout (no framework)
/tests/phase3Tests.js     Wanted, road graph, AI driving, vehicle contacts, unlocks, sidewalks
/tests/phase4Tests.js     Landmarks, crater ramp, flood / kayak, desert surfaces, locations
/tests/phase5Tests.js     Mission runner, mission places + text, save round-trip
/tests/phase6Tests.js     Regions + landmarks, Carmel climb, Hermon ice, Dead Sea float, arsenal, ballistics, interpolation + gait/NPC data
/tests/phase7Tests.js     Interiors (doors, spawns, free zones, escalator), police warnings / cooldowns / slower responders
/tests/phase8Tests.js     Wallet, stores, jobs, safehouses, airport + Be'er Sheva, plane take-off / landing
/tests/phase9Tests.js     Sunken Ayalon levels + bridges, Ayalon → Haifa route, airside ★5, Petah Tikva, bases, resorts, walking into walls, teleport spots
/tests/phase10Tests.js    Petah Tikva outside vs inside (boundary, overhead, hysteresis, the visibility toggle), hidden layer stays inside, acid-rain damage
/tests/phase12Tests.js    Building styles per region (deterministic, varied, penthouses inside), street details off the roads, quality / dusk settings
/tests/phase13Tests.js    Road lines on the asphalt, guardrails beside (not on) the hill highways with the overlook gap, talus off roads / water, crater props on the ground, no kinks across hill roads
/tests/phase14Tests.js    Expanded bounds, the new towns / POIs (names, teleports, landmarks, location names), Route 90 Dead Sea → Hermon and Tel Aviv → Be'er Sheva on the road graph, nature off roads / spawns / landmarks, small hills never under a road
/tests/phase19Tests.js    Controller mapping per context, dead zone, menu repeat, raw Sony order, injected input, hints per device, the app manifest + pictures
/tests/phase18Tests.js    The Hermon cable car: stations by the lodge and the peak (not buried), pylons on the ground, cabins clear of the slope, off roads / other colliders, the shuttle ride + arrival, teleports, icon, text
/tests/phase17Tests.js    Elevation hierarchy (Hermon above the tallest tower; Carmel / Jerusalem in the tall towers' range), the raised cities (streets, houses, wall, shrine
                          on the plateaus; climbs from sea level to the top; the foot roads stay low), road grades (climbs ≤ 0.31), the Bahá'í Gardens' terraces + stair + shrine, Hebron Road + the Western Wall + plaza, map icons / labels
/tests/phase16Tests.js    PBR surface specs + palettes, the texture manifest (safe files only; listed files exist), the gravel biome, Jerusalem's stone city, fog depth + exposure, reference-photo palette sampling
/tests/phase15Tests.js    Every road end classified (no open ends), dead ends signed + solid, no invisible barriers, new links on the road graph; vehicle designs in proportion and matching their specs, the traffic mix; Yom Kippur bike theft (nearest bike, the kid flees, parked bikes)
/tests/phase11Tests.js    Ramon / Jerusalem / Kinneret, no cliffs on the new roads, crater kicker launch, stops + cameras + checkpoints off the lanes, the airport fence's one gap, road rules, smooth Ayalon + flood current / floating, label layout, mall decor + terminal shops, the queue
/tools/devserver.py       No-cache static dev server (also accepts PUT of .glb under assets/models/ from localhost, for the converter)
/tools/convert-models.*   One-time FBX → GLB converter page (open /tools/convert-models.html, press Convert)
/tools/sample-palette.html  Reference photo → surface palette (k-means in tools/paletteSample.js, pure); nothing is uploaded
/assets/icons/            App icon (icon.svg = the source; PNGs drawn from it) and the install screenshots
/assets/textures/         Optional local texture overrides the game loads (manifest.json lists them; README.md)
/references/              Reference photos the game never loads: textures/ (surface close-ups), places/ (streets, hills, landmarks); README.md
```

### Architecture rules
1. **Simulation is separate from rendering.** `physics/` and `world/*Layout.js` are pure JS (no `three`, no DOM). Entities own a body (pure) and a view (Three.js) and copy body → view once per render.
2. **Data vs. logic.** Stats, strings, layout parameters live in data files. No Hebrew text or magic tuning numbers inside logic modules (use a `CONFIG` object at the top of the module if a value is local).
3. **Systems communicate via `EventBus`** (`'vehicle:crash'`, `'vehicle:enter'`, `'wanted:changed'`, …).
4. **Fixed timestep 1/60 s** for all logic. Crew bodies and vehicles are drawn interpolated between their last two steps (`keepPrev` / `drawPose` in core/math.js, `game.alpha`), and so is the camera target, so movement doesn't stutter on fast screens.
5. **Performance:** share geometries/materials; use `InstancedMesh` for anything repeated more than ~20 times (trees, lamps, windows details, cones). Target 60 fps on a mid laptop. Shadows from a single directional light that follows the player.
6. Files stay under ~300 lines. Named exports only. No globals except `window.__game` on localhost (debug).

### Coordinate conventions
- **1 unit = 1 meter.** Y is up. Ground plane is X (east) / Z (south).
- A heading angle `θ` means forward = `(cos θ, sin θ)` in (x, z). Increasing `θ` turns **right** (clockwise seen from above).
- Models are built facing **+X**; a mesh's `rotation.y = -θ`.
- Physics happens in 2D (x, z) plus a separate `y` for height/jumps.
- **Slopes and bowls:** a pad may carry `slope:{axis, from, to, y0, y1}` (its height runs linearly; `launch` marks a jump kicker that throws cars off its end).
  The Ramon crater is a terrain `bowl` (the one shape below 0, with a raised lip). Colliders on hills that have a `base` use `abs: true` (absolute heights).
- **Two levels** (the sunken Ayalon under its bridges): ground is single-valued except for `deck` pads, which count only for
  movers already within `LEVELS.deckReach` (1.5 m) of the deck; boxes with a `base` (bridge railings) don't block anything
  `LEVELS.headroom` below them. Movers pass their own y (`groundHeight(x, z, fromY)`, `resolveCircle(…, feetY)`);
  car contacts and the AI ignore things on the other level. Traffic spawned on the Ayalon starts on the trench floor.

---

## 3. Visual Style

- **Stylized low-poly**, flat shading, chunky readable shapes, bright saturated palette.
- **Bright Israeli sunlight:** strong warm directional sun, light-blue hemisphere fill, soft distance fog with a hazy sky. Shadows on.
- Tel Aviv "White City": white/cream Bauhaus boxes with balconies, solar water heaters (dud shemesh) and AC units on every roof, ficus trees, street lamps, kiosks.
- Iconic landmarks as simple primitives: Azrieli = cylinder + triangular prism + box towers; the Bursa crater = a pit with an endless fence and cones; white plastic garden chairs everywhere.
- Cars are boxy and slightly beat-up (mismatched door panel, missing hubcap).

### 3.1 Graphics settings (`src/data/graphics.js`)
- **Pipeline:** `WebGLRenderer` with ACES filmic tone mapping (`GRAPHICS.exposure`), sRGB output, `PCFSoftShadowMap`.
  One hemisphere light plus one sun. The sun's shadow box is fitted around the player: it sits `shadowAhead` × its half-size ahead of the camera's view and is snapped to whole shadow texels in the light's own space, so edges don't shimmer.
  `FogExp2` (`fog.density`) melts into the sky dome's horizon haze. The sky dome (`render/Sky.js`) has a gradient, fbm clouds and an HDR sun disc.
  A copy of the sky is turned into the PBR environment map (PMREM, rebuilt at most every `sky.envEvery` s while a mood fades). `env.*` sets how strongly glass, water, cars, facades and roads reflect it.
- **Quality toggle — O** (saved in localStorage `sgd.quality`, default `medium`):

  | | pixel ratio cap | shadow map | shadow box (half) | bloom | MSAA | clouds |
  |---|---|---|---|---|---|---|
  | low | 1 | 1024 | 48 m | — | — | — |
  | medium | 1 | 2048 | 64 m | ✓ | 2× | ✓ |
  | high | 1.5 | 4096 | 84 m | ✓ | 4× | ✓ |

  With bloom on, frames go RenderPass (half-float, MSAA) → `UnrealBloomPass` (strength 0.42, radius 0.55, threshold 1.05, at half resolution) → `OutputPass` (tone mapping + sRGB); without it the renderer draws straight to the screen.
  Only HDR-bright pixels bloom: lamps, headlights, brake lights, traffic signals, lit signs, lava, UFOs and the sun. Pixel ratio is the most expensive knob (fill rate); most of the remaining frame cost is draw calls.
- **Moods:** `setMood(sunset, rain, toxic)` blends the sky, clouds, fog, sun, hemisphere light and `setDusk(duskLevel(...))`. That last call drives every material registered with `registerDusk`: lit windows (facade emissive maps), street lamps, headlights, shop signs and bus-stop ads. Petah Tikva's toxic green is a mood like the others.
- **Procedural textures** (canvas, tile seamlessly; `render/textures.js`, `render/facades.js`):
  - Roads: asphalt with grain, a repair patch, cracks, glossy raised tar snakes and oil stains (color + roughness + bump), plus a broad
    "macro" brightness noise read at ~1/11 the scale (`macroVariation`, one extra fetch) so the 8 m tile never repeats visibly.
  - Sidewalks and plazas: gray concrete pavers and pale stone plaza tiles.
  - Roofs and road paint: whitewashed roofs and worn road paint.
  - Jerusalem stone: warm chiseled limestone blocks (tooled faces, weathering, deep mortar) on the old wall, towers, gate and the city's facades.
  - Ground: grass with clover, dry patches and bare soil (north / center), terra-rossa soil, rippled dune sand, and Negev gravel
    (hamada: dark varnished pebbles on brown grit) south of `BIOMES.gravelFromZ`; a rock detail map on the hills.
- **PBR surfaces** (`data/surfaces.js` → `render/pbrSurfaces.js` + `render/surfaceTextures.js`): asphalt, sidewalk, plaza, jerusalemStone, grass,
  soil, sand and gravel are **one cached `MeshStandardMaterial` each** (`surface(key)`; `materials()` hands them out as `M.asphalt`, `M.gravel`, …),
  shared by every chunk, road and building. Each spec holds its tile size (m), roughness, metalness, bump depth, env strength, macro variation
  and a `palette` the canvas generator draws from. Maps are `map` + `roughnessMap` + `bumpMap`, `RepeatWrapping`, anisotropy raised to the
  GPU's max (capped at 8) by `tuneAnisotropy` once the renderer exists. Clones (double-sided ramps, polygon-offset decals) go through
  `cloneSurface`, which keeps the macro shader and follows overrides. Ground albedos are kept low (grass, gravel): under the noon sun + ACES a
  mid-tan texture washes out to white. `surfaceStats()` counts the materials / textures (8 / 24). Measured: no frame cost over the old Lambert ground.
- **Local textures and reference photos** — two folders, both optional:
  - `assets/textures/` = **images the game loads**. List them in `assets/textures/manifest.json`
    (`{"asphalt": {"map": "a.jpg", "roughnessMap": "r.jpg", "bumpMap": "h.png", "normalMap": "n.png"}}`). Only listed files are fetched (no 404s),
    `parseManifest` keeps only known surfaces / slots / plain file names. `loadTextureOverrides` swaps them into the cached materials after start-up;
    a missing or broken file keeps the procedural map. Use only tileable images we may use (own photos or CC0).
  - `references/` = **photos the game never loads**: real Israeli places and materials that guide the look (`textures/` close-ups, `places/` streets,
    hills, beaches, landmarks). Name them `<surface-or-place>_<note>.jpg`. Colors: `tools/sample-palette.html` (k-means in `tools/paletteSample.js`)
    turns a photo into a surface `palette`; paste it into `SURFACES` and record the file in `PALETTE_SOURCES`. Proportions / light / layout:
    when the user shares or names a photo, read it and change the matching data (building styles, `GRAPHICS` sun / fog / sky, `TERRAIN_PAINT`,
    a region's layout), and say which numbers changed. Photos with people, plates or real brands never become textures. See `references/README.md`.
  - Water: tileable normals that drift. Each sea has its own color: Mediterranean, Kinneret, Dead Sea (milky, calm) and Red Sea.
  - Cars: clearcoat metallic paint, glossy tinted windows, headlights, brake lights that bloom, and a soft contact shadow under every vehicle.
- Curbs: red-white near junctions, blue-white on some runs (paid parking), plain gray concrete elsewhere.
- Street details (`layout/streetDetails.js`, no random stream):
  - Traffic lights on two corners of every flat city crossing (two-phase green → amber → red).
  - Bus-stop shelters mid-block.
  - Bollards flanking the crosswalk ramps.
  - Washingtonia palms with ringed trunks and dry-frond skirts.
  - Repeated models go through `mergeParts` (one instanced mesh per material).
- **Hills** (`render/TerrainMesh.js` + `render/terrainPaint.js`): smooth-shaded heightfields (cells: ridges 2 m, the Hermon 4 m, the crater 2 m;
  alternating diagonals), every vertex on the physics ground. Natural ground is painted per vertex from terrain height, slope and value noise
  (`TERRAIN_PAINT`): the Hermon has earth and scrub at the foot, a noisy snow line at ~13 m and gray rock on the steep faces (snow-dusted up high),
  layered dark rock ribs on the high faces above 85 m and a bright snow cap above ~185 m (summit 285 m);
  the Carmel has green fields, maquis and red soil on the mid-slopes and banded scrub-rock on steep faces; the Jerusalem hills have terra rossa, olive scrub
  and pale limestone terrace bands; Makhtesh Ramon has sand on the rim, warped red / ochre / purple strata on the walls, talus at their foot and a mottled floor.
  Each hill blends into the flat ground over its lowest 1.2 m. Under the roads the mesh sinks 0.12 m.
- **Road dressing** (`layout/roadDressing.js`, pure, no random stream, after the street details → `roadDressingModels.js`):
  - On the hills every road is its own draped asphalt strip that follows the ground (sampled every 1.5 m). East–west strips leave the crossings
    to the north–south ones, so they never overlap. Highways get gravel shoulders where nothing else is beside them. Dashes and edge lines are draped too.
    All are drawn with polygon offset (no z-fighting) and sample the ground just inside their edges, so they don't climb the curb.
  - Edge (shoulder) lines on every highway, and stop lines before the crosswalks on the approaching half of each city arm (flat crossings, arms that exist).
  - Two soft wheel-wear tracks in every lane (transparent, depth-write off), off the crossings and the Ayalon floor.
  - Guardrails along the hill highways (Highway 1 over Jerusalem, Route 40 into the crater, the Hermon road, Route 70), where the shoulder drops
    more than 0.8 m within 5 m or the road climbs a slope. They leave gaps wherever a pad, collider or road lies within 5 m (the Ramon overlook, the old city).
    Each is drawn as posts every 2 m with a galvanized beam that follows the slope, and is solid as 4 m `guardrail` colliders (absolute heights).
  - Talus: boulders where a gentler foot meets a steeper face, rare outcrops on steep faces, and a scree fan below the big ones. Sizes come from `lotHash`,
    colored per region and sunk into the slope; those ≥ 1 m are solid `rock`s. They stay off roads (3 m), water, built pads and colliders.
  - Curbs on the hills stand on the slope at the road's edge (they used to be skipped).

### 3.2 City building styles (`src/world/buildingStyles.js` → `buildingModels.js`)
Each building's style comes from its region and a hash of its lot (`lotHash`), never from a random stream, so layouts, colliders and footprints are unchanged; only what's drawn varies.
Facade textures cover 4 bays (12 m) × 4 floors; each building gets its own wall tint, bay offset and floor offset, so neighbors never line up as clones.

| Region | Styles | Details |
|---|---|---|
| Tel Aviv | **Bauhaus** (White City: cream stucco, ribbon windows, a "thermometer" stair window) · **1970s–80s blocks** (plaster, roller shutters / תריסים half down, AC units, concrete floor bands) · **modern** (8+ floors: big glazing, glass rails, stone piers) · glass curtain-wall towers on the Ayalon | Bauhaus: pilotis ground floor (קומת עמודים) with columns and a front-garden hedge, curved balconies with solid parapets and rounded corners, or strip balconies. 70s: enclosed "sukkah" balconies, setback penthouse, ground-floor shops. Everywhere: lit Hebrew shop signs and awnings, roof parapets, black water tanks, TV antennas, solar heaters |
| Haifa | **Carmel stone** (pale ashlar, arched windows with keystones, green wooden shutters) · **brick** at the port / lower town (steel multi-pane windows, concrete lintels) | Stepped (setback) roofs on the Carmel, wrought-iron balconies, red tile roofs in the lower town |
| Be'er Sheva | **ochre limestone** (small, deeply recessed windows, sun fins) · **Brutalist** board-formed concrete (campus, housing blocks) | Arcades (קולונדה) on the old city's ground floors, roof pergolas, the campus on pilotis |
| Jerusalem (the plateau, x 345…478, z −130…330) | **Jerusalem stone** (chiseled limestone ashlar from the shared `jerusalemStone` palette, tall arched windows, dark iron shutters, string courses) | Stone arcades and shops on Jaffa Road, iron balconies, pergolas; the old wall / towers / gate in the same stone |
| Elsewhere | 1970s blocks; Eilat hotels modern / 70s | — |

Ground-floor features (pilotis, shops, arcades) only go on flat lots; tile roofs carry no roof gear; penthouses stay inside the footprint (roof items outside them drop to the terrace).

---

## 4. Language, RTL & Tone

- All **player-facing** text is Hebrew, in `src/ui/strings.he.js` (missions: `src/ui/strings.missions.he.js`). Code, comments and identifiers are English.
- `<html lang="he" dir="rtl">`. Numbers inside Hebrew text → `<bdi>`. In-world 3D text (street signs) uses canvas textures with `ctx.direction = 'rtl'`.
- Font stack: Rubik / Heebo / Assistant (self-host later in `assets/fonts/`), falling back to Segoe UI / Arial.
- **Tone:** affectionate insider satire of everyday Israeli absurdity — bureaucracy, traffic, real estate, delivery culture, "kombina". Punch at institutions and situations, not at ethnic, religious or minority groups. No real living public figures. Real places are fine as settings; real brands only as generic parody (e.g. "the pizza crater", "white plastic chairs") — no logos.

---

## 5. Game Design

### 5.1 Setting — the map
One continuous, stylized (not geographically accurate) map, divided into districts:

| District | Landmarks / gameplay hook |
|---|---|
| **Tel Aviv – Center** | Dizengoff Square with a colorful kinetic fountain, Dizengoff Center mall, Meir Park, Rothschild Blvd (tree-lined median, kiosks) |
| **Tel Aviv – Azrieli** | Round / triangular / square towers; rooftop helipad for late missions |
| **Ramat Gan – Bursa** | Diamond Exchange towers; the **eternal fenced construction crater** (a pizza-chain tower that never got built) — hazard zone and hideout |
| **Highway 1 / Ayalon** | Map spine, sunk 5 m into a concrete trench (retaining walls, parapets) between Arlozorov and Gordon, which cross on bridges (Frishman too); smooth sloped ramps at both ends (median lamps kept clear of the bridges). North it runs on to the airport road and Highway 2 to Haifa (sweeping corners, green signs). Lined with tall glass towers (the urban canyon). Permanent jam; the flood fills the trench (Rain Flood) |
| **Ben Gurion Airport** | Terminal 3 (enterable: check-in with queue ropes, security, departures / arrivals boards, a moving baggage belt, gate seating, a duty-free, a coffee shop, a travel-gear shop, a coffee cart; a **boarding gate** door out onto the apron), tower, hangar, parked airliners, flyable planes; a **perimeter fence** around the airside with one guarded **service gate** (x 405; the boom lifts as you come) and the boarding gate as the two ways in; the **airside** (runway + apron, red line and ⛔ signs) = instant ★★★★★ |
| **Ramon Crater** | On Route 40 between Be'er Sheva and Eilat (Route 12 runs east to Route 90): a 16 m deep bowl with banded cliffs, the road winds down to the floor, an overlook with binoculars and a kiosk, three dirt jump lines (kickers launch you) |
| **Jerusalem hills** | The city stands on an 88 m plateau. Highway 1 reaches its foot, and **העלייה לירושלים** (x 368, ≤ 0.30, guardrails, the checkpoint) climbs the west face to **שדרות הרצל** and Hebron Road. The bypass runs round the north foot to the Dead Sea. On top: the stone old city (Jaffa Road, an old wall with a gate and towers, a white string bridge over **רחוב המלך ג'ורג'**), Hebron Road (דרך חברון) with stone houses on to z 330, and the **Western Wall** (הכותל המערבי: a 19 m ashlar wall over a stone prayer plaza with steps, a partition, chairs). The 122 m Jerusalem hills rise beyond |
| **Kinneret (Galilee)** | On Route 70 between Haifa and the Hermon: a lake with a beach, promenade and fish kiosk, a pier with a jet-ski and a kayak, boats on the water |
| **Highway stops & hazards** | Gas stations on Route 90, Route 40 and the Hermon road (F at a pump: refuel / wash / patch up, ₪60, faster for a minute; a kiosk); **speed cameras** (90 km/h: a flash and a fine), **checkpoints** manned part of the time (cones, a police car, an officer: wanted = spotted, too fast = a crime, otherwise a wave) |
| **Petah Tikva — the Censored Zone** | Between Route 6 and the airport road. **From outside** (highways, nearby cities, flying overhead above 40 m) it's an ordinary sunny city: plain apartment blocks, blue street signs, an ordinary billboard, normal traffic. **Crossing the boundary** (on foot, driving, or flying low; leaving takes 6 m past the edge, so no flicker) glitches the screen and reveals it over ~1 s: a dark toxic-green sky, light and fog; lime-green **acid rain** (3 HP every 2.5 s out in the open; a vehicle keeps you dry); two **volcanoes** rise where two apartment blocks stood (smoke, embers, eruptions, lava rivers that burn feet); **dinosaurs** roam the streets (a T-Rex that stomps at anything, raptors that chase people on foot, a grazing long-neck); **aliens** stroll the sidewalks and wave; **UFOs** hover, one with a tractor beam. Plus black redaction bars, mosaic blocks, "[מצונזר]" signs, a scrambled billboard and a welcome arch. The HUD label goes black + "מסווג" and the mini-map shows a redacted block, only while inside. Leaving restores the blue sky, stops the rain and hides it all again. Everything hidden stays inside the boundary, so it can't be seen or bumped from outside |
| **Army bases** | Negev (east of Be'er Sheva, off Route 25: hangar, helipad, trucks, APC, camouflage nets) and Hermon (west slope, off the Hermon road: snow-roofed barracks, radar dome, antennas). Fenced, watchtowers, a gate with a guard booth; generic, no insignia |
| **Be'er Sheva** | Old city, the Heat Mall (enterable), the campus lawn, the Thursday market, the Turkish station + locomotive, the water tower |
| **Dead Sea / Desert** | Off-road: sand, salt flats, sinkholes, RZR buggy; you float on your back in the salt water; the mud spa hotel |
| **Tel Aviv – Coast** | The Mediterranean (its own sea, incl. Haifa Bay; separate from the Dead Sea and the Red Sea); Highway 2 along the beach: hotel row on the promenade, sand with umbrellas and lifeguard towers, the Mediterranean; Dizengoff Center (two wings + glass bridge + spiral ramp) |
| **Haifa** | The city (Carmel Center, שדרות הכרמל, Moriah) on a 100 m plateau. **דרך הים** climbs from Highway 2 along the south shoulder and **שדרות הנשיא** turns north into the city (≤ 0.30). The port with container stacks and cranes and the lower town are at sea level, with wild boars around. The **Bahá'í Gardens** (הגנים הבהאיים) run down the west face on Hanamal Street's axis: 13 terraces, a steep central stair, mirrored lawns and beds, cypresses, and the golden-domed shrine halfway up. The 125 m Carmel crest north of the city sits on the same high ground |
| **Mount Hermon** | Top of the map, a 285 m summit (Tel Aviv's tallest tower is 182 m) with rock ribs and a snow cap; on its shoulder: snow, ice patches on the road (cars slide), ski lodge and a working ski lift; the **cable car** (רכבל: two red cabins from a station beside the lodge, 44 m, up the face on 7 pylons to a summit station and a viewing deck at 285 m, ~32 s); an icy sled run, snowmen, sleds, ski racks, snow piles, avalanche signs, a hot-cocoa kiosk (a food store) |
| **Route 90 / Arava** | Sinkholes that open right in front of you; rocks and acacias |
| **Route 90 north / Jordan Valley** | From the Dead Sea a link (x 540) and a connector (z −150) around the airport fence join Route 90 north along the eastern border (x 672) up to Route 99 (z −860), which runs west to the Hermon road: guardrail on the border side, lane markings, green signs, a speed camera and a part-time checkpoint |
| **Sharon** (z −200…−640, between Tel Aviv and Haifa) | **Herzliya**: the marina (walkable breakwaters, docks, yachts, a lighthouse, cafés), Sokolov St. **Kfar Saba**: Weizmann Blvd's green median (lawn, path, ficus, benches). **Ra'anana**: Ahuza St. cafés, a park with a lake and a fountain jet. **Netanya**: towers on Herzl St., a sandstone cliff with a railed promenade, Independence Square (fountain, palms, shops, a kiosk) on top. **Hadera**: the power plant, four 82 m red-white chimneys seen from far away, a coal pier, a eucalyptus grove. **Caesarea**: aqueduct arches on the beach, a Roman theater, fallen columns, the harbor walls, a members-only golf course |
| **Shfela** (z 250…470, Tel Aviv → Be'er Sheva) | **Rishon LeZion**: Cinema City (סינמה סיטי; a plain lit sign, no logo) with a full parking lot and a ₪45 popcorn kiosk; Herzl St. stops in roadworks. **Rehovot**: the science campus (accelerator tower, dome), a citrus grove. **Ashdod**: towers, a beach promenade with umbrellas and lifeguards, a port with container stacks and two cranes. Highway 2 runs on south, **Route 40** north–south to Be'er Sheva, Route 35 across; **the Pundak** (gas station, restaurant, truck lot) on Route 40 |
| **Western Negev** | A desert camp (tents, camels, a fire), three rocky wadis, an observatory on a 14 m hill (dirt track up from Route 40), three sand-dune jump lines with kickers |
| **Countryside** | No bare ground: small hills (meadow in the green north, dunes and rocky desert hills in the south), Mediterranean trees, pines, olive groves, bushes, sabra cacti, eucalyptus, citrus; desert scrub, cacti, acacias and boulders. All instanced, all solid where big, and kept off roads, runways, pads, spawns and landmarks |
| **Eilat** | Boardwalk with kiosks, the beach and the Red Sea, the No-VAT Mall, hotels, the Taba border gate; loungers under umbrellas, smoothie / souvenir stalls, a wooden pier with two rideable **jet-skis**, moored boats and a banana boat |

The map is 1 m = 1 unit, x ∈ [−330, 700], z ∈ [−1450, 1450] (north is −z; it was ±1250, and every older coordinate stayed where it was). Highways connect everything:
Highway 2 (coast, north to Haifa), Route 70 (Hadera → Hermon road, at the Carmel's foot), Highway 1 (Tel Aviv → Dead Sea, round Jerusalem's foot; the climb branches up), Route 90 (Dead Sea → Eilat).
Highway 2 also branches east at the airport road (z −190) to Route 6 and the Ayalon; Route 25 runs to Be'er Sheva.
Regions added after Phase 4 draw from their own random stream so the Tel Aviv layout stays byte-for-byte the same
(ctx2 / ctx3 for Phase 6+, ctx4 = seed + 3000 for Petah Tikva, the bases and the resort extras, ctx5 = seed + 4000 for Ramon, Jerusalem, the Kinneret and the highway stops, ctx6 = seed + 5000 for the expansion's roads, towns and the western Negev,
and seed + 6000 for the countryside fill (layout/nature.js), built last so it sees everything else).
RoadGraph joins two collinear roads whose ends touch (Route 90's link → Route 90; Highway 2 / the Ayalon → their southern extensions).

### 5.2 Protagonists (press **C** to cycle)
Each keeps their own position, health, vehicle and cooldowns while inactive. Switching = the camera flies up and over to the other character with a messaging-app-style "typing…" transition.

| | **Avi "The Shark" Buzaglo** — אבי "הכריש" בוזגלו | **Daniel "DJ" Cohen** — דניאל "די-ג'יי" כהן | **Hezi Twito** — חזי טוויטו |
|---|---|---|---|
| Background | Ex-TAMA 38 contractor | Delivery courier on an e-bike, with Chop, a tiny furious pinscher | Unhinged ex-pilot, permanently "in flight mode" |
| Default vehicle | Gray 2008 Mazda 3 | E-bike | On foot / RZR buggy |
| Ability | **Kombina Call**: spawns roadworks (cones, barriers) behind him to block pursuers | **Courier Stealth**: with the blue delivery bag on, guards and checkpoints ignore him (breaks if he runs, attacks or is seen on camera) | **Flight Mode / Rage**: throws white plastic garden chairs — stun NPCs, damage cars, one-hit police drones |
| Cost | Kombina meter | Timer + cooldown | Rage meter (fills when hurt / stuck in traffic) |
| Passive | Cheaper bribes | Chop barks to reveal nearby enemies | Faster on foot, less fall damage |
| Look | Hi-vis worker, gold chain | Bright cyan courier jacket, dark pants, white sneakers, a cyan thermal delivery box on his back (glows during Courier Stealth); generic, no logo | Older: silver hair and beard, gray mustache, gold aviators |

### 5.3 Controls
| Key | On foot | In vehicle |
|---|---|---|
| W A S D / arrows | Move (camera-relative) | Throttle / brake-reverse / steer |
| Shift | Sprint | — |
| Space | Jump | Handbrake / drift (long drifts earn Kombina) |
| F | Enter nearest vehicle / bribe the gate guard; with nothing to interact with, **fire** (hold for the rifle / amba) | Exit |
| Left click (mouse-locked) | **Fire / swing** the current weapon (hold for automatic weapons) | — (no shooting from vehicles) |
| Right click / V | Chair selected: **throw** a chair from the crew stash | — |
| Q / Shift+Q | Next / previous weapon | — |
| 1–8 | Fists · Pistol · Rifle · RPG · Chair · Amba sprayer · Shakshuka launcher · Beach speaker (if owned) | — |
| E | Character ability (Hezi: throw a chair where the camera looks) | Ability (Avi, Daniel) |
| Mouse (click to lock) | Orbit camera | Look around (auto-returns behind car) |
| C | Switch character (camera flies over, "typing…"; not while wanted) | same |
| R | Tow truck: returns your vehicle to its spot | same |
| K | Kombina shop (game pauses; 1–6 buy) | same |
| F next to a slow AI car | Carjack (a crime; police cars too) | — |
| F at a mall / café door (כניסה sign) | Go in (fade; on foot, not while wanted); F at the entrance inside = back to the street | — |
| F at a mission beam | Start the mission (the giver's character only; not while wanted) | — |
| Enter | Skip the phone-chat dialogue | same |
| F at a kiosk / store counter / garage | Buy with ₪ (menu overlay; the game pauses; 1–9) | Garage: drive onto the pad |
| F at a job board | Take a paid job (courier, taxi, falafel shift) | — |
| F at home (bed / wardrobe / locker / phone) | Rest + save / change clothes / restock / call another crew member over | — |
| F at a gas-station pump | Fill up your car parked next to it: ₪60, patch-up + faster for a minute | Same, stopped at the pump |
| F at Terminal 3's boarding gate | Out onto the apron (airside: ★★★★★); F at that door outside = back in (not while wanted) | — |
| F at a mall cart / kiosk booth | Buy (coffee, pastries, gear…) | — |
| F at a cable car station (Hermon) | Board the cabin waiting there (on foot, not while wanted): it rides to the other station by itself and you step off (summit: the viewing deck); while it's away the prompt counts down | Riding: F / C do nothing (a toast); the camera sits back and above |
| In a plane | — | W / S throttle, ↑ / ↓ pitch, A / D bank (steer on the ground), Space brake, F out (on the ground, slow), R tow back. You can board and take off while wanted (even ★★★★★); the police keep chasing |
| M / N | Big map / mute | same |
| O | Graphics quality: low → medium → high (saved) | same |
| H / Esc or P / `` ` `` | Help / pause / debug overlay (in pause: Delete twice = new game) | same |
| T / Shift+T (debug on) | Teleport to the next / previous region (with your vehicle): TLV center → beach & hotels → Dizengoff Center → Bursa → airport → Petah Tikva → Haifa → Kinneret → Hermon → Hermon base → Jerusalem → Dead Sea → Be'er Sheva → Ramon crater → Negev base → Eilat → Eilat pier, then the expansion's towns and stops (Herzliya … observatory, in REGIONS order) | same |
| G (debug on) | Every weapon, full ammo, full chair stash | same |
| Y (debug on) | Start the next world event (Pastry Queue → Rain Flood → Yom Kippur) | same |

### 5.3b Controller and phone
The last device used decides the hints, the help list and the layout (`input.mode`). New player text that names a key keeps the "F — …" form, so `hintText` can rewrite it.

| Controller (PlayStation names; any standard pad works) | On foot | Driving | Flying |
|---|---|---|---|
| Left / right stick | Walk (L3 = run) / camera | Steer / camera | Bank + pitch (pull back = climb) / camera |
| ✕ · △ · ○ · □ | Jump · interact · ability · throw a chair | Handbrake · exit · ability | Brake · exit |
| R2 / L2 | Fire / aim | Gas / brake (analog) | Throttle |
| R1 / L1 | Next / previous weapon | R1 handbrake | R1 brake |
| D-pad ↑ ↓ → ← | Switch character · Kombina shop · tow · skip dialogue | same | same |
| Touchpad or Create · Options | Big map · pause menu | same | same |

**Touch:** drag on the left = stick (drag far = run), drag on the right = camera (the fire button also aims while dragged), context buttons under the
right thumb, ✋ or the yellow prompt = F. Tapping the crew strip switches, the mini-map opens the map, the weapon panel is the next weapon, the Kombina meter
opens the shop, the chat skips. Phones start on `low` graphics. △ / ✋ never fire a weapon (F on the keyboard still does).

### 5.4 Vehicles
| Vehicle | Notes |
|---|---|
| Gray 2008 Mazda 3 | Balanced, fragile, mismatched door, the horn is a running gag |
| E-bike | Fast in jams, fits between cars and on sidewalks, low HP |
| RZR buggy | Off-road king, weak in the city |
| Kayak | Only on flood water (Rain Flood event; they wait on the trench floor nearest you) |
| Jet-ski | Eilat's pier: water only, fast (≈86 km/h) |
| Planes | Prop plane ×2 and a business jet at Ben Gurion (they sit airside: walking to them = ★5) |
| Your own car | Bought at a garage (one per crew member), upgraded and painted there |
| Bicycle | Yom Kippur only: take one from a kid (F next to a rider, a parked bike or a fallen one). Pedal speed (≈32 km/h), rides anywhere a person walks |
| Traffic (carjackable) | Family sedan, hatchback, compact SUV, taxi (roof sign "מונית"), coupe, delivery van, city bus (green skirt, route display), scooter; police cruiser (blue / yellow stripes, light bar) and the riot van. Detailed procedural models (`vehicleKit.js`): extruded bodies with wheel arches, glass with pillars, head / tail lights, mirrors, plates, alloy wheels. Generic look-alikes, no brands or logos |

### 5.5 Wanted level (1–5 stars)
| ★ | Responders |
|---|---|
| 1 | Municipal inspectors (פקחים) on foot — tickets, slow |
| 2 | Inspectors on scooters + patrol cars |
| 3 | Yasam-style riot motorcycle units |
| 4 | Roadblocks + police drones |
| 5 | Special-unit vans + helicopter spotlight |

Lose stars by breaking line of sight, hiding in the Bursa crater, blending into a Viral Pastry Queue, or using abilities.

**Fairness (not too fast):** with no stars, a minor crime (bumping a pedestrian or a car, carjacking, ramming a police car) is a **warning** first (toast; heat stays under ★1); a second one within 30 s counts. One bump is one crime (each crime type counts at most once per 1.5 s, since contacts last several frames). One crime raises at most one star, and stars go up at most once per 6 s (missions' `raiseTo` skips this). Each new star gives the police a few seconds before its first unit shows up; pursuit cars cruise below top speed; officers and inspectors are slower than the crew on foot; being busted takes longer. Inspector drones say a warning before the first fine, then fine at most every 7 s (6 s between any two drone fines) and give up after 2 fines for 30 s. All numbers live in `data/police.js` (`WANTED`, `POLICE`, `DRONES`).

**Airside (Ben Gurion):** stepping or driving onto the runway / apron (`layout.airport.airside`) sets ★★★★★ at once
(`wanted.raiseTo(5, true)` skips the one-star-at-a-time rule), with a siren toast and `'airside:breach'`. It fires on entering;
staying inside re-raises the stars only after a 20 s cooldown (`AIRSIDE` in systems/Airside.js), and the toast shows at most
once per cooldown. Someone already flying a plane isn't trespassing. Police response delays still apply.
Wanted stars don't stop you boarding or flying a plane (a toast says the police are still on you). The ways in: Terminal 3's
boarding gate (walks you onto the apron) and the guarded service gate in the perimeter fence (x 405, the boom lifts as you come).

### 5.5b Interiors
Dizengoff Center (fountain, gallery + escalators), the Azrieli-style mall (food court, gallery), Eilat's No-VAT Mall, café "The White Chair", Terminal 3, the Heat Mall and the crew's three homes can be entered through a **כניסה** door on the real building. The rooms are built east of the map (x ≥ 1000) with their own walls, floors and ceiling; the collision world treats each as a *free zone* (the map bounds don't apply there). F fades to black and moves you; the camera stays under the ceiling (`CameraRig.ceilingAt`); the HUD shows the place's name and the mini-map shows you at the door. Shops are solid boxes with parody Hebrew signs; shoppers (pack models) walk between points per floor and staff stand at the info desk / counter; they're created the first time you go in and only move while you're inside.
The malls are dressed (`world/layout/interiorDecor.js`, data `DECOR` in data/interiors.js): clothes racks, mannequins, sale bins, "1+1" boards and plants in
front of the shops, sale banners and light strips over them, carts in the atrium and the kiosk booths (each a counter you can buy at,
with staff). About half the time a shopper stops at a shop window and looks. Terminal 3 has check-in with queue ropes, security,
departures / arrivals boards, a moving baggage belt, gate seating, a duty-free, a coffee shop, a travel-gear shop, and a boarding gate
(`spec.gate`: one north-wall shop slot becomes a doorway with its own door on the apron).

### 5.6 Kombina meter (progression)
Replaces "respect". Earned by missions, clever escapes, deals and side hustles; spent on abilities and unlocks. Tiers: "פראייר" → "מסתדר" → "קומבינטור" → "מלך הקומבינות".

### 5.6b Money (₪)
Separate from Kombina (street cred): the crew's shared shekels. In: cash pickups, jobs (courier runs, taxi fares, falafel
shifts from job boards), mission pay, the King's blessing. Out: fines (incl. speed cameras), fuel at gas stations, food at kiosks and mall carts (heal / speed), clothes (kept, worn any
time, recolor the active character) and gear at mall counters, garages (repairs, upgrades, paint, a car of your own).
Safehouses: Avi's penthouse, Daniel's studio, Hezi's caravan by the airport fence — bed, wardrobe, locker, phone.

### 5.7 Dynamic world events
| Event | Effect |
|---|---|
| **Yom Kippur Mode** | All traffic vanishes; kids on bicycles swarm the streets and highways (some stop to chat, the bike on its stand); driving a car raises neighborhood "disapproval" heat (thrown objects, blocked streets). F next to a bike takes it: the kid lets go and runs off yelling (a minor crime, warning first), and you ride a real bicycle. Ends at sundown. |
| **Rain Flood** | The sunken Ayalon fills from its floor (zone `base` −5 m) and low roads flood; the water ripples (moving waves, foam along the walls, ramps and bridge piers), runs north in the trench (`flow`), carries crates, barrels, cones and chairs, and pushes floating cars, stalled cars and anyone wading deep; kayaks and floating cars ride the waves; anything moving through it splashes; cars stall in deep water; kayaks spawn on the trench floor and become the fastest transport. |
| **Viral Pastry Queue** | A line of 30 real animated people (pack models, own outfits) two abreast outside a trendy bakery; it moves: every few seconds the front one is served, waves, walks off and comes back to the end. They fidget, look around and complain; walk into one and they stagger and tell you off; knock one over (weapons) and they fall, get up angry and lose their place (a minor crime, everyone's filming). Blocks cars; great for losing police. |

### 5.8 Weapons (on foot only; shared by the crew; saved)
Nobody dies: people are knocked down, stunned or blinded and get up angry; cars take damage; drones drop; the helicopter backs off.
Aim assist picks the target nearest the crosshair (≈10°) that you can see. Loud weapons are crimes when someone sees them (gunfire, explosion).

| Weapon | Effect | Ammo |
|---|---|---|
| Fists | Short shove + stun | ∞ (start) |
| Pistol (אקדח) | Instant bullet with a tracer | start 36 |
| Assault rifle | Automatic, more spread | pickups |
| RPG | Rocket with a smoke trail, 7 m blast that throws people and wrecks cars | pickups |
| White plastic chair (כיסא כתר) | Swing: wide arc, big knockback; right click / V throws one (stuns) | swing ∞ (start); throws use the chair stash |
| Amba sprayer (מטול עמבה) | Automatic yellow blobs: blind/slow people, slick windshields; leave slippery puddles | pickups |
| Radioactive shakshuka launcher | Lobbed cans that explode and leave bubbling red sauce that burns and slows | pickups |
| Beach speaker (בוקסה) | Sonic ring, 15 m: pushes back people and cars | battery (recharges) |

The white-chair pickup (🪑 on the mini-map) is the weapons pickup: chairs for the stash plus ammo for every gun, and it hands you weapons you don't have yet.

### 5.9 UI & mini-map
HTML overlay. Mini-map is a small 2D canvas drawn from the layout data. Icons: 🧆 Falafel = health · 🪑 white plastic chair = weapons · 🔶 orange cone = hazard/construction · ✉️ National Insurance envelope = boss missions.
🐗 boars are shown near you, 👑 the King while he's around; ⛽ gas stations, 📷 speed cameras, 🚧 manned checkpoints and the airport's service gate, 🛫 the runway, 🛍️ mall doors, 🏜️ Ramon, ⛰️ Jerusalem, ⛵ the Kinneret; the expansion's landmarks: ⛵ Herzliya marina, 🌳 Ra'anana park, ⛲ Independence Square, 🏭 Hadera, 🏛️ Caesarea, 🎬 Cinema City, 🔬 Rehovot, 🚢 Ashdod port, 🐪 the desert camp, 🔭 the observatory, 🏁 the dune jumps; groves are tinted. The expansion's towns are smaller, pale-yellow `minor` labels placed after the big names. The big map (M) shows the whole country with region and sea names, measured and placed inside the map and off each other (ui/labelLayout.js), drawn crisp in screen pixels.
HUD placement (RTL): top-right portrait + health; top-left wanted stars; bottom-center Kombina meter + prompts; bottom-right speedometer (driving) or weapon panel (on foot); crosshair while aiming; bottom-left mini-map.

---

## 6. Roadmap

- **Phase 1 — 3D core and one Tel Aviv block** *(done — 16/16 tests)*: Three.js setup, sun and shadows, chase camera, a Tel Aviv neighborhood (roads, sidewalks with curbs, Bauhaus buildings, Dizengoff Square, a park, a TAMA 38 construction site), a low-poly Avi walking/sprinting/jumping, a drivable gray 2008 Mazda 3 with drift and crash damage, enter/exit, Hebrew HUD, help, pause, debug overlay, physics tests.
- **Phase 2 — Three protagonists and abilities** *(done — 25/25 tests)*: Daniel + Chop (follows, rides in the basket, barks at threats), Hezi; C to switch with a fly-over camera; e-bike (full speed on sidewalks); Kombina Call (barrier + cones, costs 20 Kombina), Courier Stealth (blue bag; breaks on sprint/jump), Flight Rage (chair throwing, rage → free volleys + speed); TAMA gate guard (bribe / stun / courier pass); inspector drones (tickets, one chair downs them); falafel, chair and cash pickups; Kombina earned from drifts, drones, cash; hospital respawn.
- **Phase 3 — Police and progression** *(done — 35/35 tests)*: heat-based wanted stars (some crimes need a witness; heat decays after a search delay while unseen; escaping pays Kombina); responders per star (ticket-writing inspectors → patrol cars that drop officers → riot motorcycles → roadblocks + police drones → riot vans + helicopter spotlight); road-graph pursuit AI; busted (fine, respawn); car-vs-car contacts; ambient traffic with honking and carjacking; 26 instanced pedestrians who flee and get knocked over; a permanent jam on Ibn Gabirol (stand-in for the Ayalon until Phase 4); Kombina shop (K) with six tiered unlocks; no character switching while wanted.
- **Phase 4 — Full map and world events** *(done — 42/42 tests)*: Azrieli, Rothschild, Bursa crater, Highway 1, Dead Sea/desert with the RZR; mini-map; Yom Kippur Mode, Rain Flood with kayaks, Viral Pastry Queue; streaming/culling for the larger map.
- **Phase 5 — Missions and polish** *(in progress — 47/47 tests)*: done: mission system (beams, objectives, mini-map icons, fail/retry), 8 missions (3 intros, 3 story missions using the world events, 2 National Insurance boss letters), phone-chat dialogue, localStorage saving, synthesized sound. Still to do: glTF art pass, deeper performance work.
- **Phase 6 — The whole country and the arsenal** *(done — 54/54 tests)*: Tel Aviv beach, hotel row and Dizengoff Center; Highway 2 to Haifa (Carmel slopes as real terrain, port, boars); Route 70 to the snowy Hermon (ice physics, ski lift); Route 90 with sudden sinkholes; Dead Sea back-floating and the mud spa; Eilat (boardwalk, No-VAT Mall, Taba gate); region teleports (debug T); eight weapons with aim assist, projectiles, blasts and puddles; weapon panel + crosshair; rounded character models holding their weapons; mini-map for the whole country.
  Then: imported models — the Mazda, traffic (6 body styles) and the police car from the CC0 car pack; Avi / Daniel / Hezi as skinned, animated characters (worker, hoodie, adventurer) holding weapons on the wrist bone; the Mediterranean and the Red Sea named as their own seas (HUD location + big-map labels), separate from the Dead Sea.
  Then *(55/55 tests)*: animation fixes (stride-matched walk/run, hysteresis, proper one-shot fades, air state, clamped dt, render interpolation, smooth pedestrian turns); NPCs from the Men / Women packs — 11 pedestrian models with per-person outfit colors, police in Swat / Soldier gear, inspectors in hi-vis, the guard, falls via the Death clip; the rare שרשר המלך encounter (King model). Still procedural: the riot-motorcycle rider, crowd extras (pastry queue, Yom Kippur riders, beachgoers), the riot van, motorcycle, e-bike, RZR and kayak.
  Then *(58/58 tests)*: no more T-pose flashes (AssetRig blends its clips itself, weights always sum to 1); fairer police (warnings, one crime per bump, one star at a time, response delays, slower units, drones warn then give up); enterable interiors (Dizengoff Center, the Azrieli-style mall, the No-VAT Mall, the White Chair café); fixed the west wing of Dizengoff Center having no collision (the ramp's area-clear removed it).
- **Phase 7 — Money, the airport and the wider country** *(done — 65/65 tests)*: shekels (Wallet) next to Kombina; stores (kiosk food, mall clothes + gear, garages with repairs / upgrades / paint / your own car); job boards (courier, taxi, falafel shifts); safehouses (penthouse, studio, caravan: bed, wardrobe, locker, phone); Ben Gurion (Terminal 3 inside, tower, hangar, airliners) with flyable planes (PlaneBody: take-off, banking, ground effect, landing vs crash; no C-switch mid-air); Route 6 and the airport road; Be'er Sheva via Route 25 (Heat Mall inside, campus, market, Turkish station).
  Then *(73/73 tests)*: the Ayalon sunk into a trench with bridges (two-level ground, bridged crossings left out of the road graph) and run on north into the airport road → Highway 2 → Haifa, lined with glass towers; Ben Gurion's airside = instant ★5; Petah Tikva as the Censored Zone; army bases in the Negev and by the Hermon; more Hermon (sled run, snowmen, cocoa kiosk) and Eilat (pier, jet-skis, boats, loungers, stalls); Daniel in courier cyan with a delivery box, an older Hezi (silver hair, mustache, aviators); walking fix — `CharacterBody.speed` is now the ground actually covered (it used to be the velocity the player asked for, so legs ran in place against walls and slid along them) and the stride constants average both feet; new teleports and mini-map marks.
  Then *(88/88 tests)*: Ramon crater (Route 40 / 12; a terrain bowl, overlook, jump kickers that launch cars), the Jerusalem hills (Highway 1 over a ridge: old city, wall + gate, string bridge), the Kinneret on Route 70; gas stations (pumps: fuel / repair / boost), speed cameras, part-time checkpoints; Ben Gurion's perimeter fence with a service gate and Terminal 3's boarding gate; flying while wanted; smooth Ayalon ramps (sloped pads) and a realistic flood (waves, foam, current, debris, floating, splashes); measured, non-overlapping big-map labels and new icons; dressed malls (displays, carts, banners, browsing shoppers) and a full Terminal 3 (boards, belt, ropes, seating, three new shops); the pastry queue as real animated people who move up, complain and react.
  Then *(79/79 tests)*: Petah Tikva's two faces — an ordinary sunny city from outside; inside, a toxic-green sky, acid rain that burns anyone out of a car, volcanoes in place of two apartment blocks, roaming dinosaurs, aliens and UFOs; restored the moment you leave (world/censoredZone.js, censoredModels.js, systems/CensoredZone.js, models/anomalyModels.js).

- **Phase 8 — Graphics and Israeli architecture** *(done — 93/93 tests)*:
  - Rendering: an ACES / sRGB pipeline with a fitted PCF-soft sun shadow, FogExp2, a sky dome (clouds, sun disc), a sky environment map, and optional bloom with a quality toggle (O).
  - Textures: procedural asphalt, pavers, stone, grass, sand and rock, animated sea normals per sea, PBR facades with windows lit at dusk, and reflective glass towers.
  - Buildings: regional styles — Tel Aviv Bauhaus / 70s / modern, Haifa stone / brick, Be'er Sheva ochre / Brutalist — with pilotis, arcades, shops, balconies, penthouses, tile roofs and roof gear.
  - Cars and streets: clearcoat cars with headlights and contact shadows, traffic lights, bus stops, bollards, gray / red-white / blue-white curbs and new palms.
  - Then *(98/98 tests)*: terrain and roads polish — smooth-shaded, finer hill meshes painted by height and slope (Hermon snow line + rock,
    Carmel maquis, Jerusalem terraces, Ramon strata + talus); draped asphalt with gravel shoulders, lines and dashes on every hill road;
    guardrails on the hill highways; talus boulders; edge and stop lines, wheel-wear tracks, tar snakes and macro variation on the asphalt;
    the crater's rocks and acacias now stand on the crater floor (they used to float at rim level).
- **Phase 9 — The map expansion** *(done — 102/102 tests)*: bounds to z ±1450 with every older coordinate kept; the Sharon (Herzliya marina, Kfar Saba,
  Ra'anana park, Netanya cliff + square, Hadera's chimneys, Caesarea's aqueduct + theater) in the gap north of Tel Aviv; the Shfela (Rishon's Cinema City,
  Rehovot's campus, Ashdod's port + promenade) and Route 40 / Highway 2 south to Be'er Sheva with the Pundak; Route 90 north along the border to the Hermon road;
  the western Negev (camp, wadis, observatory, dune jumps); the countryside filled everywhere (instanced, distance-culled tiles; small hills merged per tile);
  new map labels and icons; RoadGraph joins collinear road ends.
- **Phase 10 — Roads, real-world cars, Yom Kippur bikes** *(done — 109/109 tests)*:
  - Roads: every road end was audited (layout/roadEnds.js). Kfar Saba gets a link south (דרך השרון), Route 4 runs on to Kfar Saba,
    Be'er Sheva's stubs close into a ring (bsRingN / bsRingS), and Netanya's beach road ends in a paved turn-around. The rest end in a
    signed dead end (board + "אין מוצא"). 14 invisible barrier colliders are gone (clearArea had removed their drawn barriers).
  - Vehicles: detailed procedural designs replace the boxy cars: the Mazda, a family sedan, a hatch, a compact SUV, the liftback police
    cruiser, the taxi, a coupe, the delivery / riot van and the city bus; plus new motorcycles, scooters and bicycles. All are generic
    look-alikes with no brands or logos. Traffic mixes them (TRAFFIC_MIX), Rishon's lot parks them instanced, and long bodies get more
    collision circles.
  - Yom Kippur: riders stop to chat with their bike on its stand and can be robbed (F). The kid runs off yelling, and the stolen bike is
    yours to ride (systems/events/cyclists.js).
- **Phase 11 — Visual realism** *(done — 115/115 tests)*: a PBR surface module (one cached, shared MeshStandardMaterial per core surface, tile /
  roughness / bump / palette in data/surfaces.js) with optional local images from `assets/textures/`; Jerusalem stone on the old wall, towers, gate
  and a new `jerusalemStone` facade style (arched windows, iron shutters, stone arcades on Jaffa Road); grass, soil, sand and Negev gravel ground
  (gravel south of z 560 and past the south edge); the `references/` folder + palette sampler for real photos; the test runner awaits async tests.
- **Phase 12 — Mountains and landmarks** *(done — 121/121 tests)*:
  - Heights measured against Tel Aviv's skyline (`layout/elevation.js`): the tallest tower is Azrieli's round one at 182 m (14 m podium + 168 m);
    the "tall towers" (≥ 70 m) run 76–182 m. The **Hermon** summit is 285 m (a second top at 235 m, past the ski area), the **Carmel crest** north of
    Haifa is 125 m, and the **Jerusalem hills** south of the city are 95 m. Summits sit beside the roads, so no road grade changed (route70 0.64,
    highway1 0.58, haifaUp 0.41, hermonRoad 0.23: tested); the ski area stays on the old 75 m shoulder. Because the map is compact the upper faces
    are steep and rocky. The Hermon's high faces get layered dark rock ribs and a bright snow cap above ~185 m (`TERRAIN_PAINT.hermon`).
  - Terrain shapes take `parts` (more peaks / ridges / `terraces` inside one shape, so one mountain stays one mesh) and an elliptic peak `rz`; `shapeTop`.
  - **Bahá'í Gardens** (`layout/haifaGardens.js` → `haifaGardensModels.js`, no random stream): 13 terraces up the Carmel on Hanamal Street's axis
    (z −850), a straight central stair with cheek walls, mirrored lawns / beds / hedges, cypresses, a gate on the street, and the shrine (white arcade,
    drum, golden ribbed dome) on the wide middle terrace; the shrine is in the root group (never culled) and merged to one mesh per material.
  - **Jerusalem south** (`layout/jerusalemSouth.js`, own random stream; `westernWallModels.js`): the plateau runs on south, Hebron Road (דרך חברון) from
    Jaffa Road to a paved turn-around, stone houses on both sides, and the **Western Wall**: a 19 m wall of drafted ashlar courses (one merged mesh) facing
    a stone prayer plaza with steps, a partition, lamps and white plastic chairs; hyssop and notes in the joints; the plain platform behind it.
    Respectful: no jokes there. Building style region and HUD names widened; teleports and big-map labels for both; icons 🌺 🕯️ 🏔️.
  - Fix: a negative frame dt (rAF timestamps behind `performance.now()`) made the world mood climb past 1, which turned the fog out-of-range cyan;
    `Game.frame` now clamps dt to ≥ 0 and `setMood` clamps its inputs.
  - Then *(127/127 tests)*: the **Hermon cable car** (`layout/cableCar.js`, `systems/CableCar.js` + `cableShuttle.js`, `cableCarModels.js`): a lower station
    55 m from the ski lodge, a summit station and a railed viewing deck by the 285 m peak, 7 pylons whose heights are solved so a hanging cabin keeps 4 m
    over the ground under either track (less where it docks), two cabins on a jig-back shuttle (12 m/s, eased, ~32 s); F boards, the ride steps you off at
    the top (+1 Kombina, a toast); a cable-car camera, no C / tow / exit mid-air; teleports (רכבל החרמון, פסגת החרמון), a 🚡 icon and the line on the map.
    The chase camera no longer dips under a hill; toasts strip `<bdi>` (the speed-camera / checkpoint toasts used to show it literally).
  - Then *(128/128 tests)*: the **raised cities** (`layout/cityClimbs.js`, no random stream). Haifa stands on a 100 m Carmel plateau and Jerusalem on an
    88 m one (`ELEVATION.haifa`, `ELEVATION.jerusalem.plateau`); the Hermon (285 m) stays the top. The ways up are terrain **grade corridors** (a shape's
    `grades`, `gradeAt` in terrain.js): inside `half` the ground is the road's own linear ramp, cut into the face or built up, blending back over `fall` m.
    Every climb is at most 0.30. Haifa: **דרך הים** from Highway 2 along the Carmel's south shoulder (0 → 54 m), then **שדרות הנשיא** north into the city (→ 100 m).
    The old Route 70 line on top is **שדרות הכרמל**. **Route 70** now runs at sea level (z −530, on from Hadera's road) to the Hermon road, which runs on south to it.
    The Kinneret keeps **דרך הכנרת**. The crest shares the city's plateau (no saddle). Jerusalem is one shape (plateau + the 122 m hills beyond).
    Highway 1 ends at the mountain's foot, and **העלייה לירושלים** climbs the west face (x 368) to **שדרות הרצל** (z 324) and Hebron Road (now z 78…330).
    Highway 1's bypass (north foot, z −120 → x 520 → z 0) goes on to the Dead Sea, and Route 6 ends at it. **רחוב המלך ג'ורג'** crosses Jaffa Road under the string bridge.
    Buildings, trees, lamps, the gardens, the wall's plaza, signs and teleports all follow the ground. To keep ctx2 stable, buildNorth decides what draws from
    the random stream with the old roads and the old 30 m ridge (`HAIFA_CLIMB.legacy`), then places only what fits the new ground. The checkpoint moved
    onto the climb, the RZR to the rest-stop plaza, and Caesarea's golf below דרך הים. Grove trees skip roads. TerrainMesh honors a shape's `cell`.
    Accepted: the map is compact, so the faces are steep (cuts and embankments beside the climbs; the gardens' stair is ~2 m per meter).

- **Phase 13 — Controller, phone, app** *(done — 136/136 tests)*: PlayStation controller (analog driving, rumble, every menu), touch controls with a
  compact phone HUD, a pause menu with buttons, an installable app with its own icon that also opens offline.

---

## 7. Conventions & checks

- `// @ts-check` + JSDoc on public functions. Classes PascalCase; data files camelCase.
- Tunable numbers in `src/data/` or a module-level `CONFIG`.
- Debug overlay (`` ` ``): FPS, position, ground height, vehicle speed/grip/health, heat/seen/bust, unit counts, collider wireframes.
- Before calling a feature done: run the game, check the console has no errors, and open `/tests/` if physics or layout changed (all green).
- Tests: `http://localhost:8080/tests/`
