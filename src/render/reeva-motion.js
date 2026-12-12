import { CHAMPION_ACTION_ROWS as rows } from './champion-animation.js';

// Boots at y=224, standing crown at y=80 across the entire atlas.
// Raised arms, ponytails and the rifle never determine drawing scale.
export const REEVA_HEIGHT = 144;
export const REEVA_RELEASE = {
  [rows.attack]: 39, [rows.Q]: 60, [rows.W]: 79, [rows.E]: 97, [rows.R]: 119,
};

function frame(progress, count) {
  return Math.min(count - 1, Math.floor(Math.max(0, progress) * count + 1e-7));
}

export function reevaTile(state, unit, row, time, stride) {
  if (state.row !== row) state.actionStart = time;
  const elapsed = time - (state.actionStart ?? time);
  if (row === rows.idle) return frame(elapsed % 2.4 / 2.4, 8);
  if (row === rows.run) return 10 + frame(stride % 1, 20);
  if (row === rows.stun) return 130 + frame(elapsed % 1.2 / 1.2, 20);
  const event = unit.visualEvent;
  const age = time - (event?.time ?? time);
  if (row === rows.death) return 150 + frame(age, 20);
  if (row === rows.hit) return 130 + frame(Math.sin(Math.PI * age / event.duration), 6);
  const start = 30 + (row - rows.attack) * 20;
  const release = REEVA_RELEASE[row];
  return event.phase === 'windup'
    ? start + frame(age / event.windup, release - start)
    : release + frame(age / event.duration, start + 20 - release);
}
