// Boot and the one loop: input is read every frame, the sortie advances in fixed 1/60 s steps and
// the renderer paints what is there. ?seed=N fixes the world; ?shot=start|play|flip|shrine stages a
// deterministic scene instead of the loop, paints it a few times and sets window.__shotReady.
// The best time lives in localStorage and degrades to this visit when storage is unavailable.

import { HOTBAR, STEP } from './config.js';
import { createGame, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createHud } from './hud.js';
import { createInput } from './input.js';
import { createRenderer } from './renderer.js';
import { stageShot } from './shots.js';
import { createAtlas } from './textures.js';

const BEST_KEY = 'flipfall.sky-crystal.best';
const MAX_FRAME = 0.1;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261128;

const canvas = document.getElementById('game');
const atlas = createAtlas();
const game = createGame(seed);
const renderer = createRenderer(canvas, game.world, atlas);
const hud = createHud(atlas);

// Handy in a browser console, and how the shot scenes and local checks reach the live game.
window.__flipfall = game;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function writeBest(seconds) {
  try {
    window.localStorage.setItem(BEST_KEY, String(seconds));
  } catch {
    // Storage can be off; the best then lasts this visit only.
  }
}

function restart() {
  game.reset();
  game.start();
  game.run.best = game.run.best || readBest();
}

function runShot(name) {
  stageShot(name, game);
  let painted = 0;
  function paint() {
    renderer.render(game);
    hud.update(game);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  game.run.best = readBest();
  hud.onFlip(() => {
    game.flip();
    input.requestLock();
  });

  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    const look = input.takeLook();
    if (look.dx !== 0 || look.dy !== 0) game.look(look.dx, look.dy);

    const actions = input.takeActions();
    if (actions.slot >= 0) game.selectSlot(actions.slot);
    else if (actions.slot === -2) game.selectSlot((game.run.slot + 1) % HOTBAR.length);
    else if (actions.slot === -3) game.selectSlot((game.run.slot + HOTBAR.length - 1) % HOTBAR.length);

    if (game.run.mode === MODE_TITLE && (actions.start || actions.flip)) {
      game.start();
      input.requestLock();
    }
    if (game.run.mode === MODE_WON && actions.restart) restart();
    else if (game.run.mode === MODE_PLAY && actions.restart) restart();
    if (actions.flip && game.run.mode === MODE_PLAY) game.flip();

    const move = input.move();
    let wasPlaying = game.run.mode === MODE_PLAY;
    while (accumulator >= STEP) {
      game.step(STEP, {
        forward: move.forward,
        strafe: move.strafe,
        jump: input.jump,
        sprint: input.sprint,
        dig: input.dig,
        place: input.place,
      });
      if (wasPlaying && game.run.mode === MODE_WON) {
        if (game.run.best === 0 || game.run.time < game.run.best) {
          game.run.best = Math.floor(game.run.time * 1000) / 1000;
          writeBest(game.run.best);
        }
      }
      wasPlaying = game.run.mode === MODE_PLAY;
      accumulator -= STEP;
    }

    hud.update(game);
    renderer.render(game);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) last = performance.now();
  });
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
