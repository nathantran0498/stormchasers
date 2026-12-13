import { MINION_SIZE_RANGE_SCALE } from '../../src/data/constants.js';

// Ground contact lies at the center of the plinth, above its front lip.
export const NEXUS_ANCHOR_Y = 0.75;
export const NEXUS_DRAW_SIZE = 320;
export const TURRET_DRAW_HEIGHT = 285;
// Visible neutral silhouettes, after removing transparent atlas margins.
export const CHAMPION_DRAW_HEIGHTS = Object.freeze({ butch:118, meiko:114, lucius:125, freya:116.5, azzann:119, lesley:114, ciara:123, verosa:120, barnard:120, antares: 130, arin: 114, annalita: 116.5, slayther: 125, reeva: 114 });
export function getChampionDrawHeight(championId) {
  return CHAMPION_DRAW_HEIGHTS[championId] ?? CHAMPION_DRAW_HEIGHTS.annalita;
}

export const MINION_DRAW_WIDTH = 52 * MINION_SIZE_RANGE_SCALE;
export const MINION_DRAW_HEIGHT = 61 * MINION_SIZE_RANGE_SCALE;
