// The texture atlas in one place: which 16 x 16 tile belongs to which block face, and where that
// tile sits in the 128 x 128 atlas the renderer paints. The art itself is drawn in atlas.js.
import { AIR, BLOCKS, TURFS, SHALE, ROOTWOOD, QUARTZITE, BRACE, CORESTONE, CROWN, FACET } from './config.js';

export const TILE_SIZE = 16;
export const ATLAS_TILES = 8;

/** Painting order: index in this list is the atlas slot. */
export const TILE_NAMES = [
  ...TURFS.map((_, i) => `turfTop${i}`),
  ...TURFS.map((_, i) => `turfSide${i}`),
  'shale',
  'rootSide',
  'rootTop',
  'quartzite',
  'brace',
  'corestone',
  'crown',
  'facet',
];
export const TILE = Object.fromEntries(TILE_NAMES.map((name, i) => [name, i]));

const plain = (tile) => ({ top: TILE[tile], side: TILE[tile], bottom: TILE[tile] });

/** The three tiles of each block id: its top, its sides and its underside. */
export const BLOCK_TILES = [];
BLOCK_TILES[AIR] = plain('shale');
for (const id of TURFS) {
  const palette = BLOCKS[id].palette;
  BLOCK_TILES[id] = { top: TILE[`turfTop${palette}`], side: TILE[`turfSide${palette}`], bottom: TILE.shale };
}
BLOCK_TILES[SHALE] = plain('shale');
BLOCK_TILES[ROOTWOOD] = { top: TILE.rootTop, side: TILE.rootSide, bottom: TILE.rootTop };
BLOCK_TILES[QUARTZITE] = plain('quartzite');
BLOCK_TILES[BRACE] = plain('brace');
BLOCK_TILES[CORESTONE] = plain('corestone');
BLOCK_TILES[CROWN] = plain('crown');
BLOCK_TILES[FACET] = plain('facet');

/** The four atlas coordinates of a tile: u0, v0, u1, v1, inset by half a texel. */
export function tileUv(index) {
  const col = index % ATLAS_TILES;
  const row = Math.floor(index / ATLAS_TILES);
  const size = ATLAS_TILES * TILE_SIZE;
  const inset = 0.5;
  const u0 = (col * TILE_SIZE + inset) / size;
  const v0 = (row * TILE_SIZE + inset) / size;
  const u1 = (col * TILE_SIZE + TILE_SIZE - inset) / size;
  const v1 = (row * TILE_SIZE + TILE_SIZE - inset) / size;
  return [u0, v0, u1, v1];
}
