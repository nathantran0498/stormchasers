import { CHAMPION_ACTION_ROWS as rows } from './champion-animation.js';

// The standing body spans 144 pixels, with boots at y=224 in every cell.
// Shield, hair, sword and cape never determine the draw scale.
export const VEROSA_HEIGHT = 144;
const clips = {
  [rows.attack]: [30,39],
  [rows.Q]: [50,59],
  [rows.W]: [70,77],
  [rows.E]: [90,99],
  [rows.R]: [110,124],
};

function frame(age, duration, count) {
  return Math.min(count - 1, Math.floor(Math.max(0,age) * count / duration + 1e-7));
}

export function verosaTile(state, unit, row, time, stride) {
  if (state.row !== row) state.actionStart = time;
  const elapsed = time - (state.actionStart ?? time);
  if (row === rows.idle) return frame(elapsed % 2.4, 2.4, 8);
  if (row === rows.run) return 10 + frame(stride % 1, 1, 20);
  if (row === rows.stun) return 130 + frame(elapsed % 1.2, 1.2, 20);
  const event = unit.visualEvent;
  const age = time - (event?.time ?? time);
  if (row === rows.death) return 150 + frame(age, 1, 20);
  if (row === rows.hit) return 130 + frame(Math.sin(Math.PI * age / event.duration), 1, 6);
  const [start,release] = clips[row];
  return event.phase === 'windup'
    ? start + frame(age, event.windup, release - start)
    : release + frame(age, event.duration, start + 20 - release);
}

// Sun emblem in atlas pixels, relative to the grounded pivot during wind-up.
const shieldCenters = {
  Q: [[26,-96],[30,-91],[33,-83],[33,-78],[34,-73],[38,-76],[46,-82],[57,-89],[69,-87]],
  R: [[27,-96],[26,-95],[25,-96],[25,-97],[24,-98],[24,-97],[22,-97],
      [21,-97],[20,-95],[21,-94],[21,-95],[22,-93],[24,-91],[25,-87]],
};
export function shieldCenter(slot, tile) {
  return shieldCenters[slot][tile - clips[rows[slot]][0]] ?? shieldCenters[slot][0];
}
