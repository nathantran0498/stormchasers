import { CHAMPION_ACTION_ROWS as rows } from './champion-animation.js';

// All poses share one neutral calibration. Cropping, kneeling, recoil and
// coat movement never feed back into the scale used by the renderer.
export const LESLEY_HEIGHT = 144;
export const LESLEY_RELEASE = Object.freeze({ basic:40, lesley_Q:60, lesley_E:101 });
const releases = {
  [rows.attack]: LESLEY_RELEASE.basic,
  [rows.Q]: LESLEY_RELEASE.lesley_Q,
  [rows.E]: LESLEY_RELEASE.lesley_E,
};

function frame(t, count = 20) {
  return Math.min(count - 1, Math.floor(Math.max(0,t) * count + 1e-7));
}

export function lesleyTile(state, unit, row, time, stride) {
  if (state.row !== row) state.actionStart = time;
  const elapsed = time - (state.actionStart ?? time);
  const event = unit.visualEvent;
  const age = time - (event?.time ?? time);
  if (row === rows.idle) return frame(elapsed % 2.4 / 2.4, 8);
  if (row === rows.run) return 10 + frame(stride % 1);
  if (row === rows.stun) return 130 + frame(elapsed % 1.2 / 1.2);
  if (row === rows.hit) return 130 + frame(Math.sin(Math.PI * age / event.duration), 5);
  if (row === rows.death) return 150 + frame(age);
  if (row === rows.W) return 70 + frame(age / event.duration);
  if (row === rows.R) {
    // Complete the travelling poses during the visual dash, then settle.
    return age < .16 ? 110 + frame(age / .16, 12)
      : 122 + frame((age - .16) / (event.duration - .16), 8);
  }
  const release = releases[row];
  const start = row === rows.attack ? 30 : row === rows.Q ? 50 : 90;
  if (event.phase === 'windup') {
    const t = age / event.windup;
    // Drop to one knee early and keep the aim steady until Lock-In fires.
    if (row === rows.E) return t < .36 ? 90 + frame(t / .36, 8)
      : 98 + frame((t - .36) / .64, release - 98);
    return start + frame(t, release - start);
  }
  return release + frame(age / event.duration, start + 20 - release);
}
