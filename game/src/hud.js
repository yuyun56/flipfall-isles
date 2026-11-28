// The on-screen HUD, built once from the same procedural atlas the world uses: crosshair with a
// mining ring, objective line, clock, crystal tally, hotbar swatches and the title and sortie cards.
// update() only reads game state; it never changes it, so a screenshot frame is just one call.

import { BLOCKS } from './blocks.js';
import { HOTBAR } from './config.js';
import { drawTileSwatch } from './textures.js';
import { formatTime, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

const el = (id) => document.getElementById(id);

export function createHud(atlas) {
  const hud = el('hud');
  const clock = el('clock');
  const crystalCount = el('crystal-count');
  const fallCount = el('fall-count');
  const objective = el('objective');
  const dig = el('dig');
  const message = el('message');
  const gravity = el('gravity-value');
  const titleScreen = el('title-screen');
  const winCard = el('win-card');
  const winTime = el('win-time');
  const winMeta = el('win-meta');
  const hotbar = el('hotbar');
  const flipButton = el('flip-button');

  const slots = HOTBAR.map((id, index) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    const key = document.createElement('span');
    key.className = 'key';
    key.textContent = String(index + 1);
    const swatch = document.createElement('canvas');
    drawTileSwatch(atlas, BLOCKS[id].tiles[0], swatch, 34);
    const count = document.createElement('span');
    count.className = 'count';
    slot.append(key, swatch, count);
    slot.title = BLOCKS[id].name;
    hotbar.append(slot);
    return { slot, count };
  });

  return {
    onFlip(handler) {
      flipButton.addEventListener('click', (event) => {
        event.stopPropagation();
        handler();
      });
    },
    update(game) {
      const { run, player, inventory } = game;
      const started = run.mode !== MODE_TITLE;
      hud.style.display = started ? '' : 'none';
      titleScreen.classList.toggle('hidden', run.mode !== MODE_TITLE);
      winCard.classList.toggle('hidden', run.mode !== MODE_WON);

      clock.textContent = formatTime(run.time);
      crystalCount.textContent = run.collected ? '1 / 1' : '0 / 1';
      fallCount.textContent = String(run.falls);
      gravity.textContent = player.sign === -1 ? 'Up' : 'Down';
      objective.innerHTML = run.objective || '';

      // A toast holds for 2.8 s and fades over the last half second (the CSS transition carries the rest).
      const alive = run.messageAge < 2.8;
      message.textContent = run.message;
      message.classList.toggle('show', alive && run.message.length > 0);
      message.style.opacity = alive ? String(Math.min(1, (2.8 - run.messageAge) / 0.5)) : '0';

      const digging = run.digProgress > 0.001 && run.mode === MODE_PLAY;
      dig.classList.toggle('on', digging);
      dig.style.setProperty('--dig', digging ? String(Math.min(1, run.digProgress)) : '0');

      slots.forEach(({ slot, count }, index) => {
        slot.classList.toggle('selected', run.slot === index);
        const have = inventory[HOTBAR[index]] ?? 0;
        count.textContent = String(have);
        count.classList.toggle('none', have === 0);
      });

      if (run.mode === MODE_WON) {
        winTime.textContent = formatTime(run.time);
        winMeta.textContent = `${run.flips} flips · ${run.falls} falls · best ${run.best > 0 ? formatTime(run.best) : '—'}`;
      }
    },
  };
}
