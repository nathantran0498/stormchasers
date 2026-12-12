import { CHAMPION_ACTION_ROWS as rows } from './champion-animation.js';

// The body is measured from boots to crown. Horns and flying coat tails
// occupy the margins and never affect the scale of either form.
export const LUCIUS_HEIGHT = 144;
const clips = {
  [rows.attack]: [30, 200, 10],
  [rows.Q]: [50, 280, 11],
  [rows.W]: [70, 220, 10],
  [rows.E]: [90, 240, 8],
};

function frame(progress, count = 20) {
  return Math.min(count - 1, Math.floor(Math.max(0,progress) * count + 1e-7));
}

export function ascensionLift(form, time) {
  if (!form) return 0;
  const t = Math.max(0, Math.min(1, (time-form.start)/.28, (form.end-time)/.3));
  return t*t*(3-2*t)*(15+3*Math.sin(time*4));
}

export function luciusTile(state, unit, row, time, stride) {
  if (state.row !== row) state.actionStart = time;
  const elapsed = time - (state.actionStart ?? time);
  const event = unit.visualEvent;
  const age = time - (event?.time ?? time);
  const flying = Boolean(unit.ascension);
  // Ease into flight once. Cycle only the horizontal poses until braking,
  // including when a short move is cancelled before reaching full speed.
  if (flying && (row === rows.run || row === rows.idle)) {
    const dt = Math.max(0, time - (state.flightTime ?? time));
    state.flightTime = time;
    if (row === rows.run) {
      state.glide = Math.min(1, (state.glide ?? 0) + dt / .28);
      if (state.glide < 1) return 180 + frame(state.glide, 7);
      return 187 + Math.round(2 - 2 * Math.cos(Math.max(0, elapsed - .28) * 7));
    }
    state.glide = Math.max(0, (state.glide ?? 0) - dt / .28);
    if (state.glide > 0) return 199 - frame(state.glide, 8);
  } else {
    state.glide = 0;
    state.flightTime = undefined;
  }
  if (row === rows.death) return 150 + frame(age);
  if (row === rows.stun) return (flying ? 260 : 130) + frame(elapsed % 1.2 / 1.2);
  if (row === rows.hit) return (flying ? 260 : 130) + frame(Math.sin(Math.PI * age / event.duration), 5);
  if (row === rows.idle) return (flying ? 170 : 0) + frame(elapsed % 2.4 / 2.4, 8);
  if (row === rows.run) return 10 + frame(stride % 1);
  const winding = event.phase === 'windup';
  const t = age / (winding ? event.windup : event.duration);
  if (row === rows.R) return winding ? 110 + frame(t) : 300 + frame(t,8);
  const [normal, ascended, release] = clips[row];
  // Hold the grounded pose through the reveal. Only R changes elevation.
  if (row === rows.Q && !flying) {
    if (winding && t < .75) return normal + frame(t / .75, release);
    if (!winding && t >= .46) return normal + release + frame((t - .46) / .54, 20 - release);
  }
  return (flying || row === rows.Q ? ascended : normal)
    + (winding ? frame(t, release) : release + frame(t, 20 - release));
}

// Follow the torso as Lucius leans into flight or reaches for a claw strike.
export function drainChest(state) {
  const tile = state?.luciusTile;
  const flight = tile >= 180 && tile < 200
    ? Math.min(1, (tile - 180) / 8, (200 - tile) / 9) : 0;
  const strike = tile >= 200 && tile < 220
    ? Math.max(0, 1 - Math.abs(tile - 211) / 6) : 0;
  return {
    x: (state?.direction ?? 1) * (6 + 24 * flight + 12 * strike),
    height: 91 + (state?.poseLift ?? 0) - 20 * flight - 23 * strike,
  };
}
