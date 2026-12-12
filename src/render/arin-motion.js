import { CHAMPION_ACTION_ROWS as rows } from './champion-animation.js';

export const ARIN_HEIGHT = 138;
const start = {
  [rows.run]: 10, [rows.attack]: 30, [rows.Q]: 50, [rows.W]: 70,
  [rows.E]: 90, [rows.R]: 110, [rows.stun]: 130, [rows.death]: 150,
};
const contact = { [rows.attack]: 10, [rows.Q]: 9, [rows.W]: 12, [rows.E]: 10, [rows.R]: 10 };

function frame(t, count = 20) {
  return Math.min(count - 1, Math.floor(Math.max(0, t) * count + 1e-7));
}

export function arinTile(state, unit, row, time, stride, world) {
  if (state.row !== row) state.actionStart = time;
  const elapsed = time - (state.actionStart ?? time);
  const event = unit.visualEvent;
  const age = time - (event?.time ?? time);
  // The hook can still be airborne when the generic release event ends.
  // Hold the empty hand through the pull, without delaying player input.
  if (world && (row === rows.W || row === rows.idle) && event?.slot === 'W' &&
      event.phase === 'release' && age >= event.duration / 2 && age < 1) {
    const pulling = target => target.chainPull?.sourceId === unit.id;
    if (world.projectiles.some(p => p.ownerId === unit.id && p.abilityKey === 'arin_W') ||
        world.champions.some(pulling) || world.minions.some(pulling)) {
      state.hookHeldAt = time;
      return 86;
    }
    const recovery = time - state.hookHeldAt;
    if (recovery < .12) return 87 + frame(recovery / .12, 3);
  }
  if (row === rows.idle) return frame(elapsed % 2.4 / 2.4, 8);
  if (row === rows.run) return start[row] + frame(stride % 1);
  if (row === rows.death) return start[row] + frame(age);
  if (row === rows.stun) return start[row] + frame(elapsed % 1.2 / 1.2);
  if (row === rows.hit) return start[rows.stun] + frame(Math.sin(Math.PI * age / event.duration), 5);
  // Recasting E skips the summon and lands directly in the cutting pose.
  if (row === rows.E && event.swap)
    return start[rows.R] + 10 + frame(age / event.duration, 10);
  const release = contact[row];
  return start[row] + (event.phase === 'windup'
    ? frame(age / event.windup, release)
    : release + frame(age / event.duration, 20 - release));
}
