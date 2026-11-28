// The sortie itself: the world, the explorer and the rules that join them. Mining and building are
// raycasts against the voxel grid; the objective is the Sky Crystal hanging under the inverted isle;
// flipping gravity moves the explorer to the other island's rules, and a fall only costs time and
// the crystal. All of it runs the same whether a person is playing or a screenshot scene is staged.
// The staged scenes call the same step() and flip() as the keyboard loop, so there is one rulebook.

import { AIR, BLOCKS, CLOUD } from './blocks.js';
import { CRYSTAL, HARDNESS, HOTBAR, PLAYER, START_INVENTORY, TOP } from './config.js';
import {
  applyLook, cameraView, createPlayer, eyePoint, placeOnGround, stepPlayer,
} from './player.js';
import { createWorld } from './world.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_WON = 'won';

/** What a mined block leaves in the pack (grass turns into plain dirt). */
const DROPS = { 1: 2, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 11: 2 };

const PLACE_COOLDOWN = 0.22;

/** Voxel DDA: the first solid cell along a ray, with the face it was entered through. */
function raycast(world, origin, direction, maxDistance) {
  let x = Math.floor(origin[0]);
  let y = Math.floor(origin[1]);
  let z = Math.floor(origin[2]);
  const stepX = direction[0] > 0 ? 1 : direction[0] < 0 ? -1 : 0;
  const stepY = direction[1] > 0 ? 1 : direction[1] < 0 ? -1 : 0;
  const stepZ = direction[2] > 0 ? 1 : direction[2] < 0 ? -1 : 0;
  const tDeltaX = stepX === 0 ? Infinity : Math.abs(1 / direction[0]);
  const tDeltaY = stepY === 0 ? Infinity : Math.abs(1 / direction[1]);
  const tDeltaZ = stepZ === 0 ? Infinity : Math.abs(1 / direction[2]);
  const boundX = stepX > 0 ? x + 1 - origin[0] : origin[0] - x;
  const boundY = stepY > 0 ? y + 1 - origin[1] : origin[1] - y;
  const boundZ = stepZ > 0 ? z + 1 - origin[2] : origin[2] - z;
  let tMaxX = stepX === 0 ? Infinity : boundX * tDeltaX;
  let tMaxY = stepY === 0 ? Infinity : boundY * tDeltaY;
  let tMaxZ = stepZ === 0 ? Infinity : boundZ * tDeltaZ;
  let nx = 0;
  let ny = 0;
  let nz = 0;

  for (let i = 0; i < 96; i += 1) {
    if (tMaxX > maxDistance && tMaxY > maxDistance && tMaxZ > maxDistance) return null;
    if (world.solid(x, y, z)) {
      return { x, y, z, nx, ny, nz, distance: Math.min(tMaxX, tMaxY, tMaxZ) };
    }
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX;
      tMaxX += tDeltaX;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tMaxY < tMaxZ) {
      y += stepY;
      tMaxY += tDeltaY;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      z += stepZ;
      tMaxZ += tDeltaZ;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }
  }
  return null;
}

function blockTouchesPlayer(p, bx, by, bz) {
  return (
    p.x + PLAYER.halfWidth > bx && p.x - PLAYER.halfWidth < bx + 1 &&
    p.y + PLAYER.halfHeight > by && p.y - PLAYER.halfHeight < by + 1 &&
    p.z + PLAYER.halfWidth > bz && p.z - PLAYER.halfWidth < bz + 1
  );
}

export function formatTime(seconds) {
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  const tenth = Math.floor((seconds - whole) * 10);
  return `${minutes}:${String(rest).padStart(2, '0')}.${tenth}`;
}

export function createGame(seed) {
  const world = createWorld(seed);
  const player = createPlayer(world);
  const inventory = { ...START_INVENTORY };

  const run = {
    mode: MODE_TITLE,
    time: 0,
    collected: false,
    falls: 0,
    flips: 0,
    slot: 0,
    best: 0,
    revision: 0,
    message: '',
    messageAge: 9,
    objective: '',
    target: null,
    digProgress: 0,
    digKey: null,
    placeCooldown: 0,
  };

  function say(text) {
    run.message = text;
    run.messageAge = 0;
  }

  function refreshObjective() {
    if (!run.collected) {
      run.objective = 'Find the <b>Sky Crystal</b> at the shrine on the inverted isle — press <b>F</b> to flip';
    } else if (player.sign === -1) {
      run.objective = 'Crystal taken — press <b>F</b> and return to the sunlit isle';
    } else {
      run.objective = 'Land on the sunlit isle to finish the sortie';
    }
  }

  function reset() {
    world.generate();
    placeOnGround(player, world, 1);
    player.yaw = 0.55;
    player.pitch = -0.14;
    player.walkPhase = 0;
    for (const id of Object.keys(inventory)) delete inventory[id];
    Object.assign(inventory, START_INVENTORY);
    run.mode = MODE_TITLE;
    run.time = 0;
    run.collected = false;
    run.falls = 0;
    run.flips = 0;
    run.slot = 0;
    run.message = '';
    run.messageAge = 9;
    run.target = null;
    run.digProgress = 0;
    run.digKey = null;
    run.placeCooldown = 0;
    run.revision += 1;
    refreshObjective();
  }

  function start() {
    run.mode = MODE_PLAY;
    run.time = 0;
    run.message = '';
    run.messageAge = 9;
    refreshObjective();
  }

  function flip() {
    if (run.mode !== MODE_PLAY) return;
    player.sign = -player.sign;
    player.vy = 5.5 * player.sign;
    player.onGround = false;
    run.flips += 1;
    say(player.sign === -1 ? 'Gravity flipped — falling up to the inverted isle' : 'Gravity flipped — falling home');
    refreshObjective();
  }

  function breakBlock(x, y, z) {
    const id = world.get(x, y, z);
    if (id === AIR || id === CLOUD) return false;
    world.set(x, y, z, AIR);
    run.revision += 1;
    const drop = DROPS[id];
    if (drop !== undefined) inventory[drop] = (inventory[drop] ?? 0) + 1;
    say(`+1 ${BLOCKS[drop ?? id]?.name ?? 'Block'}`);
    return true;
  }

  function placeBlock() {
    const target = run.target;
    if (!target) return false;
    const id = HOTBAR[run.slot];
    const x = target.x + target.nx;
    const y = target.y + target.ny;
    const z = target.z + target.nz;
    if (!world.inside(x, y, z) || world.get(x, y, z) !== AIR) return false;
    if (blockTouchesPlayer(player, x, y, z)) {
      say('Not into your own boots');
      return false;
    }
    if ((inventory[id] ?? 0) <= 0) {
      say(`No ${BLOCKS[id].name.toLowerCase()} left — mine some`);
      return false;
    }
    world.set(x, y, z, id);
    inventory[id] -= 1;
    run.revision += 1;
    say(`${BLOCKS[id].name} placed`);
    return true;
  }

  function respawnFromFall() {
    if (run.collected) {
      run.collected = false;
      say('The wind returns you — the Sky Crystal slips back to the shrine');
    } else {
      say('Off the edge — the wind sets you back on the isle');
    }
    run.falls += 1;
    run.digProgress = 0;
    run.digKey = null;
    placeOnGround(player, world, player.sign);
    refreshObjective();
  }

  function nearCrystal() {
    const crystal = world.crystalPosition;
    const eye = eyePoint(player);
    return Math.hypot(crystal.x - eye[0], crystal.y - eye[1], crystal.z - eye[2]);
  }

  function step(dt, controls) {
    run.messageAge += dt;
    if (run.mode !== MODE_PLAY) return;

    run.time += dt;
    run.placeCooldown = Math.max(0, run.placeCooldown - dt);
    stepPlayer(player, world, controls, dt);

    const view = cameraView(player);
    run.target = raycast(world, view.eye, view.forward, PLAYER.reach);

    // Hold the pick on a block to break it; each block has its own hardness.
    if (controls.dig && run.target) {
      const key = `${run.target.x},${run.target.y},${run.target.z}`;
      if (key !== run.digKey) {
        run.digKey = key;
        run.digProgress = 0;
      }
      const id = world.get(run.target.x, run.target.y, run.target.z);
      run.digProgress += dt / (HARDNESS[id] ?? 0.6);
      if (run.digProgress >= 1) {
        breakBlock(run.target.x, run.target.y, run.target.z);
        run.digProgress = 0;
        run.digKey = null;
        run.target = null;
      }
    } else {
      run.digProgress = 0;
      run.digKey = null;
    }

    if (controls.place && run.placeCooldown <= 0) {
      placeBlock();
      run.placeCooldown = PLACE_COOLDOWN;
    }

    if (!run.collected && nearCrystal() < CRYSTAL.radius) {
      run.collected = true;
      say('Sky Crystal collected — press F to return to the sunlit isle');
      refreshObjective();
    }

    if (player.y < -8 || player.y > world.height + 8) {
      respawnFromFall();
    } else if (run.collected && player.sign === 1 && player.onGround && player.y < TOP.surface + 7) {
      run.mode = MODE_WON;
      say('Sortie complete');
    }

    refreshObjective();
  }

  // Staging hooks for the screenshot scenes (and for tests): direct state, no input.
  function teleport(spec) {
    if (spec.sign !== undefined) player.sign = spec.sign;
    if (spec.x !== undefined) player.x = spec.x;
    if (spec.y !== undefined) player.y = spec.y;
    if (spec.z !== undefined) player.z = spec.z;
    if (spec.yaw !== undefined) player.yaw = spec.yaw;
    if (spec.pitch !== undefined) player.pitch = spec.pitch;
    player.vy = spec.vy ?? 0;
    player.onGround = spec.onGround ?? true;
  }

  function aimAt(x, y, z) {
    const eye = eyePoint(player);
    const dx = x - eye[0];
    const dy = (y - eye[1]) * player.sign;
    const dz = z - eye[2];
    player.yaw = Math.atan2(dx, -dz);
    player.pitch = Math.max(-PLAYER.maxPitch, Math.min(PLAYER.maxPitch, Math.atan2(dy, Math.hypot(dx, dz))));
  }

  function selectSlot(index) {
    if (index >= 0 && index < HOTBAR.length) run.slot = index;
  }

  const game = {
    world,
    player,
    run,
    inventory,
    get target() { return run.target; },
    get crystalVisible() { return !run.collected; },
    get selectedBlock() { return HOTBAR[run.slot]; },
    get showHeldBlock() { return run.mode === MODE_PLAY; },
    get walkPhase() { return player.walkPhase; },
    cameraView: () => cameraView(player),
    look: (dx, dy) => applyLook(player, dx, dy),
    crystalWorldPosition: () => [world.crystalPosition.x, world.crystalPosition.y, world.crystalPosition.z],
    start,
    reset,
    flip,
    step,
    selectSlot,
    breakBlock,
    placeBlock,
    teleport,
    aimAt,
    say,
    refreshObjective,
    // Stage helpers used by shots.js and by restart.
    placeAt(x, y, z, id) {
      if (!world.inside(x, y, z) || world.get(x, y, z) !== AIR) return false;
      world.set(x, y, z, id);
      run.revision += 1;
      return true;
    },
    digAt(x, y, z) {
      return breakBlock(x, y, z);
    },
  };
  return game;
}
