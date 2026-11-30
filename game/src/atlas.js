// The art: every texture is painted here, 16 x 16 pixels at a time, into one atlas. No image files,
// no network: the whole look of the game is this function.
import { ATLAS_TILES, TILE_SIZE, TILE_NAMES, TILE } from './tiles.js';

/** One palette per face of the cube: grass top, soil side, and a little stone in the shade. */
const PALETTE = [
  { top: [126, 178, 84], side: [104, 148, 70], dark: [74, 108, 52] },
  { top: [224, 199, 126], side: [196, 168, 100], dark: [150, 126, 72] },
  { top: [196, 220, 230], side: [160, 190, 202], dark: [118, 148, 162] },
  { top: [206, 112, 86], side: [166, 82, 62], dark: [120, 56, 44] },
  { top: [128, 158, 104], side: [98, 126, 82], dark: [68, 92, 60] },
  { top: [136, 126, 168], side: [108, 100, 140], dark: [76, 70, 102] },
];

function shade(color, amount) {
  return [
    Math.max(0, Math.min(255, Math.round(color[0] * amount))),
    Math.max(0, Math.min(255, Math.round(color[1] * amount))),
    Math.max(0, Math.min(255, Math.round(color[2] * amount))),
  ];
}

/** A tiny deterministic speckle so the tiles are stable from run to run. */
function speck(x, y, tile) {
  let h = Math.imul(x + 7, 0x27d4eb2d) ^ Math.imul(y + 11, 0x165667b1) ^ Math.imul(tile + 3, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 13), 0x85ebca6b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Paint the atlas onto a canvas the renderer uploads as a texture. */
export function createAtlas() {
  const size = ATLAS_TILES * TILE_SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  const put = (x, y, color, alpha = 255) => {
    const at = (y * size + x) * 4;
    image.data[at] = color[0];
    image.data[at + 1] = color[1];
    image.data[at + 2] = color[2];
    image.data[at + 3] = alpha;
  };

  const painters = {
    turfTop(tile, x, y, base) {
      const p = PALETTE[base];
      const n = speck(x, y, tile);
      let c = n > 0.82 ? shade(p.top, 1.12) : n > 0.5 ? p.top : shade(p.top, 0.94);
      if (n > 0.965) c = p.dark;
      return c;
    },
    turfSide(tile, x, y, base) {
      const p = PALETTE[base];
      const n = speck(x, y, tile);
      if (y < 4 + Math.floor(speck(x, 0, base) * 2)) return n > 0.6 ? shade(p.top, 1.06) : p.top;
      const soil = shade(p.side, 0.92);
      if (n > 0.86) return shade(soil, 1.14);
      if (n < 0.14) return shade(soil, 0.82);
      return soil;
    },
    shale(tile, x, y) {
      const band = Math.sin(y * 1.1 + speck(0, y, 4) * 2) > 0.6;
      const base = band ? [104, 116, 138] : [118, 130, 152];
      const n = speck(x, y, tile);
      if (n > 0.9) return shade(base, 1.1);
      if (n < 0.12) return shade(base, 0.86);
      return base;
    },
    rootSide(tile, x, y) {
      const grain = Math.sin(y * 0.9 + Math.sin(x * 0.7) * 1.6);
      const base = grain > 0.3 ? [152, 100, 62] : [126, 80, 48];
      const n = speck(x, y, tile);
      return n > 0.85 ? shade(base, 1.12) : base;
    },
    rootTop(tile, x, y) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      const ring = Math.sin(d * 2.4) > 0.2 ? [168, 116, 70] : [138, 92, 56];
      return speck(x, y, tile) > 0.9 ? shade(ring, 1.1) : ring;
    },
    quartzite(tile, x, y) {
      const n = speck(x, y, tile);
      const vein = Math.sin(x * 0.9 + y * 0.6 + n * 2) > 0.78;
      if (vein) return [232, 176, 196];
      const base = n > 0.7 ? [236, 238, 244] : [212, 216, 226];
      return base;
    },
    brace(tile, x, y) {
      const edge = x < 2 || y < 2 || x > 13 || y > 13;
      if (edge) return [92, 88, 84];
      if (Math.hypot(x - 7.5, y - 7.5) < 2.4) return [226, 176, 76];
      const n = speck(x, y, tile);
      return n > 0.5 ? [236, 232, 220] : [214, 210, 198];
    },
    corestone(tile, x, y) {
      const n = speck(x, y, tile);
      const seam = Math.sin(x * 0.8 + y * 0.5) > 0.86 ? 1 : 0;
      if (seam) return [138, 76, 186];
      return n > 0.6 ? [58, 44, 78] : [44, 34, 60];
    },
    crown(tile, x, y) {
      const n = speck(x, y, tile);
      if (x < 2 || y < 2 || x > 13 || y > 13) return [120, 92, 40];
      return n > 0.6 ? [246, 208, 106] : [214, 172, 74];
    },
    facet(tile, x, y) {
      const cx = Math.abs(x - 7.5);
      const cy = Math.abs(y - 7.5);
      const d = cx + cy;
      if (d > 7) return [58, 36, 82];
      const inner = d < 3.2 ? [255, 240, 196] : d < 5 ? [214, 168, 255] : [150, 104, 220];
      return inner;
    },
  };

  for (let tile = 0; tile < TILE_NAMES.length; tile += 1) {
    const name = TILE_NAMES[tile];
    const kind = name.replace(/\d+$/, '');
    const base = Number.parseInt(name.slice(-1), 10) || 0;
    const painter = painters[kind];
    const col = tile % ATLAS_TILES;
    const row = Math.floor(tile / ATLAS_TILES);
    for (let y = 0; y < TILE_SIZE; y += 1) {
      for (let x = 0; x < TILE_SIZE; x += 1) {
        const color = painter ? painter(tile, x, y, base) : [255, 0, 255];
        put(col * TILE_SIZE + x, row * TILE_SIZE + y, color);
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  return { canvas, glowTile: TILE.facet };
}

/** A soft round sprite used for gem light and the Pivot halo. */
export function createGlow() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,240,200,0.55)');
  grad.addColorStop(1, 'rgba(255,220,160,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return canvas;
}
