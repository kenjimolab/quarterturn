// Sound, all of it synthesised: no audio files. A short noise burst for breaking a block, a wooden
// knock for placing one, the long stone grind of a quarter turn, the gem chime, and the fall.
let ctx = null;
let master = null;

function audio() {
  if (ctx) return ctx;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  master = ctx.createGain();
  master.gain.value = 0.32;
  master.connect(ctx.destination);
  return ctx;
}

export function wakeAudio() {
  const a = audio();
  if (a && a.state === 'suspended') a.resume();
}

function noise(seconds, gain, filterFreq, type) {
  const a = audio();
  if (!a) return;
  const frames = Math.floor(a.sampleRate * seconds);
  const buffer = a.createBuffer(1, frames, a.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) channel[i] = (Math.random() * 2 - 1) * (1 - i / frames) ** 2;
  const source = a.createBufferSource();
  source.buffer = buffer;
  const filter = a.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterFreq;
  const g = a.createGain();
  g.gain.value = gain;
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + seconds);
  source.connect(filter).connect(g).connect(master);
  source.start();
}

function tone(from, to, seconds, gain, type = 'sine') {
  const a = audio();
  if (!a) return;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, a.currentTime);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), a.currentTime + seconds);
  g.gain.setValueAtTime(gain, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + seconds);
  osc.connect(g).connect(master);
  osc.start();
  osc.stop(a.currentTime + seconds + 0.02);
}

export function playSound(name) {
  const a = audio();
  if (!a) return;
  if (a.state === 'suspended') a.resume();
  switch (name) {
    case 'dig':
      noise(0.16, 0.5, 900, 'bandpass');
      break;
    case 'stone':
      noise(0.22, 0.45, 420, 'lowpass');
      break;
    case 'place':
      tone(220, 140, 0.11, 0.16, 'triangle');
      break;
    case 'turn':
      noise(0.62, 0.55, 260, 'lowpass');
      tone(90, 190, 0.62, 0.07, 'sawtooth');
      break;
    case 'chime':
      tone(880, 1320, 0.5, 0.16);
      tone(1320, 1760, 0.6, 0.08);
      break;
    case 'set':
      tone(660, 990, 0.35, 0.2);
      tone(990, 1480, 0.45, 0.1);
      break;
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, f * 1.5, 0.5, 0.16), i * 130));
      break;
    case 'fall':
      tone(420, 60, 0.7, 0.14, 'triangle');
      break;
    default:
      break;
  }
}
