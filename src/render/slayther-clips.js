import { SLAYTHER_ACTIONS } from '../../assets/sprites/visual-assets.js';
import { CHAMPION_ACTION_ROWS as rows } from './champion-animation.js';

const attack = { start: 8, count: 12, contact: 6 };
const spin = { start: 20, count: 14, contact: 7 };
const roar = { start: 34, count: 10, contact: 5 };

function advance(age, duration, count) {
  return Math.min(count - 1, Math.floor(Math.max(0, age) / duration * count));
}

export function drawSlaytherClip(ctx, state, row, time, unit, stride) {
  if (state.row !== row) state.clipStart = time;
  const clock = Math.floor(Math.max(0, time - state.clipStart) * 25 + 1e-7) / 25;
  const event = unit.visualEvent;
  const age = time - (event?.time ?? time);
  let tile;
  if (row === rows.R) {
    if (unit.activeLeap) {
      tile = 44 + 6 + advance(unit.activeLeap.elapsed, unit.activeLeap.duration, 5);
    } else if (event.phase === 'landing') {
      tile = 44 + 11 + advance(age, event.duration, 3);
    } else {
      tile = 44 + advance(age, event.windup ?? event.duration, 6);
    }
  } else if ([rows.attack, rows.Q, rows.E].includes(row)) {
    const clip = row === rows.Q ? spin : row === rows.E ? roar : attack;
    const windup = event.phase === 'windup';
    tile = clip.start + (windup ? advance(age, event.windup, clip.contact)
      : clip.contact + advance(age, event.duration, clip.count - clip.contact));
  } else if (row === rows.W) {
    // W readies the weapon. The subsequent attack event owns the actual swing.
    tile = attack.start + (event.phase === 'windup' ? 0 : 1);
  } else if (row === rows.run) {
    tile = 4 + Math.floor(stride * 4) % 4;
  } else if (row === rows.death) {
    tile = 62 + advance(age, .8, 4);
  } else if (row === rows.stun || row === rows.hit) {
    tile = 58 + Math.floor(clock * 5) % 4;
  } else {
    tile = Math.floor(clock / .6 + 1e-7) % 4;
  }
  ctx.clearRect(0, 0, 320, 320);
  ctx.drawImage(SLAYTHER_ACTIONS.image, tile % 8 * 320, Math.floor(tile / 8) * 320, 320, 320, 0, 0, 320, 320);
  return row === rows.idle ? { left: 91, top: 95, width: 138, height: 193 }
    : { left: 0, top: 0, width: 320, height: 320 };
}
