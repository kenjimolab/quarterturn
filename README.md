# QUARTERTURN

[![make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/c/make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/kenjimolab/quarterturn/rank.svg)](https://make.fun/c/make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/kenjimolab/quarterturn/reward.svg)](https://make.fun/c/make-minecraft-01)

An entry for **make.fun · make-minecraft-01**: a voxel sandbox where the ground itself turns.

**In QUARTERTURN the world is a cube you can take apart and turn.** Mine it, build on it, then use a
Pivot to swing a whole quarter of the cube ninety degrees. A cliff becomes a floor. A tunnel opens
onto the sky. A ledge you built swings out over the void and becomes the bridge you needed.

Six **Facets** are buried, one in each face of the cube. Recover all six and set them into the
**Crown** on the axle at the top centre before your thirty quarter turns run out.

![QUARTERTURN](screenshots/1-title.jpg)

## Play it

No build step, no dependencies, no network: `game/index.html` is the game. It loads its code as ES
modules, which browsers refuse to run from a `file://` page, so serve it locally and play it in a
desktop browser:

```sh
node serve.ts        # then open http://localhost:8080
```

Any static file server pointed at `game/` works the same way.

Node 22.18+ is only needed for `serve.ts` and for the hand-in program `main.ts`.

## The twist

The cube is 30 × 30 × 30 blocks cut into 27 slabs of 10³, and it is floating in nothing.

- Six **Pivots** hover over the top face, one for each turnable layer (three around the X axis, three
  around the Z axis). Aim at one and press **Q** or **E**.
- The layer turns a quarter turn over 0.6 s, with everything on it: terrain, caves, the blocks you
  placed.
- When it stops, the block data has really rotated, not just the picture. Every slab that the turn
  touched is re-meshed in its new place.
- **A layer will not turn while you are standing in it.** The HUD says so: step off, then turn.
- **Braces** are crafted from two Quartzite and never move with a turn: they are fixed anchors in
  the air, for spans you do not want to swing away.

Gravity always points down, so a turn is never cosmetic: it is the only way to change the shape of
the land.

| Screenshot | |
|---|---|
| ![a quarter mid-turn](screenshots/2-twist.jpg) | A quarter of the cube caught halfway through its turn. |
| ![a buried Facet](screenshots/3-facet.jpg) | One of the six Facets, at the bottom of a pit. |
| ![the Crown](screenshots/4-crown.jpg) | Four of six Facets set into the Crown. |

## Controls

| Key | |
|---|---|
| `WASD`, `Shift` | walk, sprint |
| `Space` | jump |
| mouse | look (click to lock the pointer) |
| left click (hold) | mine, with a Ring around the crosshair |
| right click | place the selected block |
| `1`–`5` / wheel | pick a block |
| `Q` / `E` | turn the layer behind the Pivot you are aiming at |
| `F` | set a held Facet into the Crown |
| `C` | craft a Brace from 2 Quartzite |
| `R` | restart this cube |
| `Esc` | pause |

## Blocks

| Block | |
|---|---|
| Turf | the surface of each face, one palette per face: Meadow, Dune, Frost, Ember, Moss, Dusk |
| Shale | the cube's blue-grey body |
| Rootwood | light and fast to mine; ledges and bridges |
| Quartzite | rare, in the shale; two make a Brace |
| Brace | placed, never turned |
| Corestone | the axle through the middle; cannot be mined |
| Pivot | the brass marker that turns its layer |
| Facet | the six objectives |
| Crown | the socket at the top of the axle |

Every texture is painted in `game/src/atlas.js`, sixteen pixels at a time, into one atlas: there is
no image file anywhere in `game/`. Every sound is synthesised in `game/src/audio.js` with the Web
Audio API.

## The code

Plain WebGL, no library, no bundler.

```
game/
  index.html        the page, the HUD's markup and the CSS
  src/main.js       boot, the loop, ?seed and ?shot staging
  src/config.js     every tuning number, block and palette
  src/world.js      the cube: generation, faces, caves, Facets, stairs, Pivots
  src/mesh.js       one triangle soup per slab, face culling, corner occlusion
  src/atlas.js      the procedural texture atlas
  src/tiles.js      which tile belongs to which block face
  src/turn.js       the quarter turn: layers, the standing rule, the data rotation
  src/player.js     the box, gravity, collision
  src/render.js     WebGL: shaders, slabs, sky, the aimed block, gem lights
  src/game.js       the rules: mining, building, turns, Facets, the run
  src/ui.js         the HUD and the screens
  src/audio.js      synthesised sound
  src/shots.js      the four staged screenshot scenes
main.ts             the hand-in program: copies game/ and screenshots/, writes dossier.json
vendor/             the make.fun dossier library, unchanged from the kit
serve.ts            a static server for game/, for local play
```

`?seed=<n>` fixes the cube. `?shot=title|twist|facet|crown` stages one of the four screenshots and
sets `window.__shotReady` when the frame is drawn, so the pictures are real renders of the same code
that plays.

## Licence

MIT, as the kit's `LICENSE`. Nothing here comes from Minecraft: every name, texture, block and sound
is original to this project.
