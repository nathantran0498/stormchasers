import { MINION_SIZE_RANGE_SCALE } from '../../src/data/constants.js';

export const TURRET_DRAW_HEIGHT = 285;
// Visible neutral silhouettes, after removing transparent atlas margins.
export const CHAMPION_DRAW_HEIGHTS = Object.freeze({ annalita: 116.5, slayther: 125, reeva: 114 });
export function getChampionDrawHeight(championId) {
  return CHAMPION_DRAW_HEIGHTS[championId] ?? CHAMPION_DRAW_HEIGHTS.annalita;
}

export const MINION_DRAW_WIDTH = 52 * MINION_SIZE_RANGE_SCALE;
export const MINION_DRAW_HEIGHT = 61 * MINION_SIZE_RANGE_SCALE;
