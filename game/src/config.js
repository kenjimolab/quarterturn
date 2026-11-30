// Every tuning number of QUARTERTURN in one place: the cube's size, the blocks, the six face
// palettes, the player's body and how far it reaches, and the run's rules.

/** The fixed simulation step, in seconds. */
export const STEP = 1 / 60;
/** The drawing surface, in pixels; the canvas is scaled to the window. */
export const VIEW = { width: 1280, height: 720 };
/** Blocks on a side of the cube, blocks on a slab's side, and slabs on a side. */
export const N = 30;
export const SLAB = 10;
export const SLABS = 3;
/** The cube spans -HALF..HALF world units; a block at index x covers x-HALF..x-HALF+1. */
export const HALF = 15;
/** A run starts with this many quarter turns, and each Facet set into the Crown pays back a few. */
export const TURNS_PER_RUN = 30;
export const TURN_BONUS = 3;
export const FACETS = 6;

export const AIR = 0;
/** Turf comes in one block id per face palette, in face order. */
export const TURFS = [1, 2, 3, 4, 5, 6];
export const SHALE = 7;
export const ROOTWOOD = 8;
export const QUARTZITE = 9;
export const BRACE = 10;
export const CORESTONE = 11;
export const CROWN = 12;
export const FACET = 13;

/** The six faces, in palette order: top, +X, -X, +Z, -Z, bottom. */
export const PALETTES = ['Meadow', 'Dune', 'Frost', 'Ember', 'Moss', 'Dusk'];

/** Each block: what it is called, whether it is solid, how long it takes to mine, and what it gives. */
export const BLOCKS = [];
BLOCKS[AIR] = { name: 'Air', solid: false, mine: 0 };
TURFS.forEach((id, palette) => {
  BLOCKS[id] = { name: 'Turf', solid: true, mine: 0.3, item: 'turf', palette };
});
BLOCKS[SHALE] = { name: 'Shale', solid: true, mine: 0.62, item: 'shale' };
BLOCKS[ROOTWOOD] = { name: 'Rootwood', solid: true, mine: 0.2, item: 'rootwood' };
BLOCKS[QUARTZITE] = { name: 'Quartzite', solid: true, mine: 0.9, item: 'quartzite' };
BLOCKS[BRACE] = { name: 'Brace', solid: true, mine: 0.8, item: 'brace', fixed: true };
BLOCKS[CORESTONE] = { name: 'Corestone', solid: true, mine: Infinity };
BLOCKS[CROWN] = { name: 'Crown', solid: true, mine: Infinity };
BLOCKS[FACET] = { name: 'Facet', solid: true, mine: 0.28, glow: true };

/** The blocks the player can carry and place, in hotbar order (keys 1 to 5). */
export const HOTBAR = [
  { item: 'shale', label: 'Shale', block: SHALE },
  { item: 'turf', label: 'Turf', block: null },
  { item: 'rootwood', label: 'Rootwood', block: ROOTWOOD },
  { item: 'quartzite', label: 'Quartzite', block: QUARTZITE },
  { item: 'brace', label: 'Brace', block: BRACE },
];

/** Which palette a placed Turf block takes: the face whose direction the point sits closest to. */
export function paletteAt(x, y, z) {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const az = Math.abs(z);
  if (ay >= ax && ay >= az) return y >= 0 ? 0 : 5;
  if (ax >= az) return x >= 0 ? 1 : 2;
  return z >= 0 ? 3 : 4;
}

export const PLAYER = {
  half: 0.3,
  height: 1.75,
  eye: 1.6,
  speed: 5.0,
  sprint: 7.4,
  jump: 8.6,
  gravity: 26,
  reach: 5.2,
  look: 0.0022,
};

/** One quarter turn: how long the animation takes, in seconds. */
export const TURN_SECONDS = 0.62;
