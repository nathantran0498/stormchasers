import { CHAMPION_ACTION_ROWS as rows } from './champion-animation.js';
import { getChampionDrawHeight } from '../../assets/sprites/unit-sizes.js';

export const FREYA_HEIGHT = 144;
const clips = {
  [rows.attack]: [30, 10],
  [rows.Q]: [50, 11],
  [rows.W]: [70, 12],
  [rows.E]: [90, 8],
  [rows.R]: [110, 13],
};

function frame(progress, count = 20) {
  return Math.min(count - 1, Math.floor(Math.max(0, progress) * count + 1e-7));
}

export function freyaTile(state, unit, row, time, stride) {
  if (state.row !== row) state.actionStart = time;
  const elapsed = time - (state.actionStart ?? time);
  const event = unit.visualEvent;
  const age = time - (event?.time ?? time);
  if (row === rows.idle) return frame(elapsed % 2.4 / 2.4, 8);
  if (row === rows.run) return 10 + frame(stride % 1);
  if (row === rows.death) return 150 + frame(age);
  if (row === rows.stun) return 130 + frame(elapsed % 1.2 / 1.2);
  if (row === rows.hit) return 130 + frame(Math.sin(Math.PI * age / event.duration), 5);
  const [start, release] = clips[row];
  return start + (event.phase === 'windup'
    ? frame(age / event.windup, release)
    : release + frame(age / event.duration, 20 - release));
}

export function fireballOrigin(big, side) {
  const [start, release] = clips[big ? rows.Q : rows.attack];
  const [x,y] = freyaHand(start + release);
  const scale = getChampionDrawHeight('freya') / FREYA_HEIGHT;
  return {dx: side * x * scale, dy: y * scale};
}

export function freyaHand(tile) {
  const start = tile < 10 ? 0 : 10 + 20 * Math.floor((tile - 10) / 20);
  return palms[start]?.[tile - start];
}

// Palm sockets measured in sprite pixels from the ground anchor.
const palms = {
  0: [
    [-23,-92], [-23,-93], [-24,-96], [-25,-98], [-25,-97],
    [-24,-94], [-23,-92], [-22,-90],
  ],
  10: [
    [-35,-68], [-35,-69], [-34,-68], [-34,-68], [-35,-73],
    [-36,-75], [-34,-76], [-32,-76], [-29,-80], [-28,-79],
    [-25,-77], [-28,-78], [-20,-73], [-17,-67], [-15,-65],
    [-15,-68], [-14,-70], [-18,-71], [-24,-69], [-29,-69],
  ],
  30: [
    [-19,-64], [-22,-75], [-23,-93], [-35,-113], [-40,-112],
    [-40,-111], [-39,-119], [-44,-120], [-40,-124], [49,-103],
    [52,-90],
  ],
  50: [
    [-18,-65], [-6,-74], [15,-86], [14,-94], [12,-97],
    [6,-96], [2,-91], [-6,-89], [-3,-89], [20,-94],
    [69,-96], [80,-95],
  ],
  70: [
    [-18,-65], [-14,-58], [-9,-48], [-4,-23], [-5,-7],
    [-3,-7], [14,-24], [20,-52], [26,-81], [17,-93],
    [-21,-92], [-45,-94],
  ],
  90: [
    [-18,-66], [-4,-84], [10,-96], [12,-110], [11,-112],
    [13,-114], [13,-116], [9,-117], [8,-114],
  ],
  110: [
    [-16,-64], [-38,-71], [-45,-82], [-46,-99], [-48,-113],
    [-48,-120], [-45,-134], [-41,-142], [-43,-143], [-41,-134],
    [-40,-121], [-28,-106], [-23,-99],
  ],
};
