# Reference photos

Real photos of Israeli places and materials that guide how the game looks. They are **never loaded by the game**
(nothing under `references/` is imported or fetched), so adding photos here can't break the game or cost frames.

```
references/
  textures/   close-ups of surfaces: asphalt, Jerusalem stone, pavers, sand, Negev gravel, soil, grass, foliage
  places/     streets, hills, beaches, landmarks: for proportions, light, colors and layout
```

Name files `<surface-or-place>_<anything>.jpg`, e.g. `jerusalemStone_mamilla.jpg`, `gravel_ramon-floor.jpg`,
`places/haifa_carmel-street.jpg`, so it is clear what each one is for.

## How a photo becomes part of the game

1. **Colors → palettes.** Open `http://localhost:8080/tools/sample-palette.html`, pick a photo and the surface it shows.
   The page finds the photo's main tones and gives a `palette` object. Paste it into that surface's entry in
   `SURFACES` (`src/data/surfaces.js`) and set its `PALETTE_SOURCES` entry to the photo's path.
   The procedural textures (`src/render/surfaceTextures.js`) are drawn from those colors. Jerusalem stone's palette also colors
   the old city's facades. Tile sizes, roughness and bump stay in the same entry.
2. **Proportions, light, layout.** Share a photo with Claude in chat, or put it in `places/` and name it. Claude reads
   it and changes the matching data: building heights / styles (`src/world/buildingStyles.js`), sun / fog / sky
   (`src/data/graphics.js`), terrain paint (`src/render/terrainPaint.js`), or a region's layout. Claude says which numbers changed.
3. **The photo itself as a texture.** Only for a seamless, tileable image you have the rights to (your own photo, or CC0).
   Crop it square, make it tile, put it in `assets/textures/` and list it in `assets/textures/manifest.json` (see that folder's README).
   Photos with people, plates, logos or signs of real brands must not become textures.

Use only photos you took, or ones whose license lets you use them.
