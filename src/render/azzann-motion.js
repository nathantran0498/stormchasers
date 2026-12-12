import { CHAMPION_ACTION_ROWS as rows } from './champion-animation.js';

export const AZZANN_HEIGHT = 144;
export const REFORM_DURATION = .65;
const start = {
  [rows.attack]: 30, [rows.Q]: 50, [rows.E]: 90, [rows.R]: 110,
};
const contact = { [rows.attack]: 10, [rows.Q]: 10, [rows.E]: 10, [rows.R]: 14 };

function frame(t, count = 20) {
  return Math.min(count - 1, Math.floor(Math.max(0, t) * count + 1e-7));
}

export function azzannTile(state, unit, row, time) {
  if (state.row !== row) state.actionStart = time;
  const elapsed = time - (state.actionStart ?? time);
  const event = unit.visualEvent;
  const age = time - (event?.time ?? time);
  if (row === rows.death) return 150 + (event?.voidwalker ? frame(age / .5, 5) : frame(age));
  if (row === rows.stun) return 130 + frame(elapsed % 1.2 / 1.2);
  if (row === rows.hit) return 130 + frame(Math.sin(Math.PI * age / event.duration), 6);
  // Keep the tail's wave independent of teleports and movement speed.
  if (row === rows.run) return 10 + frame(elapsed % .8 / .8);
  if (row === rows.idle) {
    const rise = time - unit.reformedAt;
    if (rise < REFORM_DURATION) return 169 - frame(rise / REFORM_DURATION);
    return frame(elapsed % 2.4 / 2.4, 8);
  }
  if (row === rows.W) {
    const pose = frame(age / event.duration);
    return unit.auraNext ? 70 + pose : 89 - pose;
  }
  // The host hides the caster after the first 200 ms. Reverse the dive on exit.
  if (row === rows.R && event.emerging) return 129 - frame(age / event.duration);
  const release = contact[row];
  if (event.phase === 'windup') return start[row] + frame(age / event.windup, release);
  if (row === rows.R && !unit.possession) return 123 - frame(age / event.duration, 14);
  const duration = row === rows.R ? .2 : event.duration;
  return start[row] + release + frame(age / duration, 20 - release);
}

// Erode the silhouette from the tail to the head. Only the private sprite
// buffer is masked, leaving the stone and the terrain underneath untouched.
export function dissolveSpectre(ctx, foot, age) {
  const edge = foot + 20 - 220 * age / .5;
  ctx.save();
  const mask = ctx.createLinearGradient(0, edge - 32, 0, edge + 32);
  mask.addColorStop(0, 'transparent');
  mask.addColorStop(.5, '#b997ff');
  mask.addColorStop(1, 'transparent');
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = .65;
  ctx.fillStyle = mask;
  ctx.fillRect(0,edge-32,ctx.canvas.width,64);
  const fade = ctx.createLinearGradient(0,edge-32,0,edge+32);
  fade.addColorStop(0,'transparent');
  fade.addColorStop(1,'black');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.globalAlpha = 1;
  ctx.fillStyle = fade;
  ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);
  ctx.restore();
}
