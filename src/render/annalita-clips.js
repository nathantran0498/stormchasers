import { ANNALITA_ACTIONS } from '../../assets/sprites/visual-assets.js';
import { CHAMPION_ACTION_ROWS as rows } from './champion-animation.js';

// Sequentially packed, eight drawings per atlas row. Contact is the first
// drawing of the release phase, driven by the combat event rather than a timer.
const idle = { start: 0, count: 6 };
const walk = { start: 6, count: 8 };
const hand = { start: 14, count: 12, contact: 6 };
const staff = { start: 26, count: 14, contact: 8 };
const stun = { start: 40, count: 10 };
const death = { start: 50, count: 8 };
const clips = [idle, walk, hand, staff, staff, hand, staff, stun, stun, death];
const frameTime = (time) => Math.floor(Math.max(0, time) * 25 + 1e-7) / 25;

export function drawAnnalitaClip(ctx, state, row, time, event, stride) {
  const clip = clips[row];
  if (state.row !== row) state.clipStart = time;
  const elapsed = frameTime(time - (state.clipStart ?? time));
  const age = frameTime(time - (event?.time ?? time));
  let index;
  if (clip.contact !== undefined) {
    const release = event.phase !== 'windup';
    const start = release ? clip.contact : 0;
    const count = release ? clip.count - start : clip.contact;
    index = start + Math.min(count - 1, Math.floor(age / (release ? event.duration : event.windup) * count));
  } else if (row === rows.death) {
    index = Math.min(7, Math.floor(age / .8 * 8));
  } else if (row === rows.run) {
    const tick = frameTime(time);
    if (state.row !== row || tick !== state.walkTick) state.step = Math.floor(stride * 8) % 8;
    state.walkTick = tick;
    index = state.step;
  } else if (row === rows.hit) {
    index = Math.min(4, Math.floor(age / event.duration * 5));
  } else {
    const period = row === rows.idle ? 2.4 : 1.2;
    index = Math.floor(elapsed / period * clip.count + 1e-7) % clip.count;
  }
  const tile = clip.start + index;
  const image = ANNALITA_ACTIONS.image;
  const width = image.naturalWidth / 8, height = image.naturalHeight / 8;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(image, (tile % 8) * width, Math.floor(tile / 8) * height, width, height,
    0, 0, width, height);
  return clip === idle ? { left: 102, top: 96, width: 116, height: 192 }
    : { left: 52, top: 78, width: 217, height: 214 };
}
