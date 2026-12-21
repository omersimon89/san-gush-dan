# Local texture overrides

The game draws every core surface from procedural canvas textures (`src/render/surfaceTextures.js`, `src/render/textures.js`).
To use your own images instead, put them in this folder and list them in `manifest.json`:

```json
{
  "asphalt": { "map": "asphalt_color.jpg", "roughnessMap": "asphalt_rough.jpg", "bumpMap": "asphalt_height.png" },
  "jerusalemStone": { "map": "stone_color.jpg", "normalMap": "stone_normal.png" }
}
```

- Surfaces: `asphalt`, `sidewalk`, `plaza`, `jerusalemStone`, `grass`, `soil`, `sand`, `gravel` (see `SURFACES` in `src/data/surfaces.js` for each one's tile size in meters).
- Slots: `map` (color, sRGB), `roughnessMap`, `bumpMap`, `normalMap` (linear data).
- Images must tile seamlessly. Only listed files are loaded; a missing or broken file keeps the procedural map.
- Use your own or openly licensed (e.g. CC0) images only.
