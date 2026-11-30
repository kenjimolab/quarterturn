// The cube: a 30 x 30 x 30 block grid that generates from one seed, its six palettes, the six
// buried Facets with the stair tunnels that reach them, and the six Pivots that turn layers.
import {
  AIR,
  N,
  SLAB,
  SLABS,
  HALF,
  TURFS,
  SHALE,
  ROOTWOOD,
  QUARTZITE,
  CORESTONE,
  FACET,
} from './config.js';
import { createRandom, createNoise } from './random.js';

export const index = (x, y, z) => x + N * (y + N * z);
export const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < N && y < N && z < N;
export const slabOf = (x, y, z) =>
  Math.floor(x / SLAB) + SLABS * (Math.floor(y / SLAB) + SLABS * Math.floor(z / SLAB));

/** The axle: a 2 x 2 column of Corestone through the middle. It never turns, so the Crown stays put. */
const axial = (x, z) => (x === 14 || x === 15) && (z === 14 || z === 15);

/**
 * The six Facets and the way in. Every tunnel starts on the top face and drops one block per step
 * until it reaches the Facet's depth, so every Facet is reachable on foot without a single turn.
 * The twist is the shortcut, not the only way.
 */
const FACET_PLAN = [
  { palette: 0, at: [22, 26, 8], stairs: [{ from: [22, 29, 8], dir: [0, 0], steps: 0 }] },
  { palette: 1, at: [27, 15, 11], stairs: [{ from: [12, 29, 11], dir: [1, 0], steps: 14 }] },
  { palette: 2, at: [2, 15, 20], stairs: [{ from: [17, 29, 20], dir: [-1, 0], steps: 14 }] },
  { palette: 3, at: [18, 15, 27], stairs: [{ from: [18, 29, 12], dir: [0, 1], steps: 14 }] },
  { palette: 4, at: [10, 15, 2], stairs: [{ from: [10, 29, 17], dir: [0, -1], steps: 14 }] },
  {
    palette: 5,
    at: [5, 2, 16],
    stairs: [
      { from: [24, 29, 26], dir: [0, -1], steps: 10 },
      { from: [24, 19, 16], dir: [-1, 0], steps: 17 },
    ],
  },
];

/**
 * The six Pivots float above the top face, one per turnable layer: three for the X layers, three for
 * the Z layers. Each marker sits at a layer's edge, within reach of a player standing in the next
 * layer along, because a layer cannot be turned from inside itself.
 */
function pivots(height) {
  const list = [];
  // Each marker is placed so that the layer it turns can be reached from the next layer along, and
  // so that no other marker stands between the player and the one they are aiming at.
  const spots = [
    { axis: 'x', layer: 0, x: -6, z: -4 },
    { axis: 'x', layer: 1, x: 4, z: -4 },
    { axis: 'x', layer: 2, x: 6, z: 0 },
    { axis: 'z', layer: 0, x: -4, z: -6 },
    { axis: 'z', layer: 1, x: -4, z: 4 },
    { axis: 'z', layer: 2, x: 0, z: 6 },
  ];
  const ground = (wx, wz) => height[Math.floor(wz + HALF) * N + Math.floor(wx + HALF)] - HALF + 1;
  for (const spot of spots) list.push({ ...spot, y: ground(spot.x, spot.z) + 1.1 });
  return list;
}

export function createWorld(seed) {
  const data = new Uint8Array(N * N * N).fill(SHALE);
  const rng = createRandom(seed);
  const noise = createNoise(seed);
  const height = new Int8Array(N * N);

  const get = (x, y, z) => (inside(x, y, z) ? data[index(x, y, z)] : AIR);
  const set = (x, y, z, id) => {
    if (inside(x, y, z)) data[index(x, y, z)] = id;
  };
  const carve = (x, y, z) => set(x, y, z, AIR);

  // The axle, first, so nothing later can take it out.
  for (let y = 0; y < N; y += 1) {
    for (let x = 14; x <= 15; x += 1) for (let z = 14; z <= 15; z += 1) set(x, y, z, CORESTONE);
  }

  // The top face: three terraces of relief, flat around the axle so the player has room to start.
  for (let z = 0; z < N; z += 1) {
    for (let x = 0; x < N; x += 1) {
      const t = noise(x * 0.17, z * 0.17);
      let top = N - 1 - Math.floor(t * t * 3.4);
      const toAxle = Math.max(Math.abs(x - 15), Math.abs(z - 15));
      if (toAxle < 6) top = N - 1;
      height[z * N + x] = top;
      for (let y = top + 1; y < N; y += 1) carve(x, y, z);
      if (!axial(x, z)) set(x, top, z, TURFS[0]);
    }
  }

  // The side faces and the underside keep a skin of their own palette, so a turned layer brings a
  // new colour up into the light.
  const skin = [
    { axis: 'x', at: N - 1, palette: 1 },
    { axis: 'x', at: 0, palette: 2 },
    { axis: 'z', at: N - 1, palette: 3 },
    { axis: 'z', at: 0, palette: 4 },
  ];
  for (const face of skin) {
    for (let b = 0; b < N; b += 1) {
      for (let c = 0; c < N; c += 1) {
        const x = face.axis === 'x' ? face.at : b;
        const z = face.axis === 'z' ? face.at : b;
        const y = c;
        if (y < 15) continue;
        if (get(x, y, z) === SHALE) set(x, y, z, TURFS[face.palette]);
      }
    }
  }
  for (let z = 0; z < N; z += 1) {
    for (let x = 0; x < N; x += 1) if (get(x, 0, z) === SHALE) set(x, 0, z, TURFS[5]);
  }

  // Hollows: a handful of chambers deep in the shale, never through the outer skin.
  for (let i = 0; i < 16; i += 1) {
    const cx = 5 + Math.floor(rng() * 20);
    const cy = 5 + Math.floor(rng() * 20);
    const cz = 5 + Math.floor(rng() * 20);
    const radius = 1.6 + rng() * 2.2;
    for (let dz = -3; dz <= 3; dz += 1) {
      for (let dy = -3; dy <= 3; dy += 1) {
        for (let dx = -3; dx <= 3; dx += 1) {
          const x = cx + dx;
          const y = cy + dy;
          const z = cz + dz;
          if (!inside(x, y, z) || axial(x, z)) continue;
          if (x < 3 || x > N - 4 || y < 3 || y > N - 4 || z < 3 || z > N - 4) continue;
          if (dx * dx + dy * dy + dz * dz > radius * radius) continue;
          carve(x, y, z);
        }
      }
    }
  }

  // Diamonds in the shale: the Quartzite a Brace is crafted from.
  for (let i = 0; i < 180; i += 1) {
    const x = 3 + Math.floor(rng() * (N - 6));
    const y = 4 + Math.floor(rng() * (N - 12));
    const z = 3 + Math.floor(rng() * (N - 6));
    if (axial(x, z)) continue;
    if (get(x, y, z) === SHALE) set(x, y, z, QUARTZITE);
  }

  // Rootwood on the top face: light, fast to mine, and the material for ledges and bridges.
  for (let i = 0; i < 14; i += 1) {
    const x = 3 + Math.floor(rng() * (N - 6));
    const z = 3 + Math.floor(rng() * (N - 6));
    if (axial(x, z) || Math.max(Math.abs(x - 15), Math.abs(z - 15)) < 6) continue;
    const top = height[z * N + x];
    const trunk = 2 + Math.floor(rng() * 3);
    for (let k = 1; k <= trunk; k += 1) if (get(x, top + k, z) === AIR) set(x, top + k, z, ROOTWOOD);
  }

  // The six Facets, each at the end of its own stair, plus a chamber to stand in.
  const facets = [];
  for (const plan of FACET_PLAN) {
    const [fx, fy, fz] = plan.at;
    for (const stair of plan.stairs) {
      let [x, y, z] = stair.from;
      for (let step = 0; step < stair.steps; step += 1) {
        for (let h = 0; h < 3; h += 1) if (!axial(x, z)) carve(x, y + h, z);
        x += stair.dir[0];
        y -= 1;
        z += stair.dir[1];
      }
    }
    if (plan.stairs[0].steps === 0) {
      // The one Facet under the top face lies at the bottom of an open pit: easy to see, still a dig.
      for (let dx = -2; dx <= 2; dx += 1) {
        for (let dz = -2; dz <= 2; dz += 1) {
          for (let y = fy + 1; y < N; y += 1) carve(fx + dx, y, fz + dz);
        }
      }
    }
    for (let dz = -2; dz <= 2; dz += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const x = fx + dx;
          const y = fy + dy;
          const z = fz + dz;
          if (!inside(x, y, z) || axial(x, z)) continue;
          if (Math.abs(dx) + Math.abs(dz) > 3) continue;
          carve(x, y, z);
        }
      }
    }
    set(fx, fy, fz, FACET);
    facets.push({
      bx: fx,
      by: fy,
      bz: fz,
      x: fx - HALF + 0.5,
      y: fy - HALF + 0.5,
      z: fz - HALF + 0.5,
      palette: plan.palette,
    });
  }

  // The start: on the flat ring around the axle, facing the Pivots.
  const spawn = { x: 3.5, y: HALF, z: 3.5, yaw: -Math.PI * 0.25, pitch: -0.06 };

  const world = {
    seed,
    data,
    get,
    set,
    carve,
    height,
    facets,
    pivots: pivots(height),
    spawn,
    /** A block is solid when it is inside the cube and is not air. */
    solid(x, y, z) {
      return get(x, y, z) !== AIR;
    },
  };
  return world;
}
