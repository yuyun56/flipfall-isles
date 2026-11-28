// The four screenshot scenes behind ?shot=start|play|flip|shrine. Each one restarts the same seeded
// world and plays the real rules forward — building, aiming, holding the pick, flipping — so the same
// seed always paints the same frame. Nothing here is drawn by hand: the renderer sees ordinary game
// state.
// Scene names come from shots.json; anything unrecognised falls back to the title scene.

import { AIR, DIRT, SAND, STONE, WOOD } from './blocks.js';
import { PLAYER, STEP, UNDER } from './config.js';
import { MODE_TITLE } from './game.js';

const IDLE = { forward: 0, strafe: 0, jump: false, sprint: false, dig: false, place: false };

function play(game, seconds, controls = {}) {
  for (let t = 0; t < seconds; t += STEP) game.step(STEP, { ...IDLE, ...controls });
}

/** Build a small cairn in front of the explorer, mine part of it, leave the pick mid-swing. */
function stagePlay(game) {
  const { world, player } = game;
  const bx = Math.floor(player.x);
  const bz = Math.floor(player.z);
  const ground = world.groundY(bx, bz) + 1;

  const tries = [
    [bx + 1, ground, bz - 3, STONE],
    [bx + 1, ground + 1, bz - 3, STONE],
    [bx + 1, ground + 2, bz - 3, SAND],
    [bx + 2, ground, bz - 3, WOOD],
    [bx + 2, ground + 1, bz - 3, WOOD],
    [bx, ground, bz - 3, DIRT],
    [bx - 1, ground, bz - 3, DIRT],
    [bx - 1, ground + 1, bz - 3, SAND],
  ];
  for (const [x, y, z, id] of tries) {
    if (world.get(x, y, z) === AIR) game.placeAt(x, y, z, id);
  }

  game.run.slot = 1; // stone in hand
  player.yaw = 0.24;
  player.pitch = -0.06;
  game.aimAt(bx + 1.5, ground + 1.5, bz - 2.5);
  play(game, 0.35, { dig: true });
  game.run.time = 96.4;
  game.say('Cracks spread through the stone');
}

/** Fall up toward the inverted isle, camera over. */
function stageFlip(game) {
  game.flip();
  let guard = 0;
  while (game.player.y < 24 && guard < 600) {
    play(game, 0.05);
    guard += 1;
  }
  const { player } = game;
  player.yaw = 0.42;
  player.pitch = -0.08;
  game.run.time = 118.7;
  game.say('Mid-flip — the inverted isle is coming up to meet you');
}

/** Stand under the inverted island at the crystal shrine. */
function stageShrine(game) {
  const { world, player } = game;
  game.teleport({
    sign: -1,
    x: UNDER.cx + 4.3,
    y: UNDER.surface - PLAYER.halfHeight - 0.02,
    z: UNDER.cz + 1.6,
    yaw: 0,
    pitch: 0,
    onGround: true,
  });
  const crystal = world.crystalPosition;
  game.aimAt(crystal.x, crystal.y + 0.3, crystal.z);
  play(game, 0.2);
  game.run.time = 141.2;
  game.say('The Sky Crystal hums under the shrine');
}

/** Set the game to the named scene (any unknown name is start), keeping the seed's world. */
export function stageShot(name, game) {
  game.reset();
  if (name === 'play') {
    game.start();
    stagePlay(game);
    return;
  }
  if (name === 'flip') {
    game.start();
    stageFlip(game);
    return;
  }
  if (name === 'shrine') {
    game.start();
    stageShrine(game);
    return;
  }
  // start: the title card over the spawn view, both skies in frame.
  game.run.mode = MODE_TITLE;
  game.player.yaw = 0.62;
  game.player.pitch = 0.1;
  game.refreshObjective();
}
