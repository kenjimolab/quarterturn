// The HUD and the screens, as DOM over the WebGL canvas: the turn ring, the six gem sockets, the
// clock, the hotbar, the crosshair with its mining ring, the hint line, and the big cards.
import { FACETS, HOTBAR, TURNS_PER_RUN } from './config.js';
import { MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

const RING = 2 * Math.PI * 26;
const SWATCH = {
  shale: 'linear-gradient(160deg,#8a97ad,#5f6a80)',
  turf: 'linear-gradient(160deg,#93c964,#5d8f3c)',
  rootwood: 'linear-gradient(160deg,#b47c4c,#7c5030)',
  quartzite: 'linear-gradient(160deg,#f4f6fa,#c9cede)',
  brace: 'linear-gradient(160deg,#efe9d8,#b9b2a0)',
};

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function createUi() {
  const byId = (id) => document.getElementById(id);
  const hud = byId('hud');
  const title = byId('title');
  const end = byId('end');
  const turns = byId('turns');
  const ring = byId('ring');
  const clock = byId('clock');
  const hint = byId('hint');
  const toast = byId('toast');
  const mineFill = byId('mineFill');
  const hotbar = byId('hotbar');
  const gems = byId('gems');
  const endTitle = byId('endTitle');
  const endReason = byId('endReason');
  const endStats = byId('endStats');

  ring.setAttribute('stroke-dasharray', String(RING));

  const gemNodes = [];
  for (let i = 0; i < FACETS; i += 1) {
    const node = document.createElement('i');
    gems.appendChild(node);
    gemNodes.push(node);
  }

  const slotNodes = [];
  HOTBAR.forEach((entry, i) => {
    const box = document.createElement('div');
    box.className = 'slot';
    box.innerHTML = `<span class="key">${i + 1}</span><span class="chip" style="background:${SWATCH[entry.item]}"></span><span class="name">${entry.label}</span><span class="count">0</span>`;
    hotbar.appendChild(box);
    slotNodes.push({ box, count: box.querySelector('.count') });
  });

  let cache = {};

  function setText(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function update(game) {
    const { run, inv } = game;
    const playing = run.mode !== MODE_TITLE;
    hud.classList.toggle('hidden', !playing);
    title.classList.toggle('hidden', run.mode !== MODE_TITLE);
    end.classList.toggle('hidden', !(run.mode === MODE_WON || run.mode === MODE_LOST || run.mode === MODE_PAUSED));

    if (cache.turns !== run.turns) {
      cache.turns = run.turns;
      setText(turns, String(Math.max(0, run.turns)));
      ring.setAttribute('stroke-dashoffset', String(RING * (1 - Math.max(0, run.turns) / TURNS_PER_RUN)));
      ring.classList.toggle('low', run.turns <= 5);
    }
    if (cache.clock !== Math.floor(run.time)) {
      cache.clock = Math.floor(run.time);
      setText(clock, formatTime(run.time));
    }
    if (cache.facets !== run.facets) {
      cache.facets = run.facets;
      gemNodes.forEach((node, i) => node.classList.toggle('lit', i < run.facets));
    }
    if (cache.hint !== game.hint) {
      cache.hint = game.hint;
      setText(hint, game.hint);
      hint.classList.toggle('on', Boolean(game.hint));
    }
    if (cache.message !== run.message) {
      cache.message = run.message;
      setText(toast, run.message);
      toast.classList.toggle('on', Boolean(run.message));
    }
    const progress = game.mine?.progress ?? 0;
    if (cache.progress !== Math.round(progress * 20)) {
      cache.progress = Math.round(progress * 20);
      mineFill.style.opacity = progress > 0 ? '1' : '0';
      mineFill.style.setProperty('--p', String(progress));
    }
    slotNodes.forEach((slot, i) => {
      const entry = HOTBAR[i];
      setText(slot.count, String(inv[entry.item]));
      slot.box.classList.toggle('active', i === game.slot);
    });

    if (cache.mode !== run.mode || cache.held !== run.held) {
      cache.mode = run.mode;
      cache.held = run.held;
      if (run.mode === MODE_PAUSED) {
        setText(endTitle, 'Paused');
        setText(endReason, 'The cube waits. Click to go back in.');
        endStats.innerHTML = '<span>Esc or click to resume · R to restart this cube</span>';
      } else if (run.mode === MODE_WON) {
        setText(endTitle, 'All six Facets are set');
        setText(endReason, 'The Crown lights, the cube turns once, and the void lets you go.');
        endStats.innerHTML = `<span>Time ${formatTime(run.time)}</span><span>${run.placed} blocks placed</span><span>${Math.max(0, run.turns)} turns left</span>`;
      } else if (run.mode === MODE_LOST) {
        setText(endTitle, run.reason === 'Out of turns' ? 'No turns left' : 'Lost to the void');
        setText(endReason, run.reason === 'Out of turns' ? 'The layers are still. Six Facets were not enough time.' : 'The cube floats in nothing. Nothing catches you.');
        endStats.innerHTML = `<span>${run.facets} of ${FACETS} Facets set</span><span>Time ${formatTime(run.time)}</span><span>${run.placed} blocks placed</span>`;
      }
    }
  }

  return { update, formatTime, setVisible: (on) => hud.classList.toggle('hidden', !on) };
}
