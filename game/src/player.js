// The explorer's body under either gravity: an axis-aligned box that walks the voxel grid, jumps
// away from the island pulling it, falls and lands. `sign` is the pull direction: +1 pulls down to
// the sunlit isle, -1 pulls up to the inverted one. Every camera basis vector is derived from it, so
// a flip turns the view over by 180 degrees without touching the world.
// Collision is resolved one axis at a time, in x, z, then y, which keeps the sweeps simple.

import { AIR } from './blocks.js';
import { PLAYER, SPAWN, TOP, UNDER } from './config.js';

// Kept just under a thousandth of a block: enough to keep a resting body off the cell boundary
// without letting it visibly sink into the surface it stands on.
const EPS = 1e-3;

/** The player's box, half extents from config. */
export function bodyBox(p) {
  return {
    minX: p.x - PLAYER.halfWidth,
    maxX: p.x + PLAYER.halfWidth,
    minY: p.y - PLAYER.halfHeight,
    maxY: p.y + PLAYER.halfHeight,
    minZ: p.z - PLAYER.halfWidth,
    maxZ: p.z + PLAYER.halfWidth,
  };
}

/** True when any solid cell touches the body. */
function overlapsSolid(world, p) {
  const b = bodyBox(p);
  for (let y = Math.floor(b.minY + EPS); y <= Math.floor(b.maxY - EPS); y += 1) {
    for (let z = Math.floor(b.minZ + EPS); z <= Math.floor(b.maxZ - EPS); z += 1) {
      for (let x = Math.floor(b.minX + EPS); x <= Math.floor(b.maxX - EPS); x += 1) {
        if (world.solid(x, y, z)) return true;
      }
    }
  }
  return false;
}

/** Move along one axis by `delta`, pushing out of every solid cell it runs into. Returns true on contact. */
function moveAxis(world, p, axis, delta) {
  if (delta === 0) return false;
  p[axis] += delta;
  let hit = false;
  for (let guard = 0; guard < 6; guard += 1) {
    const b = bodyBox(p);
    let pushed = false;
    const y0 = Math.floor(b.minY + EPS);
    const y1 = Math.floor(b.maxY - EPS);
    const z0 = Math.floor(b.minZ + EPS);
    const z1 = Math.floor(b.maxZ - EPS);
    const x0 = Math.floor(b.minX + EPS);
    const x1 = Math.floor(b.maxX - EPS);
    scan: for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) {
        for (let x = x0; x <= x1; x += 1) {
          if (!world.solid(x, y, z)) continue;
          if (axis === 'y') p.y = delta > 0 ? y - PLAYER.halfHeight - EPS : y + 1 + PLAYER.halfHeight + EPS;
          else if (axis === 'x') p.x = delta > 0 ? x - PLAYER.halfWidth - EPS : x + 1 + PLAYER.halfWidth + EPS;
          else p.z = delta > 0 ? z - PLAYER.halfWidth - EPS : z + 1 + PLAYER.halfWidth + EPS;
          pushed = true;
          hit = true;
          break scan;
        }
      }
    }
    if (!pushed) break;
  }
  return hit;
}

/** A column of open air over the sunlit isle (or under the inverted one) to drop the explorer back on. */
export function findSpawnColumn(world, sign) {
  const base = sign === 1 ? { cx: SPAWN.x, cz: SPAWN.z, surface: TOP.surface } : UNDER;
  for (let ring = 0; ring < 13; ring += 1) {
    for (let step = 0; step < 24; step += 1) {
      const angle = (step / 24) * Math.PI * 2 + ring * 0.13;
      const x = Math.round(base.cx + Math.cos(angle) * ring * 1.6);
      const z = Math.round(base.cz + Math.sin(angle) * ring * 1.6);
      if (sign === 1) {
        const top = world.groundY(x, z);
        if (top < 0 || top > base.surface + 3) continue;
        if (world.get(x, top + 1, z) === AIR && world.get(x, top + 2, z) === AIR) return { x: x + 0.5, z: z + 0.5 };
      } else {
        const bottom = world.underSurfaceY(x, z);
        if (bottom < 0) continue;
        if (world.get(x, bottom - 1, z) === AIR && world.get(x, bottom - 2, z) === AIR) return { x: x + 0.5, z: z + 0.5 };
      }
    }
  }
  return { x: base.cx, z: base.cz };
}

/** Stand the player on that column, under the given gravity. */
export function placeOnGround(player, world, sign) {
  player.sign = sign;
  player.vy = 0;
  player.onGround = true;
  const col = findSpawnColumn(world, sign);
  player.x = col.x;
  player.z = col.z;
  const bx = Math.floor(col.x);
  const bz = Math.floor(col.z);
  if (sign === 1) {
    const top = world.groundY(bx, bz);
    player.y = top + 1 + PLAYER.halfHeight;
  } else {
    const bottom = world.underSurfaceY(bx, bz);
    player.y = bottom - PLAYER.halfHeight;
  }
}

export function createPlayer(world) {
  const player = {
    x: 0, y: 0, z: 0, vy: 0, yaw: 0.5, pitch: -0.16,
    sign: 1, onGround: true, walkPhase: 0,
  };
  placeOnGround(player, world, 1);
  return player;
}

/** Mouse look, screen-consistent under either gravity. */
export function applyLook(player, dx, dy, sensitivity = PLAYER.lookSensitivity) {
  player.yaw += dx * sensitivity * player.sign;
  player.pitch -= dy * sensitivity;
  player.pitch = Math.max(-PLAYER.maxPitch, Math.min(PLAYER.maxPitch, player.pitch));
}

/** Eye point in world space: a head toward the gravity's up, 0.62 above the body centre. */
export function eyePoint(player) {
  return [player.x, player.y + PLAYER.eye * player.sign, player.z];
}

/** Camera basis and field of view for the renderer. */
export function cameraView(player) {
  const cp = Math.cos(player.pitch);
  const sp = Math.sin(player.pitch);
  const forward = [cp * Math.sin(player.yaw), sp * player.sign, -cp * Math.cos(player.yaw)];
  const up = [0, player.sign, 0];
  const right = normalize(cross(forward, up));
  return { eye: eyePoint(player), forward, right, up, fov: 74 };
}

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

/**
 * One fixed step. Horizontal motion is camera-relative and instant; the vertical axis takes the
 * gravity and a jump that pushes away from it. Returns true when the body came to rest on a surface.
 */
export function stepPlayer(player, world, controls, dt) {
  const sign = player.sign;
  const sin = Math.sin(player.yaw);
  const cos = Math.cos(player.yaw);
  const speed = controls.sprint ? PLAYER.sprint : PLAYER.walk;
  const forward = controls.forward ?? 0;
  const strafe = controls.strafe ?? 0;
  let vx = (sin * forward + cos * strafe) * speed;
  let vz = (-cos * forward + sin * strafe) * speed;
  const moving = Math.hypot(vx, vz);
  if (moving > 0) {
    vx /= moving;
    vz /= moving;
    vx *= speed;
    vz *= speed;
    player.walkPhase += speed * dt * 1.35;
  }

  if (controls.jump && player.onGround) {
    player.vy = PLAYER.jump * sign;
    player.onGround = false;
  }

  player.vy -= PLAYER.gravity * sign * dt;
  player.vy = Math.max(-42, Math.min(42, player.vy));

  const wasGrounded = player.onGround;
  const startX = player.x;
  const startZ = player.z;
  const dx = vx * dt;
  const dz = vz * dt;
  const hitX = moveAxis(world, player, 'x', dx);
  const hitZ = moveAxis(world, player, 'z', dz);

  // Step one block up onto a ledge rather than stopping dead against it.
  if ((hitX || hitZ) && wasGrounded) {
    const endX = player.x;
    const endZ = player.z;
    const savedY = player.y;
    player.x = startX;
    player.z = startZ;
    player.y = savedY + sign * 1.04;
    if (!overlapsSolid(world, player)) {
      moveAxis(world, player, 'x', dx);
      moveAxis(world, player, 'z', dz);
      const gained = Math.abs(player.x - startX) + Math.abs(player.z - startZ) - Math.abs(endX - startX) - Math.abs(endZ - startZ);
      if (gained < 0.01) {
        player.x = endX;
        player.z = endZ;
        player.y = savedY;
      }
    } else {
      player.x = endX;
      player.z = endZ;
      player.y = savedY;
    }
  }

  const hitY = moveAxis(world, player, 'y', player.vy * dt);
  if (hitY && player.vy * sign < 0) {
    player.vy = 0;
    player.onGround = true;
  } else {
    player.onGround = false;
  }
  return player.onGround;
}

/** A safe point under the given gravity, used when a fall takes the explorer. */
export function respawn(player, world) {
  placeOnGround(player, world, player.sign);
}
