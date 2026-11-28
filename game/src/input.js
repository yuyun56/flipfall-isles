// Keyboard, pointer-lock mouse look, wheel and clicks, reduced to the handful of actions the loop
// reads. Nothing here knows about the game's state: a click starts the run, locks the pointer and
// swings the pick at the same time, which is what a first-person sandbox wants anyway.
// Keys that the page would otherwise scroll or type with are preventDefault()ed.

const MOVEMENT_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'KeyF', 'KeyR', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Enter',
]);

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const look = { dx: 0, dy: 0 };
  const buttons = { left: false, right: false };
  let wheel = 0;
  let startClick = false;
  let locked = false;

  window.addEventListener('keydown', (event) => {
    if (MOVEMENT_KEYS.has(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    keys.clear();
    buttons.left = false;
    buttons.right = false;
  });

  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
  });

  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) {
      buttons.left = true;
      startClick = true;
      if (!locked) {
        const request = canvas.requestPointerLock?.();
        if (request && typeof request.catch === 'function') request.catch(() => {});
      }
    } else if (event.button === 2) {
      buttons.right = true;
    }
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) buttons.left = false;
    else if (event.button === 2) buttons.right = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('mousemove', (event) => {
    if (!locked) return;
    look.dx += event.movementX ?? 0;
    look.dy += event.movementY ?? 0;
  });

  window.addEventListener('wheel', (event) => {
    if (!locked) return;
    wheel += Math.sign(event.deltaY);
  }, { passive: true });

  return {
    takeLook() {
      const out = { dx: look.dx, dy: look.dy };
      look.dx = 0;
      look.dy = 0;
      return out;
    },
    takeActions() {
      // slot: -1 leaves the selection alone, -2/-3 step it forward/back from the wheel.
      const actions = {
        start: pressed.has('Enter') || startClick,
        flip: pressed.has('KeyF'),
        restart: pressed.has('KeyR'),
        slot: -1,
      };
      for (let i = 0; i < 5; i += 1) if (pressed.has(`Digit${i + 1}`)) actions.slot = i;
      if (wheel !== 0) actions.slot = wheel > 0 ? -2 : -3;
      wheel = 0;
      pressed.clear();
      startClick = false;
      return actions;
    },
    clearClicks() {
      startClick = false;
      buttons.left = false;
      buttons.right = false;
    },
    move() {
      let forward = 0;
      let strafe = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) forward += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) forward -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) strafe += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) strafe -= 1;
      return { forward, strafe };
    },
    get jump() { return keys.has('Space'); },
    get sprint() { return keys.has('ShiftLeft') || keys.has('ShiftRight'); },
    get dig() { return buttons.left; },
    get place() { return buttons.right; },
    get pointerLocked() { return locked; },
    requestLock() {
      if (!locked) {
        const request = canvas.requestPointerLock?.();
        if (request && typeof request.catch === 'function') request.catch(() => {});
      }
    },
  };
}
