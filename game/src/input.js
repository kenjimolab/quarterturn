// Keyboard, mouse and pointer lock, read once a frame into a plain input record. One-shot actions
// (place, turn, craft, restart) are cleared by the read that returns them.
export function createInput(canvas) {
  const keys = new Set();
  let lookX = 0;
  let lookY = 0;
  let mine = false;
  let wheel = 0;
  const once = { place: false, turn: 0, facet: false, craft: false, restart: false };
  const listeners = { lock: [] };
  let locked = false;

  const isLocked = () => document.pointerLockElement === canvas;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const code = event.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code)) event.preventDefault();
    keys.add(code);
    if (code === 'KeyQ') once.turn = -1;
    if (code === 'KeyE') once.turn = 1;
    if (code === 'KeyF') once.facet = true;
    if (code === 'KeyC') once.craft = true;
    if (code === 'KeyR') once.restart = true;
    if (code === 'Escape') {
      document.exitPointerLock?.();
      listeners.escape?.();
    }
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousedown', (event) => {
    if (!isLocked()) {
      canvas.requestPointerLock?.();
      return;
    }
    if (event.button === 0) mine = true;
    if (event.button === 2) once.place = true;
  });
  window.addEventListener('mouseup', () => {
    mine = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('mousemove', (event) => {
    if (!isLocked()) return;
    lookX += event.movementX || 0;
    lookY += event.movementY || 0;
  });

  window.addEventListener(
    'wheel',
    (event) => {
      wheel += Math.sign(event.deltaY);
    },
    { passive: true },
  );

  document.addEventListener('pointerlockchange', () => {
    locked = isLocked();
    if (!locked) mine = false;
    listeners.lock.forEach((fn) => fn(locked));
  });

  return {
    lock: () => canvas.requestPointerLock?.(),
    get locked() {
      return locked;
    },
    onLock(fn) {
      listeners.lock.push(fn);
    },
    onEscape(fn) {
      listeners.escape = fn;
    },
    /** The frame's input: held directions, held mouse button, and this frame's one-shot actions. */
    read(dt) {
      const forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const right = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      let slot = -1;
      for (let i = 0; i < 5; i += 1) if (keys.has(`Digit${i + 1}`)) slot = i;
      if (wheel !== 0) {
        slot = wheel;
        wheel = 0;
      }
      const frame = {
        forward,
        right,
        jump: keys.has('Space'),
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        mine,
        place: once.place,
        turn: once.turn,
        facet: once.facet,
        craft: once.craft,
        restart: once.restart,
        slot,
        lookX,
        lookY,
        dt,
      };
      lookX = 0;
      lookY = 0;
      once.place = false;
      once.turn = 0;
      once.facet = false;
      once.craft = false;
      once.restart = false;
      return frame;
    },
  };
}
