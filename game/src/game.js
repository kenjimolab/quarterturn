// The game itself: one cube, one player, one tally of turns. Everything the HUD shows is here.
import {
  AIR,
  BLOCKS,
  BRACE,
  CORESTONE,
  CROWN,
  FACET,
  FACETS,
  HALF,
  HOTBAR,
  N,
  PLAYER,
  QUARTZITE,
  SHALE,
  TURNS_PER_RUN,
  TURN_BONUS,
  TURN_SECONDS,
  TURFS,
  paletteAt,
} from './config.js';
import { buildLooseMesh, buildSlabMesh } from './mesh.js';
import { createPlayer, playerInBlock, stepPlayer } from './player.js';
import { forwardFrom } from './math.js';
import { layerSlabs, playerOnLayer, rotateLayer } from './turn.js';
import { playSound } from './audio.js';
import { createWorld, slabOf } from './world.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

/** The Crown stands on the axle's cap, above the grid, so no turn can ever carry it away. */
const crownBase = [];
for (let x = 13; x <= 16; x += 1) for (let z = 13; z <= 16; z += 1) crownBase.push({ x, y: 30, z });
const crownSpikes = [
  { x: 13, y: 31, z: 13 },
  { x: 13, y: 32, z: 13 },
  { x: 16, y: 31, z: 13 },
  { x: 16, y: 32, z: 13 },
  { x: 13, y: 31, z: 16 },
  { x: 13, y: 32, z: 16 },
  { x: 16, y: 31, z: 16 },
  { x: 16, y: 32, z: 16 },
];
export const CROWN_BLOCKS = [...crownBase, ...crownSpikes].map((b) => ({ ...b, id: CROWN }));

export const CROWN_POS = { x: 0, y: 16, z: 0 };
/** Where the six Facets sit once they are set: a small ring around the Crown's cap. */
export const SOCKETS = Array.from({ length: FACETS }, (_, i) => {
  const a = (i / FACETS) * Math.PI * 2 + Math.PI / 6;
  return { x: Math.cos(a) * 1.2, y: 17.4, z: Math.sin(a) * 1.2 };
});

const NEIGHBOURS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function raycast(world, origin, dir, maxDist) {
  let x = Math.floor(origin.x + HALF);
  let y = Math.floor(origin.y + HALF);
  let z = Math.floor(origin.z + HALF);
  const stepX = dir[0] > 0 ? 1 : -1;
  const stepY = dir[1] > 0 ? 1 : -1;
  const stepZ = dir[2] > 0 ? 1 : -1;
  const dX = dir[0] === 0 ? Infinity : Math.abs(1 / dir[0]);
  const dY = dir[1] === 0 ? Infinity : Math.abs(1 / dir[1]);
  const dZ = dir[2] === 0 ? Infinity : Math.abs(1 / dir[2]);
  const local = [origin.x + HALF, origin.y + HALF, origin.z + HALF];
  const frac = [local[0] - x, local[1] - y, local[2] - z];
  let tMaxX = dir[0] > 0 ? (1 - frac[0]) * dX : frac[0] * dX;
  let tMaxY = dir[1] > 0 ? (1 - frac[1]) * dY : frac[1] * dY;
  let tMaxZ = dir[2] > 0 ? (1 - frac[2]) * dZ : frac[2] * dZ;
  let t = 0;
  let normal = [0, 1, 0];
  for (let guard = 0; guard < 64; guard += 1) {
    const id = world.get(x, y, z);
    if (id !== AIR) return { kind: 'block', bx: x, by: y, bz: z, id, dist: t, normal };
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX;
      t = tMaxX;
      tMaxX += dX;
      normal = [-stepX, 0, 0];
    } else if (tMaxY < tMaxZ) {
      y += stepY;
      t = tMaxY;
      tMaxY += dY;
      normal = [0, -stepY, 0];
    } else {
      z += stepZ;
      t = tMaxZ;
      tMaxZ += dZ;
      normal = [0, 0, -stepZ];
    }
    if (t > maxDist) return null;
  }
  return null;
}

/** Ray against a small axis-aligned box: the Pivots float, so there is no block to hit instead. */
function rayBox(origin, dir, centre, half) {
  let tmin = -Infinity;
  let tmax = Infinity;
  for (const axis of ['x', 'y', 'z']) {
    const o = origin[axis] - centre[axis];
    const d = dir[axis === 'x' ? 0 : axis === 'y' ? 1 : 2];
    if (Math.abs(d) < 1e-6) {
      if (Math.abs(o) > half) return null;
      continue;
    }
    const t1 = (-half - o) / d;
    const t2 = (half - o) / d;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
  }
  if (tmax < 0 || tmin > tmax) return null;
  return Math.max(0, tmin);
}

export function createGame(seed) {
  const game = {
    seed,
    world: null,
    player: null,
    view: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 74 },
    run: { mode: MODE_TITLE, facets: 0, turns: TURNS_PER_RUN, time: 0, placed: 0, held: 0, message: '', messageT: 0, reason: '' },
    inv: { shale: 0, turf: 0, rootwood: 0, quartzite: 0, brace: 0 },
    slot: 0,
    turn: { active: false, axis: 'x', layer: 0, dir: 1, t: 0, slabs: new Set() },
    target: null,
    hint: '',
    mine: { key: '', progress: 0 },
    glows: [],
    lights: [],
    onMesh: () => {},
    freeCam: false,
    time: 0,
  };

  game.rebuild = (si, exclude) => game.onMesh(si, buildSlabMesh(game.world, si, exclude ?? (() => false)));
  const rebuildAll = (exclude) => {
    for (let si = 0; si < 27; si += 1) game.rebuild(si, exclude ?? (() => false));
  };
  const rebuildAround = (bx, by, bz) => {
    const slabs = new Set([slabOf(bx, by, bz)]);
    for (const [dx, dy, dz] of NEIGHBOURS) {
      const x = bx + dx;
      const y = by + dy;
      const z = bz + dz;
      if (x >= 0 && y >= 0 && z >= 0 && x < N && y < N && z < N) slabs.add(slabOf(x, y, z));
    }
    for (const si of slabs) game.rebuild(si);
  };

  function toast(text) {
    game.run.message = text;
    game.run.messageT = 2.6;
  }

  function refreshLights() {
    const lights = [];
    for (let z = 0; z < N; z += 1) {
      for (let y = 0; y < N; y += 1) {
        for (let x = 0; x < N; x += 1) {
          if (game.world.data[x + N * (y + N * z)] !== FACET) continue;
          lights.push({ x: x - HALF + 0.5, y: y - HALF + 0.5, z: z - HALF + 0.5 });
        }
      }
    }
    game.lights = lights;
  }

  game.reset = (nextSeed) => {
    const seedNow = nextSeed ?? game.seed;
    game.seed = seedNow;
    game.world = createWorld(seedNow);
    game.player = createPlayer(game.world.spawn);
    game.run = { ...game.run, mode: MODE_PLAY, facets: 0, turns: TURNS_PER_RUN, time: 0, placed: 0, held: 0, message: '', messageT: 0, reason: '' };
    game.inv = { shale: 0, turf: 0, rootwood: 0, quartzite: 0, brace: 0 };
    game.slot = 0;
    game.turn = { active: false, axis: 'x', layer: 0, dir: 1, t: 0, slabs: new Set() };
    game.target = null;
    game.mine = { key: '', progress: 0 };
    game.freeCam = false;
    refreshLights();
    rebuildAll();
    game.onCrown?.(buildLooseMesh(CROWN_BLOCKS));
    game.syncView();
  };

  game.syncView = () => {
    if (game.freeCam || !game.player) return;
    const p = game.player;
    game.view.x = p.x;
    game.view.y = p.y + PLAYER.eye;
    game.view.z = p.z;
    game.view.yaw = p.yaw;
    game.view.pitch = p.pitch;
    game.view.fov = 74;
  };

  function lose(reason) {
    if (game.run.mode !== MODE_PLAY) return;
    game.run.mode = MODE_LOST;
    game.run.reason = reason;
    playSound('fall');
  }

  function win() {
    game.run.mode = MODE_WON;
    playSound('win');
  }

  function checkTurns() {
    if (game.run.facets >= FACETS) return;
    if (game.run.turns <= 0 && game.run.held === 0) lose('Out of turns');
  }

  function updateTarget() {
    const p = game.player;
    const eye = { x: p.x, y: p.y + PLAYER.eye, z: p.z };
    const dir = forwardFrom(p.yaw, p.pitch);
    let best = null;
    const hit = raycast(game.world, eye, dir, PLAYER.reach);
    if (hit) best = hit;
    for (const pivot of game.world.pivots) {
      const t = rayBox(eye, dir, pivot, 0.5);
      if (t !== null && t <= PLAYER.reach && (!best || t < best.dist)) best = { kind: 'pivot', dist: t, pivot };
    }
    game.target = best;
    if (best?.kind === 'pivot') {
      const { axis, layer } = best.pivot;
      game.hint = playerOnLayer(p, axis, layer)
        ? 'Step off this layer, then turn it'
        : `Q / E  turn ${axis === 'x' ? 'X' : 'Z'} layer ${layer + 1}`;
    } else if (Math.hypot(p.x - CROWN_POS.x, p.z - CROWN_POS.z) < 3.4 && Math.abs(p.y - 15) < 3 && game.run.held > 0) {
      game.hint = 'F  set a Facet into the Crown';
    } else {
      game.hint = '';
    }
  }

  function breakBlock() {
    const t = game.target;
    if (!t || t.kind !== 'block') return;
    const { bx, by, bz, id } = t;
    if (BLOCKS[id].mine === Infinity) {
      toast(`${BLOCKS[id].name} will not break`);
      return;
    }
    game.world.set(bx, by, bz, AIR);
    if (id === FACET) {
      game.run.held += 1;
      toast('Facet recovered — take it to the Crown');
      playSound('chime');
    } else if (BLOCKS[id].item) {
      game.inv[BLOCKS[id].item] += 1;
      playSound(id === SHALE ? 'stone' : 'dig');
    }
    rebuildAround(bx, by, bz);
    refreshLights();
  }

  function placeBlock() {
    const t = game.target;
    if (!t || t.kind !== 'block') return;
    const entry = HOTBAR[game.slot];
    const count = game.inv[entry.item];
    if (!count) {
      toast(`No ${entry.label.toLowerCase()} to place`);
      return;
    }
    const bx = t.bx + t.normal[0];
    const by = t.by + t.normal[1];
    const bz = t.bz + t.normal[2];
    if (bx < 0 || by < 0 || bz < 0 || bx >= N || by >= N || bz >= N) return;
    if (game.world.get(bx, by, bz) !== AIR) return;
    if (playerInBlock(game.player, bx, by, bz)) return;
    let id = entry.block;
    if (entry.item === 'turf') {
      const palette = paletteAt(bx - HALF + 0.5, by - HALF + 0.5, bz - HALF + 0.5);
      id = TURFS[palette];
    }
    game.world.set(bx, by, bz, id);
    game.inv[entry.item] -= 1;
    game.run.placed += 1;
    rebuildAround(bx, by, bz);
    refreshLights();
    playSound('place');
  }

  function startTurn(dir) {
    const t = game.target;
    if (!t || t.kind !== 'pivot') return;
    const { axis, layer } = t.pivot;
    if (game.turn.active) return;
    if (game.run.turns <= 0) {
      toast('No turns left');
      return;
    }
    if (!game.player.grounded) {
      toast('Land before you turn a layer');
      return;
    }
    if (playerOnLayer(game.player, axis, layer)) {
      toast('Step off this layer first');
      return;
    }
    game.turn = { active: true, axis, layer, dir, t: 0, slabs: new Set(layerSlabs(axis, layer)) };
    const moving = game.turn.slabs;
    for (let si = 0; si < 27; si += 1) {
      game.rebuild(si, moving.has(si) ? (other) => !moving.has(other) : (other) => moving.has(other));
    }
    game.run.turns -= 1;
    playSound('turn');
  }

  function advanceTurn(dt) {
    const turn = game.turn;
    turn.t += dt;
    if (turn.t < TURN_SECONDS) return;
    rotateLayer(game.world, turn.axis, turn.layer, turn.dir);
    game.turn = { ...turn, active: false, t: 0, slabs: new Set() };
    rebuildAll();
    refreshLights();
    checkTurns();
  }

  function setFacet() {
    const p = game.player;
    if (game.run.held <= 0) return;
    if (Math.hypot(p.x - CROWN_POS.x, p.z - CROWN_POS.z) > 3.4 || Math.abs(p.y - 15) > 3) {
      toast('Stand at the Crown to set a Facet');
      return;
    }
    game.run.held -= 1;
    game.run.facets += 1;
    game.run.turns += TURN_BONUS;
    playSound('set');
    if (game.run.facets >= FACETS) {
      win();
      return;
    }
    toast(`Facet set — ${TURN_BONUS} turns back`);
  }

  function craft() {
    if (game.inv.quartzite < 2) {
      toast('A Brace takes 2 Quartzite');
      return;
    }
    game.inv.quartzite -= 2;
    game.inv.brace += 1;
    toast('Brace crafted — it will not turn with the land');
    playSound('place');
  }

  function buildGlows() {
    const list = [];
    for (const light of game.lights) list.push({ ...light, y: light.y + 0.55, size: 2.1, color: [0.95, 0.6, 0.22] });
    for (const pivot of game.world.pivots) {
      list.push({ x: pivot.x, y: pivot.y, z: pivot.z, size: 1.5, color: pivot.axis === 'x' ? [0.85, 0.4, 0.22] : [0.35, 0.62, 0.9] });
    }
    SOCKETS.forEach((s, i) => {
      const full = i < game.run.facets;
      list.push({ ...s, size: full ? 1.0 : 0.7, color: full ? [0.95, 0.7, 0.28] : [0.34, 0.24, 0.5] });
    });
    list.push({ ...CROWN_POS, y: CROWN_POS.y + 1.4, size: 1.5, color: [0.8, 0.58, 0.26] });
    game.glows = list;
  }

  /** One simulation step, with input read from the keyboard and mouse. */
  game.step = (dt, input) => {
    game.time += dt;
    const { run } = game;
    buildGlows();
    if (game.turn.active) {
      advanceTurn(dt);
      return;
    }
    if (run.mode !== MODE_PLAY) return;
    run.time += dt;
    if (run.messageT > 0) {
      run.messageT -= dt;
      if (run.messageT <= 0) run.message = '';
    }
    const p = game.player;
    p.pitch = clamp(p.pitch + input.lookY * PLAYER.look, -1.54, 1.54);
    p.yaw -= input.lookX * PLAYER.look;
    stepPlayer(game.world, p, dt, input);
    updateTarget();

    if (input.turn) startTurn(input.turn);
    if (input.place) placeBlock();
    if (input.facet) setFacet();
    if (input.craft) craft();
    if (input.slot >= 0) game.slot = input.slot;
    if (input.restart) {
      game.reset();
      return;
    }

    if (input.mine && game.target?.kind === 'block') {
      const { bx, by, bz, id } = game.target;
      const key = `${bx},${by},${bz}`;
      if (game.mine.key !== key) {
        game.mine.key = key;
        game.mine.progress = 0;
      }
      if (BLOCKS[id].mine === Infinity) {
        game.mine.progress = 0;
      } else {
        game.mine.progress += dt / BLOCKS[id].mine;
        if (game.mine.progress >= 1) {
          game.mine.progress = 0;
          breakBlock();
        }
      }
    } else {
      game.mine.progress = 0;
      game.mine.key = '';
    }

    if (p.y < -22) lose('Fell into the void');
    game.syncView();
  };

  game.start = () => {
    game.reset(game.seed);
    game.run.mode = MODE_PLAY;
  };

  /** The title screen's slow orbit around the cube, so the front page is the world itself. */
  game.orbit = (time) => {
    const angle = time * 0.05 + 0.8;
    const from = { x: Math.cos(angle) * 44, y: 20 + Math.sin(time * 0.09) * 3, z: Math.sin(angle) * 44 };
    const at = { x: 0, y: 3, z: 0 };
    const dx = at.x - from.x;
    const dy = at.y - from.y;
    const dz = at.z - from.z;
    const length = Math.hypot(dx, dy, dz);
    game.view.x = from.x;
    game.view.y = from.y;
    game.view.z = from.z;
    game.view.yaw = Math.atan2(-dx / length, -dz / length);
    game.view.pitch = Math.asin(dy / length);
    game.view.fov = 64;
    game.freeCam = true;
  };

  game.pause = () => {
    if (game.run.mode === MODE_PLAY) game.run.mode = MODE_PAUSED;
  };
  game.resume = () => {
    if (game.run.mode === MODE_PAUSED) game.run.mode = MODE_PLAY;
  };
  game.newCube = () => game.reset(Math.floor(Math.random() * 4294967296));
  game.toast = toast;
  game.buildGlows = buildGlows;
  game.rebuildAll = rebuildAll;

  return game;
}
