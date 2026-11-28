// The voxel world: one 64 x 64 x 64 grid holding the sunlit island, the inverted island above it
// with its own terrain and hanging trees, the crystal shrine, a few drifting islets and clouds.
// Reads and writes are plain cell access; the generator is seeded, so a seed is a world.

import { AIR, BLOCKS, CLOUD, DIRT, GRASS, LEAVES, RUNE, SAND, SHRINE, SOD, STONE, WOOD } from './blocks.js';
import { CRYSTAL, SPAWN, TOP, UNDER, WORLD } from './config.js';
import { createRandom, fbm } from './random.js';

export function createWorld(seed) {
  const size = WORLD.size;
  const height = WORLD.height;
  const cells = new Uint8Array(size * height * size);
  // Flat array layout: x is fastest, then z, then y, so a whole horizontal slice is contiguous.
  const index = (x, y, z) => x + size * (z + size * y);
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < size && y < height && z < size;

  function get(x, y, z) {
    return inside(x, y, z) ? cells[index(x, y, z)] : AIR;
  }

  function set(x, y, z, id) {
    if (inside(x, y, z)) cells[index(x, y, z)] = id;
  }

  const solid = (x, y, z) => BLOCKS[get(x, y, z)].solid;
  const opaque = (x, y, z) => BLOCKS[get(x, y, z)].opaque;

  /**
   * The sunlit isle's walking surface: highest solid at or below TOP.surface + 6, so the inverted
   * isle hanging overhead (y 36 and up) and any tree crowns are never mistaken for ground.
   */
  function groundY(x, z) {
    for (let y = Math.min(height - 1, TOP.surface + 6); y >= 0; y -= 1) if (solid(x, y, z)) return y;
    return -1;
  }

  /** The inverted isle's walking side: its flat meadow at UNDER.surface, or -1 off the isle. */
  function underSurfaceY(x, z) {
    if (Math.hypot(x - UNDER.cx, z - UNDER.cz) > UNDER.radius) return -1;
    return solid(x, UNDER.surface, z) ? UNDER.surface : -1;
  }

  function blob(cx, cy, cz, radius, id, chance = 1) {
    const r = Math.ceil(radius);
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dz = -r; dz <= r; dz += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (dx * dx + dy * dy * 1.35 + dz * dz > radius * radius) continue;
          if (chance < 1 && rand() > chance) continue;
          if (get(cx + dx, cy + dy, cz + dz) === AIR) set(cx + dx, cy + dy, cz + dz, id);
        }
      }
    }
  }

  const rand = createRandom(seed ^ 0x5f3759df);
  const noiseSeed = (seed ^ 0x2545f491) | 0;

  function columnTop(x, z) {
    const dx = x - TOP.cx;
    const dz = z - TOP.cz;
    const d = Math.hypot(dx, dz);
    if (d > TOP.radius) return null;
    const t = d / TOP.radius;
    const ridge = (fbm(noiseSeed, x * 0.16, z * 0.16) - 0.5) * 4.2;
    const dome = (1 - t * t) * 2.4;
    const top = Math.round(TOP.surface + ridge + dome);
    const thickness = Math.max(1, Math.round((1 - t * t) * TOP.depth + (fbm(noiseSeed + 17, x * 0.4, z * 0.4) - 0.5) * 4));
    return { top, thickness, t };
  }

  function columnBottom(x, z) {
    const dx = x - UNDER.cx;
    const dz = z - UNDER.cz;
    const d = Math.hypot(dx, dz);
    if (d > UNDER.radius) return null;
    const t = d / UNDER.radius;
    // The inverted isle's walking side is a flat meadow at UNDER.surface; the noise and dome shape
    // how deep its stone hangs upward, so the underside stays walkable and the shrine sits on it.
    const relief = (fbm(noiseSeed + 41, x * 0.17, z * 0.17) - 0.5) * 3.6;
    const dome = (1 - t * t) * 1.4;
    const thickness = Math.max(2, Math.round((1 - t * t) * UNDER.depth + relief + dome));
    return { bottom: UNDER.surface, thickness, t };
  }

  function buildTopIsland() {
    for (let z = 0; z < size; z += 1) {
      for (let x = 0; x < size; x += 1) {
        const col = columnTop(x, z);
        if (!col) continue;
        for (let y = col.top; y > col.top - col.thickness; y -= 1) {
          const depth = col.top - y;
          let id = depth === 0 ? GRASS : depth <= 3 ? DIRT : STONE;
          if (col.t > 0.86 && depth <= 2) id = SAND;
          set(x, y, z, id);
        }
      }
    }
    // A scatter of stone shelves that poke through the meadow.
    for (let i = 0; i < 7; i += 1) {
      const a = rand() * Math.PI * 2;
      const r = 5 + rand() * (TOP.radius - 9);
      const x = Math.round(TOP.cx + Math.cos(a) * r);
      const z = Math.round(TOP.cz + Math.sin(a) * r);
      if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 6.5) continue;
      const top = groundY(x, z);
      if (top > 2) blob(x, top, z, 1.0 + rand() * 1.0, STONE);
    }
  }

  function buildUnderIsland() {
    for (let z = 0; z < size; z += 1) {
      for (let x = 0; x < size; x += 1) {
        const col = columnBottom(x, z);
        if (!col) continue;
        for (let y = col.bottom; y < col.bottom + col.thickness; y += 1) {
          const up = y - col.bottom;
          let id = up === 0 ? SOD : up <= 3 ? DIRT : STONE;
          if (col.t > 0.85 && up <= 2) id = SAND;
          set(x, y, z, id);
        }
      }
    }
  }

  function treeUp(x, z) {
    const base = groundY(x, z);
    if (base < 2 || base + 9 >= height) return;
    const trunk = 4 + Math.floor(rand() * 3);
    for (let i = 1; i <= trunk; i += 1) set(x, base + i, z, WOOD);
    const crown = base + trunk;
    for (let dy = -1; dy <= 2; dy += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const d = dx * dx + dz * dz + dy * dy * 1.6;
          if (d > 5.4) continue;
          if (d > 3.4 && rand() < 0.35) continue;
          if (get(x + dx, crown + dy, z + dz) === AIR) set(x + dx, crown + dy, z + dz, LEAVES);
        }
      }
    }
    set(x, crown, z, LEAVES);
  }

  function treeDown(x, z) {
    const base = underSurfaceY(x, z);
    if (base < 4 || base - 8 < 0) return;
    const trunk = 4 + Math.floor(rand() * 3);
    for (let i = 1; i <= trunk; i += 1) set(x, base - i, z, WOOD);
    const crown = base - trunk;
    for (let dy = -2; dy <= 1; dy += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const d = dx * dx + dz * dz + dy * dy * 1.6;
          if (d > 5.4) continue;
          if (d > 3.4 && rand() < 0.35) continue;
          if (get(x + dx, crown + dy, z + dz) === AIR) set(x + dx, crown + dy, z + dz, LEAVES);
        }
      }
    }
    set(x, crown, z, LEAVES);
  }

  function plantTrees() {
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2 + rand() * 0.5;
      const r = 4.5 + rand() * (TOP.radius - 9);
      const x = Math.round(TOP.cx + Math.cos(a) * r);
      const z = Math.round(TOP.cz + Math.sin(a) * r);
      if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 6) continue;
      treeUp(x, z);
    }
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2 + rand() * 0.6;
      const r = 8 + rand() * (UNDER.radius - 12);
      const x = Math.round(UNDER.cx + Math.cos(a) * r);
      const z = Math.round(UNDER.cz + Math.sin(a) * r);
      if (Math.hypot(x - UNDER.cx, z - UNDER.cz) < 8) continue;
      treeDown(x, z);
    }
  }

  function buildShrine() {
    const y = UNDER.surface;
    const cx = UNDER.cx;
    const cz = UNDER.cz;
    // Flatten a hanging plaza of shrine stone with a ring of runes.
    for (let dz = -5; dz <= 5; dz += 1) {
      for (let dx = -5; dx <= 5; dx += 1) {
        const d = Math.hypot(dx, dz);
        if (d > 4.7) continue;
        set(cx + dx, y, cz + dz, d > 3.7 ? RUNE : SHRINE);
        // Keep the walking space beneath the plaza clear.
        set(cx + dx, y - 1, cz + dz, AIR);
      }
    }
    // Four short pillars hanging under the rim, each capped with a rune.
    const corners = [[-3, -3], [3, -3], [-3, 3], [3, 3]];
    for (const [dx, dz] of corners) {
      set(cx + dx, y - 1, cz + dz, SHRINE);
      set(cx + dx, y - 2, cz + dz, RUNE);
    }
    // A shallow stepped gallery around the plaza.
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const x = Math.round(cx + Math.cos(a) * 6.4);
      const z = Math.round(cz + Math.sin(a) * 6.4);
      set(x, y, z, RUNE);
    }
    // Clear a soft well of air around the crystal so it floats free.
    for (let dy = 1; dy <= 3; dy += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        for (let dx = -1; dx <= 1; dx += 1) if (get(cx + dx, y + dy, cz + dz) === AIR) set(cx + dx, y + dy, cz + dz, AIR);
      }
    }
    crystalPosition.x = CRYSTAL.x;
    crystalPosition.y = CRYSTAL.y;
    crystalPosition.z = CRYSTAL.z;
  }

  function buildIslets() {
    const islets = [
      [10, 23, 19, 4.4],
      [52, 27, 47, 3.8],
      [13, 33, 47, 3.1],
      [51, 39, 15, 2.7],
    ];
    for (const [cx, cy, cz, r] of islets) {
      for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy += 1) {
        for (let dz = -Math.ceil(r); dz <= Math.ceil(r); dz += 1) {
          for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx += 1) {
            const d = dx * dx + dy * dy * 1.5 + dz * dz;
            if (d > r * r) continue;
            if (dy > 1 && rand() < 0.4) continue;
            set(cx + dx, cy + dy, cz + dz, dy >= Math.floor(r * 0.35) ? GRASS : dy >= -1 ? DIRT : STONE);
          }
        }
      }
      if (r > 3.5) {
        const top = cy + Math.floor(r * 0.35) + 1;
        set(cx, top, cz, WOOD);
        set(cx, top + 1, cz, WOOD);
        set(cx, top + 2, cz, LEAVES);
        set(cx + 1, top + 2, cz, LEAVES);
        set(cx - 1, top + 2, cz, LEAVES);
        set(cx, top + 2, cz + 1, LEAVES);
        set(cx, top + 2, cz - 1, LEAVES);
      }
    }
  }

  function buildClouds() {
    for (let i = 0; i < 14; i += 1) {
      const a = rand() * Math.PI * 2;
      const r = 24 + rand() * 18;
      const cx = Math.round(TOP.cx + Math.cos(a) * r);
      const cz = Math.round(TOP.cz + Math.sin(a) * r);
      const cy = 17 + Math.floor(rand() * 16);
      const length = 3 + Math.floor(rand() * 4);
      const width = 2 + Math.floor(rand() * 3);
      for (let dz = -length; dz <= length; dz += 1) {
        for (let dx = -width; dx <= width; dx += 1) {
          if (Math.hypot(dx * 0.8, dz * 0.55) > length * 0.8) continue;
          set(cx + dx, cy, cz + dz, CLOUD);
          if (rand() < 0.55) set(cx + dx, cy + 1, cz + dz, CLOUD);
        }
      }
    }
  }

  const crystalPosition = { x: CRYSTAL.x, y: CRYSTAL.y, z: CRYSTAL.z };

  function generate() {
    cells.fill(AIR);
    buildTopIsland();
    buildUnderIsland();
    plantTrees();
    buildShrine();
    buildIslets();
    buildClouds();
  }

  generate();
  return {
    size,
    height,
    cells,
    get,
    set,
    solid,
    opaque,
    inside,
    groundY,
    underSurfaceY,
    generate,
    crystalPosition,
  };
}
