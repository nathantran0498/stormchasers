import { CHAMPION_ACTION_ROWS as rows } from './champion-animation.js';

export const BARNARD_HEIGHT = 144;
export const AMULET_RELEASE = 59;
const start = {
  [rows.attack]: 30, [rows.Q]: 50, [rows.W]: 70, [rows.E]: 90,
};
const contact = { [rows.attack]: 10, [rows.Q]: AMULET_RELEASE - start[rows.Q], [rows.W]: 6, [rows.E]: 4 };
function frame(t, count = 20) {
  return Math.min(count - 1, Math.floor(Math.max(0,t) * count + 1e-7));
}

export function barnardTile(state, unit, row, time, stride) {
  if (state.row !== row) state.actionStart = time;
  const elapsed = time - (state.actionStart ?? time);
  const event = unit.visualEvent;
  const age = time - (event?.time ?? time);
  if (row === rows.death) return 150 + frame(age);
  if (row === rows.stun) return 130 + frame(elapsed % 1.2 / 1.2);
  if (row === rows.hit) return 130 + frame(Math.sin(Math.PI * age / event.duration), 6);
  if (row === rows.R) return 110 + frame(age / event.duration);
  // Follow the actual leap/dash clock. A new command can replace the recovery.
  if (event?.phase === 'release' && (row === rows.idle || row === rows.W || row === rows.E)
      && (event.slot === 'W' || event.slot === 'E')) {
    const leap = event.slot === 'W';
    const landing = leap ? 84 : 102;
    const motion = unit.ritualMotion;
    if (motion?.slot === event.slot) {
      state.travelEvent = event;
      state.landing = motion.start + motion.duration;
      return (leap ? 76 : 94) + frame((time - motion.start) / motion.duration, 8);
    }
    const since = state.travelEvent === event ? Math.max(0, time - state.landing) : age;
    const duration = leap ? .15 : .16;
    if (since < duration) return landing + frame(since / duration, leap ? 6 : 8);
    if (row !== rows.idle) return leap ? 89 : 109;
  }
  if (row === rows.idle) return frame(elapsed % 2.4 / 2.4, 8);
  if (row === rows.run) return 10 + frame(stride % 1);
  const release = contact[row];
  return start[row] + (event.phase === 'windup'
    ? frame(age / event.windup, release)
    : release + frame(age / event.duration, 20 - release));
}

// Near knuckles, measured in sprite pixels from the ground anchor.
// Index by action start so the same socket drives the buff and the Q release.
export function barnardHand(tile) {
  const base = tile < 10 ? 0 : 10 + 20 * Math.floor((tile - 10) / 20);
  return fists[base]?.[tile - base];
}

const fists = {
  0: [[-29,-57], [-29,-58], [-29,-60], [-29,-63], [-29,-62], [-29,-58], [-29,-57], [-29,-57]],
  10: [[5,-72], [7,-81], [4,-79], [-26,-72], [-23,-69], [-4,-64], [13,-64], [2,-65], [9,-63], [-11,-71], [-15,-71], [0,-71], [37,-108], [41,-111], [44,-110], [44,-105], [45,-96], [42,-92], [42,-87], [43,-94]],
  30: [[-25,-57], [-11,-58], [-8,-71], [-3,-85], [-6,-92], [-3,-95], [6,-94], [28,-98], [38,-106], [54,-106], [58,-109], [58,-109], [52,-103], [37,-94], [11,-88], [-2,-82], [-3,-71], [-15,-63], [-22,-55], [-26,-52]],
  50: [[-28,-54], [-15,-62], [-8,-77], [-5,-86], [-5,-89], [-17,-98], [-17,-108], [2,-95], [23,-89], [31,-98], [40,-102], [40,-105], [28,-100], [8,-89], [-11,-82], [-14,-72], [-23,-65], [-25,-58], [-23,-57], [-28,-55]],
  70: [[-25,-57], [-14,-55], [-2,-60], [12,-57], [22,-55], [22,-69], [23,-85], [22,-94], [22,-94], [25,-102], [23,-102], [23,-89], [2,-83], [0,-69], [-6,-45], [0,-43], [-6,-48], [-22,-57], [-22,-58], [-26,-58]],
  90: [[-29,-58], [-14,-60], [0,-58], [0,-55], [11,-54], [23,-57], [18,-65], [32,-68], [29,-65], [20,-54], [15,-49], [0,-51], [-18,-51], [-25,-51], [-29,-51], [-34,-55], [-31,-58], [-31,-60], [-29,-60], [-29,-58]],
  110: [[-28,-57], [-9,-60], [8,-78], [14,-89], [15,-94], [15,-100], [14,-109], [11,-115], [11,-123], [8,-137], [3,-140], [5,-129], [-3,-115], [-58,-106], [-65,-108], [-68,-111], [-57,-106], [-49,-97], [-20,-60], [-25,-55]],
  130: [[-29,-55], [-31,-54], [-25,-51], [-23,-42], [-20,-34], [-17,-29], [-14,-26], [-15,-29], [-17,-34], [-18,-45], [-20,-49], [-23,-52], [-28,-54], [-31,-57], [-31,-57], [-31,-57], [-29,-57], [-29,-57], [-29,-57], [-29,-57]],
};
