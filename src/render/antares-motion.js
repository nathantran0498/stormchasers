import { CHAMPION_ACTION_ROWS as rows } from './champion-animation.js';

// One row of eight resting poses, then two rows of ten per action.
// All drawings register to the same ground point (160,192).
export const ANTARES_HEIGHT = 124;
const base = {
  [rows.run]: 10, [rows.attack]: 30, [rows.Q]: 50, [rows.W]: 70,
  [rows.E]: 90, [rows.R]: 110, [rows.stun]: 130, [rows.death]: 150,
};
const contact = { [rows.attack]: 10, [rows.Q]: 12, [rows.R]: 12 };
function frame(fraction, count = 20) {
  return Math.min(count - 1, Math.floor(Math.max(0, fraction) * count + 1e-7));
}

// Windup, airtime and recovery have different clocks. Keep the landing
// visible after the short generic release event, unless another action starts.
export function antaresTile(state, unit, row, time, stride) {
  const event = unit.visualEvent;
  const age = time - (event?.time ?? time);
  if (state.row !== row) state.actionStart = time;
  const elapsed = time - (state.actionStart ?? time);
  if (row === rows.death) return base[row] + frame(age);
  if (row === rows.stun) return base[row] + frame(elapsed % 1.2 / 1.2);
  if (unit.templeLeap) {
    const {start, duration} = unit.templeLeap;
    state.landing = start + duration;
    return base[rows.W] + 6 + frame((time - start) / duration, 5);
  }
  if (event?.slot === 'W' && event.phase === 'release' && row !== rows.run && time < state.landing + .32) {
    return base[rows.W] + 11 + frame((time - state.landing) / .32, 9);
  }
  if (unit.spearLink && (row === rows.run || row === rows.idle)) {
    return base[rows.Q] + 19;
  }
  if (event?.slot === 'E' && event.phase === 'release' && row !== rows.run && age < .5) {
    return base[rows.E] + frame(age / .5);
  }
  if (row === rows.idle) return frame(elapsed % 2.4 / 2.4, 8);
  if (row === rows.run) return base[row] + frame(stride % 1);
  if (row === rows.hit) return base[rows.stun] + frame(Math.sin(Math.PI * age / event.duration), 6);
  if (row === rows.E) return base[row];
  if (row === rows.W) return base[row] + (event.phase === 'windup' ? frame(age / event.windup, 6) : 11);
  const release = contact[row];
  return base[row] + (event.phase === 'windup'
    ? frame(age / event.windup, release)
    : release + frame(age / event.duration, 20 - release));
}
