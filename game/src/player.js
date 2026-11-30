// Moving and colliding: a box of the player walks the block grid one axis at a time, so a wall
// stops it cleanly and a ledge carries it. Gravity points down, always, even when the land turns.
import { BLOCKS, HALF, N, PLAYER } from './config.js';

export function createPlayer(spawn) {
  return {
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: spawn.yaw,
    pitch: spawn.pitch,
    grounded: false,
  };
}

const blockX = (x) => Math.floor(x + HALF);
const solidAt = (world, bx, by, bz) => {
  if (bx < 0 || by < 0 || bz < 0 || bx >= N || by >= N || bz >= N) return false;
  const id = world.data[bx + N * (by + N * bz)];
  return id !== 0 && Boolean(BLOCKS[id]?.solid);
};

/** Nudge the player out of any block it now overlaps on one axis. */
function resolve(world, p, axis, delta) {
  const h = PLAYER.half;
  const x0 = blockX(p.x - h);
  const x1 = blockX(p.x + h);
  const y0 = Math.floor(p.y + HALF);
  const y1 = Math.floor(p.y + PLAYER.height + HALF);
  const z0 = blockX(p.z - h);
  const z1 = blockX(p.z + h);
  for (let by = y0; by <= y1; by += 1) {
    for (let bz = z0; bz <= z1; bz += 1) {
      for (let bx = x0; bx <= x1; bx += 1) {
        if (!solidAt(world, bx, by, bz)) continue;
        if (axis === 'x') p.x = delta > 0 ? bx - HALF - h - 1e-3 : bx - HALF + 1 + h + 1e-3;
        else if (axis === 'z') p.z = delta > 0 ? bz - HALF - h - 1e-3 : bz - HALF + 1 + h + 1e-3;
        else p.y = delta > 0 ? by - HALF - PLAYER.height - 1e-3 : by - HALF + 1 + 1e-3;
        return true;
      }
    }
  }
  return false;
}

/**
 * Advance `p` by `dt` with `input` (forward, right in [-1, 1], jump, sprint). `world.solid` is read
 * through the block array, which is what makes a turned layer solid in its new place.
 */
export function stepPlayer(world, p, dt, input) {
  const speed = input.sprint ? PLAYER.sprint : PLAYER.speed;
  const cos = Math.cos(p.yaw);
  const sin = Math.sin(p.yaw);
  const wantX = -sin * input.forward + cos * input.right;
  const wantZ = -cos * input.forward - sin * input.right;
  const len = Math.hypot(wantX, wantZ) || 1;
  p.vx = (wantX / len) * speed * (input.forward || input.right ? 1 : 0);
  p.vz = (wantZ / len) * speed * (input.forward || input.right ? 1 : 0);

  p.vy -= PLAYER.gravity * dt;
  if (input.jump && p.grounded) {
    p.vy = PLAYER.jump;
    p.grounded = false;
  }
  p.vy = Math.max(p.vy, -42);

  p.x += p.vx * dt;
  if (resolve(world, p, 'x', p.vx)) p.vx = 0;
  p.z += p.vz * dt;
  if (resolve(world, p, 'z', p.vz)) p.vz = 0;
  p.y += p.vy * dt;
  const hit = resolve(world, p, 'y', p.vy);
  if (hit) {
    p.grounded = p.vy < 0;
    p.vy = 0;
  } else if (p.vy < -0.4) {
    p.grounded = false;
  }
}

/** Does the player's box touch this block? Used to refuse placing a block inside yourself. */
export function playerInBlock(p, bx, by, bz) {
  const h = PLAYER.half;
  return (
    p.x + h > bx - HALF &&
    p.x - h < bx - HALF + 1 &&
    p.y + PLAYER.height > by - HALF &&
    p.y < by - HALF + 1 &&
    p.z + h > bz - HALF &&
    p.z - h < bz - HALF + 1
  );
}
