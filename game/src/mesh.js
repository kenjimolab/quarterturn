// The mesher: one triangle soup per slab, faces culled against neighbours, with baked corner
// occlusion and a little per-block colour jitter so a wall reads as blocks and not as a flat sheet.
import { AIR, N, SLAB, SLABS, HALF } from './config.js';
import { BLOCK_TILES, tileUv } from './tiles.js';

/** Each face: its normal, its four corners in block space, which tile from the block, and its light. */
const FACES = [
  { n: [1, 0, 0], v: [[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0]], kind: 'side', shade: 0.82 },
  { n: [-1, 0, 0], v: [[0, 0, 1], [0, 0, 0], [0, 1, 0], [0, 1, 1]], kind: 'side', shade: 0.82 },
  { n: [0, 1, 0], v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], kind: 'top', shade: 1 },
  { n: [0, -1, 0], v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], kind: 'bottom', shade: 0.52 },
  { n: [0, 0, 1], v: [[1, 0, 1], [0, 0, 1], [0, 1, 1], [1, 1, 1]], kind: 'side', shade: 0.7 },
  { n: [0, 0, -1], v: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], kind: 'side', shade: 0.7 },
];

const UV = [[0, 1], [1, 1], [1, 0], [0, 0]];
const AO_SHADE = [0.58, 0.74, 0.88, 1];

/** A stable per-block brightness, so two blocks of the same kind never look identical. */
function jitter(x, y, z) {
  let h = Math.imul(x + 21, 0x9e3779b1) ^ Math.imul(y + 37, 0x85ebca6b) ^ Math.imul(z + 53, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x27d4eb2d);
  return 0.93 + (((h ^ (h >>> 13)) >>> 0) / 4294967296) * 0.11;
}

const shadeOf = (axes, signs, normal, solid) => {
  const [b, c] = axes;
  const offsets = [[0, 0], [0, 0], [0, 0]];
  const p1 = normal.slice();
  const p2 = normal.slice();
  const p3 = normal.slice();
  p1[b] += signs[0];
  p2[c] += signs[1];
  p3[b] += signs[0];
  p3[c] += signs[1];
  const s1 = solid(p1[0], p1[1], p1[2]) ? 1 : 0;
  const s2 = solid(p2[0], p2[1], p2[2]) ? 1 : 0;
  const corner = solid(p3[0], p3[1], p3[2]) ? 1 : 0;
  return AO_SHADE[s1 && s2 ? 0 : 3 - (s1 + s2 + corner)];
};

/**
 * Build the triangles of one slab. `exclude(slab)` says which other slabs to treat as empty: during
 * a turn the moving layer and the shell it leaves behind must draw their faces to each other.
 */
export function buildSlabMesh(world, si, exclude) {
  const sx = si % SLABS;
  const sy = Math.floor(si / SLABS) % SLABS;
  const sz = Math.floor(si / (SLABS * SLABS));
  const out = [];
  const id0 = world.data;

  const solid = (x, y, z) => {
    if (x < 0 || y < 0 || z < 0 || x >= N || y >= N || z >= N) return false;
    const id = id0[x + N * (y + N * z)];
    if (id === AIR) return false;
    const s = Math.floor(x / SLAB) + SLABS * (Math.floor(y / SLAB) + SLABS * Math.floor(z / SLAB));
    return !exclude(s);
  };

  for (let z = sz * SLAB; z < sz * SLAB + SLAB; z += 1) {
    for (let y = sy * SLAB; y < sy * SLAB + SLAB; y += 1) {
      for (let x = sx * SLAB; x < sx * SLAB + SLAB; x += 1) {
        const id = id0[x + N * (y + N * z)];
        if (id === AIR) continue;
        const tiles = BLOCK_TILES[id];
        const jit = jitter(x, y, z);
        for (const face of FACES) {
          const n = face.n;
          if (solid(x + n[0], y + n[1], z + n[2])) continue;
          const [u0, v0, u1, v1] = tileUv(tiles[face.kind]);
          const axis = n[0] !== 0 ? [1, 2] : n[1] !== 0 ? [0, 2] : [0, 1];
          const shade = face.shade * jit;
          const quad = [];
          for (let k = 0; k < 4; k += 1) {
            const corner = face.v[k];
            const signs = [corner[axis[0]] ? 1 : -1, corner[axis[1]] ? 1 : -1];
            const uv = UV[k];
            quad.push([
              x - HALF + corner[0],
              y - HALF + corner[1],
              z - HALF + corner[2],
              u0 + (u1 - u0) * uv[0],
              v0 + (v1 - v0) * uv[1],
              shade * shadeOf(axis, signs, n, solid),
            ]);
          }
          // Six vertices, two triangles, exactly one quad: anything else draws across faces.
          for (const k of [0, 1, 2, 0, 2, 3]) out.push(...quad[k]);
        }
      }
    }
  }
  return new Float32Array(out);
}

/** Every face of a loose list of blocks (the Crown, which lives above the grid), as one mesh. */
export function buildLooseMesh(blocks) {
  const out = [];
  const has = new Set(blocks.map((b) => `${b.x},${b.y},${b.z}`));
  for (const b of blocks) {
    const tiles = BLOCK_TILES[b.id];
    for (const face of FACES) {
      const n = face.n;
      if (has.has(`${b.x + n[0]},${b.y + n[1]},${b.z + n[2]}`)) continue;
      const [u0, v0, u1, v1] = tileUv(tiles[face.kind]);
      const quad = [];
      for (let k = 0; k < 4; k += 1) {
        const corner = face.v[k];
        const uv = UV[k];
        quad.push([
          b.x - HALF + corner[0],
          b.y - HALF + corner[1],
          b.z - HALF + corner[2],
          u0 + (u1 - u0) * uv[0],
          v0 + (v1 - v0) * uv[1],
          face.shade,
        ]);
      }
      for (const k of [0, 1, 2, 0, 2, 3]) out.push(...quad[k]);
    }
  }
  return new Float32Array(out);
}
