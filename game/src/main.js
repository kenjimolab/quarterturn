// Boot and the one loop. ?seed=N fixes the cube; ?shot=title|twist|facet|crown stages one picture;
// nothing else is needed to play: this folder opens straight from disk.
import { STEP } from './config.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { createUi } from './ui.js';
import { wakeAudio } from './audio.js';

const MAX_FRAME = 0.2;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const game = createGame(seed);
const ui = createUi();

game.onMesh = (si, vertices) => renderer.setSlab(si, vertices);
game.onCrown = (vertices) => renderer.setCrown(vertices);

function frameShot() {
  stageShot(shot, game);
  ui.update(game);
  let painted = 0;
  const paint = () => {
    renderer.draw(game, 0);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
}

function runGame() {
  game.reset(seed);
  game.run.mode = MODE_TITLE;
  const input = createInput(canvas);
  const playButton = document.getElementById('play');
  const againButton = document.getElementById('again');
  const newButton = document.getElementById('newCube');

  const enter = () => {
    wakeAudio();
    if (game.run.mode === MODE_TITLE) game.start();
    else game.resume();
    input.lock();
  };
  playButton.addEventListener('click', enter);
  document.getElementById('title').addEventListener('click', enter);
  againButton.addEventListener('click', (event) => {
    event.stopPropagation();
    game.reset(game.seed);
    input.lock();
  });
  newButton.addEventListener('click', (event) => {
    event.stopPropagation();
    game.newCube();
    input.lock();
  });
  document.getElementById('end').addEventListener('click', () => {
    if (game.run.mode === MODE_PAUSED) {
      game.resume();
      input.lock();
    }
  });

  input.onLock((locked) => {
    if (locked) {
      if (game.run.mode === MODE_PAUSED || game.run.mode === MODE_TITLE) game.resume();
      if (game.run.mode === MODE_TITLE) game.start();
    } else if (game.run.mode === MODE_PLAY) {
      game.pause();
    }
  });
  input.onEscape(() => {
    if (game.run.mode === MODE_PLAY) game.pause();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) game.pause();
  });

  let last = performance.now();
  let accumulator = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const running = game.run.mode === MODE_PLAY || game.turn.active;
    if (running) {
      while (accumulator >= STEP) {
        game.step(STEP, input.read(STEP));
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      input.read(STEP);
      game.time += 0.016;
      if (game.run.mode === MODE_TITLE) game.orbit(game.time);
      game.buildGlows();
    }
    ui.update(game);
    renderer.draw(game, game.time);
    canvas.dataset.mode = game.run.mode === MODE_WON || game.run.mode === MODE_LOST ? 'over' : game.run.mode;
  }
  requestAnimationFrame(frame);
}

if (shot) frameShot();
else runGame();
