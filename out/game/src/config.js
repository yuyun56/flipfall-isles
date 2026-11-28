// Every number that shapes Flipfall Isles: the render size, the two islands, the block grid and
// the little explorer's body. Distances are blocks; time is seconds. The world is a single
// 64 x 64 x 64 voxel grid holding both islands and the clouds between them.

/** Fixed simulation step. */
export const STEP = 1 / 60;
/** Render size in pixels; the canvas is stretched to the window. */
export const VIEW = { width: 1280, height: 720 };

export const WORLD = { size: 64, height: 64 };

/** The sunlit island: its top grass layer sits near y = 14. */
export const TOP = { cx: 32, cz: 32, radius: 21, surface: 14, depth: 12 };

/** The inverted island: its grass hangs at the bottom (y = 36) and its stone rises above it. */
export const UNDER = { cx: 33, cz: 31, radius: 19, surface: 36, depth: 12 };

/** Where the explorer wakes on the sunlit isle: a cleared glade on the southern meadow. */
export const SPAWN = { x: TOP.cx + 0.5, z: TOP.cz + 7.5 };

/** The floating crystal that the sortie is about. */
export const CRYSTAL = { x: UNDER.cx + 0.5, y: UNDER.surface - 1.05, z: UNDER.cz + 0.5, radius: 2.7 };

export const PLAYER = {
  halfWidth: 0.32,
  halfHeight: 0.85,
  eye: 0.62,
  walk: 5.4,
  sprint: 8.2,
  jump: 8.6,
  gravity: 26,
  reach: 5.4,
  lookSensitivity: 0.0022,
  maxPitch: 1.52,
};

/** The blocks the explorer can put down, in hotbar order. */
export const HOTBAR = [2, 3, 4, 5, 6];

/** How long (seconds) a block resists a held pick before it breaks. */
export const HARDNESS = {
  1: 0.34, // grass
  2: 0.34, // dirt
  3: 0.95, // stone
  4: 0.3, // sand
  5: 1.15, // wood
  6: 0.26, // leaves
  7: 1.6, // crystal
  8: 1.4, // shrine stone
  9: 1.0, // rune
  10: 0.2, // cloud
  11: 0.34, // sod (the inverted isle's meadow)
};

export const START_INVENTORY = { 2: 10, 3: 8, 4: 6, 5: 8, 6: 6 };

export const SUBTITLE = 'Two skies. One little explorer. Mind the drop.';
