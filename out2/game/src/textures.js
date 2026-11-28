// The whole art direction, painted at load time: a 128 x 128 pixel atlas of 16 x 16 tiles made
// from seeded noise and simple shapes. Nothing is loaded from disk or the network. The renderer
// samples this canvas as a texture and the HUD crops it for its hotbar swatches.

import { createRandom } from './random.js';

const TILE = 16;
const COLS = 8;
const SIZE = TILE * COLS;

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function parse(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function shade(hex, factor) {
  const [r, g, b] = parse(hex);
  return `rgb(${clampByte(r * factor)},${clampByte(g * factor)},${clampByte(b * factor)})`;
}

function mix(a, b, t) {
  const c1 = parse(a);
  const c2 = parse(b);
  return `rgb(${clampByte(c1[0] + (c2[0] - c1[0]) * t)},${clampByte(c1[1] + (c2[1] - c1[1]) * t)},${clampByte(c1[2] + (c2[2] - c1[2]) * t)})`;
}

export function createAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const rnd = createRandom(0x51f15eed);

  const origin = (tile) => [(tile % COLS) * TILE, Math.floor(tile / COLS) * TILE];
  const put = (tile, x, y, color) => {
    const [ox, oy] = origin(tile);
    ctx.fillStyle = color;
    ctx.fillRect(ox + x, oy + y, 1, 1);
  };
  const fill = (tile, color) => {
    const [ox, oy] = origin(tile);
    ctx.fillStyle = color;
    ctx.fillRect(ox, oy, TILE, TILE);
  };
  const noisy = (tile, base, variance, extra = 0) => {
    for (let y = 0; y < TILE; y += 1) {
      for (let x = 0; x < TILE; x += 1) {
        const n = 1 + (rnd() - 0.5) * variance + (rnd() < extra ? 0.18 : 0);
        put(tile, x, y, shade(base, n));
      }
    }
  };

  // 0: grass top — speckled meadow with the odd pale bloom.
  noisy(0, '#6da844', 0.3);
  for (let i = 0; i < 26; i += 1) {
    const x = Math.floor(rnd() * TILE);
    const y = Math.floor(rnd() * TILE);
    put(0, x, y, rnd() < 0.55 ? shade('#6da844', 1.25) : shade('#6da844', 0.72));
  }
  for (let i = 0; i < 3; i += 1) put(0, 2 + Math.floor(rnd() * 12), 2 + Math.floor(rnd() * 12), '#e8ffe0');

  // 1: grass side — a dirt face with a ragged turf fringe.
  noisy(1, '#8a5c3a', 0.26);
  for (let x = 0; x < TILE; x += 1) {
    const h = 3 + Math.floor(rnd() * 3);
    for (let y = 0; y < h; y += 1) put(1, x, y, shade('#6da844', 0.9 + rnd() * 0.35));
    if (rnd() < 0.35) put(1, x, h, shade('#5f9439', 0.9));
  }
  for (let i = 0; i < 12; i += 1) put(1, Math.floor(rnd() * TILE), 5 + Math.floor(rnd() * 10), shade('#8a5c3a', 0.7));

  // 2: dirt — packed earth and small stones.
  noisy(2, '#8a5c3a', 0.28);
  for (let i = 0; i < 10; i += 1) {
    const x = Math.floor(rnd() * 14);
    const y = Math.floor(rnd() * 14);
    put(2, x, y, '#6d452b');
    put(2, x + 1, y, '#9b6b45');
    if (rnd() < 0.5) put(2, x, y + 1, '#7a4f31');
  }

  // 3: stone — cool grey with cracks and pale chips.
  noisy(3, '#84898f', 0.24);
  for (let i = 0; i < 7; i += 1) {
    let x = 1 + Math.floor(rnd() * 13);
    let y = 1 + Math.floor(rnd() * 13);
    for (let j = 0; j < 4; j += 1) {
      put(3, x, y, '#5f646b');
      x = Math.max(0, Math.min(15, x + (rnd() < 0.5 ? -1 : 1)));
      y = Math.max(0, Math.min(15, y + 1));
    }
  }
  for (let i = 0; i < 12; i += 1) put(3, Math.floor(rnd() * TILE), Math.floor(rnd() * TILE), shade('#84898f', 1.22));

  // 4: sand — warm grains with a scatter of shells.
  noisy(4, '#dcc983', 0.16);
  for (let i = 0; i < 20; i += 1) {
    const x = Math.floor(rnd() * TILE);
    const y = Math.floor(rnd() * TILE);
    put(4, x, y, rnd() < 0.5 ? shade('#dcc983', 0.84) : '#f3e6b4');
  }

  // 5: wood side — vertical grain around a knot.
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const stripe = (x * 5 + ((y * 3) % 7)) % 9;
      const base = stripe === 0 ? '#6b4a28' : stripe < 3 ? '#8a6339' : '#966f41';
      put(5, x, y, shade(base, 0.92 + rnd() * 0.16));
    }
  }
  for (let i = 0; i < 7; i += 1) {
    const x = Math.floor(rnd() * TILE);
    put(5, x, 0, '#5c3f22');
    put(5, x, 15, '#5c3f22');
  }
  for (let y = 8; y <= 11; y += 1) {
    for (let x = 9; x <= 12; x += 1) {
      const d = Math.hypot(x - 10.5, y - 9.5);
      put(5, x, y, d < 1.2 ? '#4b341c' : d < 2.0 ? '#73502c' : shade('#8a6339', 1.05));
    }
  }

  // 6: wood top — growth rings.
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      const ring = Math.floor(d * 1.4) % 3;
      put(6, x, y, shade(ring === 0 ? '#a97a45' : ring === 1 ? '#8f6537' : '#7b5730', 0.95 + rnd() * 0.1));
    }
  }
  for (let y = 6; y <= 9; y += 1) for (let x = 6; x <= 9; x += 1) put(6, x, y, '#5e4224');

  // 7: leaves — layered greens with dark gaps and sunlit tips.
  noisy(7, '#4c8a42', 0.32);
  for (let i = 0; i < 30; i += 1) {
    const x = Math.floor(rnd() * TILE);
    const y = Math.floor(rnd() * TILE);
    const roll = rnd();
    put(7, x, y, roll < 0.45 ? '#2f612c' : roll < 0.8 ? '#63a851' : '#8bcf6a');
  }
  for (let i = 0; i < 6; i += 1) {
    const x = 1 + Math.floor(rnd() * 14);
    const y = 1 + Math.floor(rnd() * 14);
    put(7, x, y, '#a9e083');
  }

  // 8: sky crystal — faceted cyan glass.
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const band = (x + y * 2) % 7;
      put(8, x, y, band === 0 ? '#eafeff' : band < 3 ? '#8ff4ff' : band < 5 ? '#5ed6ef' : '#39abc9');
    }
  }
  for (let i = 0; i < 5; i += 1) {
    const x = Math.floor(rnd() * TILE);
    put(8, x, 0, '#ffffff');
    put(8, Math.min(15, x + 1), 1, '#d7fdff');
  }

  // 9: shrine stone — dark masonry with faint cyan veins.
  noisy(9, '#4b4f66', 0.2);
  for (let x = 0; x < TILE; x += 1) {
    put(9, x, 0, '#383b4e');
    put(9, x, 8, '#383b4e');
  }
  for (let y = 0; y < 8; y += 1) put(9, 7, y, '#3a3d51');
  for (let y = 8; y < 16; y += 1) put(9, 12, y, '#3a3d51');
  for (let i = 0; i < 8; i += 1) put(9, 2 + Math.floor(rnd() * 11), 3 + Math.floor(rnd() * 10), '#6fd7e5');

  // 10: rune stone — a glowing spiral set in slate.
  noisy(10, '#3e4257', 0.18);
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const dx = x - 7.5;
      const dy = y - 7.5;
      const r = Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx);
      if (r < 6.6 && Math.abs(Math.sin(a * 2 + r * 1.8)) < 0.34) put(10, x, y, r < 2.2 ? '#eaffff' : '#7ef0ff');
    }
  }
  for (let i = 0; i < 4; i += 1) {
    put(10, Math.floor(rnd() * TILE), 0, '#252838');
    put(10, 0, Math.floor(rnd() * TILE), '#252838');
  }

  // 12: hanging grass side — dirt with the turf fringe at the bottom, for the inverted isle.
  noisy(12, '#8a5c3a', 0.26);
  for (let x = 0; x < TILE; x += 1) {
    const h = 3 + Math.floor(rnd() * 3);
    for (let y = 0; y < h; y += 1) put(12, x, TILE - 1 - y, shade('#6da844', 0.9 + rnd() * 0.35));
    if (rnd() < 0.35) put(12, x, TILE - 1 - h, shade('#5f9439', 0.9));
  }
  for (let i = 0; i < 12; i += 1) put(12, Math.floor(rnd() * TILE), Math.floor(rnd() * 8), shade('#8a5c3a', 0.7));

  // 11: cloud — soft white tufts.
  noisy(11, '#f4f9ff', 0.1);
  for (let i = 0; i < 20; i += 1) {
    const x = Math.floor(rnd() * TILE);
    const y = Math.floor(rnd() * TILE);
    put(11, x, y, rnd() < 0.5 ? '#e6f1fb' : '#ffffff');
  }

  return { canvas, tileSize: TILE, cols: COLS, size: SIZE };
}

/** Paint one atlas tile into a HUD canvas (used for hotbar block swatches). */
export function drawTileSwatch(atlas, tile, target, size) {
  const ctx = target.getContext('2d');
  const ox = (tile % atlas.cols) * atlas.tileSize;
  const oy = Math.floor(tile / atlas.cols) * atlas.tileSize;
  target.width = size;
  target.height = size;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(atlas.canvas, ox, oy, atlas.tileSize, atlas.tileSize, 0, 0, size, size);
}
