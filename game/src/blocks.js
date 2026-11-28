// The block palette. Each block names its three atlas tiles (top, side, bottom), whether it
// stops the explorer and whether it hides the faces of its neighbours.

export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const SAND = 4;
export const WOOD = 5;
export const LEAVES = 6;
export const CRYSTAL = 7;
export const SHRINE = 8;
export const RUNE = 9;
export const CLOUD = 10;
export const SOD = 11;

// Atlas tile ids (see textures.js).
export const TILE = {
  GRASS_TOP: 0,
  GRASS_SIDE: 1,
  DIRT: 2,
  STONE: 3,
  SAND: 4,
  WOOD_SIDE: 5,
  WOOD_TOP: 6,
  LEAVES: 7,
  CRYSTAL: 8,
  SHRINE: 9,
  RUNE: 10,
  CLOUD: 11,
  SOD_SIDE: 12,
};

/**
 * id -> { name, tiles: [top, side, bottom], solid, opaque }.
 * Cloud is visible but not solid: the explorer drifts through it.
 */
export const BLOCKS = [
  { name: 'Air', tiles: null, solid: false, opaque: false },
  { name: 'Grass', tiles: [TILE.GRASS_TOP, TILE.GRASS_SIDE, TILE.DIRT], solid: true, opaque: true },
  { name: 'Dirt', tiles: [TILE.DIRT, TILE.DIRT, TILE.DIRT], solid: true, opaque: true },
  { name: 'Stone', tiles: [TILE.STONE, TILE.STONE, TILE.STONE], solid: true, opaque: true },
  { name: 'Sand', tiles: [TILE.SAND, TILE.SAND, TILE.SAND], solid: true, opaque: true },
  { name: 'Wood', tiles: [TILE.WOOD_TOP, TILE.WOOD_SIDE, TILE.WOOD_TOP], solid: true, opaque: true },
  { name: 'Leaves', tiles: [TILE.LEAVES, TILE.LEAVES, TILE.LEAVES], solid: true, opaque: true },
  { name: 'Sky Crystal', tiles: [TILE.CRYSTAL, TILE.CRYSTAL, TILE.CRYSTAL], solid: true, opaque: true },
  { name: 'Shrine Stone', tiles: [TILE.SHRINE, TILE.SHRINE, TILE.SHRINE], solid: true, opaque: true },
  { name: 'Rune Stone', tiles: [TILE.RUNE, TILE.RUNE, TILE.RUNE], solid: true, opaque: true },
  { name: 'Cloud', tiles: [TILE.CLOUD, TILE.CLOUD, TILE.CLOUD], solid: false, opaque: true },
  { name: 'Sod', tiles: [TILE.GRASS_TOP, TILE.SOD_SIDE, TILE.GRASS_TOP], solid: true, opaque: true },
];

/** Human-readable name for a block id (used by HUD toasts and block labels). */
export const blockName = (id) => BLOCKS[id].name;
