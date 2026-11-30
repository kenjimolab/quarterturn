// The four staged scenes behind ?shot=title|twist|facet|crown. Each one loads the real world from
// the seed, puts the camera exactly where the picture needs it, freezes a layer mid-turn where the
// pitch calls for it, and sets the HUD to the numbers the picture talks about.
import { MODE_PLAY, MODE_TITLE, CROWN_POS } from './game.js';
import { layerSlabs } from './turn.js';
import { ROOTWOOD } from './config.js';

/** Point a free camera at a world position. */
function lookAt(game, from, at) {
  const dx = at.x - from.x;
  const dy = at.y - from.y;
  const dz = at.z - from.z;
  const length = Math.hypot(dx, dy, dz) || 1;
  game.view.x = from.x;
  game.view.y = from.y;
  game.view.z = from.z;
  game.view.pitch = Math.asin(dy / length);
  game.view.yaw = Math.atan2(-dx / length, -dz / length);
  game.view.fov = 74;
  game.freeCam = true;
}

/** Hold a layer part way through its quarter, with the meshes detached as they are in a real turn. */
function freezeTurn(game, axis, layer, dir, fraction) {
  const slabs = new Set(layerSlabs(axis, layer));
  game.turn = { active: true, axis, layer, dir, t: fraction, slabs };
  for (let si = 0; si < 27; si += 1) {
    game.rebuild(si, slabs.has(si) ? (other) => !slabs.has(other) : (other) => slabs.has(other));
  }
}

function stand(game, x, y, z) {
  game.player.x = x;
  game.player.y = y;
  game.player.z = z;
  game.player.vy = 0;
  game.player.grounded = true;
}

export function stageShot(name, game) {
  game.reset(7);
  game.run.mode = MODE_TITLE;
  game.freeCam = false;

  if (name === 'title') {
    lookAt(game, { x: 29, y: 21, z: 33 }, { x: -1, y: 4, z: 0 });
    freezeTurn(game, 'x', 2, -1, 0.28);
    game.run.turns = 24;
    game.run.facets = 2;
    game.run.time = 214;
    game.run.placed = 18;
    game.buildGlows();
    return;
  }

  game.run.mode = MODE_PLAY;
  game.inv = { shale: 14, turf: 9, rootwood: 6, quartzite: 2, brace: 1 };
  game.slot = 1;

  if (name === 'twist') {
    // A player-built Rootwood ledge sits on the quarter that is about to swing out with it.
    for (const [x, z] of [[24, 19], [25, 19], [25, 20], [24, 21], [26, 20], [23, 19]]) {
      game.world.set(x, 29, z, ROOTWOOD);
      game.world.set(x, 30, z, ROOTWOOD);
    }
    game.rebuildAll();
    lookAt(game, { x: 30, y: 31, z: 35 }, { x: -2, y: 1, z: 0 });
    freezeTurn(game, 'x', 2, -1, 0.5);
    game.run.facets = 2;
    game.run.turns = 17;
    game.run.time = 428;
    game.run.placed = 26;
    game.hint = 'Q / E  turn this quarter';
    game.buildGlows();
    return;
  }

  if (name === 'facet') {
    const facet = game.world.facets[0];
    const from = { x: facet.x + 0.4, y: 16.6, z: facet.z + 3.7 };
    lookAt(game, from, { x: facet.x, y: facet.y + 0.9, z: facet.z });
    game.run.facets = 3;
    game.run.held = 1;
    game.run.turns = 9;
    game.run.time = 536;
    game.run.placed = 44;
    game.hint = 'Hold left click to cut the Facet free';
    game.buildGlows();
    return;
  }

  // crown: back at the axle, four Facets already set.
  lookAt(game, { x: 4.8, y: 17.1, z: 6.0 }, { x: CROWN_POS.x, y: CROWN_POS.y + 0.5, z: CROWN_POS.z });
    game.run.facets = 4;
  game.run.turns = 11;
  game.run.time = 612;
  game.run.placed = 37;
  game.hint = 'F  set a Facet into the Crown';
  game.buildGlows();
}
