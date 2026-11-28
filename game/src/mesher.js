// Turns the voxel grid into triangles: one quad for every exposed block face, with a per-corner
// ambient-occlusion shade baked into the vertex light and atlas UVs per block face. Neighbouring
// opaque blocks hide the faces between them, so a 64-cubed grid stays a small mesh.

import { AIR, BLOCKS } from './blocks.js';

const COLS = 8;
const ATLAS_SIZE = 128;
// Half a texel of inset stops NEAREST sampling from bleeding a neighbouring tile into an edge.
const INSET = 0.22 / ATLAS_SIZE;

const SHADE = { top: 1.0, side: 0.79, zside: 0.68, bottom: 0.53 };
const AO = [1.0, 0.82, 0.68, 0.55];

// [normal, tangent u, tangent v, tile slot]
const FACES = [
  { n: [1, 0, 0], tu: [0, 0, 1], tv: [0, 1, 0], shade: SHADE.side, slot: 1,
    corners: [[1, 1, 0, -1, 1, 0, 0], [1, 1, 1, 1, 1, 1, 0], [1, 0, 1, 1, -1, 1, 1], [1, 0, 0, -1, -1, 0, 1]] },
  { n: [-1, 0, 0], tu: [0, 0, 1], tv: [0, 1, 0], shade: SHADE.side, slot: 1,
    corners: [[0, 1, 0, -1, 1, 0, 0], [0, 0, 0, -1, -1, 0, 1], [0, 0, 1, 1, -1, 1, 1], [0, 1, 1, 1, 1, 1, 0]] },
  { n: [0, 1, 0], tu: [1, 0, 0], tv: [0, 0, 1], shade: SHADE.top, slot: 0,
    corners: [[0, 1, 0, -1, -1, 0, 0], [0, 1, 1, -1, 1, 0, 1], [1, 1, 1, 1, 1, 1, 1], [1, 1, 0, 1, -1, 1, 0]] },
  { n: [0, -1, 0], tu: [1, 0, 0], tv: [0, 0, 1], shade: SHADE.bottom, slot: 2,
    corners: [[0, 0, 0, -1, -1, 0, 0], [1, 0, 0, 1, -1, 1, 0], [1, 0, 1, 1, 1, 1, 1], [0, 0, 1, -1, 1, 0, 1]] },
  { n: [0, 0, 1], tu: [1, 0, 0], tv: [0, 1, 0], shade: SHADE.zside, slot: 1,
    corners: [[0, 1, 1, -1, 1, 0, 0], [1, 1, 1, 1, 1, 1, 0], [1, 0, 1, 1, -1, 1, 1], [0, 0, 1, -1, -1, 0, 1]] },
  { n: [0, 0, -1], tu: [1, 0, 0], tv: [0, 1, 0], shade: SHADE.zside, slot: 1,
    corners: [[1, 1, 0, 1, 1, 0, 0], [0, 1, 0, -1, 1, 1, 0], [0, 0, 0, -1, -1, 1, 1], [1, 0, 0, 1, -1, 0, 1]] },
];

function tileUv(tile) {
  const u = (tile % COLS) / COLS;
  const v = Math.floor(tile / COLS) / COLS;
  return [u + INSET, v + INSET, u + 1 / COLS - INSET, v + 1 / COLS - INSET];
}

/** Build the whole visible world mesh. Returns an interleaved Float32Array and its vertex count. */
export function buildTerrainMesh(world) {
  const data = [];
  const size = world.size;
  const height = world.height;

  for (let y = 0; y < height; y += 1) {
    for (let z = 0; z < size; z += 1) {
      for (let x = 0; x < size; x += 1) {
        const id = world.get(x, y, z);
        if (id === AIR) continue;
        const block = BLOCKS[id];
        for (const face of FACES) {
          const nx = x + face.n[0];
          const ny = y + face.n[1];
          const nz = z + face.n[2];
          if (world.opaque(nx, ny, nz)) continue;
          const [u0, v0, u1, v1] = tileUv(block.tiles[face.slot]);
          const baseX = x + face.n[0];
          const baseY = y + face.n[1];
          const baseZ = z + face.n[2];

          const verts = [];
          for (const [px, py, pz, su, sv, uu, vv] of face.corners) {
            const s1 = world.opaque(baseX + face.tu[0] * su, baseY + face.tu[1] * su, baseZ + face.tu[2] * su);
            const s2 = world.opaque(baseX + face.tv[0] * sv, baseY + face.tv[1] * sv, baseZ + face.tv[2] * sv);
            const cor = world.opaque(
              baseX + face.tu[0] * su + face.tv[0] * sv,
              baseY + face.tu[1] * su + face.tv[1] * sv,
              baseZ + face.tu[2] * su + face.tv[2] * sv,
            );
            const level = s1 && s2 ? 3 : (s1 ? 1 : 0) + (s2 ? 1 : 0) + (cor ? 1 : 0);
            const light = face.shade * AO[level];
            verts.push([x + px, y + py, z + pz, uu === 0 ? u0 : u1, vv === 0 ? v0 : v1, light]);
          }
          for (const i of [0, 1, 2, 0, 2, 3]) data.push(...verts[i]);
        }
      }
    }
  }

  return { vertices: new Float32Array(data), count: data.length / 6 };
}

/** One block cube centred on the origin, for the held-block view model. */
export function buildBlockCube(id) {
  const block = BLOCKS[id];
  const data = [];
  for (const face of FACES) {
    const [u0, v0, u1, v1] = tileUv(block.tiles[face.slot]);
    const verts = [];
    for (const [px, py, pz, , , uu, vv] of face.corners) {
      verts.push([px - 0.5, py - 0.5, pz - 0.5, uu === 0 ? u0 : u1, vv === 0 ? v0 : v1, face.shade]);
    }
    for (const i of [0, 1, 2, 0, 2, 3]) data.push(...verts[i]);
  }
  return { vertices: new Float32Array(data), count: data.length / 6 };
}

/** The 24 line vertices of a slightly enlarged block box, for the aim highlight. */
export function buildHighlightLine(x, y, z) {
  const e = 0.005;
  const a = [x - e, y - e, z - e];
  const b = [x + 1 + e, y + 1 + e, z + 1 + e];
  const p = [
    [a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], b[2]],
    [b[0], a[1], b[2]], [a[0], a[1], b[2]], [a[0], a[1], b[2]], [a[0], a[1], a[2]],
    [a[0], b[1], a[2]], [b[0], b[1], a[2]], [b[0], b[1], a[2]], [b[0], b[1], b[2]],
    [b[0], b[1], b[2]], [a[0], b[1], b[2]], [a[0], b[1], b[2]], [a[0], b[1], a[2]],
    [a[0], a[1], a[2]], [a[0], b[1], a[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]],
    [b[0], a[1], b[2]], [b[0], b[1], b[2]], [a[0], a[1], b[2]], [a[0], b[1], b[2]],
  ];
  return new Float32Array(p.flat());
}
