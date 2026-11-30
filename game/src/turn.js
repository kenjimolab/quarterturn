// The twist, in one place: which blocks live on a layer, whether the player is standing in it, how
// the block data turns a quarter, and the same turn applied to the meshes.
import { AIR, BLOCKS, HALF, N, SLAB, SLABS } from './config.js';

/** The nine slabs of a layer, in mesh order. */
export function layerSlabs(axis, layer) {
  const list = [];
  for (let sz = 0; sz < SLABS; sz += 1) {
    for (let sy = 0; sy < SLABS; sy += 1) {
      for (let sx = 0; sx < SLABS; sx += 1) {
        const on = axis === 'x' ? sx === layer : sz === layer;
        if (on) list.push(sx + SLABS * (sy + SLABS * sz));
      }
    }
  }
  return list;
}

/** Is any block of the player's box on this layer? Then the ground under them would move. */
export function playerOnLayer(p, axis, layer) {
  const lo = layer * SLAB;
  const hi = lo + SLAB - 1;
  const coordinate = axis === 'x' ? p.x : p.z;
  const a = Math.floor(coordinate - 0.3 + HALF);
  const b = Math.floor(coordinate + 0.3 + HALF);
  return (a >= lo && a <= hi) || (b >= lo && b <= hi);
}

/**
 * Turn a layer's blocks a quarter, in the data. The rotation is about the cube's centre, so a
 * 30-block cross-section maps onto itself exactly: no floating point, no rounding.
 */
export function rotateLayer(world, axis, layer, dir) {
  const lo = layer * SLAB;
  const hi = lo + SLAB - 1;
  const moved = [];
  for (let z = 0; z < N; z += 1) {
    for (let y = 0; y < N; y += 1) {
      for (let x = 0; x < N; x += 1) {
        if (axis === 'x' ? x < lo || x > hi : z < lo || z > hi) continue;
        const at = x + N * (y + N * z);
        const id = world.data[at];
        if (id === AIR) continue;
        world.data[at] = AIR;
        moved.push({ x, y, z, id });
      }
    }
  }
  const target = (c) => {
    if (axis === 'x') return dir > 0 ? [c.x, N - 1 - c.z, c.y] : [c.x, c.z, N - 1 - c.y];
    return dir > 0 ? [N - 1 - c.y, c.x, c.z] : [c.y, N - 1 - c.x, c.z];
  };
  // Braces are anchors: they go back where they came from and never move with the land.
  for (const cell of moved) {
    if (!BLOCKS[cell.id].fixed) continue;
    world.data[cell.x + N * (cell.y + N * cell.z)] = cell.id;
  }
  for (const cell of moved) {
    if (BLOCKS[cell.id].fixed) continue;
    const [x, y, z] = target(cell);
    const at = x + N * (y + N * z);
    if (world.data[at] === AIR) world.data[at] = cell.id;
  }
}
